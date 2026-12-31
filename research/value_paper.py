"""Generate the working paper from a verified result file."""

from pathlib import Path
import json
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.lib.colors import HexColor

root = Path(__file__).resolve().parents[1]
d = json.loads((root / "app/value.json").read_text())
regions = d["regions"]
r = regions[0]
if round(r["raw"]["mean"], 3) != 1.05 or round(r["sizeGap"]["mean"], 3) != 10.099:
    raise ValueError("Review text for new vintage")
c = Canvas(str(root / "public/value-study.pdf"), pagesize=(595, 842), invariant=1)
c.setTitle("Does book-to-market predict future equity returns?")
c.setAuthor("Folio | Empirical research")
ink = "#102F35"
green = "#006C5B"
gray = "#455F67"
light = "#EFF6F3"
rust = "#AB4626"


def box(x, y, w, h, color):
    c.setFillColor(HexColor(color))
    c.rect(x, 842 - y - h, w, h, stroke=0, fill=1)


def label(x, y, text, size=10, color=ink, font="Helvetica", right=False):
    c.setFont(font, size)
    c.setFillColor(HexColor(color))
    (c.drawRightString if right else c.drawString)(x, 842 - y, str(text))


def page(i, tag, title):
    global y
    box(0, 0, 595, 7, green)
    label(44, 42, "FOLIO    /    EMPIRICAL RESEARCH", 9, green, "Helvetica-Bold")
    label(551, 42, tag.upper(), 9, gray, "Helvetica-Bold", True)
    label(
        44,
        810,
        "GLOBAL EQUITIES     /     WORKING PAPER                                     2010 - 2025",
        8,
        gray,
    )
    label(551, 810, f"{i:02}    /    06", 9, green, "Helvetica-Bold", True)
    box(44, 787, 507, 1, green)
    y = 91
    for line in simpleSplit(title, "Times-Bold", 28, 505):
        label(44, y, line, 28, ink, "Times-Bold")
        y += 32
    y += 2


def end():
    print("Last baseline", y - 28)
    assert y - 28 < 782
    c.showPage()


def para(text, lead=False):
    global y
    font = "Times-Roman" if lead else "Helvetica"
    size = 14 if lead else 11
    for line in simpleSplit(text, font, size, 504):
        label(44, y, line, size, ink if lead else gray, font)
        y += 19 if lead else 15
    y += 13


def sub(t):
    global y
    label(44, y, t, 13, green, "Helvetica-Bold")
    y += 21


def table(head, rows, cols):
    global y
    for i, row in enumerate([head] + rows):
        box(44, y - 14, 507, 21, ink if not i else light if i % 2 else "#FFFFFF")
        for j, (v, x) in enumerate(zip(row, cols, strict=True)):
            label(
                x,
                y,
                v,
                9,
                "#FFFFFF" if not i else ink,
                "Helvetica-Bold" if not i else "Helvetica",
                j > 0,
            )
        y += 21
    y += 16


def f(v):
    return f"{v:.2f}"


def p(v):
    return f"{v:.3f}" if v >= 0.001 else "<.001"


def ci(a):
    return f"[{f(a['lo'])}, {f(a['hi'])}]"


def row(name, a):
    return [name, f(a["mean"]), ci(a), p(a["p"])]


def bars(values, labels):
    global y
    step = 495 / len(values)
    height = 62 / max(abs(v) for v in values)
    for i, v in enumerate(values):
        x = 50 + i * step
        h = height * v
        box(x + 4, y + 75 - max(h, 0), step - 8, abs(h), green if v >= 0 else rust)
        label(x + step / 2 - 11, y + 75 - h + (-4 if h > 0 else 11), f"{v:.1f}", 8, ink)
        label(x + step / 2 - 10, y + 162, labels[i], 8, gray)
    box(46, y + 75, 502, 1, gray)
    y += 195


