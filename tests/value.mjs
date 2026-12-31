import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch();
const base = process.argv[2] || "http://127.0.0.1:3000";
try {
  const p = await b.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/#value-study", { waitUntil: "networkidle" });
  await p
    .getByText("Does book-to-market predict future equity returns?")
    .waitFor();
  await p.getByRole("button", { name: "By year" }).click();
  await p
    .locator(".value-study")
    .getByText("-33.67", { exact: true })
    .waitFor();
  await p.getByLabel("Study region").selectOption({ label: "Emerging" });
  await p.getByText("4.44 pp", { exact: true }).waitFor();
  await p.setViewportSize({ width: 375, height: 812 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByRole("button", { name: "By size" }).click();
  assert.deepEqual(errors, []);
  for (const file of [
    "value-study.pdf",
    "value-ledger.csv",
    "value-replication.zip",
  ]) {
    const response = await p.request.get(base + "/" + file);
    assert(response.ok() && (await response.body()).length > 9000);
  }
  console.log("Study verified on " + base);
} finally {
  await b.close();
}
