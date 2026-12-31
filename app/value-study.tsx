"use client";
import { useState } from "react";
import study from "./value.json";
const f = (x: number) => x.toFixed(2);
const p = (x: number) => (x < 0.001 ? "<0.001" : x.toFixed(3));
const ci = (x: { lo: number; hi: number }) => f(x.lo) + " to " + f(x.hi);
export default function ValueStudy() {
  const [index, pick] = useState(0);
  const [yearly, toggle] = useState(false);
  const r = study.regions[index];
  const series = yearly ? r.annual : r.sizes;
  const top = Math.max(...series.map(Math.abs));
  const tests = [
    r.raw,
    r.equal,
    r.noSmall,
    r.alpha,
    r.full,
    r.largeAlpha,
    r.sizeGap,
  ];
  return (
    <div className="value-study">
      <section className="finding">
        <small>EMPIRICAL FINANCE &nbsp; / &nbsp; 192 MONTHS</small>
        <h2>Does book-to-market predict future equity returns?</h2>
        <p>
          Across developed markets, high book-to-market stocks beat low
          book-to-market stocks by 1.05 percentage points a year on average. The
          confidence interval includes zero. Removing the smallest size group
          changes the estimate to −0.22 points.
        </p>
        <p>
          The historical valuation signal here is book equity divided by market
          equity. Testing company DCF forecasts requires separate point-in-time
          data.
        </p>
      </section>
      <section>
        <div className="between">
          <h2>Explore the spread</h2>
          <select
            aria-label="Study region"
            value={index}
            onChange={(e) => pick(Number(e.target.value))}
          >
            {study.regions.map((v, i) => (
              <option key={i} value={i}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <p>
          {r.name} ·{" "}
          {index === 6
            ? "Two size groups and three valuation groups"
            : "Five size groups and five valuation groups"}{" "}
          · USD returns before costs
        </p>
        <div className="value-stats">
          <div>
            Annualized spread<b>{f(r.raw.mean)} pp</b>
          </div>
          <div>
            95% interval<b>{ci(r.raw)}</b>
          </div>
          <div>
            Adjusted p-value<b>{p(r.holm)}</b>
          </div>
        </div>
        <div className="seg">
          {["By size", "By year"].map((label, i) => (
            <button
              key={label}
              className={yearly === !!i ? "on" : ""}
              onClick={() => toggle(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
        <p>
          {yearly
            ? "Sum of monthly spreads in each year"
            : "Annualized high minus low book-to-market return within each size group"}{" "}
          · percentage points
        </p>
        <div className="scroll">
          <div style={{ display: "flex", minWidth: yearly ? 760 : 265 }}>
            {series.map((v, i) => {
              const height = (80 * Math.abs(v)) / top;
              return (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    textAlign: "center",
                    position: "relative",
                    height: 240,
                    fontSize: 12,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      top: 105,
                      width: "100%",
                      borderTop: "1px solid #7a918a",
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      top: v >= 0 ? 84 - height : 110 + height,
                      left: 0,
                      right: 0,
                    }}
                  >
                    {f(v)}
                  </span>
                  <div
                    style={{
                      position: "absolute",
                      top: v > 0 ? 105 - height : 105,
                      height,
                      left: "12%",
                      width: "76%",
                      background: v > 0 ? "#087362" : "#b34d28",
                    }}
                  />
                  <span
                    style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                    }}
                  >
                    {yearly
                      ? 2010 + i
                      : i === 0
                        ? "Smallest"
                        : i === series.length - 1
                          ? "Largest"
                          : i + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <p>
          The smallest group’s spread minus the largest group’s spread was{" "}
          <b>{f(r.sizeGap.mean)} points</b> (95% interval {ci(r.sizeGap)},
          adjusted p = {p(r.sizeHolm)}). This comparison was selected after
          inspecting the results.
        </p>
      </section>
      <section>
        <h2>Do the results survive changes in design?</h2>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Specification</th>
                <th>Points / year</th>
                <th>95% interval</th>
                <th>Raw p</th>
              </tr>
            </thead>
            <tbody>
              {tests.map((s, i) => (
                <tr key={i}>
                  <td>
                    {
                      [
                        "Main spread",
                        "Equal weights within cells",
                        "Without smallest group",
                        "Intercept excluding HML",
                        "Six-factor intercept",
                        "Six-factor intercept without smallest",
                        "Smallest less largest spread",
                      ][i]
                    }
                  </td>
                  <td>{f(s.mean)}</td>
                  <td>{ci(s)}</td>
                  <td>{p(s.p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Each June, portfolios sort by size and prior fiscal book equity
          relative to December market value. We average the valuation spreads
          across sizes. Newey–West intervals use six monthly lags. Holm
          adjustments cover seven overlapping universes within each test family.
        </p>
        <p>
          The full regression includes market, size, value, profitability,
          investment and momentum. HML also sorts on book-to-market.{" "}
          {index === 6
            ? "The emerging spread nearly replicates HML by construction. "
            : ""}
          A residual intercept measures differences in portfolio design.
        </p>
      </section>
      <section>
        <h2>Forecast test · {r.name}</h2>
        <p>
          Out-of-sample R² was <b>{f(r.forecast.skill)}%</b>. Prior average
          relative returns produced{" "}
          {r.forecast.skill < 0 ? "larger" : "smaller"} squared errors than
          forecasting identical returns across valuation groups. The first
          forecast uses 1995–2009. The model adds one month at a time.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Horizon</th>
                <th>July starts</th>
                <th>Positive</th>
                <th>Mean gap</th>
                <th>95% interval</th>
              </tr>
            </thead>
            <tbody>
              {r.horizons.map((s) => (
                <tr key={s.months}>
                  <td>{s.months} months</td>
                  <td>{s.n}</td>
                  <td>{f(100 * s.win)}%</td>
                  <td>{f(s.mean)} pp</td>
                  <td>{ci(s)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Each leg compounds separately. Twenty-four-month periods overlap and
          include a second June sort. Small samples limit precision.
        </p>
      </section>
      <section>
        <h2>Verify the study</h2>
        <p>
          Source data from the{" "}
          <a href="https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html">
            Kenneth R. French Data Library
          </a>
          , October 2026 vintage. Revisions, transaction costs and small-stock
          liquidity limit the interpretation.
        </p>
        <div className="report-tools">
          <a className="btn primary" href="/value-study.pdf">
            Read paper
          </a>
          <a className="btn" download href="/value-ledger.csv">
            Monthly returns
          </a>
          <a className="btn" download href="/value-replication.zip">
            Replication files
          </a>
        </div>
      </section>
    </div>
  );
}
