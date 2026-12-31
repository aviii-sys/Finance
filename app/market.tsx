"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useUniverse } from "./universe";
import { RefreshCw } from "lucide-react";

type Quote = {
  symbol: string;
  price: number;
  change: number | null;
  currency: string;
  zone: string;
  source: string;
  time: number;
};
const Market = createContext<{
  list: Quote[];
  busy: boolean;
  reload: () => void;
}>({ list: [], busy: true, reload: () => {} });
export function MarketProvider({ children }: { children: React.ReactNode }) {
  const { pair } = useUniverse();
  const [list, set] = useState<Quote[]>([]),
    [busy, wait] = useState(true);
  const pending = useRef(0);
  const reload = useCallback(async () => {
    if (document.hidden) return;
    const ticket = ++pending.current;
    wait(true);
    try {
      const response = await fetch(
        "/market/quotes?symbols=" + encodeURIComponent(pair),
        {
          cache: "no-store",
          signal: AbortSignal.timeout(13000),
        },
      );
      if (!response.ok) throw Error();
      const data = await response.json();
      if (ticket === pending.current) set(data.quotes);
    } catch {
      if (ticket === pending.current) set([]);
    } finally {
      if (ticket === pending.current) wait(false);
    }
  }, [pair]);
  useEffect(() => {
    reload();
    const timer = setInterval(reload, 60000);
    document.addEventListener("visibilitychange", reload);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", reload);
    };
  }, [reload]);
  return (
    <Market.Provider value={{ list, busy, reload }}>{children}</Market.Provider>
  );
}
const stamp = (q: Quote) =>
  new Date(q.time).toLocaleString("en-US", {
    timeZone: q.zone,
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
export function QuoteBar() {
  const { firms } = useUniverse();
  const { list, busy, reload } = useContext(Market);
  return (
    <div className="quotes noPrint">
      {firms.map(({ symbol: s }) => {
        const q = list.find((x) => x.symbol === s);
        const url =
          q?.source === "CNBC"
            ? "https://www.cnbc.com/quotes/" + s
            : "https://finance.yahoo.com/quote/" + s + "/";
        return (
          <div key={s}>
            <strong>{s}</strong>{" "}
            {q ? (
              <>
                <b>
                  {q.currency}{" "}
                  {q.price.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 6,
                  })}
                </b>
                {q.change !== null && (
                  <span
                    style={{ color: q.change >= 0 ? "#08735e" : "#ae3c3c" }}
                  >
                    {q.change >= 0 ? "+" : ""}
                    {q.change.toFixed(2)}%
                  </span>
                )}
                <small>
                  <a href={url} target="_blank" rel="noreferrer">
                    {q.source} ↗
                  </a>{" "}
                  · {stamp(q)}
                </small>
              </>
            ) : (
              <small>{busy ? "Checking quote…" : "Quote unavailable"}</small>
            )}
          </div>
        );
      })}
      <button
        type="button"
        disabled={busy}
        onClick={reload}
        aria-label="Refresh quotes"
      >
        <RefreshCw />
      </button>
      <small>Last trade · May be delayed · Refreshes every minute</small>
    </div>
  );
}
export function ImportQuote({
  symbol,
  apply,
}: {
  symbol: string;
  apply: (price: string, date: string, source: string) => void;
}) {
  const { firms } = useUniverse();
  const { list } = useContext(Market);
  const quote = list.find((q) => q.symbol === symbol);
  if (!quote) return null;
  const currency = firms.find((f) => f.symbol === symbol)?.currency;
  if (quote.currency !== currency)
    return (
      <p role="alert">
        Quote in {quote.currency} · statements in{" "}
        {currency || "unknown currency"}. Enter a converted price in the
        statement currency and document FX, price units and any depositary share
        ratio.
      </p>
    );
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: quote.zone,
  }).format(quote.time);
  return (
    <div className="row quote-action">
      <button
        className="btn"
        type="button"
        onClick={() =>
          apply(
            String(quote.price),
            date,
            quote.source +
              " · " +
              symbol +
              " · " +
              quote.currency +
              " · " +
              new Date(quote.time).toISOString(),
          )
        }
      >
        Use {symbol} quote ·{" "}
        {quote.currency === "USD" ? "$" : quote.currency + " "}
        {quote.price.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 6,
        })}
      </button>
      <small>{stamp(quote)} · Match shares and financials to this date.</small>
    </div>
  );
}
