// End-to-end drill of the practice added after the review: hearing your own recording, the mistake notebook,
// conversations with Claude, listening questions, your own text and the story's difficulty.
// Same stand-ins as the other drills: a fake microphone (Chrome's fake audio device for the recording), voice and
// Claude; nothing leaves the machine and the real microphone is never opened.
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
const LISTEN = [
  { q: "Who got the update first?", options: ["A small group", "Every customer", "The managers", "Nobody"], answer: "A small group", why: "It went to a small group first.", qEs: "¿Quién recibió primero la actualización?" },
  { q: "When did they widen the rollout?", options: ["On Monday", "On Tuesday", "On Friday", "On Sunday"], answer: "On Tuesday", why: "They widened it on Tuesday." },
  { q: "Why did they widen it?", options: ["Nobody complained", "It was late", "The boss asked", "It failed"], answer: "Nobody complained", why: "Nobody complained." },
];
const FEEDBACK = [
  "You explained the release clearly.\n",
  "Corrections:\n",
  "we launch -> we launched (pasado: añade -ed)\n",
  "the customers was happy -> the customers were happy (plural: were)\n",
  "Upgrade: very nervous -> on edge\n",
  "Consejo: usa el pasado. We launched it.\n",
  "@@FIXES ", JSON.stringify([{ said: "we launch", fix: "we launched", why: "pasado: añade -ed" }, { said: "the customers was happy", fix: "the customers were happy", why: "plural: were" }]),
];
const TALK = ["Nice. Did anything block you?", "Got it. What will you do today?", "Great, thanks for the update."];

const { check, section, finish } = createReport();
const server = await startServer(4323);
const base = server.base;
const TALK_FEEDBACK = [
  "You kept the update short and clear, and you answered every question.\n",
  "Corrections:\n",
  "I am agree with the plan -> I agree with the plan (agree ya es verbo: no lleva am)\n",
  "nothing blocks me right now -> nothing is blocking me right now (presente continuo para ahora)\n",
  "Upgrade: I fixed the login bug -> I tracked down and fixed the login bug; nothing blocks me -> I'm all clear\n",
  "Consejo: en un standup empieza por el resultado: I fixed the login bug, then explain how.\n",
  "@@FIXES ", JSON.stringify([{ said: "I am agree with the plan", fix: "I agree with the plan", why: "agree ya es verbo: no lleva am" }, { said: "nothing blocks me right now", fix: "nothing is blocking me right now", why: "presente continuo para ahora" }]),
];
const { page, pageErrors, h, close } = await openBrowser({ lesson: LESSON, feedback: FEEDBACK, talk: TALK, listen: LISTEN, talkFeedback: TALK_FEEDBACK });
if (process.env.SHOTS) await page.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 2 });
const { text, waitText, say, readIdle, pause, claude } = h;
const stored = (col) => page.evaluate((c) => JSON.parse(localStorage.getItem("de:" + c) || "{}"), col);
const today = () => page.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
const sessionNow = async () => (await stored("sessions"))[await today()] || {};
const go = async (tab) => { await page.goto(base + "#" + tab); await page.waitForSelector("#view-" + tab + ".on"); };
// Clicks a button by its label inside a container (the label may be inside a span after the icon).
// SHOTS=<dir> saves a picture of each new card, for a look at the design.
const shot = async (name, sel) => { if (!process.env.SHOTS) return; await pause(700); await page.evaluate(() => document.querySelectorAll(".toast, .xp-pop, canvas.burst").forEach((t) => t.remove())); const e = await page.$(sel); if (e) await e.screenshot({ path: join(process.env.SHOTS, name + ".png") }).catch(() => {}); };
const press = (sel, label) => page.evaluate((s, l) => { const b = [...document.querySelectorAll(s)].find((x) => x.textContent.trim() === l); if (!b) throw new Error("no button " + l + " in " + s); b.scrollIntoView({ block: "center" }); b.click(); }, sel, label);

