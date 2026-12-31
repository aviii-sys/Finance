"""Grounded narrative and audit exhibits. Each displayed number comes from a run."""

from datetime import datetime, timezone
from automatic import ratio


def n(v, places=2):
    if v is None:
        return "—"
    return f"{v:,.{places}f}"


def pc(v):
    return "—" if v is None else n(v) + "%"


def report(s):
    h = s["history"]
    a = h[-1]
    c = s["currency"]
    sym = s["symbol"]
    fair = s.get("fair")
    risk = s.get("risk")
    price = s["price"]
    sim = s.get("simulation")
    units = f"{c} millions"
    sections = []

    def add(title, paragraphs=(), columns=(), rows=()):
        sections.append(
            dict(
                title=title,
                text=list(paragraphs),
                columns=list(columns),
                rows=list(rows),
            )
        )

    def series(title, lines, columns=None):
        add(title, (), columns or ["Metric", *[x["date"] for x in h]], lines)

    def source(label, path):
        s["sources"].append(
            dict(
                label=label,
                url="https://finance.yahoo.com/quote/" + sym + "/" + path + "/",
            )
        )

    source("Balance sheet", "balance-sheet")
    source("Cash flow", "cash-flow")
    s["sources"].append(
        dict(
            label="Treasury series",
            url="https://home.treasury.gov/resource-center/data-chart-center/interest-rates",
        )
    )
    thesis = []
    if fair is not None:
        method = (
            "justified price to book"
            if s["financial"]
            else "five-year discounted cash flow"
        )
        direction = "above" if fair > price else "below"
        verdict = "Within the scenario range"
        if price > s["cases"][-1]["price"]:
            verdict = "Price exceeds the bull case"
        if price < s["cases"][0]["price"]:
            verdict = "Price is below the bear case"
        thesis.append(
            f"The weighted {method} estimate is {n(fair)} {c} per share, {pc(abs(s['gap']))} {direction} the converted quote. Test the operating assumptions against the issuer’s disclosures before interpreting the difference."
        )
    else:
        verdict = "Valuation withheld"
        thesis.append(
            "The available data cannot support a defensible per-share estimate. The evidence audit lists the missing conditions."
        )
    if s.get("diagnostic"):
        verdict = "Consolidated DCF requires review"
        thesis[0] = (
            "The consolidated model needs a separate appraisal of assets and claims. Scenario results below are diagnostic only. Negative residuals indicate a shortfall after debt and other claims."
        )
    if a["growth"] is not None:
        thesis.append(
            f"In the year ending {a['date']}, revenue {'rose' if a['growth'] >= 0 else 'fell'} {pc(abs(a['growth']))} to {n(a['sales'])} million {c}."
        )
    if s["financial"]:
        thesis.append(
            "Funding is part of financial operations. The equity model values returns on common book capital and excludes industrial leverage and cash-flow tests."
        )
    elif len(h) > 1 and a["margin"] is not None and h[-2]["margin"] is not None:
        delta = 100 * (a["margin"] - h[-2]["margin"])
        thesis.append(
            f"Operating margin {'expanded' if delta >= 0 else 'contracted'} by {n(abs(delta), 0)} basis points to {pc(a['margin'])}. "
            + (
                "Test whether this gain persists without further cost reductions."
                if delta > 0
                else "A recovery in profitability requires evidence from prices, mix or cost control."
            )
        )
    if not s["financial"] and a["conversion"] is not None:
        thesis.append(
            f"Operating cash flow was {n(a['conversion'])}× net income. "
            + (
                "Review accruals and working capital before treating earnings as distributable cash."
                if a["conversion"] < 1
                else "Check how much of this cash came from temporary working-capital inflows."
            )
        )
    if risk:
        e = risk["event"]
        thesis.append(
            f"The risk model singled out {e['date']}. {sym} returned {pc(e['stock'])} in USD versus {pc(e['market'])} for ACWI. Review the disclosures around this month before assuming the move will repeat."
        )
    segments = s["facts"]["annual"][-1].get("segments", [])
    if segments:
        top = segments[0]
        add(
            "Business exposure",
            [
                f"{top['name']} accounted for {pc(top['pct'])} of reported revenue. Check how pricing and demand in this line affect the group. Segment amounts can include intercompany activity."
            ],
            ["Business segment", units, "Share of sales"],
            [[p["name"], n(p["value"]), pc(p["pct"])] for p in segments],
        )
    lines = []
    for key, label in [
        ("sales", "Revenue"),
        ("growth", "Revenue growth"),
        ("ebit", "Operating profit"),
        ("margin", "Operating margin"),
        ("net", "Net income"),
        ("equity", "Book equity"),
        ("debt", "Total debt"),
        ("cfo", "Operating cash flow"),
        ("fcf", "Free cash flow"),
        ("conversion", "Operating cash / earnings"),
    ]:
        lines.append(
            [label, *[(pc if key in ["growth", "margin"] else n)(x[key]) for x in h]]
        )
    series("Operating history · " + units, lines)
    if s.get("peer"):
        other = s["peer"]["row"]
        add(
            "Selected listing comparison",
            [
                "The comparison uses the second workspace selection. Compare margins only after checking fiscal dates, accounting policies and business mix. This listing does not determine the valuation."
            ],
            ["Listing", "FY end", "Currency", "Operating margin", "Net margin"],
            [
                [
                    sym,
                    a["date"],
                    c,
                    pc(a["margin"]),
                    pc(s["facts"]["annual"][-1]["values"][4]),
                ],
                [
                    s["peer"]["symbol"],
                    other["date"],
                    s["peer"]["currency"],
                    pc(other["values"][3]),
                    pc(other["values"][4]),
                ],
            ],
        )
    if s["anomalies"]:
        out = s["anomalies"][0]
        add(
            "AI earnings review",
            [
                f"The most unusual observation in this issuer’s margin history was FY{out['year']}. Net margin minus operating margin was {n(out['gap'])} percentage points. Reconcile tax, interest and exceptional items before projecting that spread.",
                "The isolation model compares operating margin and the net-to-operating margin gap. A small sample gives a screening priority, not evidence of misconduct.",
            ],
            [
                "Fiscal year",
                "Operating margin",
                "Net less operating",
                "Isolation score",
            ],
            [
                [
                    str(r["year"]),
                    pc(r["operating"]),
                    n(r["gap"]) + " pp",
                    n(r["score"], 3),
                ]
                for r in s["anomalies"]
            ],
        )
    if risk:
        e = risk["event"]
        add(
            "Market risk and stress evidence",
            [
                f"Beta uses {risk['observations']} paired monthly USD returns from {risk['start']} to {risk['end']} against the ACWI ETF. Close-to-close drawdown excludes intramonth losses. A separate Isolation Forest ranks joint returns and beta-adjusted moves.",
                f"The largest anomaly in {e['date']} left a beta-adjusted move of {n(e['residual'])} percentage points. The model cannot identify its cause.",
            ],
            ["Beta", "Correlation", "Annualized volatility", "Maximum drawdown"],
            [
                [
                    n(risk["beta"]),
                    n(risk["correlation"]),
                    pc(risk["vol"]),
                    pc(risk["drawdown"]),
                ]
            ],
        )
        if risk.get("ml"):
            ml = risk["ml"]
            better = ml["mae"] < ml["baseline"]
            comparison = (
                "The model improved on its baseline in the holdout, but the sample is short."
                if better
                else "The model did not beat the simple baseline. Give its point estimate little weight."
            )
            add(
                "AI risk outlook",
                [
                    f"A random forest estimates an absolute next-month move of {pc(ml['move'])} in USD. This estimates magnitude only. {comparison}",
                    f"The forest learned from {ml['train']} historical six-month windows. The final twelve months were held out for sequential one-step tests before refitting on all available data. The benchmark predicts the trailing six-month mean absolute return. Neither forecast sets the intrinsic value.",
                ],
                ["Mean absolute error", "Model", "Baseline"],
                [["Last 12 months", pc(ml["mae"]), pc(ml["baseline"])]],
            )
    if s["checks"]:
        check = s["checks"]
        good = sum(i is True for i in check["signals"].values())
        known = sum(i is not None for i in check["signals"].values())
        add(
            "Financial quality and solvency",
            [
                f"{good} of {known} observable Piotroski signals passed. A complete F-score requires all nine. Beneish uses eight variables with a −1.78 review threshold. Altman Z″ uses book equity and excludes the manufacturing sales term. Treat it as a stress screen.",
                "Piotroski F  "
                + n(check["f"], 0)
                + " / 9    ·    Beneish M  "
                + n(check["m"])
                + "    ·    Altman Z″  "
                + n(check["z"]),
            ],
            ["Signal", "Result", "Beneish input", "Value"],
            [
                [
                    k,
                    ("Pass" if v else "Fail") if v is not None else "—",
                    *(
                        [
                            list(check["indices"])[i],
                            n(list(check["indices"].values())[i], 3),
                        ]
                        if i < 8
                        else ["", ""]
                    ),
                ]
                for i, (k, v) in enumerate(check["signals"].items())
            ],
        )
    if s.get("cases"):
        model = (
            "Common equity scenarios"
            if s["financial"]
            else "Five-year intrinsic valuation"
        )
        details = (
            [
                "The bear and bull cases stress sustainable ROE around its historical median. Justified P/B = (ROE − growth) / (cost of equity − growth)."
            ]
            if s["financial"]
            else [
                "Each case projects constant revenue growth and margin for five years. FCFF equals operating profit after tax multiplied by one minus the reinvestment rate. The terminal perpetuity uses the same reinvestment assumption."
            ]
        )
        if s.get("diagnostic"):
            model = "Consolidated DCF · diagnostic only"
            details.insert(0, thesis[0])
        add(
            model,
            details,
            [
                "Case",
                "Weight",
                "Growth",
                "ROE" if s["financial"] else "EBIT margin",
                "Value · " + c,
                "vs. quote",
            ],
            [
                [
                    x["label"],
                    pc(x["weight"] * 100),
                    pc(x["growth"]),
                    pc(x["margin"]),
                    n(x["price"]),
                    pc(100 * (x["price"] / price - 1)),
                ]
                for x in s["cases"]
            ],
        )
        if s["financial"]:
            add(
                "Bank valuation check",
                [
                    f"Common equity of {n(s['book'])} million {c} and an assumed sustainable ROE of {pc(s['roe'])} drive this result. Check credit quality, regulatory capital and the cost of deposits. The conclusion weakens if credit losses depress ROE below the bear case."
                ],
            )
        else:
            fv = s["dcf"]
            series(
                "Free cash flow · " + units,
                [[x["label"], *[n(v) for v in x["fcff"]]] for x in s["cases"]]
                + [["Base PV", *[n(v) for v in fv["discounted"]]]],
                ["Case", *[f"Year {i}" for i in range(1, 6)]],
            )
            add(
                "Enterprise to equity bridge",
                [
                    f"The discounted terminal value accounts for {pc(fv['weight'])} of enterprise value. A high terminal share increases sensitivity to small discount-rate changes."
                ],
                ["Base case", units],
                [
                    ["PV of five cash flows", n(sum(fv["discounted"]))],
                    ["PV of terminal value", n(fv["terminal"])],
                    ["Enterprise value", n(fv["enterprise"])],
                    ["Add cash", n(s["cash"])],
                    ["Deduct claims", n(s["claims"])],
                    ["Equity value", n(fv["equity"])],
                    ["Ordinary shares · millions", n(s["shares"])],
                    ["Value per share · " + c, n(fv["price"])],
                ],
            )
            series(
                "Sensitivity · " + c + " per share",
                [
                    [pc(w), *[n(v) for v in fv["grid"][i]]]
                    for i, w in enumerate(fv["rates"])
                ],
                ["WACC / g", *[pc(g) for g in fv["growths"]]],
            )
            inp = s["inputs"]
            lines = []
            for key, variable, base, other, fixed in [
                ("impliedGrowth", "revenue growth", "cagr", "EBIT margin", "margin"),
                ("impliedMargin", "EBIT margin", "margin", "growth", "cagr"),
            ]:
                v = sim[key]
                if v is None:
                    lines.append(
                        "No feasible "
                        + variable
                        + " solution within the search bounds."
                    )
                else:
                    lines.append(
                        f"At {pc(inp[fixed])} {other}, the quote implies {pc(v)} {variable}, {n(abs(v - inp[base]))} percentage points {'above' if v >= inp[base] else 'below'} the model input."
                    )
            lines.append(
                "These are separate ten-year solutions. Growth is bounded between −99% and 100%, margin between zero and 100%. They do not jointly identify market expectations."
            )
            add("Reverse DCF · what the price requires", lines)
            add(
                "Monte Carlo · ten-year comparison",
                [
                    f"Modeled value exceeded the quote in {pc(sim['probability'])} of the 10,000 simulations. This is conditional on the assumed distributions. The ten-year central case is {n(sim['base'])} {c}, distinct from the five-year estimate.",
                    f"Triangular half-widths in percentage points: growth ±{n(inp['dg'])}, margin ±{n(inp['dm'])}, WACC ±{n(inp['dw'])}, terminal growth ±{n(inp['dt'])}.",
                ],
                list(sim["percentiles"]),
                [[n(v) for v in sim["percentiles"].values()]],
            )
            if s.get("projection"):
                rows = s["projection"]["rows"]
                add(
                    "Linked financial statements · " + units,
                    [
                        "Independent accounting cross-check from the latest annual close. It holds capex intensity, depreciation rate and working-capital days constant, assumes no dividends or net borrowing and applies modeled sales growth entirely to volume. The DCF above uses a separate reinvestment approach."
                    ]
                    + (
                        ["Projected negative cash requires funding."]
                        if s["projection"]["shortfall"]
                        else []
                    ),
                    ["Annual forecast", *[f"Year {j}" for j in range(1, 6)]],
                    [[k, *[n(row[k]) for row in rows]] for k in rows[0]],
                )
            bull = s["cases"][-1]
            bear = s["cases"][0]
            add(
                "Countercase and monitoring plan",
                [
                    f"The bull case requires {pc(bull['growth'])} growth alongside {pc(bull['margin'])} operating margin. Track both in the next release. Faster growth funded by higher capital intensity may still reduce value.",
                    f"Revisit the downside if annual growth drops below {pc(bear['growth'])} or operating margin falls below {pc(bear['margin'])}. Recheck debt and share count after financing or capital returns.",
                    "If customer balances, off-balance-sheet leases or nonoperating investments are material, reconcile the cash bridge against the notes before using the estimate.",
                ],
            )
    inputs = [
        ["Sales basis", s["baseDate"], n(s["sales"])],
        ["Shares · millions", s["shareDate"] or "—", n(s["shares"])],
        ["Market cap", c + " m", n(s["marketCap"])],
        ["Balance sheet", s["balanceDate"], c + " m"],
        [
            "FX multiplier",
            f"per quote unit · divisor {s['divisor']}",
            n(ratio(s["fx"], s["divisor"]), 7),
        ],
    ]
    for key, label in [
        ("rf", "US ten-year yield"),
        ("ke", "Cost of equity"),
        ("kd", "Pre-tax cost of debt"),
        ("tax", "Effective tax"),
        ("wacc", "WACC"),
        ("terminal", "Perpetual growth"),
    ]:
        if key in s:
            inputs.append([label, "Rate", pc(s[key])])
    if "usedBeta" in s:
        inputs.append(["Beta used", "Bounded", n(s["usedBeta"])])
    if "inputs" in s:
        inputs.append(["Reinvestment", "After-tax EBIT", pc(s["inputs"]["reinvest"])])
    inputs.append(["Price in report currency", c, n(s["price"], 4)])
    add(
        "Assumptions and input audit",
        s["assumptions"],
        ["Input", "Basis", "Value"],
        inputs,
    )
    add(
        "Coverage and limitations",
        s["gaps"]
        + [
            "Provider observations can be restated. Read the audited notes, competitive disclosures and management guidance before drawing a conclusion. This automated run does not independently verify governance, transcripts or credit ratings."
        ],
    )
    return dict(
        symbol=sym,
        name=s["name"],
        sector=s["industry"] or s["sector"] or "Listed equity",
        verdict=verdict,
        thesis=thesis,
        sections=sections,
        stamp=s["fetched"],
        currency=c,
        price=price,
        fair=fair,
        gap=s.get("gap"),
        quote=s["quote"],
        sources=s["sources"],
        audit=s,
    )
