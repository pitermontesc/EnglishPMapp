// Daily English: standalone app for Chrome (web) and Mac.
// Same lesson flow as the Claude artifact (artifact/index.html), with the artifact's
// runtime capabilities replaced by platform adapters in ./platform.
import "@fontsource/inter/400.css";
import "@fontsource/inter/400-italic.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/500.css";
import "./styles.css";
import "./icons.css";
import { Capacitor } from "@capacitor/core";
import { openStore, store, getSetting, setSettings } from "./platform/storage.js";
import { speak, stop as stopSpeech, preload, speakProgress, setVoicePref } from "./platform/tts.js";
import { mountBuddy, setBuddy, reactBuddy, sayBuddy, showBuddy, buddyState, redrawBuddy, setBuddyKind, buddyName } from "./buddy.js";
import { currentHoliday, holidayColors, holidayGreeting } from "./season.js";
import { newsOf } from "./core/news.js";
import { tappedWord, audioKey } from "./core/audiokey.js";
import { createAI, warmUp, DEFAULT_MODEL } from "./platform/ai.js";
import STARTER from "./lessons/starter.json";
import BUNDLED_KEYS from "virtual:bundled-keys";
import { words, docId, align, alignPrefix, accuracy as accuracyOf, percent, grade, dateKey, addDays, nextReview, streak as streakOf } from "./core/text.js";
import { readXp, storyXp, statsOf, starsOf, GOALS, DEFAULT_GOAL, XP } from "./core/game.js";
import { lessonKey, extraKey, switchStory } from "./core/stories.js";
import * as G from "./game-ui.js";
// The parts of the app split out of this file; they reach its state through app (app/ctx.js).
import { app } from "./app/ctx.js";
import { $, el, es, setButton } from "./ui/dom.js";
import { dict, rec, initMic, expectedPhrases, micHelp, startRec, stopRec, toggleRec } from "./app/mic.js";
import { closeResults, scheduleResults, cancelResults, renderGame, renderProgress, renderShelf, wireResults } from "./app/rewards-ui.js";
import { showLobby, sp, wireSprint } from "./app/sprint-ui.js";
import { renderSettings, wireSettings, voiceSetting } from "./app/settings-ui.js";
import { pulledIn, refreshIfIdle, renderSync, syncMessage, syncNow, syncToken, wireSync } from "./app/sync-ui.js";
import { dressUp } from "./app/holidays-ui.js";
import { loadPhrases, notePhraseFor, renderPhrases } from "./app/phrases-ui.js";
import { renderInsights } from "./app/insights-ui.js";
import { dz, showDictLobby, wireDictationGame } from "./app/dictation-ui.js";
import { wpm } from "./core/pace.js";
import { startReminder, syncReminder } from "./app/reminder.js";
import { keepClip, clipButtons, stopClip } from "./app/voice-ui.js";
import { loadMistakes, noteMistakesFor, renderMistakes, openFixes, allMistakes } from "./app/mistakes-ui.js";
import { splitFeedback, visibleFeedback, FIXES_MARK } from "./core/mistakes.js";
import { storyLevel, voiceRate, adaptBeforeStory } from "./app/level-ui.js";
import { levelPrompt, levelInfo } from "./core/level.js";
import { learnerProfile } from "./core/skills.js";
import { soundStats } from "./core/sounds.js";
import { LISTEN_SPEC } from "./core/listen.js";
import { talk, showTalkLobby, renderTalkLobby, wireTalk } from "./app/talk-ui.js";
import { renderListen, stopListen, wireListen } from "./app/listen-ui.js";
import { renderOwn, wireOwn } from "./app/own-ui.js";
import { renderWeekly, wireWeekly } from "./app/weekly-ui.js";
import { renderAsk, wireAsk, askAbout } from "./app/ask-ui.js";
import { wordQuestion } from "./core/ask.js";
import { renderHands, wireHands } from "./app/handsfree-ui.js";

let TODAY = dateKey(new Date()); // moves to the new day when the app stays open past midnight (see checkDay)
const PLATFORM = Capacitor.getPlatform(); // "web", "ios" (iPhone, iPad, and the Mac app: the iOS build on Apple Silicon) or "android"

// ---------- state ----------
let sample = null;
// lessonIsToday: the story on screen was written today (the day's story or an extra one); haveToday: the day's
// story exists, so the app does not offer to write it.
let lesson = null, lessonIsToday = false, haveToday = false;
const newSession = () => ({ date: TODAY, reads: {}, missed: [], drills: {}, speak: "", fixed: [], reviews: [], bonus: 0, claimed: [], chest: false, combo: 0, sprint: { xp: 0, best: 0, plays: 0, right: 0 }, sprintBy: {}, dictation: { xp: 0, best: 0, plays: 0, right: 0 }, dictationBy: {}, shadowed: [], talks: [], rounds: [], corrected: [], own: [], listen: null });
let session = newSession();
let allSessions = [], troub = {}, vocabDocs = {};
let booted = false; // true once the first story is on screen
// What the modules in ./app read and call (see app/ctx.js). State is exposed through getters, so it is never stale.
const STATE = { TODAY: () => TODAY, lesson: () => lesson, lessonIsToday: () => lessonIsToday, haveToday: () => haveToday, session: () => session, allSessions: () => allSessions,
  troub: () => troub, vocabDocs: () => vocabDocs, sample: () => sample, flow: () => flow, prefs: () => prefs, statusKey: () => statusKey, booted: () => booted };
for (const k in STATE) Object.defineProperty(app, k, { get: STATE[k], enumerable: true });
Object.assign(app, { PLATFORM, status, aiError, save, saveSession, say, stopAudio, listenButton, endFlow, select, count, accuracy, planSteps, goToCard,
  goToReader, starsHtml, scenesOf, lessonOf, gameStats, openStory, storySig, streak, goal, dueList, hardList, renderHard, loadFromStore, makeLesson, refreshAI,
  updateAIButtons });
function save(col, id, body, opts) { store.set(col, id, body, opts).catch((e) => status("Could not save: " + ((e && e.code) || "error") + ". Your results stay on screen.")); }
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// Status note: one message at a time, with an optional action link and a close button.
// Messages with a key stay hidden once the learner closes them.
let statusKey = "";
function status(msg, opts = {}) {
  const box = $("status"), action = $("status-action");
  if (!msg) { box.hidden = true; statusKey = ""; return; }
  if (opts.key && getSetting("dismissed", {})[opts.key]) return;
  statusKey = opts.key || "";
  $("status-text").textContent = msg;
  action.hidden = !opts.action;
  if (opts.action) { action.textContent = opts.action.label; action.href = opts.action.href; }
  box.hidden = false;
}
function wireStatus() {
  $("status-close").onclick = () => {
    if (statusKey) setSettings({ dismissed: Object.assign({}, getSetting("dismissed", {}), { [statusKey]: true }) });
    status("");
  };
}
function aiError(e, what) {
  const code = (e && e.code) || "error";
  const why = {
    no_key: "Add your Anthropic API key in Settings.",
    bad_key: "The API key was rejected. Check it in Settings.",
    no_access: "This API key cannot use the chosen model. Pick another model in Settings.",
    model_not_found: "The chosen model is not available for this key. Pick another model in Settings.",
    rate_limited: "Too many requests right now. Wait a minute and try again.",
    overloaded: "Claude is busy right now. Try again in a minute.",
    server_error: "Claude had a problem on its side. Try again in a moment.",
    offline: "No connection to Claude. Check your internet connection.",
    refusal: "Claude declined this request. Try again.",
    invalid_json: "Claude's answer could not be read. Try again.",
  }[code] || "Error " + code + ". Try again in a moment.";
  return what + " could not be created. " + why;
}

// ---------- icons ----------

