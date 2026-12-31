# AI-Assisted Equity Research, Financial Statement Analysis & Intrinsic Stock Valuation

A Next.js and Python research workspace for listed companies across global exchanges. ABNB and BKNG are the initial pair.

## Run

Use Node 22 and Python 3.12. Run `npm ci`, `uv venv .venv --python 3.12`, `uv pip install -r requirements.txt`, then `npm run dev`. Open http://127.0.0.1:3000. The launcher also starts the Python API on loopback port 8765. For a local production build run `npm run build`, then run `.venv/bin/python api/valuation.py` and `npm start` in separate terminals.

## Automatic research

Choose a search result on the initial page to open the AI report. For a saved selection, click **Generate report**. From other tools a new selection starts research in the background. Refresh reruns the snapshot. Download the standalone HTML, use Print / PDF or export the audit JSON before closing the tab.

The research endpoint accepts a listing and optional comparison symbol. It fetches Yahoo Finance statements, market prices, ACWI, Treasury yield and applicable FX series. It uses completed monthly observations for USD risk estimates. Isolation Forest flags unusual observations. A random forest estimates absolute monthly moves with a 12-month holdout comparison. The quantitative report always includes a rules-based summary.

## Gemini and OpenAI research briefs

Set GEMINI_API_KEY or GOOGLE_API_KEY in the server environment (.env.local for npm run dev on Node 22, or a sensitive Production variable on Vercel followed by a redeploy). Never use a NEXT_PUBLIC_ prefix. GEMINI_MODEL optionally overrides gemini-3.1-flash-lite. Gemini takes priority when configured. Only installations without a Gemini key use OPENAI_API_KEY. OPENAI_MODEL optionally overrides gpt-5.4-mini. Use a model supporting Responses API structured outputs.

Each research run can incur API charges. This public endpoint has a local limit of eight generation attempts per minute per warm Python worker. It is not a global cap. Configure Vercel firewall limits and API project usage alerts before opening paid generation to wider traffic. No key is required for the base quant report.

The server sends the public issuer snapshot, selected comparison, statements and computed exhibits to the configured provider. The OpenAI path disables storage. A failed Gemini request never triggers a second provider. The six-part brief references exhibits and inserts figures from a server-controlled dictionary. Validation checks references and numerical placeholders, but cannot verify the logic of every assertion. Missing credentials, unusable responses or provider failures leave the original report intact with a status message. The brief is included in HTML, print and audit exports.

Operating companies with sufficient evidence receive three five-year DCF scenarios, a sensitivity grid and a separate ten-year reverse DCF and Monte Carlo analysis. The report discloses scenario assumptions, proxies and missing evidence. Financial issuers use a common-equity model. Unsupported valuations are withheld. Provider outages, stale prices, short histories and unverified receipt conversions can limit coverage. Check notes and corporate actions against filings before relying on the analysis.

Run `node tests/automatic.mjs` with the local server running and Playwright Chromium installed. This integration check needs access to market data.

## Evidence

The default historical data in scripts/prepare.py comes from the Consolidated Statements of Operations in the two issuers' FY2023 and FY2025 Forms 10-K. Each source URL is embedded in the script and exported in the CSV. FY2021–22 use the earlier filing. FY2023–25 use the later filing. Run `python3 scripts/prepare.py` from the repository root after a reviewed update. Growth and margin percentages are calculated in Python. Amounts are in millions of USD.

Select Company or Peer to search by company name or exchange-qualified ticker. The pair is remembered in browser storage. Yahoo Finance supplies search results, statement time series, and quote snapshots subject to provider coverage and availability. Financials and CSV export include annual and quarterly income, balance sheet and cash flow fields when published. All monetary statement fields use the reporting currency in millions except per-share data. Share counts are in millions. Total revenue takes priority, with operating revenue used as an explicitly labeled fallback. Periods are aligned by provider end date. Missing values remain missing. The original SEC income statement observations remain the preferred annual basis for the initial issuers. Other issuers use provider data, which must be checked against primary filings. The app fetches statements on selection or reload, with a six-hour edge cache. For different currencies, amount comparisons and direct quote imports are restricted. Manual quote imports do not apply FX conversion. The automated report uses spot FX when available.

The quote feed polls every minute during visible sessions. Yahoo Finance regular-session quotes for supported US symbols fall back to CNBC when unavailable or older than five minutes. The displayed trade can be delayed. Never interpret the poll time as the trade time. Using a quote freezes the price, trading date and provenance in that scenario. Update trailing sales, cash, claims and diluted shares for the price date before using it. The checklist and notes use browser local storage. Manual valuation inputs can be edited by the user and sent to the calculator only on confirmation. Confirmed runs are held in React memory per ticker until the tab is reloaded or closed. Export a report before leaving. The terminal value assumes perpetual growth with year-end discounting. Use only for nonfinancial companies. This is an academic tool.

## Checks

Run `npm test` for valuation unit tests. With the development server running and Playwright Chromium installed, run `node tests/browser.mjs` and `node tests/lab.mjs` for desktop and mobile checks. Run `node tests/global.mjs` to test international search and statement loading. The browser test saves screenshots in the system temporary directory.

