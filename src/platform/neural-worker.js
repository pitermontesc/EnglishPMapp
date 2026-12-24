// Runs the natural voice (Kokoro) off the page's thread, so the app never freezes while it makes a sentence.
// Messages in: { type: "load" } and { type: "say", id, text, speed, pause }. Out: { type: "progress", file, loaded,
// total }, { type: "ready" }, { type: "failed", error }, { type: "audio", id, samples, rate, speech } and
// { type: "error", id, error }.
import { KokoroTTS } from "kokoro-js";
import { env } from "@huggingface/transformers";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE = "af_heart"; // the voice of the recorded clips
let tts = null;

// Kokoro puts about 0.3 s of silence before each piece and 0.45 s after it: back to back, that is a long pause.
// Keep a breath of it on each side, then the pause the piece asks for (seconds). speech: seconds before that pause.
function trim(s, rate, pause) {
  const quiet = 0.008;
  let a = 0; while (a < s.length && Math.abs(s[a]) < quiet) a++;
  let b = s.length - 1; while (b > a && Math.abs(s[b]) < quiet) b--;
  if (a >= b) return { samples: new Float32Array(Math.round(pause * rate)), speech: 0 };
  a = Math.max(0, a - Math.round(0.02 * rate));
  b = Math.min(s.length, b + 1 + Math.round(0.05 * rate));
  const out = new Float32Array(b - a + Math.round(pause * rate));
  out.set(s.subarray(a, b));
  return { samples: out, speech: (b - a) / rate };
}

self.onmessage = async ({ data }) => {
  if (data.type === "load") {
    try {
      // More threads than the default when the computer has them: sentences come out faster.
      try { env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(8, (self.navigator.hardwareConcurrency || 4) - 2)); } catch (e) { /* keep the default */ }
      tts = await KokoroTTS.from_pretrained(MODEL, {
        dtype: "q8", device: "wasm",
        progress_callback: (e) => { if (e && e.status === "progress") self.postMessage({ type: "progress", file: e.file, loaded: e.loaded, total: e.total }); },
      });
      await tts.generate("Hi.", { voice: VOICE });
      self.postMessage({ type: "ready" });
    } catch (e) { self.postMessage({ type: "failed", error: String((e && e.message) || e) }); }
    return;
  }
  if (data.type === "say") {
    try {
      const audio = await tts.generate(data.text, { voice: VOICE, speed: data.speed || 1 });
      const { samples, speech } = trim(audio.audio, audio.sampling_rate, data.pause || 0);
      self.postMessage({ type: "audio", id: data.id, samples, rate: audio.sampling_rate, speech }, [samples.buffer]);
    } catch (e) { self.postMessage({ type: "error", id: data.id, error: String((e && e.message) || e) }); }
  }
};