// ---------- audio out ----------
// While the voice speaks, Ravncito talks and the words of the sentence light up one by one.
let saySeq = 0;
function say(text, rate) {
  // The voice must never play into an open microphone and count as the learner's speech. A reading the
  // take belonged to ends too, so the next Read starts a take instead of only closing the old reading.
  if (rec) { const sentence = isSentenceTake(rec); stopRec("cancel"); if (sentence) endFlow(); }
  stopClip(); // the learner's recording and the voice never play over each other
  const n = ++saySeq, p = speak(text, rate || 1);
  setBuddy("talk", { text: String(text), cps: 14 * (rate || 1) });
  followVoice(text, n);
  p.then(() => { if (n === saySeq) { setBuddy(rec ? "listen" : "idle"); } });
  return p;
}
// Highlights the word the voice is on, for a sentence of the story.
function followVoice(text, n) {
  const idx = lesson ? (lesson.sentences || []).indexOf(text) : -1;
  const li = idx >= 0 ? items()[idx] : null; if (!li) return;
  const toks = tokensOf(li);
  const wts = toks.map((t) => t.textContent.length + 1 + (/[.!?]["”’)]*$/.test(t.textContent) ? 5 : /[,;:]$/.test(t.textContent) ? 3 : 0));
  const total = wts.reduce((a, b) => a + b, 0);
  let on = -1;
  const step = () => {
    const pr = speakProgress();
    if (n !== saySeq || !pr || pr.text !== String(text)) { toks.forEach((t) => t.classList.remove("speaking")); return; }
    let acc = 0, k = 0; const at = pr.at * total;
    while (k < toks.length - 1 && acc + wts[k] <= at) acc += wts[k++];
    if (k !== on) { if (on >= 0 && toks[on]) toks[on].classList.remove("speaking"); toks[k].classList.add("speaking"); on = k; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function stopAudio() { stopSpeech(); stopClip(); }
// A Listen button turns into Stop while its audio plays; pressing it again stops the audio.
// Any other audio that starts (another Listen, Play story, reading) also puts it back to Listen.
let listening = null; // the Listen button whose audio is playing
function listenButton(btn, text, rate, before) {
  setButton(btn, "speaker", "Listen");
  btn.onclick = async () => {
    if (listening === btn) { stopAudio(); return; }
    if (before) before();
    listening = btn; btn.classList.add("playing"); setButton(btn, "stop", "Stop");
    await say(typeof text === "function" ? text() : text, typeof rate === "function" ? rate() : rate);
    if (listening === btn) listening = null;
    btn.classList.remove("playing"); setButton(btn, "speaker", "Listen");
  };
}


// ---------- today: the reader ----------
// One sentence is "active". Read records it; the take stops by itself and the next
// sentence becomes active. Hands-free keeps going; Listen first plays the model before each take.
let active = 0;
let flow = null, flowSeq = 0; // automated run: { id, kind: "read" | "play" }
const prefs = { handsFree: true, listenFirst: false, slow: false, showEs: true };
// The model voice: slow at three-quarter speed, otherwise at the pace of the story's level (app/level-ui.js).
function rate() { return prefs.slow ? 0.75 : voiceRate(); }
function items() { return $("sentences").children; }
function count() { return (lesson && lesson.sentences || []).length; }

// How to say the story's hard words: the new words, the other tricky words Claude listed, and
// words the coach has explained before. Keyed by normalized word; the respelling is for Spanish speakers.
function sayMap(L = lesson) {
  const m = {};
  const add = (form, say, ipa) => { if (!say) return; words(form || "").forEach((w) => { if (w.length > 2 && !m[w]) m[w] = { say: String(say), ipa: String(ipa || "") }; }); };
  ((L && L.vocab) || []).forEach((v) => add(v.inStory || v.word, v.say, v.ipa));
  ((L && Array.isArray(L.hard) && L.hard) || []).forEach((h) => h && add(h.word, h.say, h.ipa));
  Object.values(troub).forEach((t) => t.coach && add(t.word, t.coach.say, t.coach.ipa));
  return m;
}
function vocabSet() {
  const s = {}; (lesson.vocab || []).forEach((v) => { words(v.inStory || v.word).forEach((w) => { if (w.length > 3) s[w] = 1; }); }); return s;
}
// Illustrations: { at: sentence index, svg, caption, captionEs }. The SVG is shown as an image
// (data URL in <img>), so nothing inside it can run or load anything.
function scenesOf(L) {
  const out = {}, n = (L.sentences || []).length;
  (Array.isArray(L.scenes) ? L.scenes : []).forEach((s) => {
    if (!s || typeof s.svg !== "string") return;
    let svg = s.svg.trim(); const at = Number(s.at);
    if (!/^<svg[\s>]/i.test(svg) || svg.length > 20000 || !Number.isInteger(at) || at < 0 || at >= n || out[at]) return;
    if (!/^<svg[^>]*\sxmlns=/i.test(svg)) svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    out[at] = { svg, caption: String(s.caption || ""), captionEs: String(s.captionEs || "") };
  });
  return out;
}
function sceneFigure(s) {
  const f = el("figure", "scene"), img = el("img");
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.svg);
  img.alt = s.caption; img.decoding = "async";
  const frame = el("div", "frame"); frame.appendChild(img); f.appendChild(frame);
  if (s.caption || s.captionEs) {
    const cap = el("figcaption", "small", s.caption);
    if (s.captionEs) cap.appendChild(es("span", "scene-es", s.captionEs));
    f.appendChild(cap);
  }
  return f;
}
// The news a story is based on, as a link under its title (stories written from the week's news).
function renderNews() {
  const p = $("story-news"), n = lesson && lesson.news;
  p.textContent = "";
  const ok = n && typeof n.url === "string" && /^https:\/\//.test(n.url);
  p.hidden = !ok;
  if (!ok) return;
  const a = el("a", "", n.title || n.url);
  a.href = n.url; a.target = "_blank"; a.rel = "noopener";
  p.append("Based on the news: ", a);
  const site = n.site || (() => { try { return new URL(n.url).hostname.replace(/^www\./, ""); } catch (e) { return ""; } })();
  if (site) p.append(" · " + site);
}
function iconOf(v) { return Array.from(String((v && v.icon) || "").trim()).slice(0, 4).join(""); }

function renderLesson() {
  endFlow();
  $("lesson-title").textContent = lesson.title || "Today's story";
  const key = lessonKey(lesson);
  $("lesson-kicker").textContent = (key === TODAY ? "Today's story" : lessonIsToday ? "Another story today" : session.picked ? "Story from " + shortDay(lesson.date) : lesson.source === "bundled" ? "Starter story" : "Latest story, " + lesson.date) + (lesson.level ? " · " + lesson.level : "");
  renderNews();
  const box = $("sentences"); box.textContent = "";
  box.classList.remove("enter"); void box.offsetWidth; box.classList.add("enter");
  const vs = vocabSet(), scenes = scenesOf(lesson), says = sayMap();
  // The picture of the first sentence is the story's cover; the others sit above their sentence.
  const cover = $("story-cover"); cover.textContent = ""; cover.hidden = !scenes[0];
  if (scenes[0]) cover.appendChild(sceneFigure(scenes[0]));
  (lesson.sentences || []).forEach((text, idx) => {
    const li = el("li", "sent"); li.dataset.idx = idx; li.style.setProperty("--i", Math.min(idx, 8));
    if (idx && scenes[idx]) li.appendChild(sceneFigure(scenes[idx]));
    const p = el("p", "sent-text");
    String(text).split(/\s+/).forEach((raw, k) => {
      if (k) p.appendChild(document.createTextNode(" "));
      const sp = el("span", "tok", raw); sp.dataset.n = words(raw).join(" "); sp.style.setProperty("--k", k);
      if (words(raw).some((w) => vs[w])) sp.classList.add("vocab");
      const said = words(raw).map((w) => says[w]).find(Boolean);
      if (said) { sp.dataset.say = said.say; sp.classList.add("has-say"); sp.title = said.say + (said.ipa ? "  " + said.ipa : ""); }
      p.appendChild(sp);
    });
    const score = el("span", "chip score"); score.hidden = true; p.appendChild(score);
    const tr = es("p", "sent-es", (lesson.sentencesEs || [])[idx] || ""); tr.hidden = !tr.textContent;
    const live = el("div", "sent-live"); live.setAttribute("aria-live", "polite");
    const actions = el("div", "sent-actions"); actions.hidden = true;
    li.append(p, tr, live, actions);
    li._p = p; li._score = score; li._live = live; li._actions = actions;
    box.appendChild(li);
    const prev = session.reads[idx];
    if (prev) paintSentence(li, text, prev.heard, prev.ok, prev.ms);
  });
  const firstUnread = (lesson.sentences || []).findIndex((_, i) => !session.reads[i]);
  select(firstUnread < 0 ? 0 : firstUnread, { scroll: false });
  $("speak-prompt").textContent = lesson.speak || "Retell today's story in your own words.";
  $("speak-es").textContent = lesson.speakHelpEs || ""; $("speak-es").hidden = !lesson.speakHelpEs;
  $("opt-es-wrap").hidden = !hasSpanish(lesson);
  $("speak-text").textContent = session.speak || "";
  $("speak-feedback").hidden = true;
  renderFocus(); renderVocab(); renderDrills(); renderFix(); updateAcc(); updateAIButtons();
  stopListen(); renderListen(); // Listening (Play) is about the story on screen
}
function select(idx, opts = {}) {
  const n = count(); if (!n) return;
  active = Math.max(0, Math.min(n - 1, idx));
  Array.from(items()).forEach((li, i) => li.classList.toggle("active", i === active));
  preload(lesson.sentences[active]); if (active + 1 < n) preload(lesson.sentences[active + 1]);
  const done = Object.keys(session.reads).length, acc = accuracy(session);
  $("reader-pos").textContent = done === n
    ? "Story complete · " + acc + "% understood"
    : "Sentence " + (active + 1) + " of " + n + (done ? " · " + done + " read" : "");
  $("reader-fill").style.width = Math.round(100 * done / n) + "%";
  renderSegs();
  $("r-prev").disabled = active === 0;
  $("r-next").disabled = active === n - 1;
  const li = items()[active];
  if (li && !session.reads[active] && !(rec && rec.key === "s" + active) && !li._live.classList.contains("listening")) setIdleHint(li);
  if (opts.scroll !== false && li) ensureVisible(li);
}
// Keep the active sentence in the free space between the sticky top bar and the reading bar.
function ensureVisible(li, instant) {
  const r = li.getBoundingClientRect();
  const top = document.querySelector(".topbar").getBoundingClientRect().bottom;
  const bottom = Math.min(window.innerHeight, $("reader").getBoundingClientRect().top);
  if (r.top >= top + 8 && r.bottom <= bottom - 8) return;
  const y = window.scrollY + r.top + r.height / 2 - (top + bottom) / 2;
  window.scrollTo({ top: Math.max(0, y), behavior: instant || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
// On opening Today, the reading bar would cover the sentence to read (and Play story above it):
// bring that sentence into the free space once the fonts are in, unless the page was already scrolled.
function showFirstSentence() {
  const n = count(); if (!n || Object.keys(session.reads).length === n) return;
  const go = () => { if (window.scrollY > 0 || !$("view-today").classList.contains("on")) return; const li = items()[active]; if (li) ensureVisible(li, true); };
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(go));
}
function setFocusing(on) { $("sentences").classList.toggle("focusing", on); }
function setReadButton(state) {
  const b = $("r-read");
  b.classList.toggle("rec", state === "rec");
  b.classList.toggle("wait", state === "model");
  b.classList.toggle("closing", state === "closing");
  if (state === "rec") setButton(b, "stop", "Stop");
  else if (state === "model") setButton(b, "speaker", "Listen…");
  else if (state === "closing") setButton(b, "dots", "Checking…");
  else setButton(b, "mic", "Read");
}
// Under the active sentence, before it is read: what to do next.
const HAS_KEYS = matchMedia("(hover: hover) and (pointer: fine)").matches;
function setIdleHint(li) {
  li._live.textContent = HAS_KEYS ? "Press Read (or Space) and read this sentence aloud." : "Press Read and read this sentence aloud.";
  li._live.classList.add("idle"); li._live.classList.remove("listening");
}
function setPlayButton(on) { setButton($("play-story"), on ? "pause" : "play", on ? "Stop" : "Play story"); }
function flowAlive(id) { return flow && flow.id === id; }
// A take on a story sentence ("s0", "s1"…), not Speak freely ("speak") or Sound Sprint ("sprint").
const isSentenceTake = (r) => !!(r && r.key && /^s\d+$/.test(r.key));
function endFlow() {
  if (isSentenceTake(rec)) stopRec("cancel");
  if (flow) stopAudio();
  flow = null;
  setFocusing(false); setPlayButton(false);
  if (!rec) setReadButton("idle");
  setTimeout(refreshIfIdle, 0);
}

async function readFrom(idx, id) {
  if (!dict) { status(micHelp(), { key: "nomic" }); return; }
  if (id == null) { endFlow(); id = ++flowSeq; flow = { id, kind: "read" }; setFocusing(true); }
  select(idx);
  const text = lesson.sentences[active];
  if (prefs.listenFirst) {
    setReadButton("model");
    const how = await say(text, rate());
    if (!flowAlive(id) || how === "cancelled") return;
    await delay(250); // let the speaker go quiet before the mic opens
    if (!flowAlive(id)) return;
  }
  const li = items()[active], target = words(text), at = active;
  li._actions.hidden = true;
  startRec({
    key: "s" + at, btn: $("r-read"), live: li._live, target, phrases: expectedPhrases(text), record: true,
    onRecState: (state) => setReadButton(state),
    onLive: (heard) => liveSentence(li, target, heard),
    done: (heard, how, okIdx, ms, clip) => { keepClip(text, clip); gradeSentence(at, heard, okIdx, ms); afterSentence(at, id, how); },
    onEmpty: () => { clearLive(li); if (session.reads[at]) paintSentence(li, text, session.reads[at].heard, session.reads[at].ok); if (flowAlive(id)) endFlow(); },
  });
}
function afterSentence(idx, id, how) {
  const last = idx >= count() - 1;
  select(last ? idx : idx + 1, { scroll: !last });
  if (!flowAlive(id)) return;
  if (how !== "auto" || !prefs.handsFree || last) { endFlow(); return; }
  setTimeout(() => { if (flowAlive(id)) readFrom(idx + 1, id); }, 650);
}
function readToggle() {
  if (isSentenceTake(rec)) { stopRec("manual"); return; }
  if (rec) stopRec("cancel");
  if (flow) { endFlow(); return; }
  readFrom(active);
}
async function playStory() {
  if (flow && flow.kind === "play") { endFlow(); return; }
  endFlow();
  const id = ++flowSeq; flow = { id, kind: "play" };
  setFocusing(true); setPlayButton(true);
  for (let i = active; i < count(); i++) {
    select(i);
    const how = await say(lesson.sentences[i], rate());
    if (!flowAlive(id) || how !== "end") break;
    await delay(220);
    if (!flowAlive(id)) break;
  }
  if (flowAlive(id)) endFlow();
}
function go(step) { if (rec) stopRec("cancel"); endFlow(); select(active + step); }

function tokensOf(li) { return Array.from(li._p.querySelectorAll(".tok")); }
// Karaoke feedback while speaking: words already heard turn green, the next one is underlined.
function liveSentence(li, target, heardText) {
  const res = alignPrefix(target, words(heardText));
  let k = 0, lastOk = -1;
  const toks = tokensOf(li);
  toks.forEach((sp, ti) => {
    const parts = sp.dataset.n ? sp.dataset.n.split(" ") : [];
    let ok = parts.length > 0;
    parts.forEach(() => { const r = res[k++]; if (!(r && r.ok)) ok = false; });
    sp.classList.remove("ok", "miss");
    sp.classList.toggle("live-ok", ok);
    if (ok) lastOk = ti;
  });
  toks.forEach((sp, ti) => sp.classList.toggle("next", ti === lastOk + 1));
  li._live.textContent = heardText || "Listening…";
}
function clearLive(li) { tokensOf(li).forEach((sp) => sp.classList.remove("live-ok", "next")); }
// A word counts as understood if the final text has it, or if it was recognized at some
// moment during the take (okIdx: positions in the sentence).
// ms: how long the take lasted, for the reading speed (shown when it can be trusted).
function paintSentence(li, text, heardText, okIdx, ms) {
  const target = words(text), res = align(target, words(heardText)), missed = [];
  const seen = new Set(okIdx || []);
  let k = 0, hit = 0;
  tokensOf(li).forEach((sp) => {
    sp.classList.remove("live-ok", "next");
    const parts = sp.dataset.n ? sp.dataset.n.split(" ") : []; if (!parts.length) return;
    let ok = true;
    parts.forEach((w) => { const at = k++, r = res[at]; if ((r && r.ok) || seen.has(at)) hit++; else { ok = false; missed.push({ word: w, heard: r ? r.heard : "" }); } });
    sp.classList.remove("ok", "miss"); sp.classList.add(ok ? "ok" : "miss");
  });
  const pct = percent(hit, target.length);
  li._score.hidden = false; li._score.textContent = pct + "%";
  li._score.className = "chip score " + grade(pct);
  li._live.textContent = ""; li._live.classList.remove("idle", "listening"); li._live.append("Heard: ", el("b", "", heardText));
  const pace = wpm(target.length, ms); if (pace) li._live.append(el("span", "pace", " · " + pace + " words/min"));
  const acts = li._actions; acts.textContent = "";
  const again = el("button", "pill quiet"); setButton(again, "mic", "Read again");
  again.onclick = (e) => { e.stopPropagation(); if (rec) return; const i = +li.dataset.idx; endFlow(); readFrom(i); };
  acts.appendChild(again);
  const mine = clipButtons(text, rate); if (mine) acts.appendChild(mine); // Hear yourself, Compare
  if (missed.length) acts.appendChild(el("span", "hint", "Tap a red word to hear it."));
  acts.hidden = false;
  return { hit, total: target.length, missed };
}
function gradeSentence(idx, heardText, okIdx, ms) {
  const li = items()[idx], text = lesson.sentences[idx];
  const g = paintSentence(li, text, heardText, okIdx, ms);
  const prev = session.reads[idx], pct = percent(g.hit, g.total);
  const xp = Math.max(prev ? (prev.xp || readXp(prev.hit, prev.total)) : 0, readXp(g.hit, g.total));
  // Re-reading a sentence that already scored 90% today neither grows the combo nor pays its bonus again,
  // so one easy sentence read over and over cannot farm XP.
  const firstGood = !prev || percent(prev.hit, prev.total) < 90;
  session.reads[idx] = Object.assign({ heard: heardText, hit: g.hit, total: g.total, ok: okIdx || [], xp }, wpm(g.total, ms) ? { ms } : {});
  // A sentence read below 90% comes back in Review, to be practiced after the voice (app/phrases-ui.js).
  notePhraseFor(lesson, idx, pct, g.missed.map((m) => m.word));
  // Three or more sentences in a row at 90% or better: a combo, worth a little extra XP.
  let comboNote = "";
  if (pct < 90) combo = 0;
  else if (firstGood) {
    combo++;
    if (combo >= 3) { session.bonus = (session.bonus || 0) + Math.min(combo, 5); comboNote = "Combo ×" + combo; }
  }
  session.combo = Math.max(session.combo || 0, combo);
  showCombo();
  const touched = [];
  g.missed.forEach((m) => {
    if (m.word.length < 3) return;
    const t = troub[m.word] || (troub[m.word] = { word: m.word, misses: 0, hits: 0 });
    t.misses++; t.last = TODAY; t.heardAs = m.heard || ""; touched.push(m.word);
    if (session.missed.indexOf(m.word) < 0) session.missed.push(m.word);
  });
  const wasDone = !$("story-done").hidden;
  saveSession(); touched.forEach(saveWord);
  renderFix(); renderHard(); updateAcc(); renderProgress();
  li.classList.remove("just-graded"); void li.offsetWidth; li.classList.add("just-graded");
  // Finishing the story: bring the summary into view above the reading bar, and celebrate.
  const finished = !wasDone && !$("story-done").hidden;
  if (finished) { setTimeout(() => ensureVisible($("story-done")), 350); celebrate(); scheduleResults(1100); }
  else cheerSentence(pct, g.missed, li);
  renderGame({ anchor: li.querySelector(".score:not([hidden])") || li, extra: finished ? "Story complete" : comboNote, tune: finished || pct >= 100 ? "perfect" : comboNote ? "combo" : "ok" });
}
let combo = 0;
function showCombo() {
  const c = $("combo"); c.hidden = combo < 2;
  if (combo >= 2) { c.textContent = "×" + combo + " combo"; c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop"); }
}
// One switch for every Spanish line in the app: translations, explanations, captions and help.
// It lives in the reading bar (Español) and in Settings; both show the same state.
function applyEs() {
  $("sentences").classList.toggle("show-es", prefs.showEs);
  $("sentences").classList.toggle("show-say", prefs.showSay !== false);
  document.body.classList.toggle("hide-es", !prefs.showEs);
  $("opt-es").checked = prefs.showEs; $("set-es").checked = prefs.showEs;
}
function setShowEs(on) { prefs.showEs = on; setSettings({ showEs: on }); applyEs(); }
function hasSpanish(L) {
  return !!((L.sentencesEs && L.sentencesEs.length) || L.speakHelpEs || (L.vocab || []).some((v) => v.es || v.noteEs || v.exampleEs) || (L.drills || []).some((d) => d.whyEs));
}
function wireReader() {
  prefs.handsFree = getSetting("handsFree", true);
  prefs.listenFirst = getSetting("listenFirst", false);
  prefs.slow = getSetting("slow", false);
  prefs.showEs = getSetting("showEs", true);
  prefs.showSay = getSetting("showSay", true);
  [["opt-handsfree", "handsFree"], ["opt-listenfirst", "listenFirst"], ["opt-slow", "slow"], ["opt-es", "showEs"], ["opt-say", "showSay"]].forEach(([id, key]) => {
    const box = $(id); box.checked = prefs[key];
    box.onchange = () => { prefs[key] = box.checked; setSettings({ [key]: box.checked }); applyEs(); };
  });
  $("set-es").onchange = () => setShowEs($("set-es").checked);
  applyEs();
  setButton($("r-prev"), "prev"); setButton($("r-next"), "next");
  setReadButton("idle"); setPlayButton(false);
  $("r-prev").onclick = () => go(-1);
  $("r-next").onclick = () => go(1);
  listenButton($("r-listen"), () => lesson.sentences[active], rate, () => { if (rec) stopRec("cancel"); endFlow(); });
  $("r-read").onclick = readToggle;
  $("play-story").onclick = playStory;
  // Tap a sentence to make it active; tap a word in the active sentence to hear it.
  $("sentences").onclick = (e) => {
    const li = e.target.closest(".sent"); if (!li) return;
    const idx = +li.dataset.idx;
    if (idx !== active) { go(idx - active); return; }
    const tok = e.target.closest(".tok");
    if (tok && !rec) say(tappedWord(tok.textContent), 0.8);
  };
  document.addEventListener("keydown", (e) => {
    if (!$("view-today").classList.contains("on") || !lesson) return;
    if (!$("results").hidden) return; // the results dialog is open: Space must not start a take behind it
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest("input, textarea, select, button, a, [contenteditable]")) return;
    if (e.code === "Space") { e.preventDefault(); readToggle(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (e.key === "l" || e.key === "L") { e.preventDefault(); $("r-listen").click(); }
  });
}
function accuracy(s) { return accuracyOf(s.reads); }
// The reading bar's track: one segment per sentence, teal / gold / red by its score, the current one outlined.
function renderSegs() {
  const tr = $("reader-fill").parentNode, n = count();
  let box = tr.querySelector(".segs");
  if (!box) { box = el("div", "segs"); tr.appendChild(box); tr.classList.add("has-segs"); }
  if (box.children.length !== n) { box.textContent = ""; for (let i = 0; i < n; i++) box.appendChild(el("i")); }
  Array.from(box.children).forEach((sg, i) => {
    const r = session.reads[i];
    sg.className = (r ? grade(percent(r.hit, r.total)) : "") + (i === active ? " on" : "");
  });
}
function updateAcc() {
  const a = accuracy(session), n = Object.keys(session.reads).length, c = $("acc-chip");
  renderDone(); renderPlan(); renderSegs();
  if (a == null) { c.textContent = "Not read yet"; c.className = "chip"; return; }
  c.textContent = a + "% understood · " + n + "/" + (lesson.sentences || []).length + " sentences";
  c.className = "chip " + (a >= 90 ? "good" : a >= 70 ? "mark" : "miss");
}
// Ravncito's reaction to one sentence.
const PRAISE = ["Great!", "Very clear!", "Nice reading!", "Well said!", "Excellent!"];
function cheerSentence(pct, missed, li) {
  missed = Array.isArray(missed) ? missed : [];
  if (pct >= 100 || !missed.length) { reactBuddy("happy", pct >= 100 ? "Perfect!" : PRAISE[Math.floor(Math.random() * PRAISE.length)], 2200); return; }
  const note = mistakeNote(missed);
  if (li) pointAt(li, missed);
  if (pct >= 90) reactBuddy("nod", "So close! " + note, 5200);
  else if (pct >= 70) reactBuddy("nod", "Good! " + note, 5600);
  else reactBuddy("tilt", note + " Tap the red words, then Read again.", 6200);
}
// What Ravncito says about the first missed word: what he heard instead, and how to say it.
function mistakeNote(missed) {
  const says = sayMap(), seen = new Set(), list = missed.filter((m) => m.word && !seen.has(m.word) && seen.add(m.word));
  const m = list[0], how = says[m.word];
  let t = m.heard && m.heard !== m.word ? "I heard \u201c" + m.heard + "\u201d, not \u201c" + m.word + "\u201d." : "I didn't hear \u201c" + m.word + "\u201d.";
  if (how) t += " Say it " + how.say + ".";
  if (list.length === 2) t += " Check \u201c" + list[1].word + "\u201d too.";
  else if (list.length > 2) t += " And " + (list.length - 1) + " more in red.";
  return t;
}
// The words he talks about pulse for a moment, so the eye finds them.
function pointAt(li, missed) {
  const first = missed[0] && missed[0].word;
  const sp = tokensOf(li).find((x) => x.classList.contains("miss") && (x.dataset.n || "").split(" ").includes(first));
  tokensOf(li).forEach((x) => x.classList.remove("pointed"));
  if (!sp) return;
  void sp.offsetWidth; sp.classList.add("pointed");
  setTimeout(() => sp.classList.remove("pointed"), 3200);
}
// The whole story read: Ravncito cheers, the score counts up and confetti falls over the summary.
function celebrate() {
  const acc = accuracy(session);
  setBuddy("cheer");
  sayBuddy(acc >= 90 ? "You did it! " + acc + "% understood." : "Story complete! " + acc + "% understood.", 4500);
  setTimeout(() => { if (buddyState() === "cheer") setBuddy("idle"); }, 4200);
  const box = $("story-done");
  box.classList.remove("celebrate"); void box.offsetWidth; box.classList.add("celebrate");
  countUp($("done-score"), acc);
  confettiOver(box);
}
function countUp(elm, to) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const t0 = performance.now(), dur = 900;
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3)));
    elm.textContent = v + "%"; elm.style.setProperty("--p", v);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function confettiOver(box) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const old = box.querySelector("canvas.confetti"); if (old) old.remove();
  const cv = el("canvas", "confetti"); cv.setAttribute("aria-hidden", "true"); box.appendChild(cv);
  const w = box.clientWidth, h = box.clientHeight + 110, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + "px"; cv.style.height = h + "px";
  const c = cv.getContext("2d"); if (!c) return; c.scale(dpr, dpr);
  const colors = holidayColors() || ["#f8e3a0", "#fbdb87", "#ffffff", "#7fd6a8"];
  const bits = Array.from({ length: 70 }, () => ({ x: w * (0.15 + Math.random() * 0.7), y: 110 + (h - 110) * 0.5, vx: (Math.random() - 0.5) * 340, vy: -260 - Math.random() * 320, r: Math.random() * 6, vr: (Math.random() - 0.5) * 10, s: 5 + Math.random() * 6, c: colors[Math.floor(Math.random() * colors.length)] }));
  const t0 = performance.now(); let last = t0;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000), age = (now - t0) / 1000; last = now;
    c.clearRect(0, 0, w, h);
    c.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.6) / 0.8);
    bits.forEach((b) => {
      b.vy += 620 * dt; b.vx *= 0.99; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.fillStyle = b.c; c.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); c.restore();
    });
    if (age < 2.4) requestAnimationFrame(tick); else cv.remove();
  };
  requestAnimationFrame(tick);
}
// Tapping Ravncito: a hop and a tip about the reader.
const TIPS = [
  "Tap any word in the sentence to hear it.",
  "Listen first plays each sentence before you read it.",
  "Slow voice plays the model at three-quarter speed.",
  "Hands-free moves to the next sentence by itself.",
  "Words in purple are new. You will review them later.",
  "Read again any sentence to improve its score.",
];
let tipAt = 0;
function buddyTip() {
  let tip = TIPS[tipAt++ % TIPS.length];
  if (tipAt === 1 && HAS_KEYS) tip = "Press Space to start and stop reading.";
  reactBuddy(Math.random() < 0.5 ? "hop" : "eureka", tip, 4200);
}
function greet() {
  const n = count(), read = Object.keys(session.reads).length;
  if (!n || read >= n || !$("view-today").classList.contains("on")) return;
  const hol = currentHoliday(), hi = hol ? holidayGreeting(hol) + " " : "";
  const sk = streak();
  if (!read && sk > 0 && !gameStats().today && !allSessions.some((s) => s.date === TODAY && s.accuracy != null)) {
    reactBuddy("wave", hi + "Welcome back! Read one sentence to keep your " + sk + "-day streak.", 5600); return;
  }
  reactBuddy("wave", hi + (read ? "Welcome back! Let's keep reading." : (hi ? "I'm " + buddyName() + ". " : "Hi, I'm " + buddyName() + "! ") + "Press Read and read the first sentence aloud."), 5200);
}
// Shown under the story once every sentence has a result.
function renderDone() {
  const n = count(), read = Object.keys(session.reads).length, box = $("story-done");
  if (!n || read < n) { box.hidden = true; return; }
  const acc = accuracy(session), missed = session.missed.filter((w) => troub[w]).length;
  const sc = $("done-score"); sc.textContent = acc + "%"; sc.className = "done-score " + grade(acc); sc.style.setProperty("--p", acc);
  $("done-title").textContent = acc >= 90 ? "Great reading" : acc >= 70 ? "Good work" : "Story complete";
  $("done-text").textContent = missed
    ? (missed === 1 ? "1 word was not understood. Practice it" : missed + " words were not understood. Practice them") + ", then read the story again."
    : "Every word was understood. Try the exercises or speak freely next.";
  $("done-fix").hidden = !missed;
  const st = gameStats();
  $("done-xp").textContent = "+" + st.today + " XP today · Level " + st.level.level + " " + st.level.title;
  starsHtml($("done-stars"), starsOf(session, lesson));
  box.hidden = false;
  storyButtons();
}
// Today's plan: the four parts of the daily practice, each with its state; a tap jumps there.
function planSteps() {
  const n = count(), read = Object.keys(session.reads).length, storyDone = n > 0 && read >= n;
  const missed = session.missed.filter((w) => troub[w]);
  const toFix = missed.filter((w) => !(troub[w].hits > 0)).length;
  const ds = lesson.drills || [], answered = ds.filter((d, i) => session.drills[i] != null).length;
  return [
    { kind: "story", icon: "book", label: "Read the story", target: "story-card", done: storyDone, detail: read + "/" + n, share: n ? read / n : 0, xp: (n - read) * (XP.sentence + XP.perfect) + (storyDone ? 0 : XP.story) },
    { kind: "fix", icon: "target", label: "Fix words", target: "fix-card", done: storyDone && toFix === 0, left: toFix, detail: missed.length ? (toFix ? toFix + " left" : "All said well") : (storyDone ? "None to fix" : "After reading"), share: missed.length ? (missed.length - toFix) / missed.length : storyDone ? 1 : 0, xp: toFix * XP.fixed },
    { kind: "drill", icon: "pencil", label: "Exercises", target: "drill-card", done: ds.length > 0 && answered === ds.length, left: ds.length - answered, detail: answered + "/" + ds.length, share: ds.length ? answered / ds.length : 0, xp: (ds.length - answered) * (XP.drill + XP.drillRight) },
    { kind: "speak", icon: "chat", label: "Speak freely", target: "speak-card", done: !!session.speak, detail: session.speak ? "Done" : "About a minute", share: session.speak ? 1 : 0, xp: session.speak ? 0 : XP.speak },
  ];
}
function starsHtml(box, n) { Array.from(box.children).forEach((i, k) => i.classList.toggle("on", k < n)); }
function renderPlan() {
  if (!lesson) return;
  const steps = planSteps(), stars = starsOf(session, lesson);
  const box = $("plan"); box.textContent = "";
  steps.forEach((st, i) => {
    const current = !st.done && steps.findIndex((x) => !x.done) === i;
    const a = el("a", "step k-" + st.kind + (st.done ? " done" : "") + (current ? " current" : "")); a.href = "#today";
    const ic = el("span", "step-n"); ic.dataset.icon = st.done ? "check" : st.icon; ic.setAttribute("aria-hidden", "true");
    const bar = el("span", "step-bar"); bar.style.setProperty("--w", Math.round(100 * Math.min(1, st.share)) + "%");
    const d = el("span", "step-d", st.detail);
    if (st.kind === "story" && stars) { const sp = el("span", "stars mini"); sp.innerHTML = "<i></i><i></i><i></i>"; starsHtml(sp, stars); d.appendChild(sp); }
    a.append(ic, el("span", "step-l", st.label), el("span", "step-x", !st.done && st.xp > 0 ? "+" + st.xp + " XP" : ""), d, bar);
    if (current) a.appendChild(el("span", "step-tag", "Up next"));
    a.setAttribute("aria-label", st.label + ": " + (st.done ? "done" : st.detail));
    a.onclick = (e) => { e.preventDefault(); goToCard(st.target); };
    box.appendChild(a);
  });
}
function goToCard(id) {
  const c = $(id);
  c.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  c.focus({ preventScroll: true });
}
function saveSession() {
  if (!lesson) return;
  const body = { date: TODAY, lesson: lessonKey(lesson), sig: storySig(lesson), past: session.past || [], picked: !!session.picked, title: lesson.title || "", reads: session.reads, missed: session.missed, drills: session.drills, speak: session.speak || "", fixed: session.fixed || [], reviews: session.reviews || [], bonus: session.bonus || 0, claimed: session.claimed || [], chest: !!session.chest, combo: session.combo || 0, sprint: session.sprint, sprintBy: session.sprintBy || {}, dictation: session.dictation, dictationBy: session.dictationBy || {}, shadowed: session.shadowed || [], talks: session.talks || [], rounds: session.rounds || [], corrected: session.corrected || [], own: session.own || [], listen: session.listen || null, size: count(), accuracy: accuracy(session), updatedAt: new Date().toISOString() };
  let found = false; allSessions = allSessions.map((s) => { if (s.date === TODAY) { found = true; return body; } return s; }); if (!found) allSessions.push(body);
  save("sessions", TODAY, body);
}
function saveWord(w) { if (!troub[w]) return; save("words", docId(w), troub[w]); }

