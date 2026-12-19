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
import { createDictation, diag, micLog } from "./platform/speech.js";
import { speak, stop as stopSpeech, ttsAvailable, preload, speakProgress } from "./platform/tts.js";
import { mountBuddy, setBuddy, reactBuddy, sayBuddy, showBuddy, buddyState, redrawBuddy } from "./buddy.js";
import { holidayOn, applyHoliday, currentHoliday, holidayColors, holidayGreeting, holidayWord, countdown, nextHoliday, byId, holidaysOf } from "./season.js";
import { COUNTRIES, detectCountry } from "./countries.js";
import { tappedWord, audioKey } from "./core/audiokey.js";
import { ICONS } from "./ui-icons.js";
import { createAI, warmUp, MODELS, DEFAULT_MODEL } from "./platform/ai.js";
import { saveTextFile } from "./platform/files.js";
import { findGist, readGist, createGist, writeGist } from "./platform/gist.js";
import { mergeSides } from "./core/sync.js";
import STARTER from "./lessons/starter.json";
import { norm, words, docId, align, alignPrefix, expectedPhrases as phrasesOf, accuracy as accuracyOf, percent, grade, dateKey, addDays, nextReview, streak as streakOf } from "./core/text.js";
import { readXp, storyXp, statsOf, badgesOf, weekOf, heatmapOf, levelOf, questsOf, starsOf, chestXp, GOALS, DEFAULT_GOAL, XP } from "./core/game.js";
import * as G from "./game-ui.js";
import { pickRound, syllables, saidIt, points, multiplier, wordXp, HEARTS, FAST_MS } from "./core/sprint.js";
import { pauseFactor as factorOf, takeProgress, silenceWait, createVoiceMeter, bestShown } from "./core/take.js";

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
// Explanations and translations in Spanish, marked as such for screen readers and the browser.
function es(tag, cls, text) { const e = el(tag, "es " + (cls || ""), text); e.lang = "es"; return e; }
let TODAY = dateKey(new Date()); // moves to the new day when the app stays open past midnight (see checkDay)
const PLATFORM = Capacitor.getPlatform(); // "web" or "ios" (the Mac app is the iOS build running on Apple Silicon)

// ---------- state ----------
let dict = null, sample = null;
let lesson = null, lessonIsToday = false;
const newSession = () => ({ date: TODAY, reads: {}, missed: [], drills: {}, speak: "", fixed: [], reviews: [], bonus: 0, claimed: [], chest: false, combo: 0, sprint: { xp: 0, best: 0, plays: 0, right: 0 } });
let session = newSession();
let allSessions = [], troub = {}, vocabDocs = {};
let rec = null; // active recording, see startRec()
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
function icon(name) { return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + "</svg>"; }
function setButton(btn, name, label) { btn.innerHTML = icon(name) + (label ? "<span>" + label + "</span>" : ""); }

