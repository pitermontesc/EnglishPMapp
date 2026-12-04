import { spriteToScreen, BEAK_TIP, HEAD_TOP, EYE_CENTER } from './puppet.js';
import { wingTip } from './anim.js';

export const RAVN = {
  ink: '#0E0E0E', bg: '#141414', bg2: '#1C1C1C', line: '#292929',
  white: '#FFFFFF', grey: '#A3A3A3', gold: '#F8E3A0', goldInk: '#725B1A', outline: '#929292',
};

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const bump = (t, a, d) => { const k = (t - a) / d; return k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0; };
export const outBack = (x, s = 1.7) => { x = clamp(x); return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2; };
export const outExpo = (x) => { x = clamp(x); return x === 1 ? 1 : 1 - 2 ** (-10 * x); };
export const inOutCubic = (x) => { x = clamp(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
export const elastic = (x) => { x = clamp(x); return x === 0 || x === 1 ? x : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI / 3)) + 1; };

export function spring(t, { stiffness = 100, damping = 10, mass = 1 } = {}) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass));
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function background(ctx, W, H, t, { grid = 96, drift = 24, color = RAVN.bg, lines = '#1A1A1A' } = {}) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  if (!grid) return;
  ctx.strokeStyle = lines;
  ctx.lineWidth = 2;
  const off = (t * drift) % grid;
  ctx.beginPath();
  for (let x = -off; x < W; x += grid) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0; y < H; y += grid) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
}

export function keyLight(ctx, x, y, r, { alpha = 0.12, color = '248, 227, 160' } = {}) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${color}, ${alpha})`);
  gr.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = gr;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export function vignette(ctx, W, H, { strength = 0.4 } = {}) {
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, H * 1.05);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

export function grain(ctx, W, H, frame, { amount = 0.035, count = 2600, seed = 7 } = {}) {
  const r = rng(seed * 100003 + frame);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(255,255,255,${amount})` : `rgba(0,0,0,${amount * 1.4})`;
    ctx.fillRect(r() * W, r() * H, 2, 2);
  }
}

export function camera(ctx, { focus = [960, 540], to, zoom = 1, pan = [0, 0], shake = 0, t = 0 } = {}) {
  const sx = shake ? Math.sin(t * 97) * shake : 0, sy = shake ? Math.cos(t * 83) * shake : 0;
  const [cx, cy] = to ?? [focus[0] + pan[0], focus[1] + pan[1]];
  ctx.translate(cx + sx, cy + sy);
  ctx.scale(zoom, zoom);
  ctx.translate(-focus[0], -focus[1]);
  return ([x, y]) => [cx + sx + (x - focus[0]) * zoom, cy + sy + (y - focus[1]) * zoom];
}

export function measure(ctx, s, { size = 48, weight = 600, font = 'Inter' } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  const w = ctx.measureText(String(s)).width;
  ctx.restore();
  return w;
}

export function label(ctx, s, x, y, { size = 32, weight = 400, color = RAVN.white, align = 'left', font = 'Inter', alpha = 1, maxWidth } = {}) {
  if (alpha <= 0) return size;
  if (maxWidth) { const w = measure(ctx, s, { size, weight, font }); if (w > maxWidth) size *= maxWidth / w; }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(s), x, y);
  ctx.restore();
  return size;
}

export function text(ctx, s, x, y, { size = 48, weight = 600, color = RAVN.white, align = 'left', font = 'Inter', k = 1, rise = 0.6 } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const words = String(s).split(' '), space = ctx.measureText(' ').width;
  const widths = words.map((w) => ctx.measureText(w).width);
  const total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  words.forEach((w, i) => {
    const local = smooth((k * (words.length + 2) - i) / 2.5);
    if (local > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 4, y - size * 1.1, widths[i] + 8, size * 1.45);
      ctx.clip();
      ctx.globalAlpha *= local;
      ctx.fillStyle = color;
      ctx.fillText(w, cx, y + (1 - local) * size * rise);
      ctx.restore();
    }
    cx += widths[i] + space;
  });
  ctx.restore();
}

export function card(ctx, x, y, w, h, k, { fill = RAVN.bg2, border = RAVN.line, radius = 20 } = {}) {
  ctx.save();
  const s = outBack(k);
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(s, s);
  ctx.translate(-w / 2, -h / 2);
  ctx.globalAlpha *= clamp(k * 3);
  ctx.fillStyle = border;
  ctx.beginPath();
  ctx.roundRect(-6, -6, w + 12, h + 12, radius + 4);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, radius);
  ctx.fill();
  return () => ctx.restore();
}

