const symbols = ["ABNB", "BKNG"];
const cnbc =
  "https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=ABNB%7CBKNG&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json";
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
) {
  if (
    !symbols.includes(symbol) ||
    currency !== "USD" ||
    !(price > 0 && Number.isFinite(price)) ||
    !Number.isFinite(time) ||
    time > Date.now() + 60000 ||
    time < Date.now() - 7 * 86400000
  )
    return null;
  return {
    symbol,
    price,
    time,
    change: Number.isFinite(change) ? change : null,
    source,
  };
}
async function yahoo(symbol: string) {
  const j = await read(
    "https://query1.finance.yahoo.com/v8/finance/chart/" +
      symbol +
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
  );
}
async function quotes() {
  const main = await Promise.all(
    symbols.map((s) => yahoo(s).catch(() => null)),
  );
  if (main.every((q) => q && Date.now() - q.time < 300000)) return main;
  try {
    const feed = await read(cnbc);
    const items = feed.FormattedQuoteResult.FormattedQuote;
    return symbols.map((symbol, i) => {
      const row = items.find((x: { symbol: string }) => x.symbol === symbol);
      const backup =
        row &&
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
export async function GET() {
  const results = (await quotes()).filter(Boolean);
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
