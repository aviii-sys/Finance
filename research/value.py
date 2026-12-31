"""Historical cross-sectional valuation test. All inputs are decimal monthly USD returns after parsing."""

import hashlib, json, re, zipfile
from pathlib import Path
from urllib.request import urlopen
import numpy as np
import pandas as pd
import statsmodels.api as sm
from statsmodels.stats.multitest import multipletests

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data/value"
OUT = ROOT.parent / "public"
BASE = "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/"
DATES = pd.period_range("1995-01", "2025-12", freq="M")
NAMES = {
    "Developed": "Developed",
    "Developed_ex_US": "Developed ex US",
    "North_America": "North America",
    "Europe": "Europe",
    "Japan": "Japan",
    "Asia_Pacific_ex_Japan": "Asia Pacific ex Japan",
    "Emerging": "Emerging",
}
FACTORS = ["Mkt-RF", "SMB", "RMW", "CMA", "WML", "HML"]
LOCK = ROOT / "value-sources.json"


def read(name, block=""):
    expected = json.loads(LOCK.read_text())[name]
    file = DATA / name
    if not file.exists():
        raw = urlopen(BASE + name, timeout=45).read()
    else:
        raw = file.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f"Version mismatch for {name}. Restore October 2026 vintage.")
    if not file.exists():
        DATA.mkdir(exist_ok=True, parents=True)
        file.write_bytes(raw)
    with zipfile.ZipFile(file) as archive:
        lines = archive.read(archive.namelist()[0]).decode("latin1").splitlines()
    start = next(i for i, line in enumerate(lines) if block in line)
    header = next(
        i for i in range(start, len(lines)) if lines[i].strip().startswith(",")
    )
    cols = [s.strip() for s in lines[header].split(",")[1:]]
    rows = []
    for line in lines[header + 1 :]:
        if not re.match(r"^\s*\d{6}\s*,", line):
            break
        rows.append(line.split(","))
    df = pd.DataFrame(
        [r[1:] for r in rows],
        index=pd.PeriodIndex([r[0].strip() for r in rows], freq="M"),
        columns=cols,
        dtype=float,
    )
    if not df.index.is_unique or not df.columns.is_unique:
        raise ValueError(name)
    df = df.reindex(DATES)
    if not np.isfinite(df).all().all() or (df <= -99.99).any().any():
        raise ValueError("Missing observations " + name)
    return df / 100


def estimate(y, x=None, lag=6, scale=1200):
    X = np.ones((len(y), 1)) if x is None else sm.add_constant(x.to_numpy())
    model = sm.OLS(np.asarray(y), X).fit(
        cov_type="HAC", cov_kwds={"maxlags": lag, "use_correction": True}
    )
    lo, hi = model.conf_int()[0] * scale
    return dict(
        mean=model.params[0] * scale,
        lo=lo,
        hi=hi,
        p=model.pvalues[0],
        t=model.tvalues[0],
        r2=model.rsquared,
        loadings=model.params[1:].tolist(),
    )


def horizons(legs, h):
    # Start in July only. At 24 months the second year holds the next annual sort.
    ret = []
    for i, date in enumerate(legs.index):
        if date.month != 7 or i + h > len(legs):
            continue
        growth = (1 + legs.iloc[i : i + h]).prod()
        ret.append(growth.iloc[-1] - growth.iloc[0])
    return dict(
        months=h,
        n=len(ret),
        win=float(np.mean(np.array(ret) > 0)),
        **estimate(ret, lag=int(h > 12), scale=100),
    )


def forecast(panel):
    # Flat cross-section versus the lagged expanding mean of relative returns.
    relative = panel.sub(panel.mean(axis=1), axis=0)
    pred = relative.expanding(min_periods=180).mean().shift().loc["2010":]
    actual = relative.loc[pred.index]
    null = actual.pow(2).mean(axis=1)
    mse = (actual - pred).pow(2).mean(axis=1)
    return pred, dict(
        skill=100 * (1 - mse.mean() / null.mean()), loss=estimate(null - mse, scale=1e8)
    )


