// End-to-end drill of the weekly review, conversations in a situation of your own, the hands-free round and the
// melody (intonation) of a recording. Same stand-ins as the other drills: a fake microphone (Chrome's fake audio
// device for the recording), voice and Claude; nothing leaves the machine and the real microphone is never opened.
// Run: npm run test:e2e
import { join } from "node:path";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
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
const WEEKLY = ["Your week: 3 days of practice, 84% of words understood (78% the week before).\n", "Patterns: past tense. I go yesterday -> I went yesterday (pasado irregular).\n", "This week:\n1. Repasa tu cuaderno de errores."];
const TALK = ["We really need it by Friday. Can you make that work?", "Hmm, what if we cut a feature?", "Okay, Monday it is. Thanks."];

const { check, section, finish } = createReport();
const server = await startServer(4324);
const base = server.base;
const { page, pageErrors, h, close } = await openBrowser({ lesson: LESSON, talk: TALK, weekly: WEEKLY });
if (process.env.SHOTS) await page.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 2 });
const { text, waitText, say, pause, claude } = h;
const stored = (col) => page.evaluate((c) => JSON.parse(localStorage.getItem("de:" + c) || "{}"), col);
const today = () => page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
const dayBefore = (key, n) => { const d = new Date(key + "T12:00:00"); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const go = async (tab) => { await page.goto(base + "#" + tab); await page.waitForSelector("#view-" + tab + ".on"); };
const shot = async (name, sel) => { if (!process.env.SHOTS) return; await pause(700); await page.evaluate(() => document.querySelectorAll(".toast, .xp-pop, canvas.burst").forEach((t) => t.remove())); const e = await page.$(sel); if (e) await e.screenshot({ path: join(process.env.SHOTS, name + ".png") }).catch(() => {}); };
const spokenTexts = async () => (await h.spoken()).map((s) => s.text);

try {
  await page.goto(base + "#today", { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.setItem("de:settings", JSON.stringify({ apiKey: "sk-ant-test-0000", handsFree: false, season: "off", pause: "short" })));
  await page.reload({ waitUntil: "networkidle0" });
  await waitText("#lesson-title", /The Careful Rollout/, 20000);
  const T = await today();

  section("1. Weekly review");
  await go("progress");
  check("with no practice yet the review waits", await page.$eval("#weekly-go", (b) => b.disabled) && /Practice a day or two first/.test(await text("#weekly-need")), await text("#weekly-need"));
  // A week and a half of practice: days with readings, a Speak freely answer and corrections in the notebook.
  await page.evaluate((days) => {
    const s = JSON.parse(localStorage.getItem("de:sessions") || "{}");
    days.forEach(([date, acc]) => { s[date] = { date, lesson: "x" + date, title: "Story " + date, reads: {}, missed: ["rollout", "thirty"], accuracy: acc, talks: [], speak: date === days[0][0] ? "yesterday I go to the office" : "" }; });
    localStorage.setItem("de:sessions", JSON.stringify(s));
    localStorage.setItem("de:mistakes", JSON.stringify({ m1: { id: "m1", said: "I go yesterday", fix: "I went yesterday", why: "pasado", source: "speak", added: days[0][0], due: days[0][0], step: 0, streak: 0, tries: 0 } }));
  }, [[dayBefore(T, 1), 84], [dayBefore(T, 3), 80], [dayBefore(T, 9), 78]]);
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector("#view-progress.on");
  check("with practice the review can be written", !(await page.$eval("#weekly-go", (b) => b.disabled)) && (await text("#weekly-chip")) === "Not written yet", await text("#weekly-chip"));
  await page.click("#weekly-go");
  await waitText("#weekly-text", /Repasa tu cuaderno/);
  await page.waitForFunction(() => /Write it again/.test(document.getElementById("weekly-go").textContent));
  const wk = (await claude()).find((c) => c.prompt.includes("Write their weekly review"));
  check("Claude gets the week's facts", !!wk && /Days practiced: 2 \(the week before: 1\)/.test(wk.prompt) && /"I go yesterday" -> "I went yesterday"/.test(wk.prompt) && /yesterday I go to the office/.test(wk.prompt) && /rollout ×2/.test(wk.prompt), wk && wk.prompt.slice(0, 600));
  check("the review is shown, with its dates", /Patterns: past tense/.test(await text("#weekly-text")) && /This week's review/.test(await text("#weekly-meta")) && /^Week of /.test(await text("#weekly-chip")), await text("#weekly-meta"));
  const st = (await stored("settings")).weekReview;
  check("and kept for the week", st && st.text.includes("Repasa") && st.to === T, JSON.stringify(st));
  await shot("weekly", "#weekly-card");
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector("#view-progress.on");
  check("it is still there after a reload", /Patterns: past tense/.test(await text("#weekly-text")) && /Write it again/.test(await text("#weekly-go")));

  section("2. A situation of your own");
  await go("play");
  check("the box for your own situation is there", await h.visible("#talk-own-input") && /Start/.test(await text("#talk-own-go")));
  await page.click("#talk-own-go");
  check("an empty situation asks for a few words", /Describe the situation/.test(await text("#talk-own-msg")));
  await page.type("#talk-own-input", "Negotiate a delivery date with a client who wants it sooner");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.getElementById("talk-game").hidden);
  await waitText("#talk-log", /by Friday/);
  const own = (await claude()).filter((c) => c.prompt.includes("You are role-playing")).pop();
  check("Claude plays the other person of your situation and starts", /as the learner described it: "Negotiate a delivery date with a client who wants it sooner"/.test(own.prompt) && /Start the conversation/.test(own.prompt));
  check("the conversation has your situation's title", /^Negotiate a delivery date with a client who…$/.test(await text("#talk-title")), await text("#talk-title"));
  await page.evaluate(() => document.getElementById("talk-quit").click());
  await page.waitForFunction(() => !document.getElementById("talk-lobby").hidden, { timeout: 5000 });
  const mine = await page.$$eval("#talk-mine .talk-scene", (bs) => bs.map((b) => b.textContent));
  check("it is kept to play again, below the situations", (await page.$$eval("#talk-scenes .talk-scene", (bs) => bs.filter((b) => /Negotiate/.test(b.textContent)).length)) === 0 && mine.length === 1 && /Negotiate a delivery date/.test(mine[0]) && /Your situation/.test(mine[0]), mine.join("|"));
  await shot("talk-own", ".talk-own");
  await page.click("#talk-mine .talk-mine-row button.icon");
  check("and can be removed", (await page.$$("#talk-mine .talk-scene")).length === 0 && !(await stored("settings")).talkMine.length);

  section("3. Hands-free round");
  await page.waitForFunction(() => !document.getElementById("hands-go").disabled);
  const chip = await text("#hands-chip");
  check("the round is ready with your sentences", /^4 sentences ready$/.test(chip), chip); // 1 due mistake + the 3 story sentences
  await h.clearSpoken();
  // the mistake: wrong then right; then the three story sentences right the first time
  await say("I go yesterday", "I went yesterday", ...LESSON.sentences);
  await page.click("#hands-go");
  await page.waitForFunction(() => !document.getElementById("hands-run").hidden);
  check("the round starts and keeps the controls in reach", await h.visible("#hands-pause") && await h.visible("#hands-stop") && !(await h.visible("#hands-go")));
  await page.waitForFunction(() => window.__spoken.some((s) => /^Round complete/.test(s.text)), { timeout: 30000 });
  const said = (await spokenTexts()).join(" "); // the fake voice says long lines sentence by sentence
  check("it speaks the intro, each sentence and how it went", /^Hands-free round\. Listen, then repeat after me\. I went yesterday (Almost\. Listen again\.|Let's try that again\.) I went yesterday (Perfect|Good)\. We shipped/.test(said) && said.includes(LESSON.sentences[2]), said);
  check("and sums up the round aloud", /Round complete: all 4 right\. Great job!$/.test(said), said.slice(-60));
  await page.waitForFunction(() => !document.getElementById("hands-go").hidden, { timeout: 5000 });
  const ses = (await stored("sessions"))[T] || {};
  check("the round counts for today", (ses.rounds || []).length === 1 && (await text("#hands-n")) === "1" && (await text("#hands-xp")) === "10/20", JSON.stringify(ses.rounds) + " " + (await text("#hands-xp")));
  const mk = (await stored("mistakes")).m1;
  check("the mistake moved along as if practiced in Review", mk.tries === 1 && mk.streak === 1 && mk.due > T, JSON.stringify(mk));
  await shot("hands", "#hands");

  section("4. Pause and stop");
  await h.clearSpoken();
  await page.click("#hands-go");
  check("a new round starts clean", !/Round complete/.test(await text("#hands-pos")) && !/of 4 right/.test(await text("#hands-text")));
  await page.waitForFunction(() => document.getElementById("hands-text").textContent.length > 0);
  await page.click("#hands-pause");
  await waitText("#hands-live", /Paused/, 2000).catch(() => {}); // a take closing just then repaints the line a moment later
  check("Pause stops the voice and says so", /Resume/.test(await text("#hands-pause")) && /Paused/.test(await text("#hands-live")), JSON.stringify(await text("#hands-live")));
  const before = (await h.spoken()).length;
  await shot("hands-run", "#hands");
  await pause(600);
  check("nothing more is said while paused", (await h.spoken()).length === before);
  // Resume with nothing to hear: the sentence is said again and the microphone listens. Pause right then.
  await page.click("#hands-pause");
  await page.waitForFunction(() => document.getElementById("hands-mic").classList.contains("rec"), { timeout: 15000 });
  await page.click("#hands-pause");
  await pause(500);
  check("paused while listening, it still says Paused once the microphone has closed", /Paused/.test(await text("#hands-live")) && !(await page.$eval("#hands-mic", (b) => b.classList.contains("rec"))), JSON.stringify(await text("#hands-live")));
  const before2 = (await h.spoken()).length;
  await say(LESSON.sentences[0]);
  await page.click("#hands-pause");
  await page.waitForFunction((n) => window.__spoken.length > n, {}, before2);
  check("Resume goes on", /Pause/.test(await text("#hands-pause")));
  await page.click("#hands-stop");
  await page.waitForFunction(() => !document.getElementById("hands-go").hidden);
  check("Stop ends the round without counting it", ((await stored("sessions"))[T].rounds || []).length === 1);

  check("no errors in the page", pageErrors.length === 0, pageErrors.join(" | "));
} catch (e) {
  check("the drill ran to the end", false, String(e && e.stack || e));
  await page.screenshot({ path: "/tmp/de-e2e-week-failure.png" }).catch(() => {});
} finally {
  await close();
}

// ---------- Melody: a story bundled with recorded clips ----------
// The fake microphone plays a voice-like tone that rises from 120 to 220 Hz (a WAV file Chrome loops).
function wav(path) {
  const rate = 48000, secs = 3, n = rate * secs, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = (i / rate) % 1.5, f = 120 + 100 * (t / 1.5); ph += 2 * Math.PI * f / rate; const v = 0.4 * Math.sin(ph) + 0.2 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph); buf.writeInt16LE(Math.round(v * 32767 * 0.8), 44 + i * 2); }
  writeFileSync(path, buf);
  return path;
}
{
  // MELODY_WAV=<file> plays a real recording instead (used for the manual's picture).
  const voice = process.env.MELODY_WAV || wav(join(mkdtempSync(join(tmpdir(), "de-voice-")), "voice.wav"));
  const { page, pageErrors, h, close } = await openBrowser({ lesson: LESSON, bundled: true, clips: true }, { audioFile: voice });
  try {
    section("5. Melody of a recording");
    await page.goto(base + "#today", { waitUntil: "networkidle0" });
    await page.evaluate(() => localStorage.setItem("de:settings", JSON.stringify({ handsFree: false, season: "off", pause: "short" })));
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(() => document.querySelectorAll(".sent").length > 0, { timeout: 20000 });
    const first = await page.$eval(".sent:nth-child(1) .sent-text", (e) => e.textContent.trim());
    await h.say(first.replace(/[^\w\s']/g, ""));
    await page.evaluate((slow) => { window.__wordMs = slow ? 420 : 150; }, !!process.env.MELODY_WAV); // a take long enough to record the voice
    await page.click("#r-read");
    await h.readIdle();
    await page.waitForSelector(".sent:nth-child(1) .clip-btns", { timeout: 5000 });
    if (!(await page.$eval(".sent:nth-child(1)", (e) => e.classList.contains("active")))) { await page.click("#r-prev"); await page.waitForFunction(() => document.querySelector(".sent:nth-child(1)").classList.contains("active")); }
    const labels = await page.$$eval(".sent:nth-child(1) .clip-btns button", (bs) => bs.map((b) => b.textContent.trim()));
    check("a sentence with a recorded model voice offers Melody", labels.join(",") === "Hear yourself,Compare,Melody", labels.join(","));
    await page.evaluate(() => { const b = [...document.querySelectorAll(".sent:nth-child(1) .clip-btns button")].find((x) => x.textContent.trim() === "Melody"); b.click(); });
    await page.waitForFunction(() => { const p = document.querySelector(".sent:nth-child(1) .melody"); return p && !p.hidden && !/Working out/.test(p.textContent); }, { timeout: 15000 });
    const panel = await page.$eval(".sent:nth-child(1) .melody", (p) => ({ text: p.textContent, canvas: !!p.querySelector("canvas"), seen: p.offsetParent !== null && p.querySelector("canvas") && p.querySelector("canvas").width > 0 }));
    check("Melody shows both curves, a match and a tip", panel.canvas && panel.seen && /Model You Melody match \d+%/.test(panel.text) && /melody|voice/i.test(panel.text.split("%")[1] || ""), panel.text);
    if (process.env.SHOTS) { await page.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 2 }); await page.evaluate(() => document.querySelectorAll(".toast, .xp-pop, canvas.burst, .buddy").forEach((t) => t.remove())); await page.evaluate(() => { document.getElementById("reader").style.visibility = "hidden"; }); const e = await page.$(".sent:nth-child(1)"); if (e) await e.screenshot({ path: join(process.env.SHOTS, "melody.png") }).catch(() => {}); }
    check("no errors in the page", pageErrors.length === 0, pageErrors.join(" | "));
  } catch (e) {
    check("the melody drill ran to the end", false, String(e && e.stack || e));
    await page.screenshot({ path: "/tmp/de-e2e-melody-failure.png" }).catch(() => {});
  } finally {
    await close();
  }
}
await server.close();
process.exit(finish());
