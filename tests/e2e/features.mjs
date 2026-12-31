// End-to-end drill of every feature of the app, beyond the daily flow covered by session.mjs:
// reader controls and keyboard, Play story, Hands-free / Listen first / Slow voice, manual stop,
// silence, a recognizer that closes by itself, Chrome speech errors, Read again, tapping words,
// word practice, vocabulary and focus, exercises, Speak freely, Review with spaced repetition,
// Progress, every Settings control, Claude errors and model choice, backup export and import,
// history and streaks, automatic lessons, dark mode, phone width and offline start.
// Same stand-ins as session.mjs (fake microphone, voice and Claude); nothing real is opened.
// Run: npm run test:e2e
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { audioKey, spokenTexts, tappedWord } from "../../src/core/audiokey.js";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer, openBrowser, createReport } from "./harness.mjs";
import { dateKey, addDays } from "../../src/core/text.js";

const STARTER = JSON.parse(readFileSync(new URL("../../src/lessons/starter.json", import.meta.url)));
const S = STARTER.sentences;
const TODAY = dateKey(new Date()), Y1 = addDays(TODAY, -1), Y2 = addDays(TODAY, -2);

const LESSON = {
  title: "The Quiet Release", level: "C1 + C2 words", topic: "work",
  sentences: [
    "Our release went out on Monday without a single alert.",
    "The team celebrated quietly because nobody trusted the silence yet.",
    "By Friday the dashboards proved that the fix was genuinely robust.",
  ],
  vocab: [{ word: "robust", inStory: "robust", ipa: "/roʊˈbʌst/", say: "rou-BAST", pos: "adjective", level: "C1", meaning: "strong and reliable", es: "robusto", example: "We need a robust test suite.", icon: "💪" }],
  // One good illustration (without xmlns, which the app adds), one that is not an SVG and one past the end.
  scenes: [
    { at: 1, svg: '<svg viewBox="0 0 320 180"><rect width="320" height="180" fill="#8ec5e8"/><circle cx="160" cy="90" r="40" fill="#ffd66b"/></svg>', caption: "A quiet office after the release.", captionEs: "Una oficina tranquila después del lanzamiento." },
    { at: 2, svg: "<script>alert(1)</script>", caption: "bad" },
    { at: 9, svg: '<svg viewBox="0 0 320 180"></svg>', caption: "past the end" },
  ],
  focus: { title: "Past tense -ed", tip: "Pronuncia la terminación -ed.", items: [{ text: "celebrated", note: "/ˈsɛləbreɪtɪd/ final -id" }] },
  drills: [{ prompt: "By Friday the fix was genuinely ____.", options: ["robust", "fragile", "silent", "late"], answer: "robust", why: "Robust means strong and reliable." }],
  speak: "Tell me about a release at work that went better than you expected.",
  sentencesEs: ["Nuestro lanzamiento salió el lunes sin una sola alerta.", "El equipo lo celebró en silencio porque nadie confiaba todavía en la calma.", "Para el viernes, los paneles demostraron que el arreglo era realmente robusto."],
};
const COACH = { celebrated: { ipa: "/ˈsɛləbreɪtɪd/", say: "SE-le-brei-tid", tip: "Pronuncia la -ed como una sílaba extra: -id.", pair: "celebrate / celebrated", examples: ["We celebrated the launch.", "They celebrated quietly.", "She celebrated her promotion."], examplesEs: ["Celebramos el lanzamiento.", "Lo celebraron en silencio.", "Ella celebró su ascenso."] } };
const FEEDBACK = ["You answered clearly.\n", "Corrections:\n", "I think the story is about -> I think the story is about (bien)\n", "Repeat: The story is about patience."];
const cfg = { lesson: LESSON, coach: COACH, feedback: FEEDBACK };

// A backup from someone who practiced the two previous days (for history, streak and review).
const YESTERDAY_LESSON = {
  title: "Coffee Before Standup", level: "C1 + C2 words", topic: "life", date: Y1, source: "app",
  sentences: ["I made coffee before the morning standup.", "The meeting was short and surprisingly candid.", "Everyone agreed to test the change thoroughly."],
  vocab: [{ word: "candid", inStory: "candid", meaning: "honest and direct" }], drills: [], speak: "How do your meetings usually go?",
};
const vocabDoc = (word, meaning, due, step) => ({ word, meaning, ipa: "", say: "", es: "", example: "", level: "C1", pos: "adjective", added: Y2, due, step });
const BACKUP = {
  app: "daily-english", version: 1, exportedAt: new Date().toISOString(),
  data: {
    lessons: { [Y1]: YESTERDAY_LESSON },
    sessions: {
      [Y2]: { date: Y2, lesson: Y2, title: "Older story", reads: {}, missed: [], drills: {}, speak: "", accuracy: 80, updatedAt: Y2 + "T10:00:00.000Z" },
      [Y1]: { date: Y1, lesson: Y1, title: YESTERDAY_LESSON.title, reads: {}, missed: [], drills: {}, speak: "", accuracy: 90, updatedAt: Y1 + "T10:00:00.000Z" },
    },
    vocab: { candid: vocabDoc("candid", "honest and direct", Y1, 0), resilient: vocabDoc("resilient", "recovers quickly", TODAY, 1), meticulous: vocabDoc("meticulous", "very careful", addDays(TODAY, 5), 2) },
    words: { thorough: { word: "thorough", misses: 3, hits: 1, last: Y1, heardAs: "through" } },
  },
};

const { check, section, finish } = createReport();
const server = await startServer(4320);
const base = server.base;
const files = mkdtempSync(join(tmpdir(), "de-e2e-files-"));

