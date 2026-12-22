// Lighthouse check of the built web app (dist/), as a phone on a mobile connection sees it: performance,
// accessibility, best practices and SEO. Fails when a score drops below its floor, and lists what to fix.
// Run: npm run build && npm run lighthouse   (CHROME_PATH picks the Chrome to use; LH_REPORT=path saves the HTML report)
import { preview } from "vite";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import { writeFileSync } from "node:fs";

const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// The lowest score each category may have (0–100). Performance varies the most from machine to machine.
const FLOOR = { performance: Number(process.env.LH_PERF || 80), accessibility: 100, "best-practices": 100, seo: 100 };
const PORT = 4330;

const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: "silent" });
const chrome = await chromeLauncher.launch({ chromePath: CHROME, chromeFlags: ["--headless=new", "--no-first-run", ...(process.env.CI ? ["--no-sandbox"] : [])] });
let failed = false;
try {
  const url = "http://localhost:" + PORT + "/";
  const r = await lighthouse(url, { port: chrome.port, output: ["json", "html"], logLevel: "error", onlyCategories: Object.keys(FLOOR) });
  const lhr = r.lhr;
  if (process.env.LH_REPORT) writeFileSync(process.env.LH_REPORT, r.report[1]);
  console.log("\nLighthouse (mobile) for " + url);
  for (const [id, floor] of Object.entries(FLOOR)) {
    const cat = lhr.categories[id], score = Math.round((cat.score || 0) * 100), ok = score >= floor;
    if (!ok) failed = true;
    console.log((ok ? "  ✓ " : "  ✗ ") + cat.title.padEnd(16) + String(score).padStart(4) + "  (floor " + floor + ")");
    // What costs points in this category: audits that did not pass, with the elements involved.
    cat.auditRefs.filter((a) => a.weight > 0).map((a) => lhr.audits[a.id]).filter((a) => a.score !== null && a.score < 1).forEach((a) => {
      console.log("      - " + a.title + (a.displayValue ? " (" + a.displayValue + ")" : ""));
      const items = (a.details && a.details.items) || [];
      items.slice(0, 4).forEach((it) => { const n = it.node || {}; if (n.snippet || n.selector) console.log("          " + (n.selector || "") + "  " + (n.snippet || "").slice(0, 120)); });
      // A process.env.GITHUB_ACTIONS run shows each failing category as an annotation.
      if (!ok && process.env.GITHUB_ACTIONS) console.log("::warning title=Lighthouse " + cat.title + "::" + a.title);
    });
  }
  const m = (id) => lhr.audits[id] && lhr.audits[id].displayValue;
  console.log("\n  First contentful paint " + m("first-contentful-paint") + " · Largest contentful paint " + m("largest-contentful-paint") + " · Total blocking time " + m("total-blocking-time") + " · Layout shift " + m("cumulative-layout-shift"));
  if (failed && process.env.GITHUB_ACTIONS) console.log("::error title=Lighthouse::A score is below its floor (see the log)");
} finally {
  await chrome.kill();
  await new Promise((r) => server.httpServer.close(r));
}
process.exit(failed ? 1 : 0);
