import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch();
const p = await browser.newPage();
p.setDefaultTimeout(7000);
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const nav = (name) => p.locator("nav").getByText(name, { exact: true }).click();
const input = (key) => p.locator("[name=" + key + "]");
async function fill(fields) {
  for (const [k, v] of Object.entries(fields)) await input(k).fill(String(v));
}
async function submit(text) {
  await p.check("form input[type=checkbox]");
  await p.click("form button.primary");
  await p.getByText(text, { exact: false }).first().waitFor();
}
try {
  await p.goto("http://127.0.0.1:3000", {
    waitUntil: "networkidle",
    timeout: 30000,
  });
  await nav("Valuation");
  const common = {
    sales: 1000,
    cash: 0,
    debt: 0,
    shares: 100,
    market: 10,
    tax: 0,
    reinvest: 0,
    terminal: 0,
    cagr: 0,
    margin: 10,
    wacc: 10,
    basis: "Synthetic test data only",
    date: "2025-12-31",
  };
  await fill({ ...common, dm: 2, dg: 5, dw: 1, dt: 1 });
  await submit("of trials");
  await p.screenshot({ path: "/private/tmp/folio-mc.png", fullPage: true });
  await click("Reverse DCF");
  await fill(common);
  await submit("What the price implies");
  await nav("Forecast");
  await fill({
    sales: 100,
    cash: 10,
    ppe: 60,
    wc: 10,
    debt: 50,
    other: 0,
    liab: 0,
    equity: 30,
    days: 36.5,
    rate: 10,
    tax: 20,
    cap: 6,
    da: 10,
    payout: 0,
    basis: "Test",
  });
  for (let i = 1; i <= 5; i++)
    await fill({
      ["units" + i]: 0,
      ["price" + i]: 0,
      ["margin" + i]: 20,
      ["borrow" + i]: 0,
    });
  await submit("Balance check");
  await click("Use forecast in DCF");
  await p.locator("section select").selectOption({ label: "Base" });
  assert.equal(Number(await input("y1").inputValue()), 16);
  await fill({ wacc: 10, growth: 0, cash: 10, debt: 50, shares: 10 });
  await submit("Scenario value per share");
  await nav("Forensics");
  for (const prefix of ["now_", "prev_"]) {
    for (const [k, v] of Object.entries({
      sales: 120,
      cost: 50,
      net: 10,
      cfo: 10,
      assets: 100,
      ca: 40,
      cl: 20,
      ltd: 20,
      ar: 10,
      ppe: 30,
      securities: 10,
      dep: 3,
      sga: 12,
    }))
      await fill({ [prefix + k]: v });
  }
  await fill({
    opening: 100,
    issued: 0,
    liabilities: 50,
    retained: 20,
    ebit: 12,
    basis: "Test",
  });
  await submit("Accounting diagnostics");
  await nav("Documents");
  const tmp = await browser.newPage();
  await tmp.setContent(
    "<p>The company expects revenue growth from increased volume next quarter.</p>",
  );
  const buffer = await tmp.pdf();
  await input("file").setInputFiles({
    name: "test.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await fill({ period: "Test FY", query: "revenue" });
  await submit("Growth drivers");
  await nav("Report");
  assert(
    (await p.locator("#research-report").innerText()).includes(
      "All modules have a result",
    ),
  );
  const download = p.waitForEvent("download");
  await click("Download report");
  const file = await (await download).path();
  const html = await readFile(file, "utf8");
  assert(
    html.includes("revenue growth") &&
      html.includes("Synthetic test data only") &&
      html.includes("Accounting diagnostics"),
  );
  await p.pdf({ path: "/private/tmp/folio-report.pdf", format: "A4" });
  await click("BKNG");
  assert(
    !(await p.locator("#research-report").innerText()).includes(
      "Synthetic test data only",
    ),
  );
  await click("ABNB");
  await p.setViewportSize({ width: 375, height: 812 });
  for (const page of [
    "Report",
    "Forecast",
    "Forensics",
    "Valuation",
    "Documents",
  ]) {
    await click("Menu");
    await nav(page);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      page,
    );
  }
  assert.deepEqual(errors, []);
  console.log("All modules passed.");
} catch (e) {
  console.log(
    errors,
    await p
      .locator("article")
      .innerText()
      .then((t) => t.slice(-460)),
  );
  throw e;
} finally {
  await browser.close();
}
