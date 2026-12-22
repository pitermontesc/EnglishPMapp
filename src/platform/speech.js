// Speech-to-text with one interface for every platform:
//   start() / stop(), and callbacks onFinal({text}), onPartial({text}), onState({state:"idle", reason}),
//   onLevel({level}) with the microphone level 0..1 about 15 times a second (the apps only).
// The Apple apps (iPhone, iPad, Mac) use Apple's speech recognizer, the Android app Google's (SpeechRecognizer),
// and the web build Chrome's Web Speech API.
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { SpeechRecognition } from "@capgo/capacitor-speech-recognition";

// Android's recognizer ends a session at the first pause, unlike Apple's. On Android 13+ a segmented session
// keeps it listening across pauses for up to this long; the app still ends each take itself (app/mic.js).
// Where the recognizer ignores it, the session ends at the pause and app/mic.js reopens it for sentences.
const ANDROID_KEEP_LISTENING_MS = 120000;

// Microphone log: timestamped recognizer events of the last takes, kept in memory only, so the
// learner can copy it from Settings when something goes wrong. A VITE_DIAG=1 test build also
// sends each line to a receiver on 127.0.0.1:47613 (that build needs
// NSAppTransportSecurity > NSAllowsLocalNetworking in Info.plist).
const T0 = Date.now();
const LOG = [];
export function micLog() { return LOG.join("\n"); }
export function diag(...a) {
  const line = "[+" + (Date.now() - T0) + "ms] " + a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" ");
  LOG.push(line.length > 400 ? line.slice(0, 400) + "…" : line);
  if (LOG.length > 1500) LOG.splice(0, LOG.length - 1500);
  if (import.meta.env.VITE_DIAG !== "1") return;
  console.log(line);
  // local receiver during tests; native HTTP because the web view blocks capacitor:// -> http://
  CapacitorHttp.post({ url: "http://127.0.0.1:47613/", headers: { "Content-Type": "text/plain" }, data: line }).catch(() => {});
}

export async function createDictation() {
  return Capacitor.isNativePlatform() ? nativeDictation() : webDictation();
}

function handlers() {
  const h = { final() {}, partial() {}, state() {}, level() {} };
  return {
    h,
    api: {
      onFinal(fn) { h.final = fn; },
      onPartial(fn) { h.partial = fn; },
      onState(fn) { h.state = fn; },
      onLevel(fn) { h.level = fn; },
    },
  };
}

async function nativeDictation() {
  let ok = false;
  try { ok = (await SpeechRecognition.available()).available; } catch (e) { ok = false; }
  if (!ok) return null;
  const { h, api } = handlers();
  let active = false, text = "", reason = "", guard = null;

  function finish() {
    if (!active) return;
    active = false; clearTimeout(guard);
    diag("native finish -> final", text);
    if (text.trim()) h.final({ text: text.trim() });
    h.state({ state: "idle", reason });
  }
  await SpeechRecognition.addListener("partialResults", (e) => {
    diag("native partial", { active, matches: e.matches && e.matches[0], acc: e.accumulated, accText: e.accumulatedText });
    if (!active) return;
    const current = (e.matches && e.matches[0]) || "";
    text = e.accumulatedText || [e.accumulated, current].filter(Boolean).join(" ");
    h.partial({ text });
  });
  await SpeechRecognition.addListener("audioLevel", (e) => { if (active) h.level({ level: Number(e.level) || 0 }); });
  await SpeechRecognition.addListener("listeningState", (e) => {
    diag("native state", e);
    if (e.state === "stopped" || e.status === "stopped") finish();
  });
  await SpeechRecognition.addListener("error", (e) => {
    diag("native error", e);
    const code = String((e && e.code) || "").toLowerCase();
    if (code.includes("permission") || code.includes("denied") || code.includes("not_authorized")) reason = "not_granted";
  });

  return Object.assign(api, {
    // opts.phrases: words and phrases the learner is expected to say. Apple's recognizer
    // favors them (contextualStrings), so a word said quietly at the end is still recognized.
    async start(opts = {}) {
      diag("native start: checking permission");
      let perm = await SpeechRecognition.checkPermissions();
      diag("native start: permission", perm);
      if (perm.speechRecognition !== "granted") perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== "granted") throw { code: "not_granted" };
      clearTimeout(guard); // a guard left by the previous take must not end this one
      text = ""; reason = ""; active = true;
      diag("native start: calling plugin start", { expected: (opts.phrases || []).length });
      try {
        await SpeechRecognition.start({
          language: "en-US",
          partialResults: true,
          popup: false,
          addPunctuation: false,
          contextualStrings: opts.phrases || [], // Apple only: Android ignores them
          ...(Capacitor.getPlatform() === "android" ? { keepListeningMs: ANDROID_KEEP_LISTENING_MS } : {}),
        });
        diag("native start: plugin start resolved");
      } catch (e) { active = false; diag("native start failed", e && e.code, e && e.message); throw { code: (e && e.code) || "unavailable" }; }
    },
    async stop() {
      try { await SpeechRecognition.stop(); } catch (e) { /* already stopped */ }
      // After stop() Apple re-checks the audio and sends its final result, often with the
      // last word, up to 2 s later (the plugin's own grace period). Wait past that.
      clearTimeout(guard); // a second stop must not leave the first timer behind
      guard = setTimeout(finish, 3000);
    },
  });
}

function webDictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const { h, api } = handlers();
  let r = null;
  return Object.assign(api, {
    async start() {
      r = new SR();
      r.lang = "en-US"; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
      let reason = "";
      r.onresult = (ev) => {
        let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res.isFinal) h.final({ text: res[0].transcript.trim() + " " });
          else interim += res[0].transcript;
        }
        h.partial({ text: interim });
      };
      r.onerror = (ev) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") reason = "not_granted";
        else if (ev.error === "audio-capture") reason = "no_microphone";
        else if (ev.error === "network") reason = "network";
      };
      r.onend = () => { r = null; h.state({ state: "idle", reason }); };
      r.start();
    },
    async stop() { if (r) r.stop(); },
  });
}
