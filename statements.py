"""Normalize provider observations by actual reporting date and currency."""

import datetime as dt
import json
import math
import re
from urllib.request import Request, urlopen
from urllib.parse import quote

FIELDS = """TotalRevenue OperatingRevenue CostOfRevenue GrossProfit SellingGeneralAndAdministration OperatingExpense
OperatingIncome EBIT EBITDA InterestExpense PretaxIncome TaxProvision NetIncome DilutedEPS DilutedAverageShares
CashAndCashEquivalents CurrentAssets AccountsReceivable Inventory NetPPE TotalAssets CurrentLiabilities
LongTermDebt TotalDebt TotalLiabilitiesNetMinorityInterest RetainedEarnings StockholdersEquity
OperatingCashFlow CapitalExpenditure DepreciationAndAmortization InvestingCashFlow FinancingCashFlow
CashDividendsPaid RepurchaseOfCapitalStock FreeCashFlow ChangeInCash
OrdinarySharesNumber NetIncomeCommonStockholders CommonStockEquity NetIncomeFromContinuingOperationNetMinorityInterest
CommonStockIssuance AvailableForSaleSecurities Depreciation CurrentDebt MinorityInterest PreferredStockEquity
InterestExpenseNonOperating ProvisionForLoanLeaseAndOtherLosses ReconciledDepreciation
DepreciationAmortizationDepletion PurchaseOfPPE ChangeInWorkingCapital""".split()


def normalize(symbol, data):
    records = {"annual": {}, "quarterly": {}}
    segments = {}
    for series in data:
        meta = series.get("meta", {})
        if meta.get("symbol") != [symbol]:
            continue
        name = meta["type"][0]
        for freq in records:
            if not name.startswith(freq) or name[len(freq) :] not in FIELDS:
                continue
            key = name[len(freq) :]
            for point in series.get(name) or []:
                if not point:
                    continue
                value = (point.get("reportedValue") or {}).get("raw")
                currency = point.get("currencyCode")
                date = point.get("asOfDate")
                if not (
                    isinstance(value, (float, int))
                    and math.isfinite(value)
                    and re.fullmatch("[A-Z]{3}", currency or "")
                    and re.fullmatch(r"\d{4}-\d\d-\d\d", date or "")
                ):
                    continue
                if point.get("periodType") not in (
                    None,
                    "",
                    "12M" if freq == "annual" else "3M",
                ):
                    continue
                if (
                    freq == "annual"
                    and key in ("OperatingRevenue", "TotalRevenue")
                    and value > 0
                ):
                    parts = [
                        dict(
                            name=x["segmentName"],
                            value=x["dataValue"] / 1e6,
                            pct=100 * x["dataValue"] / value,
                        )
                        for x in point.get("businessSegmentData") or []
                        if x.get("segmentName")
                        and isinstance(x.get("dataValue"), (float, int))
                    ]
                    if len(parts) > 1:
                        segments[(date, currency, key)] = sorted(
                            parts, key=lambda p: -p["value"]
                        )[:12]
                row = records[freq].setdefault((date, currency), {})
                row[key] = value if key == "DilutedEPS" else value / 1e6
    ranked = sorted(
        [
            (*pair, len(row))
            for group in records.values()
            for pair, row in group.items()
            if len(row) >= 2
        ],
        key=lambda t: (t[0], t[2]),
    )
    if not ranked:
        raise ValueError("No statements found")
    currency = ranked[-1][1]
    result = {
        "symbol": symbol,
        "currency": currency,
        "fetched": dt.datetime.now(dt.timezone.utc).isoformat(),
    }
    for freq, group in records.items():
        rows = []
        for (date, unit), fields in sorted(group.items()):
            if unit != currency:
                continue
            sales, op, net = [
                fields.get(k) for k in ("TotalRevenue", "OperatingIncome", "NetIncome")
            ]
            if sales is None:
                sales = fields.get("OperatingRevenue")
            values = [sales, op, net] + [
                100 * v / sales if v is not None and sales else None for v in (op, net)
            ]
            growth = None
            if freq == "annual" and rows and sales is not None:
                prev = rows[-1]
                days = (
                    dt.date.fromisoformat(date) - dt.date.fromisoformat(prev["date"])
                ).days
                if 340 <= days <= 390 and (prev["values"][0] or 0) > 0:
                    growth = 100 * (sales / prev["values"][0] - 1)
            rows.append(
                dict(
                    date=date,
                    year=int(date[:4]),
                    fields=fields,
                    segments=segments.get(
                        (
                            date,
                            unit,
                            "TotalRevenue"
                            if "TotalRevenue" in fields
                            else "OperatingRevenue",
                        ),
                        [],
                    )
                    if freq == "annual"
                    else [],
                    values=values,
                    growth=[growth],
                    source="https://finance.yahoo.com/quote/"
                    + quote(symbol)
                    + "/financials/",
                )
            )
        result["history" if freq == "annual" else freq] = rows
    return result


def statements(symbol):
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9.&_-]{0,29}", symbol):
        raise ValueError("Invalid symbol")
    path = quote(symbol, safe="")
    types = ",".join(p + k for p in ["annual", "quarterly"] for k in FIELDS)
    now = dt.datetime.now(dt.timezone.utc)
    url = (
        "https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/"
        + path
        + "?symbol="
        + path
        + "&type="
        + types
        + "&period1="
        + str(int((now - dt.timedelta(days=2200)).timestamp()))
        + "&period2="
        + str(int(now.timestamp()))
    )
    with urlopen(
        Request(
            url,
            headers={
                "User-Agent": "Folio/1.0 Equity Research",
                "Accept": "application/json",
            },
        ),
        timeout=9,
    ) as response:
        data = json.load(response)["timeseries"]["result"]
    return normalize(symbol, data or [])


def screen(payload):
    import numpy as np
    from sklearn.ensemble import IsolationForest

    rows = []
    for row in payload["rows"][:20]:
        revenue, op, net = row["values"][:3]
        if revenue and op is not None and net is not None:
            rows.append(
                dict(
                    ticker=row["ticker"],
                    year=row["year"],
                    source=row["source"],
                    operating=100 * op / revenue,
                    gap=100 * (net - op) / revenue,
                )
            )
    if len(rows) < 4:
        return {"rows": []}
    features = np.array([[r["operating"], r["gap"]] for r in rows])
    scores = (
        -IsolationForest(n_estimators=500, random_state=42)
        .fit(features)
        .score_samples(features)
    )
    median = np.median(features[:, 1])
    mad = np.median(abs(features[:, 1] - median))
    for r, score in zip(rows, scores):
        r.update(
            score=float(score),
            robust=float(0.67449 * (r["gap"] - median) / mad) if mad else None,
        )
    return {"rows": sorted(rows, key=lambda r: -r["score"])}
