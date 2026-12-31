// End-to-end checks for the learning extras: reading speed, sentences to practice (shadowing), Dictation,
// progress per sound, special dates and the daily reminder setting. Same stand-ins as the other drills:
// a fake microphone, voice and Claude; nothing leaves the machine and the real microphone is never opened.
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
  sentencesEs: ["Enviamos la actualización despacio a un grupo pequeño primero.", "Nadie se quejó, así que ampliamos el despliegue el martes.", "Para el viernes cada cliente tenía la nueva versión."],
  vocab: [{ word: "rollout", inStory: "rollout", ipa: "/ˈroʊlaʊt/", say: "ROUL-aut", pos: "noun", level: "C1", meaning: "a gradual release", es: "despliegue", example: "The rollout took a week." }],
  focus: { title: "Linking", tip: "Une las palabras.", items: [{ text: "widened the", note: "/ˈwaɪdənd ðə/" }] },
  drills: [{ prompt: "The ____ took a week.", options: ["rollout", "silence", "alert", "fix"], answer: "rollout", why: "A gradual release." }],
  speak: "Tell me about a careful release.",
};

const { check, section, finish } = createReport();
const server = await startServer(4322);
const base = server.base;
const { browser, page, pageErrors, h, close } = await openBrowser({ lesson: LESSON });
const { text, waitText, say, readIdle, pause } = h;
const stored = (col) => page.evaluate((c) => JSON.parse(localStorage.getItem("de:" + c) || "{}"), col);
const today = () => page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
// SHOTS=<dir> saves a picture of each new screen there, to look at them.
const shot = async (name, sel) => { if (!process.env.SHOTS) return; const e = await page.$(sel); if (e) await e.screenshot({ path: join(process.env.SHOTS, name + ".png") }); };
const go = async (tab) => { await page.evaluate((t) => { location.hash = "#" + t; }, tab); await pause(250); };

