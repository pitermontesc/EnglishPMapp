// The natural voice on the web: Kokoro, the open neural voice the bundled stories were recorded with
// (scripts/make-audio.mjs), running in the browser. Everything Claude writes (Talk replies, Ask, new
// stories, coaching) can then be heard in that same voice instead of the browser's robotic one.
//
// The model (about 90 MB) downloads once from Hugging Face and the browser keeps it. It runs in a worker
// (neural-worker.js), so the page never freezes, and it is fast enough only when the page is cross-origin
// isolated (several threads): sw.js adds the headers for that, so it works in Chrome, Edge and Firefox once
// the service worker serves the page. Elsewhere tts.js keeps the system voice.

let worker = null, loading = null, ready = false, state = "off", pct = 0;
const listeners = new Set();
const set = (s, p) => { state = s; if (p != null) pct = p; listeners.forEach((f) => { try { f(state, pct); } catch (e) { /* a listener failed */ } }); };

// Whether this browser can run it well: isolated (threads), with WebAssembly and module workers.
export const neuralUsable = () => typeof window !== "undefined" && !!window.crossOriginIsolated && typeof WebAssembly === "object" && typeof Worker === "function" && !window.__noNeural;
export const neuralReady = () => ready;
// "off" (not started), "loading" (pct 0 to 100), "ready" or "failed".
export const neuralState = () => ({ state, pct });
export function onNeural(f) { listeners.add(f); return () => listeners.delete(f); }

const waiting = new Map(); // job id -> { resolve, reject }
let nextId = 1;

// Downloads and starts the model once; resolves true when it is ready.
export function loadNeural() {
  if (ready) return Promise.resolve(true);
  if (loading) return loading;
  if (!neuralUsable()) return Promise.resolve(false);
  set("loading", 0);
  const files = new Map();
  loading = new Promise((resolve) => {
    try { worker = new Worker(new URL("./neural-worker.js", import.meta.url), { type: "module" }); } catch (e) { worker = null; }
    if (!worker) { loading = null; set("failed"); resolve(false); return; }
    const fail = (why) => {
      console.warn("Natural voice unavailable:", (why && (why.error || why.message)) || why);
      try { worker.terminate(); } catch (e) { /* gone */ }
      worker = null; loading = null; ready = false;
      waiting.forEach((w) => w.reject({ code: "failed" })); waiting.clear();
      set("failed"); resolve(false);
    };
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.type === "progress" && data.total) {
        files.set(data.file, [data.loaded || 0, data.total]);
        let got = 0, all = 0; files.forEach(([l, t]) => { got += l; all += t; });
        const p = Math.min(99, Math.round((got / all) * 100));
        if (p !== pct) set("loading", p);
      } else if (data.type === "ready") { ready = true; set("ready", 100); resolve(true); }
      else if (data.type === "failed") fail(data);
      else if (data.type === "audio" || data.type === "error") {
        const w = waiting.get(data.id); if (!w) return;
        waiting.delete(data.id);
        if (data.type === "audio") w.resolve(data.wav); else w.reject({ code: "error", message: data.error });
      }
    };
    worker.postMessage({ type: "load" });
  });
  return loading;
}

// One sentence at a time, in order: a job is sent to the worker only when the one before it is done.
let queue = Promise.resolve();
const made = new Map(); // "speed|text" -> Promise<object URL>
const KEEP = 40;

// The audio of a short text (a sentence) as an object URL. alive(): the job is skipped if it is still waiting
// when the voice moved on, so a stopped reply does not hold up the next one.
export function neuralClip(text, speed = 1, alive = () => true) {
  const key = speed.toFixed(2) + "|" + text;
  if (made.has(key)) { const p = made.get(key); made.delete(key); made.set(key, p); return p; }
  const job = queue.then(() => {
    if (!alive()) throw { code: "cancelled" };
    if (!worker || !ready) throw { code: "failed" };
    const id = nextId++;
    return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker.postMessage({ type: "say", id, text, speed }); });
  }).then((wav) => URL.createObjectURL(new Blob([wav], { type: "audio/wav" })));
  queue = job.catch(() => {});
  made.set(key, job);
  job.catch(() => { if (made.get(key) === job) made.delete(key); });
  while (made.size > KEEP) { const [k, p] = made.entries().next().value; made.delete(k); p.then((u) => URL.revokeObjectURL(u), () => {}); }
  return job;
}