// ---------- A. A browser without speech recognition ----------
{
  const { page, pageErrors, h, close } = await openBrowser(Object.assign({ noMic: true }, cfg));
  try {
    section("A. A browser without speech recognition");
    await page.goto(base + "#today", { waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    await page.click("#status-close");
    await page.click("#r-read");
    check("Read explains that speech recognition needs Chrome or the Mac app", /open the app in Google Chrome/.test(await h.text("#status-text")));
    await page.click("#r-listen"); await h.pause(150);
    check("Listen still works", (await h.spoken()).some((u) => u.text === S[0]));
    await page.goto(base + "#settings"); await page.waitForSelector("#dev-info li");
    check("Settings says the microphone is not available", /Microphone \(speech recognition\): not available/.test(await h.text("#dev-info")));
    check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
  } catch (e) { check("part A ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | ")); } finally { await close(); }
}

// ---------- B to C. One learner, from first launch to backups ----------
{
  const { browser, page, pageErrors, h, close } = await openBrowser(cfg);
  const { text, visible, waitText, say, plan, clickText, spoken, clearSpoken, claude, active, scores, pause, readIdle } = h;
  const setW = (patch) => page.evaluate((p) => Object.assign(window, p), patch);
  const blur = () => page.evaluate(() => document.activeElement && document.activeElement.blur());
  const pick = (i) => page.$eval("#sentences .sent:nth-child(" + (i + 1) + ")", (e) => e.click());
  const sentClass = (i, cls) => page.$$eval("#sentences .sent:nth-child(" + (i + 1) + ") .tok." + cls, (els) => els.map((e) => e.textContent));
  const scoreOf = async (i) => (await scores())[i];
  const waitScore = (i, timeout = 20000) => page.waitForFunction((k) => { const s = document.querySelectorAll(".sent .score")[k]; return s && !s.hidden; }, { timeout }, i);
  const readOne = async (i, line) => { await pick(i); await say(line); await page.click("#r-read"); await waitScore(i); await readIdle(); };
  try { await browser.defaultBrowserContext().overridePermissions(base, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]); } catch (e) { /* older Chrome: the app falls back to selecting the text */ }

  try {
    section("B1. First launch without an API key");
    await page.goto(base + "#today", { waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    check("the starter story is labeled as such", /Starter story/.test(await text("#lesson-kicker")));
    await page.waitForFunction(() => document.querySelector(".buddy-say").classList.contains("on"), { timeout: 3000 }).catch(() => {});
    check("Ravncito says hello and what to do first", /Ravncito/.test(await text(".buddy-say")) && /Press Read/.test(await text(".buddy-say")));
    check("the note links to Settings", (await text("#status-action")) === "Open Settings" && (await page.$eval("#status-action", (a) => a.getAttribute("href"))) === "#settings");
    check("AI buttons are off and say why on screen", await page.$eval("#coach-btn", (b) => b.disabled) && await page.$eval("#speak-fb", (b) => b.disabled) && await visible("#speak-need") && /API key/.test(await text("#speak-need")));
    check("the sentence to read is in view, above the reading bar, when Today opens", await page.evaluate(() => { const s = document.querySelector(".sent.active").getBoundingClientRect(), r = document.getElementById("reader").getBoundingClientRect(), p = document.getElementById("play-story").getBoundingClientRect(); return s.top < r.top && p.bottom <= r.top; }));
    check("'Create today's story' is hidden without a key", !(await visible("#make-lesson")));
    check("the story's vocabulary words are highlighted", (await page.$$(".tok.vocab")).length >= STARTER.vocab.length);
    await page.click("#status-close");
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    check("a closed note stays closed after reopening", !(await visible("#status")));
    await page.goto(base + "#nope"); await pause(100);
    check("an unknown address opens Today", await page.$eval("#view-today", (v) => v.classList.contains("on")));

    section("B2. Reading settings");
    await page.goto(base + "#settings"); await page.waitForSelector("#set-pause");
    await page.select("#set-pause", "short");
    await page.click("#set-expect"); // off
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector("#set-pause");
    check("pause length is remembered", (await page.$eval("#set-pause", (s) => s.value)) === "short");
    check("'expected words' is remembered", (await page.$eval("#set-expect", (c) => c.checked)) === false);
    await page.click("#set-expect"); // back on

    section("B3. Moving through the story");
    await page.goto(base + "#today"); await page.waitForSelector(".sent.active");
    check("the reading bar starts at sentence 1", (await text("#reader-pos")) === "Sentence 1 of " + S.length && await page.$eval("#r-prev", (b) => b.disabled));
    await page.click("#r-next");
    check("Next moves to sentence 2", (await active()) === 1 && /Sentence 2 of/.test(await text("#reader-pos")));
    await blur(); await page.keyboard.press("ArrowRight");
    check("→ moves forward", (await active()) === 2);
    await page.keyboard.press("ArrowLeft");
    check("← moves back", (await active()) === 1);
    await pick(S.length - 1);
    check("tapping a sentence selects it; Next is off at the end", (await active()) === S.length - 1 && await page.$eval("#r-next", (b) => b.disabled));
    await pick(0); await clearSpoken();
    await page.$eval("#sentences .sent:nth-child(1) .tok", (t) => t.click()); await pause(150);
    const word = (await spoken())[0];
    check("tapping a word says it, slowly", word && word.text === S[0].split(" ")[0] && word.rate === 0.8, JSON.stringify(word));
    await clearSpoken(); await blur(); await page.keyboard.press("l"); await pause(150);
    check("L plays the sentence at normal speed", (await spoken()).some((u) => u.text === S[0] && u.rate === 1));
    await page.click("#opt-slow"); await clearSpoken(); await page.click("#r-listen"); await pause(150);
    check("Slow voice plays it at 0.75", (await spoken()).some((u) => u.text === S[0] && u.rate === 0.75));
    await page.evaluate(() => { window.__ttsMs = 5000; }); await clearSpoken(); await page.click("#r-listen"); await pause(150);
    check("while it plays, Listen becomes Stop", (await text("#r-listen")) === "Stop");
    await page.click("#r-listen"); await pause(150);
    check("pressing Stop ends the audio and brings Listen back", (await text("#r-listen")) === "Listen" && (await spoken()).length === 1);
    await page.click("#r-listen"); await pause(100); await page.click("#play-story"); await pause(150);
    check("other audio that starts puts Listen back", (await text("#r-listen")) === "Listen");
    await page.click("#play-story"); await setW({ __ttsMs: 40 });
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    check("Slow voice is remembered", await page.$eval("#opt-slow", (c) => c.checked));
    await page.click("#opt-slow");

    section("B4. Play story");
    await pick(S.length - 3); await clearSpoken();
    await page.click("#play-story");
    check("the button turns into Stop", (await text("#play-story")) === "Stop");
    await waitText("#play-story", /Play story/);
    check("it plays from the selected sentence to the end, in order", JSON.stringify((await spoken()).map((u) => u.text)) === JSON.stringify(S.slice(-3)));
    check("the last sentence ends up selected", (await active()) === S.length - 1);
    await setW({ __ttsMs: 800 }); await pick(S.length - 3); await clearSpoken();
    await page.click("#play-story"); await pause(300); await page.click("#play-story");
    await pause(1000);
    check("Stop ends it after the current sentence", (await spoken()).length === 1 && (await text("#play-story")) === "Play story" && (await active()) === S.length - 3);
    await setW({ __ttsMs: 40 });

    section("B5. Hands-free reading, then silence");
    await pick(0); await say(S[0], S[1]);
    await page.click("#r-read");
    await waitText("#sentences .sent:nth-child(3) .sent-live", /Nothing was heard/, 25000);
    await readIdle();
    const sc = await scores();
    check("two sentences read in a row are both 100%", sc[0] === "100%" && sc[1] === "100%", sc.slice(0, 3).join(" "));
    check("the third, with nothing said, closes by itself and says so", sc[2] === "");
    check("the plan counts 2 read", /2\/11/.test((await plan())[0].text));

    section("B6. Hands-free off");
    await page.click("#opt-handsfree");
    await say(S[2]); await page.click("#r-read"); await waitScore(2); await pause(1500);
    check("after one sentence the next is selected but not recorded", (await active()) === 3 && (await text("#r-read")) === "Read" && !/Listening/.test(await text("#sentences .sent:nth-child(4) .sent-live")));

    section("B7. Stopping by hand (Space) in the middle");
    await setW({ __wordMs: 250 }); await say(S[3]);
    await blur(); await page.keyboard.press("Space"); await pause(1400); await page.keyboard.press("Space");
    check("the button says Checking… while closing", /Checking…|Read/.test(await text("#r-read")));
    await waitScore(3); await readIdle(); await setW({ __wordMs: 70 });
    const ok3 = await sentClass(3, "ok"), miss3 = await sentClass(3, "miss");
    check("the words said are green and the rest red", ok3.length >= 2 && miss3.length >= 8 && miss3.includes(S[3].split(" ").pop()), ok3.length + " ok / " + miss3.length + " red");
    check("Tap a red word hint is shown", /Tap a red word/.test(await text("#sentences .sent:nth-child(4) .sent-actions")));
    const firstMiss = miss3[0].replace(/[^\w'-]/g, "").toLowerCase();
    check("Ravncito says which word was missed", new RegExp("\u201c" + firstMiss + "\u201d", "i").test(await text(".buddy-say")) && /didn't hear|I heard/.test(await text(".buddy-say")), await text(".buddy-say"));
    check("and that word is marked while he says it", await page.$$eval("#sentences .sent:nth-child(4) .tok.pointed", (ts) => ts.length === 1 && ts[0].classList.contains("miss")));

    section("B7b. Pronunciation over the hard words");
    const sayInfo = () => page.evaluate(() => { const t = document.querySelector("#sentences .tok.has-say"); return t ? { n: document.querySelectorAll("#sentences .tok.has-say").length, say: t.dataset.say, shown: getComputedStyle(t, "::before").content } : null; });
    let si = await sayInfo();
    check("the new words and other tricky words show how to say them above the word", si && si.n >= 7 && si.say && si.shown.includes(si.say), JSON.stringify(si));
    await page.click("#opt-say"); si = await sayInfo();
    check("the Pronunciation switch hides them", si.shown === "none" || si.shown === "normal", JSON.stringify(si));
    await page.click("#opt-say");
    check("and shows them again", (await sayInfo()).shown.includes(si.say));

    section("B8. Read again");
    await say(S[3]);
    await page.$eval("#sentences .sent:nth-child(4) .sent-actions button", (b) => b.click());
    await page.waitForFunction(() => document.querySelectorAll(".sent .score")[3].textContent === "100%", { timeout: 20000 }); await readIdle();
    check("reading again replaces the result", (await sentClass(3, "miss")).length === 0);

    section("B9. The recognizer closes by itself mid-sentence");
    const half = S[4].split(" "), cut = Math.floor(half.length / 2);
    await readOne(4, half.slice(0, cut).join(" ") + " | " + half.slice(cut).join(" "));
    check("the app reopens it and keeps the first half: 100%", (await scoreOf(4)) === "100%", await scoreOf(4));

    section("B10. Listen first");
    await page.click("#opt-listenfirst"); await setW({ __ttsMs: 600 }); await clearSpoken();
    await pick(5); await say(S[5]); await page.click("#r-read");
    await waitText("#r-read", /Listen…/, 2000);
    check("the model plays first and the button says Listen…", true);
    await waitScore(5); await readIdle();
    check("then the sentence is recorded: 100%", (await scoreOf(5)) === "100%" && (await spoken())[0].text === S[5]);
    await page.click("#opt-listenfirst"); await setW({ __ttsMs: 40 });

    section("B11. Chrome speech recognition without internet");
    await pick(6); await setW({ __micDown: "network" }); await page.click("#r-read");
    await waitText("#status-text", /needs an internet connection/, 8000);
    await readIdle();
    check("after a few quick retries the reason is shown and nothing is graded", (await scoreOf(6)) === "");
    await setW({ __micDown: "" });

    section("B12. Leaving Today while recording");
    await setW({ __wordMs: 400 }); await say(S[6]); await page.click("#r-read"); await pause(700);
    await page.click('nav.tabs a[data-tab="review"]'); await pause(400);
    await page.click('nav.tabs a[data-tab="today"]'); await pause(300);
    check("the take is cancelled, not graded", (await scoreOf(6)) === "" && (await text("#r-read")) === "Read");
    await setW({ __wordMs: 70, __say: [] });

    section("B13. A mispronounced word");
    await readOne(6, S[6].replace("cryptic", "critic"));
    check("only that word is red", JSON.stringify(await sentClass(6, "miss")) === JSON.stringify(["cryptic"]));
    check("the coaching note shows under Words to fix without a key", await visible("#coach-need"));
    check("Review lists the word right away, without reopening the app", /cryptic/.test(await page.$eval("#hard-list", (e) => e.textContent)));
    await pick(6); await clearSpoken();
    await page.$eval("#sentences .sent:nth-child(7) .tok.miss", (t) => t.click()); await pause(150);
    check("tapping the red word says it", (await spoken()).some((u) => u.text === "cryptic" && u.rate === 0.8));

    section("B14. Practicing a word (Fix words)");
    check("the word lists what was heard", /heard as “critic”/.test(await text("#fix-list")));
    const rowBtn = (w, label) => page.evaluate((w, l) => { const r = [...document.querySelectorAll("#fix-list .wordrow")].find((x) => x.querySelector(".vword").textContent === w); [...r.querySelectorAll("button")].find((b) => b.textContent.trim() === l).click(); }, w, label);
    await clearSpoken(); await rowBtn("cryptic", "Listen"); await pause(150);
    check("Listen says the word slowly", (await spoken()).some((u) => u.text === "cryptic" && u.rate === 0.8));
    await say("critic"); await rowBtn("cryptic", "Say it");
    await waitText("#fix-list", /Heard “critic”/, 8000);
    check("a wrong try stops by itself and asks to listen and retry", true);
    await say("cryptic"); await rowBtn("cryptic", "Say it");
    await waitText("#fix-list", /Understood: “cryptic”/, 5000);
    check("a right try stops by itself and is confirmed", true);
    await rowBtn("cryptic", "Say it"); // nothing is said this time
    await waitText("#fix-list", /Nothing was heard/, 12000);
    check("with nothing said, the microphone closes by itself after a few seconds", await page.evaluate(() => [...document.querySelectorAll("#fix-list button")].some((b) => b.textContent.trim() === "Say it")));

    section("B15. Vocabulary and pronunciation focus");
    await clearSpoken();
    await page.$eval("#vocab .vcard button", (b) => b.click()); await pause(150);
    const v0 = STARTER.vocab[0];
    const said = (await spoken()).map((u) => u.text + "@" + u.rate);
    check("a vocabulary card says the word, then its example", said[0] === v0.word + ".@0.9" && said[1] === v0.example + "@0.9", said.join(" | "));
    await page.$eval("#focus-items .vcard button", (b) => b.click()); await pause(150);
    check("a focus item is spoken slowly", (await spoken()).some((u) => u.text === STARTER.focus.items[0].text && u.rate === 0.8));

    section("B15b. Explanations and examples in Spanish");
    await page.goto(base + "#today"); await page.waitForSelector(".sent.active");
    await pick(0);
    check("the Español switch is on by default", await visible("#opt-es-wrap") && await page.$eval("#opt-es", (c) => c.checked));
    check("the sentence being read shows its Spanish translation", (await text(".sent.active .sent-es")) === STARTER.sentencesEs[0] && await visible(".sent.active .sent-es"));
    check("only the active sentence shows it", (await page.$$eval(".sent-es", (els) => els.filter((e) => e.offsetParent !== null).length)) === 1);
    check("translations are marked as Spanish", await page.$eval(".sent.active .sent-es", (e) => e.lang === "es"));
    await page.click("#opt-es");
    check("the switch hides it", !(await visible(".sent.active .sent-es")));
    check("and every other Spanish line too (vocabulary, Speak freely help)", await page.$$eval("#vocab .es, #speak-es", (els) => els.length > 0 && els.every((e) => e.offsetParent === null)));
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent.active");
    check("and is remembered", !(await page.$eval("#opt-es", (c) => c.checked)) && !(await visible(".sent.active .sent-es")));
    await page.goto(base + "#settings"); await page.waitForSelector("#set-es");
    check("Settings shows the same choice", !(await page.$eval("#set-es", (c) => c.checked)));
    await page.click("#set-es");
    await page.goto(base + "#today"); await page.waitForSelector(".sent.active");
    check("turning it on in Settings brings the translations back", await page.$eval("#opt-es", (c) => c.checked) && await visible(".sent.active .sent-es") && await page.$$eval("#vocab .es", (els) => els.some((e) => e.offsetParent !== null)));
    const card0 = await text("#vocab .vcard");
    check("vocabulary cards explain the word in Spanish", card0.includes(v0.noteEs));
    check("and translate the example", card0.includes(v0.exampleEs));
    check("Speak freely gives help in Spanish with useful phrases", (await text("#speak-es")) === STARTER.speakHelpEs);

    section("B16. Exercises, all correct");
    for (let i = 0; i < STARTER.drills.length; i++) await clickText("#drills .drill:nth-child(" + (i + 1) + ") button", STARTER.drills[i].answer);
    check("a right answer bounces as it is picked", (await page.$$("#drills button.right.just")).length === STARTER.drills.length);
    // The buttons lock once answered; the keyboard focus must not fall back to the top of the page.
    check("the focus lands on the answer's explanation, not the top of the page", await page.evaluate(() => !!document.activeElement.closest("#drills .drill:last-child .answer")), await page.evaluate(() => document.activeElement.tagName + "." + document.activeElement.className));
    check("each answer is explained in Spanish", (await page.$$eval("#drills .drill .es", (els) => els.map((e) => e.textContent))).join("|") === STARTER.drills.map((d) => d.whyEs).join("|"));
    check("the chip shows a perfect score", (await text("#drill-chip")) === STARTER.drills.length + "/" + STARTER.drills.length + " correct" && await page.$eval("#drill-chip", (c) => c.classList.contains("good")));
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    check("answers stay locked after reopening, without animating again", (await page.$$("#drills button.right")).length === STARTER.drills.length && (await page.$$("#drills button:not([disabled])")).length === 0 && (await page.$$("#drills .just")).length === 0);

    section("B17. The plan jumps to each part");
    await page.$$eval(".step", (els) => els[3].click()); await pause(200);
    check("Speak freely gets the focus", await page.evaluate(() => document.activeElement.id) === "speak-card");

    section("B18. Speak freely without a key");
    await say("I think the story is about patience");
    await page.click("#speak-rec"); await pause(800); await page.click("#speak-rec");
    await waitText("#speak-text", /patience/);
    check("what was said is kept", (await text("#speak-text")) === "I think the story is about patience");
    await page.click("#speak-rec"); await pause(200); await page.click("#speak-rec");
    await waitText("#speak-live", /Nothing was heard/);
    check("an empty try adds nothing", (await text("#speak-text")) === "I think the story is about patience");
    check("feedback needs a key", await page.$eval("#speak-fb", (b) => b.disabled));

    section("B19. Review");
    await page.goto(base + "#review"); await page.waitForSelector("#due-chip");
    check("new words are not due until tomorrow", (await text("#due-chip")) === "0 due" && await visible("#due-empty"));
    check("difficult words are listed", (await page.$$("#hard-list .wordrow")).length > 0 && !(await visible("#hard-empty")));
    check("a word said well is not listed as difficult", !(await page.$$eval("#hard-list .vword", (els) => els.map((e) => e.textContent))).includes("cryptic"));

    section("B20. Progress");
    await page.goto(base + "#progress"); await page.waitForSelector("#bars");
    const acc = (await page.evaluate(() => JSON.parse(localStorage.getItem("de:sessions")))) [TODAY].accuracy;
    check("today counts as a practiced day", (await text("#st-days")) === "1" && (await text("#st-streak")) === "1");
    check("average accuracy matches today's", (await text("#st-acc")) === acc + "%", (await text("#st-acc")) + " vs " + acc);
    check("words in review = the story's vocabulary", (await text("#st-vocab")) === String(STARTER.vocab.length));
    check("missed words table shows tries", /cryptic/.test(await text("#miss-table")) && (await page.$$("#bars .bar")).length === 1);

    section("B21. Microphone log");
    // The log lives in memory (it starts over when the app reopens), so make a take with a restart now.
    await page.goto(base + "#today"); await page.waitForSelector(".sent");
    const s7 = S[7].split(" ");
    await readOne(7, s7.slice(0, 6).join(" ") + " | " + s7.slice(6).join(" "));
    await page.goto(base + "#settings"); await page.waitForSelector("#log-copy");
    await page.$eval("details.trouble", (d) => { d.open = true; });
    await page.click("#log-copy");
    await waitText("#log-msg", /Copied|Selected/);
    const log = await page.$eval("#log-text", (t) => t.value);
    check("the log can be copied", /Copied|Selected/.test(await text("#log-msg")) && !(await page.$eval("#log-text", (t) => t.hidden)));
    check("it records each take and the recognizer restart", /app start take/.test(log) && /RESTART/.test(log) && /app take closed/.test(log), log.split("\n").filter((l) => /RESTART|start take|take closed/.test(l)).slice(0, 4).join(" || ") + " [" + log.split("\n").length + " lines]");

    section("B22. Ravncito and the lesson animations");
    await page.goto(base + "#today", { waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    const bud = () => page.$eval("#buddy", (b) => {
      const c = b.querySelector("canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let ink = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) ink++;
      const bubble = b.querySelector(".buddy-say");
      return { state: b.dataset.state, mood: b.dataset.mood || "", say: bubble.classList.contains("on") ? bubble.textContent : "", hidden: b.hidden, ink };
    });
    const frame = async () => page.$eval("#buddy canvas", (c) => c.toDataURL());
    check("he stands on the reading bar, drawn, and can be tapped", (await bud()).ink > 800 && await visible("#buddy-btn"));
    const f1 = await frame(); await pause(400);
    check("he moves even when nothing happens (breathing, blinking)", f1 !== (await frame()));
    check("the sentences rise in when the story opens", await page.$eval("#sentences", (b) => b.classList.contains("enter")) && await page.$eval(".sent", (e) => getComputedStyle(e).animationName === "sent-in"));
    if (await page.$eval("#opt-handsfree", (c) => c.checked)) await page.click("#opt-handsfree");
    await setW({ __ttsMs: 3000 }); await pick(5); await page.click("#r-listen"); await pause(700);
    check("while the voice reads, he talks and the word it is on lights up", (await bud()).state === "talk" && (await page.$$(".sent.active .tok.speaking")).length === 1);
    const firstLit = await page.$eval(".sent.active .tok.speaking", (t) => [...t.parentNode.querySelectorAll(".tok")].indexOf(t));
    await pause(1200);
    const laterLit = await page.$eval(".sent.active .tok.speaking", (t) => [...t.parentNode.querySelectorAll(".tok")].indexOf(t)).catch(() => -1);
    check("the light follows the voice through the sentence", laterLit > firstLit, firstLit + " → " + laterLit);
    await page.click("#r-listen"); await pause(250); await setW({ __ttsMs: 40 });
    check("Stop clears the light and he goes back to idle", (await page.$$(".tok.speaking")).length === 0 && (await bud()).state === "idle");
    await setW({ __wordMs: 250 }); await pick(5); await say(S[5]); await page.click("#r-read"); await pause(300);
    check("while you read, he listens", (await bud()).state === "listen");
    await waitScore(5); await readIdle(); await setW({ __wordMs: 70 }); await pause(150);
    const good = await bud();
    check("a sentence read well: he jumps for joy and praises it", good.mood === "happy" && /Perfect|Great|clear|Nice|Well said|Excellent/.test(good.say), JSON.stringify(good));
    check("the graded sentence animates its words and its score", await page.$eval(".sent:nth-child(6)", (li) => li.classList.contains("just-graded") && getComputedStyle(li.querySelector(".score")).animationName === "pop"));
    await pause(1500);
    await readOne(6, S[6].split(" ").map((w, i) => (i % 2 ? "banana" : w)).join(" ")); await pause(150);
    const poor = await bud();
    check("a sentence with many misses: he tilts his head and says what to do", poor.mood === "tilt" && /red words/.test(poor.say), JSON.stringify(poor));
    await pause(1600); await page.click("#buddy-btn"); await pause(250);
    const tip = await bud();
    check("tapping him gives a tip", /hop|eureka/.test(tip.mood) && tip.say.length > 10, JSON.stringify(tip));
    await page.goto(base + "#settings"); await page.waitForSelector("#set-buddy");
    check("Settings can hide him (on by default)", await page.$eval("#set-buddy", (c) => c.checked));
    const centerBuddy = () => page.$eval("#set-buddy", (c) => c.scrollIntoView({ block: "center" })); // not under the sticky top bar
    await centerBuddy(); await page.click("#set-buddy");
    await page.reload({ waitUntil: "networkidle0" }); await page.goto(base + "#today"); await page.waitForSelector(".sent");
    check("hidden, he stays hidden after reopening", (await bud()).hidden && !(await visible("#buddy-btn")));
    await page.goto(base + "#settings"); await page.waitForSelector("#set-buddy"); await centerBuddy(); await page.click("#set-buddy"); await page.goto(base + "#today"); await pause(150);
    check("and comes back when switched on", !(await bud()).hidden);
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent"); await pause(300);
    const still1 = await frame(); await pause(500);
    check("with reduced motion he is drawn standing still, and the story does not animate", (await bud()).ink > 800 && still1 === (await frame()) && await page.$eval(".sent", (e) => getComputedStyle(e).animationName === "none"));
    await page.emulateMediaFeatures([]);
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent");

    section("B23. Holiday looks");
    const season = async (v) => { await page.goto(base + "#settings"); await page.waitForSelector("#set-season"); await page.select("#set-season", v); await pause(200); };
    const look = () => page.evaluate(() => ({ id: document.documentElement.getAttribute("data-holiday"), fall: (document.querySelector("canvas.hol-fall") || {}).dataset?.kind || null,
      lights: document.querySelectorAll(".hol-lights i").length, shapes: [...new Set([...document.querySelectorAll(".hol-lights i.shape")].map((i) => i.dataset.shape))].join(","), bulb: (document.querySelector(".hol-lights i:nth-child(1)") && getComputedStyle(document.querySelector(".hol-lights i:nth-child(1)")).backgroundColor) || "",
      hat: getComputedStyle(document.querySelector(".brand"), "::before").backgroundImage.includes("svg"), accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() }));
    const inkOf = (test) => page.$eval("#buddy canvas", (c, t) => { const f = new Function("r", "g", "b", "return " + t); const x = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i + 3] > 200 && f(x[i], x[i + 1], x[i + 2])) n++; return n; }, test);
    await season("christmas");
    let lk = await look();
    check("Christmas: snow falls behind the page, lights hang under the top bar and the logo wears a hat", lk.id === "christmas" && lk.fall === "snow" && lk.lights > 20 && lk.hat, JSON.stringify(lk));
    check("what falls does not catch clicks", await page.$eval("canvas.hol-fall", (c) => getComputedStyle(c).pointerEvents === "none"));
    await page.goto(base + "#today"); await page.waitForSelector(".sent"); await pause(300);
    check("Ravncito wears a Santa hat", (await inkOf("r > 180 && g < 90 && b < 90")) > 60);
    check("Today shows the holiday banner with a holiday word and its Spanish", await h.visible("#hol-banner") && (await h.text("#hol-en")).length > 1 && (await h.text("#hol-es")).length > 1);
    await season("halloween");
    lk = await look();
    check("Halloween: bats fly, the accent turns orange and the lights become pumpkins and bats", lk.id === "halloween" && lk.fall === "bats" && lk.lights > 20 && lk.shapes === "pumpkin,bat" && lk.accent === "#ff9a3d", JSON.stringify(lk));
    await page.goto(base + "#today"); await page.waitForSelector(".sent"); await pause(300);
    check("Ravncito wears a witch hat (orange band, no Santa red)", (await inkOf("r > 230 && g > 110 && g < 160 && b < 60")) > 8 && (await inkOf("r > 180 && g < 90 && b < 90")) < 20);
    check("the banner names Halloween", /Halloween/.test(await h.text("#hol-name")));
    for (const v of ["newyear", "valentine", "stpatrick", "easter", "july4", "thanksgiving", "premiere"]) {
      await season(v); lk = await look();
      check(v + ": its own look, with something falling, its own shapes on the lights and a hat on the logo", lk.id === v && !!lk.fall && lk.lights > 20 && !!lk.shapes && lk.hat, JSON.stringify(lk));
    }
    await season("off");
    lk = await look();
    check("Off: nothing falls, no lights, no hat, the gold accent is back", !lk.id && !lk.fall && lk.lights === 0 && !lk.hat && lk.accent === "#dcc283", JSON.stringify(lk));
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector("#set-season");
    check("the choice is kept after reopening", (await page.$eval("#set-season", (e) => e.value)) === "off" && !(await look()).id);
    await page.goto(base + "#today"); await page.waitForSelector(".sent");
    check("with the look off, Today has no holiday banner", !(await h.visible("#hol-banner")));
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await season("christmas"); await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector("#set-season");
    lk = await look();
    check("with reduced motion the lights stay but nothing falls", lk.id === "christmas" && !lk.fall && lk.lights > 20, JSON.stringify(lk));
    await page.emulateMediaFeatures([]);
    await season("auto");
    check("Automatic says which holiday comes next", /Next: /.test(await h.text("#season-hint")));
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    await page.goto(base + "#settings"); await page.waitForSelector("#set-test"); // C1 starts in Settings, where B21 left off

    section("C1. Settings: model and automatic story");
    const hit = await page.$eval("#set-test", (b) => { b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return t === b || b.contains(t) ? "ok" : (t ? t.tagName + "#" + t.id + "." + t.className : "none"); });
    check("the Test button is not covered by anything", hit === "ok", hit);
    await page.click("#set-test");
    check("testing without a key asks for one", (await text("#set-msg")) === "Enter an API key first.", await text("#set-msg") + " / key=" + await page.$eval("#set-key", (e) => e.value));
    await page.type("#set-key", "sk-ant-test-0000");
    await page.select("#set-model", "claude-sonnet-5-5");
    await page.click("#set-auto"); // off
    await page.click("#set-save"); await waitText("#set-msg", /Saved/);
    check("Claude shows as connected with the chosen model", (await text("#ai-chip")) === "Connected" && /connected with claude-sonnet-5-5/.test(await text("#dev-info")));
    await page.goto(base + "#today"); await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent");
    check("with automatic stories off, it offers to create today's story", /not ready yet/.test(await text("#status-text")) && await visible("#make-lesson"));
    check("no story was requested by itself", (await claude()).length === 0);

    section("C2. Claude errors when creating the story");
    const failures = [
      [{ status: 429, errorType: "rate_limit_error" }, /Too many requests/],
      [{ text: "Sorry, here is your lesson without JSON." }, /could not be read/],
      [{ status: 529, errorType: "overloaded_error" }, /Claude is busy right now/],
      [{ status: 500, errorType: "api_error" }, /Claude had a problem/],
      // A 403 is tried again without web search (the key may not allow it); the model refused both times.
      [[{ status: 403, errorType: "permission_error" }, { status: 403, errorType: "permission_error" }], /cannot use the chosen model/],
      [{ status: 404, errorType: "not_found_error" }, /not available for this key/],
    ];
    for (const [next, re] of failures) {
      await setW({ __claudeNext: [].concat(next) });
      await page.$eval("#make-lesson", (b) => b.scrollIntoView({ block: "center" }));
      await page.click("#make-lesson");
      await waitText("#status-text", re);
      await page.waitForFunction(() => { const b = document.getElementById("make-lesson"); return !b.disabled && /Create today/.test(b.textContent); });
      check("explained: " + re.source.replace(/\\/g, ""), true);
    }
    await page.$eval("#make-lesson", (b) => {
      b.scrollIntoView({ block: "center" });
      window.__makeLabels = [];
      new MutationObserver(() => { const t = b.textContent; if (window.__makeLabels[window.__makeLabels.length - 1] !== t) window.__makeLabels.push(t); }).observe(b, { childList: true, characterData: true, subtree: true });
    });
    await page.click("#make-lesson");
    await waitText("#lesson-title", /The Quiet Release/, 20000);
    const labels = await page.evaluate(() => window.__makeLabels);
    check("while Claude writes, the button says which part it is on", labels[0] === "Writing your story…" && labels.includes("Writing the story…") && labels.includes("Adding the exercises…") && labels.length >= 4, labels.join(" | "));
    check("then it works: today's story replaces the starter", /Today's story/.test(await text("#lesson-kicker")) && (await page.$$(".sent")).length === 3 && !(await visible("#make-lesson")));
    const made = (await claude()).filter((c) => c.prompt.includes("Create today's English lesson")).pop();
    check("the request uses the chosen model, with fallbacks", made.model === "claude-sonnet-5-5" && /server-side-fallback-2026-07-01/.test(made.beta) && made.fallbacks === "default");
    check("the request asks for translations and explanations in Spanish", ["sentencesEs", "noteEs", "exampleEs", "whyEs", "speakHelpEs"].every((f) => made.prompt.includes(f)));
    check("the request asks to reuse the learner's difficult words", /Reuse some of the learner's difficult words if natural: (?!none)/.test(made.prompt));

    section("C3. Coaching with no connection, then with Haiku");
    await page.click("#opt-handsfree"); // back on
    await pick(0); await say(LESSON.sentences[0], LESSON.sentences[1].replace("celebrated", "celebrate"), LESSON.sentences[2]);
    await page.click("#r-read");
    await page.waitForFunction(() => !document.getElementById("story-done").hidden, { timeout: 30000 });
    check("hands-free read all three sentences", (await scores()).every((s) => s));
    check("finishing the story: Ravncito cheers, says the score, and confetti falls", await page.$eval("#buddy", (b) => b.dataset.state === "cheer" && /understood/.test(b.querySelector(".buddy-say").textContent)) && (await page.$$("#story-done canvas.confetti")).length === 1);
    await page.goto(base + "#settings"); await page.waitForSelector("#set-model");
    await page.select("#set-model", "claude-haiku-5-5"); await page.click("#set-save"); await waitText("#set-msg", /Saved/);
    await page.goto(base + "#today"); await page.waitForSelector("#coach-btn:not([disabled])");
    await setW({ __offline: true });
    await page.click("#coach-btn");
    await waitText("#status-text", /No connection to Claude/, 20000);
    check("no connection is explained and the button comes back", await page.$eval("#coach-btn", (b) => !b.disabled));
    await setW({ __offline: false });
    await page.click("#coach-btn");
    await waitText("#fix-list", /sílaba extra/);
    const coachCall = (await claude()).filter((c) => c.prompt.includes("pronunciation coach")).pop();
    check("coaching uses Haiku without fallbacks (Haiku does not take them)", coachCall.model === "claude-haiku-5-5" && !/server-side-fallback/.test(coachCall.beta) && coachCall.fallbacks === undefined);
    check("the button says the coaching is ready", (await text("#coach-btn")) === "Coaching ready");
    await clearSpoken(); await page.evaluate(() => [...document.querySelectorAll("#fix-list .row button")].find((b) => b.textContent === "celebrate").click()); await pause(150);
    check("the contrast pair is playable", (await spoken()).some((u) => u.text === "celebrate"));
    await page.evaluate(() => document.querySelector("#fix-list li.ex").click()); await pause(150);
    check("the example sentences are playable", (await spoken()).some((u) => u.text === COACH.celebrated.examples[0]));
    const fixText = await text("#fix-list");
    check("coaching examples come with their Spanish translation", COACH.celebrated.examplesEs.every((t) => fixText.includes(t)));
    check("Claude's story brings its Spanish translation", (await text(".sent.active .sent-es")).length > 0 && LESSON.sentencesEs.includes(await text(".sent.active .sent-es")));

    section("C4. Feedback that Claude declines, then a retry");
    await say("I think the story is about patience"); await page.click("#speak-rec"); await pause(800); await page.click("#speak-rec");
    await waitText("#speak-text", /patience/);
    await setW({ __claudeNext: [{ stopReason: "refusal" }] });
    await page.click("#speak-fb"); await waitText("#speak-feedback", /declined/);
    check("a refusal is explained", await page.$eval("#speak-fb", (b) => !b.disabled));
    await page.click("#speak-fb"); await waitText("#speak-feedback", /Repeat:/);
    check("retrying gives the feedback", /You answered clearly/.test(await text("#speak-feedback")));

    section("C5. Backup");
    const cdp = await page.createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: files });
    await page.goto(base + "#settings"); await page.waitForSelector("#exp-btn");
    await page.click("#exp-btn"); await waitText("#data-msg", /Backup ready/);
    let saved = null;
    for (let i = 0; i < 50 && !saved; i++) { saved = readdirSync(files).find((f) => f === "daily-english-backup-" + TODAY + ".json"); if (!saved) await pause(100); }
    const raw = saved ? readFileSync(join(files, saved), "utf8") : "";
    const backup = raw ? JSON.parse(raw) : {};
    check("the backup file is downloaded with today's date", !!saved);
    check("it has today's story, session, words and vocabulary", backup.app === "daily-english" && backup.data.lessons[TODAY] && backup.data.sessions[TODAY] && backup.data.words.celebrated && backup.data.vocab.robust);
    check("it does not contain the API key", raw && !raw.includes("sk-ant"));
    writeFileSync(join(files, "not-a-backup.json"), "{}");
    await (await page.$("#imp-file")).uploadFile(join(files, "not-a-backup.json"));
    await waitText("#data-msg", /not a Daily English backup/);
    check("a wrong file is refused", true);

    section("C6. Removing the key");
    await page.$eval("#set-key", (e) => { e.value = ""; });
    // Coming back up from the data card can leave Save under the sticky top bar: bring it into view first, as a person would.
    await page.$eval("#set-save", (b) => b.scrollIntoView({ block: "center" })); await page.click("#set-save");
    await waitText("#set-msg", /Without an API key/);
    check("the app says what still works", (await text("#ai-chip")) === "No API key");
    await page.goto(base + "#today"); await page.waitForSelector(".sent");
    check("AI buttons are off again and say why", await page.$eval("#speak-fb", (b) => b.disabled) && await visible("#speak-need"));

    section("C7. Dark look and phone width");
    const bg = () => page.evaluate(() => { const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; });
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    const light = await bg();
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    const dark = await bg();
    check("the page is dark in both system modes, like ravn.com", light < 0.1 && dark < 0.1, light.toFixed(2) + " / " + dark.toFixed(2));
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const wide = [];
    for (const tab of ["today", "review", "progress", "settings"]) {
      await page.goto(base + "#" + tab); await pause(250);
      const w = await page.evaluate(() => document.documentElement.scrollWidth);
      if (w > 390) wide.push(tab + " " + w);
    }
    check("no tab scrolls sideways on a phone", wide.length === 0, wide.join(", "));
    await page.goto(base + "#settings"); await pause(250);
    const tiny = await page.evaluate(() => [...document.querySelectorAll("nav.tabs a, #view-settings button, #view-settings select, #view-settings .check")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim().slice(0, 20)));
    check("tabs and Settings controls are at least 44 px tall on a phone", tiny.length === 0, tiny.join(", "));
    await page.goto(base + "#today"); await pause(250);
    check("the reading bar stays on screen on a phone", await page.evaluate(() => { const r = document.getElementById("reader").getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top < innerHeight; }));
    await page.emulateMediaFeatures([]); await page.setViewport({ width: 1100, height: 1000 });

    section("C8. Opening the app with no internet");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.reload({ waitUntil: "networkidle0" }); // now every file goes through the offline cache
    const before = pageErrors.length;
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".sent", { timeout: 10000 });
    check("the app opens offline with today's story and results", (await text("#lesson-title")) === LESSON.title && (await page.$$(".sent .score:not([hidden])")).length === 3);
    await page.setOfflineMode(false);
    pageErrors.splice(before); // the browser logs the failed network requests while offline

    check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
  } catch (e) {
    check("parts B and C ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
    await page.screenshot({ path: join(tmpdir(), "de-e2e-features-failure.png") }).catch(() => {});
    console.log("  screenshot: " + join(tmpdir(), "de-e2e-features-failure.png"));
  } finally { await close(); }
}

// ---------- D. Another device: importing history ----------
{
  const { page, pageErrors, h, close } = await openBrowser(cfg);
  const { text, visible, waitText, pause, claude } = h;
  const stored = (col) => page.evaluate((c) => JSON.parse(localStorage.getItem("de:" + c) || "{}"), col);
  try {
    section("D1. Importing a backup with two earlier days");
    await page.goto(base + "#settings", { waitUntil: "networkidle0" }); await page.waitForSelector("#imp-file");
    writeFileSync(join(files, "history.json"), JSON.stringify(BACKUP));
    await (await page.$("#imp-file")).uploadFile(join(files, "history.json"));
    await waitText("#data-msg", /Imported 7 records/);
    check("all records are imported", true);
    await page.goto(base + "#today"); await page.waitForSelector(".sent");
    check("the latest story is shown with its date", (await text("#lesson-title")) === YESTERDAY_LESSON.title && (await text("#lesson-kicker")).includes("Latest story, " + Y1));
    check("a story without Spanish hides the Español switch", !(await visible("#opt-es-wrap")) && (await page.$$eval(".sent-es", (els) => els.every((e) => e.hidden))));
    check("the streak counts yesterday and the day before", (await text("#streak")) === "2-day streak");

    section("D2. Spaced review");
    await page.goto(base + "#review"); await page.waitForSelector("#due-chip");
    check("two words are due (one overdue, one today)", (await text("#due-chip")) === "2 due");
    check("the overdue word comes first", (await page.$eval("#due-list .vcard .vword", (e) => e.textContent)) === "candid");
    check("the meaning is hidden until asked", await page.$eval("#due-list .vcard", (c) => c.querySelector(".small").closest("div[hidden]") !== null));
    await h.clickText("#due-list .vcard:nth-child(1) button", "Show meaning");
    await h.clickText("#due-list .vcard:nth-child(1) button", "I knew it");
    check("knowing it removes it from today", (await text("#due-chip")) === "1 due");
    await h.clickText("#due-list .vcard:nth-child(1) button", "Show meaning");
    await h.clickText("#due-list .vcard:nth-child(1) button", "Again tomorrow");
    check("nothing left to review", (await text("#due-chip")) === "0 due" && await visible("#due-empty"));
    const v = await stored("vocab");
    check("a known word comes back in 3 days", v.candid.step === 1 && v.candid.due === addDays(TODAY, 3) && v.candid.lastReview === TODAY, JSON.stringify(v.candid));
    check("a missed word comes back tomorrow", v.resilient.step === 0 && v.resilient.due === addDays(TODAY, 1), JSON.stringify(v.resilient));
    check("a word not due yet is untouched", v.meticulous.due === addDays(TODAY, 5));
    check("imported difficult words are listed", /thorough/.test(await text("#hard-list")));

    section("D3. Progress with history");
    await page.goto(base + "#progress"); await page.waitForSelector("#bars");
    check("two days, 85% on average", (await text("#st-days")) === "2" && (await text("#st-acc")) === "85%");
    check("words in review include the starter's and the imported ones", (await text("#st-vocab")) === String(STARTER.vocab.length + 3));
    check("one bar per day, newest first", JSON.stringify(await page.$$eval("#bars .bar span:first-child", (els) => els.map((e) => e.textContent))) === JSON.stringify([Y1, Y2]));
    check("the missed-words table has the imported word", /thorough\s*3\s*1/.test((await text("#miss-table")).replace(/\s+/g, " ")) || /thorough/.test(await text("#miss-table")));

    section("D4. Practicing today keeps the streak going");
    await page.goto(base + "#today"); await page.waitForSelector(".sent");
    await page.click("#opt-handsfree"); // read one sentence only
    await h.say(YESTERDAY_LESSON.sentences[0]); await page.click("#r-read");
    await page.waitForFunction(() => !document.querySelector(".sent .score").hidden, { timeout: 20000 });
    check("the streak becomes 3 days", (await text("#streak")) === "3-day streak");

    section("D5. Automatic story when the app opens");
    await page.goto(base + "#settings"); await page.waitForSelector("#set-key");
    check("automatic stories are on by default", await page.$eval("#set-auto", (c) => c.checked));
    await page.type("#set-key", "sk-ant-test-0000"); await page.click("#set-save"); await waitText("#set-msg", /Saved/);
    await page.evaluateOnNewDocument(() => { window.__picsMs = 2500; });
    await page.goto(base + "#today"); await page.reload();
    await waitText("#lesson-title", /The Quiet Release/, 20000);
    check("opening the app creates today's story by itself", /Today's story/.test(await text("#lesson-kicker")));
    check("the story shows up before its pictures, with a placeholder on the cover", (await page.$$("#story-cover .scene.drawing")).length === 1 && (await page.$$("#sentences .scene")).length === 0);
    await page.waitForSelector("#sentences .scene img", { timeout: 15000 });
    const pics = (await claude()).find((c) => c.prompt.includes("Draw the illustrations"));
    check("the pictures are their own request, with the story's numbered sentences", !!pics && pics.prompt.includes('"scenes"') && pics.prompt.includes("0: " + LESSON.sentences[0]) && pics.prompt.includes("The Quiet Release"));
    check("the placeholder goes away when they arrive", (await page.$$("#story-cover .scene.drawing")).length === 0);
    const req = (await claude()).find((c) => c.prompt.includes("Create today's English lesson"));
    check("it avoids repeating recent stories and reuses difficult words", req.prompt.includes("unlike these recent titles: " + YESTERDAY_LESSON.title) && req.prompt.includes("thorough"));
    check("it uses the default model, Opus 5.5", req.model === "claude-opus-5-5");
    check("the story asks for vocabulary icons, not the pictures", !req.prompt.includes('"scenes"') && req.prompt.includes('"icon"'));
    const scenes = await page.$$eval("#sentences .scene", (fs) => fs.map((f) => ({ idx: f.closest(".sent").dataset.idx, src: f.querySelector("img").src.slice(0, 26), w: f.querySelector("img").naturalWidth, cap: f.querySelector("figcaption").textContent })));
    check("the illustration is shown above its sentence, as an image", scenes.length === 1 && scenes[0].idx === "1" && scenes[0].src === "data:image/svg+xml;charset" && scenes[0].w > 0, JSON.stringify(scenes));
    check("its caption has the Spanish translation", !!scenes[0] && scenes[0].cap.includes("A quiet office") && scenes[0].cap.includes("Una oficina tranquila"));
    check("a vocabulary card shows the word's icon", (await page.$eval("#vocab .vcard .vword", (e) => e.textContent)).startsWith("💪"));
    check("the streak and history are kept", (await text("#streak")) === "3-day streak");
    check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
  } catch (e) {
    check("part D ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
    await page.screenshot({ path: join(tmpdir(), "de-e2e-history-failure.png") }).catch(() => {});
    console.log("  screenshot: " + join(tmpdir(), "de-e2e-history-failure.png"));
  } finally { await close(); }
}

// ---------- E. Stories bundled with the app ----------
{
  const dir = new URL("../../src/lessons/bundled/", import.meta.url);
  const bundled = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir))));
  const key = (L) => L.date + (L.rev ? "@" + L.rev : "");
  const shown = bundled.find((L) => L.date === TODAY) || bundled.filter((L) => L.date < TODAY).sort((x, y) => (x.date < y.date ? 1 : -1))[0];
  const R = bundled.find((L) => L.rev > 1); // a story updated after it was first shipped (illustrations added)
  const { page, pageErrors, h, close } = await openBrowser({ ...cfg, bundled: true });
  const { text } = h;
  const stored = () => page.evaluate(() => ({ lessons: JSON.parse(localStorage.getItem("de:lessons") || "{}"), settings: JSON.parse(localStorage.getItem("de:settings") || "{}") }));
  const setStore = (o) => page.evaluate((o) => { localStorage.clear(); Object.entries(o).forEach(([k, v]) => localStorage.setItem("de:" + k, JSON.stringify(v))); }, o);
  const reopen = async () => { await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector(".sent.active"); };
  const readSession = (date) => ({ [date]: { date, lesson: date, reads: { 0: { score: 1 } }, missed: [], drills: {}, accuracy: 1 } });
  try {
    section("E1. Stories bundled with the app are saved the first time it opens");
    await page.goto(base + "#today", { waitUntil: "networkidle0" }); await page.waitForSelector(".sent.active");
    let s = await stored();
    check("every bundled story is saved on the device", bundled.every((L) => s.lessons[L.date] && s.lessons[L.date].title === L.title), Object.keys(s.lessons).join(","));
    check("the story for today (or the latest one) is shown, with its translations", (await text("#lesson-title")) === shown.title && (await page.$$(".sent-es")).length === shown.sentences.length);
    const imgs = await page.$$eval("#story-card .scene img", (is) => is.map((i) => i.naturalWidth));
    check("its illustrations are drawn", imgs.length === (shown.scenes || []).length && imgs.every((w) => w > 0), JSON.stringify(imgs));
    check("the first one is the story's cover", !(await page.$eval("#story-cover", (c) => c.hidden)) && (await page.$$("#story-cover .scene img")).length === 1 && (await page.$$(".sent[data-idx='0'] .scene")).length === 0);
    const icons = await page.$$eval("#vocab .vicon", (is) => is.length);
    check("its vocabulary cards have icons", icons > 0 && icons === shown.vocab.filter((v) => v.icon).length);
    check("they are marked as saved", bundled.every((L) => (s.settings.bundledApplied || []).includes(key(L))));
    await page.click("#opt-es");
    check("with Español off, the Spanish captions are hidden", await page.$$eval(".scene-es", (es) => es.every((e) => getComputedStyle(e).display === "none")));
    await page.click("#opt-es");

    section("E2. A different story already read that day is left alone");
    await setStore({ lessons: { [R.date]: { date: R.date, title: "Another Story", sentences: ["I read this one already."], vocab: [], drills: [] } }, sessions: readSession(R.date) });
    await reopen(); s = await stored();
    check("the story that was read is kept", s.lessons[R.date].title === "Another Story");
    check("the bundled story is not tried again later", (s.settings.bundledApplied || []).includes(key(R)));

    section("E3. Once saved, it is not saved again");
    await page.evaluate(() => { localStorage.setItem("de:lessons", "{}"); localStorage.setItem("de:sessions", "{}"); });
    await reopen(); s = await stored();
    check("a later launch does not bring it back", !s.lessons[R.date]);

    section("E4. An updated bundled story (illustrations added)");
    const { scenes: _scenes, rev: _rev, ...old } = R;
    const before = bundled.map((L) => L.date);
    await setStore({ lessons: { [R.date]: old }, sessions: readSession(R.date), settings: { bundledApplied: before } });
    await reopen(); s = await stored();
    check("the same story gets its illustrations, even after it was read", (s.lessons[R.date].scenes || []).length === R.scenes.length && s.lessons[R.date].rev === R.rev);
    await setStore({ lessons: { [R.date]: { date: R.date, title: "Another Story", sentences: ["A story made later."], vocab: [], drills: [] } }, settings: { bundledApplied: before } });
    await reopen(); s = await stored();
    check("an update never replaces a different story", s.lessons[R.date].title === "Another Story");

    section("E4b. A story for a later day waits for its day");
    const F = addDays(TODAY, 3);
    await setStore({ lessons: { [Y1]: { date: Y1, title: "Yesterday's Story", sentences: ["This is from yesterday."], vocab: [], drills: [] }, [F]: { date: F, title: "A Later Story", sentences: ["This is for later."], vocab: [], drills: [] } }, settings: { bundledApplied: bundled.map(key) } });
    await reopen();
    check("without a story for today, the latest past one is shown, not a future one", (await text("#lesson-title")) === "Yesterday's Story");
    check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
  } catch (e) {
    check("part E ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
  } finally { await close(); }

  // E5: the bundled stories' texts play recorded neural-voice clips instead of the system voice.
  const clips = JSON.parse(readFileSync(new URL("../../src/lessons/audio.json", import.meta.url)));
  const B = await openBrowser({ ...cfg, bundled: true, clips: true });
  const asked = [];
  B.page.on("request", (r) => { const m = r.url().match(/\/audio\/([a-z0-9]+)\.m4a$/); if (m) asked.push(m[1]); });
  try {
    section("E5. Recorded voice for the bundled stories");
    await B.page.goto(base + "#today", { waitUntil: "networkidle0" }); await B.page.waitForSelector(".sent.active");
    const first = shown.sentences[0];
    check("every text of the story has a clip", spokenTexts(shown).every((t) => clips.includes(audioKey(t))));
    check("the clip of the active sentence is loaded ahead of time", asked.includes(audioKey(first)), asked.join(","));
    await B.page.click("#r-listen"); await B.h.pause(900);
    check("Listen plays the recorded clip, not the system voice", (await B.page.evaluate(() => window.__spoken.length)) === 0);
    await B.page.$eval(".sent.active .tok", (t) => t.scrollIntoView({ block: "center" }));
    const word = tappedWord(await B.page.$eval(".sent.active .tok", (t) => t.textContent));
    await B.page.click(".sent.active .tok"); await B.h.pause(700);
    check("a tapped word plays its own clip", asked.includes(audioKey(word)) && (await B.page.evaluate(() => window.__spoken.length)) === 0, word);
    await B.page.evaluate(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("blocked", "NotAllowedError")); });
    await B.page.click("#r-next"); await B.page.click("#r-listen"); await B.h.pause(500);
    const spoken = await B.page.evaluate(() => window.__spoken.map((x) => x.text));
    check("if a clip cannot play, the system voice says the sentence instead", spoken.join(" ").includes(shown.sentences[1].split(" ")[0]), JSON.stringify(spoken));
    check("no errors in the page", B.pageErrors.length === 0, B.pageErrors.slice(0, 3).join(" | "));
  } catch (e) {
    check("part E5 ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
  } finally { await B.close(); }
}

// ---------- F. Rewards: XP, the daily goal, levels, streak and badges ----------
{
  const F = await openBrowser(cfg);
  const { page, h } = F;
  const sentence = (i) => page.$$eval(".sent", (ls, i) => [...ls[i].querySelectorAll(".tok")].map((t) => t.textContent).join(" "), i);
  const read = async (i, cut) => {
    await page.$eval("#sentences .sent:nth-child(" + (i + 1) + ")", (e) => e.click());
    let line = await sentence(i); if (cut) line = line.split(" ").slice(0, -cut).join(" ");
    await h.say(line); await page.click("#r-read");
    await page.waitForFunction((k) => !document.querySelectorAll(".sent .score")[k].hidden, { timeout: 20000 }, i); await h.readIdle();
  };
  const xpNow = async () => +(await h.text("#hud-xp")).split("/")[0];
  try {
    section("F1. The top bar and Today show the day's XP");
    await page.goto(base + "#settings", { waitUntil: "networkidle0" }); await page.waitForSelector("#set-goal");
    check("the daily goal offers four sizes, Regular (50 XP) by default", (await page.$$eval("#set-goal option", (o) => o.map((x) => x.value).join())) === "30,50,100,150" && (await page.$eval("#set-goal", (e) => e.value)) === "50");
    await page.select("#set-goal", "30");
    await page.goto(base + "#today"); await page.waitForSelector(".sent");
    await page.evaluate(() => { const c = document.getElementById("opt-handsfree"); if (c.checked) c.click(); });
    check("before reading: 0 XP of the goal, level 1, no streak", (await h.text("#hud-xp")) === "0/30 XP" && (await h.text("#hud-level")) === "Lv 1" && (await h.text("#streak")) === "No streak yet");
    check("Today opens on the goal with the week and the level", (await h.text("#gb-xp")) === "0" && (await page.$$("#gb-week .day")).length === 7 && /0 \/ 100 XP to level 2/.test(await h.text("#gb-lvl-text")));
    check("the plan shows the XP each step can still earn", /\+\d+ XP/.test(await page.$eval(".step", (e) => e.textContent)));
    await read(0);
    check("a sentence read at 100% earns 15 XP, shown rising from its score", (await xpNow()) === 15 && (await page.$$(".xp-pop")).length === 1);
    check("the streak starts and the flame lights up", (await h.text("#streak")) === "1-day streak" && await page.$eval("#hud-streak", (e) => e.classList.contains("lit")));
    await h.pause(2500);
    check("the first sentence and the first perfect one unlock two badges", (await page.$$eval(".toast.badge .toast-t", (t) => t.map((x) => x.textContent).join())) === "First words,Spot on", await page.$$eval(".toast .toast-t", (t) => t.map((x) => x.textContent).join()));
    await read(1, 5);
    const afterMiss = await xpNow();
    check("a sentence with missed words earns less", afterMiss > 15 && afterMiss < 30, String(afterMiss));
    await read(1);
    check("reading it again better adds the difference; worse never takes XP away", (await xpNow()) === 30, String(await xpNow()));
    await h.pause(900);
    check("crossing the goal: a goal toast, confetti, and the ring turns green", (await page.$$(".toast.goal")).length === 1 && (await page.$$("canvas.burst")).length === 1 && await page.$eval("#hud-goal", (e) => e.classList.contains("met")) && (await h.text("#gb-title")) === "Daily goal reached");
    await read(2);
    check("sentences in a row at 90% or better build a combo", (await h.text("#combo")) === "×2 combo", await h.text("#combo"));

    section("F2. Progress: level, streak, activity map and badges");
    await page.goto(base + "#progress"); await page.waitForSelector("#heat");
    check("the level card shows the XP toward level 2", (await h.text("#pg-lvl")) === "1" && /XP to level 2/.test(await h.text("#pg-lvl-text")) && /XP in total/.test(await h.text("#pg-total")));
    check("the streak card shows today with a flame", (await h.text("#pg-streak")) === "1" && await page.$eval("#pg-week .day.today", (d) => d.classList.contains("met")));
    check("the activity map has 12 weeks and today is shaded", (await page.$$("#heat i")).length === 84 && await page.$eval("#heat i.today", (e) => !e.classList.contains("s0")));
    check("21 badges, the unlocked ones lit", (await page.$$("#badges .badge")).length === 21 && (await page.$$("#badges .badge.done")).length >= 2 && (await h.text("#badge-chip")).endsWith("of 21"));
    const total = await xpNow();
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector("#heat"); await h.pause(500);
    check("reopening the app keeps the XP and shows no toast again", (await xpNow()) === total && (await page.$$(".toast")).length === 0);

    section("F3. Sound effects");
    await page.goto(base + "#settings"); await page.waitForSelector("#set-sounds");
    check("sound effects are on by default", await page.$eval("#set-sounds", (c) => c.checked));
    await page.$eval("#set-sounds", (b) => b.scrollIntoView({ block: "center" })); await page.click("#set-sounds");
    await page.reload({ waitUntil: "networkidle0" }); await page.waitForSelector("#set-sounds");
    check("turning them off is kept", !(await page.$eval("#set-sounds", (c) => c.checked)));

    section("F4. Sound Sprint: saying words the way they sound");
    await page.goto(base + "#play"); await page.waitForSelector("#sp-start:not([disabled])");
    check("the Play tab opens on the lobby with the best score and today's XP", await h.visible("#sp-lobby") && (await h.text("#sp-xp")) === "0/50" && /Play/.test(await h.text("#sp-start")) && /story/.test(await h.text("#sp-sources")));
    const xpBefore = await xpNow();
    await page.click("#sp-start"); await page.waitForSelector("#sp-game:not([hidden])");
    const word = () => h.text("#sp-word");
    check("a word is shown with its syllables, the stressed one marked, and its IPA", (await word()).length > 2 && await page.evaluate(() => { const syl = document.querySelectorAll("#sp-say .syl").length, st = document.querySelectorAll("#sp-say .syl.stress").length, ipa = document.getElementById("sp-ipa"); return (syl >= 1 && st >= 1 && st < syl + 1) || (!ipa.hidden && ipa.textContent.length > 1); }));
    const roundLen = (await page.$$("#sp-dots li")).length;
    check("one progress dot per word (up to 10) and 3 hearts", roundLen >= 3 && roundLen <= 10 && (await page.$$("#sp-hearts i.on")).length === 3, String(roundLen));
    check("the microphone is closed until Say it is pressed", (await h.text("#sp-mic")) === "Say it");
    const w1 = await word();
    await h.say(w1); await page.click("#sp-mic");
    await page.waitForFunction(() => +document.getElementById("sp-score").textContent.replace(/,/g, "") > 0, { timeout: 15000 });
    check("saying it right scores points, lights the dot and pays XP", (await page.$eval("#sp-card", (c) => c.classList.contains("right"))) && (await page.$$("#sp-dots li.ok")).length === 1 && (await xpNow()) === xpBefore + 3);
    await page.waitForFunction((w) => document.getElementById("sp-word").textContent !== w, { timeout: 5000 }, w1);
    await page.waitForFunction(() => document.getElementById("sp-mic").textContent.trim() === "Say it");
    await h.say("banana"); await page.click("#sp-mic");
    await page.waitForFunction(() => document.getElementById("sp-card").classList.contains("wrong"), { timeout: 15000 });
    check("a wrong word: what was heard, and a second try", /Heard “banana”/.test(await h.text("#sp-heard")) && (await page.$$("#sp-hearts i.on")).length === 3);
    await page.waitForFunction(() => document.getElementById("sp-mic").textContent.trim() === "Say it");
    await h.say("banana"); await page.click("#sp-mic");
    await page.waitForFunction(() => document.getElementById("sp-card").classList.contains("miss"), { timeout: 15000 });
    check("missed twice: one heart less and the respelling shown", (await page.$$("#sp-hearts i.on")).length === 2 && /sounds like/.test(await h.text("#sp-heard")));
    await h.pause(2000);
    for (let k = 0; k < 10 && !(await h.visible("#sp-end")); k++) { await page.click("#sp-skip"); await h.pause(150); }
    await page.waitForSelector("#sp-end:not([hidden])");
    await h.pause(900);
    check("the end of the round: score, words right, XP and the missed word to practice", (await h.text("#sp-right")) === "1/" + roundLen && (await h.text("#sp-gain")) === "+3" && /New best score/.test(await h.text("#sp-end-title")) && (await page.$$("#sp-review .sp-rev")).length >= 1);
    await page.click("#sp-back");
    check("Back brings the lobby into view, clear of the top bar", await page.evaluate(() => { const r = document.getElementById("sp-start").getBoundingClientRect(); return r.top >= document.querySelector(".topbar").getBoundingClientRect().bottom; }));
    await page.click("#sp-start"); await page.waitForSelector("#sp-game:not([hidden])");
    await page.click("#sp-quit");
    check("Exit leaves the round for the lobby without counting it", await h.visible("#sp-lobby") && !(await h.visible("#sp-game")) && (await h.text("#sp-plays")) === "1");
    await page.click("#sp-start"); await page.waitForSelector("#sp-game:not([hidden])");
    await page.keyboard.press("Escape");
    check("Esc leaves the round too", await h.visible("#sp-lobby") && (await h.text("#sp-plays")) === "1");
    check("back in the lobby: the best score and a round played today", (await h.text("#sp-plays")) === "1" && +(await h.text("#sp-best")).replace(/,/g, "") > 0 && /Play again/.test(await h.text("#sp-start")));
    check("no errors in the page", F.pageErrors.length === 0, F.pageErrors.slice(0, 3).join(" | "));
  } catch (e) {
    check("part F ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | ") + " | errors: " + F.pageErrors.slice(0, 3).join(" | "));
    await F.page.screenshot({ path: join(tmpdir(), "de-e2e-play-failure.png") }).catch(() => {});
    console.log("  screenshot: " + join(tmpdir(), "de-e2e-play-failure.png"));
  } finally { await F.close(); }
}

await server.close();
rmSync(files, { recursive: true, force: true });
process.exit(finish());