// ---------- word rows (fix list + difficult words) ----------
function wordRow(t) {
  const row = el("div", "wordrow"), head = el("div", "wordhead");
  head.appendChild(el("span", "vword", t.word));
  if (t.coach && t.coach.ipa) head.appendChild(el("span", "ipa", t.coach.ipa));
  if (t.heardAs) head.appendChild(el("span", "chip miss", "heard as “" + t.heardAs + "”"));
  const b1 = el("button", "pill"); listenButton(b1, t.word, 0.8);
  const b2 = el("button", "primary pill"); setButton(b2, "mic", "Say it");
  const live = el("div", "live");
  b2.onclick = () => {
    // The take stops by itself: right after the word is heard, or after a few seconds with nothing said.
    toggleRec({ key: "w" + t.word, btn: b2, live, target: [t.word], quiet: 5000, short: true, done: (text) => {
      const ok = words(text).indexOf(t.word) >= 0;
      const first = ok && !(session.fixed || []).includes(t.word);
      if (ok) { t.hits = (t.hits || 0) + 1; saveWord(t.word); }
      if (first) { session.fixed = (session.fixed || []).concat(t.word); saveSession(); }
      live.textContent = ok ? "Understood: “" + t.word + "”. Well done." : "Heard “" + text + "”. Listen again and retry.";
      renderProgress(); renderPlan();
      if (first) renderGame({ anchor: b2, tune: "perfect" });
    } });
  };
  const acts = el("div", "word-actions"); acts.append(b1, b2);
  head.appendChild(acts); row.append(head, live);
  const c = t.coach;
  if (c) {
    if (c.say) row.appendChild(el("p", "small", "Suena como: " + c.say));
    if (c.tip) row.appendChild(el("p", "small", c.tip));
    if (c.pair) { const pr = el("div", "row small"); pr.appendChild(el("span", "hint", "Compare:")); String(c.pair).split(/\s*\/\s*/).forEach((w) => { const b = el("button", "", w); b.onclick = () => say(w, 0.8); pr.appendChild(b); }); row.appendChild(pr); }
    if (c.examples && c.examples.length) {
      const ul = el("ul", "plain");
      c.examples.forEach((x, i) => {
        const li = el("li", "ex", x); li.style.cursor = "pointer"; li.title = "Tap to listen"; li.onclick = () => say(x, 0.9);
        const tr = (c.examplesEs || [])[i]; if (tr) li.appendChild(es("span", "ex-es", tr));
        ul.appendChild(li);
      });
      row.appendChild(ul);
    }
  }
  return row;
}
function renderFix() {
  const list = $("fix-list"); list.textContent = "";
  const ws = session.missed.filter((w) => troub[w]);
  $("fix-empty").hidden = ws.length > 0;
  ws.forEach((w) => list.appendChild(wordRow(troub[w])));
  const need = ws.filter((w) => !troub[w].coach);
  if (!coaching) { // while its request runs, the button stays off with its progress label
    $("coach-btn").disabled = !sample || need.length === 0;
    $("coach-btn").textContent = need.length ? "Coach me on these words" : (ws.length ? "Coaching ready" : "Coach me on these words");
  }
  $("coach-need").hidden = !!sample || ws.length === 0;
  renderPlan();
}
let coaching = false, feedbacking = false; // a Claude request for coaching / speaking feedback is running
function coach() {
  const need = session.missed.filter((w) => troub[w] && !troub[w].coach).slice(0, 15);
  if (!sample || !need.length || coaching) return;
  coaching = true;
  const btn = $("coach-btn"); btn.disabled = true; btn.textContent = "Thinking…";
  const info = need.map((w) => w + (troub[w].heardAs ? " (speech recognition heard: " + troub[w].heardAs + ")" : "")).join("; ");
  const prompt = "You are a native English pronunciation coach for a Spanish-speaking adult (Latin American Spanish) working toward C1/C2 speaking. " +
    "The learner read a text aloud and speech recognition did not understand these words: " + info + ".\n" +
    "Reply with only a JSON object whose keys are exactly those words (lowercase). Each value is an object with: " +
    '"ipa" (General American IPA between slashes), ' +
    '"say" (a respelling a Spanish speaker can read aloud, stressed syllable in CAPITALS, e.g. "i-LU-siv"), ' +
    '"tip" (2 short sentences IN SPANISH: the mistake Spanish speakers usually make with this word and what to do with mouth, stress or rhythm to fix it; use what was heard as a clue), ' +
    '"pair" (two English words separated by " / " that contrast the difficult sound, e.g. "ship / sheep"), ' +
    '"examples" (array of 3 natural English sentences, C1 level, each using the word), ' +
    '"examplesEs" (array with the Latin American Spanish translation of each example, same order).\n' +
    'Example: {"focus":{"ipa":"/ˈfoʊkəs/","say":"FOU-kes","tip":"...","pair":"folk / fork","examples":["...","...","..."]}}';
  sample.askJSON(prompt, { effort: "low", skills: ["pronunciation"], onText: () => { if (btn.textContent === "Thinking…") btn.textContent = "Writing tips…"; } }).then((out) => {
    need.forEach((w) => { const c = out && out[w]; if (c && typeof c === "object") { troub[w].coach = { ipa: String(c.ipa || ""), say: String(c.say || ""), tip: String(c.tip || ""), pair: String(c.pair || ""), examples: Array.isArray(c.examples) ? c.examples.slice(0, 3).map(String) : [], examplesEs: Array.isArray(c.examplesEs) ? c.examplesEs.slice(0, 3).map(String) : [] }; saveWord(w); } });
    coaching = false;
    renderFix(); renderHard(); renderProgress();
  }).catch((e) => {
    coaching = false;
    btn.textContent = "Coach me on these words"; btn.disabled = false;
    status(aiError(e, "The coaching"));
  });
}

