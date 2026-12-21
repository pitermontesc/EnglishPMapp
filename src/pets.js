// Toby the puppy and Michi the kitty: the other two reading buddies, besides Ravncito. Original characters
// drawn with canvas shapes. They take the same pose values as Ravncito's puppet (ravncito/anim.js: x, y, rot,
// sx, sy, flip, head, wing, tail, jaw, eye, look), so every motion he has (listen, talk, think, cheer,
// wave, nod, hop, sleep…) works for them too: the wing becomes a front paw, the beak a mouth.
// Sprite space is 256 × 292 with the feet at ANCHOR, like Ravncito's, so hats and effects sit the same way.

const ANCHOR = [128, 272];
const NECK = [150, 150];       // the head turns about this point
const SHOULDER = [168, 196];   // the near front paw lifts about this point
const HEAD_TOP = [160, 44], HEAD_LOW = [160, 96];

export const PETS = {
  puppy: {
    name: "Toby", kind: "puppy",
    fur: "#d9a066", light: "#f7e6c8", dark: "#8a5a2e", nose: "#2a1c14", line: "#3a2717", edge: "#f3e7d3",
    collar: "#e2504f", eyeColor: "#2a1c14",
  },
  kitty: {
    name: "Michi", kind: "kitty",
    fur: "#a3acbf", light: "#f4f5f9", dark: "#6c7489", nose: "#f08aa5", line: "#2f3442", edge: "#e9ecf3",
    collar: "#7c5cff", eyeColor: "#7ed36b",
  },
};

const NEUTRAL = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, flip: 1, head: 0, headX: 0, headY: 0, wing: 0, tail: 0, jaw: 0, eye: "open", look: [0, 0], shadow: 1, alpha: 1 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function toSprite(ctx, x, y, scale, p) {
  ctx.translate(x + p.x * p.flip * scale, y + p.y * scale);
  ctx.scale(scale, scale);
  ctx.rotate(p.rot);
  ctx.scale(p.sx * p.flip, p.sy);
  ctx.translate(-ANCHOR[0], -ANCHOR[1]);
}
function about(ctx, [px, py], a) { if (!a) return; ctx.translate(px, py); ctx.rotate(a); ctx.translate(-px, -py); }
const headAngle = (p) => (p.head || 0) * 1.1;

// A point of the sprite on screen (part "head" follows the head's turn).
export function petPoint(x, y, scale, pose, [px, py], part = "body") {
  const p = Object.assign({}, NEUTRAL, pose);
  let qx = px, qy = py;
  if (part === "head") {
    const a = headAngle(p), dx = qx - NECK[0], dy = qy - NECK[1];
    qx = NECK[0] + dx * Math.cos(a) - dy * Math.sin(a) + (p.headX || 0); qy = NECK[1] + dx * Math.sin(a) + dy * Math.cos(a) + (p.headY || 0);
  }
  let sx = (qx - ANCHOR[0]) * p.sx * p.flip, sy = (qy - ANCHOR[1]) * p.sy;
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  [sx, sy] = [sx * c - sy * s, sx * s + sy * c];
  return [x + p.x * p.flip * scale + sx * scale, y + p.y * scale + sy * scale];
}
export const petHeadTop = (x, y, scale, p) => petPoint(x, y, scale, p, HEAD_TOP, "head");
export const petHatPoints = (x, y, scale, p) => [petPoint(x, y, scale, p, HEAD_TOP, "head"), petPoint(x, y, scale, p, HEAD_LOW, "head")];

// Each shape is drawn twice: first all of them with a thick light edge (a sticker outline that reads on the
// dark page), then filled with a thin dark line.
function shape(ctx, pass, path, fill, P, line = true) {
  if (pass === "edge") { ctx.lineWidth = 13; ctx.strokeStyle = P.edge; ctx.lineJoin = "round"; ctx.stroke(path); return; }
  ctx.fillStyle = fill; ctx.fill(path);
  if (line) { ctx.lineWidth = 3; ctx.strokeStyle = P.line; ctx.lineJoin = "round"; ctx.stroke(path); }
}
const ellipse = (cx, cy, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); return p; };
const rrect = (x, y, w, h, r) => { const p = new Path2D(); if (p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); return p; };