def run(code):
    em = code == "Emerging"
    file = (
        "Emerging_Markets_6" if em else code + "_25"
    ) + "_Portfolios_ME_BE-ME_CSV.zip"
    fac = (
        read(code + "_5_Factors_CSV.zip")
        .join(
            read(
                next(
                    n
                    for n in json.loads(LOCK.read_text())
                    if n.lower() == code.lower() + "_mom_factor_csv.zip"
                )
            )
        )
        .loc["2010":, FACTORS]
    )
    size, bins = (2, 3) if em else (5, 5)

    def load(weight):
        df = read(file, "Average " + weight + " Weighted Returns -- Monthly")
        assert df.columns[0] == "SMALL LoBM" and df.columns[-1] == "BIG HiBM"
        return df.values.reshape(len(DATES), size, bins)

    vw = load("Value")
    ew = load("Equal")
    panel = pd.DataFrame(
        vw.mean(axis=1), index=DATES, columns=[f"B{i + 1}" for i in range(bins)]
    )
    pred, predict = forecast(panel)
    legs = panel.loc["2010":]
    y = legs.iloc[:, -1] - legs.iloc[:, 0]
    n = len(y)
    spreads = vw[-n:, :, -1] - vw[-n:, :, 0]
    equal = (ew[-n:, :, -1] - ew[-n:, :, 0]).mean(axis=1)
    log = legs.copy()
    for j, col in enumerate(spreads.T):
        log[f"size_{j + 1}"] = col
    for j, col in enumerate(pred.values.T):
        log[f"prediction_{j + 1}"] = col
    log["spread"] = y
    log["equal_weight"] = equal
    log["lagged_forecast_spread"] = pred.iloc[:, -1] - pred.iloc[:, 0]
    log["region"] = code
    log = log.join(fac)
    gap = spreads[:, 0] - spreads[:, -1]
    prior = vw[:-n, :, -1] - vw[:-n, :, 0]
    result = dict(
        priorGap=estimate(prior[:, 0] - prior[:, -1]),
        gapHalves=[estimate(gap[:96]), estimate(gap[96:])],
        name=NAMES[code],
        raw=estimate(y),
        sizeGap=estimate(spreads[:, 0] - spreads[:, -1]),
        largeAlpha=estimate(spreads[:, 1:].mean(axis=1), fac),
        equal=estimate(equal),
        noSmall=estimate(spreads[:, 1:].mean(axis=1)),
        sizes=(1200 * spreads.mean(axis=0)).tolist(),
        bins=(1200 * legs.mean()).tolist(),
        alpha=estimate(y, fac.iloc[:, :5]),
        full=estimate(y, fac),
        forecast=predict,
        periods=[estimate(y.iloc[:96]), estimate(y.iloc[96:])],
        horizons=[horizons(legs, h) for h in [6, 12, 24]],
        annual=[float(100 * v) for v in y.groupby(y.index.year).sum()],
    )
    return result, log


def main():
    regions, logs = zip(*(run(k) for k in NAMES))
    for entry, adjusted in zip(
        regions, multipletests([s["raw"]["p"] for s in regions], method="holm")[1]
    ):
        entry["holm"] = adjusted
    for entry, adjusted in zip(
        regions, multipletests([s["sizeGap"]["p"] for s in regions], method="holm")[1]
    ):
        entry["sizeHolm"] = adjusted
    dev = logs[0]
    raw = read(
        "Developed_32_Portfolios_ME_BE-ME_OP_2x4x4_CSV.zip",
        "Average Value Weighted Returns -- Monthly",
    ).loc["2010":]
    assert raw.columns[0] == "SMALL LoBM LoOP" and raw.columns[-1] == "BIG HiBM HiOP"
    cells = raw.values.reshape(len(dev), 2, 4, 4)
    op = (cells[:, :, 3, :] - cells[:, :, 0, :]).mean(axis=1)
    for i in range(4):
        dev[f"profitability_{i + 1}"] = op[:, i]
    rng = np.random.default_rng(42)
    n = len(dev)
    starts = rng.integers(n, size=(10000, n // 12, 1))
    samples = dev.spread.values[(starts + np.arange(12)) % n]
    boot = np.quantile(1200 * samples.mean(axis=(1, 2)), [0.025, 0.975])
    # Non-overlapping geographic contrast
    delta = logs[3].spread - logs[2].spread
    output = dict(
        regions=regions,
        profit=[estimate(s) for s in op.T],
        interaction=estimate(op[:, -1] - op[:, 0]),
        contrast=estimate(delta),
        boot=boot.tolist(),
        lags=[estimate(dev.spread, lag=k) for k in [0, 3, 6, 12, 18]],
    )
    (ROOT.parent / "app/value.json").write_text(
        json.dumps(output, indent=2, allow_nan=False) + "\n"
    )
    pd.concat(logs).to_csv(
        OUT / "value-ledger.csv", index_label="month", float_format="%.10f"
    )
    for r in regions:
        print(
            r["name"],
            *(
                round(v, 3)
                for v in [
                    r["raw"]["mean"],
                    r["raw"]["p"],
                    r["holm"],
                    r["forecast"]["skill"],
                    r["full"]["mean"],
                ]
            ),
        )


if __name__ == "__main__":
    main()
