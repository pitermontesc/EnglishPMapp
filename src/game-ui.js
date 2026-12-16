// What the rewards look and sound like: "+12 XP" rising from what earned it, the daily goal
// banner, the level-up and badge toasts, full-window confetti and short chimes.
// None of it blocks the page: celebrations float above it and fade out by themselves, so a
// hands-free reading goes on underneath.
import { isXmas, XMAS_COLORS } from "./season.js";

const REDUCED = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

// ---------- sounds ----------
// Short sine chimes made on the spot (no files). quiet() says when not to play: while the
// microphone is open, a chime could end up in the recording.
let ctx = null, soundsOn = true, quiet = () => false;
export function setSounds(on) { soundsOn = !!on; }
export function setQuiet(fn) { quiet = fn; }
function audio() {
  if (ctx) return ctx;
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
  try { ctx = new A(); } catch (e) { ctx = null; }
  return ctx;
}
// Browsers start audio only after a tap: wake the context on the first one.
export function unlockAudio() {
  const wake = () => { const c = audio(); if (c && c.state === "suspended") c.resume().catch(() => {}); };
  addEventListener("pointerdown", wake, { once: true, capture: true });
  addEventListener("keydown", wake, { once: true, capture: true });
}
const TUNES = {
  ok: [[659, 0], [880, 0.07]],
  perfect: [[784, 0], [988, 0.07], [1319, 0.14]],
  combo: [[880, 0], [1109, 0.06], [1319, 0.12], [1760, 0.18]],
  goal: [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3], [1319, 0.42]],
  level: [[392, 0], [523, 0.12], [659, 0.24], [784, 0.36], [1047, 0.5], [1047, 0.62]],
  badge: [[988, 0], [1319, 0.09], [1976, 0.2]],
  tap: [[1200, 0]],
  streak: [[440, 0], [587, 0.08], [880, 0.16], [1175, 0.26]],
  claim: [[1047, 0], [1319, 0.06], [1568, 0.12], [2093, 0.2]],
  chest: [[392, 0], [494, 0.09], [587, 0.18], [784, 0.27], [988, 0.36], [1175, 0.45], [1568, 0.56]],
  miss: [[330, 0], [262, 0.12]],
  star0: [[784, 0], [1175, 0.05]],
  star1: [[880, 0], [1319, 0.05]],
  star2: [[988, 0], [1480, 0.05], [1976, 0.12]],
};
// shift: semitones up (a streak climbs the scale). kind "none": no sound.
export function chime(kind, shift = 0) {
  if (kind === "none" || !soundsOn || quiet()) return;
  const c = audio(); if (!c || c.state !== "running") return;
  const notes = TUNES[kind] || TUNES.ok, t0 = c.currentTime + 0.01;
  const out = c.createGain(); out.gain.value = 0.11; out.connect(c.destination);
  notes.forEach(([f, at]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.value = f * Math.pow(2, shift / 12);
    g.gain.setValueAtTime(0, t0 + at);
    g.gain.linearRampToValueAtTime(1, t0 + at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + at + 0.32);
    o.connect(g); g.connect(out); o.start(t0 + at); o.stop(t0 + at + 0.35);
  });
}

// ---------- "+12 XP" ----------
// Rises from the thing that earned it toward the goal ring in the top bar.
export function xpPop(anchor, n, extra) {
  if (!anchor || !n) return;
  const r = anchor.getBoundingClientRect();
  const p = el("div", "xp-pop" + (extra ? " combo" : ""));
  p.setAttribute("aria-hidden", "true");
  p.append(el("b", "", "+" + n + " XP"));
  if (extra) p.append(el("span", "", extra));
  p.style.left = Math.round(r.left + r.width / 2) + "px";
  p.style.top = Math.round(r.top) + "px";
  document.body.appendChild(p);
  const ring = document.getElementById("hud-goal");
  setTimeout(() => { p.remove(); if (ring) { ring.classList.remove("bump"); void ring.offsetWidth; ring.classList.add("bump"); } }, REDUCED() ? 900 : 1150);
}

// ---------- toasts ----------
let stack = null;
function toastStack() {
  if (stack && stack.isConnected) return stack;
  stack = el("div", "toasts"); stack.setAttribute("role", "status"); stack.setAttribute("aria-live", "polite");
  document.body.appendChild(stack); return stack;
}
// On wide screens the toasts sit just under the top bar, so the goal ring stays in sight.
function placeStack(st) {
  const bar = document.querySelector(".topbar");
  st.style.top = innerWidth > 640 && bar ? Math.round(bar.getBoundingClientRect().bottom + 12) + "px" : "";
}
// kind: "goal" | "level" | "badge". Click or tap to dismiss early.
export function toast({ kind, icon, kicker, title, text, ms = 4200 }) {
  const t = el("div", "toast " + (kind || ""));
  const ic = el("span", "toast-ic"); if (icon) ic.dataset.icon = icon; ic.setAttribute("aria-hidden", "true");
  const body = el("div", "toast-body");
  if (kicker) body.appendChild(el("p", "toast-k", kicker));
  body.appendChild(el("p", "toast-t", title));
  if (text) body.appendChild(el("p", "toast-x", text));
  t.append(ic, body);
  const close = () => { if (!t.isConnected) return; t.classList.add("out"); setTimeout(() => t.remove(), REDUCED() ? 0 : 260); };
  t.onclick = close;
  const st = toastStack(); placeStack(st); st.appendChild(t);
  setTimeout(close, ms);
  return t;
}

// ---------- confetti over the whole window ----------
export function burst(from = "top", count = 120) {
  if (REDUCED()) return;
  const cv = el("canvas", "burst"); cv.setAttribute("aria-hidden", "true"); document.body.appendChild(cv);
  const w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = h * dpr;
  const c = cv.getContext("2d"); if (!c) { cv.remove(); return; } c.scale(dpr, dpr);
  const colors = isXmas() ? XMAS_COLORS : ["#f8e3a0", "#fbdb87", "#ffffff", "#7fd6a8", "#b9a3ff"];
  const bits = Array.from({ length: count }, (_, i) => {
    const side = from === "sides" ? (i % 2 ? 1 : -1) : 0;
    return {
      x: side ? (side < 0 ? -10 : w + 10) : w * (0.2 + Math.random() * 0.6), y: side ? h * 0.55 : -10,
      vx: side ? -side * (260 + Math.random() * 420) : (Math.random() - 0.5) * 420, vy: side ? -380 - Math.random() * 420 : 80 + Math.random() * 260,
      r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, s: 6 + Math.random() * 7, c: colors[i % colors.length],
    };
  });
  const t0 = performance.now(); let last = t0;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000), age = (now - t0) / 1000; last = now;
    c.clearRect(0, 0, w, h); c.globalAlpha = Math.max(0, 1 - Math.max(0, age - 2.2) / 0.8);
    bits.forEach((b) => {
      b.vy += 560 * dt; b.vx *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      c.save(); c.translate(b.x, b.y); c.rotate(b.r); c.fillStyle = b.c; c.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); c.restore();
    });
    if (age < 3) requestAnimationFrame(tick); else cv.remove();
  };
  requestAnimationFrame(tick);
}

// ---------- a ring that fills to a share ----------
export function ring(node, share) { node.style.setProperty("--p", Math.round(Math.max(0, Math.min(1, share)) * 100)); }

// ---------- counting up a number ----------
export function countTo(node, from, to, fmt = (v) => String(v)) {
  if (REDUCED() || from === to) { node.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 700;
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    node.textContent = fmt(v);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
