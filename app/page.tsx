"use client";
import { useState, useEffect } from "react";
import {
  Columns2,
  ChartNoAxesCombined,
  Calculator,
  LibraryBig,
  NotebookPen,
  Download,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChartColumn,
  ChartSpline,
  Menu,
  X,
  Check,
  FileText,
  ClipboardList,
  ExternalLink,
  PanelLeft,
  ShieldCheck,
} from "lucide-react";
import Automatic from "./automatic";
import { ResearchProvider } from "./runs";
import { MarketProvider, QuoteBar } from "./market";
import { Universe, useUniverse, StockPicker, Period } from "./universe";
import Review from "./review";
import { BrainCircuit, Sparkles } from "lucide-react";
import ValueStudy from "./value-study";
import Quant from "./quant";
import { FlaskConical } from "lucide-react";
import Lab, { Provider } from "./lab";
import { Table2, ScanSearch, BookOpen, Files } from "lucide-react";
const labels = [
  "Revenue",
  "Operating income",
  "Net income",
  "Operating margin",
  "Net margin",
];
const colors = ["#098975", "#7661db"];
const pages = [
  "Peer comparison",
  "Financials",
  "Valuation",
  "Research workflow",
  "Source library",
  "Research notes",
  "Factor research",
  "AI filing review",
  "Forecast",
  "Forensics",
  "Documents",
  "Report",
  "AI report",
  "Global value study",
];
const icons = [
  Columns2,
  ChartNoAxesCombined,
  Calculator,
  ClipboardList,
  LibraryBig,
  NotebookPen,
  FlaskConical,
  BrainCircuit,
  Table2,
  ScanSearch,
  BookOpen,
  Files,
  Sparkles,
  ChartSpline,
];
const steps = [
  "Research standards",
  "Peer selection",
  "Business model & moat",
  "Financial normalization",
  "Forensics & governance",
  "Management execution",
  "Forecast & valuation",
  "Risk & investment thesis",
  "Report & viva defense",
];
const detail = [
  "Verify consolidation, reporting standards, currencies and fiscal year ends. Cite each historical figure and separate assumptions.",
  "Confirm that the selected businesses are comparable. Reconcile differences in revenue recognition and business mix.",
  "Collect annual filings and investor presentations. Map revenue drivers, customer acquisition costs and platform competition. Record evidence for and against each moat claim.",
  "Reconcile the statements, opening balances and latest quarter. Review tax effects, one-offs, working capital and operating cash conversion.",
  "Review audit opinions, customer funds, debt maturities, related parties and equity compensation. Document each flag with a filing reference.",
  "Compare eight quarters of management guidance with subsequent results, then evaluate cash allocation and reinvestment.",
  "Confirm the operating drivers, cost of capital and scenario weights before forecasting. Cross-check the DCF with peers and market expectations.",
  "Document probabilities, downside scenarios and events that would invalidate the thesis. Reconcile the rating with the valuation range.",
  "Review source coverage, reconcile the final model and prepare the report, exhibits and defense questions.",
];
const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
function fmt(v: number | null | undefined, m: number) {
  return v == null ? "—" : m > 2 ? v.toFixed(2) + "%" : nf.format(v) + "M";
}
function Legend({ i }: { i: number }) {
  const { firms } = useUniverse();
  return (
    <span className="legend">
      <i style={{ background: colors[i] }} />
      {firms[i].symbol}
    </span>
  );
}
const basis = (r: Period) =>
  r.fields.TotalRevenue != null
    ? "Total revenue"
    : r.fields.OperatingRevenue != null
      ? "Operating revenue"
      : "Revenue unavailable";