page(1, "01   /   Main finding", "Does book-to-market predict future equity returns?")
para(
    "The answer depends on company size. From 2010 through 2025, the spread between high and low book-to-market stocks averaged just 1.05 percentage points a year in developed markets. The estimate was too imprecise to establish a broad premium.",
    True,
)
sub("Figure 1     Annualized value spread by size group")
bars(r["sizes"], ["Smallest", "2", "3", "4", "Largest"])
para(
    "Each bar compares value-weighted portfolios in the highest and lowest book-to-market groups within a size bracket. Units are percentage points per year. Each bracket has the same weight in the main estimate."
)
sub("A contrast worth investigating")
para(
    "The smallest group earned a spread of 6.11 points. The largest group earned -3.99. Their paired difference of 10.10 points has a 95% confidence interval of 3.69 to 16.51. This comparison emerged during exploration. An independent sample is needed to confirm it."
)
sub("A tougher prediction test")
para(
    "An expanding forecast of relative portfolio returns made larger squared errors than simply forecasting no differences. The distinction matters. A historical average spread can coexist with poor predictions for the next month."
)
para(
    "This study examines an accounting ratio. It cannot establish whether individual discounted cash flow estimates predict future stock returns."
)
end()
page(2, "02   /   Design", "What information did the portfolios use?")
para(
    "The test follows published portfolios formed each June. It avoids projecting today’s company list or financial statements into the past.",
    True,
)
sub("Data and timing")
para(
    "The Kenneth R. French Data Library supplies monthly USD total returns with dividends. For June of year t, book equity comes from the fiscal year ending in calendar year t-1. The denominator is market equity in December of t-1. June market equity determines size. Negative book equity is excluded. Returns from the new sort begin in July."
)
para(
    "The main sample has 192 months, January 2010 through December 2025. The first six months use the June 2009 sort. January 1995 through December 2009 initializes the forecast. The October 2026 data vintage can reflect revisions. Filing dates, security exits and delisting adjustments cannot be independently audited from these aggregates."
)
sub("How the spread is built")
para(
    "Developed markets have five size brackets crossed with five book-to-market groups. Capitalization breakpoints represent 3%, 7%, 13% and 25% of aggregate market equity. Book-to-market cutoffs use the twentieth through eightieth percentiles in twenty-point increments among large stocks. The smallest stocks receive substantial weight in this design."
)
para(
    "Let R(s,b,t) denote a value-weighted cell. Each month, average across size brackets s to obtain portfolio P(b,t). The primary return is D(t) = P(high,t) - P(low,t). Its annualized mean is 1,200 times the mean monthly decimal spread. The null is that the expected spread is zero. Both legs are rebalanced across size brackets monthly."
)
sub("Inference and design boundaries")
para(
    "Two-sided tests use Newey-West standard errors with six monthly lags, Bartlett weights, a finite-sample correction and normal critical values. A circular block bootstrap samples sixteen twelve-month blocks per draw, preserving synchronous movements across legs. The percentile interval uses 10,000 draws and random seed 42."
)
para(
    "All estimates are gross. A long-short return difference has no self-financing wealth interpretation without collateral assumptions. Short fees, liquidity constraints, turnover and market impact could materially change the smallest-stock results."
)
end()
page(3, "03   /   Geography", "Does the spread travel across markets?")
para(
    "Five of the six developed-market panels had a positive point estimate. Their overlapping constituents make a simple vote count misleading.",
    True,
)
table(
    ["Universe", "Spread", "95% interval", "Raw p", "Holm p", "Size gap"],
    [
        [
            s["name"],
            f(s["raw"]["mean"]),
            ci(s["raw"]),
            p(s["raw"]["p"]),
            p(s["holm"]),
            f(s["sizeGap"]["mean"]),
        ]
        for s in regions
    ],
    [51, 222, 328, 396, 468, 542],
)
para(
    "All spreads and size gaps are in annualized percentage points. Holm adjusts the seven two-sided spread tests. The last column subtracts the largest size group’s value spread from the smallest group’s. Emerging markets use two size and three valuation buckets. Their spread resembles the HML factor by construction."
)
sub("A geographic comparison")
para(
    "North America is the only panel with a negative average spread. Pairing Europe with North America month by month gives a difference of 3.53 points, with a 95% interval of -1.88 to 8.93. The sample cannot distinguish that difference from noise at the conventional five percent level."
)
sub("Did small stocks change the answer?")
para(
    "All seven size gaps were positive. For developed markets the paired test gives p = 0.002 and a Holm-adjusted p = 0.012 across seven size tests. That adjustment covers the geography search within this family only. The size hypothesis arose after inspecting the five bars, so these values understate the wider selection problem."
)
para(
    "The developed size gap averaged 9.81 points in 1995-2009, 6.33 in 2010-2017 and 13.87 in 2018-2025. The early window is a retrospective check and was also used to initialize forecasts. A prospective test would freeze the definition and examine new months without reselecting groups."
)
end()
page(4, "04   /   Prediction", "Could an investor forecast the spread?")
para(
    "In each month the forecasting rule used only returns through the preceding month. The benchmark assigned every valuation bucket the same expected return.",
    True,
)
sub("Figure 2     Annual sum of monthly developed-market spreads, in points")
bars(r["annual"], [str(i) for i in range(2010, 2026)])
para(
    "The chart adds monthly return differences within each year. The sign reversed sharply after 2020. The annualized mean was -0.98 points in 2010-2017 and 3.08 in 2018-2025. Both intervals include zero."
)
sub("Expanding forecast versus a flat cross-section")
para(
    "Subtract the average across valuation groups from each group’s monthly return. Predict each centered return with its expanding historical mean. The first prediction uses 180 months. Each subsequent forecast adds one observation. The competing forecast is zero for every centered return."
)
para(
    "For each month, average the squared forecast errors across groups. Define out-of-sample R-squared as one minus the ratio of total model loss to total benchmark loss. Developed-market R-squared is -1.88%. The mean loss advantage was -199 squared basis points per month (HAC p = 0.276). There is no convincing improvement."
)
sub("What this tells us")
para(
    "The score measures relative returns across all valuation groups. A positive average high-minus-low return alone need not improve this score. Market movements common to all groups cancel. Centering the realized outcome uses no information in the forecast. This historical replay remains sensitive to revised source data."
)
end()
page(5, "05   /   Robustness", "What survives risk adjustment?")
table(
    ["Developed markets", "Estimate", "95% interval", "p"],
    [
        row(name, r[k])
        for name, k in [
            ("Main spread", "raw"),
            ("Equal weights inside cells", "equal"),
            ("Exclude smallest group", "noSmall"),
            ("Intercept without HML", "alpha"),
            ("Six-factor intercept", "full"),
            ("Six-factor intercept excluding smallest", "largeAlpha"),
        ]
    ]
    + [row("Profitability interaction", d["interaction"])],
    [52, 324, 466, 541],
)
para(
    "Estimates are annualized percentage points. The main block-bootstrap interval is [-5.37, 7.46]. Across HAC lag choices of zero, three, six, twelve and eighteen, the main p-value varies from 0.667 to 0.765."
)
sub("Why a positive intercept deserves skepticism")
para(
    "Regress the monthly spread on contemporaneous market excess return, size, profitability, investment and momentum, then add HML. Both intercepts are exploratory. HML shares the book-to-market signal and adding it raises explained variation from 71% to 96%. The six-factor HML loading is 1.09. The intercept measures residual differences between related portfolio designs."
)
para(
    "Removing the smallest group changes the six-factor intercept from 1.45 to -0.25 points. This sensitivity weakens any claim of an implementable abnormal return. A regression on contemporaneous factors also cannot demonstrate forecasting skill."
)
sub("Does profitability separate value from distress?")
para(
    "A separate two-by-four-by-four sort compares extreme book-to-market quartiles within each operating profitability quartile, averaging the two sizes. The four spreads from weak to strong profitability are -0.61, -1.16, -1.40 and -0.61 points. The strong-minus-weak contrast is near zero with wide uncertainty. Different breakpoints and eligibility rules prevent a direct comparison to the main five-by-five spread."
)
sub("Formation-aligned outcomes")
table(
    ["Months", "July starts", "Positive share", "Mean gap", "95% interval"],
    [
        [a["months"], a["n"], f"{100 * a['win']:.1f}%", f(a["mean"]), ci(a)]
        for a in r["horizons"]
    ],
    [52, 180, 295, 388, 541],
)
para(
    "Compound each leg separately from July, then subtract. Gaps are cumulative points. At 24 months there is a second June sort and one overlapping year. HAC lags are zero, zero and one respectively. Small samples make these intervals illustrative."
)
end()
page(6, "06   /   Replication", "How to challenge the result")
sub("Replication checklist")
para(
    "Run research/value.py with the pinned research dependencies. The script verifies 22 input archives against SHA-256 checksums and stops on missing months, duplicate dates, invalid values or changes in vintage. Rolling source URLs may be replaced. Exact reconstruction then requires the matching archives."
)
para(
    "The downloadable ledger contains 1,344 universe-month records, including realized bucket returns, lagged relative forecasts, size spreads and factor returns. Returns are decimals. The study JSON contains regression loadings and uncertainty estimates. Reproduce the main result by averaging the Developed spread column and multiplying by 1,200."
)
sub("The next test for intrinsic value")
para(
    "Before inspecting any new outcome, define the primary signal as enterprise DCF equity value per ordinary share divided by price minus one. Set a fixed valuation date and use only filings published by that date. Match identifiers through delistings, splits, currency changes and share-class conversions. Freeze cost of capital and forecast rules using information available at formation."
)
para(
    "Retain failed valuations in a coverage ledger. Report exclusions by country, size and industry. Separate banks and insurers. Compare the DCF signal with book-to-market and earnings yield on the same eligible stocks. Measure subsequent twelve-month USD total returns including delisting proceeds. Test whether the DCF signal adds explanatory power after size, profitability, industry and country controls."
)
para(
    "These steps describe a proposed security-level extension. The portfolio evidence here cannot answer that question. Reconstructing a surviving-company sample from current listings would change the research population."
)
sub("Sources and methodological references")
for name, url in [
    (
        "Kenneth R. French Data Library  /  international sorts and factors",
        "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html",
    ),
    (
        "French  /  size and book-to-market portfolio definitions",
        "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/tw_5_ports_developed.html",
    ),
    (
        "Fama and French (1992)  /  The Cross-Section of Expected Stock Returns",
        "https://doi.org/10.1111/j.1540-6261.1992.tb04398.x",
    ),
    (
        "Newey and West (1987)  /  HAC covariance estimation",
        "https://doi.org/10.2307/1913610",
    ),
    (
        "Holm (1979)  /  A Simple Sequentially Rejective Multiple Test Procedure",
        "https://www.jstor.org/stable/4615733",
    ),
]:
    label(44, y, name, 10, green)
    c.linkURL(url, (44, 842 - y - 3, 545, 842 - y + 11))
    y += 18
y += 12
para(
    "AI-assisted research draft. Code and prose were generated with Codex. Verify the analysis independently and follow the disclosure rules of any institution receiving this work."
)
end()
c.save()
