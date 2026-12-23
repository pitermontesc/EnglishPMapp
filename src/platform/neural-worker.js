// Runs the natural voice (Kokoro) off the page's thread, so the app never freezes while it makes a sentence.
// Messages in: { type: "load" } and { type: "say", id, text, speed }. Out: { type: "progress", file, loaded,
// total }, { type: "ready" }, { type: "failed", error }, { type: "audio", id, wav } and { type: "error", id, error }.
import { KokoroTTS } from "kokoro-js";
import { env } from "@huggingface/transformers";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE = "af_heart"; // the voice of the recorded clips
let tts = null;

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
      const wav = audio.toWav();
      self.postMessage({ type: "audio", id: data.id, wav }, [wav]);
    } catch (e) { self.postMessage({ type: "error", id: data.id, error: String((e && e.message) || e) }); }
  }
};