// ---------- focus, vocab, drills ----------
function renderFocus() {
  const f = lesson.focus; $("focus-card").hidden = !f; if (!f) return;
  $("focus-title").textContent = f.title || ""; $("focus-tip").textContent = f.tip || "";
  const g = $("focus-items"); g.textContent = "";
  (f.items || []).forEach((it) => { const c = el("div", "vcard"); c.appendChild(el("div", "vword", it.text)); if (it.note) c.appendChild(el("div", "ipa", it.note)); const b = el("button", "pill"); listenButton(b, it.text, 0.8); c.appendChild(b); g.appendChild(c); });
}
function vocabCard(v, withGrade) {
  const c = el("div", "vcard");
  const head = c.appendChild(el("div", "vword", v.word)), icon = iconOf(v);
  if (icon) { const i = el("span", "vicon", icon); i.setAttribute("aria-hidden", "true"); head.prepend(i); }
  const meta = [v.ipa, v.say].filter(Boolean).join("  ·  "); if (meta) c.appendChild(el("div", "ipa", meta));
  const body = el("div"); body.style.display = "flex"; body.style.flexDirection = "column"; body.style.gap = "6px";
  if (v.level || v.pos) body.appendChild(el("div", "row", "")).appendChild(el("span", "chip mark", [v.level, v.pos].filter(Boolean).join(" · ")));
  if (v.meaning) body.appendChild(el("div", "small", v.meaning));
  if (v.es) body.appendChild(es("div", "small", v.es));
  if (v.noteEs) body.appendChild(es("div", "small", v.noteEs));
  if (v.example) body.appendChild(el("div", "ex small", v.example));
  if (v.exampleEs) body.appendChild(es("div", "small hint", v.exampleEs));
  const ctl = el("div", "row");
  const b = el("button", "pill"); listenButton(b, v.word + ". " + (v.example || ""), 0.9); ctl.appendChild(b);
  if (sample) { const q = el("button", "pill quiet v-ask"); setButton(q, "ask", "Ask"); q.title = "Ask Claude how to use this word"; q.onclick = () => askAbout(wordQuestion(v.word)); body.appendChild(el("div", "row")).appendChild(q); }
  if (withGrade) {
    body.hidden = true;
    const show = el("button", "primary", "Show meaning"); ctl.appendChild(show);
    show.onclick = () => {
      body.hidden = false; show.remove();
      const again = el("button", "", "Again tomorrow"), got = el("button", "primary", "I knew it");
      again.onclick = () => gradeVocab(v, false); got.onclick = () => gradeVocab(v, true);
      ctl.append(again, got);
    };
  }
  c.append(body, ctl); return c;
}
function renderVocab() {
  const g = $("vocab"); g.textContent = ""; (lesson.vocab || []).forEach((v) => g.appendChild(vocabCard(v, false)));
}
function seedVocab() {
  if (!lessonIsToday && lesson.source !== "bundled") return;
  (lesson.vocab || []).forEach((v) => {
    const id = docId(v.word); if (vocabDocs[id]) return;
    const body = { word: String(v.word), ipa: String(v.ipa || ""), say: String(v.say || ""), meaning: String(v.meaning || ""), es: String(v.es || ""), example: String(v.example || ""), noteEs: String(v.noteEs || ""), exampleEs: String(v.exampleEs || ""), icon: iconOf(v), level: String(v.level || ""), pos: String(v.pos || ""), added: TODAY, due: addDays(TODAY, 1), step: 0 };
    vocabDocs[id] = body; save("vocab", id, body, { stamp: 1 }); // a blank card: any synced copy with progress wins
  });
}
function gradeVocab(v, knew) {
  const id = docId(v.word); let d = vocabDocs[id]; if (!d) return;
  d = vocabDocs[id] = Object.assign({}, d, nextReview(d.step, knew, TODAY), { lastReview: TODAY });
  save("vocab", id, d);
  const first = !(session.reviews || []).includes(id);
  if (first) { session.reviews = (session.reviews || []).concat(id); saveSession(); }
  const anchor = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".vcard") : null;
  renderDue(); renderProgress();
  if (first) renderGame({ anchor: anchor && anchor.isConnected ? anchor : $("due-chip"), tune: knew ? "ok" : "tap" });
}
function renderDrills() {
  const box = $("drills"); box.textContent = "";
  (lesson.drills || []).forEach((d, i) => {
    const row = el("div", "drill"); row.appendChild(el("div", "q", (i + 1) + ". " + d.prompt));
    // The answer disables its buttons, which drops the keyboard focus: it moves to the note, which then says right or not.
    const opts = el("div", "row"), note = el("div", "small hint");
    note.tabIndex = -1;
    (d.options || []).forEach((o) => {
      const b = el("button", "opt", o);
      b.onclick = () => { session.drills[i] = o; saveSession(); paint(); updateDrillChip(); Array.from(opts.children).forEach((x) => { if (x === b || x.classList.contains("right")) x.classList.add("just"); }); note.focus({ preventScroll: true }); renderGame({ anchor: b, tune: o === d.answer ? "perfect" : "tap" }); };
      opts.appendChild(b);
    });
    function paint() {
      const picked = session.drills[i]; if (picked == null) return;
      Array.from(opts.children).forEach((b) => { b.disabled = true; if (b.textContent === d.answer) b.classList.add("right"); else if (b.textContent === picked) b.classList.add("wrong"); });
      note.textContent = (picked === d.answer ? "Correct. " : "Not quite. ") + (d.why || "");
      note.className = "small hint answer " + (picked === d.answer ? "good" : "miss");
      if (d.whyEs) note.appendChild(es("div", "", d.whyEs));
    }
    row.append(opts, note); box.appendChild(row); paint();
  });
  updateDrillChip();
}
function updateDrillChip() {
  const ds = lesson.drills || []; let done = 0, ok = 0;
  ds.forEach((d, i) => { if (session.drills[i] != null) { done++; if (session.drills[i] === d.answer) ok++; } });
  $("drill-chip").textContent = !done ? ds.length + " questions" : done < ds.length ? done + "/" + ds.length + " answered" : ok + "/" + ds.length + " correct";
  $("drill-chip").className = "chip" + (done === ds.length && ds.length ? (ok === ds.length ? " good" : " mark") : "");
  renderPlan();
}

