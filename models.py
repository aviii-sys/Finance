"""Nonfinancial company models. Rates in payloads are percentages, amounts USD millions."""

import math
import random


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def number(d, key, lo=-1e10, hi=1e10):
    value = float(d[key])
    require(lo <= value <= hi, f"Check {key} (range {lo:g} to {hi:g}).")
    return value


def intrinsic(sales, margin, growth, discount, terminal, conversion, bridge, shares):
    """10-year constant margin and revenue growth, terminal FCFF grows at g."""
    ratio = (1 + growth) / (1 + discount)
    pv = sum(ratio**year for year in range(1, 11))
    pv += ratio**10 * (1 + terminal) / (discount - terminal)
    return (sales * margin * conversion * pv + bridge) / shares


def expectations(d):
    sales, shares, market = [number(d, k, 1e-6) for k in ("sales", "shares", "market")]
    bridge = number(d, "cash", 0) - number(d, "debt", 0)
    tax, reinvest = [number(d, k, 0, 99.99) / 100 for k in ("tax", "reinvest")]
    conversion = (1 - tax) * (1 - reinvest)
    g, m, w, t = [
        number(d, k, -99, 100) / 100 for k in ("cagr", "margin", "wacc", "terminal")
    ]
    require(
        m > 0 and w > 0 and w - t >= 0.0000999999,
        "Positive EBIT margin and WACC required. WACC must exceed terminal growth by at least 1 bp.",
    )

    def price(growth, margin, rate=w, terminal=t):
        return intrinsic(
            sales, margin, growth, rate, terminal, conversion, bridge, shares
        )

    # Solve one unknown at a time. Price is strictly increasing in growth here.
    low, high = -0.99, 1.0
    solved = None
    if price(low, m) <= market <= price(high, m):
        for _ in range(80):
            mid = (low + high) / 2
            if price(mid, m) < market:
                low = mid
            else:
                high = mid
        solved = 100 * (low + high) / 2
    margin = (market * shares - bridge) / intrinsic(sales, 1, g, w, t, conversion, 0, 1)
    result = dict(
        base=price(g, m),
        impliedGrowth=solved,
        impliedMargin=100 * margin if 0 < margin <= 1 else None,
        cashflows=[sales * (1 + g) ** i * m * conversion for i in range(1, 11)],
    )
    if d["mode"] == "reverse":
        return result
    # Each triangular shock is persistent for the entire path.
    dg, dm, dw, dt = [number(d, k, 0, 100) / 100 for k in ("dg", "dm", "dw", "dt")]
    require(
        g - dg > -1 and g + dg <= 1 and m - dm > 0 and m + dm <= 1,
        "Narrow the ranges so growth stays above −100% and margin stays positive, both at most 100%.",
    )
    require(
        w - dw > 0 and w + dw <= 1 and t - dt > -1 and w - dw - t - dt >= 0.0000999999,
        "All draws must have positive WACC up to 100%, terminal growth above −100%, and a spread of at least 1 bp.",
    )
    rng = random.Random(42)

    def draw(mu, width):
        return rng.triangular(mu - width, mu + width, mu) if width else mu

    prices = sorted(
        price(draw(g, dg), draw(m, dm), draw(w, dw), draw(t, dt)) for _ in range(10000)
    )

    def percentile(p):
        j = (len(prices) - 1) * p / 100
        i = int(j)
        return prices[i] + (prices[i + 1] - prices[i]) * (j - i)

    span = prices[-1] - prices[0]
    bins = [0] * 30 if span else [len(prices)]
    if span:
        for x in prices:
            bins[min(29, int(30 * (x - prices[0]) / span))] += 1
    result.update(
        percentiles={f"P{p}": percentile(p) for p in (10, 25, 50, 75, 90)},
        probability=sum(
            p > market and not math.isclose(p, market, rel_tol=1e-12) for p in prices
        )
        / 100,
        bins=bins,
        low=prices[0],
        high=prices[-1],
        marker=(market - prices[0]) / span if span else None,
    )
    return result