## Quant research

The Factor research view reports a retrospective developed-market factor allocation experiment. See [the executed research notebook](research/factor_study.ipynb) for the objective, equations, diagnostics, matched-risk control and limitations.

Use Python 3.12 with `uv venv .venv --python 3.12` and `uv pip install -r research/requirements.txt`. Activate with `source .venv/bin/activate`. Then run

```sh
cd research
python fetch.py
python -m unittest test_study
python study.py
```

Run factor_study.ipynb from the research directory using this same environment. Input ZIPs are retained locally under research/data and excluded from version control. The replication download includes code, report and derived data only. Dartmouth periodically updates the linked ZIPs. The manifest in app/study.json checks exact SHA-256 digests, so replicating with later files requires obtaining the original vintage. Check the input vintage before regenerating any conclusions. The UI narrative describes this specific run.

The ledger reports monthly dates, last estimator month, gross excess, absolute exposure change, largest predicted contribution, six factor positions, six risk fractions, net excess, total return, compounded wealth and drawdown. Returns are decimal. The prefix erc denotes equal risk contribution and equal denotes equal factor weights.

## AI filing review

Run `python3 scripts/prepare.py` then `.venv/bin/python research/screen.py` from the project root to reproduce the offline Isolation Forest ranking. Ten firm-years are suitable for exploratory review only. The explanation of the FY2023 Airbnb tax item comes from Note 14 of its annual filing. No AI service keys or external inference are required.

## Research workflow and limits

1. In Valuation, set the ticker and enter dated user assumptions. Monte Carlo draws 10,000 independent triangular sets of four drivers with seed 42. Each draw holds the annual growth and margin constant for the full ten years. No rejection sampling is used. The complete bounds must obey the model domain. Percentiles use linear interpolation. Probability represents the fraction of simulated values strictly exceeding the input price. These are hypothetical distributions.
2. Reverse DCF fixes one driver at a time. Bisection solves for revenue CAGR, and division by the linear margin coefficient solves for operating margin. Cash flows are year-end. A single price does not identify a unique growth and margin pair. Both ten-year tools default to the latest available annual sales. Update financial inputs to match the valuation date. Align shares, prices, debt, FX and stock splits before interpreting the result.
3. Forecast projects five years under user-entered Base, Bull and Bear cases. The simplified net balance sheet groups noncash operating current assets and operating liabilities into NWC. PP&E rolls forward with capex and depreciation. Taxes have no loss carryforward. Other balances stay fixed. Repayments cannot exceed opening debt. A negative cash balance signals missing financing. The FCFF DCF tab transfers five forecast cash flows and independently takes claims, cash, shares, WACC and growth.
4. Forensics compares the latest annual period with the prior fiscal year and takes assets from two fiscal years earlier for opening denominators. Piotroski uses continuing income and common issuance proceeds. Adjust for noncash issues if needed. Beneish uses eight indices, with noncurrent securities excluded from low-quality assets, and flags M above −1.78 per the research brief. Ratios with undefined denominators give N/A. Altman uses book equity for the nonmanufacturing Z-double-prime without the emerging-market intercept and market equity for the public manufacturing variant. No score is a calibrated probability.
5. Documents accepts text PDFs and UTF-8 plain text. It ranks passages by TF-IDF similarity. For matrices with at least 12 rows and columns, truncated SVD adds a 25% latent semantic component with a lexical overlap gate. Numeric transcript guidance candidates are extracted with rules and require speaker and period verification. Text extraction is local when running on localhost. The Python server receives the selected file, processes it in memory and returns excerpts. Avoid untrusted files. There is no OCR or generative API. The server accepts up to 10 MB of file content locally. Hosted proxies can impose smaller limits.
6. Report builds a per-company evidence summary, calculations, source links, missing sections and input appendix. Download standalone HTML or use print to PDF. Exports contain excerpts and user inputs. Report status tracks completed modules, not evidence quality. Editing a form does not replace a confirmed run until submitting it again. Browser refresh clears the report.

### Methods references

- [Piotroski score components, Appendix 1](https://efmaefm.org/0EFMAMEETINGS/EFMA%20ANNUAL%20MEETINGS/2019-Azores/papers/EFMA2019_0307_fullpaper.pdf#page=30)
- [Beneish indices, ICMAI financial analysis material](https://www.icmai.in/upload/Students/Syllabus2022/Inter_Stdy_Mtrl/P11_Rev.pdf#page=189)
- [Altman score variants, Datastream expressions](https://bigiavi.sba.unibo.it/en/catalogues-and-online-resources/workspace-datastream/datastream-expressions-and-functions/%40%40download/file/Datastream%20expressions%20and%20functions.pdf#page=19)

## Global value study

Open [the interactive research study](https://finance-beryl-pi.vercel.app/#value-study) or [read the working paper](public/value-study.pdf). See [replication notes and data dictionary](research/VALUE.md) for the forecast design, sample, source checksums and offline tests. The [standalone package](public/value-replication.zip) includes the ledger, estimates, scripts and paper.
