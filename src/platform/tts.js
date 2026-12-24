// Text-to-speech. Texts of the bundled stories have clips recorded with a neural voice
// (scripts/make-audio.mjs). Everything else, on the web, is spoken by that same neural voice made in the browser
// (platform/neural.js) once it has loaded; until then, in the apps (Apple and Android) and wherever it cannot
// run, by the most natural system voice the device has (core/voices.js), or the one chosen in Settings.
// speak() resolves when the voice finishes ("end"), is interrupted ("cancelled"),
// or cannot play ("error" / "unavailable"), so callers can chain sentences.
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import CLIPS from "../lessons/audio.json";
import { audioKey } from "../core/audiokey.js";
import { chooseVoice, rankVoices } from "../core/voices.js";
import { planChunks } from "../core/voiceplan.js";
import { neuralReady, neuralUsable, loadNeural, neuralClip, neuralPace } from "./neural.js";

const NATIVE = Capacitor.isNativePlatform();
let webVoice = null;
let nativeVoice = -1; // index in the system's list of voices; -1 is the system's default
let current = null; // { finish } of the utterance playing now
// "natural" (the neural voice on the web), "auto" (the best system voice) or a system voice's voiceURI.
let pref = "auto";

function pickWebVoice() {
  if (!("speechSynthesis" in window)) return null;
  const c = chooseVoice(speechSynthesis.getVoices(), pref);
  return c ? c.v : null;
}
if (!NATIVE && typeof window !== "undefined" && "speechSynthesis" in window) {
  webVoice = pickWebVoice();
  speechSynthesis.onvoiceschanged = () => { webVoice = pickWebVoice(); };
}

let nativeList = null;
function nativeVoices() {
  if (!nativeList) nativeList = TextToSpeech.getSupportedVoices().then((r) => (r && r.voices) || [], () => []);
  return nativeList;
}
function pickNativeVoice() {
  return nativeVoices().then((list) => {
    const c = chooseVoice(list, pref);
    // Android names its voices by code ("en-us-x-sfg-local"); its default is already good, so keep it unless chosen.
    const chosen = pref !== "auto" && pref !== "natural" && c && (c.v.voiceURI === pref || c.v.name === pref);
    nativeVoice = c && (chosen || Capacitor.getPlatform() === "ios") ? c.index : -1;
  });
}

// The voice setting: "natural", "auto" or a voiceURI. On the web, "natural" starts loading the neural voice.
export function setVoicePref(p) {
  pref = p || "auto";
  if (NATIVE) { pickNativeVoice(); return; }
  webVoice = pickWebVoice();
  if (pref === "natural" && neuralUsable()) loadNeural();
}
export const voicePref = () => pref;
// Whether the natural voice speaks now (chosen, and loaded).
export const naturalOn = () => !NATIVE && pref === "natural" && neuralReady();

// The American English voices this device offers, best first: [{ v, index, score }].
export function deviceVoices() {
  if (NATIVE) return nativeVoices().then(rankVoices);
  if (!("speechSynthesis" in window)) return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(rankVoices(now));
  return new Promise((res) => setTimeout(() => res(rankVoices(speechSynthesis.getVoices())), 600));
}

