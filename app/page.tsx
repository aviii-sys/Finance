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
import { MarketProvider, QuoteBar } from "./market";
import firms from "./companies.json";
import Review from "./review";
import { BrainCircuit } from "lucide-react";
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
  "Use consolidated US GAAP statements, USD millions and December fiscal years. Cite each historical figure and separate assumptions.",
  "Compare Airbnb and Booking Holdings in online travel. Reconcile differences in the definition of bookings before comparing unit economics.",
  "Collect annual filings and investor presentations. Map revenue drivers, customer acquisition costs and platform competition. Record evidence for and against each moat claim.",
  "Reconcile the statements, opening balances and latest quarter. Review tax effects, one-offs, working capital and operating cash conversion.",
  "Review audit opinions, customer funds, debt maturities, related parties and equity compensation. Document each flag with a filing reference.",
  "Compare eight quarters of management guidance with subsequent results, then evaluate cash allocation and reinvestment.",
  "Confirm the operating drivers, cost of capital and scenario weights before forecasting. Cross-check the DCF with peers and market expectations.",
  "Document probabilities, downside scenarios and events that would invalidate the thesis. Reconcile the rating with the valuation range.",
  "Review source coverage, reconcile the final model and prepare the report, exhibits and defense questions.",
];
const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
function fmt(v: number, m: number) {
  return m > 2
    ? v.toFixed(2) + "%"
    : (v < 0 ? "−" : "") + "$" + nf.format(Math.abs(v)) + "M";
}
function Logo({ i }: { i: number }) {
  return i ? (
    <span className="booking">
      B<span>.</span>
    </span>
  ) : (
    <svg className="air" viewBox="0 0 40 40" aria-label="Airbnb">
      <path
        d="M20 28C17 25 11 19 16 15Q20 12 24 15C29 19 23 25 20 28C16 32 11 38 6 35C1 32 4 26 6 22L14 6Q20 -2 26 6L34 22C36 26 39 32 34 35C29 38 24 32 20 28Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
      />
    </svg>
  );
}
function Legend({ i }: { i: number }) {
  return (
    <span className="legend">
      <i style={{ background: colors[i] }} />
      {firms[i].name}
    </span>
  );
}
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
  const data = [
    [
      "Ticker",
      "Fiscal year",
      "Revenue USD m",
      "Operating income USD m",
      "Net income USD m",
      "Operating margin %",
      "Net margin %",
      "Basis",
      "Source",
    ],
    ...firms.flatMap((f) =>
      f.history.map((r) => [
        f.symbol,
        r.year,
        ...r.values,
        "Consolidated US GAAP",
        r.source,
      ]),
    ),
  ];
  return (
    <a
      className="btn primary"
      href={
        "data:text/csv;charset=utf-8," +
        encodeURIComponent(data.map((row) => row.join(",")).join("\r\n"))
      }
      download="ABNB-BKNG-financials.csv"
    >
      <Download />
      Export CSV
    </a>
  );
}
function ComparisonChart() {
  const [metric, setMetric] = useState(0),
    [bars, toggle] = useState(false),
    [hover, setHover] = useState<number | null>(null),
    [range, setRange] = useState(5);
  const rows = firms.map((f) =>
    f.history.slice(-range).map((r) => r.values[metric]),
  );
  const unit = metric > 2 ? "%" : "B";
  const step = [5000, 2000, 1000, 10, 10][metric],
    lo = Math.min(0, Math.floor(Math.min(...rows.flat()) / step) * step),
    hi = Math.ceil(Math.max(...rows.flat()) / step) * step;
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
                <option key={l} value={j}>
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
                className={range === n ? "on" : ""}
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
            {metric > 2
              ? t + "%"
              : (t < 0 ? "−" : "") + "$" + Math.abs(t) / 1000 + unit}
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
            FY{2026 - range + j}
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
        {hover !== null && (
          <div
            className="tip"
            style={{ left: "clamp(85px," + x(hover) / 10 + "%,100% - 85px)" }}
          >
            FY{2026 - range + hover} · {labels[metric]}
            {rows.map((r, i) => (
              <div key={i} className="between">
                {firms[i].symbol}
                <strong>{fmt(r[hover], metric)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
function Summary({
  year,
  setYear,
  go,
}: {
  year: number;
  setYear: (n: number) => void;
  go: (n: number) => void;
}) {
  return (
    <>
      <div className="cards">
        {firms.map((f, i) => {
          const r = f.history[year],
            series = f.history.slice(0, year + 1).map((o) => o.values[0]);
          const p = series
            .map(
              (v, j) =>
                3 +
                (134 * j) / Math.max(year, 1) +
                "," +
                (47 -
                  (40 * (v - series[0])) /
                    Math.max(1, r.values[0] - series[0])),
            )
            .join(" ");
          return (
            <section
              key={i}
              className="card"
              style={{ "--accent": colors[i] } as React.CSSProperties}
            >
              <div className="between">
                <div className="row">
                  <Logo i={i} />
                  <div>
                    <h2>{f.name}</h2>
                    <small>{f.symbol} &nbsp;·&nbsp; NASDAQ</small>
                  </div>
                </div>
                <a
                  className="arrow"
                  aria-label={"Open " + f.symbol + " filing"}
                  href={r.source}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ArrowUpRight />
                </a>
              </div>
              <div className="between revenue">
                <div>
                  <small>Revenue · FY{r.year}</small>
                  <div className="row">
                    <strong>{fmt(r.values[0], 0)}</strong>
                    <Growth v={r.growth[0]} />
                  </div>
                </div>
                {year > 0 && (
                  <svg
                    viewBox="0 0 140 54"
                    className="spark"
                    aria-label="Revenue since FY2021"
                  >
                    <defs>
                      <linearGradient id={"s" + i} x1="0" y1="0" x2="0" y2="1">
                        <stop stopColor={colors[i]} stopOpacity=".24" />
                        <stop
                          offset="1"
                          stopColor={colors[i]}
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>
                    <polygon
                      points={"3,54 " + p + " 137,54"}
                      fill={"url(#s" + i + ")"}
                    />
                    <polyline
                      points={p}
                      stroke={colors[i]}
                      strokeWidth="2.4"
                      fill="none"
                    />
                    <circle cx="137" cy="7" r="3" fill={colors[i]} />
                  </svg>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <ComparisonChart />
      <section>
        <div className="between">
          <h2>Key metrics</h2>
          <label className="select">
            <select
              aria-label="Fiscal year"
              value={year}
              onChange={(e) => setYear(+e.target.value)}
            >
              {firms[0].history.map((r, j) => (
                <option key={j} value={j}>
                  FY{r.year}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th>
                  <Legend i={0} />
                </th>
                <th>
                  <Legend i={1} />
                </th>
              </tr>
            </thead>
            <tbody>
              {labels.map((l, j) => (
                <tr key={j}>
                  <td>{l}</td>
                  {firms.map((f) => (
                    <td key={f.symbol}>{fmt(f.history[year].values[j], j)}</td>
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
  return (
    <>
      {firms.map((f, i) => (
        <section key={i}>
          <div className="row">
            <Logo i={i} />
            <h2>{f.name}</h2>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>USD millions</th>
                  {f.history.map((r) => (
                    <th key={r.year}>
                      <a href={r.source} target="_blank" rel="noreferrer">
                        FY{r.year} ↗
                      </a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {labels.map((l, j) => (
                  <tr key={j}>
                    <td>{l}</td>
                    {f.history.map((r) => (
                      <td key={r.year}>{fmt(r.values[j], j)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <section>
        <h2>Calculation notes</h2>
        <p>
          Operating margin = operating income ÷ revenue. Net margin = net income
          ÷ revenue. Revenue growth compares the selected year with the prior
          year. FY2021 growth is unavailable. Reported profits include tax
          effects and exceptional items.
        </p>
      </section>
    </>
  );
}
function Library() {
  return (
    <>
      {firms.map((f, i) => (
        <section key={i}>
          <div className="row">
            <Logo i={i} />
            <h2>{f.name}</h2>
          </div>
          {[4, 1].map((j) => (
            <a
              className="file"
              key={j}
              href={f.history[j].source}
              target="_blank"
              rel="noreferrer"
            >
              <FileText />
              <div>
                <strong>FY{j === 4 ? "2025" : "2023"} Form 10-K</strong>
                <p>
                  Consolidated Statements of Operations ·{" "}
                  {j === 4 ? "FY2023–2025" : "FY2021–2022"}
                </p>
              </div>
              <ExternalLink />
            </a>
          ))}
        </section>
      ))}
      <section>
        <h2>Coverage</h2>
        <p>
          These links support the historical dashboard. Quarterly statements,
          investor presentations and management transcripts are still pending.
          Quotes update separately from the historical statements.
        </p>
      </section>
    </>
  );
}
function Research() {
  const [count, setCount] = useState(2);
  useEffect(
    () =>
      setCount(
        Math.min(
          9,
          Math.max(2, Number(localStorage.getItem("folio-stage")) || 2),
        ),
      ),
    [],
  );
  function mark(n: number) {
    setCount(n);
    localStorage.setItem("folio-stage", String(n));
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
  const [value, set] = useState("");
  useEffect(() => set(localStorage.getItem("folio-notes") || ""), []);
  return (
    <section>
      <div className="between">
        <h2>ABNB / BKNG</h2>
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
          localStorage.setItem("folio-notes", e.target.value);
        }}
      />
    </section>
  );
}
export default function Home() {
  const [page, setPage] = useState(7),
    [year, setYear] = useState(4),
    [open, setOpen] = useState(false);
  function go(n: number) {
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
              {[7, 0, 1, 8, 9, 2, 6, 3, 4, 10, 5, 11].map((i) => {
                const p = pages[i];
                let Icon = icons[i];
                return (
                  <div key={p}>
                    {(i === 7 || i === 3 || i === 6) && (
                      <div className="group">
                        {i === 6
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
                <strong>{page === 6 ? "Quant lab" : "Online travel"}</strong>
              </div>
              {page === 6 ? (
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
                    {page === 6
                      ? "Developed markets · 6 factors · Jan 2006 – Dec 2025"
                      : "Airbnb & Booking Holdings / USD millions"}
                  </div>
                </div>
                {page !== 6 && (
                  <button className="verified" onClick={() => go(4)}>
                    <ShieldCheck /> SEC filings
                  </button>
                )}
              </div>
              {[0, 1, 2, 7].includes(page) && <QuoteBar />}
              {page === 6 ? (
                <Quant />
              ) : page === 7 ? (
                <Review go={go} />
              ) : page === 0 ? (
                <Summary year={year} setYear={setYear} go={go} />
              ) : page === 1 ? (
                <Statements />
              ) : page === 2 || page >= 8 ? (
                <Lab page={page} />
              ) : page === 3 ? (
                <Research />
              ) : page === 4 ? (
                <Library />
              ) : (
                <Notes />
              )}
              {page === 6 ? (
                <footer>
                  Academic simulation · Kenneth R. French Data Library · October
                  2026 vintage
                </footer>
              ) : (
                <footer>
                  Academic research · Consolidated US GAAP ·{" "}
                  <button onClick={() => go(4)}>
                    FY2023 & FY2025 Forms 10-K ↗
                  </button>
                </footer>
              )}
            </article>
          </main>
        </div>
      </Provider>
    </MarketProvider>
  );
}
