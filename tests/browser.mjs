import { tmpdir } from "node:os";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 940 },
  });
  page.setDefaultTimeout(7000);
  page.on("pageerror", console.error);
  await page.goto("http://127.0.0.1:3000", {
    waitUntil: "networkidle",
    timeout: 30000,
  });
  await page.screenshot({ path: tmpdir() + "/folio.png" });
  await page.getByText("ABNB · FY2023").waitFor();
  await page.getByRole("button", { name: "Factor research" }).click();
  await page.getByRole("button", { name: "Drawdown", exact: true }).click();
  for (const name of [
    "Robustness",
    "Attribution",
    "Replication",
    "Peer comparison",
  ])
    await page.getByRole("button", { name, exact: true }).click();
  await page.selectOption("[aria-label=Metric]", "2");
  await page.click('[aria-label="Bar chart"]');
  await page.getByText("3Y", { exact: true }).click();
  await page.selectOption('[aria-label="Fiscal year"]', "2022");
  await page.getByText("Valuation", { exact: true }).click();
  await page.getByText("FCFF DCF", { exact: true }).click();
  for (const k of [
    "y1",
    "y2",
    "y3",
    "y4",
    "y5",
    "shares",
    "wacc",
    "growth",
    "cash",
    "debt",
  ]) {
    await page.fill(
      "[name=" + k + "]",
      k === "wacc"
        ? "10"
        : ["growth", "debt", "cash"].includes(k)
          ? "0"
          : "100",
    );
  }
  await page.check("[type=checkbox]");
  await page.click('button:has-text("Calculate valuation")');
  await page.getByText("Scenario value per share · $10.00").waitFor();
  await page.getByText("WACC / g", { exact: true }).waitFor();
  await page.setViewportSize({ width: 375, height: 810 });
  for (const name of [
    "AI filing review",
    "Factor research",
    "Financials",
    "Research notes",
    "Research workflow",
    "Source library",
    "Peer comparison",
  ]) {
    await page.click("[aria-label=Menu]");
    await page.locator("nav").getByText(name).click();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name,
    );
  }
  await page.screenshot({ path: tmpdir() + "/folio-small.png" });
  console.log("Browser smoke test passed");
} finally {
  await browser.close();
}
