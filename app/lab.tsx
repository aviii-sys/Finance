"use client";
import React, { useContext, createContext, useState } from "react";
import { Download, Printer, ArrowRight } from "lucide-react";
import { useUniverse, Firm } from "./universe";

import { ImportQuote } from "./market";
import Valuation from "./valuation";
import { useAutomatic } from "./runs";

type Inputs = Record<string, string>;
type Hit = { page: number; text: string; similarity: number | null };
type Output = {
  base: number;
  impliedGrowth: number | null;
  impliedMargin: number | null;
  cashflows: number[];
  percentiles: Record<string, number>;
  probability: number;
  low: number;
  high: number;
  bins: number[];
  marker: number | null;
  rows: Record<string, number>[];
  shortfall: boolean;
  signals: Record<string, boolean>;
  indices: Record<string, number | null>;
  f: number;
  m: number | null;
  z: number;
  topics: Record<string, Hit[]>;
  pages: number;
  passages: number;
  rank: number;
  price: number;
  equity: number;
  enterprise: number;
  terminal: number;
  weight: number | null;
  rates: number[];
  growths: number[];
  grid: (number | null)[][];
};
const modes = {
  monte: "Monte Carlo",
  reverse: "Reverse DCF",
  dcf: "FCFF DCF",
  forecast: "Three-statement forecast",
  forensic: "Forensic accounting",
  documents: "Document analysis",
};
type Mode = keyof typeof modes;
type Entry = { mode: Mode; inputs: Inputs; result: Output; time: string };
type Book = Record<string, Entry>;
const Workspace = createContext<{
  company: Firm;
  select: (id: string) => void;
  book: Book;
  save: (m: Mode, d: Inputs, r: unknown) => void;
  clear: () => void;
  view: Mode;
  switchMode: (m: Mode) => void;
  link: (name: string) => void;
  linked: string;
  go: (page: number) => void;
}>(null!);
export function Provider({
  children,
  go,
}: {
  children: React.ReactNode;
  go: (n: number) => void;
}) {
  const { firms: companies, slot, choose } = useUniverse();
  const [data, set] = useState<Record<string, Book>>({}),
    [linked, link] = useState(""),
    [view, switchMode] = useState<Mode>("monte");
  const company = companies[slot];
  const id =
    company.symbol +
    "|" +
    company.currency +
    "|" +
    company.history.at(-1)?.date;
  function save(mode: Mode, inputs: Inputs, result: unknown) {
    const key =
      mode === "forecast"
        ? mode + inputs.case
        : mode === "documents"
          ? mode + inputs.filename + inputs.period
          : mode;
    set((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [key]: {
          mode,
          inputs,
          result: result as Output,
          time: new Date().toISOString(),
        },
      },
    }));
  }
  return (
    <Workspace.Provider
      value={{
        company,
        select: (id) => {
          choose(companies.findIndex((f) => f.symbol === id));
          link("");
        },
        linked,
        link,
        book: data[id] || {},
        save,
        clear: () => {
          link("");
          set((s) => ({ ...s, [id]: {} }));
        },
        view,
        switchMode,
        go,
      }}
    >
      {children}
    </Workspace.Provider>
  );
}
const num = (v: number | null) =>
  v == null
    ? "N/A"
    : v.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
const pct = (v: number | null) =>
  v === null ? "No feasible solution" : num(v) + "%";
