import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch();
const page = await browser.newPage();
page.setDefaultTimeout(55000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const button = (name) => page.getByRole("button", { name, exact: true });
async function pick(symbol) {
  await button("Search primary stock").click();
  await page.getByLabel("Stock search", { exact: true }).fill(symbol);
  await page.locator(".hit").getByText(symbol, { exact: true }).first().click();
  await page
    .locator("#automated-report .cover small")
    .filter({ hasText: symbol })
    .waitFor();
}
async function download(name) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(name).click(),
  ]);
  return readFile(await file.path(), "utf8");
}
try {
  await page.goto(process.argv[2] || "http://127.0.0.1:3000", {
    waitUntil: "networkidle",
  });
  await button("Generate report").click();
  const report = page.locator("#automated-report");
  await report.waitFor();
  assert.match(await report.innerText(), /Monte Carlo/);
  const result = JSON.parse(await download("Audit data"));
  assert.equal(result.symbol, "ABNB");
  assert.equal(
    result.audit.simulation.bins.reduce((a, b) => a + b),
    10000,
  );
  assert.match(await download("Download HTML"), /Reverse DCF/);
  await button("Print / PDF").waitFor();
  await pick("AAPL");
  assert.match(await report.innerText(), /AI risk outlook/);
  await page.setViewportSize({ width: 375, height: 812 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1360, height: 940 });
  await pick("JPM");
  assert.match(await report.innerText(), /Common equity scenarios/);
  assert.doesNotMatch(await report.innerText(), /Monte Carlo/);
  await pick("7203.T");
  assert.match(await report.innerText(), /JPY/);
  assert.match(await report.innerText(), /Market risk and stress evidence/);
  assert.deepEqual(errors, []);
  console.log("Automatic research, model routing and exports passed");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 1200));
  throw e;
} finally {
  await browser.close();
}