try {
  await browser.defaultBrowserContext().overridePermissions(base, ["notifications"]);
  await page.goto(base + "#today", { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.setItem("de:settings", JSON.stringify({ apiKey: "sk-ant-test-0000", handsFree: false, season: "auto" })));
  await page.reload({ waitUntil: "networkidle0" });
  await waitText("#lesson-title", /The Careful Rollout/, 20000);
  const d0 = await today();

  section("1. Reading speed");
  await page.evaluate(() => { window.__wordMs = 400; }); // 150 words a minute
  await say(LESSON.sentences[0]); await page.click("#r-read"); await readIdle();
  const live0 = await page.$eval(".sent:nth-child(1) .sent-live", (e) => e.textContent);
  check("the sentence shows its words a minute", /\d+ words\/min/.test(live0), live0);
  const read0 = (await stored("sessions"))[d0].reads[0];
  const pace = Math.round(read0.total / (read0.ms / 60000));
  check("the take's speaking time is saved, about 150 words a minute", read0.ms > 0 && pace >= 120 && pace <= 180, "ms " + read0.ms + ", " + pace + " wpm");

  section("2. A sentence read below 90% comes back to practice the next day");
  await page.evaluate(() => { window.__wordMs = 70; document.querySelectorAll(".sent")[1].click(); });
  await say("Nobody explained so we waited the rollout on Tuesday"); await page.click("#r-read"); await readIdle();
  const ph = Object.values(await stored("phrases"));
  check("it is saved with the words missed and its translation", ph.length === 1 && ph[0].missed.includes("complained") && ph[0].es.startsWith("Nadie"), JSON.stringify(ph[0] || {}).slice(0, 160));
  check("it is due tomorrow", ph[0] && ph[0].due > d0);
  await go("review");
  check("today, nothing is due in Review", (await h.visible("#phrase-empty")) && (await text("#phrase-chip")) === "0 due");
  await go("today");
  await page.evaluate(() => { document.querySelectorAll(".sent")[2].click(); });
  await say(LESSON.sentences[2]); await page.click("#r-read"); await readIdle();
  check("a sentence read well is not added", Object.keys(await stored("phrases")).length === 1);

  section("3. Special dates");
  await go("settings");
  const now = new Date(), month = String(now.getMonth() + 1), day = String(now.getDate());
  await page.type("#sd-name", "Ana");
  await page.select("#sd-kind", "birthday");
  await page.select("#sd-month", month);
  await page.type("#sd-day", day);
  await page.type("#sd-year", String(now.getFullYear() - 12));
  await page.select("#sd-palette", "blue");
  await page.click("#sd-add");
  await pause(200);
  check("it is listed", (await text("#special-list")).includes("Ana") && (await text("#special-list")).includes("turns 12"), await text("#special-list"));
  await shot("special-settings", "#special");
  check("it can be previewed from the holiday list", await page.$eval("#set-season", (s) => [...s.querySelectorAll("optgroup")].some((g) => g.label === "Your special dates")));
  await go("today");
  check("on the day, Today greets it with the age", (await text("#hol-name")) === "Happy 12th birthday, Ana!", await text("#hol-name"));
  await page.evaluate(() => window.scrollTo(0, 0)); await shot("special-today", "#hol-banner");
  check("the page takes its look", await page.evaluate(() => /^my-/.test(document.documentElement.dataset.holiday || "")));
  await page.type("#sd-name", "x").catch(() => {}); // the form lives in Settings: typing here does nothing
  await go("settings");
  await page.$$eval(".special-row button", (bs) => bs.find((b) => b.textContent === "Remove").click());
  await pause(200);
  check("removing it takes the look away", !(await page.evaluate(() => /^my-/.test(document.documentElement.dataset.holiday || ""))));
  await page.$eval("#sd-name", (e) => { e.value = ""; });
  await page.type("#sd-name", "Ana"); await page.select("#sd-month", "2"); await page.$eval("#sd-day", (e) => { e.value = "30"; }); await page.click("#sd-add");
  check("a day that does not exist is refused", (await text("#special-msg")).includes("does not exist"), await text("#special-msg"));

  section("4. Daily reminder (browser)");
  check("the reminder card is there", await h.visible("#remind-card"));
  await page.click("#set-remind"); await pause(300);
  const rs = await page.evaluate(() => JSON.parse(localStorage.getItem("de:settings")).reminder);
  check("turning it on saves it with the time", rs && rs.on === true && rs.time === "19:00", JSON.stringify(rs));
  await shot("reminder", "#remind-card");
  check("and says when it comes", (await text("#remind-msg")).includes("19:00"));

  section("5. The next day: practice the sentence after the voice");
  await go("today");
  await page.evaluate(() => {
    const Real = Date, off = 86400000;
    class Later extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }
    window.Date = Later;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await waitText("#lesson-kicker", /^Today's story/, 20000);
  const d1 = await today();
  await go("review");
  check("the sentence is due", (await text("#phrase-chip")) === "1 due" && (await page.$$(".phrase")).length === 1);
  await page.evaluate(() => { window.__spoken.length = 0; });
  await say(LESSON.sentences[1]);
  await page.$$eval(".phrase button", (bs) => bs.find((b) => b.textContent.trim() === "Repeat").click());
  await page.waitForFunction(() => /\d+%/.test(document.querySelector(".phrase .live").textContent), { timeout: 15000 });
  check("the voice says it first", (await page.evaluate(() => window.__spoken.map((s) => s.text))).includes(LESSON.sentences[1]));
  await shot("phrase", "#phrase-card");
  check("then the take is graded", (await page.$eval(".phrase .live", (e) => e.textContent)).startsWith("100%"), await page.$eval(".phrase .live", (e) => e.textContent));
  const p2 = Object.values(await stored("phrases"))[0];
  check("it comes back in three days", p2.due > d1 && p2.step === 1, JSON.stringify({ due: p2.due, step: p2.step }));
  check("and it counts for today", ((await stored("sessions"))[d1].shadowed || []).length === 1);

  section("6. Dictation");
  await go("play");
  check("the lobby is there", await h.visible("#dz-start"));
  await page.click("#dz-start");
  const typed = [];
  for (let k = 0; k < 3; k++) {
    await page.waitForFunction(() => window.__spoken.length && !document.getElementById("dz-game").hidden, { timeout: 5000 });
    await page.waitForFunction((n) => document.getElementById("dz-pos").textContent.startsWith("Sentence " + n), { timeout: 5000 }, k + 1);
    await pause(400);
    const said = await page.evaluate(() => window.__spoken[window.__spoken.length - 1].text);
    // The first one with spelling slips and its last word left out.
    const t = k === 0 ? said.replace("widened", "widenned").replace("slowly", "slowley").replace("every", "evry").replace(/\s+\S+$/, "") : said;
    typed.push({ said, t });
    await page.type("#dz-input", t);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.getElementById("dz-next").hidden, { timeout: 3000 });
    const res = await page.$eval("#dz-result", (e) => e.textContent);
    if (k === 0) await shot("dictation", "#dictation");
    if (k === 0) check("a spelling slip counts half and is shown", /\d+%/.test(res) && !res.startsWith("100%") && (await page.$$("#dz-result .sw.close")).length >= 1, res.slice(0, 80));
    const last = said.split(/\s+/).pop().toLowerCase().replace(/[^a-z']/g, "");
    if (k === 0) check("the word left out is named in words, not only marked", res.includes("Missing: " + last + "."), res.slice(-120));
    else check("sentence " + (k + 1) + " written right: 100%", res.startsWith("100%"), res.slice(0, 80));
    await page.keyboard.press("Enter"); // the Next button has the focus
  }
  await page.waitForFunction(() => !document.getElementById("dz-end").hidden, { timeout: 5000 });
  await shot("dictation-end", "#dictation");
  check("the round ends with its score", /\d+%/.test(await text("#dz-final")));
  check("only the end screen shows", !(await h.visible("#dz-lobby")) && !(await h.visible("#dz-game")));
  const s1 = (await stored("sessions"))[d1];
  check("the round and its XP are saved for today", s1.dictation && s1.dictation.plays === 1 && s1.dictation.xp >= 8 && Object.keys(s1.dictationBy || {}).length === 1, JSON.stringify(s1.dictation));

  section("7. Progress: sounds and reading speed");
  await go("progress");
  check("the sounds card lists sounds", (await page.$$("#sounds .snd")).length >= 2, String((await page.$$("#sounds .snd")).length));
  check("each has six weeks", await page.$$eval("#sounds .snd-weeks", (ws) => ws.every((w) => w.children.length === 6)));
  check("reading speed shows words a minute", /words\/min/.test(await text("#pace-chip")), await text("#pace-chip"));
  await shot("sounds", "#sounds-card"); await shot("pace", "#pace-card");
  check("with a column for the day", (await page.$$("#pace .pace-col")).length >= 1);
  check("21 badges", (await page.$$("#badges .badge")).length === 21);

  section("8. Choosing the reading buddy");
  await go("settings");
  check("three buddies to choose from", (await page.$$eval("#set-buddy-kind option", (os) => os.map((o) => o.value))).join(",") === "ravncito,puppy,kitty");
  await page.select("#set-buddy-kind", "puppy"); await pause(300);
  check("Blacky the puppy takes the reading bar and says hello", (await page.$eval("#buddy", (e) => e.dataset.kind)) === "puppy" && (await text(".buddy-say")).includes("Blacky"), await text(".buddy-say"));
  check("the choice is saved", (await page.evaluate(() => JSON.parse(localStorage.getItem("de:settings")).buddyKind)) === "puppy");
  await page.reload({ waitUntil: "networkidle0" }); await pause(500);
  check("and kept after reopening", (await page.$eval("#buddy", (e) => e.dataset.kind)) === "puppy" && (await page.$eval("#buddy-btn", (e) => e.getAttribute("aria-label"))).startsWith("Blacky"));
  await page.select("#set-buddy-kind", "kitty").catch(async () => { await go("settings"); await page.select("#set-buddy-kind", "kitty"); }); await pause(300);
  check("Michi the kitty too", (await page.$eval("#buddy", (e) => e.dataset.kind)) === "kitty");
  const drawn = await page.$eval("#buddy canvas", (c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
  check("and is drawn", drawn > 2000, String(drawn));

  check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("the drill ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
  await page.screenshot({ path: join(tmpdir(), "de-e2e-extras-failure.png") }).catch(() => {});
  console.log("  screenshot: " + join(tmpdir(), "de-e2e-extras-failure.png"));
} finally {
  await close();
  await server.close();
}
process.exit(finish());