export function countUp(from, to, k, { decimals = 0, prefix = '', suffix = '' } = {}) {
  const v = from + (to - from) * outExpo(k);
  return prefix + v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix;
}

export function check(ctx, x, y, size, k, { color = RAVN.gold, width = 8 } = {}) {
  if (k <= 0) return;
  const pts = [[x, y], [x + size * 0.35, y + size * 0.35], [x + size, y - size * 0.4]];
  const l1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), l2 = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]);
  const d = clamp(k) * (l1 + l2);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  if (d <= l1) ctx.lineTo(pts[0][0] + (pts[1][0] - pts[0][0]) * d / l1, pts[0][1] + (pts[1][1] - pts[0][1]) * d / l1);
  else { ctx.lineTo(...pts[1]); const e = (d - l1) / l2; ctx.lineTo(pts[1][0] + (pts[2][0] - pts[1][0]) * e, pts[1][1] + (pts[2][1] - pts[1][1]) * e); }
  ctx.stroke();
  ctx.restore();
}

function wrap(ctx, s, maxWidth) {
  const out = [];
  let line = '';
  for (const w of String(s).split(' ')) {
    const next = line ? line + ' ' + w : w;
    if (ctx.measureText(next).width > maxWidth && line) { out.push(line); line = w; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export function bubble(ctx, [tx, ty], s, k, { size = 52, maxWidth = 760, side = 1, font = 'Inter' } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.font = `600 ${size}px ${font}`;
  const lines = wrap(ctx, s, maxWidth), lh = size * 1.22;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.6, h = lines.length * lh + size * 0.9;
  const cx = tx + side * (w / 2 + 10), cy = ty - h / 2 - size * 1.1;
  ctx.translate(tx, ty);
  ctx.scale(outBack(k), outBack(k));
  ctx.translate(-tx, -ty);
  const shape = () => {
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - h / 2, w, h, size * 0.55);
    ctx.moveTo(tx + side * size * 0.5, cy + h / 2 - 2);
    ctx.lineTo(tx, ty);
    ctx.lineTo(tx + side * size * 1.5, cy + h / 2 - 2);
  };
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = RAVN.outline;
  shape();
  ctx.stroke();
  ctx.fillStyle = RAVN.white;
  shape();
  ctx.fill();
  ctx.fillStyle = RAVN.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lh));
  ctx.restore();
}

export function beakTip(x, y, scale, pose) {
  return spriteToScreen(x, y, scale, pose, BEAK_TIP, 'head');
}

export function headTop(x, y, scale, pose) {
  return spriteToScreen(x, y, scale, pose, HEAD_TOP, 'head');
}

export function eyeScreen(x, y, scale, pose) {
  return spriteToScreen(x, y, scale, pose, EYE_CENTER, 'head');
}

export function wingTipScreen(x, y, scale, pose) {
  return spriteToScreen(x, y, scale, { ...pose, wing: 0, wingS: 1, wingX: 0, wingY: 0 }, wingTip(pose));
}

export function speech(ctx, x, y, scale, pose, s, k, opts = {}) {
  const [bx, by] = beakTip(x, y, scale, pose);
  bubble(ctx, [bx + 14 * (pose.flip ?? 1), by - 6], s, k, { side: pose.flip ?? 1, ...opts });
}

export function wipe(ctx, W, H, cuts, t, { duration = 0.2, color = RAVN.gold, slant = 220 } = {}) {
  for (const at of cuts) {
    let xl, xr;
    if (t >= at - duration && t < at) { xl = -slant; xr = -slant + smooth((t - (at - duration)) / duration) * (W + 2 * slant); }
    else if (t >= at && t < at + duration) { xl = -slant + smooth((t - at) / duration) * (W + 2 * slant); xr = W + slant; }
    else continue;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(xl, 0);
    ctx.lineTo(xr + slant, 0);
    ctx.lineTo(xr, H);
    ctx.lineTo(xl - slant, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function irisWipe(ctx, W, H, [cx, cy], k, { color = RAVN.bg } = {}) {
  if (k <= 0) return;
  const r = (1 - smooth(k)) * Math.hypot(W, H);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(cx, cy, Math.max(0, r), 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}

export function confetti(ctx, W, H, t, { count = 110, seed = 11, colors = [RAVN.gold, RAVN.gold, RAVN.white] } = {}) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x0 = r() * W, v = 220 + r() * 320, ph = r() * 300, s = 10 + r() * 12, w = r() * 4, c = colors[Math.floor(r() * colors.length)];
    const yy = ((v * t + ph) % (H + 120)) - 60, xx = x0 + Math.sin(t * 2 + ph) * 30;
    ctx.save();
    ctx.translate(xx, yy);
    ctx.rotate(t * (2 + w));
    ctx.fillStyle = c;
    ctx.fillRect(-s / 2, -s / 4, s, s / 2);
    ctx.restore();
  }
}

function feather(ctx, len, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -len / 2);
  ctx.quadraticCurveTo(len * 0.28, 0, 0, len / 2);
  ctx.quadraticCurveTo(-len * 0.28, 0, 0, -len / 2);
  ctx.fill();
  ctx.strokeStyle = RAVN.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -len / 2);
  ctx.lineTo(0, len / 2);
  ctx.stroke();
}