const common = {
  sales: "Starting revenue",
  shares: "Diluted shares (m)",
  market: "Share price (report currency)",
  cash: "Excess cash & investments",
  debt: "Debt & other claims",
  tax: "Tax (%)",
  reinvest: "NOPAT reinvested (%)",
  wacc: "WACC (%)",
  terminal: "Terminal growth (%)",
  cagr: "Revenue CAGR (%)",
  margin: "EBIT margin (%)",
};
const shocks = {
  dg: "Revenue CAGR ± pp",
  dm: "EBIT margin ± pp",
  dw: "WACC ± pp",
  dt: "Terminal growth ± pp",
};
const opening = {
  sales: "Revenue",
  cash: "Total cash",
  ppe: "Net PP&E",
  wc: "Operating NWC",
  other: "Other assets",
  debt: "Debt",
  liab: "Other liabilities",
  equity: "Book equity",
};
const drivers = {
  rate: "Debt cost (%)",
  tax: "Tax (%)",
  cap: "Capex / sales (%)",
  da: "D&A / opening PP&E (%)",
  payout: "Dividend payout (%)",
  days: "Net working capital days",
};
const historical = {
  sales: "Revenue",
  cost: "Cost of sales",
  net: "Continuing net income",
  cfo: "Operating cash flow",
  assets: "Total assets",
  ca: "Current assets",
  cl: "Current liabilities",
  ltd: "Noncurrent debt",
  ar: "Net receivables",
  ppe: "Net PP&E",
  securities: "Noncurrent securities",
  dep: "Depreciation",
  sga: "SG&A",
};
const extra = {
  opening: "Assets two years earlier",
  issued: "Common issuance proceeds",
  retained: "Retained earnings",
  ebit: "EBIT",
  liabilities: "Total liabilities",
};
const labels: Inputs = {
  ...common,
  ...shocks,
  ...drivers,
  ...extra,
  marketCap: "Market cap",
  case: "Scenario",
  basis: "Sources & assumptions",
  date: "Price date",
  quoteSource: "Quote source",
  sector: "Sector",
  filename: "Document",
  period: "Period",
  query: "Research question",
  kind: "Type",
  growth: "Terminal growth (%)",
};
function label(k: string, m: Mode) {
  if (k.startsWith("now_") || k.startsWith("prev_"))
    return (
      (k.startsWith("now_") ? "Current FY " : "Prior FY ") +
      (historical as Inputs)[k.split("_")[1]]
    );
  if (m === "forecast" && k in opening) return (opening as Inputs)[k];
  const match = k.match(/^(units|price|margin|borrow|y)(\d)$/);
  if (match)
    return (
      "Y" +
      match[2] +
      " " +
      (
        {
          units: "Volume %",
          price: "Price %",
          margin: "EBIT %",
          borrow: "Net debt issued",
          y: "FCFF",
        } as Inputs
      )[match[1]]
    );
  return labels[k] || k;
}
function Fields({
  items,
  values = {},
  prefix = "",
}: {
  items: Inputs;
  values?: Inputs;
  prefix?: string;
}) {
  return (
    <div className="inputs">
      {Object.entries(items).map(([k, l]) => (
        <label key={k}>
          {l}
          <input
            required
            name={prefix + k}
            step="any"
            type="number"
            defaultValue={values[prefix + k] || ""}
          />
        </label>
      ))}
    </div>
  );
}
function Analysis({ entry }: { entry: Entry }) {
  const { mode: m, result: r, inputs: d } = entry;
  const { go, switchMode, link, company } = useContext(Workspace);
  const currency = company.currency;
  const year = company.history.at(-1)!.year;
  if (m === "documents")
    return (
      <section>
        <h2>
          {d.filename} · {d.period}
        </h2>
        <p>
          {r.pages} pages / {r.passages} passages · Extracted evidence,{" "}
          {r.rank
            ? "ranked by word overlap and a local latent semantic model (" +
              r.rank +
              " dimensions)"
            : "ranked by TF-IDF cosine similarity for short documents"}
          . Verify passages in context.
        </p>
        {Object.entries(r.topics).map(([topic, hits]) => (
          <div className="topic" key={topic}>
            <h3>{topic}</h3>
            {hits.length ? (
              hits.map((hit, i) => (
                <blockquote key={i}>
                  {hit.text}
                  <small>
                    {d.filename} · p. {hit.page}{" "}
                    {hit.similarity === null
                      ? "· numeric forward-looking language, speaker unverified"
                      : "· similarity " + hit.similarity.toFixed(3)}
                  </small>
                </blockquote>
              ))
            ) : (
              <p>No matching evidence found.</p>
            )}
          </div>
        ))}
      </section>
    );
  if (m === "forecast")
    return (
      <section>
        <h2>
          {d.case} · FY{year + 1}–{year + 5} forecast
        </h2>
        <p>
          {r.shortfall
            ? "Funding gap detected. Review negative cash balances and specify financing."
            : "Cash remains nonnegative in all forecast years."}
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{currency} m</th>
                {r.rows.map((_, i) => (
                  <th key={i}>FY{year + 1 + i}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.keys(r.rows[0]).map((k, i) => (
                <React.Fragment key={k}>
                  {[0, 7, 14, 21].includes(i) && (
                    <tr>
                      <th colSpan={6}>
                        {i === 0
                          ? "Income statement"
                          : i === 7
                            ? "Cash flow"
                            : i === 14
                              ? "Net balance sheet"
                              : "Reconciliation"}
                      </th>
                    </tr>
                  )}
                  <tr>
                    <td>{k}</td>
                    {r.rows.map((row, j) => (
                      <td key={j}>{num(row[k])}</td>
                    ))}
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <button
          className="btn primary noPrint"
          onClick={() => {
            link(d.case);
            switchMode("dcf");
            go(2);
          }}
        >
          Use forecast in DCF <ArrowRight />
        </button>
      </section>
    );
  if (m === "forensic")
    return (
      <section>
        <h2>Accounting diagnostics · FY{year}</h2>
        <div className="statistics">
          <div>
            Piotroski F<strong>{r.f} / 9</strong>
          </div>
          <div>
            Beneish M<strong>{num(r.m)}</strong>
          </div>
          <div>
            Altman {d.sector === "services" ? "Z″" : "Z"}
            <strong>{num(r.z)}</strong>
          </div>
        </div>
        <p>
          {r.m === null
            ? "Undefined Beneish component. Check zero denominators and gross margins."
            : r.m > -1.78
              ? "Above the −1.78 screening threshold. Inspect the inputs and disclosures."
              : "At or below the −1.78 screening threshold."}{" "}
          These are screening indicators. They cannot establish manipulation or
          insolvency.
        </p>
        <table>
          <tbody>
            {Object.entries(r.signals).map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{v ? "1 · Passed" : "0 · Not met"}</td>
              </tr>
            ))}
            {Object.entries(r.indices).map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{v === null ? "N/A" : v.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  if (m === "dcf")
    return (
      <section>
        <h2>
          DCF value · {currency} {num(r.price)} per share
        </h2>
        <p>
          Enterprise value {currency} {num(r.enterprise)}M · Equity {currency}{" "}
          {num(r.equity)}M · Discounted terminal value {currency}{" "}
          {num(r.terminal)}M · Terminal share{" "}
          {r.weight === null ? "N/A" : pct(r.weight)}
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>WACC / terminal growth</th>
                {r.growths.map((g) => (
                  <th key={g}>{pct(g)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.grid.map((row, i) => (
                <tr key={i}>
                  <td>{pct(r.rates[i])}</td>
                  {row.map((v, j) => (
                    <td key={j}>{num(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {r.weight !== null && r.weight > 75 && (
          <p>Terminal value exceeds 75% of enterprise value.</p>
        )}
      </section>
    );
  return (
    <section>
      <h2>
        {modes[m]} · {currency} {num(r.base)} base value per share
      </h2>
      {m === "monte" && (
        <>
          <p>
            In {pct(r.probability)} of trials, modeled value exceeded the
            entered share price of {currency} {d.market}. This is conditional on
            the input distributions.
          </p>
          <div className="hist">
            {r.bins.map((n, i) => (
              <div
                key={i}
                title={n + " trials"}
                style={{ height: (100 * n) / Math.max(...r.bins) + "%" }}
              />
            ))}
            {r.marker !== null && r.marker >= 0 && r.marker <= 1 && (
              <i style={{ left: 100 * r.marker + "%" }} />
            )}
          </div>
          <div className="between">
            <small>
              {currency} {num(r.low)}
            </small>
            <small>
              {r.marker === null
                ? "Single outcome"
                : r.marker < 0 || r.marker > 1
                  ? "Price outside range"
                  : "Orange line · share price"}
            </small>
            <small>
              {currency} {num(r.high)}
            </small>
          </div>
          <div className="statistics">
            {Object.entries(r.percentiles).map(([k, v]) => (
              <div key={k}>
                {k}
                <strong>
                  {currency} {num(v)}
                </strong>
              </div>
            ))}
          </div>
        </>
      )}
      <h3>What the price implies</h3>
      <p>
        Revenue CAGR at {d.margin}% EBIT margin · <b>{pct(r.impliedGrowth)}</b>
      </p>
      <p>
        EBIT margin at {d.cagr}% revenue CAGR · <b>{pct(r.impliedMargin)}</b>
      </p>
      <p>
        Each solution fixes the other driver. Growth bounds are −99% to 100%.
        Margin must be positive and at most 100%.
      </p>
      <details>
        <summary>Annual base FCFF · {currency} millions</summary>
        <p>{r.cashflows.map(num).join(" / ")}</p>
      </details>
    </section>
  );
}
function Engine({ mode }: { mode: Mode }) {
  const { company, book, save, linked, link } = useContext(Workspace);
  const [scenario, choose] = useState("Base"),
    [sector, sectorSet] = useState(book.forensic?.inputs.sector || "services");
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [dirty, change] = useState(false);
  const [docKey, show] = useState("");
  const last = company.history.at(-1)!,
    prior = company.history.at(-2),
    prev = prior?.year === last.year - 1 ? prior : undefined;
  const currency = company.currency;
  const fieldMap: Inputs = {
    cost: "CostOfRevenue",
    cfo: "OperatingCashFlow",
    assets: "TotalAssets",
    ca: "CurrentAssets",
    cl: "CurrentLiabilities",
    ltd: "LongTermDebt",
    ar: "AccountsReceivable",
    ppe: "NetPPE",
    sga: "SellingGeneralAndAdministration",
    net: "NetIncomeFromContinuingOperationNetMinorityInterest",
    dep: "Depreciation",
    securities: "AvailableForSaleSecurities",
  };
  const autofill: Inputs = {};
  const { runs } = useAutomatic();
  const { firms, slot } = useUniverse();
  const snapshot = runs[company.symbol + "|" + firms[1 - slot].symbol]?.report;
  const [auto] = useState(snapshot);
  const model = auto?.audit.inputs;
  if (model && auto && (mode === "monte" || mode === "reverse")) {
    for (const [k, v] of Object.entries(model))
      if (k !== "mode") autofill[k] = String(v);
    autofill.basis =
      "Automated scenario assumptions · " + auto.stamp + " · see AI report";
    autofill.quoteSource =
      "Yahoo Finance · " +
      company.symbol +
      " · " +
      currency +
      " · " +
      auto.quote.timestamp;
    autofill.date = auto.quote.timestamp!.slice(0, 10);
  }
  for (const [prefix, row] of [
    ["now_", last],
    ["prev_", prev],
  ] as const) {
    if (!row) continue;
    for (const [k, field] of Object.entries(fieldMap))
      if (row.fields[field] != null)
        autofill[prefix + k] = String(row.fields[field]);
  }
  const two = company.history.at(-3);
  if (two?.year === last.year - 2 && two.fields.TotalAssets != null)
    autofill.opening = String(two.fields.TotalAssets);
  for (const [k, field] of Object.entries({
    retained: "RetainedEarnings",
    liabilities: "TotalLiabilitiesNetMinorityInterest",
    ebit: "EBIT",
    ppe: "NetPPE",
    equity: "StockholdersEquity",
    debt: "TotalDebt",
    cash: "CashAndCashEquivalents",
  })) {
    if (
      last.fields[field] != null &&
      (mode === "forecast" || mode === "forensic")
    )
      autofill[k] = String(last.fields[field]);
  }
  const forecasts = Object.values(book).filter((e) => e.mode === "forecast");

  const active = forecasts.find((e) => e.inputs.case === linked);
  const current =
    book[
      mode === "forecast"
        ? mode + scenario
        : mode === "documents"
          ? docKey
          : mode
    ];
  const defaults: Inputs = {
    sales: String(last.values[0] ?? ""),
    now_sales: String(last.values[0] ?? ""),
    prev_sales: String(prev?.values[0] ?? ""),
    ...autofill,
    ...((mode === "reverse"
      ? book.monte
      : mode === "monte"
        ? book.reverse
        : undefined
    )?.inputs || {}),
    ...(current?.inputs || {}),
  };
  const formRef = React.useRef<HTMLFormElement>(null);
  const [source, sourceSet] = useState(defaults.quoteSource || "");
  function apply(price: string, date: string, ref: string) {
    const form = formRef.current!;
    for (const [name, value] of [
      ["market", price],
      ["date", date],
    ]) {
      const field = form.elements.namedItem(name) as HTMLInputElement;
      field.value = value;
    }
    form.querySelector<HTMLInputElement>("input[type=checkbox]")!.checked =
      false;
    sourceSet(ref);
    change(true);
    fail("");
  }
  const run = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get("file");
    form.delete("file");
    const d = Object.fromEntries(form) as Inputs;
    wait(true);
    fail("");
    change(true);
    try {
      let content = "";
      if (file instanceof File) {
        if (file.size > 10 * 1024 * 1024)
          throw Error("Please select a file under 10 MB.");
        d.filename = file.name;
        content = await new Promise<string>((ok, no) => {
          const reader = new FileReader();
          reader.onload = () => ok(String(reader.result).split(",")[1]);
          reader.onerror = () => no(Error("Failed to read file"));
          reader.readAsDataURL(file);
        });
      }
      const response = await fetch("/api/valuation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, ...d, file: content }),
      });
      if (response.status === 413)
        throw Error("Upload exceeds the server limit. Split the file.");
      const result = await response.json();
      if (!response.ok) throw Error(result.error || "Check the inputs.");
      save(mode, d, result);
      show(mode + d.filename + d.period);
      change(false);
      setTimeout(
        () =>
          document
            .getElementById("analysis-result")
            ?.scrollIntoView({ block: "start", behavior: "smooth" }),
        100,
      );
    } catch (err) {
      fail(err instanceof Error ? err.message : "Unable to run the model.");
    } finally {
      wait(false);
    }
  };
  if (mode === "dcf")
    return (
      <>
        {forecasts.length > 0 && (
          <section>
            <label>
              Forecast cash flows{" "}
              <select
                className="select"
                value={linked}
                onChange={(e) => link(e.target.value)}
              >
                <option value="">Manual entry</option>
                {forecasts.map((e) => (
                  <option key={e.inputs.case}>{e.inputs.case}</option>
                ))}
              </select>
            </label>
            <p>
              Choose a completed scenario to transfer its FCFF. Confirm the
              operating and equity bridge assumptions separately.
            </p>
          </section>
        )}
        <Valuation
          currency={currency}
          preset={model}
          key={linked}
          flows={
            active?.result.rows.map((row) => row.FCFF) ??
            auto?.audit.cases?.[1].fcff
          }
          record={(d, r) => save(mode, { ...d, case: linked || "Manual" }, r)}
        />
      </>
    );
  return (
    <>
      <section>
        <h2>{modes[mode]}</h2>
        {model && (mode === "monte" || mode === "reverse") && (
          <p>
            Automatic inputs use ordinary shares as a proxy. Saved manual
            scenarios take precedence.
          </p>
        )}
        <form
          ref={formRef}
          onInput={(e) => {
            if (
              ["market", "date"].includes((e.target as HTMLInputElement).name)
            )
              sourceSet("");
          }}
          onSubmit={run}
          onChange={(e) => {
            change(true);
            fail("");
            const form = e.currentTarget;
            if ((e.target as Element).getAttribute("type") !== "checkbox") {
              const check = form.querySelector<HTMLInputElement>(
                "input[type=checkbox]",
              );
              if (check) check.checked = false;
            }
          }}
        >
          <fieldset disabled={busy}>
            {(mode === "monte" || mode === "reverse") && (
              <>
                <p>
                  Ten-year model · Revenue defaults to the latest annual record.
                  Shared assumptions carry over from the other ten-year model
                  when available. Enter contemporaneous inputs on a consistent
                  share basis. Rates are percentages.
                </p>
                <ImportQuote symbol={company.symbol} apply={apply} />
                {source && (
                  <>
                    <input type="hidden" name="quoteSource" value={source} />
                    <p>Selected snapshot · {source}</p>
                  </>
                )}
                <Fields items={common} values={defaults} />
                {mode === "monte" && (
                  <>
                    <h3>Uncertainty · percentage points</h3>
                    <p>
                      10,000 trials · seed 42. Each driver follows an
                      independent symmetric triangular distribution centered on
                      the input above. Half-widths apply to the full ten-year
                      path. Use zero to fix a driver.
                    </p>
                    <Fields items={shocks} values={defaults} />
                  </>
                )}
                <label>
                  Market price date
                  <input
                    required
                    type="date"
                    name="date"
                    defaultValue={defaults.date}
                  />
                </label>
                <details>
                  <summary>Model equations</summary>
                  <p>
                    Annual FCFF = starting sales × (1 + CAGR)ᵗ × EBIT margin ×
                    (1 − tax) × (1 − reinvestment). Discount ten annual flows at
                    WACC plus a Gordon perpetuity at year ten. Add excess cash,
                    subtract claims and divide by diluted shares. The valuation
                    date is the selected price date. For a recent quote, replace
                    historical starting revenue with contemporaneous trailing
                    sales and use split-adjusted diluted shares. Negative equity
                    outcomes are retained.
                  </p>
                </details>
              </>
            )}
            {mode === "forecast" && (
              <>
                <label>
                  Scenario
                  <select
                    className="select"
                    name="case"
                    value={scenario}
                    onChange={(e) => {
                      choose(e.target.value);
                      setTimeout(() => change(false), 0);
                    }}
                  >
                    {["Base", "Bull", "Bear"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <div key={scenario}>
                  <h3>Opening net balance sheet · {last.date}</h3>
                  <p>
                    Use operating current assets less operating current
                    liabilities as NWC. Exclude cash and debt from NWC. Other
                    balances stay fixed.
                  </p>
                  <Fields items={opening} values={defaults} />
                  <h3>Operating assumptions</h3>
                  <Fields items={drivers} values={defaults} />
                  <p>
                    Sales compound volume and price changes. D&A and interest
                    use opening balances. Negative net issuance repays debt. Tax
                    losses receive no immediate benefit.
                  </p>
                  <div className="scroll">
                    <table className="assumptions">
                      <thead>
                        <tr>
                          <th>FY</th>
                          <th>Volume Δ %</th>
                          <th>Price Δ %</th>
                          <th>EBIT %</th>
                          <th>Net debt issued</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[1, 2, 3, 4, 5].map((i) => (
                          <tr key={i}>
                            <td>{last.year + i}</td>
                            {["units", "price", "margin", "borrow"].map((k) => (
                              <td key={k}>
                                <input
                                  aria-label={label(k + i, mode)}
                                  required
                                  type="number"
                                  step="any"
                                  name={k + i}
                                  defaultValue={defaults[k + i]}
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
            {mode === "forensic" && (
              <>
                <p>
                  Use consolidated annual statements in {currency} millions.
                  Expenses and issuance are positive. Record a zero only when
                  supported. Banks and other financial institutions are
                  excluded.
                </p>
                <select
                  aria-label="Sector"
                  className="select"
                  name="sector"
                  value={sector}
                  onChange={(e) => sectorSet(e.target.value)}
                >
                  <option value="services">Nonmanufacturing · Z″</option>
                  <option value="manufacturing">
                    Public manufacturing · Z
                  </option>
                </select>
                <div className="scroll">
                  <table className="assumptions">
                    <thead>
                      <tr>
                        <th>Line item</th>
                        <th>FY{last.year - 1}</th>
                        <th>FY{last.year}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(historical).map(([k, l]) => (
                        <tr key={k}>
                          <td>{l}</td>
                          {["prev_", "now_"].map((p) => (
                            <td key={p}>
                              <input
                                required
                                aria-label={label(p + k, mode)}
                                type="number"
                                step="any"
                                name={p + k}
                                defaultValue={defaults[p + k]}
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Fields
                  items={
                    sector === "services"
                      ? extra
                      : { ...extra, marketCap: "Current FY market cap" }
                  }
                  values={defaults}
                />
                <p>
                  Additional inputs use FY{last.year} unless marked otherwise.
                  ROA and turnover use opening assets, leverage uses average
                  assets. Beneish uses continuing income less operating cash and
                  separates noncurrent securities from PP&E.
                </p>
              </>
            )}
            {mode === "documents" && (
              <>
                <p>
                  Upload a text-based annual report or call transcript. The app
                  sends it to the Python analysis server, which extracts
                  matching passages without storing the original file. Use plain
                  text for scans after OCR.
                </p>
                <label>
                  Document type
                  <select name="kind" className="select">
                    <option>Annual report</option>
                    <option>Earnings transcript</option>
                  </select>
                </label>
                <div className="inputs">
                  <label>
                    PDF or UTF-8 text
                    <input
                      required
                      name="file"
                      type="file"
                      accept=".txt,.pdf"
                    />
                  </label>
                  <label>
                    Fiscal period
                    <input
                      required
                      name="period"
                      placeholder="Fiscal year or quarter"
                    />
                  </label>
                </div>
                <label>
                  Optional search terms
                  <input
                    name="query"
                    placeholder="e.g. share repurchases and dilution"
                  />
                </label>
                <p>
                  Local limit 10 MB · up to 400 PDF pages. This is extractive
                  text analysis. Text similarity and forward-looking language
                  cannot verify management claims. Form feeds separate
                  plain-text pages.
                </p>
              </>
            )}
            {mode !== "documents" && (
              <label key={"basis" + scenario}>
                Input sources and assumption rationale
                <input
                  name="basis"
                  required
                  defaultValue={defaults.basis}
                  placeholder="Filing, note, price source and scenario rationale"
                />
              </label>
            )}
            <label className="agree">
              <input type="checkbox" required />I confirm this {company.symbol}{" "}
              {mode === "documents" ? "document" : "set of inputs"} for
              analysis.
            </label>
            <button className="btn primary">
              {busy
                ? "Analyzing…"
                : mode === "monte"
                  ? "Run 10,000 trials"
                  : mode === "reverse"
                    ? "Solve implied expectations"
                    : mode === "forecast"
                      ? "Build forecast"
                      : mode === "documents"
                        ? "Analyze document"
                        : "Calculate scores"}
            </button>
          </fieldset>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
      <div id="analysis-result">
        {!dirty && current && <Analysis entry={current} />}
      </div>
    </>
  );
}
function Report() {
  const { company: c, book, clear } = useContext(Workspace);
  const entries = Object.values(book);
  const { firms: companies, screen } = useUniverse();
  const latest = c.history.at(-1)!;
  const currency = c.currency;
  const anomaly = screen?.find((row) => row.ticker === c.symbol);
  const peer = companies.find((v) => v.symbol !== c.symbol)!;
  const warnings = entries.filter(
    (e) =>
      (e.inputs.sales !== undefined &&
        Number(e.inputs.sales) !== latest.values[0]) ||
      (e.inputs.now_sales !== undefined &&
        Number(e.inputs.now_sales) !== latest.values[0]),
  );
  const funding = entries.some(
    (e) => e.mode === "forecast" && e.result.shortfall,
  );
  const linked = book.dcf && book["forecast" + book.dcf.inputs.case];
  const mismatch =
    linked &&
    linked.result.rows.some(
      (r, i) => r.FCFF !== Number(book.dcf.inputs["y" + (i + 1)]),
    );
  const missing = Object.keys(modes).filter(
    (k) => !entries.some((e) => e.mode === k),
  );
  const [confirm, set] = useState(false);
  const [exportUrl, url] = useState("");
  function download() {
    const snapshot = document
      .querySelector("#research-report")!
      .cloneNode(true) as HTMLElement;
    snapshot.querySelectorAll(".noPrint").forEach((el) => el.remove());
    snapshot.querySelectorAll("details").forEach((el) => (el.open = true));
    const styles = Array.from(document.styleSheets)
      .map((s) => {
        try {
          return Array.from(s.cssRules)
            .map((r) => r.cssText)
            .join("\n");
        } catch {
          return "";
        }
      })
      .join("\n");
    const blob = new Blob(
      [
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>' +
          c.symbol +
          " · Research report</title><style>" +
          styles +
          "</style><body><article>" +
          snapshot.outerHTML +
          "</article></body></html>",
      ],
      { type: "text/html" },
    );
    if (exportUrl) URL.revokeObjectURL(exportUrl);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    url(link.href);
    link.download = c.symbol + "-research.html";
    link.click();
  }
  return (
    <>
      <section className="noPrint">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button className="btn primary" onClick={download}>
            <Download />
            Download report
          </button>
          <button className="btn" onClick={() => window.print()}>
            <Printer />
            Print / PDF
          </button>
          {entries.length > 0 && (
            <button
              className="btn"
              onClick={() => {
                if (confirm) {
                  clear();
                  set(false);
                } else set(true);
              }}
            >
              {confirm ? "Confirm clear" : "Clear results"}
            </button>
          )}
        </div>
        <p>
          Includes completed runs and extracted text for {c.symbol} in this tab.
          A rerun replaces the corresponding section. Save before refreshing.
        </p>
      </section>
      <div id="research-report">
        <section className="finding">
          <small>ACADEMIC EQUITY RESEARCH · {c.symbol}</small>
          <h2>
            {c.name} ·{" "}
            {missing.length ? "Interim research report" : "Research report"}
          </h2>
          <p>
            {latest.date} · Revenue {currency} {num(latest.values[0])}M ·
            Operating margin {num(latest.values[3])}% · Net margin{" "}
            {num(latest.values[4])}%.{" "}
            {book.dcf
              ? "The five-year scenario implies " +
                currency +
                " " +
                num(book.dcf.result.price) +
                " per diluted share."
              : "No five-year intrinsic value has been confirmed."}
          </p>
        </section>
        <section>
          <h2>Historical record · {currency} millions</h2>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Sales</th>
                  <th>Operating profit</th>
                  <th>Net income</th>
                </tr>
              </thead>
              <tbody>
                {c.history.map((r) => (
                  <tr key={r.year}>
                    <td>
                      <a href={r.source}>{r.date} ↗</a>
                    </td>
                    {r.values.slice(0, 3).map((v, j) => (
                      <td key={j}>{num(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Annual source links above. Revenue uses operating revenue where
            total revenue is unavailable. Verify consolidation and local
            accounting policies.
          </p>
        </section>
        <section>
          <h2>Peer benchmark and earnings quality</h2>
          {peer.history.length > 0 && (
            <p>
              {peer.name} ·{" "}
              <a href={peer.history.at(-1)!.source}>
                {peer.history.at(-1)!.date} ↗
              </a>{" "}
              · Operating margin {num(peer.history.at(-1)!.values[3])}%. Periods
              and business mix may differ.
            </p>
          )}
          {anomaly && (
            <p>
              The highest model score for {c.symbol} was in{" "}
              <a href={anomaly.source}>FY{anomaly.year} ↗</a>. The net less
              operating income gap was {pct(anomaly.gap)} of revenue. Review
              nonoperating items before extrapolating.
            </p>
          )}
          {warnings.length > 0 && (
            <p role="alert">
              Starting revenue differs from the latest annual record for{" "}
              {warnings.map((e) => modes[e.mode]).join(", ")}. Treat these runs
              as hypothetical.
            </p>
          )}
          {funding && (
            <p role="alert">
              At least one forecast has negative cash. Resolve the financing
              deficit before relying on its valuation.
            </p>
          )}
          {mismatch && (
            <p role="alert">
              The saved DCF cash flows differ from the latest selected forecast.
              Reconcile before relying on the result.
            </p>
          )}
        </section>
        {entries.map((entry, i) => (
          <div key={i}>
            <Analysis entry={entry} />
            <details className="audit" open>
              <summary>
                {modes[entry.mode]} · inputs · {entry.time.slice(0, 10)}
              </summary>
              <dl>
                {Object.entries(entry.inputs).map(([k, v]) => (
                  <div key={k}>
                    <dt>{label(k, entry.mode)}</dt>
                    <dd>{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </div>
        ))}
        <section>
          <h2>Assumptions and missing evidence</h2>
          <p>
            {missing.length
              ? "Pending sections include " +
                missing.map((k) => modes[k as Mode]).join(", ") +
                "."
              : "All modules have a result. Verify comparability before combining them."}
          </p>
          <p>
            Models use independently entered scenarios and may differ in timing
            or assumptions. Five-year DCF uses explicit FCFF. The ten-year model
            assumes constant growth and operating margin. Monte Carlo uses
            independent triangular inputs and 10,000 trials with seed 42.
            Neither model guarantees an outcome.
          </p>
          <p>
            Inputs beyond the historical record are user supplied. Confirm
            source dates, share splits, currencies and accounting basis.
            Academic research only.
          </p>
        </section>
      </div>
    </>
  );
}
export default function Lab({ page }: { page: number }) {
  const { firms: companies, busy } = useUniverse();
  const { company, select, view, switchMode, go } = useContext(Workspace);
  const mode =
    page === 2
      ? view
      : page === 8
        ? "forecast"
        : page === 9
          ? "forensic"
          : "documents";
  return (
    <>
      <div className="between labbar noPrint">
        <div className="seg">
          {companies.map((c) => (
            <button
              key={c.symbol}
              className={company === c ? "on" : ""}
              onClick={() => select(c.symbol)}
            >
              {c.symbol}
            </button>
          ))}
        </div>
        {page !== 11 && (
          <button className="link" onClick={() => go(11)}>
            Research report <ArrowRight />
          </button>
        )}
      </div>
      {page === 2 && (
        <div className="qnav noPrint">
          {(["monte", "reverse", "dcf"] as Mode[]).map((m) => (
            <button
              key={m}
              className={view === m ? "selected" : ""}
              onClick={() => switchMode(m)}
            >
              {modes[m]}
            </button>
          ))}
        </div>
      )}
      {page !== 10 && (
        <p>
          Amounts in {company.currency || "unavailable currency"} millions
          except per share · {company.history.at(-1)?.date}. Confirm all
          imported fields. Revenue uses operating revenue when total revenue is
          unavailable.
        </p>
      )}
      <div key={company.symbol + page}>
        {busy ? (
          <p>Loading statements…</p>
        ) : !company.history.length && page !== 10 ? (
          <section>
            No annual data available for {company.symbol}. Choose another
            listing or retry the feed.
          </section>
        ) : page === 11 ? (
          <Report />
        ) : page !== 10 && company.sector === "Financial Services" ? (
          <section>
            Financial institutions require sector-specific models. Review this
            listing in Financials or Documents.
          </section>
        ) : (
          <Engine key={mode} mode={mode} />
        )}
      </div>
    </>
  );
}
