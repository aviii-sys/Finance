const cnbc =
  "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols={symbols}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json";
async function read(url: string) {
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(4500),
    headers: {
      "User-Agent": "Folio/1.0 Equity Research",
      Accept: "application/json",
    },
  });
  if (!response.ok) throw Error("Quote unavailable");
  return response.json();
}
function valid(
  symbol: string,
  currency: string,
  price: number,
  time: number,
  change: number,
  source: string,
  zone = "America/New_York",
) {
  if (
    !currency ||
    !(price > 0 && Number.isFinite(price)) ||
    !Number.isFinite(time) ||
    time > Date.now() + 60000 ||
    time < Date.now() - 7 * 86400000
  )
    return null;
  return {
    symbol,
    currency,
    zone,
    price,
    time,
    change: Number.isFinite(change) ? change : null,
    source,
  };
}
async function yahoo(symbol: string) {
  const j = await read(
    "https://query1.finance.yahoo.com/v8/finance/chart/" +
      encodeURIComponent(symbol) +
      "?range=5d&interval=1d",
  );
  const m = j.chart.result[0].meta;
  if (m.symbol !== symbol) return null;
  return valid(
    symbol,
    m.currency,
    m.regularMarketPrice,
    m.regularMarketTime * 1000,
    m.regularMarketChangePercent,
    "Yahoo Finance",
    m.exchangeTimezoneName || "UTC",
  );
}
async function quotes(symbols: string[]) {
  const main = await Promise.all(
    symbols.map((s) => yahoo(s).catch(() => null)),
  );
  if (main.every((q) => q && Date.now() - q.time < 300000)) return main;
  try {
    const us = symbols.filter((s) => /^[A-Z]{1,5}$/.test(s));
    if (!us.length) return main;
    const feed = await read(cnbc.replace("{symbols}", us.join("%7C")));
    const items = feed.FormattedQuoteResult.FormattedQuote;
    return symbols.map((symbol, i) => {
      const row = items.find((x: { symbol: string }) => x.symbol === symbol);
      const backup =
        row &&
        row.currencyCode === "USD" &&
        valid(
          symbol,
          row.currencyCode,
          Number(row.last?.replaceAll(",", "")),
          Date.parse(row.last_time),
          parseFloat(row.change_pct),
          "CNBC",
        );
      return backup && backup.time > (main[i]?.time ?? 0) ? backup : main[i];
    });
  } catch {
    return main;
  }
}
export async function GET(req: Request) {
  const symbols = (
    new URL(req.url).searchParams.get("symbols") ?? "ABNB,BKNG"
  ).split(",");
  if (
    symbols.length > 2 ||
    symbols.some((s) => !/^[A-Z0-9][A-Z0-9.&_-]{0,29}$/.test(s))
  )
    return Response.json({ quotes: [] }, { status: 400 });
  const results = (await quotes(symbols)).filter(Boolean);
  return Response.json(
    { quotes: results },
    {
      status: results.length ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
        "Vercel-CDN-Cache-Control":
          results.length === 2 ? "public, s-maxage=30" : "no-store",
      },
    },
  );
}
