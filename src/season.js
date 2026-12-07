// The Christmas look: snow falling behind the page, a string of lights under the top bar,
// a Santa hat on Ravncito and festive confetti. "auto" turns it on from December 1 to January 6.
// With reduced motion the lights stay lit and no snow falls.

// Whether the theme is on for this setting ("auto", "on" or "off") and day.
export function xmasOn(setting, date = new Date()) {
  if (setting === "on") return true;
  if (setting === "off") return false;
  const m = date.getMonth(), d = date.getDate();
  return m === 11 || (m === 0 && d <= 6);
}

// A greeting for the day, or "" outside the season.
export function seasonGreeting(date = new Date()) {
  const m = date.getMonth(), d = date.getDate();
  if (m === 11 && (d === 24 || d === 25)) return "Merry Christmas!";
  if ((m === 11 && d === 31) || (m === 0 && d === 1)) return "Happy New Year!";
  if (m === 0) return "Happy New Year!";
  return "Happy holidays!";
}

export const XMAS_COLORS = ["#e2504f", "#f8e3a0", "#ffffff", "#3fa36b", "#fbdb87"];

const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
let on = false, snow = null, lights = null;

export function isXmas() { return on; }

export function applySeason(enable) {
  on = !!enable;
  document.documentElement.toggleAttribute("data-xmas", on);
  if (on) { addLights(); if (!REDUCED) startSnow(); }
  else { if (lights) { lights.remove(); lights = null; } stopSnow(); }
}

// ---------- lights under the top bar ----------
function addLights() {
  if (lights) return;
  const bar = document.querySelector(".topbar"); if (!bar) return;
  lights = document.createElement("div");
  lights.className = "xmas-lights"; lights.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 64; i++) {
    const b = document.createElement("i");
    b.style.setProperty("--d", ((i * 7) % 11) / 4 + "s");
    lights.appendChild(b);
  }
  bar.appendChild(lights);
}

// ---------- snow ----------
function startSnow() {
  if (snow) return;
  const cv = document.createElement("canvas");
  cv.className = "xmas-snow"; cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const c = cv.getContext("2d");
  if (!c) { cv.remove(); return; }
  let w = 0, h = 0, flakes = [], raf = 0, last = 0;
  const make = (y) => ({ x: Math.random() * w, y: y == null ? Math.random() * h : y, r: 0.8 + Math.random() * 2.2, v: 14 + Math.random() * 26, ph: Math.random() * 6.3, a: 0.25 + Math.random() * 0.45 });
  const size = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + "px"; cv.style.height = h + "px";
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(90, Math.max(28, (w * h) / 22000)));
    while (flakes.length < n) flakes.push(make());
    flakes.length = n;
  };
  const frame = (ts) => {
    raf = 0;
    if (document.hidden) return;
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0); last = ts;
    c.clearRect(0, 0, w, h);
    c.fillStyle = "#fff";
    for (const f of flakes) {
      f.y += f.v * dt; f.ph += dt * 0.8;
      const x = f.x + Math.sin(f.ph) * 12;
      if (f.y > h + 4) Object.assign(f, make(-4));
      c.globalAlpha = f.a; c.beginPath(); c.arc(x, f.y, f.r, 0, 6.2832); c.fill();
    }
    raf = requestAnimationFrame(frame);
  };
  const resume = () => { if (!document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  size();
  addEventListener("resize", size);
  document.addEventListener("visibilitychange", resume);
  resume();
  snow = { cv, stop: () => { cancelAnimationFrame(raf); removeEventListener("resize", size); document.removeEventListener("visibilitychange", resume); cv.remove(); } };
}
function stopSnow() { if (snow) { snow.stop(); snow = null; } }

// ---------- Ravncito's hat ----------
// base: the crown of his head on screen; up: unit vector pointing out of his head; back: +1 or -1,
// the side the tip flops to (behind him); s: size in pixels.
export function drawSantaHat(ctx, [bx, by], [ux, uy], back, s) {
  const a = Math.atan2(ux, -uy); // tilt of his head
  ctx.save();
  ctx.translate(bx, by); ctx.rotate(a);
  ctx.lineJoin = "round"; ctx.lineWidth = 1.6; ctx.strokeStyle = "#1a0d0d";
  // red cone flopping backwards
  ctx.fillStyle = "#d63b3b";
  ctx.beginPath();
  ctx.moveTo(-0.55 * s, 0.05 * s);
  ctx.quadraticCurveTo(-0.35 * s, -0.75 * s, back * 0.35 * s, -0.95 * s);
  ctx.quadraticCurveTo(back * 0.75 * s, -0.9 * s, back * 0.95 * s, -0.45 * s);
  ctx.quadraticCurveTo(back * 0.45 * s, -0.7 * s, 0.55 * s * 1, 0.05 * s);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // shade on the cone
  ctx.fillStyle = "rgba(0,0,0,.18)";
  ctx.beginPath();
  ctx.moveTo(back * 0.1 * s, -0.05 * s);
  ctx.quadraticCurveTo(back * 0.35 * s, -0.6 * s, back * 0.9 * s, -0.48 * s);
  ctx.quadraticCurveTo(back * 0.45 * s, -0.55 * s, back * 0.5 * s, 0.02 * s);
  ctx.closePath(); ctx.fill();
  // white fur band
  ctx.fillStyle = "#f6f2ea";
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-0.68 * s, -0.12 * s, 1.36 * s, 0.32 * s, 0.16 * s); else ctx.rect(-0.68 * s, -0.12 * s, 1.36 * s, 0.32 * s);
  ctx.fill(); ctx.stroke();
  // pompom
  ctx.beginPath(); ctx.arc(back * 0.98 * s, -0.42 * s, 0.17 * s, 0, 6.2832); ctx.fill(); ctx.stroke();
  ctx.restore();
}
