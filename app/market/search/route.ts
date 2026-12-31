export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q || q.length > 80)
    return Response.json({ results: [] }, { status: 400 });
  try {
    const r = await fetch(
      "https://query1.finance.yahoo.com/v1/finance/search?q=" +
        encodeURIComponent(q) +
        "&quotesCount=20&newsCount=0&listsCount=0",
      {
        headers: {
          "User-Agent": "Folio/1.0 Equity Research",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(7000),
        next: { revalidate: 1800 },
      },
    );
    if (!r.ok) throw Error();
    type Item = {
      symbol: string;
      quoteType: string;
      shortname: string;
      longname: string;
      exchange: string;
      exchDisp: string;
      sector?: string;
      industry?: string;
    };
    const items: Item[] = (await r.json()).quotes;
    const results = items
      .filter(
        (i) =>
          i.quoteType === "EQUITY" &&
          /^[A-Z0-9][A-Z0-9.&_-]{0,29}$/.test(i.symbol),
      )
      .map((i) => ({
        symbol: i.symbol,
        name: i.longname || i.shortname || i.symbol,
        exchange: i.exchDisp || i.exchange,
        sector: i.sector,
        industry: i.industry,
      }));
    return Response.json({ results });
  } catch {
    return Response.json({ results: [] }, { status: 503 });
  }
}
