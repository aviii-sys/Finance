"use client";
import { createContext, useContext, useState, useRef } from "react";
type Section = {
  title: string;
  text: string[];
  columns: string[];
  rows: string[][];
};
export type Research = {
  analyst?: {
    status: string;
    model?: string;
    provider?: string;
    paragraphs?: {
      title: string;
      body: string;
      metrics?: string[];
      citations: string[];
    }[];
  };
  symbol: string;
  name: string;
  sector: string;
  verdict: string;
  thesis: string[];
  sections: Section[];
  stamp: string;
  currency: string;
  price: number | null;
  fair: number | null;
  gap: number | null;
  quote: { currency?: string; price?: number; timestamp?: string };
  sources: { label: string; url: string }[];
  audit: {
    inputs?: Record<string, number | string>;
    cases?: { price: number; label: string; fcff?: number[] }[];
    shares: number | null;
    cash?: number;
    claims?: number;
    wacc?: number;
    terminal?: number;
    gaps: string[];
    simulation?: {
      bins: number[];
      low: number;
      high: number;
      marker: number | null;
    };
  };
};
type State = { report?: Research; busy?: boolean; error?: string };
const Context = createContext<{
  runs: Record<string, State>;
  generate: (s: string, peer: string) => void;
}>(null!);
export const useAutomatic = () => useContext(Context);
export function ResearchProvider({ children }: { children: React.ReactNode }) {
  const [runs, set] = useState<Record<string, State>>({});
  const pending = useRef(new Set<string>());
  async function generate(symbol: string, peer: string) {
    const key = symbol + "|" + peer;
    if (pending.current.has(key)) return;
    pending.current.add(key);
    set((old) => ({ ...old, [key]: { report: old[key]?.report, busy: true } }));
    try {
      const r = await fetch("/api/valuation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "research", symbol, peer }),
        signal: AbortSignal.timeout(75000),
      });
      const v = await r.json();
      if (!r.ok || v.symbol !== symbol || !Array.isArray(v.sections))
        throw Error(v.error || "No usable research response.");
      set((old) => ({ ...old, [key]: { report: v } }));
    } catch (e) {
      const error =
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Research service unavailable. Retry in a moment.";
      set((old) => ({ ...old, [key]: { report: old[key]?.report, error } }));
    } finally {
      pending.current.delete(key);
    }
  }
  return (
    <Context.Provider value={{ runs, generate }}>{children}</Context.Provider>
  );
}