// ---------- audio out ----------
// While the voice speaks, Ravncito talks and the words of the sentence light up one by one.
let saySeq = 0;
function say(text, rate) {
  // The voice must never play into an open microphone and count as the learner's speech. A reading the
  // take belonged to ends too, so the next Read starts a take instead of only closing the old reading.
  if (rec) { const sentence = isSentenceTake(rec); stopRec("cancel"); if (sentence) endFlow(); }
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
function stopAudio() { stopSpeech(); }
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

// ---------- microphone ----------
function micHelp() {
  if (PLATFORM === "web") return "Reading aloud needs speech recognition: open the app in Google Chrome, or use the Mac app.";
  return "Speech recognition is not available on this device. Check that dictation is enabled in the system settings.";
}
// One recording at a time. o = { key, btn, live, done(text, how), target?, onLive?(text), onEmpty?(),
// onRecState?(state) with state "rec" | "closing" | "idle" }.
// With a target sentence the take stops by itself: right after its last word is heard,
// or after a short silence once the learner has started speaking.
function startRec(o) {
  if (!dict) { status(micHelp(), { key: "nomic" }); return false; }
  if (rec) return false; // the previous take is still closing
  stopAudio();
  rec = Object.assign({ buf: "", interim: "", how: "auto", spoke: false, stopping: false, restarts: 0, okSet: new Set(), bestOk: -1, bestText: "", timers: {}, meter: createVoiceMeter() }, o);
  rec.deadline = Date.now() + (10000 + (o.target ? o.target.length : 0) * 1200) * pauseFactor();
  if (o.onRecState) o.onRecState("rec");
  else { rec.label = o.btn.innerHTML; o.btn.textContent = "Stop"; o.btn.classList.add("rec"); }
  if (o.live) { o.live.textContent = "Listening…"; o.live.classList.remove("idle"); o.live.classList.add("listening"); }
  if (o.target) {
    rec.timers.quiet = setTimeout(() => stopWhenQuiet("quiet"), 10000 * pauseFactor()); // nothing said at all
    rec.timers.max = setTimeout(() => stopRec("auto", "max time for this sentence"), (10000 + o.target.length * 1200) * pauseFactor());
  }
  setBuddy("listen");
  diag("app start take", o.key, o.target ? o.target.join(" ") : "", { pause: getSetting("pause", "long"), expect: getSetting("expectWords", true), handsFree: prefs.handsFree, listenFirst: prefs.listenFirst });
  dict.start({ language: "en", phrases: o.phrases }).catch((e) => finishRec(e && e.code));
  return true;
}
function stopRec(how, why) {
  if (!rec) return;
  const again = rec.stopping; // already closing: only a cancel changes anything, and the recognizer is stopped once
  if (again && how !== "cancel") return;
  rec.how = how; rec.stopping = true;
  diag("app stop take", how, why || "", "heard so far:", heardSoFar());
  // While Apple sends its final text (up to a few seconds) the button says so instead of "Stop".
  if (how !== "cancel") {
    setBuddy("think");
    if (rec.onRecState) rec.onRecState("closing");
    else { rec.btn.textContent = "Checking…"; rec.btn.classList.add("closing"); }
  }
  Object.values(rec.timers).forEach(clearTimeout);
  if (!again) dict.stop().catch(() => {});
}
// How long the microphone waits in silence before closing the take (Settings → Reading).
function pauseFactor() { return factorOf(getSetting("pause", "long")); }
// The sentence and its words, so Apple's recognizer expects them (Settings → Reading).
function expectedPhrases(text) { return getSetting("expectWords", true) ? phrasesOf(text) : []; }
function heardSoFar() { return rec ? (rec.buf + " " + rec.interim).trim() : ""; }
function onHeard() {
  if (!rec) return;
  const text = heardSoFar();
  if (rec.onLive) rec.onLive(text);
  else if (rec.live) rec.live.textContent = text || "Listening…";
  if (!rec.target || !text) return;
  // Apple re-ranks its text when the take ends and sometimes drops or changes a word it had
  // already recognized (most often the last one). Keep every word recognized at any moment.
  const p = takeProgress(rec.target, words(text));
  p.okIdx.forEach((i) => rec.okSet.add(i));
  if (p.okIdx.length >= rec.bestOk) { rec.bestOk = p.okIdx.length; rec.bestText = text; }
  if (rec.stopping) return; // results that arrive while closing only update the text
  if (!rec.spoke) { rec.spoke = true; clearTimeout(rec.timers.quiet); }
  clearTimeout(rec.timers.silence);
  const wait = silenceWait(p.finished, p.coverage, pauseFactor());
  diag("app heard", text, { finished: p.finished, coverage: +p.coverage.toFixed(2), wait });
  rec.timers.silence = setTimeout(() => stopWhenQuiet("silence"), wait);
}
// Apple's text can arrive seconds late (its recognizer runs on Apple's servers), so a pause
// in the text is not proof of silence. In the Mac app the microphone level decides: the take
// closes only once the learner's voice has really been quiet for a moment.
function onLevel(level) {
  if (!rec || rec.stopping) return;
  const v = rec.meter.update(level, Date.now());
  // The button's ring follows the voice, so the learner can see the microphone hearing them.
  rec.btn.classList.add("metered");
  rec.btn.style.setProperty("--lvl", v.ring.toFixed(2));
  if (v.voice && rec.live && !heardSoFar() && !rec.hearing) { rec.hearing = true; rec.live.textContent = "Hearing you…"; }
  if (v.changed) diag("app voice", v.voice ? "on" : "off", { level: +level.toFixed(2), floor: +rec.meter.floor.toFixed(2) });
}
function stopWhenQuiet(why) {
  if (!rec || rec.stopping) return;
  const now = Date.now(), q = rec.meter.quietFor(now, 1000 * pauseFactor());
  if (!q.quiet) {
    diag("app keeps listening: voice heard " + (now - rec.meter.lastVoice) + " ms ago", why);
    rec.timers[why] = setTimeout(() => stopWhenQuiet(why), q.waitMore);
    return;
  }
  stopRec("auto", why + " timer" + (rec.meter.hasLevels ? ", voice quiet for " + (now - rec.meter.lastVoice) + " ms" : " (no mic level)"));
}
function finishRec(reason) {
  if (!rec) return;
  // The recognizer sometimes closes by itself during a pause (Apple's and Chrome's do).
  // If the app did not ask it to stop, reopen it and keep what was already heard.
  if (rec.target && !rec.stopping && reason !== "not_granted" && reason !== "no_microphone"
      && rec.restarts < 8 && Date.now() < rec.deadline) {
    const r = rec;
    r.buf = (r.buf + " " + r.interim).trim(); r.interim = ""; r.restarts++;
    diag("app RESTART recognizer (engine closed by itself)", { reason, buf: r.buf });
    const reopen = (tries) => dict.start({ language: "en", phrases: r.phrases }).catch((e) => {
      diag("app restart failed", { code: e && e.code, tries });
      if (rec !== r) return;
      if (tries < 3 && !r.stopping) { setTimeout(() => { if (rec === r && !r.stopping) reopen(tries + 1); }, 400); return; }
      r.stopping = true; finishRec(e && e.code);
    });
    reopen(1);
    return;
  }
  const r = rec; rec = null;
  setTimeout(refreshIfIdle, 0); // after done() below, which may start the next take of a reading
  diag("app take closed", { reason: reason || "", how: r.how, stopping: r.stopping, restarts: r.restarts });
  Object.values(r.timers).forEach(clearTimeout);
  r.btn.style.removeProperty("--lvl"); r.btn.classList.remove("metered");
  if (r.onRecState) r.onRecState("idle");
  else { r.btn.innerHTML = r.label; r.btn.classList.remove("rec", "closing"); }
  if (r.live) { r.live.textContent = ""; r.live.classList.remove("listening"); }
  setBuddy("idle");
  if (r.how === "cancel") return;
  const text = (r.buf + " " + r.interim).trim();
  if (!text) {
    if (reason === "not_granted") status("The microphone or speech recognition permission is off. Turn it on for Daily English in the system settings (or Chrome's site settings) and try again.");
    else if (reason === "no_microphone") status("No microphone was found.");
    else if (reason === "network") status("Speech recognition in Chrome needs an internet connection.");
    else if (reason === "unavailable") status("Speech recognition is not available right now.");
    else if (r.live) r.live.textContent = "Nothing was heard. Try again a little closer to the microphone.";
    if (r.target && !reason) reactBuddy("tilt", "I didn't hear you. Try again a little closer to the mic.");
    if (r.onEmpty) r.onEmpty();
    return;
  }
  status("");
  // Show and grade Apple's most complete version of the take when the final text lost words.
  const shown = bestShown(r.target, text, words(text), r.bestText, r.bestOk);
  diag("app grade", shown, shown !== text ? "(final was: " + text + ")" : "");
  r.done(shown, r.how, Array.from(r.okSet));
}
// Simple start/stop toggle used by the word rows and Speak freely.
function toggleRec(o) {
  if (rec) { if (rec.key === o.key) stopRec("manual"); return; }
  endFlow();
  startRec(o);
}
function wireDictation() {
  dict.onFinal((e) => { if (rec) { rec.buf = (rec.buf + " " + e.text).trim(); rec.interim = ""; onHeard(); } });
  dict.onPartial((e) => {
    if (!rec) return;
    rec.interim = e.text || ""; onHeard();
  });
  dict.onLevel((e) => onLevel(e.level));
  dict.onState((e) => { if (e.state === "idle") finishRec(e.reason); });
}

// ---------- today: the reader ----------
// One sentence is "active". Read records it; the take stops by itself and the next
// sentence becomes active. Hands-free keeps going; Listen first plays the model before each take.
let active = 0;
let flow = null, flowSeq = 0; // automated run: { id, kind: "read" | "play" }
const prefs = { handsFree: true, listenFirst: false, slow: false, showEs: true };
function rate() { return prefs.slow ? 0.75 : 1; }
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
function iconOf(v) { return Array.from(String((v && v.icon) || "").trim()).slice(0, 4).join(""); }

function renderLesson() {
  endFlow();
  $("lesson-title").textContent = lesson.title || "Today's story";
  $("lesson-kicker").textContent = (lessonIsToday ? "Today's story" : (lesson.source === "bundled" ? "Starter story" : "Latest story, " + lesson.date)) + (lesson.level ? " · " + lesson.level : "");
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
    if (prev) paintSentence(li, text, prev.heard, prev.ok);
  });
  const firstUnread = (lesson.sentences || []).findIndex((_, i) => !session.reads[i]);
  select(firstUnread < 0 ? 0 : firstUnread, { scroll: false });
  $("speak-prompt").textContent = lesson.speak || "Retell today's story in your own words.";
  $("speak-es").textContent = lesson.speakHelpEs || ""; $("speak-es").hidden = !lesson.speakHelpEs;
  $("opt-es-wrap").hidden = !hasSpanish(lesson);
  $("speak-text").textContent = session.speak || "";
  $("speak-feedback").hidden = true;
  renderFocus(); renderVocab(); renderDrills(); renderFix(); updateAcc(); updateAIButtons();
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
    key: "s" + at, btn: $("r-read"), live: li._live, target, phrases: expectedPhrases(text),
    onRecState: (state) => setReadButton(state),
    onLive: (heard) => liveSentence(li, target, heard),
    done: (heard, how, okIdx) => { gradeSentence(at, heard, okIdx); afterSentence(at, id, how); },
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
function paintSentence(li, text, heardText, okIdx) {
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
  const acts = li._actions; acts.textContent = "";
  const again = el("button", "pill quiet"); setButton(again, "mic", "Read again");
  again.onclick = (e) => { e.stopPropagation(); if (rec) return; const i = +li.dataset.idx; endFlow(); readFrom(i); };
  acts.appendChild(again);
  if (missed.length) acts.appendChild(el("span", "hint", "Tap a red word to hear it."));
  acts.hidden = false;
  return { hit, total: target.length, missed };
}
function gradeSentence(idx, heardText, okIdx) {
  const li = items()[idx], text = lesson.sentences[idx];
  const g = paintSentence(li, text, heardText, okIdx);
  const prev = session.reads[idx], pct = percent(g.hit, g.total);
  const xp = Math.max(prev ? (prev.xp || readXp(prev.hit, prev.total)) : 0, readXp(g.hit, g.total));
  // Re-reading a sentence that already scored 90% today neither grows the combo nor pays its bonus again,
  // so one easy sentence read over and over cannot farm XP.
  const firstGood = !prev || percent(prev.hit, prev.total) < 90;
  session.reads[idx] = { heard: heardText, hit: g.hit, total: g.total, ok: okIdx || [], xp };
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
  if (finished) { setTimeout(() => ensureVisible($("story-done")), 350); celebrate(); clearTimeout(resultsTimer); resultsTimer = setTimeout(openResults, 1100); }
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
  reactBuddy("wave", hi + (read ? "Welcome back! Let's keep reading." : (hi ? "I'm Ravncito. " : "Hi, I'm Ravncito! ") + "Press Read and read the first sentence aloud."), 5200);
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
  const body = { date: TODAY, lesson: lesson.date, sig: storySig(lesson), title: lesson.title || "", reads: session.reads, missed: session.missed, drills: session.drills, speak: session.speak || "", fixed: session.fixed || [], reviews: session.reviews || [], bonus: session.bonus || 0, claimed: session.claimed || [], chest: !!session.chest, combo: session.combo || 0, sprint: session.sprint, size: count(), accuracy: accuracy(session), updatedAt: new Date().toISOString() };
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
    toggleRec({ key: "w" + t.word, btn: b2, live, done: (text) => {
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
  sample.askJSON(prompt, { effort: "low", onText: () => { if (btn.textContent === "Thinking…") btn.textContent = "Writing tips…"; } }).then((out) => {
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
    const opts = el("div", "row"), note = el("div", "small hint");
    (d.options || []).forEach((o) => {
      const b = el("button", "opt", o);
      b.onclick = () => { session.drills[i] = o; saveSession(); paint(); updateDrillChip(); Array.from(opts.children).forEach((x) => { if (x === b || x.classList.contains("right")) x.classList.add("just"); }); renderGame({ anchor: b, tune: o === d.answer ? "perfect" : "tap" }); };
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
  btn.onclick = () => toggleRec({ key: "speak", btn, live: $("speak-live"), done: (t) => { session.speak = ((session.speak || "") + " " + t).trim(); $("speak-text").textContent = session.speak; updateAIButtons(); saveSession(); renderPlan(); renderGame({ anchor: btn, tune: "perfect" }); } });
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
      "5) One line in Spanish starting with \"Consejo:\" with the single most useful tip for next time, with a short English example.";
    sample.ask(prompt, { effort: "low", onText: (u) => { out.textContent = u.text; } })
      .then(() => { feedbacking = false; b.disabled = false; })
      .catch((e) => { feedbacking = false; out.textContent = aiError(e, "The feedback"); b.disabled = false; });
  };
}
function updateAIButtons() {
  $("speak-fb").disabled = !sample || !session.speak || feedbacking;
  $("speak-need").hidden = !!sample;
  renderFix();
  const needToday = !lessonIsToday;
  $("make-lesson").hidden = !(sample && needToday);
}

// ---------- rewards: XP, the daily goal, levels, streaks and badges ----------
// Worked out from the saved sessions each time (see core/game.js), so they sync with them.
const GOAL_HINT = { 30: "a few sentences", 50: "about 4 sentences", 100: "about 8 sentences", 150: "most of a story" };
function goal() { const g = +getSetting("dailyGoal", DEFAULT_GOAL); return GOALS.some((x) => x.xp === g) ? g : DEFAULT_GOAL; }
// Tells two stories apart even when they share a date (two devices can each write today's story).
function storySig(L) { return L && Array.isArray(L.sentences) ? audioKey(L.sentences.join(" ")) : ""; }
// A fresh session for a new story that keeps what the day already earned: the XP of the story read before
// (as bonus), quests claimed, the chest, Sound Sprint, reviews and fixed words.
function dayCarried(prev, prevLesson) {
  return Object.assign(newSession(), { fixed: prev.fixed || [], reviews: prev.reviews || [], claimed: prev.claimed || [], chest: !!prev.chest,
    combo: prev.combo || 0, sprint: Object.assign({ xp: 0, best: 0, plays: 0, right: 0 }, prev.sprint), bonus: (Number(prev.bonus) || 0) + storyXp(prev, prevLesson) });
}
function lessonOf(id) { return (lesson && lesson.date === id) ? lesson : store.get("lessons", id) || undefined; }
function gameStats() { return statsOf(allSessions, lessonOf, troub, vocabDocs, TODAY, goal()); }
let lastGame = null, lastQuests = null;
// Repaints every reward surface. With an anchor, "+N XP" rises from it; then the daily goal,
// a new level and new badges are celebrated, one after another, without blocking the page.
function renderGame(opts = {}) {
  const st = gameStats(), sk = streak(), badges = badgesOf(st, sk);
  const qs = lesson ? questsOf(session, lesson, TODAY, { canSpeak: !!dict }) : [];
  renderHud(st, sk); renderGoalbar(st, sk, qs); renderQuests(qs); renderRewards(st, sk, badges); renderSprintInfo(st);
  let seen = getSetting("seenBadges", null);
  if (!Array.isArray(seen)) { seen = badges.filter((b) => b.done).map((b) => b.id); setSettings({ seenBadges: seen }); }
  const prev = lastGame, prevQs = lastQuests; lastGame = st; lastQuests = qs;
  if (!prev || opts.silent) return;
  const gained = st.today - prev.today;
  if (gained > 0) { G.xpPop(opts.anchor, gained, opts.extra); G.chime(opts.tune || "ok"); }
  // The first XP of the day keeps the streak alive: the flame lights up with a short note.
  if (prev.today === 0 && st.today > 0) setTimeout(() => {
    G.toast({ kind: "streak", icon: "flame", kicker: sk > 1 ? "Streak extended" : "Streak started", title: sk + (sk === 1 ? "-day streak!" : "-day streak!"), text: "Come back tomorrow to make it " + (sk + 1) + ".", ms: 3800 });
    const f = $("hero-flame"); f.classList.remove("ignite"); void f.offsetWidth; f.classList.add("ignite");
    G.chime("streak");
  }, 420);
  // A quest just done: say so and point at its Claim button.
  qs.filter((q) => q.done && !q.claimed && prevQs && prevQs.some((p) => p.id === q.id && !p.done)).forEach((q, i) => setTimeout(() => {
    G.toast({ kind: "quest", icon: "quest", kicker: "Quest complete", title: q.title, text: "Claim your +" + q.xp + " XP in Daily quests.", ms: 4200 });
    G.chime("claim");
  }, 1300 + i * 900));
  const queue = [];
  if (prev.today < st.goal && st.today >= st.goal && getSetting("goalShown", "") !== TODAY) {
    setSettings({ goalShown: TODAY });
    queue.push(() => {
      G.toast({ kind: "goal", icon: "flame", kicker: "Daily goal reached", title: st.today + " XP today", text: (sk > 1 ? sk + "-day streak. " : "Your streak has started. ") + "Come back tomorrow to keep it going.", ms: 5200 });
      G.burst("sides"); G.chime("goal");
    });
  }
  if (st.level.level > prev.level.level) {
    queue.push(() => {
      G.toast({ kind: "level", icon: "trophy", kicker: "Level up!", title: "Level " + st.level.level + " · " + st.level.title, text: (st.level.need - st.level.into) + " XP to level " + (st.level.level + 1) + ".", ms: 5200 });
      G.burst("top", 160); G.chime("level");
      reactBuddy("eureka", "Level " + st.level.level + "! New title: " + st.level.title + ".", 4200);
    });
  }
  const fresh = badges.filter((b) => b.done && !seen.includes(b.id));
  if (fresh.length) setSettings({ seenBadges: seen.concat(fresh.map((b) => b.id)) });
  fresh.forEach((b) => queue.push(() => { G.toast({ kind: "badge", icon: b.icon, kicker: "Badge unlocked", title: b.title, text: b.desc + ".", ms: 4600 }); G.chime("badge"); }));
  queue.forEach((fn, i) => setTimeout(fn, 700 + i * 1500));
}
function renderHud(st, sk) {
  const today = st.today > 0, hs = $("hud-streak");
  hs.classList.toggle("lit", sk > 0 && today); hs.classList.toggle("risk", sk > 0 && !today);
  hs.title = sk > 0 && !today ? "Practice today to keep your streak" : "";
  $("hud-xp").textContent = st.today + "/" + st.goal + " XP";
  const g = $("hud-goal"); G.ring(g, st.today / st.goal); g.classList.toggle("met", st.today >= st.goal);
  $("hud-level").textContent = "Lv " + st.level.level;
  $("hud").setAttribute("aria-label", (sk ? sk + "-day streak, " : "") + st.today + " of " + st.goal + " XP today, level " + st.level.level + ". Open Progress.");
}
function weekList(box, st) {
  box.textContent = "";
  weekOf(st.xpByDay, TODAY, st.goal).forEach((d) => {
    const li = el("li", "day" + (d.met ? " met" : d.practiced ? " practiced" : "") + (d.today ? " today" : ""));
    const dot = el("span", "d-dot"); if (d.met) dot.dataset.icon = "flame";
    li.append(dot, el("span", "d-l", d.label));
    li.title = shortDate(d.date) + ": " + d.xp + " XP"; li.setAttribute("aria-label", li.title);
    box.appendChild(li);
  });
}
function renderGoalbar(st, sk, qs) {
  const met = st.today >= st.goal, left = st.goal - st.today, practiced = st.today > 0;
  const prevN = +$("gb-xp").textContent || 0;
  G.countTo($("gb-xp"), prevN, st.today);
  $("gb-goal").textContent = st.goal;
  $("gb-fill").style.width = Math.round(100 * Math.min(1, st.today / st.goal)) + "%";
  $("goalbar").classList.toggle("met", met);
  $("gb-title").textContent = met ? "Daily goal reached" : !practiced && sk > 0 ? "Keep your streak alive" : "Today's goal";
  $("gb-text").textContent = met
    ? (sk > 1 ? sk + "-day streak. " : "") + "Every extra XP still counts toward your next level."
    : !practiced
      ? (sk > 0 ? "Your " + sk + "-day streak ends at midnight. One sentence saves it." : "Read a few sentences to start a streak.")
      : left + " XP to go, about " + Math.max(1, Math.ceil(left / 12)) + (left > 12 ? " sentences." : " sentence.");
  weekList($("gb-week"), st);
  // The streak flame: lit once today counts, flickering when the streak is at risk, grey with none.
  const f = $("hero-flame"); f.classList.toggle("lit", sk > 0 && practiced); f.classList.toggle("risk", sk > 0 && !practiced); f.classList.toggle("none", !sk);
  $("hf-n").textContent = sk; $("hf-l").textContent = sk === 1 ? "day streak" : "day streak";
  f.setAttribute("aria-label", sk ? sk + "-day streak" + (practiced ? "" : ", at risk today") + ". Open Progress." : "No streak yet. Open Progress.");
  const L = st.level;
  $("gb-lvl").textContent = L.level; $("gb-lvl-title").textContent = L.title;
  $("gb-lvl-fill").style.width = Math.round(100 * L.into / L.need) + "%";
  $("gb-lvl-text").textContent = L.into + " / " + L.need + " XP to level " + (L.level + 1);
  // The one thing to do next, and the quests at a glance.
  const act = nextAction(qs), cta = $("hero-cta");
  cta.innerHTML = icon(act.icon) + "<span>" + act.label + "</span>" + (act.xp ? '<em class="cta-xp">+' + act.xp + " XP</em>" : "");
  cta.disabled = !act.go; cta.onclick = act.go || null;
  const claimed = qs.filter((q) => q.claimed).length, ready = qs.filter((q) => q.done && !q.claimed).length, pill = $("hero-quests");
  const chestReady = qs.length && claimed === qs.length && !session.chest;
  $("hero-q-text").textContent = chestReady ? "Chest ready!" : ready ? ready + (ready === 1 ? " reward to claim" : " rewards to claim") : session.chest ? "Chest opened" : "Quests " + claimed + "/" + qs.length;
  pill.classList.toggle("ready", !!(ready || chestReady));
  $("hero-q-n").textContent = chestReady || ready ? "!" : claimed + "/" + qs.length;
  pill.setAttribute("aria-label", "Daily quests: " + $("hero-q-text").textContent);
  pill.onclick = (e) => { e.preventDefault(); goToCard("quest-card"); };
}
// What the big button on Today does: the next unfinished part of the day. It never turns the
// microphone on; it brings the right place into view.
function nextAction(qs) {
  if (!lesson) return { icon: "play", label: "Loading…" };
  const steps = planSteps(), [story, fix, drill, speak] = steps;
  const read = Object.keys(session.reads).length;
  if (!story.done) return { icon: "play", label: read ? "Continue the story" : "Start today's story", xp: story.xp, go: goToReader };
  if (fix.left) return { icon: "arrow", label: "Fix " + fix.left + (fix.left === 1 ? " word" : " words"), xp: fix.xp, go: () => goToCard("fix-card") };
  if (!drill.done && drill.left) return { icon: "arrow", label: "Do the exercises", xp: drill.xp, go: () => goToCard("drill-card") };
  if (!speak.done && dict) return { icon: "arrow", label: "Speak freely", xp: speak.xp, go: () => goToCard("speak-card") };
  if (dict && !(session.sprint && session.sprint.plays)) return { icon: "gamepad", label: "Play Sound Sprint", go: () => { location.hash = "#play"; } };
  const ready = qs.filter((q) => q.done && !q.claimed);
  if (ready.length) return { icon: "gift", label: "Claim your rewards", xp: ready.length * XP.quest, go: () => goToCard("quest-card") };
  if (qs.length && qs.every((q) => q.claimed) && !session.chest) return { icon: "gift", label: "Open the chest", go: () => goToCard("quest-card") };
  if (starsOf(session, lesson) < 3) return { icon: "play", label: "Read again for 3 stars", go: () => { select(0); goToReader(); } };
  return { icon: "check", label: "All done for today" };
}
// Brings the sentence to read into view and makes the Read button wave; the learner presses it.
function goToReader() {
  const first = (lesson.sentences || []).findIndex((_, i) => !session.reads[i]);
  select(first < 0 ? active : first, { scroll: false });
  const li = items()[active];
  if (li) li.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  const b = $("r-read"); b.classList.remove("nudge"); void b.offsetWidth; b.classList.add("nudge");
  setTimeout(() => b.focus({ preventScroll: true }), 450);
}

// ---------- daily quests and the chest ----------
function renderQuests(qs) {
  const box = $("quests"); box.textContent = "";
  qs.forEach((q) => {
    const li = el("li", "quest" + (q.done ? " done" : "") + (q.claimed ? " claimed" : ""));
    const ic = el("span", "q-ic"); ic.dataset.icon = q.claimed ? "check" : q.icon; ic.setAttribute("aria-hidden", "true");
    const body = el("div", "q-body");
    const tr = el("span", "q-track"), f = el("span", "q-fill"); f.style.width = Math.round(100 * q.have / q.n) + "%"; tr.appendChild(f);
    body.append(el("p", "q-t", q.title), el("div", "q-prog"));
    body.lastChild.append(tr, el("span", "q-n", q.have + " / " + q.n));
    let end;
    if (q.claimed) end = el("span", "q-got", "+" + q.xp + " XP");
    else if (q.done) { end = el("button", "primary q-claim"); end.innerHTML = icon("gift") + "<span>Claim +" + q.xp + "</span>"; end.onclick = () => claimQuest(q, end); }
    else end = el("span", "q-xp", "+" + q.xp + " XP");
    li.append(ic, body, end);
    li.setAttribute("aria-label", q.title + ": " + (q.claimed ? "claimed" : q.done ? "done, claim " + q.xp + " XP" : q.have + " of " + q.n));
    box.appendChild(li);
  });
  const claimed = qs.filter((q) => q.claimed).length, all = qs.length > 0 && claimed === qs.length;
  const chest = $("chest"), btn = $("chest-open");
  chest.classList.toggle("ready", all && !session.chest); chest.classList.toggle("opened", !!session.chest);
  $("chest-t").textContent = session.chest ? "Chest opened: +" + chestXp(TODAY) + " XP" : all ? "Your chest is ready!" : "Daily chest";
  $("chest-x").textContent = session.chest ? "A new chest and new quests arrive tomorrow." : all ? "Open it to see how much XP is inside." : "Claim all 3 quests to open it (" + claimed + "/3).";
  btn.hidden = !(all && !session.chest);
  const h = 24 - new Date().getHours();
  $("quest-reset").textContent = "New quests in " + (h <= 1 ? "under an hour" : h + " h");
}
function claimQuest(q, btn) {
  if (session.claimed.includes(q.id)) return;
  session.claimed.push(q.id); saveSession();
  renderGame({ anchor: btn, extra: "Quest reward", tune: "claim" });
}
function openChest() {
  if (session.chest) return;
  const art = $("chest-art"), chest = $("chest");
  chest.classList.add("opening"); $("chest-open").hidden = true;
  G.chime("chest");
  setTimeout(() => {
    session.chest = true; saveSession();
    chest.classList.remove("opening");
    renderGame({ anchor: art, extra: "Chest", tune: "level" });
    G.burst("top", 90);
    reactBuddy("eureka", "+" + chestXp(TODAY) + " XP from the chest!", 3600);
  }, 750);
}

// ---------- the results screen after a story ----------
let resultsBack = null, resultsTimer = 0;
function openResults() {
  const n = count(); if (!n || Object.keys(session.reads).length < n || !$("view-today").classList.contains("on")) return;
  const acc = accuracy(session), stars = starsOf(session, lesson), st = gameStats(), sk = streak();
  const reads = Object.values(session.reads), perfect = reads.filter((r) => r.total && r.hit >= r.total).length;
  $("res-title").textContent = stars === 3 ? "Flawless!" : stars === 2 ? "Great reading!" : "Story complete!";
  $("res-k").textContent = (lesson.title || "Today's story");
  $("res-text").textContent = stars === 3 ? "Every sentence at 100%. That is all three stars." : stars === 2 ? "Read every sentence at 100% to earn the third star." : "Reach 90% understood for the second star. Read it again any time.";
  $("res-acc").textContent = acc + "%"; $("res-perfect").textContent = perfect + "/" + n; $("res-combo").textContent = "×" + (session.combo || 0);
  G.countTo($("res-xp"), 0, st.today, (v) => "+" + v);
  $("res-streak-t").textContent = sk ? sk + "-day streak" + (sk > 1 ? ". Keep it going tomorrow!" : " started. Come back tomorrow!") : "";
  $("res-streak").hidden = !sk;
  const after = nextAction(lessonQs());
  const next = $("res-next");
  next.innerHTML = icon(after.icon) + "<span>" + (after.go ? after.label : "Done") + "</span>";
  next.onclick = () => { closeResults(); if (after.go) setTimeout(after.go, 60); };
  const box = $("results"), sl = $("res-stars");
  Array.from(sl.children).forEach((i) => i.classList.remove("on", "pop"));
  resultsBack = document.activeElement;
  box.hidden = false; box.classList.remove("in"); void box.offsetWidth; box.classList.add("in");
  setTimeout(() => next.focus({ preventScroll: true }), 50);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  Array.from(sl.children).forEach((i, k) => {
    if (k >= stars) return;
    setTimeout(() => { i.classList.add("on", "pop"); G.chime("star" + k); }, reduce ? 0 : 450 + k * 380);
  });
  if (stars === 3) setTimeout(() => G.burst("top", 140), reduce ? 0 : 1600);
}
function lessonQs() { return lesson ? questsOf(session, lesson, TODAY, { canSpeak: !!dict }) : []; }
function closeResults() {
  const box = $("results"); if (box.hidden) return;
  box.hidden = true;
  if (resultsBack && resultsBack.focus) resultsBack.focus({ preventScroll: true });
}
function wireResults() {
  $("res-x").onclick = closeResults;
  $("res-again").onclick = () => { closeResults(); endFlow(); select(0); goToReader(); };
  $("results").onclick = (e) => { if (e.target === $("results")) closeResults(); };
  document.addEventListener("keydown", (e) => {
    if ($("results").hidden) return;
    if (e.key === "Escape") { e.preventDefault(); closeResults(); return; }
    // A modal dialog keeps the keyboard inside: Tab wraps around its buttons.
    if (e.key === "Tab") {
      const f = [...$("results").querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hidden && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1], inside = $("results").contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    }
  }, true);
  $("chest-open").onclick = openChest;
}

// ---------- Sound Sprint: say words the way they sound ----------
// Ten words a round, each with its syllables (the stressed one in capitals) and IPA. The model
// voice says the word; the learner presses Say it (the microphone opens only then) and says it.
let sp = null; // the round being played
const SP_FROM = { hard: "One of your difficult words", story: "From today's story", review: "A word to review", more: "From an earlier story" };
// Every word the app knows how to say: the learner's difficult words first, then today's story,
// the cards due for review, and the words of earlier stories.
function sprintPool() {
  const out = [], phon = {};
  const lessons = store.all("lessons").filter((L) => L && L.date !== (lesson && lesson.date));
  const index = (L, from) => {
    (L.vocab || []).forEach((v) => { const k = words(v.word).join(" "); if (!phon[k]) phon[k] = v; out.push({ word: v.word, say: v.say, ipa: v.ipa, es: v.es, meaning: v.meaning, from }); });
    (Array.isArray(L.hard) ? L.hard : []).forEach((x) => { if (!x) return; const k = words(x.word).join(" "); if (!phon[k]) phon[k] = x; out.push({ word: x.word, say: x.say, ipa: x.ipa, from }); });
  };
  const story = []; const keep = out.length;
  if (lesson) index(lesson, "story");
  story.push(...out.splice(keep));
  lessons.forEach((L) => index(L, "more"));
  const more = out.splice(0);
  const hard = hardList().map((t) => { const ph = t.coach || phon[t.word] || {}; return { word: t.word, say: ph.say, ipa: ph.ipa, from: "hard" }; });
  const review = dueList().map((v) => ({ word: v.word, say: v.say, ipa: v.ipa, es: v.es, meaning: v.meaning, from: "review" }));
  return [...hard, ...story, ...review, ...more];
}
function sprintCounts(list) { const c = {}; list.forEach((e) => { c[e.from] = (c[e.from] || 0) + 1; }); return c; }
function renderSprintInfo(st) {
  const best = st.sprintBest || 0, me = session.sprint || {};
  $("spp-x").textContent = best ? "Best score: " + best.toLocaleString("en-US") + (me.plays ? " · " + me.plays + (me.plays === 1 ? " round" : " rounds") + " today" : "") : "Play your first round: about 2 minutes.";
  $("sprint-promo").hidden = !dict;
  if (!sp) renderLobby(st);
}
function renderLobby(st = gameStats()) {
  const me = session.sprint || {};
  $("sp-best").textContent = (st.sprintBest || 0).toLocaleString("en-US");
  $("sp-plays").textContent = me.plays || 0;
  $("sp-xp").textContent = Math.min(XP.sprintCap, me.xp || 0) + "/" + XP.sprintCap;
  const round = pickRound(sprintPool(), 1), c = sprintCounts(round), parts = [];
  if (c.hard) parts.push(c.hard + " of your difficult " + (c.hard === 1 ? "word" : "words"));
  if (c.story) parts.push(c.story + " from today's story");
  if (c.review) parts.push(c.review + " to review");
  if (c.more) parts.push(c.more + " from earlier stories");
  $("sp-sources").textContent = round.length ? "Each round mixes " + parts.join(", ") + "." : "";
  setButton($("sp-start"), "gamepad", me.plays ? "Play again" : "Play");
  $("sp-start").disabled = !dict || round.length < 3;
  $("sp-need").hidden = !!dict; $("sp-need").textContent = dict ? "" : micHelp();
}
function showLobby() { renderLobby(); $("sp-lobby").hidden = false; $("sp-game").hidden = true; $("sp-end").hidden = true; }
function startSprint() {
  if (!dict) { status(micHelp(), { key: "nomic" }); return; }
  const list = pickRound(sprintPool());
  if (list.length < 3) return;
  sp = { list, i: -1, attempt: 1, streak: 0, best: 0, score: 0, hearts: HEARTS, right: 0, xp: 0, results: [], readyAt: 0, busy: false };
  $("sp-lobby").hidden = true; $("sp-end").hidden = true; $("sp-game").hidden = false;
  const dots = $("sp-dots"); dots.textContent = ""; list.forEach(() => dots.appendChild(el("li")));
  $("sp-score").textContent = "0";
  nextWord();
}
function spWord() { return sp && sp.list[sp.i]; }
function nextWord() {
  if (!sp) return;
  sp.i++; sp.attempt = 1; sp.busy = false; sp.readyAt = 0;
  if (sp.i >= sp.list.length) { endSprint(); return; }
  const e = spWord(), card = $("sp-card");
  card.className = "sp-card"; void card.offsetWidth; card.classList.add("enter");
  $("sp-from").textContent = SP_FROM[e.from] || "";
  $("sp-word").textContent = e.word;
  const sy = $("sp-say"); sy.textContent = "";
  syllables(e.say).forEach((x, k) => { if (k) sy.appendChild(el("span", "sp-dash", "·")); sy.appendChild(el("span", "syl" + (x.stress ? " stress" : ""), x.t)); });
  sy.hidden = !e.say;
  $("sp-ipa").textContent = e.ipa || ""; $("sp-ipa").hidden = !e.ipa;
  $("sp-es").textContent = e.es || ""; $("sp-es").hidden = !e.es;
  $("sp-heard").textContent = "Listen, then press Say it.";
  $("sp-heard").className = "sp-heard";
  spTop();
  const i = sp.i, g = sp;
  setTimeout(() => { if (sp === g && sp.i === i && !rec) say(e.word, 0.9).then(() => { if (sp === g && sp.i === i) sp.readyAt = Date.now(); }); }, 250);
}
function spTop() {
  Array.from($("sp-hearts").children).forEach((h, k) => h.classList.toggle("on", k < sp.hearts));
  Array.from($("sp-dots").children).forEach((d, k) => {
    const r = sp.results[k];
    d.className = r ? (r.ok ? (r.attempt === 1 ? "ok" : "ok2") : r.skip ? "skip" : "miss") : k === sp.i ? "now" : "";
  });
  $("sp-mult").textContent = "×" + multiplier(sp.streak).toFixed(1).replace(".0", "");
  $("sp-mult").classList.toggle("hot", sp.streak >= 2);
}
function sprintSay() {
  if (!sp || sp.busy || $("sp-game").hidden) return;
  if (rec) { if (rec.key === "sprint") stopRec("manual"); return; }
  const e = spWord(), pressed = Date.now();
  sp.fast = sp.attempt === 1 && sp.readyAt > 0 && pressed - sp.readyAt <= FAST_MS;
  startRec({ key: "sprint", btn: $("sp-mic"), live: $("sp-heard"), target: words(e.word), phrases: expectedPhrases(e.word), done: sprintTake });
}
function spFloat(text, cls) {
  const f = el("span", "sp-pts " + (cls || ""), text); $("sp-card").appendChild(f);
  setTimeout(() => f.remove(), 1300);
}
function sprintTake(text, how, okIdx) {
  if (!sp) return;
  const e = spWord(), card = $("sp-card"), heard = $("sp-heard");
  card.classList.remove("enter", "wrong", "right", "miss"); void card.offsetWidth;
  if (saidIt(e.word, text, okIdx)) {
    const pts = points(sp.attempt, sp.streak, sp.fast);
    sp.score += pts; sp.right++;
    sp.streak = sp.attempt === 1 ? sp.streak + 1 : 0; sp.best = Math.max(sp.best, sp.streak);
    const gx = wordXp(sp.attempt); sp.xp += gx;
    sp.results.push({ e, ok: true, attempt: sp.attempt });
    card.classList.add("right");
    heard.className = "sp-heard ok";
    heard.textContent = sp.attempt === 1 ? (sp.fast ? "Fast and clear!" : sp.streak >= 3 ? sp.streak + " in a row!" : "Clear!") : "Got it on the second try.";
    spFloat("+" + pts, sp.fast ? "fast" : "");
    G.countTo($("sp-score"), sp.score - pts, sp.score, (v) => v.toLocaleString("en-US"));
    G.chime("ok", Math.min(sp.streak, 8) * 2);
    session.sprint.xp = (session.sprint.xp || 0) + gx; saveSession();
    renderGame({ anchor: $("sp-word"), tune: "none" });
    sp.busy = true; spTop();
    const g = sp; setTimeout(() => { if (sp === g) nextWord(); }, 1050); // only for this round: Exit and Play again starts another
    return;
  }
  sp.streak = 0;
  heard.className = "sp-heard bad";
  if (sp.attempt === 1) {
    sp.attempt = 2;
    card.classList.add("wrong");
    heard.textContent = "Heard “" + text + "”. Listen to the sounds and try again.";
    G.chime("tap");
    const i = sp.i, g = sp;
    setTimeout(() => { if (sp === g && sp.i === i && !rec) say(e.word, 0.75).then(() => { if (sp === g && sp.i === i) sp.readyAt = Date.now(); }); }, 450);
    spTop();
    return;
  }
  sp.hearts--; sp.results.push({ e, ok: false });
  card.classList.add("miss");
  heard.textContent = "Heard “" + text + "”. It sounds like " + (e.say || e.ipa) + ". It comes back in your review.";
  G.chime("miss");
  if (troub[norm(e.word)] == null && words(e.word).length === 1) { const w = norm(e.word); troub[w] = { word: w, misses: 1, hits: 0, last: TODAY, heardAs: text }; save("words", docId(w), troub[w], { stamp: 1 }); renderHard(); }
  sp.busy = true; spTop();
  const g = sp, then = sp.hearts <= 0 ? endSprint : nextWord;
  setTimeout(() => { if (sp === g) then(); }, 1800);
}
function sprintSkip() {
  if (!sp || sp.busy || $("sp-game").hidden) return;
  if (rec && rec.key === "sprint") stopRec("cancel");
  sp.results.push({ e: spWord(), ok: false, skip: true }); sp.streak = 0;
  nextWord();
}
// Leaving a round early: the microphone and the voice stop, the XP already earned stays, and the
// round does not count toward the best score or the rounds played.
function quitSprint() {
  if (!sp) return;
  if (rec && rec.key === "sprint") stopRec("cancel");
  stopAudio();
  sp = null;
  showLobby();
  setTimeout(() => $("sp-start").focus({ preventScroll: true }), 30);
}
function endSprint() {
  if (!sp) return;
  if (rec && rec.key === "sprint") stopRec("cancel");
  const prevBest = gameStats().sprintBest || 0, g = sp;
  session.sprint.plays = (session.sprint.plays || 0) + 1;
  session.sprint.best = Math.max(session.sprint.best || 0, g.score);
  session.sprint.right = (session.sprint.right || 0) + g.right;
  saveSession();
  sp = null;
  renderGame({ tune: "none" });
  const n = g.list.length, newBest = g.score > prevBest && g.score > 0, perfect = g.right === n;
  $("sp-end-title").textContent = newBest ? "New best score!" : perfect ? "Perfect round!" : g.hearts <= 0 ? "Out of hearts" : "Round complete";
  $("sp-end-text").textContent = perfect ? "Every word said right. Try for a longer streak next time." : g.hearts <= 0 ? "The words you missed are below. Listen to them, then play again." : newBest ? "Beat it next time: say each word on the first try to keep the multiplier growing." : "Your best is " + prevBest.toLocaleString("en-US") + ". Words in a row multiply your points.";
  G.countTo($("sp-final"), 0, g.score, (v) => v.toLocaleString("en-US"));
  $("sp-right").textContent = g.right + "/" + n; $("sp-combo").textContent = g.best;
  $("sp-gain").textContent = "+" + g.xp; $("sp-left").textContent = g.hearts;
  const box = $("sp-review"); box.textContent = "";
  const missed = g.results.filter((r) => !r.ok);
  if (missed.length) box.appendChild(el("p", "sp-rev-h", "Practice these"));
  missed.forEach((r) => {
    const row = el("div", "sp-rev");
    const b = el("button", "pill quiet"); listenButton(b, r.e.word, 0.8);
    row.append(el("span", "vword", r.e.word), el("span", "sp-rev-say", r.e.say || ""), el("span", "ipa", r.e.ipa || ""), b);
    box.appendChild(row);
  });
  setButton($("sp-again"), "gamepad", "Play again");
  $("sp-game").hidden = true; $("sp-end").hidden = false; $("sp-lobby").hidden = true;
  $("sp-end").classList.remove("in"); void $("sp-end").offsetWidth; $("sp-end").classList.add("in");
  if (newBest || perfect) { G.burst("top", 130); G.chime("level"); } else G.chime("goal");
  setTimeout(() => $("sp-again").focus({ preventScroll: true }), 60);
}
function wireSprint() {
  $("sp-start").onclick = startSprint;
  $("sp-again").onclick = startSprint;
  $("sp-back").onclick = showLobby;
  setButton($("sp-mic"), "mic", "Say it");
  setButton($("sp-slow"), "turtle"); setButton($("sp-skip"), "skip");
  listenButton($("sp-listen"), () => (spWord() || {}).word || "", 0.9, () => { if (rec && rec.key === "sprint") stopRec("cancel"); });
  $("sp-mic").onclick = sprintSay;
  $("sp-slow").onclick = () => { const e = spWord(); if (e && !rec) say(e.word, 0.6); };
  $("sp-skip").onclick = sprintSkip;
  setButton($("sp-quit"), "close", "Exit");
  $("sp-quit").onclick = quitSprint;
  document.addEventListener("keydown", (e) => {
    if (!$("view-play").classList.contains("on") || $("sp-game").hidden) return;
    if (e.key === "Escape") { e.preventDefault(); quitSprint(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, select, button, a")) return;
    if (e.code === "Space") { e.preventDefault(); sprintSay(); }
    else if (e.key === "l" || e.key === "L") { e.preventDefault(); $("sp-listen").click(); }
    else if (e.key === "s" || e.key === "S") { e.preventDefault(); $("sp-slow").click(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); sprintSkip(); }
  });
}

// ---------- Progress: the stories read, with their stars ----------
function renderShelf() {
  const list = allSessions.filter((s) => Object.keys(s.reads || {}).length).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12);
  const box = $("shelf"); box.textContent = "";
  let total = 0;
  list.forEach((s) => {
    const L = lessonOf(s.lesson), stars = starsOf(s, L); total += stars;
    const tile = el("div", "book" + (stars ? "" : " unfinished"));
    const cov = el("div", "book-cover");
    const sc = L ? scenesOf(L)[0] : null;
    if (sc) { const img = el("img"); img.alt = ""; img.decoding = "async"; img.loading = "lazy"; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sc.svg); cov.appendChild(img); }
    else cov.dataset.icon = "book";
    const st = el("p", "stars"); st.innerHTML = "<i></i><i></i><i></i>"; starsHtml(st, stars);
    tile.append(cov, el("p", "book-t", s.title || (L && L.title) || "Story"), el("p", "book-d", shortDate(s.date) + (stars ? "" : " · not finished")), st);
    tile.setAttribute("aria-label", (s.title || "Story") + ", " + shortDate(s.date) + ": " + stars + " of 3 stars");
    box.appendChild(tile);
  });
  if (!list.length) box.appendChild(el("p", "hint", "Your stories appear here once you read them."));
  $("stories-chip").textContent = total + (total === 1 ? " star" : " stars");
}
function renderRewards(st, sk, badges) {
  const L = st.level;
  $("pg-lvl").textContent = L.level; $("pg-lvl-title").textContent = L.title;
  $("pg-lvl-text").textContent = (L.need - L.into) + " XP to level " + (L.level + 1);
  $("pg-lvl-fill").style.width = Math.round(100 * L.into / L.need) + "%";
  $("pg-total").textContent = st.total.toLocaleString("en-US") + " XP in total · " + st.today + " today";
  $("pg-streak").textContent = sk; $("pg-streak-l").textContent = sk === 1 ? "day in a row" : "days in a row";
  $("pg-best").textContent = "Best: " + Math.max(st.best, sk) + (Math.max(st.best, sk) === 1 ? " day" : " days");
  weekList($("pg-week"), st);
  $("pg-streak-text").textContent = st.today > 0 ? "Today counts. Come back tomorrow to make it " + (sk + 1) + "." : sk > 0 ? "Practice today to keep it going." : "Practice today to start one.";
  const heat = $("heat"); heat.textContent = "";
  heatmapOf(st.xpByDay, TODAY, st.goal).forEach((c) => {
    const i = el("i", "s" + c.shade + (c.future ? " future" : "") + (c.date === TODAY ? " today" : ""));
    if (!c.future) i.title = shortDate(c.date) + ": " + c.xp + " XP";
    heat.appendChild(i);
  });
  const box = $("badges"); box.textContent = "";
  badges.forEach((b) => {
    const card = el("div", "badge" + (b.done ? " done" : ""));
    const ic = el("span", "badge-ic"); ic.dataset.icon = b.done ? b.icon : "lock"; ic.setAttribute("aria-hidden", "true");
    const body = el("div", "badge-body");
    body.append(el("p", "badge-t", b.title), el("p", "badge-d", b.desc));
    if (!b.done) { const tr = el("span", "lvl-track"), f = el("span", "lvl-fill"); f.style.width = Math.round(100 * b.have / b.n) + "%"; tr.appendChild(f); body.append(tr, el("p", "badge-n", b.have.toLocaleString("en-US") + " / " + b.n.toLocaleString("en-US"))); }
    card.append(ic, body); card.setAttribute("aria-label", b.title + ": " + b.desc + (b.done ? ". Unlocked." : ". " + b.have + " of " + b.n + "."));
    box.appendChild(card);
  });
  $("badge-chip").textContent = badges.filter((b) => b.done).length + " of " + badges.length;
  renderShelf();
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
function renderProgress() {
  const done = allSessions.filter((s) => s.accuracy != null).sort((a, b) => (a.date < b.date ? 1 : -1));
  const st = streak();
  $("streak").textContent = st ? st + "-day streak" : "No streak yet";
  $("st-streak").textContent = st; $("st-days").textContent = done.length;
  $("st-acc").textContent = done.length ? Math.round(done.reduce((a, s) => a + s.accuracy, 0) / done.length) + "%" : "–";
  $("st-vocab").textContent = Object.keys(vocabDocs).length;
  const bars = $("bars"); bars.textContent = ""; $("bars-empty").hidden = done.length > 0;
  done.slice(0, 14).forEach((s) => { const r = el("div", "bar"); r.appendChild(el("span", "", s.date)); const t = el("div", "track"), f = el("div", "fill"); f.style.width = s.accuracy + "%"; t.appendChild(f); r.append(t, el("span", "", s.accuracy + "%")); bars.appendChild(r); });
  const tb = $("miss-table"); tb.textContent = "";
  const rows = Object.values(troub).sort((a, b) => (b.misses || 0) - (a.misses || 0)).slice(0, 25);
  if (!rows.length) { const tr0 = el("tr"); const td0 = el("td", "hint", "No missed words recorded yet."); td0.colSpan = 5; tr0.appendChild(td0); tb.appendChild(tr0); }
  rows.forEach((t) => { const tr = el("tr"); tr.append(el("td", "", t.word), el("td", "ipa", (t.coach && t.coach.ipa) || ""), el("td", "num", String(t.misses || 0)), el("td", "num", String(t.hits || 0)), el("td", "date", shortDate(t.last))); tb.appendChild(tr); });
  tb.closest("table").classList.toggle("no-sound", !rows.some((t) => t.coach && t.coach.ipa));
}

function shortDate(key) {
  if (!key) return "";
  const d = new Date(key + "T12:00:00");
  return isNaN(d) ? key : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
  if (!pics || drawingFor === L.date) return;
  drawingFor = L.date;
  sceneWait(L, true);
  pics.then((out) => {
    L.scenes = out && Array.isArray(out.scenes) ? out.scenes : [];
    delete L.scenesPending;
    save("lessons", L.date, L);
    sceneWait(L, false);
    // The story on screen may be a fresh copy of L (a sync or an import reloads it): give it the pictures.
    if (lesson && lesson.date === L.date) { if (lesson !== L) { lesson.scenes = L.scenes; delete lesson.scenesPending; } insertScenes(); }
    renderShelf();
  }).catch(() => {
    sceneWait(L, false); // the story works without pictures; they are asked for again next time the app opens
  }).finally(() => { if (drawingFor === L.date) drawingFor = ""; });
}
function sceneWait(L, on) {
  if (!lesson || lesson.date !== L.date) return;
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
function makeLesson() {
  if (!sample || making) return;
  making = true;
  const b = $("make-lesson"); b.hidden = false; b.disabled = true; b.textContent = "Writing your story…";
  status("Claude is writing today's story. This can take up to a minute.");
  const hard = hardList().slice(0, 8).map((t) => t.word).join(", ") || "none yet";
  const recent = store.all("lessons").sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 7).map((l) => l.title).filter(Boolean).join("; ") || "none";
  const prompt = "Create today's English lesson for a Spanish-speaking senior QA engineer practising reading aloud. Level: natural C1 prose with exactly 7 C2-level words. " +
    "Topic: alternate between everyday life and software/QA work" + (currentHoliday() ? " (" + currentHoliday().story + ")" : "") + "; avoid these recent titles: " + recent + ". Reuse some of the learner's difficult words if natural: " + hard + ". No digits, write numbers as words. American spelling.\n" +
    "Reply with only a JSON object with these fields:\n" +
    '"title": string; "level": "C1 + C2 words"; "topic": string;\n' +
    '"sentences": array of 9 to 11 sentences forming one story (12 to 22 words each);\n' +
    '"sentencesEs": array with a natural Latin American Spanish translation of each sentence, same order;\n' +
    '"vocab": array of 7 objects {"word","inStory" (exact form used in the story),"ipa" (General American, between slashes),"say" (respelling for Spanish speakers, stressed syllable in CAPITALS),"pos","level" ("C1" or "C2"),"meaning" (short English definition),"es" (Spanish translation),"noteEs" (1 or 2 short sentences IN SPANISH on how the word is used: nuance, typical collocations, false friends or a pronunciation trap),"example" (a new sentence),"exampleEs" (its Spanish translation),"icon" (one emoji that pictures the word)};\n' +
    '"hard": array of 5 or 6 other words from the story (not in vocab) that Spanish speakers often mispronounce, such as silent letters, -ed endings, th, schwa or stress traps, each {"word" (exact form used in the story),"ipa" (General American, between slashes),"say" (respelling for Spanish speakers, stressed syllable in CAPITALS)};\n' +
    '"focus": {"title" (one pronunciation point present in the story),"tip" (2 sentences in Spanish),"items": array of 5 to 7 {"text" (word or minimal pair from the story),"note" (IPA and a 3 to 6 word cue)}};\n' +
    '"drills": array of 4 {"prompt" (sentence with ____ for one vocab word),"options" (4 strings),"answer" (one of the options),"why" (one short sentence),"whyEs" (one or two sentences IN SPANISH explaining the answer and why the other options do not fit)};\n' +
    '"speak": one open question related to the story;\n' +
    '"speakHelpEs": IN SPANISH, one sentence on how to structure the answer plus 3 useful English phrases, each followed by its Spanish meaning in parentheses.';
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
  sample.askJSON(prompt, { effort: "medium", onText }).then((L) => {
    if (!L || !Array.isArray(L.sentences) || !L.sentences.length) throw { code: "invalid_json" };
    const before = lesson, prev = session;
    L.date = TODAY; L.source = "app"; lesson = L; lessonIsToday = true; status("");
    delete L.scenes; L.scenesPending = true;
    save("lessons", TODAY, L);
    session = dayCarried(prev, before);
    saveSession(); combo = 0; showCombo(); // a run of good sentences does not carry over to another story
    renderLesson(); seedVocab(); renderDue(); renderProgress();
    startPics(L.title, L.sentences);
    finishScenes(L, pics);
  }).catch((e) => {
    status(aiError(e, "Today's story"));
  }).finally(() => {
    making = false; b.disabled = false; b.textContent = "Create today's story"; updateAIButtons();
  });
}

// ---------- settings ----------
function refreshAI() {
  sample = createAI(getSetting("apiKey", ""), getSetting("model", DEFAULT_MODEL));
  if (sample) (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => warmUp());
}
function renderSettings() {
  const sel = $("set-model"); sel.textContent = "";
  MODELS.forEach((m) => { const o = el("option", "", m.label); o.value = m.id; sel.appendChild(o); });
  sel.value = getSetting("model", DEFAULT_MODEL);
  $("set-key").value = getSetting("apiKey", "");
  $("set-auto").checked = getSetting("autoLesson", true);
  $("set-pause").value = getSetting("pause", "long");
  $("set-expect").checked = getSetting("expectWords", true);
  $("set-buddy").checked = getSetting("buddy", true);
  fillCountry();
  $("set-season").value = seasonSetting();
  const gs = $("set-goal");
  if (!gs.options.length) GOALS.forEach((g) => { const o = el("option", "", g.label + ": " + g.xp + " XP a day (" + GOAL_HINT[g.xp] + ")"); o.value = g.xp; gs.appendChild(o); });
  gs.value = String(goal());
  $("set-sounds").checked = getSetting("sounds", true);
  const chip = $("ai-chip"); chip.textContent = sample ? "Connected" : "No API key"; chip.className = "chip " + (sample ? "good" : "mark");
  const info = $("dev-info"); info.textContent = "";
  const platformName = { web: "Web browser", ios: "Mac app" }[PLATFORM] || PLATFORM;
  [
    "Platform: " + platformName,
    "Microphone (speech recognition): " + (dict ? "available" : "not available"),
    "Voice (text to speech): " + (ttsAvailable() ? "available" : "not available"),
    "Claude: " + (sample ? "connected with " + sample.model : "no API key"),
  ].forEach((t) => info.appendChild(el("li", "", t)));
}
function wireSettings() {
  $("set-goal").onchange = () => { setSettings({ dailyGoal: +$("set-goal").value }); renderGame({ silent: true }); };
  $("set-sounds").onchange = () => { setSettings({ sounds: $("set-sounds").checked }); G.setSounds($("set-sounds").checked); G.chime("badge"); };
  $("set-pause").onchange = () => setSettings({ pause: $("set-pause").value });
  $("set-expect").onchange = () => setSettings({ expectWords: $("set-expect").checked });
  $("set-buddy").onchange = () => { setSettings({ buddy: $("set-buddy").checked }); showBuddy($("set-buddy").checked); };
  $("set-season").onchange = () => { setSettings({ season: $("set-season").value }); dressUp(); redrawBuddy(); };
  $("set-country").onchange = () => {
    const was = byId(seasonSetting()), patch = { country: $("set-country").value };
    if (was && was.country) patch.season = "auto"; // a preview of the old country's holiday ends
    setSettings(patch); fillCountry(); $("set-season").value = seasonSetting(); dressUp(); redrawBuddy();
  };
  $("log-copy").onclick = async () => {
    const box = $("log-text"), msg = $("log-msg");
    const text = micLog();
    if (!text) { msg.textContent = "The log is empty. Read a sentence first."; box.hidden = true; return; }
    box.value = text; box.hidden = false;
    try { await navigator.clipboard.writeText(text); msg.textContent = "Copied. Paste it in your message (⌘V)."; }
    catch (e) { box.focus(); box.select(); msg.textContent = "Selected below: press ⌘C to copy it."; }
  };
  $("set-save").onclick = async () => {
    try { await setSettings({ apiKey: $("set-key").value.trim(), model: $("set-model").value, autoLesson: $("set-auto").checked }); }
    catch (e) { $("set-msg").textContent = "Could not save: this device's storage is full. Free some space and try again."; return; }
    refreshAI(); renderSettings(); updateAIButtons();
    $("set-msg").textContent = sample ? "Saved." : "Saved. Without an API key you can still use the starter story and the stories you already have.";
    if (sample && statusKey === "nokey") status(""); // the "add your key" note is done
    if (sample && !lessonIsToday && getSetting("autoLesson", true)) makeLesson();
  };
  $("set-test").onclick = async () => {
    const ai = createAI($("set-key").value.trim(), $("set-model").value);
    if (!ai) { $("set-msg").textContent = "Enter an API key first."; return; }
    $("set-msg").textContent = "Testing…";
    try { await ai.ask("Reply with the single word: ready"); $("set-msg").textContent = "Connected. Press Save to keep this key."; }
    catch (e) {
      $("set-msg").textContent = e && e.code === "bad_key"
        ? "The API key was rejected. Copy it again from console.anthropic.com and paste it here."
        : aiError(e, "The test").replace(" could not be created.", " failed.").replace(" in Settings.", " here.");
    }
  };
  $("exp-btn").onclick = async () => {
    try { await saveTextFile("daily-english-backup-" + TODAY + ".json", JSON.stringify(store.exportAll(), null, 1)); $("data-msg").textContent = "Backup ready."; }
    catch (e) { $("data-msg").textContent = "The backup could not be saved."; }
  };
  $("imp-btn").onclick = () => $("imp-file").click();
  $("imp-file").onchange = async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      const n = await store.importAll(JSON.parse(await f.text()));
      $("data-msg").textContent = "Imported " + n + " records.";
      loadFromStore();
    } catch (e) { $("data-msg").textContent = "That file is not a Daily English backup."; }
  };
}

// ---------- sync between devices: a secret gist on the learner's GitHub ----------
// Each write is sent a few seconds later; the app takes in what changed elsewhere when it opens,
// when it comes back to the front and on Sync now. The newer record wins, and a day's
// session read on two devices keeps both (core/sync.js).
let syncing = null, syncAgain = false, syncTimer = 0, syncAt = 0, booted = false;
const syncToken = () => getSetting("syncToken", "");
function syncNow() {
  const token = syncToken(); if (!token) return Promise.resolve(null);
  if (syncing) { syncAgain = true; return syncing; }
  clearTimeout(syncTimer); syncTimer = 0;
  const p = (async () => {
    let id = getSetting("syncGist", ""), remote = null;
    if (id) { try { remote = await readGist(token, id); } catch (e) { if (!e || e.code !== "not_found") throw e; id = ""; } }
    if (!id) { const g = await findGist(token); if (g) { id = g.id; await setSettings({ syncGist: g.id, syncUrl: g.url }); remote = await readGist(token, id); } }
    const { merged, pull, push } = mergeSides(store.exportSync(), remote || {});
    if (pull.length) await store.applySync(merged, pull);
    const payload = { app: "daily-english", version: 1, savedAt: new Date().toISOString(), data: merged.data, stamps: merged.stamps };
    let pushed = push;
    if (!id) { const g = await createGist(token, payload); await setSettings({ syncGist: g.id, syncUrl: g.url }); pushed = true; }
    else if (push) await writeGist(token, id, payload);
    await setSettings({ syncLast: new Date().toISOString(), syncError: "" });
    return { pulled: pull.length, pushed };
  })();
  syncing = p;
  p.catch((e) => setSettings({ syncError: (e && e.code) || "error" })).finally(() => {
    syncing = null; syncAt = Date.now(); renderSync();
    if (syncAgain) { syncAgain = false; syncAndRefresh(); }
  });
  return p;
}
// Syncs, then shows what came in. During a take or a reading the reload waits until it ends, so the
// copies in memory never stay older than the store (a later save would put the old copy back).
let refreshPending = false;
function syncAndRefresh() {
  return syncNow().then((r) => { if (booted && r && r.pulled) { refreshPending = true; refreshIfIdle(); } return r; });
}
function refreshIfIdle() {
  if (!refreshPending || rec || flow) return;
  refreshPending = false; loadFromStore();
}
function syncSoon() {
  if (!syncToken() || !booted) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncAndRefresh().catch(() => {}); }, 8000);
}
function syncMessage(code) {
  return {
    bad_token: "GitHub rejected the token. Create a new one with the gist permission and paste it here.",
    no_permission: "This token cannot use gists. Create one with the gist permission (classic token) or Gists: read and write (fine-grained).",
    rate_limited: "GitHub is limiting requests right now. Try again in a few minutes.",
    offline: "No connection to GitHub. Your progress stays on this device and syncs next time.",
    bad_file: "The sync gist was changed by hand and can no longer be read. Delete it on GitHub, then press Sync now.",
  }[code] || "Sync failed (" + code + "). Your progress stays on this device.";
}
function renderSync() {
  const on = !!syncToken(), err = getSetting("syncError", ""), last = getSetting("syncLast", ""), url = getSetting("syncUrl", "");
  const chip = $("sync-chip"); chip.textContent = !on ? "Off" : err ? "Paused" : "On"; chip.className = "chip " + (!on ? "" : err ? "miss" : "good");
  $("sync-token").value = getSetting("syncToken", "");
  $("sync-now").disabled = !on; $("sync-off").hidden = !on;
  $("sync-save").textContent = on ? "Save token" : "Connect";
  const link = $("sync-link"); link.hidden = !(on && url); if (url) link.href = url;
  if (syncing) return;
  $("sync-msg").textContent = !on ? "" : err ? syncMessage(err)
    : last ? "Last synced " + new Date(last).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "." : "";
}
function wireSync() {
  store.onChange(syncSoon);
  $("sync-save").onclick = async () => {
    const token = $("sync-token").value.trim();
    if (!token) { $("sync-msg").textContent = "Paste a GitHub token first."; return; }
    const changed = token !== syncToken();
    await setSettings(changed ? { syncToken: token, syncGist: "", syncUrl: "", syncError: "" } : { syncError: "" });
    $("sync-msg").textContent = "Connecting to GitHub…"; renderSync();
    try {
      const r = await syncAndRefresh();
      $("sync-msg").textContent = "Connected. " + (r.pulled ? r.pulled + (r.pulled === 1 ? " record" : " records") + " came from your other devices." : "Your progress is saved in your gist.");
    } catch (e) { $("sync-msg").textContent = syncMessage((e && e.code) || "error"); }
  };
  $("sync-now").onclick = async () => {
    $("sync-msg").textContent = "Syncing…";
    try {
      const r = await syncAndRefresh();
      $("sync-msg").textContent = "Synced. " + (r.pulled ? r.pulled + (r.pulled === 1 ? " record" : " records") + " came from your other devices." : "Everything is up to date.");
    } catch (e) { $("sync-msg").textContent = syncMessage((e && e.code) || "error"); }
  };
  $("sync-off").onclick = async () => {
    clearTimeout(syncTimer);
    await setSettings({ syncToken: "", syncGist: "", syncUrl: "", syncLast: "", syncError: "" });
    renderSync(); $("sync-msg").textContent = "Sync is off on this device. Your gist stays on GitHub.";
  };
  document.addEventListener("visibilitychange", () => {
    if (!syncToken()) return;
    if (document.hidden) { if (syncTimer) syncNow().catch(() => {}); } // send what is waiting
    else if (Date.now() - syncAt > 60000) syncAndRefresh().catch(() => {});
  });
}

// ---------- a new day ----------
// The Mac app and a browser tab can stay open overnight. When the date changes, today's practice must
// count for the new day: a new session, that day's story, its holiday look and its reviews. During a take,
// a reading or a Sound Sprint round it waits until they end.
function showDate() { $("today-date").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); }
function checkDay() {
  if (!booted || dateKey(new Date()) === TODAY) return;
  if (rec || flow || sp) { setTimeout(checkDay, 15000); return; }
  TODAY = dateKey(new Date());
  showDate(); dressUp(); redrawBuddy();
  combo = 0; showCombo();
  applyBundled(); loadFromStore();
}

// ---------- routing ----------
const TABS = ["today", "play", "review", "progress", "settings"];
function route() {
  let h = (location.hash || "#today").slice(1); if (TABS.indexOf(h) < 0) h = "today";
  // A new tab opens at its top, not at the scroll position of the tab left behind.
  const changed = !$("view-" + h).classList.contains("on");
  if (changed) { clearTimeout(resultsTimer); closeResults(); if (rec && rec.key === "sprint") stopRec("cancel"); }
  if (h === "play" && !sp && $("sp-end").hidden) showLobby();
  TABS.forEach((t) => $("view-" + t).classList.toggle("on", t === h));
  if (changed && booted) window.scrollTo(0, 0);
  document.querySelectorAll("nav.tabs a").forEach((a) => { if (a.dataset.tab === h) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  if (h !== "today") { if (rec) stopRec("cancel"); endFlow(); }
  if (h === "settings") { renderSettings(); renderSync(); }
  if (h === "review") renderHard();
  if (statusKey === "nokey") $("status").hidden = h === "settings";
}

// ---------- load ----------
// Stories written outside the app (src/lessons/bundled/<date>.json) are saved once, the first time
// a version that carries them opens. A different story that was already read on that date is left
// alone, so the results saved for it still match its sentences. A file with a higher "rev" is an
// update (for example, illustrations added): it only replaces the same story, never another one.
const BUNDLED = Object.values(import.meta.glob("./lessons/bundled/*.json", { eager: true, import: "default" }));
function bundledKey(L) { return L.date + (L.rev ? "@" + L.rev : ""); }
function applyBundled() {
  if (window.__noBundled) return; // the drills start from an empty profile
  const done = getSetting("bundledApplied", []);
  const fresh = BUNDLED.filter((L) => L && L.date && !done.includes(bundledKey(L)));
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
  // Stories bundled ahead of time (the rest of the week) wait for their day.
  const latest = store.all("lessons").filter((l) => !(l.date > TODAY)).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (todays) { lesson = todays; lessonIsToday = true; }
  else if (latest) { lesson = latest; lessonIsToday = false; }
  else { lesson = JSON.parse(JSON.stringify(STARTER)); lessonIsToday = false; }
  const mine = allSessions.find((s) => s.date === TODAY);
  session = !mine ? newSession()
    : (mine.lesson === lesson.date && (!mine.sig || mine.sig === storySig(lesson)))
      ? { date: TODAY, reads: mine.reads || {}, missed: mine.missed || [], drills: mine.drills || {}, speak: mine.speak || "", fixed: mine.fixed || [], reviews: mine.reviews || [], bonus: mine.bonus || 0, claimed: mine.claimed || [], chest: !!mine.chest, combo: mine.combo || 0, sprint: Object.assign({ xp: 0, best: 0, plays: 0, right: 0 }, mine.sprint) }
      : dayCarried(mine, lessonOf(mine.lesson)); // today's reads were on another story: keep what the day earned
  renderLesson(); seedVocab(); renderDue(); renderHard(); renderProgress();
  renderGame({ silent: true });
  if (lessonIsToday && lesson.scenesPending && sample && Array.isArray(lesson.sentences)) {
    // Ask for the pictures once: a reload while they are being drawn only shows the placeholder again.
    if (drawingFor === lesson.date) sceneWait(lesson, true);
    else finishScenes(lesson, askScenes(lesson.title, lesson.sentences));
  }
  if (!lessonIsToday) {
    if (sample && getSetting("autoLesson", true)) makeLesson();
    else if (sample) status("Today's story is not ready yet. This is the latest one. You can create today's story now.", { key: "notready-" + TODAY });
    else status("Add your Anthropic API key to get a new story every day. Until then, practice with this one.", { key: "nokey", action: { label: "Open Settings", href: "#settings" } });
  }
}

// ---------- holiday looks (season.js) ----------
// The old Christmas setting "on" now means automatic.
function seasonSetting() { const v = getSetting("season", "auto"); return v === "on" ? "auto" : v; }
// The learner's country, for its own holidays: picked in Settings, or found on this device
// (its time zone, then its language's region). Nothing is sent anywhere.
function countrySetting() { return getSetting("country", "auto"); }
function country() {
  const v = countrySetting();
  return v === "auto" ? detectCountry() : COUNTRIES[v] ? v : null;
}
// The country list in Settings, and the country's holidays under "Try a holiday now".
const localGroup = typeof document !== "undefined" ? document.createElement("optgroup") : null;
function fillCountry() {
  const sel = $("set-country"), found = detectCountry();
  if (!sel.options.length) {
    sel.appendChild(Object.assign(document.createElement("option"), { value: "auto" }));
    sel.appendChild(Object.assign(document.createElement("option"), { value: "none", textContent: "None: only the general holidays" }));
    Object.entries(COUNTRIES).sort((a, b) => a[1].name.localeCompare(b[1].name))
      .forEach(([code, c]) => sel.appendChild(Object.assign(document.createElement("option"), { value: code, textContent: c.name })));
  }
  sel.options[0].textContent = "Automatic: " + (found ? COUNTRIES[found].name : "not found on this device");
  sel.value = COUNTRIES[countrySetting()] || countrySetting() === "none" ? countrySetting() : "auto";
  const c = country(), mine = holidaysOf(c);
  localGroup.innerHTML = "";
  if (mine.length) {
    localGroup.label = "Holidays in " + COUNTRIES[c].name;
    mine.forEach((h) => localGroup.appendChild(Object.assign(document.createElement("option"), { value: h.id, textContent: h.name })));
    const season = $("set-season"); season.insertBefore(localGroup, season.querySelector("optgroup[label='Special event']"));
  } else localGroup.remove();
  $("country-hint").textContent = (c ? "Holidays in " + COUNTRIES[c].name + (mine.length ? ": " + mine.map((h) => h.name).join(", ") + ". " : ". ") : "No country: only the general holidays. ") +
    "Automatic finds your country from this device's time zone; nothing is sent anywhere. The general holidays stay too.";
}
function dressUp() {
  const h = holidayOn(seasonSetting(), new Date(), country());
  applyHoliday(h);
  renderHoliday();
}
// The banner on Today and the line in Settings that says which holiday is on and which comes next.
function renderHoliday() {
  const h = currentHoliday(), box = $("hol-banner");
  box.hidden = !h;
  if (h) {
    const when = countdown(h), w = holidayWord(h);
    $("hol-k").textContent = h.days <= 0 ? "Holiday" : "Coming up";
    $("hol-name").textContent = h.days <= 0 ? h.greet : h.name;
    $("hol-when").innerHTML = "";
    if (h.days > 0) $("hol-when").append(when, Object.assign(document.createElement("span"), { className: "hol-date", textContent: " · " + h.at.toLocaleDateString("en-US", { month: "long", day: "numeric" }) }));
    $("hol-en").innerHTML = icon("speaker") + "<span></span>";
    $("hol-en").lastChild.textContent = w.en;
    $("hol-es").textContent = w.es;
    $("hol-word").setAttribute("aria-label", "Holiday word: " + w.en + " (" + w.es + "). Play it");
    $("hol-word").title = w.es + " · tap to hear it";
  }
  const n = nextHoliday(new Date(), country()), v = seasonSetting(), hint = $("season-hint");
  const base = "As a holiday gets close, the app takes its colors, something falls behind the page, lights hang under the top bar and Ravncito wears a hat and sneakers in its colors. Today shows a countdown and a holiday word. With reduced motion turned on in your system, nothing falls.";
  let now = "";
  if (v === "auto") now = (h ? "Now: " + h.name + ". " : "") + (n ? "Next: " + n.name + ", from " + n.starts.toLocaleDateString("en-US", { month: "long", day: "numeric" }) + ". " : "");
  else if (byId(v)) now = "Showing " + byId(v).name + " now. Choose Automatic to follow the calendar. ";
  hint.textContent = now + base;
}

async function init() {
  window.addEventListener("hashchange", route);
  showDate();
  $("coach-btn").onclick = coach;
  $("make-lesson").onclick = makeLesson;
  $("done-fix").onclick = () => goToCard("fix-card");
  $("done-again").onclick = () => { endFlow(); readFrom(0); };
  await openStore();
  wireStatus(); wireReader(); wireSpeak(); wireSettings(); wireSync(); wireResults(); wireSprint();
  dressUp();
  $("hol-word").onclick = () => { const w = $("hol-en").textContent; if (w) say(w); };
  mountBuddy($("buddy")); showBuddy(getSetting("buddy", true));
  G.unlockAudio(); G.setSounds(getSetting("sounds", true)); G.setQuiet(() => !!rec);
  $("buddy-btn").onclick = buddyTip;
  refreshAI();
  try { dict = await createDictation(); } catch (e) { dict = null; }
  if (dict) wireDictation();
  // Take in what other devices saved before showing today's story (at most a few seconds).
  if (syncToken()) {
    const first = syncNow();
    first.then(() => {}, (e) => { if (e && (e.code === "bad_token" || e.code === "no_permission")) status("Sync is paused: " + syncMessage(e.code), { key: "syncbad", action: { label: "Open Settings", href: "#settings" } }); });
    await Promise.race([first.catch(() => {}), delay(6000)]);
    first.then((r) => { if (booted && r && r.pulled) { refreshPending = true; refreshIfIdle(); } }, () => {});
  }
  applyBundled();
  loadFromStore();
  route();
  showFirstSentence();
  setTimeout(greet, 700);
  booted = true;
  setInterval(checkDay, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkDay(); });
  if (!dict && $("status").hidden) status(micHelp() + " Listening and exercises work here.", { key: "nomic" });

  if (PLATFORM === "web" && "serviceWorker" in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}
init().catch((e) => { console.error(e); status("The app could not start: " + ((e && e.message) || "error")); });
