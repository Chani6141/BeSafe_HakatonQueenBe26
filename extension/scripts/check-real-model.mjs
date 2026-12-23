// Checks the real model in the browser (T22), outside the tests: npm run build:ext, then
// node scripts/check-real-model.mjs [msedge|chrome]. The first text downloads the model (~120 MB).
import { readFileSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
const dist = path.resolve("dist-extension");
const rules = JSON.parse(readFileSync("../docs/rules/seed-rules.json", "utf8"));
const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(os.tmpdir(), "wm-")), {
  channel: process.argv[2] || "chromium", headless: true,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
const id = new URL(sw.url()).host;
await sw.evaluate(() => chrome.offscreen.createDocument({ url: "offscreen/offscreen.html", reasons: ["WORKERS"], justification: "test" }));
const page = await ctx.newPage();
await page.goto(`chrome-extension://${id}/popup/popup.html`);
for (const text of ["את מטומטמת", "תמונה יפה מאוד!", "nobody likes you, just leave", "send me a pic and don't tell your mom", "what time is the game tomorrow?"]) {
  const t = Date.now();
  const answer = await page.evaluate(([text, rules]) => chrome.runtime.sendMessage({ target: "offscreen", type: "LOCAL_JUDGE", text, rules, rulesVersion: 1 }), [text, rules]);
  console.log(JSON.stringify(text), Date.now() - t, "ms", JSON.stringify(answer));
}
await ctx.close();
