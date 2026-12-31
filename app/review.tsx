import { useState } from "react";
import { useUniverse } from "./universe";
import firms from "./companies.json";
export default function Review({ go }: { go: (i: number) => void }) {
  const [ticker, set] = useState("Both");
  const { firms: pair, screen: rows } = useUniverse();
  if (!rows)
    return (
      <section>
        <h2>Analyzing annual margins…</h2>
      </section>
    );
  if (!rows.length)
    return (
      <section>
        <h2>Insufficient comparable statements</h2>
        <p>
          The model requires at least four observations with revenue, operating
          income and net income.
        </p>
        <button className="btn" onClick={() => go(1)}>
          Review financials
        </button>
      </section>
    );
  const selected = rows.filter((r) => ticker === "Both" || r.ticker === ticker);
  const lead = selected[0] || rows[0];
  const tax = lead.ticker === "ABNB" && lead.year === 2023;
  return (
    <>
      <div className="qnav">
        {["Both", ...pair.map((f) => f.symbol)].map((t) => (
          <button
            key={t}
            disabled={t !== "Both" && !rows.some((r) => r.ticker === t)}
            className={ticker === t ? "selected" : ""}
            onClick={() => set(t)}
          >
            {t === "Both" ? "Both companies" : t}
          </button>
        ))}
      </div>
      <section className="finding">
        <small>ISOLATION FOREST &nbsp; / &nbsp; PRIORITY FOR REVIEW</small>
        <h2>
          {lead.ticker} · FY{lead.year}
        </h2>
        <p>
          Net margin was {Math.abs(lead.gap).toFixed(2)} percentage points{" "}
          {lead.gap < 0 ? "below" : "above"} operating margin.{" "}
          {tax
            ? "Airbnb attributes much of its tax benefit to a deferred tax valuation allowance release. Check the recurring tax rate before forecasting cash flow."
            : "Reconcile net interest, nonoperating items and taxes before extrapolating earnings."}
        </p>
        <a
          style={{ display: "inline-block", color: "#b8edac", marginTop: 14 }}
          href={tax ? firms[0].history[0].source : lead.source}
          target="_blank"
          rel="noreferrer"
        >
          {tax
            ? "Read FY2023 Form 10-K · Note 14"
            : "Review the consolidated statements"}{" "}
          ↗
        </a>
      </section>
      <section>
        <h2>Earnings quality review</h2>
        <p>
          The model ranks unusual margin patterns. Select a fiscal year to
          inspect the statement source. Revenue uses operating revenue when
          total revenue is unavailable.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Filing",
                  "Operating margin",
                  "Net less operating",
                  "Robust z",
                  "Model score",
                ].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {selected.map((r) => (
                <tr key={r.ticker + r.year}>
                  <td>
                    <a target="_blank" rel="noreferrer" href={r.source}>
                      {r.ticker} {r.year} ↗
                    </a>
                  </td>
                  <td>{r.operating.toFixed(2)}%</td>
                  <td>{r.gap.toFixed(2)} pp</td>
                  <td>{r.robust?.toFixed(2) ?? "—"}</td>
                  <td>{r.score.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details>
          <summary>How to interpret the screen</summary>
          <p>
            Python fits an unsupervised Isolation Forest with 500 trees and seed
            42 across {rows.length} company-years. It uses operating margin and
            (net income − operating income) ÷ revenue. Higher scores indicate
            unusual combinations. Filtering changes the view only.
          </p>
          <p>
            Robust z compares the margin gap to its pooled median, scaled by
            0.67449 divided by median absolute deviation. Both diagnostics use
            the full sample, including later years. This small retrospective
            sample cannot establish fraud, validate prediction accuracy or
            support a trading signal.
          </p>
        </details>
      </section>
      <section>
        <h2>From reported earnings to intrinsic value</h2>
        <p>
          Start with operating profit after normalized tax. Add depreciation and
          amortization, then deduct capital expenditures and increases in
          operating working capital. Those inputs still require confirmation. No
          forecast is inferred from the anomaly score.
        </p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button className="btn" onClick={() => go(1)}>
            Review financials
          </button>
          <button className="btn primary" onClick={() => go(2)}>
            Test a DCF scenario
          </button>
        </div>
      </section>
    </>
  );
}