// ---------- speak freely ----------
function wireSpeak() {
  const btn = $("speak-rec");
  btn.classList.add("pill"); setButton(btn, "mic", "Start speaking");
  $("speak-fb").classList.add("pill");
  // The take ends by itself after a pause of 5 s (8 s with the Long pause setting, the default): room to think
  // mid-answer. With nothing said it closes after 12 s (about 19 s with Long).
  btn.onclick = () => toggleRec({ key: "speak", btn, live: $("speak-live"), free: 5000, quiet: 12000, done: (t) => { session.speak = ((session.speak || "") + " " + t).trim(); $("speak-text").textContent = session.speak; updateAIButtons(); saveSession(); renderPlan(); renderGame({ anchor: btn, tune: "perfect" }); } });
  $("speak-fb").onclick = () => {
    if (!sample || !session.speak || feedbacking) return;
    feedbacking = true;
    const out = $("speak-feedback"), b = $("speak-fb"); out.hidden = false; out.textContent = "Thinking…"; b.disabled = true;
    const prompt = "You are a native English teacher giving feedback to a Spanish-speaking adult aiming at C1/C2 speaking. " +
      "The question was: \"" + $("speak-prompt").textContent + "\"\nThis is a speech-recognition transcript of the learner's spoken answer (ignore missing punctuation):\n\"" + session.speak + "\"\n\n" +
      "Write plain text, no markdown, at most 200 words, in this order:\n" +
      "1) One sentence on what they did well.\n" +
      "2) Corrections: up to 4 lines, each as: what they said -> a natural correction (brief reason in Spanish). Watch articles, third-person -s, tenses, prepositions and word order.\n" +
      "3) Upgrade: 2 phrases they used, each rewritten with a C1/C2 word or idiom.\n" +
      "4) One sentence for them to repeat aloud now.\n" +
      "5) One line in Spanish starting with \"Consejo:\" with the single most useful tip for next time, with a short English example.\n" +
      "Then, on a new line, write " + FIXES_MARK + " followed by a JSON array with the same corrections as objects {\"said\",\"fix\",\"why\"} (why in Spanish), or [] if there are none.";
    // The corrections after the marker go to the mistake notebook (Review); the marker itself is never shown.
    sample.ask(prompt, { effort: "low", skills: ["grammar", "vocabulary"], onText: (u) => { out.textContent = visibleFeedback(u.text); } })
      .then((full) => {
        feedbacking = false; b.disabled = false;
        const fb = splitFeedback(full);
        out.textContent = fb.shown;
        const n = noteMistakesFor(fb.fixes, "speak");
        if (n) out.appendChild(el("p", "fb-saved small", (n === 1 ? "1 correction was added to your mistake notebook. Practice it in Review." : n + " corrections were added to your mistake notebook. Practice them in Review.")));
      })
      .catch((e) => { feedbacking = false; out.textContent = aiError(e, "The feedback"); b.disabled = false; });
  };
}
function updateAIButtons() {
  $("speak-fb").disabled = !sample || !session.speak || feedbacking;
  $("speak-need").hidden = !!sample;
  renderFix();
  storyButtons();
}
// The buttons beside the story: write the day's story, read another one, back to the day's story.
function storyButtons() {
  $("make-lesson").hidden = !(sample && !haveToday);
  const n = count(), done = n > 0 && Object.keys(session.reads).length >= n;
  $("more-story").hidden = !(sample && haveToday && (done || making === "extra"));
  $("done-more").hidden = !(sample && haveToday);
  $("back-today").hidden = !(haveToday && lessonKey(lesson) !== TODAY);
}

