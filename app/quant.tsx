"use client";
import { useState } from "react";
import study from "./study.json";
const f = (n: number) => n.toFixed(3);
const metrics = [
  ["Annualized Sharpe", "sharpe", ""],
  ["Compound annual growth", "cagr", "%"],
  ["Annualized excess volatility", "vol", "%"],
  ["Maximum drawdown", "drawdown", "%"],
  ["Worst 5% of months · mean", "es", "%"],
  ["Annual exposure traded", "traded", "×"],
  ["Largest predicted risk share · mean", "concentration", "%"],
] as const;
function Chart() {
  const [dd, set] = useState(false);
  const [idx, pick] = useState(study.series.length - 1);
  const series = study.series;
  const format = (n: number) =>
    dd ? (100 * n).toFixed(1) + "%" : "$" + n.toFixed(2);
  const ticks = dd
    ? [0, -0.05, -0.1, -0.15, -0.2]
    : [3.5, 3, 2.5, 2, 1.5, 1, 0.5];
  const y = (n: number) =>
    (200 * (ticks[0] - n)) / (ticks[0] - ticks[ticks.length - 1]);
  const x = (i: number) => (1000 * i) / (series.length - 1);
  const start = dd ? 3 : 1;
  return (
    <section>
      <div className="between chartHead">
        <h2>{dd ? "Loss from prior peak" : "Growth of $1"}</h2>
        <div className="seg">
          {["Wealth", "Drawdown"].map((label, i) => (
            <button
              style={{ width: "auto", padding: "0 10px" }}
              key={label}
              className={dd === !!i ? "on" : ""}
              onClick={() => set(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="row legends" style={{ flexWrap: "wrap" }}>
        <b>{series[idx][0]}</b>
        {["Equal risk", "Equal weight"].map((l, i) => (
          <span className="legend" key={l}>
            <i style={{ background: i ? "#7661db" : "#098975" }} />
            {l} {format(Number(series[idx][start + i]))}
          </span>
        ))}
      </div>
      <div
        className="graph"
        style={{ marginBottom: 45 }}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          pick(
            Math.max(
              0,
              Math.min(
                series.length - 1,
                Math.round(
                  ((e.clientX - b.left) * (series.length - 1)) / b.width,
                ),
              ),
            ),
          );
        }}
      >
        {ticks.map((t) => (
          <span key={t} className="tick" style={{ top: y(t) / 2 + "%" }}>
            {dd ? Math.round(t * 100) + "%" : "$" + t}
          </span>
        ))}
        <svg
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
          aria-label="Simulated portfolio comparison"
        >
          {ticks.map((t) => (
            <line
              key={t}
              y1={y(t)}
              y2={y(t)}
              x2="1000"
              stroke="#dae1e0"
              strokeDasharray="4 4"
            />
          ))}
          {["#098975", "#7661db"].map((c, i) => (
            <polyline
              key={c}
              fill="none"
              stroke={c}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              points={series
                .map((r, j) => x(j) + "," + y(Number(r[start + i])))
                .join(" ")}
            />
          ))}
          <line y2="200" x1={x(idx)} x2={x(idx)} stroke="#829292" />
        </svg>
        {[0, 60, 120, 180, 239].map((i) => (
          <button
            key={i}
            className="year"
            style={{ left: x(i) / 10 + "%" }}
            onClick={() => pick(i)}
          >
            {String(series[i][0]).slice(0, 4)}
          </button>
        ))}
      </div>
      <input
        style={{ padding: 0, margin: 0, accentColor: "#086652" }}
        type="range"
        aria-label="Study month"
        min="0"
        max={series.length - 1}
        value={idx}
        onChange={(e) => pick(+e.target.value)}
      />
    </section>
  );
}
export default function Quant() {
  const [tab, set] = useState(0);
  const { regression: r, scenarios: s, intervals } = study;
  return (
    <>
      <div className="qnav">
        {["Findings", "Robustness", "Attribution", "Replication"].map(
          (l, i) => (
            <button
              key={l}
              className={tab === i ? "selected" : ""}
              onClick={() => set(i)}
            >
              {l}
            </button>
          ),
        )}
      </div>
      {tab === 0 ? (
        <>
          <section className="finding">
            <small>01 &nbsp; / &nbsp; PORTFOLIO CONSTRUCTION</small>
            <h2>Does equal risk allocation outperform equal weighting?</h2>
            <p>
              Equal risk reduced the historical drawdown but compounded more
              slowly. The net Sharpe difference was {f(s[0].gap)}. Its 95%
              paired bootstrap interval [{intervals[0].bounds.map(f).join(", ")}
              ] includes zero.
            </p>
          </section>
          <Chart />
          <section>
            <h2>Net performance</h2>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>2006–2025</th>
                    <th>Equal risk</th>
                    <th>Equal weight</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.map(([l, k, u]) => (
                    <tr key={k}>
                      <td>{l}</td>
                      {[study.erc, study.equal].map((v, i) => (
                        <td key={i}>
                          {v[k].toFixed(u === "%" ? 2 : 3)}
                          {u}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Historical simulation · USD total returns with collateral
              interest. Costs cover changes in factor exposure only. The
              exposure cap limited realized risk in both portfolios.
            </p>
          </section>
        </>
      ) : tab === 1 ? (
        <>
          <section>
            <h2>Where the result reverses</h2>
            <p>
              Each row changes one assumption from the first row. The benchmark
              wins when the Sharpe difference is negative.
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Window (mo)",
                      "Shrinkage",
                      "Lag (mo)",
                      "Cost (bp)",
                      "ERC",
                      "Equal",
                      "Δ Sharpe",
                    ].map((l) => (
                      <th key={l}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.map((v, i) => (
                    <tr key={i}>
                      <td>{v.window}</td>
                      <td>{v.shrink}%</td>
                      <td>{v.delay}</td>
                      <td>{v.cost}</td>
                      <td>{f(v.erc)}</td>
                      <td>{f(v.equal)}</td>
                      <td style={{ color: v.gap > 0 ? "#086652" : "#a32c3f" }}>
                        {f(v.gap)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h2>Paired block bootstrap</h2>
            <p>
              10,000 circular resamples of paired monthly excess returns. Each
              interval estimates the difference in annualized Sharpe ratios.
            </p>
            {intervals.map((v) => (
              <p key={v.block}>
                {v.block} months per block · 95% interval [
                {v.bounds.map(f).join(", ")}]
              </p>
            ))}
          </section>
          <section>
            <h2>Five-year windows</h2>
            <table>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>ERC</th>
                  <th>Equal</th>
                </tr>
              </thead>
              <tbody>
                {study.periods.map((v) => (
                  <tr key={v.start}>
                    <td>
                      {v.start} – {v.end}
                    </td>
                    <td>{f(v.erc)}</td>
                    <td>{f(v.equal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      ) : tab === 2 ? (
        <section>
          <h2>What explains the return difference?</h2>
          <p>
            Regress monthly ERC minus equal-weight excess returns on six
            developed-market factors. The annualized intercept is {f(r.alpha)}%
            (HAC t = {f(r.t)}, p = {f(r.p)}). R² = {f(r.r2)}. There is
            insufficient evidence of incremental alpha.
          </p>
          <table>
            <thead>
              <tr>
                <th>Factor</th>
                <th>Spread loading</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(r.betas).map(([k, v], i) => (
                <tr key={k}>
                  <td>
                    {
                      [
                        "Market",
                        "Size",
                        "Value",
                        "Profitability",
                        "Investment",
                        "Momentum",
                      ][i]
                    }{" "}
                    · {k}
                  </td>
                  <td>{f(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            OLS with Newey–West standard errors, six lags. Loadings describe
            average relative exposures. They do not identify causal effects.
          </p>
        </section>
      ) : (
        <section>
          <h2>Reproduce the experiment</h2>
          <p>
            1. Use monthly USD factor returns from the Kenneth French Data
            Library, October 2026 vintage. Each link downloads a rolling source
            file. The notebook checks its hash before use.
          </p>
          {study.sources.map((v, i) => (
            <a key={i} className="file" href={v.url}>
              {i ? "Developed momentum" : "Developed five factors"} ↗
            </a>
          ))}
          <p>
            2. Estimate covariance from 60 observations ending two months before
            each return. Shrink 25% toward the diagonal. Solve for equal
            contributions to variance, then compare with equal sleeve weights.
            Both target 10% volatility with combined factor exposure capped at
            2×.
          </p>
          <p>
            3. Charge 10 bp per unit of exposure traded including inception. Add
            the cash return once. The model omits trading inside factors, borrow
            costs, financing spreads and market impact. Historical data can be
            revised. This is a retrospective simulation.
          </p>
          <a className="btn primary" href="/replication.zip" download>
            Download notebook & Python code
          </a>
        </section>
      )}
    </>
  );
}
