import assert from "node:assert/strict";
import { chromium } from "playwright";
const host = process.argv[2] || "http://127.0.0.1:3000";
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1360, height: 940 } });
p.setDefaultTimeout(12000);
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log("error", e.message);
});
p.on("response", (r) => {
  if (r.status() >= 400) console.log("response", r.status(), r.url());
});
const nav = (s) => p.locator("nav").getByText(s, { exact: true }).click();
const button = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function pick(which, q, symbol) {
  await button("Search " + which + " stock");
  await p.getByLabel("Stock search", { exact: true }).fill(q);
  await p.locator(".hit").getByText(symbol, { exact: true }).first().click();
}
try {
  await p.goto(host, { waitUntil: "networkidle", timeout: 40000 });
  await pick("primary", "Toyota", "7203.T");
  await pick("peer", "SAP.DE", "SAP.DE");
  await nav("Financials");
  await p.locator("article table").nth(1).waitFor();
  for (const view of ["Income statement", "Balance sheet", "Cash flow"]) {
    await button(view);
    for (const freq of ["Annual", "Quarterly"]) {
      await button(freq);
      for (const table of await p.locator("article table").all()) {
        assert((await table.innerText()).match(/\d,\d/), view + " " + freq);
      }
    }
  }
  await button("Annual");
  await button("Income statement");
  await p.locator(".quotes b").nth(1).waitFor();
  console.log(await p.locator(".quotes").innerText());
  console.log(
    (await p.locator("article table").first().innerText()).slice(0, 240),
  );
  await p.screenshot({ path: "/private/tmp/global-folio.png" });
  await nav("Valuation");
  await p.locator(".labbar").getByText("7203.T", { exact: true }).click();
  await p.getByText("Use 7203.T quote", { exact: false }).click();
  assert(Number(await p.locator("[name=market]").inputValue()) > 0);
  assert(Number(await p.locator("[name=sales]").inputValue()) > 0);
  await nav("Peer comparison");
  await p
    .getByText("Different reporting currencies.", { exact: false })
    .waitFor();
  await nav("Report");
  assert((await p.locator("#research-report").innerText()).includes("JPY"));
  await p.reload();
  await p
    .locator(".slots")
    .getByText(/7203.T/)
    .first()
    .waitFor();
  await nav("AI filing review");
  await p.locator("tbody").first().waitFor();
  assert(!(await p.locator("tbody").first().innerText()).includes("ABNB"));
  await pick("primary", "0700.HK", "0700.HK");
  await nav("Valuation");
  await p.getByText(/Quote in HKD · statements in CNY/).waitFor();
  await p.setViewportSize({ width: 375, height: 812 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await button("Search peer stock");
  await p.getByLabel("Stock search", { exact: true }).fill("Apple");
  await p.locator(".hit").first().waitFor();
  await p.screenshot({ path: "/private/tmp/global-mobile.png" });
  assert.deepEqual(errors, []);
  console.log("Global browser checks passed");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 1150));
  throw e;
} finally {
  await browser.close();
}
