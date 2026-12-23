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
import { neuralReady, neuralUsable, loadNeural, neuralClip } from "./neural.js";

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
    current = { finish, text: String(text), started: 0, est: 400 + (String(text).length * 62) / rate, clip: null, part: null, boundary: null };
    const k = clipKey(text);
    if (k) { playClip(k, rate, finish, () => system(text, rate, finish)); return; }
    if (naturalOn()) { neural(text, rate, finish); return; }
    if (!NATIVE && pref === "natural" && neuralUsable()) loadNeural();
    system(text, rate, finish);
  });
}

// The natural voice: sentence by sentence, the next one made while the current one plays. If it fails, the
// system voice says the rest.
function neural(text, rate, finish) {
  const all = String(text), parts = [];
  let from = 0;
  chunks(all).forEach((p) => {
    const t = p.trim(); if (!t) return;
    const at = all.indexOf(t, from), pos = at < 0 ? from : at;
    parts.push({ t, at: pos }); from = pos + t.length;
  });
  if (!parts.length) { finish("end"); return; }
  const alive = () => !!current && current.finish === finish;
  const speed = Math.max(0.5, Math.min(2, rate));
  const made = [];
  const get = (i) => made[i] || (made[i] = neuralClip(parts[i].t, speed, alive));
  const rest = (j) => { if (alive()) { current.clip = null; current.part = null; } if (alive()) system(parts.slice(j).map((p) => p.t).join(" "), rate, finish); };
  let i = 0;
  const next = () => {
    if (!alive()) return;
    if (i >= parts.length) { finish("end"); return; }
    const j = i++;
    const clip = get(j);
    if (j + 1 < parts.length) get(j + 1);
    clip.then((url) => {
      if (!alive()) return;
      const a = new Audio(url);
      player = a;
      a.onended = () => { if (player === a) player = null; next(); };
      a.onplaying = () => { if (alive()) { current.clip = a; current.part = { at: parts[j].at, len: parts[j].t.length }; if (!current.started) current.started = performance.now(); } };
      a.onerror = () => { if (player === a) { player = null; rest(j); } };
      a.play().catch(() => { if (player === a) { player = null; rest(j); } });
    }, () => rest(j));
  };
  next();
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
  if (c.clip) {
    const d = c.clip.duration, f = d && isFinite(d) ? Math.min(1, c.clip.currentTime / d) : 0;
    // The natural voice plays one sentence at a time: place it in the whole text.
    if (c.part && c.text.length) return { text: c.text, at: Math.min(1, (c.part.at + f * c.part.len) / c.text.length) };
    return { text: c.text, at: f };
  }
  if (c.boundary != null) return { text: c.text, at: c.boundary };
  return { text: c.text, at: Math.min(0.98, (performance.now() - c.started) / c.est) };
}

export function stop() {
  const c = current; current = null;
  if (c) c.finish("cancelled");
  if (player) { const a = player; player = null; a.onended = a.onerror = null; try { a.pause(); } catch (e) { /* not playing */ } }
  if (NATIVE) { TextToSpeech.stop().catch(() => {}); return; }
  try { speechSynthesis.cancel(); } catch (e) { /* no audio */ }
}
