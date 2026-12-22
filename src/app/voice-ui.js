// Hear yourself: the last recording of each sentence the learner read (in the story, in Review or in their own
// text), with buttons to play it back and to compare it with the model voice right after. Recordings live in
// memory for this visit only (platform/voice-rec.js) and never leave the device.
import { app } from "./ctx.js";
import { getSetting } from "../platform/storage.js";
import { canRecord } from "../platform/voice-rec.js";
import { modelAudio } from "../platform/tts.js";
import { pitchTrack, profile, compareMelody, bridge } from "../core/pitch.js";
import { el, setButton } from "../ui/dom.js";

const clips = new Map(); // sentence text → Promise<{ url, blob } | null>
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
  clips.set(text, blobPromise.then((b) => (b && b.size ? { url: URL.createObjectURL(b), blob: b } : null), () => null));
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

// ---- intonation ----
// The melody of a recording: decoded, then its pitch curve (core/pitch.js). Cached per recording.
const melodies = new WeakMap();
async function melodyOf(buf) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  try {
    const audio = await ctx.decodeAudioData(buf);
    return profile(pitchTrack(audio.getChannelData(0), audio.sampleRate));
  } finally { ctx.close && ctx.close().catch(() => {}); }
}
const models = new Map(); // text → Promise<profile | null>
function modelMelody(text) {
  if (!models.has(text)) { const a = modelAudio(text); models.set(text, a ? a.then(melodyOf).catch(() => null) : Promise.resolve(null)); }
  return models.get(text);
}
async function yourMelody(text) {
  const c = await (clips.get(text) || Promise.resolve(null));
  if (!c || !c.blob) return null;
  if (!melodies.has(c)) melodies.set(c, c.blob.arrayBuffer().then(melodyOf).catch(() => null));
  return melodies.get(c);
}
// Whether the model voice of a text is a recording, so its melody can be shown.
export const hasModelVoice = (text) => modelAudio(text) !== null;

const css = (name, fallback) => (getComputedStyle(document.documentElement).getPropertyValue(name) || "").trim() || fallback;
// Two curves on one canvas: the model's (muted) and yours (accent), from the start to the end of the speech.
function drawMelody(canvas, model, you) {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth || 320, h = canvas.clientHeight || 110;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const g = canvas.getContext("2d"); if (!g) return;
  g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
  const all = model.concat(you).filter((v) => v != null), top = Math.max(4, ...all.map(Math.abs)) * 1.1;
  const y = (v) => h / 2 - (v / top) * (h / 2 - 6);
  g.strokeStyle = css("--line", "#333"); g.lineWidth = 1; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.setLineDash([]);
  const line = (p, color, width) => {
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = g.lineCap = "round";
    g.beginPath(); let pen = false;
    p.forEach((v, i) => { const x = 4 + (i / (p.length - 1)) * (w - 8); if (v == null) { pen = false; return; } if (pen) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); pen = true; });
    g.stroke();
  };
  line(model, css("--muted", "#8a8a8a"), 2);
  line(you, css("--accent", "#f5a524"), 2.5);
}
// The panel under the buttons: the two curves, a match score and one tip.
async function showMelody(text, panel) {
  panel.hidden = false; panel.textContent = "";
  panel.appendChild(el("p", "small hint", "Working out the melody…"));
  const [model, you] = await Promise.all([modelMelody(text), yourMelody(text)]);
  panel.textContent = "";
  const cmp = compareMelody(model, you);
  if (!cmp) { panel.appendChild(el("p", "small hint", !you ? "Your recording is too quiet to follow its melody. Read it again a little closer to the microphone." : "The melody of the model voice is not available for this sentence.")); return; }
  const canvas = el("canvas", "melody-plot");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Melody of the model voice and of yours. Match " + cmp.score + "%. " + cmp.tip);
  const key = el("p", "melody-key small");
  key.append(el("span", "mk-model", "Model"), " ", el("span", "mk-you", "You"), " ", el("span", "chip " + (cmp.score >= 70 ? "good" : cmp.score >= 40 ? "mark" : "miss"), "Melody match " + cmp.score + "%"));
  panel.append(key, canvas, el("p", "small melody-tip", cmp.tip));
  requestAnimationFrame(() => drawMelody(canvas, bridge(model), bridge(you)));
}

// "Hear yourself", "Compare" (your voice, then the model) and, when the model voice is a recording, "Melody"
// (both pitch curves) for a sentence with a recording; null without one.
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
  if (hasModelVoice(text)) {
    const mel = el("button", "pill quiet"); setButton(mel, "melody", "Melody");
    mel.title = "Your melody next to the model's: where the voice goes up and down";
    mel.setAttribute("aria-expanded", "false");
    let panel = null;
    mel.onclick = (e) => {
      e.stopPropagation();
      if (!panel) { panel = el("div", "melody"); panel.hidden = true; box.after(panel); }
      const open = panel.hidden;
      mel.setAttribute("aria-expanded", String(open));
      if (open) showMelody(text, panel); else panel.hidden = true;
    };
    box.appendChild(mel);
  }
  return box;
}