// ---------- rewards: XP, the daily goal, levels, streaks and badges ----------
// Worked out from the saved sessions each time (see core/game.js), so they sync with them.
function goal() { const g = +getSetting("dailyGoal", DEFAULT_GOAL); return GOALS.some((x) => x.xp === g) ? g : DEFAULT_GOAL; }
// Tells two stories apart even when they share a date (two devices can each write today's story).
function storySig(L) { return L && Array.isArray(L.sentences) ? audioKey(L.sentences.join(" ")) : ""; }
// A fresh session for a new story that keeps what the day already earned: the XP of the story read before
// and its listening answers (as bonus), quests claimed, the chest, the games, conversations, reviews and fixed words.
function dayCarried(prev, prevLesson) {
  return Object.assign(newSession(), { fixed: prev.fixed || [], reviews: prev.reviews || [], claimed: prev.claimed || [], chest: !!prev.chest,
    combo: prev.combo || 0, sprint: Object.assign({ xp: 0, best: 0, plays: 0, right: 0 }, prev.sprint), sprintBy: prev.sprintBy || {},
    dictation: Object.assign({ xp: 0, best: 0, plays: 0, right: 0 }, prev.dictation), dictationBy: prev.dictationBy || {}, shadowed: prev.shadowed || [], talks: prev.talks || [], rounds: prev.rounds || [], corrected: prev.corrected || [], own: prev.own || [], bonus: (Number(prev.bonus) || 0) + storyXp(prev, prevLesson) + (Number(prev.listen && prev.listen.right) || 0) * XP.listen }); // listening answers belong to the old story: their XP stays as bonus
}
function lessonOf(id) { return (lesson && lessonKey(lesson) === id) ? lesson : store.get("lessons", id) || undefined; }
const shortDay = (d) => new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
// Opens another story on Today: an earlier one from Your stories, or the day's story again. The story left
// behind keeps its results (see core/stories.js) and the day keeps every XP it earned.
function openStory(key) {
  const L = lessonOf(key);
  if (!L || !Array.isArray(L.sentences) || !L.sentences.length) return;
  location.hash = "#today";
  if (key !== lessonKey(lesson)) {
    if (rec) stopRec("cancel");
    stopAudio();
    const before = lesson, prev = session;
    lesson = L; lessonIsToday = L.date === TODAY;
    session = switchStory(prev, before, L, dayCarried(prev, before), storySig);
    session.picked = key !== TODAY;
    saveSession(); combo = 0; showCombo();
    renderLesson(); seedVocab(); renderDue(); renderProgress(); renderGame({ silent: true });
  }
  setTimeout(() => goToCard("story-card"), 60);
}
function gameStats() { return statsOf(allSessions, lessonOf, troub, vocabDocs, TODAY, goal()); }
// Brings the sentence to read into view and makes the Read button wave; the learner presses it.
function goToReader() {
  const first = (lesson.sentences || []).findIndex((_, i) => !session.reads[i]);
  select(first < 0 ? active : first, { scroll: false });
  const li = items()[active];
  if (li) li.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  const b = $("r-read"); b.classList.remove("nudge"); void b.offsetWidth; b.classList.add("nudge");
  setTimeout(() => b.focus({ preventScroll: true }), 450);
}




