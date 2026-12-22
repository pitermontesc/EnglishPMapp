// The microphone: one take at a time, opened only by a button. It stops by itself after the sentence's last
// word or a silence, reopens the recognizer when the engine quits early, and hands the best text to done().
import { app } from "./ctx.js";
import { getSetting } from "../platform/storage.js";
import { createDictation, diag } from "../platform/speech.js";
import { setBuddy, reactBuddy } from "../buddy.js";
import { words, expectedPhrases as phrasesOf } from "../core/text.js";
import { spokenMs } from "../core/pace.js";
import { pauseFactor as factorOf, takeProgress, silenceWait, createVoiceMeter, bestShown } from "../core/take.js";
import { refreshIfIdle } from "./sync-ui.js";
import { startVoice } from "../platform/voice-rec.js";
import { recordOn } from "./voice-ui.js";

// ---------- microphone ----------
// This device's speech recognizer (null when it has none) and the take being recorded (null when none).
// Other modules import both as live bindings: they always see the current value.
export let dict = null;
export let rec = null;
export async function initMic() {
  try { dict = await createDictation(); } catch (e) { dict = null; }
  if (dict) wireDictation();
  return dict;
}
export function micHelp() {
  if (app.PLATFORM === "web") return "Reading aloud needs speech recognition: open the app in Google Chrome, or use the app for Mac, iPhone or Android.";
  // Android has no recognizer of its own: it borrows Google's (the Google app or Speech Recognition & Synthesis).
  if (app.PLATFORM === "android") return "Speech recognition is not available on this phone. Check that the Google app (or Speech Recognition & Synthesis by Google) is installed and enabled.";
  return "Speech recognition is not available on this device. Check that dictation is enabled in the system settings.";
}
// One recording at a time. o = { key, btn, live, done(text, how, okIdx, ms, clip), target?, onLive?(text), onEmpty?(),
// onRecState?(state) with state "rec" | "closing" | "idle", record?, quiet?, short? }. quiet: ms of silence before a take
// where nothing was said gives up (default 10 s); short: a single word, so the take closes soon after any speech;
// free: ms of silence that end a take of free speech (no target), once something was said. With record (and Settings → Reading allowing it)
// the learner's voice is recorded too: clip is a Promise of the recording (or null), for Hear yourself (app/voice-ui.js).
// With a target sentence the take stops by itself: right after its last word is heard,
// or after a short silence once the learner has started speaking.
export function startRec(o) {
  if (!dict) { app.status(micHelp(), { key: "nomic" }); return false; }
  if (rec) return false; // the previous take is still closing
  app.stopAudio();
  rec = Object.assign({ buf: "", interim: "", how: "auto", spoke: false, stopping: false, restarts: 0, okSet: new Set(), bestOk: -1, bestText: "", timers: {}, meter: createVoiceMeter() }, o);
  if (o.record && recordOn()) rec.voice = startVoice();
  rec.deadline = Date.now() + (10000 + (o.target ? o.target.length : 0) * 1200) * pauseFactor();
  if (o.onRecState) o.onRecState("rec");
  else { rec.label = o.btn.innerHTML; o.btn.textContent = "Stop"; o.btn.classList.add("rec"); }
  if (o.live) { o.live.textContent = "Listening…"; o.live.classList.remove("idle"); o.live.classList.add("listening"); }
  if (o.target) {
    rec.timers.quiet = setTimeout(() => stopWhenQuiet("quiet"), (o.quiet || 10000) * pauseFactor()); // nothing said at all
    rec.timers.max = setTimeout(() => stopRec("auto", "max time for this sentence"), (10000 + o.target.length * 1200) * pauseFactor());
  } else if (o.free) {
    rec.timers.quiet = setTimeout(() => stopWhenQuiet("quiet"), (o.quiet || 8000) * pauseFactor()); // nothing said at all
  }
  setBuddy("listen");
  diag("app start take", o.key, o.target ? o.target.join(" ") : "", { pause: getSetting("pause", "long"), expect: getSetting("expectWords", true), handsFree: app.prefs.handsFree, listenFirst: app.prefs.listenFirst });
  dict.start({ language: "en", phrases: o.phrases }).catch((e) => finishRec(e && e.code));
  return true;
}
export function stopRec(how, why) {
  if (!rec) return;
  const again = rec.stopping; // already closing: only a cancel changes anything, and the recognizer is stopped once
  if (again && how !== "cancel") return;
  rec.how = how; rec.stopping = true;
  if (rec.voice) { if (how === "cancel") rec.voice.cancel(); else if (!rec.clip) rec.clip = rec.voice.stop(); } // the recording ends with the take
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
export function pauseFactor() { return factorOf(getSetting("pause", "long")); }
// The sentence and its words, so Apple's recognizer expects them (Settings → Reading).
export function expectedPhrases(text) { return getSetting("expectWords", true) ? phrasesOf(text) : []; }
export function heardSoFar() { return rec ? (rec.buf + " " + rec.interim).trim() : ""; }
export function onHeard() {
  if (!rec) return;
  const text = heardSoFar();
  if (rec.onLive) rec.onLive(text);
  else if (rec.live) rec.live.textContent = text || "Listening…";
  if (rec.free && text && !rec.target && !rec.stopping) {
    // Free speech (Speak freely, a conversation): a pause this long after speaking ends the take.
    if (!rec.spoke) { rec.spoke = true; clearTimeout(rec.timers.quiet); }
    clearTimeout(rec.timers.silence);
    rec.timers.silence = setTimeout(() => stopWhenQuiet("silence"), rec.free * pauseFactor());
    return;
  }
  if (!rec.target || !text) return;
  // Apple re-ranks its text when the take ends and sometimes drops or changes a word it had
  // already recognized (most often the last one). Keep every word recognized at any moment.
  const p = takeProgress(rec.target, words(text));
  p.okIdx.forEach((i) => rec.okSet.add(i));
  if (p.okIdx.length >= rec.bestOk) { rec.bestOk = p.okIdx.length; rec.bestText = text; }
  if (rec.stopping) return; // results that arrive while closing only update the text
  // For the reading speed: when the first word was recognized and when the last new one was.
  const n = words(text).length, now = Date.now();
  if (!rec.t0) rec.t0 = now;
  if (n > (rec.n || 0)) { rec.n = n; rec.t1 = now; }
  if (!rec.spoke) { rec.spoke = true; clearTimeout(rec.timers.quiet); }
  clearTimeout(rec.timers.silence);
  const full = silenceWait(p.finished, p.coverage, pauseFactor());
  const wait = rec.short ? Math.min(full, 1500 * pauseFactor()) : full; // one word: no need to wait for the rest of a sentence
  diag("app heard", text, { finished: p.finished, coverage: +p.coverage.toFixed(2), wait });
  rec.timers.silence = setTimeout(() => stopWhenQuiet("silence"), wait);
}
// Apple's text can arrive seconds late (its recognizer runs on Apple's servers), so a pause
// in the text is not proof of silence. In the Mac app the microphone level decides: the take
// closes only once the learner's voice has really been quiet for a moment.
export function onLevel(level) {
  if (!rec || rec.stopping) return;
  const v = rec.meter.update(level, Date.now());
  if (v.voice) { if (!rec.v0) rec.v0 = Date.now(); rec.v1 = Date.now(); } // first and last sound of the voice
  // The button's ring follows the voice, so the learner can see the microphone hearing them.
  rec.btn.classList.add("metered");
  rec.btn.style.setProperty("--lvl", v.ring.toFixed(2));
  if (v.voice && rec.live && !heardSoFar() && !rec.hearing) { rec.hearing = true; rec.live.textContent = "Hearing you…"; }
  if (v.changed) diag("app voice", v.voice ? "on" : "off", { level: +level.toFixed(2), floor: +rec.meter.floor.toFixed(2) });
}
export function stopWhenQuiet(why) {
  if (!rec || rec.stopping) return;
  const now = Date.now(), q = rec.meter.quietFor(now, 1000 * pauseFactor());
  if (!q.quiet) {
    diag("app keeps listening: voice heard " + (now - rec.meter.lastVoice) + " ms ago", why);
    rec.timers[why] = setTimeout(() => stopWhenQuiet(why), q.waitMore);
    return;
  }
  stopRec("auto", why + " timer" + (rec.meter.hasLevels ? ", voice quiet for " + (now - rec.meter.lastVoice) + " ms" : " (no mic level)"));
}
export function finishRec(reason) {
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
  if (r.how === "cancel") { if (r.voice) r.voice.cancel(); return; }
  const text = (r.buf + " " + r.interim).trim();
  const clip = r.voice ? (text ? r.clip || r.voice.stop() : (r.voice.cancel(), null)) : null;
  if (!text) {
    if (reason === "not_granted") app.status("The microphone or speech recognition permission is off. Turn it on for Daily English in the system settings (or Chrome's site settings) and try again.");
    else if (reason === "no_microphone") app.status("No microphone was found.");
    else if (reason === "network") app.status("Speech recognition in Chrome needs an internet connection.");
    else if (reason === "unavailable") app.status("Speech recognition is not available right now.");
    else if (r.live) r.live.textContent = "Nothing was heard. Try again a little closer to the microphone.";
    if (r.target && !reason) reactBuddy("tilt", "I didn't hear you. Try again a little closer to the mic.");
    if (r.onEmpty) r.onEmpty();
    return;
  }
  app.status("");
  // Show and grade Apple's most complete version of the take when the final text lost words.
  const shown = bestShown(r.target, text, words(text), r.bestText, r.bestOk);
  diag("app grade", shown, shown !== text ? "(final was: " + text + ")" : "");
  r.done(shown, r.how, Array.from(r.okSet), spokenMs(r), clip);
}
// Simple start/stop toggle used by the word rows and Speak freely.
export function toggleRec(o) {
  if (rec) { if (rec.key === o.key) stopRec("manual"); return; }
  app.endFlow();
  startRec(o);
}
export function wireDictation() {
  dict.onFinal((e) => { if (rec) { rec.buf = (rec.buf + " " + e.text).trim(); rec.interim = ""; onHeard(); } });
  dict.onPartial((e) => {
    if (!rec) return;
    rec.interim = e.text || ""; onHeard();
  });
  dict.onLevel((e) => onLevel(e.level));
  dict.onState((e) => { if (e.state === "idle") finishRec(e.reason); });
}