// Long text is spoken sentence by sentence: Chrome cuts off single utterances after ~15 s.
export function chunks(text) {
  return String(text).match(/[^.!?]+[.!?]*["”’)]*\s*/g) || [String(text)];
}

export function ttsAvailable() { return NATIVE || "speechSynthesis" in window || CLIPS.length > 0; }

// ---- recorded clips ----
const clipKeys = new Set(CLIPS);
const blobs = new Map(); // key -> Promise<object URL>; fetched once, so the service worker can keep them offline
let player = null;

function clipKey(text) {
  if (typeof window !== "undefined" && window.__noClips) return null;
  const k = audioKey(text);
  return clipKeys.has(k) ? k : null;
}
function clipUrl(k) {
  if (!blobs.has(k)) {
    const p = fetch(`./audio/${k}.m4a`).then((r) => (r.ok ? r.blob() : Promise.reject(new Error("HTTP " + r.status)))).then((b) => URL.createObjectURL(b));
    p.catch(() => blobs.delete(k)); // try again next time
    blobs.set(k, p);
  }
  return blobs.get(k);
}
// The recorded model voice of a text as raw audio (for the intonation curve), or null when it has no clip.
export function modelAudio(text) {
  const k = clipKey(text);
  return k ? clipUrl(k).then((url) => fetch(url)).then((r) => r.arrayBuffer()) : null;
}
// Loads the clip ahead of time, so it starts at once when it is played.
export function preload(text) { const k = clipKey(text); if (k) clipUrl(k).catch(() => {}); }

function playClip(k, rate, finish, fallback) {
  clipUrl(k).then((url) => {
    if (!current || current.finish !== finish) return; // stopped while loading
    const a = new Audio(url);
    a.preservesPitch = true; a.playbackRate = rate;
    player = a;
    a.onended = () => finish("end");
    a.onplaying = () => { if (current && current.finish === finish) { current.clip = a; current.started = performance.now(); } };
    a.onerror = () => { if (player === a) { player = null; fallback(); } };
    a.play().catch(() => { if (player === a) { player = null; fallback(); } });
  }, () => { if (current && current.finish === finish) fallback(); });
}

export function speak(text, rate = 1) {
  stop();
  return new Promise((resolve) => {
    let done = false, safety = null;
    const finish = (how) => {
      if (done) return;
      done = true; clearTimeout(safety);
      if (current && current.finish === finish) current = null;
      resolve(how);
    };
    finish.safety = (t) => { safety = t; };
    current = { finish, text: String(text), started: 0, est: 400 + (String(text).length * 62) / rate, clip: null, progress: null, boundary: null };
    const k = clipKey(text);
    if (k) { playClip(k, rate, finish, () => system(text, rate, finish)); return; }
    if (naturalOn()) { neural(text, rate, finish); return; }
    if (!NATIVE && pref === "natural" && neuralUsable()) loadNeural();
    system(text, rate, finish);
  });
}

// The natural voice plays through Web Audio, each piece scheduled to start exactly where the one before ends, so
// nothing is left between them but the short pause the plan gives it (core/voiceplan.js). The context is
// unlocked on the first touch or key, as browsers ask.
let actx = null;
let voiceNodes = []; // the pieces scheduled now, stopped by stop()
function audioCtx() {
  if (!actx) { const C = window.AudioContext || window.webkitAudioContext; try { actx = C ? new C() : null; } catch (e) { actx = null; } }
  if (actx && actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
if (!NATIVE && typeof window !== "undefined") {
  const unlock = () => { if (pref === "natural") audioCtx(); };
  window.addEventListener("pointerdown", unlock, { capture: true, passive: true });
  window.addEventListener("keydown", unlock, { capture: true });
}

// The pieces are all queued at once (the worker makes them one after another, never idle); each is scheduled as
// soon as it is ready. If one fails, the system voice says the rest once the pieces already playing are done.
function neural(text, rate, finish) {
  const all = String(text);
  const ac = audioCtx();
  if (!ac) { system(text, rate, finish); return; }
  if (ac.state !== "running") {
    // A new context may take a moment to start; if the browser keeps it locked, the system voice speaks.
    Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 400))]).catch(() => {}).then(() => {
      if (!current || current.finish !== finish) return;
      if (ac.state === "running") playNeural(ac, all, rate, finish); else system(text, rate, finish);
    });
    return;
  }
  playNeural(ac, all, rate, finish);
}
function playNeural(ac, all, rate, finish) {
  const speed = Math.max(0.5, Math.min(2, rate));
  const plan = planChunks(all, { k: neuralPace(), speed });
  if (!plan.length) { finish("end"); return; }
  const alive = () => !!current && current.finish === finish;
  const jobs = plan.map((c) => neuralClip(c.t, speed, alive, c.pause));
  const placed = []; // { start, speech, at, len }
  let end = 0;
  current.progress = () => {
    const t = ac.currentTime; let at = 0;
    for (const p of placed) { if (t < p.start) break; at = p.at + p.len * Math.min(1, (t - p.start) / (p.speech || 1)); }
    return all.length ? Math.min(1, at / all.length) : 0;
  };
  const after = (f) => setTimeout(f, Math.max(0, (end - ac.currentTime) * 1000));
  const place = (j) => {
    if (!alive()) return;
    jobs[j].then((clip) => {
      if (!alive()) return;
      const buf = ac.createBuffer(1, clip.samples.length, clip.rate);
      buf.copyToChannel(clip.samples, 0);
      const src = ac.createBufferSource();
      src.buffer = buf; src.connect(ac.destination);
      const start = Math.max(ac.currentTime + 0.03, end);
      src.start(start);
      voiceNodes.push(src);
      const lastOne = j === jobs.length - 1;
      src.onended = () => { voiceNodes = voiceNodes.filter((n) => n !== src); if (lastOne && alive()) finish("end"); };
      if (!current.started) current.started = performance.now() + (start - ac.currentTime) * 1000;
      placed.push({ start, speech: clip.speech, at: plan[j].at, len: plan[j].len });
      end = start + buf.duration;
      if (!lastOne) place(j + 1);
    }, () => after(() => { if (alive()) { current.progress = null; system(all.slice(plan[j].at), rate, finish); } }));
  };
  place(0);
}