export function featherBurst(ctx, [x, y], t, { count = 6, seed = 5, scale = 1, life = 1.8 } = {}) {
  if (t < 0 || t > life) return;
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 2.4, v = (160 + r() * 200) * scale, spin = (r() - 0.5) * 6;
    const px = x + Math.cos(a) * v * Math.min(t, 0.35) + Math.sin(t * 3 + i) * 18 * scale;
    const py = y + Math.sin(a) * v * Math.min(t, 0.35) + Math.max(0, t - 0.35) * 70 * scale;
    ctx.save();
    ctx.globalAlpha *= 1 - smooth((t - life * 0.6) / (life * 0.4));
    ctx.translate(px, py);
    ctx.rotate(spin * t + Math.sin(t * 4 + i) * 0.5);
    feather(ctx, (22 + r() * 14) * scale, '#3D3435');
    ctx.restore();
  }
}

export function dustPuff(ctx, [x, y], t, { scale = 1, life = 0.6, color = '200, 200, 200' } = {}) {
  if (t < 0 || t > life) return;
  const k = t / life;
  ctx.save();
  for (const d of [-1, 1]) for (let j = 0; j < 3; j++) {
    ctx.fillStyle = `rgba(${color}, ${0.45 * (1 - k)})`;
    ctx.beginPath();
    ctx.arc(x + d * (40 + j * 26 + k * 110) * scale, y - (8 + j * 6 + k * 26) * scale, (12 + j * 4 + k * 22) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function sparks(ctx, [x, y], t, { count = 10, seed = 9, scale = 1, life = 0.5, color = RAVN.gold } = {}) {
  if (t < 0 || t > life) return;
  const r = rng(seed), k = t / life;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 5 * scale;
  ctx.globalAlpha *= 1 - k;
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2, d0 = (30 + r() * 20) * scale, d1 = d0 + (60 + r() * 60) * scale * outExpo(k);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (d0 + (d1 - d0) * 0.5), y + Math.sin(a) * (d0 + (d1 - d0) * 0.5));
    ctx.lineTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.restore();
}

export function zzz(ctx, [x, y], t, { scale = 1, font = 'Inter' } = {}) {
  ctx.save();
  ctx.fillStyle = RAVN.grey;
  for (let i = 0; i < 3; i++) {
    const u = (t * 0.6 + i / 3) % 1;
    ctx.globalAlpha = Math.sin(u * Math.PI);
    ctx.font = `600 ${(28 + u * 26) * scale}px ${font}`;
    ctx.fillText('z', x + (u * 50 + Math.sin(u * 6) * 10) * scale, y - u * 120 * scale);
  }
  ctx.restore();
}

export function beam(ctx, [x0, y0], [x1, y1], k, t, { color = '248, 227, 160', width = 6 } = {}) {
  if (k <= 0) return;
  const e = outExpo(k), xe = x0 + (x1 - x0) * e, ye = y0 + (y1 - y0) * e;
  ctx.save();
  ctx.strokeStyle = `rgba(${color}, 0.85)`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.setLineDash([2, 18]);
  ctx.lineDashOffset = -t * 120;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(xe, ye);
  ctx.stroke();
  ctx.setLineDash([]);
  if (k > 0.6) {
    const p = (t * 1.4) % 1;
    for (const q of [0, 0.5]) {
      const u = (p + q) % 1;
      ctx.strokeStyle = `rgba(${color}, ${0.9 * (1 - u)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x1, y1, 18 + u * 46, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function caption(ctx, W, H, cues, t, { size = 40, font = 'JetBrains Mono', bottom = 96, maxWidth = 1300, highlight = true } = {}) {
  const cue = cues.find((c) => t >= c.start && t < c.end);
  if (!cue) return;
  const k = smooth((t - cue.start) / 0.15) * (1 - smooth((t - (cue.end - 0.15)) / 0.15));
  ctx.save();
  ctx.font = `400 ${size}px ${font}`;
  const lines = wrap(ctx, cue.text, maxWidth).slice(0, 2), lh = size * 1.3;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.2, h = lines.length * lh + size * 0.6;
  const cx = W / 2, cy = H - bottom - h / 2;
  ctx.globalAlpha *= k;
  ctx.fillStyle = 'rgba(28, 28, 28, 0.92)';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 14);
  ctx.fill();
  ctx.textBaseline = 'middle';
  const words = cue.text.split(' '), spoken = highlight ? Math.floor(seg(t, cue.start, cue.end) * words.length * 1.15) : words.length;
  let wi = 0;
  lines.forEach((l, i) => {
    const y = cy + (i - (lines.length - 1) / 2) * lh;
    let x = cx - ctx.measureText(l).width / 2;
    for (const word of l.split(' ')) {
      ctx.fillStyle = wi < spoken ? RAVN.white : RAVN.grey;
      ctx.textAlign = 'left';
      ctx.fillText(word, x, y);
      x += ctx.measureText(word + ' ').width;
      wi++;
    }
  });
  ctx.restore();
}

export function toSRT(cues) {
  const ts = (s) => {
    const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
  };
  return cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n');
}

export function gleam(ctx, x, y, w, h, k, { radius = 20, width = 0.35, alpha = 0.35 } = {}) {
  if (k <= 0 || k >= 1) return;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  const bx = x - w * width + (w * (1 + 2 * width)) * inOutCubic(k);
  const gr = ctx.createLinearGradient(bx - w * width, y, bx + w * width, y + h * 0.3);
  gr.addColorStop(0, 'rgba(248,227,160,0)');
  gr.addColorStop(0.5, `rgba(255,248,225,${alpha})`);
  gr.addColorStop(1, 'rgba(248,227,160,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function ring(ctx, [x, y], t, { r0 = 14, r1 = 60, period = 0.7, color = '248, 227, 160', width = 4, count = 2 } = {}) {
  ctx.save();
  ctx.lineWidth = width;
  for (let i = 0; i < count; i++) {
    const u = (((t / period) + i / count) % 1 + 1) % 1;
    ctx.strokeStyle = `rgba(${color}, ${0.9 * (1 - u)})`;
    ctx.beginPath();
    ctx.arc(x, y, r0 + (r1 - r0) * u, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function question(ctx, [x, y], k, t, { size = 110, color = RAVN.gold, font = 'Inter' } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y - 20 * outBack(k));
  ctx.rotate(Math.sin(t * 3) * 0.08);
  ctx.scale(outBack(k), outBack(k));
  ctx.fillStyle = color;
  ctx.font = `600 ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('?', 0, 0);
  ctx.restore();
}

export function thinkDots(ctx, [x, y], t, { scale = 1, color = RAVN.grey } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const u = ((t * 1.5 - i * 0.25) % 1 + 1) % 1;
    ctx.globalAlpha = 0.35 + 0.65 * Math.sin(u * Math.PI);
    ctx.beginPath();
    ctx.arc(x + i * 26 * scale, y - i * 22 * scale - Math.sin(u * Math.PI) * 6 * scale, (7 + i * 4) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function nightSky(ctx, W, H, t, { stars = 46, seed = 77, moon = [1560, 220, 46], top = 480 } = {}) {
  const r = rng(seed);
  ctx.save();
  for (let i = 0; i < stars; i++) {
    const x = r() * W, y = 30 + r() * top, ph = r() * 6, s = 1.5 + r() * 2.5;
    ctx.globalAlpha = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2 + ph));
    ctx.fillStyle = RAVN.white;
    ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;
  if (moon) {
    const [mx, my, mr] = moon;
    keyLight(ctx, mx, my, mr * 4, { alpha: 0.1 });
    ctx.fillStyle = RAVN.gold;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.arc(mx + mr * 0.45, my - mr * 0.25, mr * 0.85, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  }
  ctx.restore();
}

export function typeCode(ctx, lines, x, y, k, { size = 32, lineHeight = 1.5, font = 'JetBrains Mono', color = RAVN.white, keyword = RAVN.gold, keywords = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'AS', 'JOIN', 'ON', 'UPDATE', 'SET', 'INSERT', 'INTO', 'GROUP', 'BY', 'ORDER', 'HAVING'], t = 0, caret = true } = {}) {
  const total = lines.reduce((a, l) => a + l.length, 0);
  let left = Math.floor(clamp(k) * total);
  ctx.save();
  ctx.font = `400 ${size}px ${font}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  let cx = x, cy = y;
  for (let li = 0; li < lines.length && left > 0; li++) {
    const shown = lines[li].slice(0, left);
    left -= shown.length;
    cx = x;
    cy = y + li * size * lineHeight;
    for (const tok of shown.split(/(\s+)/)) {
      ctx.fillStyle = keywords.includes(tok.toUpperCase().replace(/[,;()]/g, '')) ? keyword : color;
      ctx.fillText(tok, cx, cy);
      cx += ctx.measureText(tok).width;
    }
  }
  if (caret && k < 1 && Math.floor(t * 2) % 2 === 0) {
    ctx.fillStyle = keyword;
    ctx.fillRect(cx + 2, cy - size * 0.8, size * 0.5, size * 0.95);
  }
  ctx.restore();
}

export function clock(ctx, [x, y], r, minutes, { color = RAVN.gold, width = 10, face = true } = {}) {
  ctx.save();
  if (face) {
    ctx.fillStyle = RAVN.bg2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = RAVN.grey;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, l = i % 3 ? 0.1 : 0.18;
      ctx.lineWidth = i % 3 ? 3 : 5;
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(a) * r * (0.86 - l), y - Math.cos(a) * r * (0.86 - l));
      ctx.lineTo(x + Math.sin(a) * r * 0.86, y - Math.cos(a) * r * 0.86);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  const hand = (a, l, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); ctx.stroke(); };
  hand((minutes / 60) * Math.PI * 2, r * 0.72, width * 0.8);
  hand((minutes / 720) * Math.PI * 2, r * 0.48, width);
  ctx.restore();
}

export function eventEffects(ctx, evts, t, { y, scale = 1, seed = 3 } = {}) {
  evts.forEach((e, i) => {
    const u = t - e.t;
    if (u < 0 || u > 1.8) return;
    if (e.kind === 'land' || e.kind === 'takeoff') {
      dustPuff(ctx, [e.x, y], u, { scale });
      featherBurst(ctx, [e.x, y - 120 * scale], u, { count: e.kind === 'land' ? 5 : 4, seed: seed + i, scale });
    }
  });
}

export function whip(ctx, from, to, k, W, H, { dir = 1, copies = 2, spread = 0.035, alpha = 0.14 } = {}) {
  const e = inOutCubic(k), off = e * W * dir;
  const draw = (img, dx) => {
    ctx.drawImage(img, dx, 0, W, H);
    const blur = Math.sin(k * Math.PI);
    for (let c = 1; c <= copies; c++) {
      ctx.globalAlpha = alpha * blur;
      ctx.drawImage(img, dx - dir * W * spread * c * blur, 0, W, H);
      ctx.drawImage(img, dx + dir * W * spread * c * blur * 0.5, 0, W, H);
    }
    ctx.globalAlpha = 1;
  };
  ctx.save();
  draw(from, -off);
  draw(to, W * dir - off);
  ctx.restore();
}

export function flowPath(ctx, pts, k, t, { color = '248, 227, 160', width = 4, dots = 3, speed = 0.6, dotR = 7 } = {}) {
  if (k <= 0 || pts.length < 2) return;
  const segs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
  const at = (d) => {
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i] || i === segs.length - 1) { const u = segs[i] ? Math.min(1, d / segs[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u]; }
      d -= segs[i];
    }
  };
  const shown = total * outExpo(k);
  ctx.save();
  ctx.strokeStyle = `rgba(${color}, 0.45)`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for (let d = 0; d <= shown; d += 6) ctx.lineTo(...at(d));
  ctx.stroke();
  if (k >= 1) {
    ctx.fillStyle = `rgba(${color}, 1)`;
    for (let i = 0; i < dots; i++) {
      const u = (((t * speed) + i / dots) % 1 + 1) % 1;
      ctx.beginPath();
      ctx.arc(...at(u * total), dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function strike(ctx, x, y, w, k, { color = RAVN.gold, width = 5 } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w * outExpo(k), y);
  ctx.stroke();
  ctx.restore();
}
