"use client";

import { useEffect, useState } from "react";
import { useAutomatic, Research } from "./runs";
import {
  ArrowRight,
  Download,
  FileJson,
  Printer,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useUniverse } from "./universe";

const format = (n?: number | null) =>
  n == null
    ? "Unavailable"
    : n.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      });
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
function saveHTML(r: Research) {
  const styles = Array.from(document.styleSheets)
    .map((sheet) => {
      try {
        return Array.from(sheet.cssRules)
          .map((x) => x.cssText)
          .join("\n");
      } catch {
        return "";
      }
    })
    .join("\n");
  const html = document.getElementById("automated-report")!.outerHTML;
  download(
    r.symbol + "-equity-research.html",
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      r.symbol +
      " equity research</title><style>" +
      styles +
      "</style><body><article>" +
      html +
      "</article></body></html>",
    "text/html",
  );
}
function ReportBody({ r }: { r: Research }) {
  const provider = r.analyst?.provider || "AI";
  const simulation = r.audit.simulation;
  const peak = simulation ? Math.max(...simulation.bins) : 0;
  return (
    <div id="automated-report">
      <section id="Overview" className="finding cover">
        <small>
          {r.symbol} &nbsp; / &nbsp; {r.sector} &nbsp; / &nbsp;{" "}
          {r.stamp.slice(0, 10)}
        </small>
        <h2>{r.name}</h2>
        <div className="cover-grid">
          <div>
            Quote · {r.currency}
            <b>{format(r.price)}</b>
          </div>
          <div>
            Weighted scenario value<b>{format(r.fair)}</b>
          </div>
          <div>
            Value vs. quote
            <b>{r.gap == null ? "Unavailable" : r.gap.toFixed(1) + "%"}</b>
          </div>
        </div>
        <h3>{r.verdict}</h3>
        <p>{r.thesis[0]}</p>
        {r.quote.timestamp && (
          <p>
            Last trade · {r.quote.currency} {format(r.quote.price)} ·{" "}
            {r.quote.timestamp.slice(0, 16).replace("T", " ")} UTC · May be
            delayed
          </p>
        )}
      </section>
      {r.analyst?.paragraphs ? (
        <>
          <section>
            <small>
              {provider} · {r.analyst.model}
            </small>
            <h2>Investment committee brief</h2>
            <p>
              AI interpretation of this snapshot. Follow the exhibit links to
              check the analysis. Verify conclusions against primary filings.
            </p>
          </section>
          {r.analyst.paragraphs.map((p) => (
            <section key={p.title}>
              <h2>{p.title}</h2>
              <p>{p.body}</p>
              {!!p.metrics?.length && (
                <p className="model-note">{p.metrics.join("   /   ")}</p>
              )}
              <div className="sources">
                {p.citations.map((id) => (
                  <a key={id} href={"#" + id}>
                    {id === "Overview"
                      ? "Overview"
                      : r.sections[Number(id.slice(1)) - 1]?.title}{" "}
                    ↓
                  </a>
                ))}
              </div>
            </section>
          ))}
        </>
      ) : (
        <section role="status">
          <strong>Quantitative report only</strong>
          <p>
            {r.analyst?.status === "unconfigured"
              ? "AI report generation is not configured."
              : r.analyst?.status === "configuration"
                ? provider +
                  " rejected the request. Check the server key and model access."
                : r.analyst?.status === "invalid"
                  ? "The " + provider + " draft failed validation."
                  : r.analyst?.status === "quota"
                    ? provider +
                      " API quota is exhausted. The project owner needs to check billing and usage limits."
                    : r.analyst?.status === "limited"
                      ? provider +
                        " request limit reached. Check quota or try again later."
                      : provider +
                        " analysis is unavailable. Refresh to retry."}{" "}
            The following analysis uses financial rules and statistical models.
          </p>
        </section>
      )}
      <section>
        <h2>Research summary</h2>
        {r.thesis.slice(1).map((text, i) => (
          <p key={i}>{text}</p>
        ))}
        <p className="model-note">
          Machine-assisted analysis of financial statements and market returns.
          Figures are model scenarios, not price targets.{" "}
          {r.audit.gaps.length > 0 && (
            <a href={"#E" + r.sections.length}>
              See {r.audit.gaps.length} coverage notes ↓
            </a>
          )}
        </p>
      </section>
      {r.sections.map((s, i) => (
        <section key={s.title} id={"E" + (i + 1)}>
          <h2>{s.title}</h2>
          {s.text.map((p, j) => (
            <p key={j}>{p}</p>
          ))}
          {s.title.startsWith("Monte Carlo") && simulation && (
            <>
              <div
                className="hist"
                aria-label="Distribution of simulated fair values"
              >
                {simulation.bins.map((n, j) => (
                  <div
                    key={j}
                    title={n + " trials"}
                    style={{ height: (100 * n) / peak + "%" }}
                  />
                ))}
                {simulation.marker != null &&
                  simulation.marker >= 0 &&
                  simulation.marker <= 1 && (
                    <i style={{ left: 100 * simulation.marker + "%" }} />
                  )}
              </div>
              <div className="between">
                <small>{format(simulation.low)}</small>
                <small>
                  {simulation.marker != null &&
                  simulation.marker >= 0 &&
                  simulation.marker <= 1
                    ? "Orange line · quote"
                    : "Quote outside range"}
                </small>
                <small>{format(simulation.high)}</small>
              </div>
            </>
          )}
          {s.columns.length > 0 && (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {s.columns.map((c, j) => (
                      <th key={j}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.rows.map((row, j) => (
                    <tr key={j}>
                      {row.map((cell, k) => (
                        <td key={k}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      <section>
        <h2>Evidence and methodology</h2>
        <p>
          As of {r.stamp.slice(0, 16).replace("T", " ")} UTC. Statement amounts
          are millions of {r.currency}. Prices and scenario values are per
          share. A dash marks unavailable data. The accompanying JSON includes
          the source observations, model inputs, intermediate calculations and
          output.
        </p>
        <div className="sources">
          {r.sources.map((s) => (
            <a href={s.url} key={s.url} target="_blank" rel="noreferrer">
              {s.label} ↗
            </a>
          ))}
        </div>
        <p>
          Academic research only. No personalized recommendation. The text
          combines financial rules, statistical estimates and machine-learning
          diagnostics.
        </p>
      </section>
    </div>
  );
}
export default function Automatic({
  visible,
  go,
}: {
  visible: boolean;
  go: (n: number) => void;
}) {
  const { firms, slot, choose } = useUniverse();
  const { runs, generate } = useAutomatic();
  const { symbol } = firms[slot];
  const peer = firms[1 - slot].symbol;
  const { busy, error, report } = runs[symbol + "|" + peer] || {};
  const [seconds, tick] = useState(0);
  useEffect(() => {
    tick(0);
    if (!busy) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [busy, symbol]);
  function open() {
    if (!report && !busy) generate(symbol, peer);
    go(12);
  }
  if (!visible)
    return (
      <div className="automatic-bar noPrint">
        <div>
          <strong>AI equity research · {symbol}</strong>
          <small>
            {busy
              ? "Research in progress…"
              : error
                ? "Run incomplete · open to retry"
                : report
                  ? "Report ready · " + report.stamp.slice(0, 10)
                  : "Financials, risk, valuation and an exportable report"}
          </small>
        </div>
        <button className="btn primary" onClick={open}>
          <Sparkles />
          {busy ? "View progress" : report ? "View report" : "Generate report"}
          <ArrowRight />
        </button>
      </div>
    );
  return (
    <>
      <div className="between labbar noPrint">
        <div className="seg">
          {firms.map((f, i) => (
            <button
              key={f.symbol}
              onClick={() => {
                choose(i);
                const other = firms[1 - i].symbol;
                if (!runs[f.symbol + "|" + other]?.report)
                  generate(f.symbol, other);
              }}
              className={slot === i ? "on" : ""}
            >
              {f.symbol}
            </button>
          ))}
        </div>
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => generate(symbol, peer)}
        >
          <RefreshCw className={busy ? "turn" : ""} />
          {busy
            ? "Running…"
            : report
              ? "Refresh analysis"
              : "Generate report"}{" "}
          · {symbol}
        </button>
      </div>
      {busy && (
        <section role="status">
          <h2>
            Analyzing {symbol} · {seconds}s
          </h2>
          <p>
            Fetching reported statements, prices, benchmark returns and rates.
            Running valuation models and preparing the research brief.
          </p>
          <progress style={{ width: "100%" }} />
        </section>
      )}
      {error && (
        <section role="alert">
          {error} {report && "Showing the previous successful run."}
        </section>
      )}
      {!report && !busy && !error && (
        <section>
          <h2>Generate an equity research report for {symbol}</h2>
          <p>
            Fetch current evidence and run the applicable models with disclosed
            assumptions. No form entry is required.
          </p>
        </section>
      )}
      {report && (
        <>
          <div className="report-tools noPrint">
            <button className="btn" onClick={() => saveHTML(report)}>
              <Download />
              Download HTML
            </button>
            <button className="btn" onClick={() => window.print()}>
              <Printer />
              Print / PDF
            </button>
            <button
              className="btn"
              onClick={() =>
                download(
                  symbol + "-audit.json",
                  JSON.stringify(report, null, 2),
                  "application/json",
                )
              }
            >
              <FileJson />
              Audit data
            </button>
            {report.audit.inputs && (
              <button className="btn" onClick={() => go(2)}>
                Valuation tools <ArrowRight />
              </button>
            )}
          </div>
          <ReportBody r={report} />
        </>
      )}
    </>
  );
}
