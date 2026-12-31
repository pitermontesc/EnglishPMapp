// End-to-end checks for reading more than one story a day: an earlier story opened again from Your stories,
// back to today's story with its results intact, and another story asked for after the day's one.
// A fake microphone, voice and Claude; nothing leaves the machine and the real microphone is never opened.
// Run: npm run test:e2e
import { startServer, openBrowser, createReport } from "./harness.mjs";
import { dateKey, addDays } from "../../src/core/text.js";

const LESSON = {
  title: "The Careful Rollout", level: "C1 + C2 words", topic: "work",
  sentences: ["We shipped the update slowly to a small group first.", "Nobody complained, so we widened the rollout on Tuesday."],
  sentencesEs: ["Enviamos la actualización despacio a un grupo pequeño primero.", "Nadie se quejó, así que ampliamos el despliegue el martes."],
  vocab: [{ word: "rollout", inStory: "rollout", ipa: "/ˈroʊlaʊt/", say: "ROUL-aut", pos: "noun", level: "C1", meaning: "a gradual release", es: "despliegue", example: "The rollout took a week." }],
  focus: { title: "Linking", tip: "Une las palabras.", items: [{ text: "widened the", note: "/ˈwaɪdənd ðə/" }] },
  drills: [{ prompt: "The ____ took a week.", options: ["rollout", "silence", "alert", "fix"], answer: "rollout", why: "A gradual release." }],
  speak: "Tell me about a careful release.",
};
const EXTRA = Object.assign({}, LESSON, { title: "The Second Story", sentences: ["The second story starts with a quiet morning.", "Then the build turned green again."] });
const TODAY = dateKey(new Date()), OLD_DAY = addDays(TODAY, -3);
const OLD = Object.assign({}, LESSON, { date: OLD_DAY, source: "app", title: "The Old Deploy", sentences: ["The old deploy took all night.", "In the morning everything worked."] });
const full = (s) => ({ heard: s, hit: s.split(" ").length, total: s.split(" ").length, ok: [], xp: 15 });
const OLD_SESSION = { date: OLD_DAY, lesson: OLD_DAY, title: OLD.title, reads: { 0: full(OLD.sentences[0]), 1: full(OLD.sentences[1]) }, missed: [], drills: {}, speak: "", size: 2 };

const { check, section, finish } = createReport();
const server = await startServer(4326);
const base = server.base;
const { page, pageErrors, h, close } = await openBrowser({ lesson: LESSON });
const { text, waitText, say, readIdle, visible, pause } = h;
const readAll = async (lines) => {
  for (let i = 0; i < lines.length; i++) {
    await page.$eval("#sentences .sent:nth-child(" + (i + 1) + ")", (e) => e.click());
    await say(lines[i]); await page.click("#r-read");
    await page.waitForFunction((k) => !document.querySelectorAll(".sent .score")[k].hidden, { timeout: 20000 }, i); await readIdle();
  }
};
// SHOTS=<dir> saves a picture of each new screen there, to look at them.
const shot = async (name, sel) => { if (!process.env.SHOTS) return; const e = await page.$(sel); if (e) await e.screenshot({ path: process.env.SHOTS + "/" + name + ".png" }); };
const xp = async () => +(await text("#hud-xp")).split("/")[0];
const shelf = () => page.$$eval("#shelf .book", (els) => els.map((e) => ({ tag: e.tagName, title: e.querySelector(".book-t").textContent, d: e.querySelector(".book-d").textContent, stars: e.querySelectorAll(".stars i.on").length })));

