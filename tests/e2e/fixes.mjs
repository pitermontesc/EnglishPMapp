// End-to-end checks for flaws found in a review of the app: each one would come back unnoticed without
// a check here. Same stand-ins as the other drills: a fake microphone, voice and Claude; nothing leaves
// the machine and the real microphone is never opened.
// Run: npm run test:e2e
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer, openBrowser, createReport } from "./harness.mjs";

const LESSON = {
  title: "The Careful Rollout", level: "C1 + C2 words", topic: "work",
  sentences: [
    "We shipped the update slowly to a small group first.",
    "Nobody complained, so we widened the rollout on Tuesday.",
    "By Friday every customer had the new version.",
  ],
  vocab: [{ word: "rollout", inStory: "rollout", ipa: "/ˈroʊlaʊt/", say: "ROUL-aut", pos: "noun", level: "C1", meaning: "a gradual release", es: "despliegue", example: "The rollout took a week." }],
  focus: { title: "Linking", tip: "Une las palabras.", items: [{ text: "widened the", note: "/ˈwaɪdənd ðə/" }] },
  drills: [{ prompt: "The ____ took a week.", options: ["rollout", "silence", "alert", "fix"], answer: "rollout", why: "A gradual release." }],
  speak: "Tell me about a careful release.",
};

const { check, section, finish } = createReport();
const server = await startServer(4321);
const base = server.base;
const { page, pageErrors, h, close } = await openBrowser({ lesson: LESSON });
const { text, waitText, say, clickText, readIdle, pause } = h;
const stored = (col) => page.evaluate((c) => JSON.parse(localStorage.getItem("de:" + c) || "{}"), col);
const today = () => page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });

