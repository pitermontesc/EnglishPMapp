// A recording of the learner's own voice during a take, so they can play it back next to the model voice.
// It runs beside the speech recognizer and stays in memory only: nothing is saved or sent. Where the device
// cannot record, start() returns null and the app goes on without it.
import { Capacitor } from "@capacitor/core";

// Only computers let the recognizer and a recording share the microphone. On a phone the recording takes it:
// Android's recognizer (in the app and in Chrome) and the iPhone's browser then hear nothing, and Read never
// hears the sentence. So phones read without recording.
export function sharesMic() {
  if (Capacitor.getPlatform() === "android") return false;
  if (Capacitor.isNativePlatform()) return true; // the Apple apps: Apple's recognizer shares it
  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // an iPad asking for the desktop site
  return !(/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || touchMac);
}
export const canRecord = () => typeof navigator !== "undefined" && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof window.MediaRecorder === "function" && sharesMic();

// Starts recording. Returns { stop(): Promise<Blob|null>, cancel() } or null.
export function startVoice() {
  if (!canRecord()) return null;
  const h = { chunks: [], rec: null, stream: null, cancelled: false, stopping: null };
  const release = () => { if (h.stream) h.stream.getTracks().forEach((t) => t.stop()); h.stream = null; };
  h.ready = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then((s) => {
    h.stream = s;
    if (h.cancelled || h.stopping) { release(); return; }
    const r = new MediaRecorder(s); h.rec = r;
    r.ondataavailable = (e) => { if (e.data && e.data.size) h.chunks.push(e.data); };
    r.start();
  }).catch(() => { release(); });
  h.stop = () => {
    if (h.stopping) return h.stopping;
    h.stopping = h.ready.then(() => new Promise((resolve) => {
      const r = h.rec;
      if (!r || r.state === "inactive") { release(); resolve(null); return; }
      r.onstop = () => { release(); resolve(!h.cancelled && h.chunks.length ? new Blob(h.chunks, { type: r.mimeType || "audio/webm" }) : null); };
      try { r.stop(); } catch (e) { release(); resolve(null); }
    }));
    return h.stopping;
  };
  h.cancel = () => { h.cancelled = true; h.stop(); };
  return { stop: h.stop, cancel: h.cancel };
}
