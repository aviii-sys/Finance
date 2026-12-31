"""On-demand research. No historical or price inputs supplied by the browser."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, date
from zoneinfo import ZoneInfo
from statistics import median, stdev, mean
from urllib.parse import quote
from urllib.request import Request, urlopen
import json
import re
import math
from pathlib import Path

from models import expectations, forecast
from statements import statements, screen

ROOT = "https://query1.finance.yahoo.com/"
LINK = "https://finance.yahoo.com/quote/"
SUBUNITS = {
    "GBp": ("GBP", 100),
    "GBX": ("GBP", 100),
    "ZAc": ("ZAR", 100),
    "ILA": ("ILS", 100),
}


def get(path):
    req = Request(
        ROOT + path,
        headers={
            "User-Agent": "Folio/1.0 Equity Research",
            "Accept": "application/json",
        },
    )
    with urlopen(req, timeout=7) as response:
        return json.load(response)


def market(symbol):
    j = get("v8/finance/chart/" + quote(symbol, safe="") + "?range=5y&interval=1mo")[
        "chart"
    ]["result"][0]
    m = j["meta"]
    if m["symbol"] != symbol:
        raise ValueError("Ticker mismatch")
    adj = j["indicators"].get("adjclose", [{}])[0].get("adjclose", [])
    today = datetime.now(timezone.utc)
    # Exclude the current open month from the return model.
    zone = ZoneInfo(m.get("exchangeTimezoneName") or "UTC")
    closes = {}
    for t, v in zip(j.get("timestamp", []), adj):
        day = datetime.fromtimestamp(t, zone)
        key = day.strftime("%Y-%m")
        if v and v > 0 and key < today.strftime("%Y-%m"):
            closes[key] = v
    stamp = datetime.fromtimestamp(m["regularMarketTime"], timezone.utc)
    price = m["regularMarketPrice"]
    if not 0 < price or not -60 <= (today - stamp).total_seconds() <= 7 * 86400:
        raise ValueError("Stale or unavailable price")
    return dict(
        price=price,
        currency=m["currency"],
        timestamp=stamp.isoformat(),
        closes=closes,
        name=m.get("longName") or m.get("shortName") or symbol,
        exchange=m.get("fullExchangeName"),
    )


def identity(symbol):
    results = get(
        "v1/finance/search?q=" + quote(symbol, safe="") + "&quotesCount=20&newsCount=0"
    )["quotes"]
    return next(
        (
            x
            for x in results
            if x.get("symbol") == symbol and x.get("quoteType") == "EQUITY"
        ),
        {},
    )


def safe(fn, *args):
    try:
        return fn(*args)
    except (OSError, KeyError, TypeError, IndexError, ValueError, ArithmeticError):
        return None


def val(d, *keys):
    return next((d[k] for k in keys if d.get(k) is not None), None)


def ratio(a, b):
    return a / b if a is not None and b else None


def clip(v, lo, hi):
    return max(lo, min(v, hi))


def midpoint(seq):
    values = [x for x in seq if x is not None]
    return median(values) if values else None


def risk(stock, benchmark, fx):
    if not stock or not benchmark or not fx or ("closes" in fx and not fx["closes"]):
        return None
    p = stock["closes"]
    q = benchmark["closes"]
    dates = sorted(set(p) & set(q) & set(fx["closes"] if fx.get("closes") else p))

    def index(k):
        y, m = map(int, k.split("-"))
        return y * 12 + m

    pairs = [(a, b) for a, b in zip(dates, dates[1:]) if index(b) - index(a) == 1]
    if len(pairs) < 24:
        return None
    prices = {k: p[k] * fx.get("closes", {}).get(k, 1) for k in dates}
    x = [q[b] / q[a] - 1 for a, b in pairs]
    y = [prices[b] / prices[a] - 1 for a, b in pairs]
    if not stdev(x) or not stdev(y):
        return None
    mx, my = mean(x), mean(y)
    beta = sum((a - mx) * (b - my) for a, b in zip(x, y)) / sum(
        (a - mx) ** 2 for a in x
    )
    peak = 0
    dd = 0
    for k in dates:
        peak = max(peak, prices[k])
        dd = min(dd, prices[k] / peak - 1)
    from sklearn.ensemble import IsolationForest

    observations = [[a, b, b - beta * a] for a, b in zip(x, y)]
    scores = (
        -IsolationForest(n_estimators=128, random_state=42)
        .fit(observations)
        .score_samples(observations)
    )
    idx = int(scores.argmax())
    event = dict(
        date=pairs[idx][1],
        stock=y[idx] * 100,
        market=x[idx] * 100,
        residual=(y[idx] - beta * x[idx]) * 100,
        score=float(scores[idx]),
    )
    return dict(
        event=event,
        ml=volatility_model(y) if len(pairs) == len(dates) - 1 else None,
        beta=beta,
        vol=100 * stdev(y) * math.sqrt(12),
        drawdown=dd * 100,
        observations=len(x),
        start=dates[0],
        end=dates[-1],
        correlation=beta * stdev(x) / stdev(y),
    )


def forensic_review(rows):
    """Calculate each signal separately. Undefined components never default to zero."""
    a, b, c = ([r["fields"] for r in rows[::-1]] + [{}, {}, {}])[:3]

    def consecutive(x, y):
        return (
            340
            <= (date.fromisoformat(y["date"]) - date.fromisoformat(x["date"])).days
            <= 390
        )

    if len(rows) > 1 and not consecutive(rows[-2], rows[-1]):
        b, c = {}, {}
    if len(rows) > 2 and not consecutive(rows[-3], rows[-2]):
        c = {}

    def getv(row, k):
        if k == "sales":
            return val(row, "TotalRevenue", "OperatingRevenue")
        if k == "income":
            return val(
                row,
                "NetIncomeFromContinuingOperationNetMinorityInterest",
                "NetIncomeContinuousOperations",
            )
        return row.get(k)

    def calc(fn):
        try:
            return fn()
        except (ArithmeticError, TypeError, KeyError):
            return None

    def gm(row):
        return 1 - row["CostOfRevenue"] / getv(row, "sales")

    def lev(row, prior):
        return row["LongTermDebt"] / (row["TotalAssets"] + prior["TotalAssets"])

    def roa(row, prior):
        return getv(row, "income") / prior["TotalAssets"]

    def curr(row):
        return row["CurrentAssets"] / row["CurrentLiabilities"]

    def dep(row):
        return row["Depreciation"] / (row["Depreciation"] + row["NetPPE"])

    def aq(row):
        return (
            1
            - (row["CurrentAssets"] + row["NetPPE"] + row["AvailableForSaleSecurities"])
            / row["TotalAssets"]
        )

    def liab(row):
        return (row["CurrentLiabilities"] + row["LongTermDebt"]) / row["TotalAssets"]

    signals = {
        "Positive ROA": calc(lambda: roa(a, b) > 0),
        "Positive operating cash": calc(lambda: a["OperatingCashFlow"] > 0),
        "ROA improved": calc(lambda: roa(a, b) > roa(b, c)),
        "Cash exceeds income": calc(lambda: a["OperatingCashFlow"] > getv(a, "income")),
        "Lower leverage": calc(lambda: lev(a, b) < lev(b, c)),
        "Higher liquidity": calc(lambda: curr(a) > curr(b)),
        "No common issuance": calc(lambda: a["CommonStockIssuance"] == 0),
        "Higher gross margin": calc(lambda: gm(a) > gm(b)),
        "Higher turnover": calc(
            lambda: (
                getv(a, "sales") / b["TotalAssets"]
                > getv(b, "sales") / c["TotalAssets"]
            )
        ),
    }
    indices = {
        "DSRI": calc(
            lambda: (
                (a["AccountsReceivable"] / getv(a, "sales"))
                / (b["AccountsReceivable"] / getv(b, "sales"))
            )
        ),
        "GMI": calc(lambda: gm(b) / gm(a) if min(gm(a), gm(b)) > 0 else None),
        "AQI": calc(lambda: aq(a) / aq(b)),
        "SGI": calc(lambda: getv(a, "sales") / getv(b, "sales")),
        "DEPI": calc(lambda: dep(b) / dep(a)),
        "SGAI": calc(
            lambda: (
                (a["SellingGeneralAndAdministration"] / getv(a, "sales"))
                / (b["SellingGeneralAndAdministration"] / getv(b, "sales"))
            )
        ),
        "LVGI": calc(lambda: liab(a) / liab(b)),
        "TATA": calc(
            lambda: (getv(a, "income") - a["OperatingCashFlow"]) / a["TotalAssets"]
        ),
    }
    f = calc(lambda: sum(signals.values()))
    m = calc(
        lambda: (
            -4.84
            + sum(
                i * w
                for i, w in zip(
                    indices.values(),
                    [0.92, 0.528, 0.404, 0.892, 0.115, -0.172, -0.327, 4.679],
                )
            )
        )
    )
    z = calc(
        lambda: (
            (
                6.56 * (a["CurrentAssets"] - a["CurrentLiabilities"])
                + 3.26 * a["RetainedEarnings"]
                + 6.72 * a["EBIT"]
            )
            / a["TotalAssets"]
            + 1.05 * a["StockholdersEquity"] / a["TotalLiabilitiesNetMinorityInterest"]
        )
    )
    return dict(signals=signals, indices=indices, f=f, m=m, z=z)


def volatility_model(monthly):
    # Predict the NEXT month absolute move from strictly lagged observations.
    # Out-of-time errors are measured against a trailing-six-month baseline.
    from sklearn.ensemble import RandomForestRegressor

    if len(monthly) < 42:
        return None

    def features(prefix):
        recent = prefix[-6:]
        return [
            prefix[-1],
            abs(prefix[-1]),
            mean(recent),
            stdev(recent),
            mean(map(abs, recent)),
            mean(map(abs, recent[-3:])),
        ]

    x = [features(monthly[:i]) for i in range(6, len(monthly))]
    y = list(map(abs, monthly[6:]))
    cut = len(x) - 12
    model = RandomForestRegressor(
        n_estimators=100, min_samples_leaf=4, max_features=0.75, random_state=42
    )
    model.fit(x[:cut], y[:cut])
    predictions = model.predict(x[cut:])
    error = mean(abs(p - v) for p, v in zip(predictions, y[cut:]))
    naive = mean(abs(row[4] - v) for row, v in zip(x[cut:], y[cut:]))
    model.fit(x, y)
    estimate = float(model.predict([features(monthly)])[0])
    return dict(
        move=100 * estimate, mae=100 * error, baseline=100 * naive, months=12, train=cut
    )


def research(d, compute):
    symbol = d["symbol"]
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9.&_-]{0,29}", symbol):
        raise ValueError("Unsupported listing symbol.")
    with ThreadPoolExecutor(6) as pool:
        jobs = [
            pool.submit(safe, fn, key)
            for fn, key in [
                (statements, symbol),
                (market, symbol),
                (market, "ACWI"),
                (market, "^TNX"),
                (identity, symbol),
            ]
        ]
        other = d.get("peer")
        peer = (
            pool.submit(safe, statements, other)
            if other
            and other != symbol
            and re.fullmatch(r"[A-Z0-9][A-Z0-9.&_-]{0,29}", other)
            else None
        )
        data, stock, benchmark, treasury, profile = [job.result() for job in jobs]
        if not data or not data["history"]:
            raise ValueError(
                "No annual statements returned for "
                + symbol
                + ". Retry later or select another listing."
            )
        unit = data["currency"]
        raw = stock["currency"] if stock else unit
        trade, divisor = SUBUNITS.get(raw, (raw, 1))
        currencies = {unit, trade}
        jobs = {
            s: pool.submit(safe, market, s + "USD=X")
            for s in currencies
            if s != "USD" and re.fullmatch("[A-Z]{3}", s)
        }
        fx = {s: job.result() for s, job in jobs.items()}
        fx["USD"] = {"price": 1}
    profile = profile or {}
    sources = [
        dict(label="Statement series", url=LINK + quote(symbol) + "/financials/")
    ]
    if stock:
        sources.append(
            dict(
                label="Quote and adjusted prices",
                url=LINK + quote(symbol) + "/history/",
            )
        )
    for key, item in [("ACWI", benchmark), ("^TNX", treasury)] + [
        (s + "USD=X", x) for s, x in fx.items() if s != "USD"
    ]:
        if item:
            sources.append(
                dict(
                    label=key + " · " + item["timestamp"][:10],
                    url=LINK + quote(key) + "/",
                )
            )
    rows = data["history"]
    # Preserve the application's primary-source overrides.
    path = Path(__file__).parent / "app" / "companies.json"
    if path.exists():
        originals = json.loads(path.read_text())
        for firm in originals:
            if firm["symbol"] != symbol or unit != "USD":
                continue
            for r in rows:
                match = next(
                    (
                        x
                        for x in firm["history"]
                        if str(x["year"]) + "-12-31" == r["date"]
                    ),
                    None,
                )
                if match:
                    r["values"] = match["values"]
                    r["fields"].update(
                        dict(
                            zip(
                                ["TotalRevenue", "OperatingIncome", "NetIncome"],
                                match["values"],
                            )
                        )
                    )
                    if not any(s["url"] == match["source"] for s in sources):
                        sources.append(
                            dict(label="SEC · annual earnings", url=match["source"])
                        )
    fxrate = ratio(
        (fx.get(trade) or {}).get("price"), (fx.get(unit) or {}).get("price")
    )
    adjusted = stock["price"] * fxrate / divisor if stock and fxrate else None
    risk_data = risk(stock, benchmark, fx.get(trade))
    output = analyze(
        data,
        profile,
        stock,
        treasury,
        risk_data,
        adjusted,
        fxrate,
        divisor,
        sources,
        compute,
    )
    if peer:
        reference = peer.result()
        if reference and reference["history"]:
            output["peer"] = dict(
                symbol=other,
                currency=reference["currency"],
                row=reference["history"][-1],
            )
            sources.append(
                dict(
                    label=other + " · comparison listing",
                    url=LINK + quote(other) + "/financials/",
                )
            )
    return output


def analyze(
    data, profile, stock, treasury, risk_data, price, fxrate, divisor, sources, compute
):
    rows = data["history"]
    sy = data["symbol"]
    dates = list({r["date"]: r for r in data["quarterly"] + rows}.values())
    dates.sort(key=lambda r: r["date"])
    a = rows[-1]["fields"]
    financial = (
        profile.get("sector") == "Financial Services"
        or "ProvisionForLoanLeaseAndOtherLosses" in a
    )
    gaps = []
    assumptions = []
    if not profile.get("sector"):
        gaps.append(
            "Sector metadata unavailable. Confirm business type before relying on these models."
        )
    if not stock:
        gaps.append("Fresh listing price missing. Price comparisons are unavailable.")
    elif not price:
        gaps.append("Required FX pair unavailable. Listing price cannot be converted.")

    def latest(k):
        return next(
            ((r["fields"][k], r["date"]) for r in reversed(dates) if k in r["fields"]),
            (None, None),
        )

    shares, share_date = latest("OrdinarySharesNumber")
    # Do not assume cross-listed depositary receipts are 1:1.
    name = (stock or {}).get("name") or profile.get("longname") or sy
    if re.search(r"\b(ADR|ADS|GDR|depositary|depository)\b", name, re.I) or (
        stock
        and stock["currency"] == "USD"
        and data["currency"] != "USD"
        and "." not in sy
    ):
        gaps.append(
            "Possible depositary receipt. Ordinary-share conversion ratio unverified. Per-listing valuation withheld."
        )
        shares = None
    if shares is not None and shares <= 0:
        shares = None
    if (
        shares
        and stock
        and (datetime.now(timezone.utc).date() - date.fromisoformat(share_date)).days
        > 550
    ):
        gaps.append("Reported share count is older than 550 days.")
        shares = None
    if shares:
        assumptions.append(
            "Ordinary shares outstanding are a point-in-time proxy. Dilution and subsequent corporate actions require verification."
        )
    else:
        gaps.append("No usable share count for this listing.")
    bs = next(
        (
            r
            for r in reversed(dates)
            if all(k in r["fields"] for k in ("TotalDebt", "CashAndCashEquivalents"))
        ),
        rows[-1],
    )
    b = bs["fields"]
    history = []
    for i, r in enumerate(rows):
        f = r["fields"]
        rev, op, ni = r["values"][:3]
        cfo = f.get("OperatingCashFlow")
        capex = val(f, "CapitalExpenditure", "PurchaseOfPPE")
        fcf = f.get("FreeCashFlow")
        if fcf is None and capex is not None and cfo is not None:
            fcf = cfo - abs(capex)
        prev = rows[i - 1] if i else None
        gr = None
        if (
            prev
            and rev is not None
            and (prev["values"][0] or 0) > 0
            and 340
            <= (date.fromisoformat(r["date"]) - date.fromisoformat(prev["date"])).days
            <= 390
        ):
            gr = 100 * (rev / prev["values"][0] - 1)
        history.append(
            dict(
                date=r["date"],
                sales=rev,
                ebit=op,
                net=ni,
                margin=r["values"][3],
                cfo=cfo,
                fcf=fcf,
                growth=gr,
                conversion=ratio(cfo, ni) if (ni or 0) > 0 else None,
                equity=f.get("StockholdersEquity"),
                debt=f.get("TotalDebt"),
            )
        )
    latest_year = history[-1]
    sales = latest_year["sales"]
    # Use only four contiguous, complete quarterly observations for LTM.
    quarters = data["quarterly"][-4:]
    base_date = latest_year["date"]
    if (
        len(quarters) == 4
        and quarters[-1]["date"] > base_date
        and all(r["values"][0] is not None for r in quarters)
        and all(
            75
            <= (date.fromisoformat(y["date"]) - date.fromisoformat(x["date"])).days
            <= 105
            for x, y in zip(quarters, quarters[1:])
        )
    ):
        sales = sum(r["values"][0] for r in quarters)
        base_date = quarters[-1]["date"]
        assumptions.append(
            "Starting revenue sums the last four consecutive quarterly observations."
        )
    else:
        assumptions.append("Starting revenue uses the latest annual statement.")
    if any("TotalRevenue" not in r["fields"] for r in rows + quarters):
        assumptions.append("Operating revenue substitutes for missing total revenue.")
    anomalies = screen(dict(rows=[dict(ticker=sy, **r) for r in rows]))["rows"]
    company_value = price * shares if price and shares else None
    summary = dict(
        symbol=sy,
        name=name,
        sector=profile.get("sector"),
        industry=profile.get("industry"),
        fetched=data["fetched"],
        currency=data["currency"],
        quote={k: v for k, v in (stock or {}).items() if k != "closes"},
        price=price,
        fx=fxrate,
        divisor=divisor,
        shares=shares,
        shareDate=share_date,
        balanceDate=bs["date"],
        marketCap=company_value,
        history=history,
        assumptions=assumptions,
        gaps=gaps,
        risk=risk_data,
        anomalies=anomalies,
        financial=financial,
        sources=sources,
        sales=sales,
        baseDate=base_date,
        checks=None if financial else forensic_review(rows),
        facts=dict(annual=rows, quarterly=data["quarterly"]),
    )
    if not financial:
        check = summary["checks"]
        if check["m"] is None:
            gaps.append(
                "Beneish missing components: "
                + ", ".join(k for k, v in check["indices"].items() if v is None)
                + "."
            )
        if check["f"] is None:
            gaps.append(
                "Piotroski missing signals: "
                + ", ".join(k for k, v in check["signals"].items() if v is None)
                + "."
            )
        if check["z"] is None:
            gaps.append(
                "Altman inputs incomplete. Check EBIT, liabilities and working capital."
            )
    financing = not financial and any(
        "financial" in part["name"].lower() for part in rows[-1].get("segments", [])
    )
    if financing:
        gaps.append(
            "The issuer has a financing segment. Consolidated debt can materially understate industrial value. A separate segment appraisal is necessary."
        )
    if not rows[-1].get("segments"):
        gaps.append("Operating revenue split by business segment not provided.")
    if not anomalies:
        gaps.append(
            "Fewer than four complete annual margin records for isolation analysis."
        )
    if (datetime.now(timezone.utc).date() - date.fromisoformat(base_date)).days > 550:
        gaps.append("Sales are more than 550 days old. Valuation withheld.")
        return summary
    if not treasury or not risk_data:
        gaps.append(
            "USD Treasury yield or at least 24 matched monthly return pairs missing. Discount-rate valuation withheld."
        )
        return summary
    rf = treasury["price"]
    beta = clip(risk_data["beta"], 0.4, 2.5)
    ke = rf + beta * 5
    summary.update(rf=rf, usedBeta=beta, ke=ke)
    assumptions.append(
        "Constant spot FX in USD projections. Cost of equity uses the US ten-year yield plus beta × 5 percentage points. The premium is a scenario assumption. Beta is bounded at 0.4 and 2.5."
    )
    if not shares or not company_value or not fxrate or ke <= 0:
        return summary
    if financial:
        return bank(summary, rows, dates, ke)
    debt = b.get("TotalDebt")
    cash = b.get("CashAndCashEquivalents")
    margins = [r["margin"] for r in history[-3:] if r["margin"] is not None]
    rates = [
        ratio(f.get("TaxProvision"), f.get("PretaxIncome"))
        for f in [r["fields"] for r in rows[-3:]]
        if (f.get("PretaxIncome") or 0) > 0
    ]
    rates = [r for r in rates if r is not None and 0 <= r < 1]
    growth = midpoint(r["growth"] for r in history[-3:])
    for key, v in [
        ("cash", cash),
        ("debt", debt),
        ("positive revenue", sales if (sales or 0) > 0 else None),
        ("operating margin", midpoint(margins)),
        ("year-over-year growth", growth),
        ("effective tax rate", midpoint(rates)),
    ]:
        if v is None:
            gaps.append("Missing " + key + " for enterprise valuation.")
    if None in [cash, debt, growth] or not margins or not rates or not (sales or 0) > 0:
        return summary
    tax = median(rates)
    spread = 2
    kd = rf + spread
    wacc = (ke * company_value + kd * (1 - tax) * debt) / (company_value + debt)
    terminal = min(2.5, rf, wacc - 2.5)
    bridge_debt = debt + sum(
        b[k] for k in ["MinorityInterest", "PreferredStockEquity"] if k in b
    )
    summary.update(
        wacc=wacc,
        kd=kd,
        tax=tax * 100,
        debt=debt,
        cash=cash,
        claims=bridge_debt,
        terminal=terminal,
    )
    assumptions.extend(
        [
            "Debt cost = Treasury + 2 percentage points. WACC weights quoted equity and book debt. Terminal growth is the lowest of 2.5%, Treasury yield and WACC less 2.5 points.",
            "Bridge adds reported cash and equivalents and deducts debt plus disclosed minority and preferred balances. Restricted cash, leases and undisclosed claims need review.",
        ]
    )
    if (
        wacc <= 2
        or median(margins) <= 0
        or latest_year["ebit"] is None
        or latest_year["ebit"] <= 0
    ):
        gaps.append(
            "Nonpositive operating profitability or insufficient discount-rate headroom. A turnaround model is required."
        )
        return summary
    g = clip(growth, -10, 20)
    margin = clip(median(margins), 0.1, 80)
    reinvestments = []
    for r in rows[-3:]:
        f = r["fields"]
        dep = val(
            f,
            "DepreciationAndAmortization",
            "ReconciledDepreciation",
            "DepreciationAmortizationDepletion",
        )
        cap = val(f, "CapitalExpenditure", "PurchaseOfPPE")
        wc = f.get("ChangeInWorkingCapital")
        if None not in (dep, cap, wc) and (r["values"][1] or 0) > 0:
            reinvestments.append(
                100 * (abs(cap) - dep - wc) / (r["values"][1] * (1 - tax))
            )
    reinvest = (
        clip(median(reinvestments), 10, 70)
        if reinvestments
        else clip(max(g, 0) / 20 * 100, 10, 70)
    )
    assumptions.append(
        "Reinvestment is "
        + (
            "median (capex − D&A − cash flow change in working capital) / after-tax operating profit"
            if reinvestments
            else "a growth / 20% incremental return assumption because cash-flow components are unavailable"
        )
        + ", bounded to 10–70%."
    )
    assumptions.append(
        "Three-year median revenue growth bounded to −10% to 20%, margin bounded to 0.1–80%, and median usable tax rate. All are model inputs. No guarantee of persistence."
    )
    payload = dict(
        sales=sales,
        shares=shares,
        market=price,
        cash=cash,
        debt=bridge_debt,
        tax=100 * tax,
        reinvest=reinvest,
        wacc=wacc,
        terminal=terminal,
        cagr=g,
        margin=margin,
        mode="monte",
        dg=4,
        dm=min(3, margin / 2),
        dw=1,
        dt=0.5,
    )
    try:
        result = expectations(payload)
    except ValueError as exc:
        gaps.append("Inputs outside supported valuation ranges. " + str(exc))
        return summary
    summary.update(inputs=payload, simulation=result)
    scenarios = []
    for label, shift, weight in [
        ("Bear", -1, 0.25),
        ("Base", 0, 0.5),
        ("Bull", 1, 0.25),
    ]:
        growth_case = g + shift * 4
        margin_case = margin + shift * payload["dm"]
        flows = [
            sales
            * (1 + growth_case / 100) ** i
            * margin_case
            / 100
            * (1 - tax)
            * (1 - reinvest / 100)
            for i in range(1, 6)
        ]
        dcf = compute(
            dict(
                wacc=wacc,
                growth=terminal,
                debt=bridge_debt,
                cash=cash,
                shares=shares,
                **{"y" + str(i + 1): v for i, v in enumerate(flows)},
            )
        )
        scenarios.append(
            dict(
                label=label,
                weight=weight,
                growth=growth_case,
                margin=margin_case,
                fcff=flows,
                price=float(dcf["price"]),
            )
        )
        if shift == 0:
            summary["dcf"] = dcf
    if summary["dcf"]["weight"] is not None and summary["dcf"]["weight"] > 75:
        gaps.append(
            "More than 75% of base enterprise value comes from the discounted perpetuity. Test terminal assumptions."
        )
    summary["cases"] = scenarios
    fair = sum(c["price"] * c["weight"] for c in scenarios)
    if financing or fair <= 0:
        summary["diagnostic"] = True
        gaps.append(
            "Headline value withheld. The consolidated model is diagnostic only. Negative equity residuals mean modeled assets do not cover claims."
        )
    else:
        summary.update(fair=fair, gap=100 * (fair / price - 1))
    assumptions.append(
        "Five-year scenarios use 25/50/25 weights. Cash flows grow at a fixed rate with constant margins. The separate ten-year model uses 10,000 independent triangular draws and seed 42."
    )
    summary["projection"] = project(a, summary)
    if not summary["projection"]:
        gaps.append(
            "Detailed three-statement forecast unavailable. Check working capital, current debt, PP&E, D&A and capex. The scenario DCF uses a separate reinvestment model."
        )
    return summary


def project(a, s):
    # Independent accounting cross-check, anchored to the annual balance sheet.
    keys = [
        "CashAndCashEquivalents",
        "CurrentAssets",
        "CurrentLiabilities",
        "CurrentDebt",
        "NetPPE",
        "TotalAssets",
        "TotalDebt",
        "StockholdersEquity",
    ]
    if not all(k in a for k in keys):
        return None
    cash, ca, cl, current, ppe, assets, debt, equity = [a[k] for k in keys]
    da = val(
        a,
        "DepreciationAndAmortization",
        "ReconciledDepreciation",
        "DepreciationAmortizationDepletion",
    )
    cap = val(a, "CapitalExpenditure", "PurchaseOfPPE")
    sales = s["history"][-1]["sales"]
    if not ppe or not sales:
        return None
    if da is None or cap is None:
        s["assumptions"].append(
            "Forecast-only simplification: missing asset flows. Assume stable PP&E, with maintenance capex and depreciation each 20% of opening PP&E. These are assumptions, not historical figures."
        )
        da = 0.20 * ppe
        cap = da
    wc = ca - cash - cl + current
    other = assets - ca - ppe
    liab = assets - equity - debt - cl + current
    inputs = dict(
        sales=sales,
        cash=cash,
        ppe=ppe,
        debt=debt,
        other=other,
        liab=liab,
        equity=equity,
        wc=wc,
        days=365 * wc / sales,
        rate=s["kd"],
        tax=s["tax"],
        cap=100 * abs(cap) / sales,
        da=100 * da / ppe,
        payout=0,
    )
    for i in range(1, 6):
        inputs.update(
            {
                "units" + str(i): s["inputs"]["cagr"],
                "price" + str(i): 0,
                "margin" + str(i): s["inputs"]["margin"],
                "borrow" + str(i): 0,
            }
        )
    return safe(forecast, inputs)


def bank(s, rows, dates, ke):
    s["assumptions"].append(
        "Financial issuer. Constant-return residual income using common book equity, median ROE, and perpetual growth capped at 2.5%. FCFF and industrial distress scores excluded."
    )

    def book(f):
        return f.get("CommonStockEquity")

    equity = next(
        (book(r["fields"]) for r in reversed(dates) if book(r["fields"]) is not None),
        None,
    )
    roes = []
    for p, r in zip(rows, rows[1:]):
        x, y = book(p["fields"]), book(r["fields"])
        income = val(r["fields"], "NetIncomeCommonStockholders")
        if income is None and not r["fields"].get("PreferredStockEquity"):
            income = r["values"][2]
        if income is not None and x and y and min(x, y) > 0:
            roes.append(200 * income / (x + y))
    if not equity or equity <= 0 or not roes or median(roes) <= 0 or ke <= 1:
        s["gaps"].append(
            "Positive common book value, attributable earnings and sustainable ROE required for the financial issuer model."
        )
        return s
    roe = median(roes)
    g = min(2.5, ke - 1, roe / 2)
    cases = []
    for label, shift, weight in [
        ("Bear", -1, 0.25),
        ("Base", 0, 0.5),
        ("Bull", 1, 0.25),
    ]:
        scenario = roe + shift * min(2, roe / 3)
        price = equity / s["shares"] * (scenario - g) / (ke - g)
        cases.append(
            dict(label=label, margin=scenario, growth=g, price=price, weight=weight)
        )
    fair = sum(c["price"] * c["weight"] for c in cases)
    s.update(
        fair=fair,
        gap=100 * (fair / s["price"] - 1),
        cases=cases,
        roe=roe,
        book=equity,
        terminal=g,
    )
    return s