function tail(ctx, pass, P, p, t, kind) {
  const wag = (p.tail || 0) * 2 + Math.sin(t * (kind === "puppy" ? 9 : 2.2)) * (kind === "puppy" ? 0.32 : 0.16);
  ctx.save();
  const base = kind === "puppy" ? [76, 236] : [72, 248];
  about(ctx, base, wag);
  const path = new Path2D();
  if (kind === "puppy") { path.moveTo(80, 240); path.bezierCurveTo(46, 232, 34, 196, 42, 172); path.bezierCurveTo(50, 190, 60, 214, 90, 222); path.closePath(); }
  else { path.moveTo(82, 252); path.bezierCurveTo(30, 250, 18, 200, 34, 150); path.bezierCurveTo(40, 132, 58, 136, 52, 152); path.bezierCurveTo(40, 196, 50, 230, 92, 236); path.closePath(); }
  shape(ctx, pass, path, P.fur, P);
  if (pass === "fill" && kind === "kitty") { // stripes on the tail
    ctx.strokeStyle = P.dark; ctx.lineWidth = 5; ctx.lineCap = "round";
    [[34, 196, 50, 192], [33, 176, 49, 176], [38, 158, 52, 162]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
  }
  if (pass === "fill" && kind === "puppy") { ctx.fillStyle = P.light; ctx.beginPath(); ctx.ellipse(44, 178, 6, 9, 0.3, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

function body(ctx, pass, P, p, kind) {
  shape(ctx, pass, ellipse(98, 244, 44, 28), P.fur, P);                          // back haunch
  shape(ctx, pass, ellipse(86, 266, 30, 10), P.fur, P);                          // back foot
  shape(ctx, pass, rrect(132, 196, 24, 74, 12), P.dark, P);                      // far front leg (in shade)
  shape(ctx, pass, ellipse(126, 206, 58, 62), P.fur, P);                         // body
  shape(ctx, pass, ellipse(156, 202, 28, 42), P.light, P, false);                // chest
  if (pass === "fill") {
    ctx.fillStyle = P.collar; ctx.beginPath(); ctx.ellipse(152, 152, 30, 10, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fbdb87"; ctx.beginPath(); ctx.arc(162, 166, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = P.line; ctx.lineWidth = 2; ctx.stroke();
  }
}

// The near front paw: lifted by the wing value (a wave, a cheer, pointing).
function paw(ctx, pass, P, p) {
  const raise = clamp(Math.abs(p.wing || 0) / 1.5);
  ctx.save();
  about(ctx, SHOULDER, -raise * 2.3);
  shape(ctx, pass, rrect(158, 196, 26, 74, 13), P.fur, P);
  shape(ctx, pass, ellipse(172, 268, 17, 9), P.light, P);
  ctx.restore();
}

function eyes(ctx, P, p, kind, cx, cy) {
  const [lx, ly] = p.look || [0, 0];
  ctx.lineCap = "round";
  const draw = (ex, ey, r) => {
    switch (p.eye) {
      case "closed": ctx.strokeStyle = P.line; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ex, ey - 2, r * 0.9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); break;
      case "happy": ctx.strokeStyle = P.line; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ex, ey + 4, r * 0.9, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke(); break;
      case "dizzy": ctx.strokeStyle = P.line; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(ex - r * 0.7, ey - r * 0.7); ctx.lineTo(ex + r * 0.7, ey + r * 0.7); ctx.moveTo(ex + r * 0.7, ey - r * 0.7); ctx.lineTo(ex - r * 0.7, ey + r * 0.7); ctx.stroke(); break;
      default: {
        const rr = p.eye === "wide" ? r * 1.2 : r;
        if (kind === "kitty") {
          ctx.fillStyle = P.eyeColor; ctx.beginPath(); ctx.ellipse(ex, ey, rr, rr * 1.1, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.stroke();
          ctx.fillStyle = "#1b1d24"; ctx.beginPath(); ctx.ellipse(ex + lx * 3, ey + ly * 3, rr * 0.32, rr * 0.85, 0, 0, Math.PI * 2); ctx.fill();
        } else { ctx.fillStyle = P.eyeColor; ctx.beginPath(); ctx.ellipse(ex + lx * 2, ey + ly * 2, rr, rr * 1.12, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(ex + lx * 3 + rr * 0.3, ey + ly * 3 - rr * 0.35, rr * 0.3, 0, Math.PI * 2); ctx.fill();
        if (p.eye === "worried") { ctx.strokeStyle = P.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - r, ey - r * 1.6); ctx.lineTo(ex + r, ey - r * 2.1); ctx.stroke(); }
      }
    }
  };
  draw(cx, cy, kind === "kitty" ? 9 : 8);
  draw(cx - 30, cy - 2, kind === "kitty" ? 7.5 : 7); // the far eye, smaller in three-quarter view
}

function head(ctx, pass, P, p, t, kind) {
  ctx.save();
  ctx.translate(p.headX || 0, p.headY || 0);
  about(ctx, NECK, headAngle(p));
  const open = clamp(-(p.jaw || 0) / 0.3);
  if (kind === "puppy") {
    const flop = -(p.head || 0) * 0.8 + Math.sin(t * 2.1) * 0.04;
    ctx.save(); about(ctx, [126, 64], flop * 0.6);                                 // far ear
    const far = new Path2D(); far.moveTo(126, 58); far.bezierCurveTo(98, 60, 92, 104, 104, 126); far.bezierCurveTo(118, 122, 130, 96, 140, 66); far.closePath();
    shape(ctx, pass, far, P.dark, P); ctx.restore();
    shape(ctx, pass, ellipse(158, 98, 54, 50), P.fur, P);                         // head
    shape(ctx, pass, ellipse(196, 120, 32, 24, -0.1), P.light, P);                // muzzle
    if (pass === "fill") {
      ctx.fillStyle = P.light; ctx.beginPath(); ctx.ellipse(176, 70, 10, 14, -0.3, 0, Math.PI * 2); ctx.fill();   // blaze
      if (open > 0.05) {                                                             // open mouth and tongue
        ctx.fillStyle = "#5a1f22"; ctx.beginPath(); ctx.ellipse(204, 134, 12, 4 + 10 * open, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f07b8c"; ctx.beginPath(); ctx.ellipse(204, 138 + 4 * open, 8, 3 + 6 * open, 0, 0, Math.PI * 2); ctx.fill();
      } else { ctx.strokeStyle = P.line; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(212, 122); ctx.quadraticCurveTo(212, 132, 202, 134); ctx.moveTo(212, 122); ctx.quadraticCurveTo(214, 132, 224, 132); ctx.stroke(); }
      ctx.fillStyle = P.nose; ctx.beginPath(); ctx.ellipse(220, 112, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.beginPath(); ctx.ellipse(217, 109, 3.5, 2, 0, 0, Math.PI * 2); ctx.fill();
      eyes(ctx, P, p, kind, 184, 92);
      ctx.fillStyle = "rgba(240, 123, 140, .35)"; ctx.beginPath(); ctx.ellipse(178, 118, 8, 5, 0, 0, Math.PI * 2); ctx.fill(); // cheek
    }
    ctx.save(); about(ctx, [140, 62], flop);                                        // near ear, floppy
    const ear = new Path2D(); ear.moveTo(138, 56); ear.bezierCurveTo(110, 60, 104, 112, 118, 138); ear.bezierCurveTo(134, 136, 150, 104, 156, 64); ear.closePath();
    shape(ctx, pass, ear, P.dark, P); ctx.restore();
  } else {
    const twitch = Math.max(0, Math.sin(t * 1.3) - 0.97) * 6;
    const earPath = (bx, tip, w) => { const e = new Path2D(); e.moveTo(bx - w, 70); e.lineTo(tip[0], tip[1]); e.lineTo(bx + w, 66); e.closePath(); return e; };
    shape(ctx, pass, earPath(128, [114, 22 - twitch], 20), P.fur, P);            // far ear
    shape(ctx, pass, ellipse(158, 100, 56, 48), P.fur, P);                        // head
    shape(ctx, pass, earPath(176, [190, 28], 20), P.fur, P);                      // near ear
    if (pass === "fill") {
      ctx.fillStyle = P.nose; ctx.globalAlpha = 0.55;
      [[118, 38, 128, 66, 108, 66], [186, 42, 196, 64, 176, 66]].forEach(([a, b, c, d, e, f]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath(); ctx.fill(); });
      ctx.globalAlpha = 1;
      ctx.strokeStyle = P.dark; ctx.lineWidth = 5; ctx.lineCap = "round";        // tabby stripes on the forehead
      [[150, 56, 152, 72], [162, 54, 162, 72], [174, 56, 172, 72]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
      ctx.fillStyle = P.light; ctx.beginPath(); ctx.ellipse(194, 122, 26, 18, -0.1, 0, Math.PI * 2); ctx.fill(); // white muzzle
      if (open > 0.05) {
        ctx.fillStyle = "#5a1f22"; ctx.beginPath(); ctx.ellipse(202, 132, 8, 2 + 8 * open, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#f07b8c"; ctx.beginPath(); ctx.ellipse(202, 135 + 3 * open, 5, 2 + 4 * open, 0, 0, Math.PI * 2); ctx.fill();
      } else { ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(206, 120); ctx.quadraticCurveTo(204, 130, 196, 130); ctx.moveTo(206, 120); ctx.quadraticCurveTo(208, 130, 216, 129); ctx.stroke(); }
      ctx.fillStyle = P.nose; ctx.beginPath(); ctx.moveTo(200, 112); ctx.lineTo(213, 112); ctx.lineTo(206.5, 120); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.6;               // whiskers
      [[214, 122, 246, 114], [214, 126, 248, 126], [214, 130, 244, 138], [184, 124, 160, 120], [184, 128, 160, 130]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
      eyes(ctx, P, p, kind, 186, 96);
      ctx.fillStyle = "rgba(240, 138, 165, .35)"; ctx.beginPath(); ctx.ellipse(176, 118, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Draws the pet with its feet at (x, y). t: seconds, for the tail and the ears. opts.collar: a holiday color.
export function drawPet(ctx, kind, x, y, scale, pose, t, opts = {}) {
  const P = Object.assign({}, PETS[kind] || PETS.puppy, opts.collar ? { collar: opts.collar } : {});
  const p = Object.assign({}, NEUTRAL, pose);
  // Shadow on the ledge, smaller while hopping.
  const lift = clamp(-p.y / 220);
  ctx.save();
  ctx.globalAlpha *= 0.35 * p.shadow * p.alpha * (1 - lift * 0.5);
  ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(x + (p.x + 8) * p.flip * scale, y, 70 * scale * (1 - lift * 0.4), 12 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= p.alpha;
  toSprite(ctx, x, y, scale, p);
  for (const pass of ["edge", "fill"]) {
    tail(ctx, pass, P, p, t, P.kind);
    body(ctx, pass, P, p, P.kind);
    head(ctx, pass, P, p, t, P.kind);
    paw(ctx, pass, P, p);
  }
  ctx.restore();
}
