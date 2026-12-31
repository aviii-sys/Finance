import { useState } from "react";
type Result = {
  rates: number[];
  growths: number[];
  grid: (number | null)[][];
  price: number;
  enterprise: number;
  equity: number;
  terminal: number;
  discounted: number[];
  weight: number | null;
};
export default function Valuation({
  currency,
  preset,
  flows,
  record,
}: {
  currency: string;
  preset?: Record<string, number | string>;
  flows?: number[];
  record: (d: Record<string, string>, r: Result) => void;
}) {
  const [result, set] = useState<Result | null>(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const unit = currency === "USD" ? "$" : currency + " ";
  const display = (v: number) =>
    v.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return (
    <>
      <section>
        <h2>Discounted cash flow</h2>
        <p>
          Independent scenario calculator for nonfinancial companies. Enter your
          own forecasts in {currency} millions. Values are hypothetical and do
          not change the reported financials.
        </p>
        {preset && (
          <p>
            Prefilled from the automatic model, including the ordinary share
            count proxy. Confirm share basis and cash flows.
          </p>
        )}
        <form
          onChange={(e) => {
            if ((e.target as Element).getAttribute("type") !== "checkbox")
              e.currentTarget.querySelector<HTMLInputElement>(
                "input[type=checkbox]",
              )!.checked = false;
            set(null);
            fail("");
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            const body = JSON.stringify(
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            wait(true);
            fail("");
            set(null);
            try {
              const r = await fetch("/api/valuation", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body,
              });
              const data = await r.json();
              if (!r.ok) fail(data.error || "Check the inputs.");
              else {
                set(data);
                record(JSON.parse(body), data);
              }
            } catch {
              fail(
                "Calculator unavailable. Check that the Python service is running.",
              );
            } finally {
              wait(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <div className="inputs">
              {[
                "Year 1 FCFF",
                "Year 2 FCFF",
                "Year 3 FCFF",
                "Year 4 FCFF",
                "Year 5 FCFF",
                "WACC (%)",
                "Terminal growth (%)",
                "Debt & other claims",
                "Excess cash & investments",
                "Diluted shares (millions)",
              ].map((l, i) => (
                <label key={l}>
                  {l}
                  <input
                    defaultValue={
                      flows?.[i] ??
                      preset?.[
                        ["wacc", "terminal", "debt", "cash", "shares"][i - 5]
                      ]
                    }
                    type="number"
                    required
                    step="any"
                    name={
                      [
                        "y1",
                        "y2",
                        "y3",
                        "y4",
                        "y5",
                        "wacc",
                        "growth",
                        "debt",
                        "cash",
                        "shares",
                      ][i]
                    }
                  />
                </label>
              ))}
            </div>
            <p>
              Include lease obligations only if consistent with forecast cash
              flows. Exclude customer funds from excess cash.
            </p>
            <label className="agree">
              <input type="checkbox" required />I confirm the inputs for this
              scenario.
            </label>
            <button className="btn primary">
              {busy ? "Calculating…" : "Calculate valuation"}
            </button>
          </fieldset>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
      {result && (
        <section aria-live="polite">
          <h2>
            Scenario value per share · {unit}
            {display(result.price)}
          </h2>
          <p>
            Discounted annual FCFF ({currency} m) ·{" "}
            {result.discounted.map(display).join(" / ")}
          </p>
          <p>
            Discounted terminal value · {unit}
            {display(result.terminal)}M
          </p>
          <p>
            Enterprise value · {unit}
            {display(result.enterprise)}M
          </p>
          <p>
            Equity value · {unit}
            {display(result.equity)}M
          </p>
          {result.weight !== null && (
            <p>
              Terminal value represents {display(result.weight)}% of enterprise
              value.{" "}
              {result.weight > 75 &&
                "High dependence on long-term assumptions."}
            </p>
          )}
          <h2>Value per share · WACC vs. terminal growth</h2>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>WACC / g</th>
                  {result.growths.map((g) => (
                    <th key={g}>{display(g)}%</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.grid.map((row, i) => (
                  <tr key={i}>
                    <td>{display(result.rates[i])}%</td>
                    {row.map((v, j) => (
                      <td
                        key={j}
                        style={{
                          background:
                            i === 2 && j === 2
                              ? "#c0e8db"
                              : v === null
                                ? "#f6f6f6"
                                : v > result.price
                                  ? "#ebf8f2"
                                  : "#f9f5ee",
                        }}
                      >
                        {v === null ? "—" : unit + display(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            The center uses your assumptions. Each step changes one rate by 0.50
            percentage points. Dashes indicate invalid combinations.
          </p>
        </section>
      )}
      <section>
        <h2>Calculation method</h2>
        <p>
          PV of forecast = Σ FCFFₜ / (1 + WACC)ᵗ for years 1–5, using year-end
          discounting.
        </p>
        <p>
          PV of terminal value = FCFF₅ × (1 + g) / [(WACC − g) × (1 + WACC)⁵].
        </p>
        <p>
          Value per share = (PV of forecast + PV of terminal value + excess cash
          and investments − debt and other claims) / diluted shares.
        </p>
      </section>
    </>
  );
}
