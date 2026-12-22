// A recording of the learner's own voice during a take, so they can play it back next to the model voice.
// It runs beside the speech recognizer (Chrome lets both use the microphone) and stays in memory only:
// nothing is saved or sent. Where the device cannot record, start() returns null and the app goes on without it.
export const canRecord = () => typeof navigator !== "undefined" && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof window.MediaRecorder === "function";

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
