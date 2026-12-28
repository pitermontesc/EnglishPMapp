// The reading buddy on the reading bar: Ravncito (Ravn's mascot), or Blacky the puppy or Michi the kitty (pets.js).
// He mirrors what the app is doing (listening, talking, checking) and reacts to results.
// The puppet and its motions come from ./ravncito (see its README); this file only maps app
// events to them and draws him in a small canvas.
import { track, drawRavncito } from "./ravncito/anim.js";
import { ANIMATIONS } from "./ravncito/anim.js";
import { headTop, sparks, zzz, thinkDots, featherBurst } from "./ravncito/stage.js";
import { spriteToScreen } from "./ravncito/puppet.js";
import { currentHoliday, drawHat, COSTUMES } from "./season.js";
import { spriteSpace, NEUTRAL } from "./ravncito/puppet.js";
import legLUrl from "./ravncito/legL.png";
import legRUrl from "./ravncito/legR.png";
import { drawPet, petHeadTop, petHatPoints, PETS } from "./pets.js";

const MOTION = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const reduced = () => !!(MOTION && MOTION.matches); // read live: the system setting can change while the app is open
if (MOTION && MOTION.addEventListener) MOTION.addEventListener("change", () => kick());
// Persistent states and the motion each one plays.
const BASE = { idle: "idle", listen: "inspect", talk: "talk", think: "think", sleep: "sleep", cheer: "cheer" };
// One-shot reactions.
const REACT = { wave: "wave", happy: "jump_happy", nod: "nod", tilt: "tilt", shake: "shake", eureka: "eureka", hop: "hop", surprised: "surprised" };
const SLEEP_AFTER = 60000; // ms without any input before he dozes off

let root = null, cv = null, ctx = null, bubble = null, legs = null;
let t0 = 0, beats = [], base = "idle", baseOpts,  reactUntil = 0, fx = [], raf = 0, lastFrame = 0;
let enabled = true, inView = true, lastInput = Date.now(), sayTimer = 0, sleepTimer = 0;
let geo = { w: 120, h: 136, x: 64, y: 128, scale: 0.3 };
// Which buddy sits on the reading bar: Ravncito the raven, Blacky the puppy or Michi the kitty.
let kind = "ravncito";
export const BUDDIES = { ravncito: "Ravncito", puppy: PETS.puppy.name, kitty: PETS.kitty.name };
export function setBuddyKind(k) { kind = BUDDIES[k] ? k : "ravncito"; if (root) root.dataset.kind = kind; redrawBuddy(); }
export function buddyName() { return BUDDIES[kind]; }

const now = () => (performance.now() - t0) / 1000;
const durOf = (anim) => (ANIMATIONS[anim] && ANIMATIONS[anim].dur) || 1;

export function mountBuddy(el) {
  root = el; cv = el.querySelector("canvas"); bubble = el.querySelector(".buddy-say");
  if (!cv || !cv.getContext) return;
  ctx = cv.getContext("2d");
  t0 = performance.now();
  legs = { legL: new Image(), legR: new Image() };
  legs.legL.onload = legs.legR.onload = () => draw();
  legs.legL.src = legLUrl; legs.legR.src = legRUrl;
  beats = [{ at: 0, anim: "idle", extra: { flip: -1 } }];
  size();
  addEventListener("resize", size);
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { inView = es[es.length - 1].isIntersecting; kick(); }).observe(root);
  document.addEventListener("visibilitychange", kick);
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((ev) => addEventListener(ev, wake, { passive: true, capture: true }));
  sleepTimer = setInterval(maybeSleep, 5000);
  root.dataset.state = "idle";
  kick();
}