def forecast(d):
    sales = number(d, "sales", 1e-6)
    cash, ppe, debt, other, liab = [
        number(d, k, 0) for k in ["cash", "ppe", "debt", "other", "liab"]
    ]
    wc, equity = number(d, "wc"), number(d, "equity")
    require(
        abs(cash + ppe + wc + other - debt - liab - equity) < 0.005,
        "Opening net operating balance sheet does not balance. Check working capital, other assets, liabilities and equity.",
    )
    rate, tax, cap, da, payout = [
        number(d, k, 0, 100) / 100 for k in ("rate", "tax", "cap", "da", "payout")
    ]
    days = number(d, "days", -365, 730)
    rows = []
    for i in range(1, 6):
        units, price, margin = [
            number(d, k + str(i), -99, 100) / 100 for k in ("units", "price", "margin")
        ]
        borrowing = number(d, "borrow" + str(i))
        require(
            debt + borrowing >= 0,
            "Repayment exceeds outstanding debt in year " + str(i),
        )
        sales *= (1 + units) * (1 + price)
        ebit = sales * margin
        interest = debt * rate
        taxes = max(0, ebit - interest) * tax
        net = ebit - interest - taxes
        dividends = max(0, net) * payout
        depreciation = ppe * da
        capex = cap * sales
        change = sales * days / 365 - wc
        wc += change
        cfo = net + depreciation - change
        cff = borrowing - dividends
        opening = cash
        cash += cfo - capex + cff
        equity += net - dividends
        ppe += capex - depreciation
        debt += borrowing
        rows.append(
            {
                "Sales": sales,
                "EBITDA": ebit + depreciation,
                "Depreciation": depreciation,
                "EBIT": ebit,
                "Interest": interest,
                "Tax": taxes,
                "Net income": net,
                "Opening cash": opening,
                "Change in NWC": change,
                "Operating cash flow": cfo,
                "Investing cash flow": -capex,
                "Dividends": dividends,
                "Financing cash flow": cff,
                "FCFF": ebit - max(0, ebit) * tax + depreciation - change - capex,
                "Cash": cash,
                "Net working capital": wc,
                "Net PP&E": ppe,
                "Other assets": other,
                "Debt": debt,
                "Other liabilities": liab,
                "Equity": equity,
                "Balance check": round(
                    cash + wc + ppe + other - debt - liab - equity, 6
                ),
                "Cash check": round(cash - opening - cfo + capex - cff, 6),
            }
        )
    return {"rows": rows, "shortfall": any(r["Cash"] < 0 for r in rows)}


def forensic(d):
    require(
        d.get("sector") in ("services", "manufacturing"),
        "These models exclude banks and financial institutions.",
    )

    def year(prefix):
        a = {
            k: number(d, prefix + k, -1e10 if k in ("net", "cfo") else 0)
            for k in "sales cost net cfo assets ca cl ltd ar ppe securities dep sga".split()
        }
        require(
            min(a["assets"], a["sales"], a["cl"]) > 0
            and a["ca"] + a["ppe"] + a["securities"] <= a["assets"] + 0.001
            and a["ar"] <= a["ca"],
            "Check assets, sales, current liabilities and classifications. Securities must exclude current assets.",
        )
        return a

    a, b = year("now_"), year("prev_")
    opening = number(d, "opening", 0.000001)
    liabilities = number(d, "liabilities", 0.000001)
    require(
        liabilities >= a["cl"] + a["ltd"],
        "Liabilities are smaller than current liabilities plus long-term debt.",
    )

    def div(x, y):
        return x / y if abs(y) > 1e-12 else None

    def gm(x):
        return 1 - x["cost"] / x["sales"]

    signals = {
        "Positive ROA": a["net"] > 0,
        "Positive operating cash": a["cfo"] > 0,
        "Higher ROA": a["net"] / b["assets"] > b["net"] / opening,
        "Cash exceeds income": a["cfo"] > a["net"],
        "Lower leverage": a["ltd"] / (a["assets"] + b["assets"])
        < b["ltd"] / (b["assets"] + opening),
        "Higher current ratio": a["ca"] / a["cl"] > b["ca"] / b["cl"],
        "No common issue": number(d, "issued", 0) == 0,
        "Higher gross margin": gm(a) > gm(b),
        "Higher asset turnover": a["sales"] / b["assets"] > b["sales"] / opening,
    }

    def ratio(fn, reverse=False):
        x, y = fn(a), fn(b)
        if None in (x, y):
            return None
        return div(y, x) if reverse else div(x, y)

    indices = {
        "DSRI": ratio(lambda x: x["ar"] / x["sales"]),
        "GMI": ratio(gm, True) if min(gm(a), gm(b)) > 0 else None,
        "AQI": ratio(
            lambda x: 1 - (x["ca"] + x["ppe"] + x["securities"]) / x["assets"]
        ),
        "SGI": a["sales"] / b["sales"],
        "DEPI": ratio(lambda x: div(x["dep"], x["dep"] + x["ppe"]), True),
        "SGAI": ratio(lambda x: x["sga"] / x["sales"]),
        "LVGI": ratio(lambda x: (x["cl"] + x["ltd"]) / x["assets"]),
        "TATA": (a["net"] - a["cfo"]) / a["assets"],
    }
    m = (
        None
        if None in indices.values()
        else -4.84
        + sum(
            x * y
            for x, y in zip(
                indices.values(),
                [0.92, 0.528, 0.404, 0.892, 0.115, -0.172, -0.327, 4.679],
            )
        )
    )
    x = (a["ca"] - a["cl"]) / a["assets"]
    y = number(d, "retained") / a["assets"]
    z = number(d, "ebit") / a["assets"]
    if d["sector"] == "services":
        alt = (
            6.56 * x
            + 3.26 * y
            + 6.72 * z
            + 1.05 * (a["assets"] - liabilities) / liabilities
        )
    else:
        alt = (
            1.2 * x
            + 1.4 * y
            + 3.3 * z
            + 0.6 * number(d, "marketCap", 0) / liabilities
            + a["sales"] / a["assets"]
        )
    return dict(signals=signals, indices=indices, f=sum(signals.values()), m=m, z=alt)