try {
  await page.evaluateOnNewDocument(() => { window.__noBundled = true; });
  await page.goto(base + "#today", { waitUntil: "networkidle0" });
  await page.evaluate((o, s) => {
    localStorage.setItem("de:settings", JSON.stringify({ apiKey: "sk-ant-test-0000", handsFree: false, season: "off" }));
    localStorage.setItem("de:lessons", JSON.stringify({ [o.date]: o }));
    localStorage.setItem("de:sessions", JSON.stringify({ [s.date]: s }));
  }, OLD, OLD_SESSION);
  await page.reload({ waitUntil: "networkidle0" });
  await waitText("#lesson-title", /The Careful Rollout/, 20000);

  section("S1. After today's story, the app offers another one");
  check("before finishing, no Read another story button", !(await visible("#more-story")));
  await readAll(LESSON.sentences);
  check("once it is read, Read another story shows on the story and when it is done", await visible("#more-story") && await visible("#done-more"));
  const xpToday = await xp();
  await shot("story-done", "#story-card");

  section("S2. An earlier story opens again from Your stories");
  // Listening's questions for today's story fail first (no connection): that message is about today's story only.
  await page.evaluate(() => { location.hash = "#play"; window.__offline = true; }); await pause(300);
  await page.click("#ls-get");
  await waitText("#ls-msg", /\S/, 20000);
  await page.evaluate(() => { window.__offline = false; });
  await page.evaluate(() => { location.hash = "#progress"; }); await pause(300);
  const s1 = await shelf();
  await shot("shelf", ".stories-card");
  check("Your stories lists today's story and the earlier one as buttons", s1.length === 2 && s1.every((b) => b.tag === "BUTTON") && s1[0].title === "The Careful Rollout" && s1[1].title === "The Old Deploy", JSON.stringify(s1));
  check("the story on Today is marked", /On Today now/.test(s1[0].d));
  await page.evaluate(() => [...document.querySelectorAll("#shelf .book")].find((b) => /Old Deploy/.test(b.textContent)).click());
  await waitText("#lesson-title", /The Old Deploy/);
  check("it opens on Today, read from the start, marked as an earlier story", (await page.evaluate(() => location.hash)) === "#today" && /Story from/.test(await text("#lesson-kicker")) && (await h.scores()).every((x) => x === ""));
  if (process.env.SHOTS) await pause(1500);
  await shot("old-story", "#story-card");
  await page.evaluate(() => { location.hash = "#play"; }); await pause(300);
  check("Listening shows the earlier story without today's failure message", /The Old Deploy/.test(await text("#ls-title")) && (await text("#ls-msg")) === "", await text("#ls-msg"));
  await page.evaluate(() => { location.hash = "#today"; }); await pause(300);
  check("Back to today's story shows; the XP of the day stays", await visible("#back-today") && (await xp()) === xpToday, (await xp()) + " vs " + xpToday);
  await readAll(OLD.sentences);
  const xpAfterOld = await xp();
  check("reading it again earns XP", xpAfterOld > xpToday, xpAfterOld + " vs " + xpToday);

  section("S3. Back to today's story, with its results");
  await page.click("#back-today");
  await waitText("#lesson-title", /The Careful Rollout/);
  check("today's story comes back read, with its scores, and the XP does not change", /Today's story/.test(await text("#lesson-kicker")) && (await h.scores()).every((x) => x !== "") && (await xp()) === xpAfterOld, JSON.stringify(await h.scores()) + " xp " + (await xp()));
  check("Back to today's story hides again", !(await visible("#back-today")));
  await page.reload({ waitUntil: "networkidle0" }); await waitText("#lesson-title", /The Careful Rollout/);
  check("after reloading, the same XP", (await xp()) === xpAfterOld);

  section("S4. Read another story");
  await page.evaluate((j) => { window.__claudeNext.push({ text: j }); }, JSON.stringify(EXTRA));
  await page.$eval("#more-story", (b) => b.scrollIntoView({ block: "center" }));
  await page.click("#more-story");
  await waitText("#lesson-title", /The Second Story/, 20000);
  const asked = (await h.claude()).filter((c) => c.prompt.includes("Create today's English lesson")).pop();
  check("Claude was asked for a story unlike today's", asked && asked.prompt.includes("The Careful Rollout"));
  check("it is marked as another story today, unread, and the XP stays", /Another story today/.test(await text("#lesson-kicker")) && (await h.scores()).every((x) => x === "") && (await xp()) === xpAfterOld);
  const lessons = await page.evaluate(() => JSON.parse(localStorage.getItem("de:lessons")));
  check("it is saved under its own key, next to today's story", !!lessons[TODAY + "-2"] && lessons[TODAY].title === "The Careful Rollout" && lessons[TODAY + "-2"].title === "The Second Story");
  await page.reload({ waitUntil: "networkidle0" });
  check("after reloading, it stays on screen", /The Second Story/.test(await text("#lesson-title")));
  await page.evaluate(() => { location.hash = "#progress"; }); await pause(300);
  const s2 = await shelf();
  check("Your stories keeps today's story and the earlier one with their stars", s2.some((b) => b.title === "The Careful Rollout" && b.stars > 0) && s2.some((b) => b.title === "The Old Deploy" && b.stars > 0), JSON.stringify(s2));
  check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("ran to the end", false, e.message + " | errors: " + pageErrors.slice(0, 3).join(" | "));
} finally { await close(); }

await server.close();
process.exit(finish());
