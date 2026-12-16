import { SHAPES as D, LEG_ORIGIN } from './shapes.js';

export const SIZE = [256, 292];
export const ANCHOR = [128, 272];
export const HEAD_TOP = [138, 4];
export const BEAK_TIP = [246, 36];
export const EYE_CENTER = [142, 47];
export const WING_PIVOT = [124, 110];
export const WING_TIP = [40, 200];
export const IMAGES = { legL: 'parts/legL.png', legR: 'parts/legR.png' };

export const COLORS = {
  body: '#3D3435',
  farWing: '#2E2728',
  outline: '#929292',
  beak: '#A7A7A7',
  line: '#979797',
  eye: '#EDEDED',
  shadow: '#5F5F5F',
};

const OUTLINE = 16;

let Path = globalThis.Path2D;
const cache = new Map();
export function usePath2D(ctor) { Path = ctor; cache.clear(); }
const P = (d) => { let p = cache.get(d); if (!p) { p = new Path(d); cache.set(d, p); } return p; };

const HEAD_PIVOT = [150, 100];
const JAW_PIVOT = [172, 50];
const TAIL_PIVOT = [64, 196];
const FAR_WING_OFFSET = [-4, -16];
const HIP = { legL: [104, 226], legR: [162, 222] };
const EYE = [142, 47];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export const NEUTRAL = {
  x: 0, y: 0, rot: 0, sx: 1, sy: 1, flip: 1,
  head: 0, headX: 0, headY: 0,
  wing: 0, wingX: 0, wingY: 0, wingS: 1,
  farWing: 0, farWingShow: 0,
  tail: 0,
  jaw: 0, eye: 'open', look: [0, 0], spin: 0,
  legL: 0, legR: 0, liftL: 0, liftR: 0,
  shadow: 1, alpha: 1,
};

function about(ctx, [px, py], a) {
  if (!a) return;
  ctx.translate(px, py);
  ctx.rotate(a);
  ctx.translate(-px, -py);
}

function outline(ctx, d, width = OUTLINE) {
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(P(d));
  ctx.fillStyle = COLORS.outline;
  ctx.fill(P(d));
}

function fill(ctx, d, color) {
  ctx.fillStyle = color;
  ctx.fill(P(d));
}