try {
  // A key, no hands-free (one sentence per take), and today's story written by the fake Claude.
  await page.goto(base + "#today", { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.setItem("de:settings", JSON.stringify({ apiKey: "sk-ant-test-0000", handsFree: false, season: "christmas" })));
  await page.reload({ waitUntil: "networkidle0" });
  await waitText("#lesson-title", /The Careful Rollout/, 20000);

  section("1. Re-reading one easy sentence does not farm combo XP");
  await say(LESSON.sentences[0]); await page.click("#r-read"); await readIdle();
  for (let k = 0; k < 4; k++) {
    await say(LESSON.sentences[0]);
    await clickText(".sent:nth-child(1) button", "Read again");
    await readIdle();
  }
  const d0 = await today(), s1 = (await stored("sessions"))[d0];
  check("five reads of the same sentence give no combo bonus", s1 && (s1.bonus || 0) === 0, s1 && "bonus " + s1.bonus);
  check("the combo counter did not climb", !(s1.combo > 1), s1 && "combo " + s1.combo);

  section("2. The voice never plays into an open microphone");
  await page.evaluate(() => { window.__say = []; window.__spoken.length = 0; });
  await page.evaluate(() => document.querySelectorAll(".sent")[1].click());
  await page.click("#r-read"); // listening, nothing said yet
  await page.waitForFunction(() => document.getElementById("r-read").textContent.trim() !== "Read");
  // The holiday word in the banner (Christmas this month): one of the buttons that speak without a Listen guard.
  await page.evaluate(() => document.getElementById("hol-word").click());
  await pause(800);
  check("pressing Listen closes the microphone at once", (await text("#r-read")) === "Read", await text("#r-read"));
  await readIdle(30000);
  const after = (await stored("sessions"))[d0];
  check("and the take is not graded", !after.reads[1]);
  check("and the voice plays", (await page.evaluate(() => window.__spoken.length)) > 0);

  section("3. With the results open, Space does not start a take behind them");
  await page.evaluate(() => document.querySelectorAll(".sent")[1].click());
  await say(LESSON.sentences[1]); await page.click("#r-read"); await readIdle();
  await page.evaluate(() => document.querySelectorAll(".sent")[2].click());
  await say(LESSON.sentences[2]); await page.click("#r-read"); await readIdle();
  await page.waitForFunction(() => !document.getElementById("results").hidden, { timeout: 6000 });
  // The dialog moves the focus to its first button a moment after it opens. Blur only after that: blurred earlier,
  // the focus would land on Continue afterwards and the Space below would press it and close the dialog.
  await page.waitForFunction(() => document.getElementById("results").contains(document.activeElement), { timeout: 3000 });
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await say(LESSON.sentences[2]);
  await page.keyboard.press("Space"); await pause(300);
  check("no take starts", (await text("#r-read")) === "Read" && (await page.evaluate(() => window.__say.length)) === 1);
  await page.waitForFunction(() => document.querySelector(".toast"), { timeout: 4000 }).catch(() => {}); // the badge and streak toasts arrive
  const under = await page.evaluate(() => { const r = document.getElementById("res-x").getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { free: !!(e && e.closest("#res-x")), at: e ? (e.id || e.className || e.tagName) : "none", open: !document.getElementById("results").hidden, toasts: document.querySelectorAll(".toast").length }; });
  check("toasts never cover the close button", under.free && under.toasts > 0, JSON.stringify(under));
  for (let k = 0; k < 6; k++) await page.keyboard.press("Tab");
  check("Tab stays inside the dialog", await page.evaluate(() => document.getElementById("results").contains(document.activeElement)));
  await page.keyboard.press("Escape");
  await page.evaluate(() => { window.__say = []; });

  section("4. Left open past midnight, the app moves to the new day");
  const before = await text("#today-date");
  await page.evaluate(() => {
    const Real = Date, off = 86400000;
    class Later extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }
    window.Date = Later;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction((b) => document.getElementById("today-date").textContent !== b, { timeout: 5000 }, before);
  check("the date in the header changes", true);
  await waitText("#lesson-kicker", /^Today's story/, 20000); // the new day's story, written by the fake Claude
  await page.evaluate(() => document.querySelectorAll(".sent")[0].click());
  await say(LESSON.sentences[0]); await page.click("#r-read"); await readIdle();
  const d1 = await today(), all = await stored("sessions");
  check("today's reading is saved under the new day", d1 !== d0 && !!all[d1] && Object.keys(all[d1].reads || {}).length === 1, Object.keys(all).join(","));
  check("yesterday's session is left as it was", Object.keys(all[d0].reads).length === 3);

  section("5. On a narrow phone, the reader's buttons keep a size a finger can hit");
  for (const w of [390, 320]) {
    await page.setViewport({ width: w, height: 800 }); await pause(300);
    const row = await page.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect(), m = document.querySelector(".reader-main").getBoundingClientRect();
      const b = ["r-prev", "r-listen", "r-read", "r-next"].map(box);
      return { small: b.filter((r) => r.width < 44 || r.height < 44).length, out: b.filter((r) => r.left < m.left - 1 || r.right > m.right + 1).length, name: document.getElementById("r-listen").textContent.trim() };
    });
    check(w + "px: every button is at least 44px, none sticks out of the row, Listen keeps its name", row.small === 0 && row.out === 0 && !!row.name, JSON.stringify(row));
  }
  const note = await page.evaluate(() => {
    const box = document.getElementById("status"), a = document.getElementById("status-action");
    document.getElementById("status-text").textContent = "Add your Anthropic API key to get a new story every day. Until then, practice with this one.";
    a.textContent = "Open Settings"; a.href = "#settings"; a.hidden = false; box.hidden = false;
    const t = document.getElementById("status-text").getBoundingClientRect(), r = a.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.hidden = true;
    return { h: Math.round(r.height), under: r.top >= t.bottom - 1, wide: Math.round(t.width / b.width * 100) };
  });
  check("320px: the status note's action is a 44px target under the message, which keeps the width", note.h >= 44 && note.under && note.wide >= 70, JSON.stringify(note));
  // A button with an icon and a word lays them out side by side, with room between them.
  const loose = [];
  for (const r of ["today", "play", "review", "progress", "settings"]) {
    await page.evaluate((x) => { location.hash = "#" + x; }, r); await pause(300);
    loose.push(...(await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && b.querySelector(":scope > svg.i") && b.querySelector(":scope > span"))
      .filter((b) => !/flex|grid/.test(getComputedStyle(b).display) || b.querySelector(":scope > svg.i").innerHTML.includes("undefined")).map((b) => b.id || b.className))));
  }
  await page.evaluate(() => { location.hash = "#today"; }); await pause(300);
  check("every button with an icon draws it, beside its word", loose.length === 0, loose.join(", "));
  await page.setViewport({ width: 1100, height: 1000 });

  check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("the drill ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
  await page.screenshot({ path: join(tmpdir(), "de-e2e-fixes-failure.png") }).catch(() => {});
  console.log("  screenshot: " + join(tmpdir(), "de-e2e-fixes-failure.png"));
} finally {
  await close();
  await server.close();
}
process.exit(finish());