try {
  await page.goto(base + "#today", { waitUntil: "networkidle0" });
  await page.evaluate(() => localStorage.setItem("de:settings", JSON.stringify({ apiKey: "sk-ant-test-0000", handsFree: false, season: "off" })));
  await page.reload({ waitUntil: "networkidle0" });
  await waitText("#lesson-title", /The Careful Rollout/, 20000);

  section("1. The story's difficulty");
  const lessonCall = (await claude()).find((c) => c.prompt.includes("Create today's English lesson"));
  check("the story request asks for the standard level", /natural C1 prose with exactly 7 C2-level words/.test(lessonCall.prompt) && /9 to 11 sentences/.test(lessonCall.prompt) && /"level": "C1 \+ C2 words"/.test(lessonCall.prompt));
  check("and for three listening questions", /"listen": array of 3 listening comprehension questions/.test(lessonCall.prompt));

  section("2. Hear yourself");
  await say(LESSON.sentences[0]); await page.click("#r-read"); await readIdle();
  await page.waitForSelector(".sent:nth-child(1) .clip-btns", { timeout: 5000 });
  const clipLabels = await page.$$eval(".sent:nth-child(1) .clip-btns button", (bs) => bs.map((b) => b.textContent.trim()));
  check("after a reading, Hear yourself and Compare appear", clipLabels.join(",") === "Hear yourself,Compare", clipLabels.join(","));
  await page.evaluate(() => { window.__spoken.length = 0; });
  await press(".sent:nth-child(1) .clip-btns button", "Compare");
  await page.waitForFunction(() => [...document.querySelectorAll(".sent:nth-child(1) .clip-btns button")].some((b) => b.textContent.trim() === "Stop"), { timeout: 3000 });
  check("Compare plays the recording (its button says Stop)", true);
  await page.waitForFunction((t) => window.__spoken.some((s) => s.text === t), { timeout: 8000 }, LESSON.sentences[0]);
  check("then the model voice says the sentence", true);
  await page.waitForFunction(() => [...document.querySelectorAll(".sent:nth-child(1) .clip-btns button")].map((b) => b.textContent.trim()).join(",") === "Hear yourself,Compare", { timeout: 5000 });
  check("and the buttons go back to Hear yourself and Compare", true);
  if (process.env.SHOTS) { await page.$eval(".topbar", (e) => { e.style.position = "relative"; }); await page.evaluate(() => { document.querySelector(".sent:nth-child(1)").click(); document.querySelector(".sent:nth-child(1)").scrollIntoView({ block: "center" }); }); await pause(400); }
  await shot("hear-yourself", ".sent:nth-child(1)");
  await go("settings");
  check("Settings offers the recording, on by default on the web", !(await page.$eval("#set-record-wrap", (e) => e.hidden)) && (await page.$eval("#set-record", (e) => e.checked)));

  section("3. Speak freely: corrections go to the mistake notebook");
  await go("today");
  await say("Last year we launch a new checkout and the customers was happy");
  await page.$eval("#speak-rec", (b) => b.scrollIntoView({ block: "center" }));
  await page.click("#speak-rec"); // no Stop: a pause ends the take by itself
  await page.waitForFunction(() => document.getElementById("speak-text").textContent.includes("checkout"), { timeout: 20000 });
  check("Speak freely stops by itself after a pause", (await text("#speak-rec")) === "Start speaking");
  await page.click("#speak-fb");
  await waitText("#speak-feedback", /mistake notebook/, 15000);
  const fb = await text("#speak-feedback");
  check("the feedback shows, without the hidden list", /we launch -> we launched/.test(fb) && !/@@FIXES|"said"/.test(fb), fb.slice(-120));
  check("it says the corrections were kept", /2 corrections were added to your mistake notebook/.test(fb));
  const fbCall = (await claude()).find((c) => c.prompt.includes("giving feedback") && c.prompt.includes("Speak freely") === false);
  check("the request asks for the corrections as JSON after the marker", fbCall && fbCall.prompt.includes("@@FIXES"));
  check("two mistakes are saved", Object.keys(await stored("mistakes")).length === 2);

  section("4. The mistake notebook in Review");
  await go("review");
  check("both mistakes are due, with what was said and why", (await page.$$("#mistake-list .mistake")).length === 2 && (await text("#mistake-chip")) === "2 due" && /You said\s*we launch/.test(await text("#mistake-list .mistake:nth-child(1) .mk-said")) && /pasado/.test(await text("#mistake-list .mistake:nth-child(1) .mk-why")));
  check("the right version stays hidden until a try", await page.$eval("#mistake-list .mistake:nth-child(1) .mk-answer", (e) => e.hidden));
  await say("we launched");
  await press("#mistake-list .mistake:nth-child(1) button", "Say it right");
  await waitText("#mistake-list .mistake:nth-child(1) .live", /Right! It comes back on/, 10000);
  check("said right: 100%, and the right version is shown", /100%/.test(await text("#mistake-list .mistake:nth-child(1) .live")) && /we launched/.test(await text("#mistake-list .mistake:nth-child(1) .mk-answer")));
  const m1 = Object.values(await stored("mistakes")).find((m) => m.said === "we launch");
  check("its next review is in 3 days and the streak is 1", m1.streak === 1 && m1.due > (await today()), JSON.stringify(m1));
  check("today's session counts it", ((await sessionNow()).corrected || []).length === 1);
  await press("#mistake-list .mistake:nth-child(2) button", "Show the right version");
  check("Show the right version reveals it", /the customers were happy/.test(await text("#mistake-list .mistake:nth-child(2) .mk-answer")));
  await say("the customers were happy");
  await press("#mistake-list .mistake:nth-child(2) button", "Say it right");
  await waitText("#mistake-list .mistake:nth-child(2) .live", /try it before looking/, 10000);
  const m2 = Object.values(await stored("mistakes")).find((m) => m.said === "the customers was happy");
  await shot("mistakes", "#mistake-card");
  check("after looking, a right try does not move the mistake along", (m2.streak || 0) === 0 && ((await sessionNow()).corrected || []).length === 1);

  section("5. A conversation with Claude");
  await go("play");
  await page.$eval(".topbar", (e) => { e.style.position = "relative"; });
  await shot("talk-lobby", "#talk");
  check("the scenes are listed, with today's story too", (await page.$$("#talk-scenes .talk-scene")).length === 8 && /Today's story/.test(await text("#talk-scenes")));
  await page.evaluate(() => { window.__spoken.length = 0; });
  await press("#talk-scenes .talk-scene", "Daily standupDaily standup");
  await page.waitForSelector("#talk-game:not([hidden])");
  await page.waitForFunction(() => window.__spoken.some((s) => /What did you work on yesterday/.test(s.text)), { timeout: 5000 });
  check("the character's first line is shown and spoken", /What did you work on yesterday/.test(await text("#talk-log")));
  check("Finish waits for two answers", await page.$eval("#talk-finish", (b) => b.disabled));
  for (const [i, line] of ["yesterday I fixed the login bug and I am agree with the plan", "nothing blocks me right now"].entries()) {
    await say(line);
    await page.click("#talk-mic");
    if (i === 0) { await pause(line.split(" ").length * 70 + 400); await page.click("#talk-mic"); } // Done sends it at once; the second answer goes by itself after a pause
    await page.waitForFunction((n) => document.querySelectorAll("#talk-log .bubble.bot").length === n + 2 && !document.querySelector("#talk-log .bubble.bot:last-child .bb-text").textContent.includes("…") && !document.getElementById("talk-mic").disabled, { timeout: 10000 }, i);
  }
  const turns = (await claude()).filter((c) => c.prompt.includes("You are role-playing"));
  check("each answer goes to Claude with the conversation so far", turns.length === 2 && turns[1].prompt.includes("Learner: yesterday I fixed the login bug") && turns[1].prompt.includes("You: Nice. Did anything block you?"));
  await page.$eval(".topbar", (e) => { e.style.position = "relative"; });
  await shot("talk", "#talk");
  check("Claude's replies show as bubbles", /Did anything block you\?[\s\S]*What will you do today\?/.test(await text("#talk-log")) && (await page.$$("#talk-log .bubble.you")).length === 2);
  // The feedback fails first (no connection): Try again asks once more with the same conversation.
  await page.evaluate(() => { window.__offline = true; });
  await page.click("#talk-finish");
  await page.waitForSelector("#talk-done:not([hidden])");
  await waitText("#talk-feedback", /No connection/, 20000);
  check("a failed feedback offers Try again, without counting the conversation", !!(await page.$("#talk-retry")) && !((await sessionNow()).talks || []).length);
  await page.evaluate(() => { window.__offline = false; });
  await page.click("#talk-retry");
  await waitText("#talk-saved", /mistake notebook/, 10000);
  const fbAsks = (await claude()).filter((c) => c.prompt.includes("The role-play conversation is over"));
  check("Try again sends the same conversation", fbAsks.length >= 1 && /yesterday I fixed the login bug[\s\S]*nothing blocks me right now/.test(fbAsks.pop().prompt), String(fbAsks.length));
  await shot("talk-done", "#talk");
  check("Finish shows Claude's feedback without the hidden list", /I am agree with the plan -> I agree with the plan/.test(await text("#talk-feedback")) && !/@@FIXES/.test(await text("#talk-feedback")));
  check("its corrections join the notebook", Object.keys(await stored("mistakes")).length === 4 && Object.values(await stored("mistakes")).some((m) => m.source === "talk:Daily standup"));
  check("the conversation counts for today", ((await sessionNow()).talks || []).length === 1);
  await page.click("#talk-back");
  check("back in the lobby: 1 conversation and its XP", (await text("#talk-n")) === "1" && (await text("#talk-xp")) === "20/40");

  section("6. Listening");
  await page.$eval("#listen", (e) => e.scrollIntoView());
  check("a story without questions offers to get them", await page.$eval("#ls-get", (b) => !b.hidden) && (await page.$$("#ls-qs .ls-q")).length === 0);
  // The first try fails (no connection); playing the story tries again and must clear that message.
  await page.evaluate(() => { window.__offline = true; });
  await page.click("#ls-get");
  await waitText("#ls-msg", /\S/, 20000);
  check("a failed try says so", /questions/i.test(await text("#ls-msg")), await text("#ls-msg"));
  await page.evaluate(() => { window.__offline = false; window.__spoken.length = 0; });
  await page.click("#ls-play");
  await page.waitForFunction((n) => window.__spoken.length >= n, { timeout: 10000 }, LESSON.sentences.length);
  check("Play the story says every sentence, in order", JSON.stringify((await h.spoken()).slice(0, 3).map((s) => s.text)) === JSON.stringify(LESSON.sentences));
  await page.waitForFunction(() => document.querySelectorAll("#ls-qs .ls-q").length === 3, { timeout: 10000 });
  check("Claude wrote the questions while it played", (await claude()).some((c) => c.prompt.includes("Write listening comprehension questions")));
  check("and the old failure message is gone", (await text("#ls-msg")) === "", await text("#ls-msg"));
  check("the text stays hidden", await page.$eval("#ls-text", (e) => e.hidden));
  await press("#ls-qs .ls-q:nth-child(1) button", "A small group");
  await press("#ls-qs .ls-q:nth-child(2) button", "On Friday");
  check("answers are marked right and wrong", (await page.$$("#ls-qs .right")).length === 2 && (await page.$$("#ls-qs .wrong")).length === 1 && (await text("#ls-chip")) === "2/3 answered");
  check("the focus stays on the question just answered (its note), not the top of the page", await page.evaluate(() => !!document.activeElement.closest("#ls-qs .ls-q:nth-child(2) .answer")), await page.evaluate(() => document.activeElement.tagName + "." + document.activeElement.className));
  check("one right answer is saved for today", ((await sessionNow()).listen || {}).right === 1);
  check("the questions are kept with the story", (Object.values(await stored("lessons"))[0].listen || []).length === 3);
  await shot("listen", "#listen");
  await page.click("#ls-show");
  check("Show the text reveals the story", /We shipped the update slowly/.test(await text("#ls-text")));

  section("7. Your own text");
  const OWN = "Hi team, quick update on the release. The new version went out this morning. Please tell me if you see any problems.";
  await page.$eval("#own-input", (e) => { e.value = ""; e.scrollIntoView({ block: "center" }); });
  await page.type("#own-input", OWN);
  await page.click("#own-go");
  check("the text is split into its sentences", (await page.$$("#own-list .own-row")).length === 3 && (await text("#own-chip")) === "0/3 read");
  await say("Hi team quick update on the release");
  await press("#own-list .own-row:nth-child(1) button", "Read");
  await waitText("#own-list .own-row:nth-child(1) .live", /100%/, 10000);
  check("a sentence read well: 100% and Hear yourself", /Well read/.test(await text("#own-list .own-row:nth-child(1) .live")) && !!(await page.$("#own-list .own-row:nth-child(1) .clip-btns")));
  await say("The new version went out this evening");
  await press("#own-list .own-row:nth-child(2) button", "Read");
  await waitText("#own-list .own-row:nth-child(2) .live", /%/, 10000);
  check("a slip is marked in red", (await page.$$eval("#own-list .own-row:nth-child(2) .sw.miss", (els) => els.map((e) => e.textContent))).join(",") === "morning.");
  check("and the sentence goes to Sentences to practice", Object.values(await stored("phrases")).some((p) => p.title === "Your own text" && /went out this morning/.test(p.text)));
  await shot("own", "#own");
  await shot("reader", "#story-card");
  check("both readings count for today", ((await sessionNow()).own || []).length === 2 && (await text("#own-chip")) === "2/3 read");
  await page.reload({ waitUntil: "networkidle0" });
  check("the text is still there after reopening", (await page.$eval("#own-input", (e) => e.value)) === OWN);
  // A text longer than a practice holds: the learner is told how much was left out.
  await page.$eval("#own-input", (e, t) => { e.value = t; }, Array.from({ length: 34 }, (_, i) => "This is sentence number " + (i + 1) + ".").join(" "));
  await page.$eval("#own-go", (b) => b.click());
  check("a long text keeps 30 sentences and says 4 were left out", (await page.$$("#own-list .own-row")).length === 30 && /4 sentences were left out/.test(await text("#own-msg")), await text("#own-msg"));
  await page.$eval("#own-input", (e, t) => { e.value = t; }, OWN);
  await page.$eval("#own-go", (b) => b.click());
  check("a text that fits clears the note", (await text("#own-msg")) === "", await text("#own-msg"));
  await page.$eval("#own-input", (e, t) => { e.value = t; }, Array.from({ length: 34 }, (_, i) => "This is sentence number " + (i + 1) + ".").join(" "));
  await page.$eval("#own-go", (b) => b.click());
  await page.$eval("#own-clear", (b) => b.click());
  check("Clear empties the text, the note and the character count", (await page.$eval("#own-input", (e) => e.value)) === "" && (await text("#own-msg")) === "" && (await text("#own-count")) === "0/3000" && (await page.$$("#own-list .own-row")).length === 0, (await text("#own-msg")) + " | " + (await text("#own-count")));
  await page.$eval("#own-input", (e, t) => { e.value = t; }, OWN);
  await page.$eval("#own-go", (b) => b.click());

  section("8. Difficulty in Settings, and the next day's story");
  await go("settings");
  check("Story difficulty: automatic, now at C1", (await page.$eval("#set-level", (s) => s.value)) === "auto" && /Now: C1 \(standard\)/.test(await text("#level-hint")) && (await page.$$("#set-level option")).length === 5);
  await page.select("#set-level", "2");
  await page.$eval(".topbar", (e) => { e.style.position = "relative"; });
  await shot("level", "#set-level-card");
  await shot("record", "#set-record-wrap");
  check("a fixed level says so", /Every new story is written at C1\+/.test(await text("#level-hint")));
  await go("today");
  await page.evaluate(() => { window.__spoken.length = 0; });
  await page.click("#r-listen");
  await page.waitForFunction(() => window.__spoken.length > 0);
  check("the voice reads a little faster at a harder level", (await h.spoken())[0].rate === 1.04, String((await h.spoken())[0].rate));
  const before = await text("#today-date");
  const asked = (await claude()).filter((c) => c.prompt.includes("Create today's English lesson")).length; // the reload above cleared the log
  await page.evaluate(() => {
    const Real = Date, off = 86400000;
    class Later extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }
    window.Date = Later;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction((b) => document.getElementById("today-date").textContent !== b, { timeout: 5000 }, before);
  await page.waitForFunction((n) => window.__claude.filter((c) => c.prompt.includes("Create today's English lesson")).length > n, { timeout: 15000 }, asked);
  const next = (await claude()).filter((c) => c.prompt.includes("Create today's English lesson")).pop().prompt;
  check("the next story is asked for at the chosen level", /rich C1 prose/.test(next) && /exactly 8 C2-level words/.test(next) && /14 to 24 words each/.test(next));
  check("and asks Claude to use the right versions from the notebook", /use these correct forms the learner is practicing: .*I agree/.test(next) && /the customers were happy/.test(next));

  if (process.env.SHOTS) {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await go("play"); await pause(500);
    await shot("phone-talk", "#talk");
  }
  check("no errors in the page", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("the drill ran to the end", false, [e.message, ...String(e.stack || "").split("\n").filter((l) => l.includes("/tests/e2e/"))].slice(0, 4).join(" | "));
  await page.screenshot({ path: join(tmpdir(), "de-e2e-more-failure.png") }).catch(() => {});
  console.log("  screenshot: " + join(tmpdir(), "de-e2e-more-failure.png"));
} finally {
  await close();
  await server.close();
}
process.exit(finish());