function system(text, rate, finish) {
  if (current && current.finish === finish) current.started = performance.now();
  if (NATIVE) {
    TextToSpeech.speak({ text: String(text), lang: "en-US", rate, voice: nativeVoice, category: "playback" })
      .then(() => finish("end"), () => finish("error"));
    return;
  }
  if (!("speechSynthesis" in window)) { finish("unavailable"); return; }
  const parts = chunks(text).map((p) => p.trim()).filter(Boolean);
  let from = 0;
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part), at = String(text).indexOf(part, from);
    from = at < 0 ? from : at + part.length;
    u.onboundary = (e) => { if (e.name === "word" && current && current.finish === finish && at >= 0) current.boundary = (at + e.charIndex) / String(text).length; };
    u.lang = "en-US"; u.rate = rate;
    if (webVoice) u.voice = webVoice;
    if (i === parts.length - 1) u.onend = () => finish("end");
    u.onerror = (e) => finish(e && e.error === "interrupted" ? "cancelled" : "error");
    speechSynthesis.speak(u);
  });
  // Chrome sometimes never fires onend; never wait longer than a slow reading would take.
  finish.safety(setTimeout(() => finish("end"), 2500 + (String(text).length * 110) / rate));
}

// How far the voice is through the text being spoken, 0 to 1 (null when nothing plays), so
// the app can follow along word by word. Exact for recorded clips; for system voices it uses
// the word boundaries the browser reports, or an estimate from the time spoken.
export function speakProgress() {
  const c = current; if (!c || !c.started) return c ? { text: c.text, at: 0 } : null;
  if (c.progress) return { text: c.text, at: c.progress() }; // the natural voice
  if (c.clip) {
    const d = c.clip.duration;
    return { text: c.text, at: d && isFinite(d) ? Math.min(1, c.clip.currentTime / d) : 0 };
  }
  if (c.boundary != null) return { text: c.text, at: c.boundary };
  return { text: c.text, at: Math.min(0.98, (performance.now() - c.started) / c.est) };
}

export function stop() {
  const c = current; current = null;
  if (c) c.finish("cancelled");
  if (player) { const a = player; player = null; a.onended = a.onerror = null; try { a.pause(); } catch (e) { /* not playing */ } }
  if (voiceNodes.length) { const ns = voiceNodes; voiceNodes = []; ns.forEach((n) => { n.onended = null; try { n.stop(); } catch (e) { /* not started */ } }); }
  if (NATIVE) { TextToSpeech.stop().catch(() => {}); return; }
  try { speechSynthesis.cancel(); } catch (e) { /* no audio */ }
}
