import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = process.argv[2] || "http://127.0.0.1:3000";
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator(".quotes b").nth(1).waitFor({ timeout: 20000 });
  console.log(await page.locator(".quotes").innerText());
  await page.locator("nav").getByText("Valuation", { exact: true }).click();
  for (const symbol of ["ABNB", "BKNG"]) {
    await page.locator(".labbar").getByText(symbol, { exact: true }).click();
    const apply = page.getByText("Use " + symbol + " quote");
    const price = Number((await apply.innerText()).split("$")[1]);
    await apply.click();
    assert.equal(
      Number(await page.locator("[name=market]").inputValue()).toFixed(2),
      price.toFixed(2),
    );
    assert(
      (await page.locator("[name=quoteSource]").inputValue()).includes(symbol),
    );
    assert(
      (await page.locator("[name=date]").inputValue()).match(
        /^\d{4}-\d{2}-\d{2}$/,
      ),
    );
    await page.locator("[name=market]").fill("101");
    assert.equal(await page.locator("[name=quoteSource]").count(), 0);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("Both quote imports and manual overrides passed");
} finally {
  await browser.close();
}