function stroke(ctx, w) {
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawEye(ctx, p) {
  const [ex, ey] = EYE;
  const [lx, ly] = p.look;
  ctx.strokeStyle = COLORS.eye;
  ctx.fillStyle = COLORS.eye;
  ctx.beginPath();
  switch (p.eye) {
    case 'open':
    case 'wide': {
      const wide = p.eye === 'wide';
      ctx.arc(ex, ey, wide ? 16 : 13, 0, Math.PI * 2);
      stroke(ctx, wide ? 5.5 : 5);
      const r = wide ? 2.6 : 3.6 * Math.min(1, Math.hypot(lx, ly));
      if (r > 0.3) {
        ctx.beginPath();
        ctx.arc(ex + lx * 6, ey + ly * 6, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'half':
    case 'determined':
    case 'worried': {
      const tilt = p.eye === 'determined' ? 0.35 : p.eye === 'worried' ? -0.35 : 0;
      const lid = p.eye === 'half' ? -1 : -4;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.rect(-20, lid, 40, 30);
      ctx.clip();
      ctx.rotate(-tilt);
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      stroke(ctx, 5);
      ctx.restore();
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.moveTo(-15, lid);
      ctx.lineTo(15, lid);
      stroke(ctx, 5);
      ctx.restore();
      break;
    }
    case 'squint':
      ctx.moveTo(ex - 10, ey - 8);
      ctx.lineTo(ex + 6, ey);
      ctx.lineTo(ex - 10, ey + 8);
      stroke(ctx, 5);
      break;
    case 'dizzy':
      for (let i = 0; i <= 40; i++) {
        const a = i * 0.45 + p.spin, r = 1 + i * 0.32;
        const px = ex + Math.cos(a) * r, py = ey + Math.sin(a) * r;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      stroke(ctx, 3.5);
      break;
    case 'happy':
      ctx.moveTo(ex - 11, ey + 5);
      ctx.quadraticCurveTo(ex, ey - 9, ex + 11, ey + 5);
      stroke(ctx, 5);
      break;
    default:
      ctx.moveTo(ex - 11, ey - 1);
      ctx.quadraticCurveTo(ex, ey + 7, ex + 11, ey - 1);
      stroke(ctx, 5);
  }
}

function drawLegs(ctx, img, p, pass) {
  for (const name of ['legR', 'legL']) {
    ctx.save();
    ctx.translate(0, -(name === 'legL' ? p.liftL : p.liftR));
    about(ctx, HIP[name], name === 'legL' ? p.legL : p.legR);
    if (pass === 'outline') {
      const k = clamp((name === 'legL' ? p.liftL : p.liftR) / 4 + Math.abs(name === 'legL' ? p.legL : p.legR) * 4 - 0.05);
      if (k > 0) {
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * k;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, HIP[name][1] + 12, SIZE[0], SIZE[1]);
        ctx.clip();
        outline(ctx, D[name], 9);
        ctx.restore();
        ctx.globalAlpha = a;
      }
    } else {
      ctx.fillStyle = COLORS.body;
      ctx.fillRect(HIP[name][0] - 8, HIP[name][1] - 30, 16, 40);
      ctx.drawImage(img[name], LEG_ORIGIN[name][0], LEG_ORIGIN[name][1]);
    }
    ctx.restore();
  }
}

function drawHead(ctx, p, pass) {
  ctx.save();
  ctx.translate(p.headX, p.headY);
  about(ctx, HEAD_PIVOT, p.head);
  if (pass === 'outline') {
    outline(ctx, D.head);
    outline(ctx, D.beakTop);
    ctx.save();
    about(ctx, JAW_PIVOT, p.jaw);
    outline(ctx, D.jaw, OUTLINE);
    ctx.restore();
  } else {
    fill(ctx, D.head, COLORS.body);
    ctx.save();
    about(ctx, JAW_PIVOT, p.jaw);
    fill(ctx, D.jaw, COLORS.beak);
    ctx.restore();
    fill(ctx, D.beakTop, COLORS.beak);
    ctx.fillStyle = '#2E2829';
    ctx.beginPath();
    ctx.ellipse(186, 31, 3.4, 2.4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    drawEye(ctx, p);
  }
  ctx.restore();
}

function wingSpace(ctx, p, far = false) {
  if (far) {
    ctx.translate(FAR_WING_OFFSET[0], FAR_WING_OFFSET[1]);
    about(ctx, WING_PIVOT, p.farWing);
    return;
  }
  ctx.translate(p.wingX, p.wingY);
  about(ctx, WING_PIVOT, p.wing);
  if (p.wingS !== 1) {
    ctx.translate(WING_PIVOT[0], WING_PIVOT[1]);
    ctx.scale(p.wingS, p.wingS);
    ctx.translate(-WING_PIVOT[0], -WING_PIVOT[1]);
  }
}

function drawFarWing(ctx, p, pass) {
  if (p.farWingShow <= 0) return;
  ctx.save();
  ctx.globalAlpha *= clamp(p.farWingShow);
  wingSpace(ctx, p, true);
  if (pass === 'outline') outline(ctx, D.wing, 13);
  else {
    fill(ctx, D.wing, COLORS.farWing);
    ctx.globalAlpha *= 0.6;
    fill(ctx, D.wingLines, COLORS.line);
  }
  ctx.restore();
}

function drawWing(ctx, p, pass) {
  ctx.save();
  wingSpace(ctx, p);
  if (pass === 'outline') {
    outline(ctx, D.wing, 13);
  } else {
    const lifted = clamp((Math.abs(p.wing) - 0.3) / 0.25 + (1 - p.wingS) * 4);
    if (lifted > 0) {
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * lifted;
      ctx.strokeStyle = COLORS.outline;
      ctx.lineWidth = 9;
      ctx.lineJoin = 'round';
      ctx.stroke(P(D.wing));
      ctx.globalAlpha = a;
    }
    fill(ctx, D.wing, COLORS.body);
    fill(ctx, D.wingLines, COLORS.line);
  }
  ctx.restore();
}

function drawTail(ctx, p, pass) {
  ctx.save();
  about(ctx, TAIL_PIVOT, p.tail);
  if (pass === 'outline') outline(ctx, D.tail);
  else {
    fill(ctx, D.tail, COLORS.body);
    fill(ctx, D.tailFeathers, COLORS.line);
  }
  ctx.restore();
}

export function spriteSpace(ctx, x, y, scale, p) {
  ctx.translate(x + p.x * p.flip * scale, y + p.y * scale);
  ctx.scale(scale, scale);
  ctx.rotate(p.rot);
  ctx.scale(p.sx * p.flip, p.sy);
  ctx.translate(-ANCHOR[0], -ANCHOR[1]);
}

export function spriteToScreen(x, y, scale, pose, [px, py], part = 'body') {
  const p = { ...NEUTRAL, ...pose };
  let qx = px, qy = py;
  const rotAbout = ([cx, cy], a) => {
    const dx = qx - cx, dy = qy - cy, c = Math.cos(a), s = Math.sin(a);
    qx = cx + dx * c - dy * s;
    qy = cy + dx * s + dy * c;
  };
  if (part === 'head') {
    rotAbout(HEAD_PIVOT, p.head);
    qx += p.headX;
    qy += p.headY;
  }
  if (part === 'wing') {
    qx = WING_PIVOT[0] + (qx - WING_PIVOT[0]) * p.wingS;
    qy = WING_PIVOT[1] + (qy - WING_PIVOT[1]) * p.wingS;
    rotAbout(WING_PIVOT, p.wing);
    qx += p.wingX;
    qy += p.wingY;
  }
  const lx = (qx - ANCHOR[0]) * p.sx * p.flip, ly = (qy - ANCHOR[1]) * p.sy;
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [x + p.x * p.flip * scale + (lx * c - ly * s) * scale, y + p.y * scale + (lx * s + ly * c) * scale];
}

export function drawShadow(ctx, x, y, scale, pose = {}) {
  const p = { ...NEUTRAL, ...pose };
  const lift = clamp(-p.y / 220);
  const k = 1 - lift * 0.45;
  ctx.save();
  ctx.globalAlpha *= p.shadow * p.alpha * (1 - lift * 0.5);
  ctx.translate(x + (p.x + 11) * p.flip * scale, y);
  ctx.scale(scale * k, scale * k);
  ctx.beginPath();
  ctx.ellipse(0, -1, 99, 18, 0, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.restore();
}

export function drawPuppet(ctx, img, x, y, scale, pose = {}, { between, rim } = {}) {
  const p = { ...NEUTRAL, ...pose };
  ctx.save();
  ctx.globalAlpha *= p.alpha;
  spriteSpace(ctx, x, y, scale, p);

  ctx.save();
  if (rim) {
    ctx.shadowColor = rim.color ?? 'rgba(248, 227, 160, 0.55)';
    ctx.shadowBlur = (rim.blur ?? 16) * scale;
    ctx.shadowOffsetX = (rim.dx ?? 3) * scale;
    ctx.shadowOffsetY = (rim.dy ?? -3) * scale;
  }
  drawFarWing(ctx, p, 'outline');
  drawLegs(ctx, img, p, 'outline');
  drawTail(ctx, p, 'outline');
  drawWing(ctx, p, 'outline');
  outline(ctx, D.body);
  drawHead(ctx, p, 'outline');
  ctx.restore();

  drawFarWing(ctx, p, 'fill');
  drawLegs(ctx, img, p, 'fill');
  drawTail(ctx, p, 'fill');
  fill(ctx, D.body, COLORS.body);
  fill(ctx, D.chest, COLORS.line);
  fill(ctx, D.tailLines, COLORS.line);
  drawHead(ctx, p, 'fill');
  if (between) {
    ctx.save();
    between(ctx, p);
    ctx.restore();
  }
  drawWing(ctx, p, 'fill');

  ctx.restore();
}
