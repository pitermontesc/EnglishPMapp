// Hear yourself: the last recording of each sentence the learner read (in the story, in Review or in their own
// text), with buttons to play it back and to compare it with the model voice right after. Recordings live in
// memory for this visit only (platform/voice-rec.js) and never leave the device.
import { app } from "./ctx.js";
import { getSetting } from "../platform/storage.js";
import { canRecord } from "../platform/voice-rec.js";
import { el, setButton } from "../ui/dom.js";

const clips = new Map(); // sentence text → Promise<{ url } | null>
const MAX = 40;
let playing = null; // { audio, done }

// Whether takes record the voice: Settings → Reading. On by default on the web; in the apps (Apple and Android)
// the native recognizer owns the microphone and a second recorder can cut it off, so it starts off there.
export const recordOn = () => canRecord() && getSetting("recordVoice", app.PLATFORM === "web");

export function keepClip(text, blobPromise) {
  if (!text || !blobPromise) return;
  const old = clips.get(text);
  if (old) old.then((c) => { if (c) URL.revokeObjectURL(c.url); });
  clips.delete(text);
  clips.set(text, blobPromise.then((b) => (b && b.size ? { url: URL.createObjectURL(b) } : null), () => null));
  while (clips.size > MAX) { const [k, p] = clips.entries().next().value; clips.delete(k); p.then((c) => { if (c) URL.revokeObjectURL(c.url); }); }
}
export const hasClip = (text) => clips.has(text);

export function stopClip() {
  if (!playing) return;
  const p = playing; playing = null;
  try { p.audio.pause(); } catch (e) { /* already stopped */ }
  p.done("cancelled");
}
// Plays the learner's recording of a sentence. Resolves "end", "cancelled", "none" (no recording) or "error".
export async function playClip(text) {
  stopClip();
  const c = await (clips.get(text) || Promise.resolve(null));
  if (!c) return "none";
  return new Promise((resolve) => {
    const audio = new Audio(c.url), me = { audio, done: resolve };
    playing = me;
    const end = (how) => { if (playing === me) playing = null; resolve(how); };
    audio.onended = () => end("end");
    audio.onerror = () => end("error");
    audio.play().catch(() => end("error"));
  });
}

// "Hear yourself" and "Compare" (your voice, then the model) for a sentence with a recording; null without one.
export function clipButtons(text, rate) {
  if (!hasClip(text)) return null;
  const box = el("span", "clip-btns");
  const me = el("button", "pill quiet"), both = el("button", "pill quiet");
  const idle = () => { setButton(me, "ear", "Hear yourself"); setButton(both, "compare", "Compare"); me.classList.remove("playing"); both.classList.remove("playing"); };
  idle();
  me.title = "Play your recording of this sentence";
  both.title = "Your recording, then the model voice";
  let run = 0;
  const go = async (b, withModel) => {
    if (b.classList.contains("playing")) { run++; stopClip(); app.stopAudio(); idle(); return; }
    const n = ++run; idle();
    b.classList.add("playing"); setButton(b, "stop", "Stop");
    const how = await playClip(text);
    if (n === run && withModel && how === "end") await app.say(text, typeof rate === "function" ? rate() : rate || 1);
    if (n === run) idle();
  };
  me.onclick = (e) => { e.stopPropagation(); go(me, false); };
  both.onclick = (e) => { e.stopPropagation(); go(both, true); };
  box.append(me, both);
  return box;
}