const groups = [
  [
    "Income statement",
    "TotalRevenue",
    "OperatingRevenue",
    "CostOfRevenue",
    "GrossProfit",
    "SellingGeneralAndAdministration",
    "OperatingExpense",
    "OperatingIncome",
    "EBIT",
    "EBITDA",
    "InterestExpense",
    "PretaxIncome",
    "TaxProvision",
    "NetIncome",
    "DilutedEPS",
    "DilutedAverageShares",
  ],
  [
    "Balance sheet",
    "CashAndCashEquivalents",
    "AccountsReceivable",
    "Inventory",
    "CurrentAssets",
    "NetPPE",
    "TotalAssets",
    "CurrentLiabilities",
    "LongTermDebt",
    "TotalDebt",
    "TotalLiabilitiesNetMinorityInterest",
    "RetainedEarnings",
    "StockholdersEquity",
  ],
  [
    "Cash flow",
    "OperatingCashFlow",
    "DepreciationAndAmortization",
    "CapitalExpenditure",
    "InvestingCashFlow",
    "FinancingCashFlow",
    "CashDividendsPaid",
    "RepurchaseOfCapitalStock",
    "ChangeInCash",
    "FreeCashFlow",
  ],
];
const pretty = (k: string) => k.replace(/([a-z])([A-Z])/g, "$1 $2");
function Growth({ v }: { v: number | null }) {
  return v === null ? (
    <small>—</small>
  ) : (
    <b className={"growth " + (v < 0 ? "loss" : "")}>
      {v < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
      {Math.abs(v).toFixed(2)}%
    </b>
  );
}
function DownloadCSV() {
  const { firms, pair } = useUniverse();
  const keys = groups.flatMap((g) => g.slice(1));
  const data = [
    [
      "Ticker",
      "Frequency",
      "Period end",
      "Currency",
      "Units",
      ...keys,
      "OperatingMarginPct",
      "NetMarginPct",
      "Summary source",
      "Statement provider",
    ],
    ...firms.flatMap((f) =>
      (["history", "quarterly"] as const).flatMap((freq) =>
        f[freq].map((r) => [
          f.symbol,
          freq === "history" ? "annual" : "quarterly",
          r.date,
          f.currency,
          "millions except EPS",
          ...keys.map((k) => r.fields[k]),
          ...r.values.slice(3),
          r.source,
          f.fetched ? "Yahoo Finance" : "SEC",
        ]),
      ),
    ),
  ];
  return (
    <a
      className="btn primary"
      href={
        "data:text/csv;charset=utf-8," +
        encodeURIComponent(data.map((row) => row.join(",")).join("\r\n"))
      }
      download={pair.replace(",", "-") + "-financials.csv"}
    >
      <Download />
      Export CSV
    </a>
  );
}
function ComparisonChart() {
  const { firms } = useUniverse();
  const mixed = firms[0].currency !== firms[1].currency;
  const [metric, setMetric] = useState(mixed ? 3 : 0),
    [bars, toggle] = useState(false),
    [hover, setHover] = useState<number | null>(null),
    [limit, setRange] = useState(5);
  const years = firms[0].history
    .filter(
      (r) =>
        r.values[metric] != null &&
        firms[1].history.some(
          (b) => b.year === r.year && b.values[metric] != null,
        ),
    )
    .map((r) => r.year)
    .slice(-limit);
  const range = years.length;
  const rows = firms.map((f) =>
    years.map((y) => f.history.find((r) => r.year === y)!.values[metric]!),
  );
  const peak = Math.max(0.0001, ...rows.flat().map(Math.abs));
  const power = 10 ** Math.floor(Math.log10(peak / 5));
  const step = Math.ceil(peak / 5 / power) * power;
  const lo = Math.min(0, Math.floor(Math.min(0, ...rows.flat()) / step) * step),
    hi = Math.max(
      lo === 0 ? step : 0,
      Math.ceil(Math.max(0, ...rows.flat()) / step) * step,
    );
  const x = (j: number) =>
    (bars ? 76 : 6) + (j * (bars ? 848 : 988)) / (range - 1);
  const y = (n: number) => 8 + (210 * (hi - n)) / (hi - lo);
  const ticks = Array.from(
    { length: 1 + (hi - lo) / step },
    (_, j) => hi - j * step,
  );
  return (
    <section>
      <div className="between chartHead">
        <div className="row">
          <h2>Performance</h2>
          <label className="select">
            <select
              aria-label="Metric"
              value={metric}
              onChange={(e) => setMetric(+e.target.value)}
            >
              {labels.map((l, j) => (
                <option key={l} value={j} disabled={mixed && j < 3}>
                  {l}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
        <div className="row">
          <div className="seg">
            {[3, 5].map((n) => (
              <button
                key={n}
                className={limit === n ? "on" : ""}
                onClick={() => setRange(n)}
              >
                {n}Y
              </button>
            ))}
          </div>
          <div className="seg">
            {[ChartSpline, ChartColumn].map((Icon, j) => (
              <button
                key={j}
                aria-label={j ? "Bar chart" : "Line chart"}
                className={!!j === bars ? "on" : ""}
                onClick={() => toggle(!!j)}
              >
                <Icon />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="row legends">
        <Legend i={0} />
        <Legend i={1} />
      </div>
      <p>
        {mixed
          ? "Different reporting currencies. Compare margins only."
          : metric > 2
            ? "Percent"
            : "Amounts in " + firms[0].currency + " millions"}{" "}
        Matched fiscal years · revenue uses operating revenue where total is
        unavailable.
      </p>
      {range < 2 ? (
        <p>At least two shared fiscal years with this metric are required.</p>
      ) : (
        <div
          className="graph"
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setHover(
              Math.min(
                range - 1,
                Math.max(
                  0,
                  Math.round(
                    (((e.clientX - box.left) * 1000) / box.width - x(0)) /
                      (x(1) - x(0)),
                  ),
                ),
              ),
            );
          }}
        >
          {ticks.map((t) => (
            <span key={t} className="tick" style={{ top: y(t) / 2.26 + "%" }}>
              {t.toLocaleString("en-US", {
                notation: "compact",
                maximumSignificantDigits: 3,
              })}
              {metric > 2 ? "%" : ""}
            </span>
          ))}
          <svg
            viewBox="0 0 1000 226"
            preserveAspectRatio="none"
            width="100%"
            height="100%"
            role="img"
            aria-label={labels[metric] + " by year. See Financials for values."}
          >
            {ticks.map((t) => (
              <line
                key={t}
                x2="1000"
                y1={y(t)}
                y2={y(t)}
                stroke="#dfe5e5"
                strokeDasharray={t ? "4 4" : "0"}
              />
            ))}
            {rows.map((r, i) => {
              const d = r
                .map((v, j) => (j ? "L" : "M") + x(j) + " " + y(v))
                .join(" ");
              return (
                <g key={i}>
                  <defs>
                    <linearGradient id={"fill" + i} x1="0" y1="0" x2="0" y2="1">
                      <stop stopColor={colors[i]} stopOpacity=".17" />
                      <stop
                        offset="100%"
                        stopColor={colors[i]}
                        stopOpacity=".01"
                      />
                    </linearGradient>
                  </defs>
                  {bars ? (
                    r.map((v, j) => (
                      <rect
                        key={j}
                        x={x(j) + i * 43 - 42}
                        width="39"
                        y={Math.min(y(0), y(v))}
                        height={Math.abs(y(v) - y(0))}
                        rx="4"
                        fill={colors[i]}
                      />
                    ))
                  ) : (
                    <>
                      <path
                        d={d + " L994 " + y(0) + " L6 " + y(0) + " Z"}
                        fill={"url(#fill" + i + ")"}
                      />
                      <path
                        d={d}
                        stroke={colors[i]}
                        fill="none"
                        strokeWidth="2.8"
                        vectorEffect="non-scaling-stroke"
                        strokeLinejoin="round"
                      />
                    </>
                  )}
                </g>
              );
            })}
          </svg>
          {rows[0].map((_, j) => (
            <button
              key={j}
              className="year"
              style={{ left: x(j) / 10 + "%" }}
              onFocus={() => setHover(j)}
              onBlur={() => setHover(null)}
              onClick={() => setHover(j)}
            >
              FY{years[j]}
            </button>
          ))}
          {!bars &&
            rows.map((r, i) =>
              r.map((v, j) => (
                <i
                  key={i + "-" + j}
                  className="dot"
                  style={{
                    left: x(j) / 10 + "%",
                    top: y(v) / 2.26 + "%",
                    background: colors[i],
                  }}
                />
              )),
            )}
          {hover !== null && hover < range && (
            <div
              className="tip"
              style={{ left: "clamp(85px," + x(hover) / 10 + "%,100% - 85px)" }}
            >
              FY{years[hover]} · {labels[metric]}
              {rows.map((r, i) => (
                <div key={i} className="between">
                  {firms[i].symbol}
                  <strong>{fmt(r[hover], metric)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
function Summary({ go }: { go: (n: number) => void }) {
  const { firms } = useUniverse();
  const years = Array.from(
    new Set(firms.flatMap((f) => f.history.map((r) => r.year))),
  ).sort();
  const [year, setYear] = useState("latest");
  const selected = firms.map((f) =>
    year === "latest"
      ? f.history.at(-1)
      : f.history.find((r) => r.year === +year),
  );
  return (
    <>
      <div className="cards">
        {firms.map((f, i) => {
          const r = selected[i];
          return (
            <section key={f.symbol} className="card">
              <div className="between">
                <h2>{f.name}</h2>
                <Legend i={i} />
              </div>
              {r ? (
                <>
                  <p>
                    {basis(r)} · {r.date}
                  </p>
                  <div className="between revenue">
                    <strong>
                      {f.currency} {fmt(r.values[0], 0)}
                    </strong>
                    <Growth v={r.growth[0]} />
                  </div>
                </>
              ) : (
                <p>No matching annual record.</p>
              )}
            </section>
          );
        })}
      </div>
      <ComparisonChart />
      <section>
        <div className="between">
          <h2>Key metrics</h2>
          <select
            aria-label="Fiscal year"
            className="select"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            <option value="latest">Latest available</option>
            {years.map((y) => (
              <option key={y} value={y}>
                FY{y}
              </option>
            ))}
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                {firms.map((f, i) => (
                  <th key={i}>
                    {f.symbol} · {f.currency} · {selected[i]?.date || "—"}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, j) => (
                <tr key={j}>
                  <td>{l}</td>
                  {selected.map((r, i) => (
                    <td key={i}>{fmt(r?.values[j], j)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="link" onClick={() => go(1)}>
          View full financials <ChevronRight />
        </button>
      </section>
    </>
  );
}
function Statements() {
  const { firms } = useUniverse();
  const [group, set] = useState(0),
    [quarter, quarterly] = useState(false);
  return (
    <>
      <div className="qnav">
        {groups.map(([title], i) => (
          <button
            className={group === i ? "selected" : ""}
            key={i}
            onClick={() => set(i)}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="qnav">
        {["Annual", "Quarterly"].map((l, i) => (
          <button
            key={i}
            className={quarter === !!i ? "selected" : ""}
            onClick={() => quarterly(!!i)}
          >
            {l}
          </button>
        ))}
      </div>
      {firms.map((f) => {
        const rows = quarter ? f.quarterly : f.history;
        return (
          <section key={f.symbol}>
            <h2>
              {f.name} · {f.symbol}
            </h2>
            <p>
              {f.currency || "Currency unavailable"} · Millions except EPS ·
              Period ends as supplied. Dashes indicate missing data.
            </p>
            {!rows.length ? (
              <p>
                No {quarter ? "quarterly" : "annual"} statements available for
                this listing.
              </p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{groups[group][0]}</th>
                      {rows.map((r) => (
                        <th key={r.date}>{r.date}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {groups[group].slice(1).map((k) => (
                      <tr key={k}>
                        <td>{pretty(k)}</td>
                        {rows.map((r) => (
                          <td key={r.date}>
                            {r.fields[k] == null ? "—" : nf.format(r.fields[k])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p>
              <a
                href={
                  "https://finance.yahoo.com/quote/" +
                  encodeURIComponent(f.symbol) +
                  "/" +
                  ["financials", "balance-sheet", "cash-flow"][group] +
                  "/"
                }
                target="_blank"
                rel="noreferrer"
              >
                Yahoo Finance ↗
              </a>
              {!quarter && f.history.some((r) => r.source.includes("sec.gov"))
                ? " · SEC annual income statement figures retained where available."
                : ""}
            </p>
          </section>
        );
      })}
    </>
  );
}
function Library() {
  const { firms } = useUniverse();
  return (
    <>
      {firms.map((f) => (
        <section key={f.symbol}>
          <h2>
            {f.name} · {f.symbol}
          </h2>
          <p>
            {f.history.length} annual and {f.quarterly.length} quarterly
            observations · {f.currency || "Currency unavailable"}
            {f.fetched
              ? " · Retrieved " + new Date(f.fetched).toLocaleString()
              : ""}
          </p>
          {["financials", "balance-sheet", "cash-flow"].map((path, i) => (
            <a
              key={path}
              className="file"
              target="_blank"
              rel="noreferrer"
              href={
                "https://finance.yahoo.com/quote/" +
                encodeURIComponent(f.symbol) +
                "/" +
                path +
                "/"
              }
            >
              <FileText />
              {groups[i][0]} · Yahoo Finance <ExternalLink />
            </a>
          ))}
          {[
            ...new Set(
              f.history
                .map((r) => r.source)
                .filter((url) => url.includes("sec.gov")),
            ),
          ].map((url) => (
            <a
              key={url}
              className="file"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              <FileText />
              SEC annual filing · {url.split("/").pop()}
              <ExternalLink />
            </a>
          ))}
        </section>
      ))}
      <section>
        <h2>Coverage</h2>
        <p>
          Provider data may be standardized or restated. Verify each line
          against issuer filings before relying on it. Summary margins use
          operating revenue when total revenue is unavailable. Prices and
          statement amounts may be in different currencies.
        </p>
      </section>
    </>
  );
}
function Research() {
  const { pair } = useUniverse();
  const groupKey = pair === "ABNB,BKNG" ? "" : "-" + pair;
  const [count, setCount] = useState(2);
  useEffect(
    () =>
      setCount(
        Math.min(
          9,
          Math.max(
            2,
            Number(localStorage.getItem("folio-stage" + groupKey)) || 2,
          ),
        ),
      ),
    [],
  );
  function mark(n: number) {
    setCount(n);
    localStorage.setItem("folio-stage" + groupKey, String(n));
  }
  return (
    <section>
      <h2>{count} of 9 steps confirmed</h2>
      <p>
        Personal checklist saved in this browser. Confirm each stage after
        reviewing the evidence.
      </p>
      {steps.map((s, i) => (
        <details key={i} open={i === count}>
          <summary>
            <span className={i < count ? "done" : ""}>
              {i < count ? <Check /> : i + 1}
            </span>
            {s}
            <ChevronDown />
          </summary>
          <p>{detail[i]}</p>
          {i === count && (
            <button className="btn primary" onClick={() => mark(i + 1)}>
              Confirm review
            </button>
          )}
          {i === count - 1 && i >= 2 && (
            <button className="btn" onClick={() => mark(i)}>
              Reopen step
            </button>
          )}
        </details>
      ))}
    </section>
  );
}
function Notes() {
  const { pair } = useUniverse();
  const groupKey = pair === "ABNB,BKNG" ? "" : "-" + pair;
  const [value, set] = useState("");
  useEffect(
    () => set(localStorage.getItem("folio-notes" + groupKey) || ""),
    [],
  );
  return (
    <section>
      <div className="between">
        <h2>{pair.replace(",", " / ")}</h2>
        <a
          className="btn"
          download="research-notes.md"
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(value)}
        >
          <Download />
          Download
        </a>
      </div>
      <p>Notes are saved in this browser only.</p>
      <textarea
        aria-label="Research notes"
        placeholder="Record a finding, source, counterargument or missing input…"
        value={value}
        onChange={(e) => {
          set(e.target.value);
          localStorage.setItem("folio-notes" + groupKey, e.target.value);
        }}
      />
    </section>
  );
}
export default function Home() {
  return (
    <ResearchProvider>
      <Universe>
        <WorkspacePage />
      </Universe>
    </ResearchProvider>
  );
}
function WorkspacePage() {
  const { firms, pair } = useUniverse();
  const [page, setPage] = useState(7),
    [open, setOpen] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#value-study") setPage(13);
  }, []);
  function go(n: number) {
    if (n === 13 || window.location.hash === "#value-study")
      window.history.replaceState(
        null,
        "",
        window.location.pathname +
          window.location.search +
          (n === 13 ? "#value-study" : ""),
      );
    setPage(n);
    setOpen(false);
    window.scrollTo(0, 0);
  }
  return (
    <MarketProvider>
      <Provider go={go}>
        <div className={open ? "wrap expanded" : "wrap"}>
          {open && (
            <button
              aria-label="Close navigation"
              className="overlay"
              onClick={() => setOpen(false)}
            />
          )}
          <aside>
            <div className="brand">
              <svg viewBox="0 0 36 36">
                <path
                  d="M2 9L19 1L34 8L17 16ZM2 19L9 15.6L17 19.4L27 14.7L34 18L17 26ZM2 29L9 25.5L17 29.5L27 24.7L34 28L17 36Z"
                  fill="currentColor"
                />
              </svg>
              Folio
              <button className="mobile" onClick={() => setOpen(false)}>
                <X />
              </button>
            </div>
            <nav>
              {[12, 7, 0, 1, 8, 9, 2, 13, 6, 3, 4, 10, 5, 11].map((i) => {
                const p = pages[i];
                let Icon = icons[i];
                return (
                  <div key={p}>
                    {(i === 12 || i === 3 || i === 13) && (
                      <div className="group">
                        {i === 13
                          ? "Quant lab"
                          : i === 3
                            ? "Research"
                            : "Equity research"}
                      </div>
                    )}
                    <button
                      className={page === i ? "active" : ""}
                      onClick={() => go(i)}
                    >
                      <Icon />
                      {p}
                    </button>
                  </div>
                );
              })}
            </nav>
            <div className="bottom">
              <div className="row">
                <span className="avatar">FR</span>
                <div>
                  Finance research<small>Personal workspace</small>
                </div>
              </div>
            </div>
          </aside>
          <main>
            <header className="between">
              <div className="row crumbs">
                <button
                  className="mobile"
                  aria-label="Menu"
                  onClick={() => setOpen(true)}
                >
                  <Menu />
                </button>
                <PanelLeft /> <span>Workspace</span>
                <ChevronRight />{" "}
                <strong>
                  {page === 6 || page === 13
                    ? "Quant lab"
                    : pair.replace(",", " / ")}
                </strong>
              </div>
              {page === 13 ? (
                <a className="btn primary" href="/value-study.pdf">
                  <Download /> Paper
                </a>
              ) : page === 6 ? (
                <a className="btn primary" href="/factor-ledger.csv" download>
                  <Download />
                  Monthly ledger
                </a>
              ) : (
                <DownloadCSV />
              )}
            </header>
            <article>
              <div className="between title">
                <div>
                  <h1 className={page === 7 ? "project" : ""}>
                    {page === 7
                      ? "AI-Assisted Equity Research, Financial Statement Analysis & Intrinsic Stock Valuation"
                      : pages[page]}
                  </h1>
                  <div className="subtitle">
                    {page === 13
                      ? "International portfolios · Jan 2010 – Dec 2025"
                      : page === 6
                        ? "Developed markets · 6 factors · Jan 2006 – Dec 2025"
                        : firms
                            .map(
                              (f) =>
                                f.symbol + " · " + (f.currency || f.exchange),
                            )
                            .join(" / ")}
                  </div>
                </div>
                {page !== 6 && page !== 13 && (
                  <button className="verified" onClick={() => go(4)}>
                    <ShieldCheck /> Sources
                  </button>
                )}
              </div>
              {page !== 6 && page !== 13 && (
                <>
                  <StockPicker
                    onPicked={() => {
                      if (page === 7) go(12);
                    }}
                  />
                  <Automatic visible={page === 12} go={go} />
                  {page !== 12 && <QuoteBar />}
                </>
              )}
              {page === 13 ? (
                <ValueStudy />
              ) : page === 12 ? null : page === 6 ? (
                <Quant />
              ) : page === 7 ? (
                <Review key={pair} go={go} />
              ) : page === 0 ? (
                <Summary
                  key={pair + firms.map((f) => f.currency).join()}
                  go={go}
                />
              ) : page === 1 ? (
                <Statements />
              ) : page === 2 || page >= 8 ? (
                <Lab page={page} />
              ) : page === 3 ? (
                <Research key={pair} />
              ) : page === 4 ? (
                <Library />
              ) : (
                <Notes key={pair} />
              )}
              {page === 12 || page === 13 ? null : page === 6 ? (
                <footer>
                  Academic simulation · Kenneth R. French Data Library · October
                  2026 vintage
                </footer>
              ) : (
                <footer>
                  Academic research · Provider data ·{" "}
                  <button onClick={() => go(4)}>Sources ↗</button>
                </footer>
              )}
            </article>
          </main>
        </div>
      </Provider>
    </MarketProvider>
  );
}
