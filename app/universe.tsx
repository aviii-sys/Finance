"use client";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import { Search, ChevronDown, X } from "lucide-react";
import { useAutomatic } from "./runs";
import originals from "./companies.json";
import staticRanks from "./screen.json";
export type Listing = {
  name: string;
  symbol: string;
  exchange: string;
  sector?: string;
  industry?: string;
};
export type Period = {
  date: string;
  year: number;
  source: string;
  fields: Record<string, number>;
  values: (number | null)[];
  growth: (number | null)[];
};
export type Firm = Listing & {
  history: Period[];
  quarterly: Period[];
  currency: string;
  fetched?: string;
  failed?: boolean;
};
const initial = originals.map((f) => ({
  name: f.name,
  symbol: f.symbol,
  exchange: "NASDAQ",
}));
function fallback(item: Listing): Firm {
  const known = originals.find((f) => f.symbol === item.symbol);
  return {
    ...item,
    history:
      known?.history.map((r) => ({
        ...r,
        date: r.year + "-12-31",
        fields: {
          TotalRevenue: r.values[0],
          OperatingIncome: r.values[1],
          NetIncome: r.values[2],
        },
      })) || [],
    currency: known ? "USD" : "",
    quarterly: [],
  };
}
type Rank = Omit<(typeof staticRanks)[number], "robust"> & {
  robust: number | null;
};
const Context = createContext<{
  firms: Firm[];
  pair: string;
  slot: number;
  choose: (n: number) => void;
  replace: (n: number, item: Listing) => void;
  busy: boolean;
  reload: () => void;
  screen: Rank[] | null;
}>(null!);
export const useUniverse = () => useContext(Context);
export function Universe({ children }: { children: React.ReactNode }) {
  const { generate } = useAutomatic();
  const [items, set] = useState<Listing[]>(initial),
    [slot, choose] = useState(0),
    [data, store] = useState<Record<string, Firm>>({}),
    [busy, wait] = useState(true),
    [nonce, refresh] = useState(0),
    [screen, rank] = useState<Rank[] | null>(null);
  const pair = items.map((i) => i.symbol).join(",");
  const firms = items.map((i) => data[i.symbol] || fallback(i));
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem("folio-listings") || "null");
      if (
        Array.isArray(list) &&
        list.length === 2 &&
        list[0].symbol !== list[1].symbol &&
        list.every(
          (i) =>
            typeof i.name === "string" &&
            /^[A-Z0-9][A-Z0-9.&_-]{0,29}$/.test(i.symbol),
        )
      )
        set(list);
    } catch {}
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    wait(true);
    rank(null);
    const signal = controller.signal;
    async function load(i: Listing) {
      const saved = fallback(i);
      try {
        const r = await fetch(
          "/api/valuation?symbol=" + encodeURIComponent(i.symbol),
          { signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) },
        );
        if (!r.ok) throw Error();
        const live: Firm = await r.json();
        if (live.symbol !== i.symbol) throw Error();
        if (saved.history.length && live.currency === "USD") {
          for (const row of saved.history) {
            const match = live.history.find((x) => x.date === row.date);
            if (match) {
              match.source = row.source;
              match.values = row.values;
              match.growth = row.growth;
              Object.assign(match.fields, row.fields);
            } else live.history.push(row);
          }
          live.history.sort((a, b) => a.date.localeCompare(b.date));
        }
        return { ...i, ...live };
      } catch {
        return { ...saved, failed: true };
      }
    }
    Promise.all(items.map(load)).then(async (list) => {
      if (signal.aborted) return;
      store(Object.fromEntries(list.map((f) => [f.symbol, f])));
      wait(false);
      const rows = list.flatMap((f) =>
        f.history.map((r) => ({
          ticker: f.symbol,
          year: r.year,
          values: r.values,
          source: r.source,
        })),
      );
      try {
        const response = await fetch("/api/valuation", {
          method: "POST",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "screen", rows }),
        });
        const j = await response.json();
        if (!signal.aborted) rank(j.rows || []);
      } catch {
        if (!signal.aborted) rank([]);
      }
    });
    return () => controller.abort();
  }, [items, nonce]);
  function replace(n: number, item: Listing) {
    generate(
      item.symbol,
      items[1 - n].symbol === item.symbol
        ? items[n].symbol
        : items[1 - n].symbol,
    );
    if (items[1 - n].symbol === item.symbol) {
      choose(1 - n);
      return;
    }
    const updated = items.map((x, i) => (i === n ? item : x));
    choose(n);
    set(updated);
    wait(true);
    rank(null);
    try {
      localStorage.setItem("folio-listings", JSON.stringify(updated));
    } catch {}
  }
  return (
    <Context.Provider
      value={{
        firms,
        pair,
        slot,
        choose,
        replace,
        busy,
        reload: () => refresh((n) => n + 1),
        screen,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function StockPicker({ onPicked }: { onPicked?: () => void }) {
  const { firms, replace, busy, reload } = useUniverse();
  const [target, open] = useState<number | null>(null),
    [q, query] = useState(""),
    [hits, set] = useState<Listing[]>([]),
    [status, message] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function outside(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) open(null);
    }
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, []);
  useEffect(() => {
    set([]);
    message("");
    if (target === null || !q.trim()) return;
    const c = new AbortController();
    message("Searching…");
    const timeout = setTimeout(async () => {
      try {
        const r = await fetch(
          "/market/search?q=" + encodeURIComponent(q.trim()),
          { signal: c.signal },
        );
        if (!r.ok) throw Error();
        const j = await r.json();
        if (!c.signal.aborted) {
          set(j.results);
          message(
            j.results.length
              ? ""
              : "No stocks found. Try an exchange-qualified ticker.",
          );
        }
      } catch {
        if (!c.signal.aborted) message("Search is unavailable. Please retry.");
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      c.abort();
    };
  }, [target, q]);
  return (
    <div
      className="picker noPrint"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") open(null);
      }}
    >
      <div className="slots">
        {firms.map((f, i) => (
          <button
            type="button"
            key={i}
            aria-label={i ? "Search peer stock" : "Search primary stock"}
            aria-expanded={target === i}
            onClick={() => {
              query("");
              open(target === i ? null : i);
            }}
          >
            <Search />
            <span>
              <small>
                {i ? "Peer" : "Company"} · {f.exchange}
              </small>
              <strong>
                {f.symbol} · {f.name}
              </strong>
            </span>
            <ChevronDown />
          </button>
        ))}
      </div>
      {target !== null && (
        <div className="results">
          <div className="row">
            <input
              autoFocus
              key={target}
              type="search"
              aria-label="Stock search"
              maxLength={80}
              placeholder="Company or ticker · Toyota, 7203.T, SAP.DE…"
              value={q}
              onChange={(e) => query(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && hits.length) {
                  replace(target, hits[0]);
                  onPicked?.();
                  open(null);
                }
              }}
            />
            <button aria-label="Close search" onClick={() => open(null)}>
              <X />
            </button>
          </div>
          <p role="status">
            {status ||
              (!q.trim()
                ? "Search global stocks by company name or listing symbol."
                : "Choose a listing and exchange.")}
          </p>
          {hits.map((h) => (
            <button
              className="hit"
              key={h.symbol}
              onClick={() => {
                replace(target, h);
                onPicked?.();
                open(null);
              }}
            >
              <b>{h.symbol}</b>
              <span>{h.name}</span>
              <small>{h.exchange}</small>
            </button>
          ))}
        </div>
      )}
      {busy ? (
        <p>Fetching annual and quarterly statements…</p>
      ) : (
        firms.some((f) => f.failed || !f.history.length) && (
          <p>
            {firms
              .filter((f) => f.failed || !f.history.length)
              .map((f) => f.symbol)
              .join(", ")}{" "}
            · Annual feed unavailable. Only available data is shown.{" "}
            <button onClick={reload}>Retry ↻</button>
          </p>
        )
      )}
    </div>
  );
}