// ---------- review + progress ----------
function dueList() { return Object.values(vocabDocs).filter((d) => d.due && d.due <= TODAY).sort((a, b) => (a.due < b.due ? -1 : 1)); }
function renderDue() {
  const due = dueList(), g = $("due-list"); g.textContent = "";
  $("due-chip").textContent = due.length + " due"; $("due-empty").hidden = due.length > 0;
  due.slice(0, 12).forEach((d) => g.appendChild(vocabCard(d, true)));
}
function hardList() { return Object.values(troub).filter((t) => (t.misses || 0) > (t.hits || 0)).sort((a, b) => (b.misses - (b.hits || 0)) - (a.misses - (a.hits || 0))); }
function renderHard() {
  const list = hardList().slice(0, 12), box = $("hard-list"); box.textContent = ""; $("hard-empty").hidden = list.length > 0;
  list.forEach((t) => box.appendChild(wordRow(t)));
}
// The streak counts days with any XP (the rule the flame, the goal bar and "Today counts" use), and days
// with a sentence read, so history saved by older versions keeps its streak.
function streak() {
  const xp = gameStats().xpByDay, days = new Set(Object.keys(xp).filter((d) => xp[d] > 0));
  allSessions.forEach((s) => { if (s.accuracy != null) days.add(s.date); });
  return streakOf([...days], TODAY);
}


// ---------- story pictures (their own request) ----------
const SCENES_SPEC = '"scenes": array of 3 illustrations of key moments, each {"at" (index of the sentence it illustrates, starting at 0; use 0 for the first one),"svg" (one complete <svg> element with xmlns and viewBox="0 0 320 180": a simple flat illustration with its own full background, solid colors and basic shapes, no text, no external images, no scripts, no CSS; bring it to life with one to three gentle looping SMIL animations (<animate> or <animateTransform> with repeatCount="indefinite", 2 to 8 s each), such as a drifting cloud, a blinking light, a turning clock hand or steam rising; under 3500 characters),"caption" (short English caption),"captionEs" (its Spanish translation)}';
function askScenes(title, sentences) {
  const prompt = "Draw the illustrations for this short English story" + (title ? ', "' + title + '"' : "") + ". Its sentences, numbered from 0:\n" +
    sentences.map((t, i) => i + ": " + t).join("\n") + "\n\nReply with only a JSON object with one field:\n" + SCENES_SPEC;
  return sample.askJSON(prompt, { effort: "medium" });
}
// While the pictures are on their way, the cover shows a placeholder; each drawing then slides into
// place without redrawing the story, so a sentence being read is not interrupted.
let drawingFor = "";
function finishScenes(L, pics) {
  if (!pics || drawingFor === lessonKey(L)) return;
  drawingFor = lessonKey(L);
  sceneWait(L, true);
  pics.then((out) => {
    L.scenes = out && Array.isArray(out.scenes) ? out.scenes : [];
    delete L.scenesPending;
    save("lessons", lessonKey(L), L);
    sceneWait(L, false);
    // The story on screen may be a fresh copy of L (a sync or an import reloads it): give it the pictures.
    if (lesson && lessonKey(lesson) === lessonKey(L)) { if (lesson !== L) { lesson.scenes = L.scenes; delete lesson.scenesPending; } insertScenes(); }
    renderShelf();
  }).catch(() => {
    sceneWait(L, false); // the story works without pictures; they are asked for again next time the app opens
  }).finally(() => { if (drawingFor === lessonKey(L)) drawingFor = ""; });
}
function sceneWait(L, on) {
  if (!lesson || lessonKey(lesson) !== lessonKey(L)) return;
  const cover = $("story-cover");
  if (on) {
    cover.textContent = ""; cover.hidden = false;
    const f = el("figure", "scene drawing"), fr = el("div", "frame");
    fr.appendChild(el("span", "", "Drawing the pictures…")); f.appendChild(fr); cover.appendChild(f);
  } else if (cover.querySelector(".scene.drawing")) { cover.textContent = ""; cover.hidden = true; }
}
function insertScenes() {
  const scenes = scenesOf(lesson), cover = $("story-cover");
  if (scenes[0]) { cover.textContent = ""; const f = sceneFigure(scenes[0]); f.classList.add("scene-in"); cover.appendChild(f); cover.hidden = false; }
  document.querySelectorAll("#sentences .sent").forEach((li) => {
    const idx = Number(li.dataset.idx);
    if (idx && scenes[idx] && !li.querySelector(".scene")) { const f = sceneFigure(scenes[idx]); f.classList.add("scene-in"); li.insertBefore(f, li.firstChild); }
  });
}

// ---------- lesson creation (asks Claude) ----------
let making = false;
// extra: another story after the day's one ("Read another story"); it is saved under its own key (date-2…).
function makeLesson(extra) {
  if (!sample || making) return;
  extra = extra === true && haveToday;
  making = extra ? "extra" : "day";
  const idle = extra ? "Read another story" : "Create today's story";
  if (extra) { location.hash = "#today"; goToCard("story-card"); }
  const b = $(extra ? "more-story" : "make-lesson"); b.hidden = false; b.disabled = true; b.textContent = "Writing your story…";
  status(extra ? "Claude is writing another story. This can take up to a minute." : "Claude is writing today's story. This can take up to a minute.");
  adaptBeforeStory(); // automatic difficulty: may move one step after the last finished stories
  const lv = levelPrompt(storyLevel()), fixes = openFixes();
  const hard = hardList().slice(0, 8).map((t) => t.word).join(", ") || "none yet";
  const recent = store.all("lessons").sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 7).map((l) => l.title).filter(Boolean).join("; ") || "none";
  const prompt = "Create today's English lesson for a Spanish-speaking senior QA engineer practising reading aloud. Level: " + lv.prose + ". " +
    "Topic: a true, surprising and recent story from technology, science or innovation news. Today is " + TODAY + ": first search the web for news from the last few days and pick one item a curious adult would want to tell a friend about, such as a breakthrough, a strange discovery, a clever invention, a bold experiment or an unexpected tech mishap, preferably with a human angle. " +
    "Tell it as a gripping story: a hook in the first sentence, a question or some tension in the middle, and a payoff or twist at the end. Stay true to what you found: do not invent numbers, names or quotes. When it fits, link it to the learner's world of software testing and quality. If you cannot search, use a surprising true fact you are sure of and leave out the news field." +
    (currentHoliday() ? " Season: " + currentHoliday().story + "." : "") + " Pick a subject unlike these recent titles: " + recent + ". Reuse some of the learner's difficult words if natural: " + hard + ". No digits, write numbers as words. American spelling." +
    (fixes.length ? " Where it fits naturally, use these correct forms the learner is practicing: " + fixes.join("; ") + "." : "") + "\n" +
    "Reply with only a JSON object with these fields:\n" +
    '"title": string (catchy, like a good headline); "level": "' + lv.label + '"; "topic": string;\n' +
    '"news": {"title" (headline of the article the story is based on),"url" (its address exactly as found),"site" (the publication)};\n' +
    '"sentences": array of ' + lv.count + ' sentences forming one story (' + lv.len + ' words each);\n' +
    '"sentencesEs": array with a natural Latin American Spanish translation of each sentence, same order;\n' +
    '"vocab": array of ' + lv.rare + ' objects {"word","inStory" (exact form used in the story),"ipa" (General American, between slashes),"say" (respelling for Spanish speakers, stressed syllable in CAPITALS),"pos","level" ("C1" or "C2"),"meaning" (short English definition),"es" (Spanish translation),"noteEs" (1 or 2 short sentences IN SPANISH on how the word is used: nuance, typical collocations, false friends or a pronunciation trap),"example" (a new sentence),"exampleEs" (its Spanish translation),"icon" (one emoji that pictures the word)};\n' +
    '"hard": array of 5 or 6 other words from the story (not in vocab) that Spanish speakers often mispronounce, such as silent letters, -ed endings, th, schwa or stress traps, each {"word" (exact form used in the story),"ipa" (General American, between slashes),"say" (respelling for Spanish speakers, stressed syllable in CAPITALS)};\n' +
    '"focus": {"title" (one pronunciation point present in the story),"tip" (2 sentences in Spanish),"items": array of 5 to 7 {"text" (word or minimal pair from the story),"note" (IPA and a 3 to 6 word cue)}};\n' +
    '"drills": array of 4 {"prompt" (sentence with ____ for one vocab word),"options" (4 strings),"answer" (one of the options),"why" (one short sentence),"whyEs" (one or two sentences IN SPANISH explaining the answer and why the other options do not fit)};\n' +
    '"speak": one open question related to the story;\n' +
    '"speakHelpEs": IN SPANISH, one sentence on how to structure the answer plus 3 useful English phrases, each followed by its Spanish meaning in parentheses;\n' +
    LISTEN_SPEC + ".";
  // The story streams in field order; the button says which part Claude is on, so the wait never looks stuck.
  const steps = [["sentences", "Writing the story…"], ["vocab", "Picking the words…"], ["focus", "Adding the exercises…"]];
  // The pictures are a second request. It starts as soon as the story's sentences have streamed in,
  // so Claude draws while it writes the rest, and the story shows up without waiting for the drawings.
  let pics = null;
  const startPics = (title, sentences) => { if (!pics) { pics = askScenes(title, sentences); pics.catch(() => {}); } };
  const onText = (u) => {
    if (!pics) {
      const m = /"sentences"\s*:\s*(\[[\s\S]*?\])\s*,\s*"sentencesEs"/.exec(u.text);
      if (m) { try { const ss = JSON.parse(m[1]); const t = /"title"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(u.text); if (Array.isArray(ss) && ss.length) startPics(t ? JSON.parse(t[1]) : "", ss); } catch (e) { /* not complete yet */ } }
    }
    let label = "Writing your story…";
    for (const [k, t] of steps) if (u.text.indexOf('"' + k + '"') >= 0) label = t;
    if (b.textContent !== label) b.textContent = label;
  };
  let found = [];
  const onSearch = () => { if (b.textContent !== "Reading today's news…") b.textContent = "Reading today's news…"; };
  sample.askJSON(prompt, { effort: "medium", search: true, skills: ["vocabulary", "pronunciation", "workplace"], onText, onSearch, onSources: (s) => { found = s; } }).then((L) => {
    if (!L || !Array.isArray(L.sentences) || !L.sentences.length) throw { code: "invalid_json" };
    L.news = newsOf(L.news, found);
    const before = lesson, prev = session;
    L.date = TODAY; L.source = "app";
    if (extra) L.id = extraKey(TODAY, store.all("lessons").map(lessonKey));
    lesson = L; lessonIsToday = true; haveToday = true; status("");
    delete L.scenes; L.scenesPending = true;
    save("lessons", lessonKey(L), L);
    session = switchStory(prev, before, L, dayCarried(prev, before), storySig);
    session.picked = extra;
    saveSession(); combo = 0; showCombo(); // a run of good sentences does not carry over to another story
    renderLesson(); seedVocab(); renderDue(); renderProgress();
    startPics(L.title, L.sentences);
    finishScenes(L, pics);
  }).catch((e) => {
    status(aiError(e, "Today's story"));
  }).finally(() => {
    making = false; b.disabled = false; b.textContent = idle; updateAIButtons();
  });
}

