// End-to-end drill of Ask about English (Review tab) and of the skills every Claude request carries. Same
// stand-ins as the other drills: a fake voice and a fake Claude that can answer with a web search and a cited
// source; nothing leaves the machine and the microphone is never opened.
// Run: npm run test:e2e
import { join } from "node:path";
import { startServer, openBrowser, createReport } from "./harness.mjs";

const LESSON = {
  title: "The Careful Rollout", level: "C1 + C2 words", topic: "work",
  news: { title: "Why teams ship in small steps", url: "https://news.example.com/small-steps", site: "Example News" },
  sentences: ["We shipped the update slowly to a small group first.", "Nobody complained, so we widened the rollout on Tuesday."],
  vocab: [{ word: "rollout", inStory: "rollout", ipa: "/ˈroʊlaʊt/", say: "ROUL-aut", pos: "noun", level: "C1", meaning: "a gradual release", es: "despliegue", example: "The rollout took a week." }],
  focus: { title: "Linking", tip: "Une las palabras.", items: [{ text: "widened the", note: "/ˈwaɪdənd ðə/" }] },
  drills: [{ prompt: "The ____ took a week.", options: ["rollout", "silence", "alert", "fix"], answer: "rollout", why: "A gradual release." }],
  speak: "Tell me about a careful release.",
};

const { check, section, finish } = createReport();
const server = await startServer(4325);
const base = server.base;
const { page, pageErrors, h, close } = await openBrowser({ lesson: LESSON });
if (process.env.SHOTS) await page.setViewport({ width: 1100, height: 1000, deviceScaleFactor: 2 });
const { text, waitText, pause, claude } = h;
const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem("de:settings") || "{}"));
const asks = async () => (await claude()).filter((c) => c.prompt.includes("The learner asks in the Ask section"));
const next = (o) => page.evaluate((x) => window.__claudeNext.push(x), o);
const go = async (tab) => { await page.goto(base + "#" + tab); await page.waitForSelector("#view-" + tab + ".on"); };
const shot = async (name, sel) => { if (!process.env.SHOTS) return; await pause(700); await page.evaluate(() => document.querySelectorAll(".toast, .xp-pop, canvas.burst").forEach((t) => t.remove())); const e = await page.$(sel); if (e) await e.screenshot({ path: join(process.env.SHOTS, name + ".png") }).catch(() => {}); };
const askAndWait = async (q, re) => {
  const n = (await asks()).length;
  await page.click("#ask-input", { clickCount: 3 }); await page.type("#ask-input", q); await page.keyboard.press("Enter");
  await page.waitForFunction((k) => window.__claude.filter((c) => c.prompt.includes("The learner asks in the Ask section")).length > k, {}, n);
  await page.waitForFunction(() => /Ask/.test(document.getElementById("ask-go").textContent) && !document.getElementById("ask-go").disabled, { timeout: 15000 });
  if (re) await waitText("#ask-thread", re);
};

