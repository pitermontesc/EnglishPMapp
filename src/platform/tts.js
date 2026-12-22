// Text-to-speech. Texts of the bundled stories have clips recorded with a neural voice
// (scripts/make-audio.mjs); everything else uses the native voices in the apps (Apple and Android) and
// the browser's voices on the web, and so does any clip that fails to load or play.
// speak() resolves when the voice finishes ("end"), is interrupted ("cancelled"),
// or cannot play ("error" / "unavailable"), so callers can chain sentences.
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import CLIPS from "../lessons/audio.json";
import { audioKey } from "../core/audiokey.js";

const NATIVE = Capacitor.isNativePlatform();
let webVoice = null;
let current = null; // { finish } of the utterance playing now

function pickWebVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
  const prefer = [/natural/i, /premium|enhanced/i, /google us english/i, /samantha/i, /ava|allison|aaron|evan|nicky/i];
  for (const re of prefer) { const v = voices.find((x) => re.test(x.name)); if (v) return v; }
  return voices[0] || null;
}
if (!NATIVE && "speechSynthesis" in window) {
  webVoice = pickWebVoice();
  speechSynthesis.onvoiceschanged = () => { webVoice = pickWebVoice(); };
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
    current = { finish, text: String(text), started: 0, est: 400 + (String(text).length * 62) / rate, clip: null, boundary: null };
    const k = clipKey(text);
    if (k) { playClip(k, rate, finish, () => system(text, rate, finish)); return; }
    system(text, rate, finish);
  });
}

function system(text, rate, finish) {
  if (current && current.finish === finish) current.started = performance.now();
  if (NATIVE) {
    TextToSpeech.speak({ text: String(text), lang: "en-US", rate, category: "playback" })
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
  if (c.clip) { const d = c.clip.duration; return { text: c.text, at: d && isFinite(d) ? Math.min(1, c.clip.currentTime / d) : 0 }; }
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