function size() {
  if (!cv) return;
  const small = matchMedia("(max-width: 640px)").matches;
  geo = small ? { w: 104, h: 120, x: 56, y: 113, scale: 0.25 } : { w: 136, h: 156, x: 72, y: 147, scale: 0.34 };
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  cv.width = Math.round(geo.w * dpr); cv.height = Math.round(geo.h * dpr);
  cv.style.width = geo.w + "px"; cv.style.height = geo.h + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

// Keep at most the beat before the current one (for the crossfade) and drop scheduled ones.
function push(anim, opts, at = now()) {
  beats = beats.filter((b) => b.at <= at);
  if (beats.length > 2) beats = beats.slice(-2);
  beats.push({ at, anim, opts, extra: { flip: -1 } });
}

export function setBuddy(state, opts) {
  if (!root || !BASE[state]) return;
  if (state === base && state !== "talk") return;
  base = state; baseOpts = opts; root.dataset.state = state;
  const t = now();
  if (t < reactUntil) { // a reaction is playing: change what he returns to afterwards
    beats = beats.filter((b) => b.at <= t);
    push(BASE[state], opts, reactUntil);
  } else push(BASE[state], opts);
  if (state === "sleep") fx.push({ kind: "zzz", at: t });
  kick();
}

export function reactBuddy(kind, text, ms) {
  if (!root) return;
  const anim = REACT[kind]; if (!anim) return;
  const t = now(), d = durOf(anim) + 0.25;
  push(anim);
  push(BASE[base] || "idle", baseOpts, t + d);
  reactUntil = t + d;
  root.dataset.mood = kind;
  if (kind === "happy" || kind === "eureka") fx.push({ kind: "sparks", at: t + 0.35 });
  if (kind === "happy") fx.push({ kind: "feathers", at: t + 0.7 });
  if (text) sayBuddy(text, ms);
  kick();
}

export function sayBuddy(text, ms = 3800) {
  if (!bubble) return;
  clearTimeout(sayTimer);
  bubble.textContent = text;
  bubble.classList.remove("on"); void bubble.offsetWidth; // restart the pop-in
  bubble.classList.add("on");
  sayTimer = setTimeout(() => bubble.classList.remove("on"), ms);
}
export function buddyState() { return base; }
export function hushBuddy() { if (bubble) { clearTimeout(sayTimer); bubble.classList.remove("on"); } }

export function showBuddy(on) {
  enabled = !!on;
  if (root) root.hidden = !enabled;
  kick();
}

function wake() {
  lastInput = Date.now();
  if (base === "sleep") setBuddy("idle");
}
function maybeSleep() {
  if (base !== "idle" || !enabled || document.hidden) return;
  if (Date.now() - lastInput > SLEEP_AFTER) setBuddy("sleep");
}

export function redrawBuddy() { kick(); if (!running()) draw(); }

// ---------- drawing ----------
function running() { return enabled && inView && !document.hidden && !reduced(); }
function kick() {
  if (!ctx) return;
  if (running()) { if (!raf) raf = requestAnimationFrame(frame); }
  else draw(reduced() ? now() + 5 : undefined);
}
function frame(ts) {
  raf = 0;
  if (!running()) return;
  if (ts - lastFrame > 30) { lastFrame = ts; draw(); } // about 30 frames a second is plenty
  raf = requestAnimationFrame(frame);
}

function draw(at) {
  if (!ctx || !legs || !beats.length) return;
  const t = at == null ? now() : at;
  const { w, h, x, y, scale } = geo;
  ctx.clearRect(0, 0, w, h);
  const p = track(beats, t);
  p.y = (p.y || 0) * 0.45; // small hops: he lives on a narrow ledge
  p.x = (p.x || 0) * 0.5;
  const hol = currentHoliday();
  if (kind !== "ravncito") { drawPetFrame(t, p, hol); return; }
  const cos = hol && COSTUMES[hol.costume];
  if (cos) { ctx.save(); spriteSpace(ctx, x, y, scale, Object.assign({}, NEUTRAL, p)); cos.back(ctx); ctx.restore(); }
  drawRavncito(ctx, shoesFor(hol), x, y, scale, p, { rim: { blur: 14, color: "rgba(248, 227, 160, 0.45)" }, between: cos ? (c, q) => cos.front(c, q, t) : undefined });
  const head = headTop(x, y, scale, p);
  if (hol && !cos) hat(x, y, scale, p);
  fx = fx.filter((f) => t - f.at < 2.5 || (f.kind === "zzz" && base === "sleep"));
  for (const f of fx) {
    const u = t - f.at;
    if (f.kind === "sparks") sparks(ctx, [head[0], head[1] + 6], u, { scale: scale * 0.9, life: 0.6 });
    else if (f.kind === "feathers") featherBurst(ctx, [x, y - 10], u, { scale: scale * 0.8, count: 5, life: 1.4 });
    else if (f.kind === "zzz") zzz(ctx, [head[0] - 16, head[1] + 4], u, { scale: scale * 0.9, font: "Inter, sans-serif" });
  }
  if (base === "think") thinkDots(ctx, [head[0] - 28, head[1] + 2], t, { scale: scale * 0.8 });
}

// Blacky or Michi: the same pose and effects; a holiday colors the collar and puts the hat on their head.
function drawPetFrame(t, p, hol) {
  const { x, y, scale } = geo;
  drawPet(ctx, kind, x, y, scale, p, t, { collar: hol && hol.shoes ? hol.shoes[0] : null });
  const head = petHeadTop(x, y, scale, p);
  if (hol) {
    const [top, low] = petHatPoints(x, y, scale, p), dx = top[0] - low[0], dy = top[1] - low[1], n = Math.hypot(dx, dy) || 1;
    drawHat(ctx, hol.hat, top, [dx / n, dy / n], -(p.flip ?? 1), scale * 78, hol.flag);
  }
  fx = fx.filter((f) => t - f.at < 2.5 || (f.kind === "zzz" && base === "sleep"));
  for (const f of fx) {
    const u = t - f.at;
    if (f.kind === "sparks") sparks(ctx, [head[0], head[1] + 6], u, { scale: scale * 0.9, life: 0.6 });
    else if (f.kind === "zzz") zzz(ctx, [head[0] - 16, head[1] + 4], u, { scale: scale * 0.9, font: "Inter, sans-serif" });
  }
  if (base === "think") thinkDots(ctx, [head[0] - 28, head[1] + 2], t, { scale: scale * 0.8 });
}

// His sneakers in the holiday's colors: the gray upper takes the first color and the orange sole the
// second; the outline and the dark leg stay. Shading is kept: darker grays go toward the outline,
// lighter ones toward white. Painted once per holiday.
let shoes = { key: "", legs: null };
function shoesFor(hol) {
  const spec = hol && hol.shoes;
  if (!spec) return legs;
  if (shoes.key === hol.id) return shoes.legs;
  if (!legs.legL.naturalWidth || !legs.legR.naturalWidth) return legs;
  try { shoes = { key: hol.id, legs: { legL: paintShoe(legs.legL, spec), legR: paintShoe(legs.legR, spec) } }; }
  catch { shoes = { key: hol.id, legs }; }
  return shoes.legs;
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function paintShoe(img, [upper, sole]) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  const line = [50, 50, 50], white = [255, 255, 255], up = rgb(upper), so = rgb(sole);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], gr = px[i + 1], b = px[i + 2], a = px[i + 3];
    if (a < 200) continue; // soft edge: leave it
    const L = (r * 299 + gr * 587 + b * 114) / 1000;
    if (L < 58) continue; // outline and leg
    const hi = Math.max(r, gr, b), warm = (hi - Math.min(r, gr, b)) / hi > 0.25 && r > gr;
    const [base, mid, top] = warm ? [so, 190, 230] : [up, 92, 185];
    const out = L <= mid ? mix(line, base, clamp01((L - 50) / (mid - 50))) : mix(base, white, 0.7 * clamp01((L - mid) / (top - mid)));
    px[i] = out[0]; px[i + 1] = out[1]; px[i + 2] = out[2];
  }
  g.putImageData(d, 0, 0);
  return c;
}

// The holiday's hat, following his head: placed from two points of the head sprite.
function hat(x, y, scale, p) {
  const top = spriteToScreen(x, y, scale, p, [134, 10], "head"), low = spriteToScreen(x, y, scale, p, [134, 60], "head");
  const dx = top[0] - low[0], dy = top[1] - low[1], n = Math.hypot(dx, dy) || 1;
  drawHat(ctx, currentHoliday().hat, top, [dx / n, dy / n], -(p.flip ?? 1), scale * 78, currentHoliday().flag);
}