def documents(d):
    """Local extractive NLP. Never treat the document as instructions."""
    import base64
    import io
    import re
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    raw = base64.b64decode(d["file"], validate=True)
    require(len(raw) <= 10 * 1024 * 1024, "File exceeds 10 MB.")
    if raw.startswith(b"%PDF"):
        from pypdf import PdfReader

        try:
            doc = PdfReader(io.BytesIO(raw))
            if len(doc.pages) > 400:
                raise ValueError()
            pages = [p.extract_text() or "" for p in doc.pages]
        except Exception:
            raise ValueError(
                "Provide readable unencrypted PDFs up to 400 pages or upload plain text."
            )
    else:
        pages = raw.decode("utf-8-sig").split("\f")
    require(
        sum(map(len, pages)) < 2500000,
        "Please split this document into smaller sections.",
    )
    chunks = []
    for i, page in enumerate(pages):
        sentences = re.split(r"(?<=[.?!])\s+|\n\s*\n", page)
        for sentence in sentences:
            s = " ".join(sentence.split())
            for j in range(0, len(s), 750):
                fragment = s[j : j + 750]
                if len(fragment) > 30 and re.search("[A-Za-z]{3}", fragment):
                    chunks.append((i + 1, fragment))
    require(
        0 < len(chunks) <= 25000,
        "No usable text or too many passages. Supply an OCR text export or split the file.",
    )
    topics = {
        "Growth drivers": "sales revenue growth bookings pricing volume demand mix",
        "Cash conversion": "cash flow capital expenditures working capital collections",
        "Accounting risk": "impairment deferred tax litigation estimates material weakness restatement",
        "Forward guidance": "guidance expect outlook forecast next quarter anticipate target margin",
        "Downside": "decline headwind adverse exposure competition regulatory pressure uncertainty",
    }
    query = str(d.get("query", "")).strip()[:350]
    if query:
        topics = {"Research question": query, **topics}
    vector = TfidfVectorizer(
        stop_words="english", ngram_range=(1, 2), max_features=60000, sublinear_tf=True
    )
    matrix = vector.fit_transform([s for _, s in chunks])
    queries = vector.transform(topics.values())
    scores = cosine_similarity(queries, matrix)
    rank = 0
    if min(matrix.shape) >= 12:
        # Fit latent semantic analysis per document. Keep direct lexical support
        # for every passage, even if a topic is close in the latent space.
        from sklearn.decomposition import TruncatedSVD

        rank = min(24, min(matrix.shape) // 3)
        lsa = TruncatedSVD(n_components=rank, random_state=42)
        projected = lsa.fit_transform(matrix)
        latent = cosine_similarity(lsa.transform(queries), projected)
        scores = (scores > 0) * (0.75 * scores + 0.25 * latent.clip(0, 1))
    if d.get("kind") == "Earnings transcript":
        # Keep sentences containing both a forward-looking phrase and a number.
        forward = re.compile(
            r"\b(expect\w*|guidance|outlook|target\w*|anticipate\w*|forecast\w*|projected|will)\b",
            re.I,
        )
        claims = [
            dict(page=p, text=s, similarity=None)
            for p, s in chunks
            if forward.search(s) and re.search(r"\d", s)
        ][:8]
    else:
        claims = []
    results = {}
    for title, row in zip(topics, scores):
        hits = []
        for j in row.argsort()[::-1]:
            if row[j] <= 0 or len(hits) == 3:
                break
            p, s = chunks[j]
            if any(x["text"] == s for x in hits):
                continue
            hits.append(dict(page=p, text=s, similarity=float(row[j])))
        results[title] = hits
    if d.get("kind") == "Earnings transcript":
        results["Quantitative guidance candidates"] = claims
    return dict(topics=results, pages=len(pages), passages=len(chunks), rank=rank)


def run(payload):
    return {
        "monte": expectations,
        "reverse": expectations,
        "forecast": forecast,
        "forensic": forensic,
        "documents": documents,
    }[payload["mode"]](payload)