// ---------- settings ----------
// What Claude is told about the learner with every request that uses skills (core/skills.js).
function learnerNow() {
  const n = storyLevel();
  return learnerProfile({
    level: levelInfo(n).name + " (" + levelInfo(n).label + ")",
    mistakes: allMistakes().filter((m) => !m.retired).sort((a, b) => (a.added < b.added ? 1 : -1)),
    hardWords: hardList().map((t) => t.word),
    sounds: soundStats(allSessions, lessonOf, TODAY, 6).filter((s) => s.said >= 10),
  });
}
function refreshAI() {
  sample = createAI(getSetting("apiKey", ""), getSetting("model", DEFAULT_MODEL), { profile: learnerNow });
  if (sample) (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => warmUp());
}


// ---------- a new day ----------
// The Mac app and a browser tab can stay open overnight. When the date changes, today's practice must
// count for the new day: a new session, that day's story, its holiday look and its reviews. During a take,
// a reading or a Sound Sprint round it waits until they end.
function showDate() { $("today-date").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); }
function checkDay() {
  if (!booted || dateKey(new Date()) === TODAY) return;
  if (rec || flow || sp || dz || talk) { setTimeout(checkDay, 15000); return; }
  TODAY = dateKey(new Date());
  showDate(); dressUp(); redrawBuddy();
  combo = 0; showCombo();
  applyBundled().then(() => { loadFromStore(); syncReminder(); });
}

// ---------- routing ----------
const TABS = ["today", "play", "review", "progress", "settings"];
function route() {
  let h = (location.hash || "#today").slice(1); if (TABS.indexOf(h) < 0) h = "today";
  // A new tab opens at its top, not at the scroll position of the tab left behind.
  const changed = !$("view-" + h).classList.contains("on");
  if (changed) { cancelResults(); closeResults(); if (rec && rec.key === "sprint") stopRec("cancel"); }
  if (h === "play" && !sp && $("sp-end").hidden) showLobby();
  TABS.forEach((t) => $("view-" + t).classList.toggle("on", t === h));
  if (changed && booted) window.scrollTo(0, 0);
  document.querySelectorAll("nav.tabs a").forEach((a) => { if (a.dataset.tab === h) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  if (h !== "today") { if (rec) stopRec("cancel"); endFlow(); }
  if (h === "settings") { renderSettings(); renderSync(); }
  if (h === "review") { renderHard(); renderPhrases(); renderMistakes(); renderAsk(); }
  if (h === "progress") { renderInsights(); renderWeekly(); }
  if (h === "play" && !dz) showDictLobby();
  if (h === "play") { if (!talk) showTalkLobby(); else renderTalkLobby(); renderListen(); renderOwn(); renderHands(); }
  if (h !== "play" && changed) stopListen();
  if (statusKey === "nokey") $("status").hidden = h === "settings";
}

// ---------- load ----------
// Stories written outside the app (src/lessons/bundled/<date>.json) are saved once, the first time
// a version that carries them opens. A different story that was already read on that date is left
// alone, so the results saved for it still match its sentences. A file with a higher "rev" is an
// update (for example, illustrations added): it only replaces the same story, never another one.
// Only their keys ship in the first download (virtual:bundled-keys, see vite.config.js); a story itself is
// loaded the first time it has to be saved, so opening the app does not wait for every bundled story.
const BUNDLED = import.meta.glob("./lessons/bundled/*.json", { import: "default" });
function bundledKey(L) { return L.date + (L.rev ? "@" + L.rev : ""); }
async function applyBundled() {
  if (window.__noBundled) return; // the drills start from an empty profile
  const done = getSetting("bundledApplied", []);
  const paths = Object.keys(BUNDLED).filter((p) => BUNDLED_KEYS[p] && !done.includes(BUNDLED_KEYS[p]));
  if (!paths.length) return;
  let fresh;
  try { fresh = (await Promise.all(paths.map((p) => BUNDLED[p]()))).filter((L) => L && L.date); }
  catch (e) { return; } // offline before they were ever loaded: they are tried again next time
  if (!fresh.length) return;
  const sessions = store.all("sessions");
  fresh.forEach((L) => {
    const mine = store.get("lessons", L.date);
    const same = !!mine && JSON.stringify(mine.sentences) === JSON.stringify(L.sentences);
    const update = done.some((k) => k.split("@")[0] === L.date);
    const read = sessions.some((s) => s.lesson === L.date && Object.keys(s.reads || {}).length);
    if (update ? same : (same || !read)) save("lessons", L.date, L);
  });
  setSettings({ bundledApplied: done.concat(fresh.map(bundledKey)) });
}

function loadFromStore() {
  allSessions = store.all("sessions");
  troub = {}; store.all("words").forEach((t) => { if (t.word) troub[t.word] = t; });
  vocabDocs = {}; store.all("vocab").forEach((v) => { if (v.word) vocabDocs[docId(v.word)] = v; });
  const todays = store.get("lessons", TODAY);
  haveToday = !!todays;
  // Stories bundled ahead of time (the rest of the week) wait for their day.
  const latest = store.all("lessons").filter((l) => !(l.date > TODAY)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const mine = allSessions.find((s) => s.date === TODAY);
  // A story the learner chose today (an extra one, or an earlier one opened again) stays on screen.
  const picked = mine && mine.picked && mine.lesson ? store.get("lessons", mine.lesson) : null;
  if (picked && Array.isArray(picked.sentences)) lesson = picked;
  else if (todays) lesson = todays;
  else if (latest) lesson = latest;
  else lesson = JSON.parse(JSON.stringify(STARTER));
  lessonIsToday = lesson.date === TODAY;
  session = !mine ? newSession()
    : (mine.lesson === lessonKey(lesson) && (!mine.sig || mine.sig === storySig(lesson)))
      ? { date: TODAY, reads: mine.reads || {}, missed: mine.missed || [], drills: mine.drills || {}, speak: mine.speak || "", fixed: mine.fixed || [], reviews: mine.reviews || [], bonus: mine.bonus || 0, claimed: mine.claimed || [], chest: !!mine.chest, combo: mine.combo || 0, sprint: Object.assign({ xp: 0, best: 0, plays: 0, right: 0 }, mine.sprint), sprintBy: mine.sprintBy || {},
        dictation: Object.assign({ xp: 0, best: 0, plays: 0, right: 0 }, mine.dictation), dictationBy: mine.dictationBy || {}, shadowed: mine.shadowed || [], talks: mine.talks || [], rounds: mine.rounds || [], corrected: mine.corrected || [], own: mine.own || [], listen: mine.listen || null, past: mine.past || [], picked: !!mine.picked }
      : switchStory(mine, lessonOf(mine.lesson), lesson, dayCarried(mine, lessonOf(mine.lesson)), storySig); // today's reads were on another story: keep what the day earned
  loadPhrases(); loadMistakes();
  renderLesson(); seedVocab(); renderDue(); renderHard(); renderPhrases(); renderProgress();
  renderGame({ silent: true });
  if (lessonIsToday && lesson.scenesPending && sample && Array.isArray(lesson.sentences)) {
    // Ask for the pictures once: a reload while they are being drawn only shows the placeholder again.
    if (drawingFor === lessonKey(lesson)) sceneWait(lesson, true);
    else finishScenes(lesson, askScenes(lesson.title, lesson.sentences));
  }
  if (!haveToday) {
    if (sample && getSetting("autoLesson", true)) makeLesson();
    else if (sample) status("Today's story is not ready yet. This is the latest one. You can create today's story now.", { key: "notready-" + TODAY });
    else status("Add your Anthropic API key to get a new story every day. Until then, practice with this one.", { key: "nokey", action: { label: "Open Settings", href: "#settings" } });
  }
}


async function init() {
  window.addEventListener("hashchange", route);
  showDate();
  $("coach-btn").onclick = coach;
  $("make-lesson").onclick = makeLesson;
  $("more-story").onclick = $("done-more").onclick = () => makeLesson(true);
  $("back-today").onclick = () => openStory(TODAY);
  $("done-fix").onclick = () => goToCard("fix-card");
  $("done-again").onclick = () => { endFlow(); readFrom(0); };
  await openStore();
  wireStatus(); wireReader(); wireSpeak(); wireSettings(); wireSync(); wireResults(); wireSprint(); wireDictationGame(); wireTalk(); wireListen(); wireOwn(); wireWeekly(); wireHands(); wireAsk();
  dressUp();
  $("hol-word").onclick = () => { const w = $("hol-en").textContent; if (w) say(w); };
  mountBuddy($("buddy")); setBuddyKind(getSetting("buddyKind", "ravncito")); showBuddy(getSetting("buddy", true));
  $("buddy-btn").setAttribute("aria-label", buddyName() + ", your reading buddy. Tap for a tip.");
  G.unlockAudio(); G.setSounds(getSetting("sounds", true)); G.setQuiet(() => !!rec);
  setVoicePref(voiceSetting());
  $("buddy-btn").onclick = buddyTip;
  refreshAI();
  await initMic();
  // Take in what other devices saved before showing today's story (at most a few seconds).
  if (syncToken()) {
    const first = syncNow();
    first.then(() => {}, (e) => { if (e && (e.code === "bad_token" || e.code === "no_permission")) status("Sync is paused: " + syncMessage(e.code), { key: "syncbad", action: { label: "Open Settings", href: "#settings" } }); });
    await Promise.race([first.catch(() => {}), delay(6000)]);
    first.then(pulledIn, () => {});
  }
  await applyBundled();
  loadFromStore();
  route();
  showFirstSentence();
  startReminder();
  setTimeout(greet, 700);
  booted = true;
  setInterval(checkDay, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkDay(); });
  if (!dict && $("status").hidden) status(micHelp() + " Listening and exercises work here.", { key: "nomic" });

  if (PLATFORM === "web" && "serviceWorker" in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
    // The natural voice needs the page served by the service worker (sw.js isolates it). The first time the
    // worker takes over, reload once right away, before the learner has started anything.
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      let again = false; try { again = sessionStorage.getItem("de:isolate") === "1"; sessionStorage.setItem("de:isolate", "1"); } catch (e) { again = true; }
      if (!window.crossOriginIsolated && voiceSetting() === "natural" && !again && performance.now() < 15000) location.reload();
    });
  }
}
init().catch((e) => { console.error(e); status("The app could not start: " + ((e && e.message) || "error")); });