try {
  await page.goto(base + "#today", { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    localStorage.setItem("de:settings", JSON.stringify({ apiKey: "sk-ant-test-0000", handsFree: false, season: "off" }));
    localStorage.setItem("de:mistakes", JSON.stringify({ m1: { id: "m1", said: "I go yesterday", fix: "I went yesterday", why: "pasado", source: "speak", added: "2026-12-01", due: "2026-12-01", step: 0, streak: 0, tries: 0 } }));
  });
  await page.reload({ waitUntil: "networkidle0" });
  await waitText("#lesson-title", /The Careful Rollout/, 20000);

  section("1. Skills in every request");
  await page.waitForFunction(() => window.__claude.some((c) => c.prompt.includes("Draw the illustrations")), { timeout: 15000 });
  const all = await claude(), story = all.find((c) => c.prompt.includes("Create today's English lesson")), pics = all.find((c) => c.prompt.includes("Draw the illustrations"));
  check("the story request carries the tutor, vocabulary, pronunciation and workplace skills", !!story && /## Skill: tutor[\s\S]*## Skill: vocabulary[\s\S]*## Skill: pronunciation[\s\S]*## Skill: workplace/.test(story.system) && story.cached, story && story.system.slice(0, 200));
  check("and what the app knows about the learner", !!story && /# About this learner/.test(story.system) && /"I go yesterday" -> "I went yesterday"/.test(story.system) && /Story level now: C1 \(Standard\)/.test(story.system), story && story.system.split("# About this learner")[1]);
  check("the pictures need no skills and no search", !!pics && pics.system === "" && !pics.tools);
  check("the story is written from this week's news: Claude may search the web", !!story && !!story.tools && story.tools[0].type === "web_search_20260209" && /recent story from technology, science or innovation news/.test(story.prompt) && /"news": \{"title"/.test(story.prompt));
  check("under the title, a link to the article the search found", (await text("#story-news")) === "Based on the news: Why teams ship in small steps · Example News" && await page.$eval("#story-news a", (a) => a.href === "https://news.example.com/small-steps" && a.target === "_blank"));

  section("2. Ask a question");
  await go("review");
  check("Ask is the first card in Review", await page.$eval("#view-review .card", (c) => c.id) === "ask-card" && (await text("#ask-chip")) === "Web search on" && /^Ask$/.test(await text("#ask-go")));
  check("there are no earlier questions yet", await page.$eval("#ask-history-box", (d) => d.hidden));
  await page.click("#ask-go");
  check("an empty question asks for one", /Write your question first/.test(await text("#ask-msg")));
  await askAndWait("¿Cuándo uso for y cuándo since?", /Usa since con un momento/);
  const a1 = (await asks()).pop();
  check("Claude may search the web, up to three times", !!a1.tools && a1.tools[0].type === "web_search_20260209" && a1.tools[0].max_uses === 3, JSON.stringify(a1.tools));
  check("with the research and answer skills and the learner profile", /## Skill: research/.test(a1.system) && /## Skill: answer/.test(a1.system) && /## Skill: grammar/.test(a1.system) && /# About this learner/.test(a1.system) && a1.effort === "medium");
  const shown = await text("#ask-thread");
  check("the answer is shown without the words before the search", /I've worked here since 2019/.test(shown) && !/Let me check a dictionary/.test(shown), shown);
  check("with the page it used as a source", await page.$eval(".ask-sources a", (a) => a.href.includes("dictionary.cambridge.org") && a.target === "_blank") && /dictionary\.cambridge\.org/.test(await text(".ask-sources")));
  check("and the sentence to try can be heard", /Listen/.test(await text(".ask-try")));
  await page.click(".ask-try");
  await page.waitForFunction(() => window.__spoken.some((s) => /I've lived here for ten years/.test(s.text)));
  check("Listen says the Pruébalo sentence", true);
  check("the question box is cleared and offers a follow-up", (await page.$eval("#ask-input", (t) => t.value)) === "" && /Ask a follow-up/.test(await text("#ask-go")) && await h.visible("#ask-new"));
  await shot("ask", "#ask-card");

  section("3. Follow-ups and earlier questions");
  await askAndWait("¿Y con ago?", /Usa since/);
  const a2 = (await asks()).pop();
  check("a follow-up sends the earlier question and answer", a2.turns === 3, String(a2.turns));
  check("both answers are in the thread", (await page.$$("#ask-thread .ask-turn")).length === 2);
  let st = (await settings()).askLog || [];
  check("questions are kept on the device, newest first", st.length === 2 && st[0].q === "¿Y con ago?" && st[1].sources[0].url.includes("cambridge"), JSON.stringify(st.map((e) => e.q)));
  await page.click("#ask-new");
  check("New question starts over", (await page.$$("#ask-thread .ask-turn")).length === 0 && /^Ask$/.test(await text("#ask-go")));

  section("4. Without web search");
  await page.click("#ask-web");
  check("the switch turns web search off and is remembered", (await text("#ask-chip")) === "Web search off" && (await settings()).askWeb === false);
  await askAndWait("for o during", /Sin buscar/);
  const a3 = (await asks()).pop();
  check("Claude gets no search tool", a3.tools === null && a3.turns === 1);
  check("and an answer without sources has none listed", (await page.$$(".ask-sources")).length === 0);
  await page.click("#ask-web");

  section("5. When search is not allowed, or Claude fails");
  await page.click("#ask-new");
  await next({ status: 400, errorType: "invalid_request_error" });
  await page.type("#ask-input", "make or do a mistake?"); await page.keyboard.press("Enter");
  await waitText("#ask-thread", /Web search is not available/);
  const tries = (await asks()).slice(-2);
  check("a key without web search gets an answer without it", tries.length === 2 && !!tries[0].tools && tries[1].tools === null && /Sin buscar/.test(await text("#ask-thread")));
  await page.click("#ask-new");
  await next({ status: 500 }); await next({ status: 500 }); await next({ status: 500 });
  await page.type("#ask-input", "a question that fails"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.getElementById("ask-msg").textContent.length > 0 && !document.getElementById("ask-go").disabled, { timeout: 20000 });
  check("a failure says so and keeps the question to try again", (await page.$eval("#ask-input", (t) => t.value)) === "a question that fails" && (await page.$$("#ask-thread .ask-turn")).length === 0, await text("#ask-msg"));
  await page.evaluate(() => { window.__claudeNext.length = 0; document.getElementById("ask-input").value = ""; document.getElementById("ask-msg").textContent = ""; });

  section("6. After a reload");
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector("#view-review.on");
  check("earlier questions are listed", !(await page.$eval("#ask-history-box", (d) => d.hidden)) && (await page.$$("#ask-history .ask-past")).length === 4, String((await page.$$("#ask-history .ask-past")).length));
  await page.evaluate(() => { document.getElementById("ask-history-box").open = true; });
  await page.click("#ask-history .ask-past:last-child");
  check("opening one shows its answer and its source", /Usa since/.test(await text("#ask-thread")) && (await page.$$(".ask-sources a")).length === 1 && /Ask a follow-up/.test(await text("#ask-go")));
  await page.click("#ask-new");

  section("7. Ask from a mistake and from a word");
  await page.evaluate(() => { const b = [...document.querySelectorAll("#mistake-list button")].find((x) => /Show the right version/.test(x.textContent)); b.click(); });
  check("a mistake offers Ask Claude why once the right version is shown", /Ask Claude why/.test(await text("#mistake-list .mk-ask")));
  await page.click("#mistake-list .mk-ask");
  await page.waitForFunction(() => window.__claude.some((c) => c.prompt.includes('¿Por qué "I go yesterday" no está bien y se dice "I went yesterday"?')), { timeout: 10000 });
  await waitText("#ask-thread", /Usa since/);
  check("it asks why, with the mistake, in the Ask card", /I go yesterday/.test(await text("#ask-thread .ask-q")));
  await page.waitForFunction(() => !document.getElementById("ask-new").hidden);
  await page.click("#ask-new");
  await go("today");
  await page.waitForSelector("#vocab .v-ask");
  await page.evaluate(() => document.querySelector("#vocab .v-ask").click());
  await page.waitForSelector("#view-review.on");
  await page.waitForFunction(() => window.__claude.some((c) => c.prompt.includes('¿Cómo se usa "rollout"?')), { timeout: 10000 });
  await waitText("#ask-thread", /Usa since/);
  check("a word card asks how to use the word, in Review", /rollout/.test(await text("#ask-thread .ask-q")));

  section("8. The voice in Settings");
  await go("settings");
  await page.waitForFunction(() => document.querySelectorAll("#set-voice option").length >= 2);
  const opts = await page.$$eval("#set-voice option", (o) => o.map((x) => x.value + "=" + x.textContent));
  check("the natural voice and the device's best voice are offered", /^natural=Natural voice/.test(opts[0]) && /^auto=Best voice on this device: Samantha$/.test(opts[1]), opts.join(" | "));
  check("a browser under test starts on the device voice, with a tip", (await page.$eval("#set-voice", (s) => s.value)) === "auto" && /Recorded stories always use the natural voice/.test(await text("#voice-hint")));
  await h.clearSpoken();
  await page.select("#set-voice", "natural");
  check("choosing the natural voice is remembered and says when it cannot run here", (await settings()).voice === "natural" && /cannot make the natural voice/.test(await text("#voice-hint")), await text("#voice-hint"));
  await page.waitForFunction(() => window.__spoken.some((s) => /This is the voice that reads your stories/.test(s.text)));
  check("and a sample is spoken by the device voice meanwhile", true);
  await h.clearSpoken();
  await page.click("#set-voice-test");
  await page.waitForFunction(() => window.__spoken.some((s) => /This is the voice that reads your stories/.test(s.text)));
  check("Listen to it plays the sample again", true);
  await page.select("#set-voice", "auto");
  await go("review");

  section("9. Without an API key");
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("de:settings")); delete s.apiKey; localStorage.setItem("de:settings", JSON.stringify(s)); });
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector("#view-review.on");
  check("Ask says it needs the key and is off", /needs your Anthropic API key/.test(await text("#ask-need")) && await page.$eval("#ask-go", (b) => b.disabled) && await page.$eval("#ask-input", (t) => t.disabled));

  check("no page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (e) {
  check("the drill ran to the end", false, String(e && e.stack || e));
} finally {
  await close(); await server.close();
}
process.exit(finish());
