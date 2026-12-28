// Blacky the dachshund and Michi the Angora kitty: the other two reading buddies, besides Ravncito. Original
// characters drawn with canvas shapes. They take the same pose values as Ravncito's puppet (ravncito/anim.js:
// x, y, rot, sx, sy, flip, head, wing, tail, jaw, eye, look), so every motion he has (listen, talk, think,
// cheer, wave, nod, hop, sleep…) works for them too: the wing becomes a front paw, the beak a mouth.
// Sprite space is 256 × 292 with the feet at ANCHOR, like Ravncito's, so hats and effects sit the same way.
//
// Design: chibi proportions (the head is about half the height), the face low on the head with the eyes wide
// apart, smooth curves, flat colors with one shine, and a sticker edge as thick as Ravncito's. Both share the
// head's place, so a hat sits on either one at the same two points.

const ANCHOR = [128, 272];
const NECK = [160, 158];       // the head turns about this point
const HEAD = [166, 106], HEAD_R = 52;
const HEAD_TOP = [166, 56], HEAD_LOW = [166, 106];

export const PETS = {
  // A black-and-tan dachshund with a blue collar.
  puppy: {
    name: "Blacky", kind: "puppy",
    fur: "#262025", shade: "#17131a", gloss: "#51474f", tan: "#c97a35", tanLight: "#e6a764", nose: "#0d0a0c",
    line: "#0d0a0c", inner: "#5d535b", edge: "#929292", collar: "#2f8fc4", eyeColor: "#7a3f14", eyeLine: "#f3e2c8",
  },
  // A fluffy white Angora cat with blue eyes.
  kitty: {
    name: "Michi", kind: "kitty",
    fur: "#fbf8f3", light: "#ffffff", shade: "#f0ebe3", pink: "#f6a9bd", nose: "#ee839f", line: "#3d3538",
    inner: "#cfc6bb", edge: "#929292", collar: "#7c5cff", eyeColor: "#58a9e6", eyeLine: "#3d3538", whisker: "#9b928c",
  },
};

const NEUTRAL = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, flip: 1, head: 0, headX: 0, headY: 0, wing: 0, tail: 0, jaw: 0, eye: "open", look: [0, 0], shadow: 1, alpha: 1 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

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

// Each part is drawn twice: first every part with a thick gray edge (the sticker outline Ravncito has), then
// filled with a dark line. Parts listed together share one outline (a body and its legs).
const EDGE = 15, LINE = 4;
function shape(ctx, pass, paths, fill, P, line = LINE) {
  const list = Array.isArray(paths) ? paths : [paths];
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  if (pass === "edge") { ctx.lineWidth = EDGE; ctx.strokeStyle = P.edge; list.forEach((q) => ctx.stroke(q)); return; }
  if (line) { ctx.lineWidth = line; ctx.strokeStyle = P.line; list.forEach((q) => ctx.stroke(q)); }
  ctx.fillStyle = fill; list.forEach((q) => ctx.fill(q));
}
const ellipse = (cx, cy, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot, 0, TAU); return p; };
const rrect = (x, y, w, h, r) => { const p = new Path2D(); if (p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); return p; };
const path = (fn) => { const p = new Path2D(); fn(p); return p; };
// A soft tuft edge: n round bumps along an arc of an ellipse, from angle a0 to a1 (fur at the cheeks, chest, tail tip).
function tufts(cx, cy, rx, ry, a0, a1, n, amp = 0.16) {
  const p = new Path2D(), step = (a1 - a0) / n, pt = (a, k) => [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  p.moveTo(cx, cy); p.lineTo(...pt(a0, 1));
  for (let i = 0; i < n; i++) { const a = a0 + i * step; p.quadraticCurveTo(...pt(a + step / 2, 1 + amp), ...pt(a + step, 1)); }
  p.closePath();
  return p;
}
const dot = (ctx, cx, cy, rx, ry, fill, rot = 0) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU); ctx.fill(); };
const line = (ctx, color, w, pts) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) ctx.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); ctx.stroke(); };

// Big round eyes, low on the face and wide apart: [x, y, r] for each. Closed, happy and dizzy are lines.
function eyes(ctx, P, p, list, rim) {
  const [lx, ly] = p.look || [0, 0];
  for (const [ex, ey, r] of list) {
    ctx.lineCap = "round";
    switch (p.eye) {
      case "closed": case "sleep": line(ctx, P.eyeLine, 4.5, [ex - r * 0.85, ey, ex, ey + r * 0.6, ex + r * 0.85, ey]); break;
      case "happy": line(ctx, P.eyeLine, 4.5, [ex - r * 0.85, ey + r * 0.3, ex, ey - r * 0.6, ex + r * 0.85, ey + r * 0.3]); break;
      case "dizzy": line(ctx, P.eyeLine, 4, [ex - r * 0.6, ey - r * 0.6, ex, ey, ex + r * 0.6, ey + r * 0.6]); line(ctx, P.eyeLine, 4, [ex + r * 0.6, ey - r * 0.6, ex, ey, ex - r * 0.6, ey + r * 0.6]); break;
      default: {
        const rr = p.eye === "wide" ? r * 1.15 : r, ox = lx * r * 0.22, oy = ly * r * 0.22;
        if (rim) dot(ctx, ex, ey, rr + 2.5, rr * 1.1 + 2.5, rim);
        dot(ctx, ex, ey, rr, rr * 1.1, P.eyeColor);
        dot(ctx, ex + ox, ey + oy + rr * 0.08, rr * 0.62, rr * 0.72, "#120d10");
        dot(ctx, ex + ox - rr * 0.3, ey + oy - rr * 0.36, rr * 0.3, rr * 0.3, "#ffffff");
        dot(ctx, ex + ox + rr * 0.3, ey + oy + rr * 0.34, rr * 0.13, rr * 0.13, "#ffffff");
        if (p.eye === "worried") line(ctx, P.eyeLine, 3, [ex - r, ey - r * 1.5, ex, ey - r * 1.85, ex + r, ey - r * 1.6]);
      }
    }
  }
}

// ---------- Blacky, the dachshund ----------
// A long, low sausage body on four stubby legs, a thin tail that curls up, and a big round head with a short
// tan muzzle and one long ear hanging down.
const PUP_SHOULDER = [184, 222];
const pupLeg = (x) => path((q) => { q.moveTo(x - 12, 224); q.lineTo(x - 13, 254); q.bezierCurveTo(x - 13, 268, x + 13, 268, x + 13, 254); q.lineTo(x + 12, 224); q.bezierCurveTo(x + 12, 208, x - 12, 208, x - 12, 224); q.closePath(); });
const pupPaw = (x) => ellipse(x + 3, 264, 16, 8.5);
function puppyTail(ctx, pass, P, p, t) {
  const wag = (p.tail || 0) * 2 + Math.sin(t * 9) * 0.28;
  ctx.save(); about(ctx, [40, 200], wag);
  const q = path((q) => { q.moveTo(44, 192); q.bezierCurveTo(24, 184, 10, 168, 9, 142); q.bezierCurveTo(9, 134, 19, 134, 20, 142); q.bezierCurveTo(22, 162, 32, 180, 46, 208); q.closePath(); });
  shape(ctx, pass, q, P.fur, P);
  ctx.restore();
}
function puppyBody(ctx, pass, P) {
  shape(ctx, pass, [pupLeg(60), pupLeg(160)], P.shade, P);                        // far legs
  shape(ctx, pass, [pupPaw(60), pupPaw(160)], P.tan, P);
  const body = path((q) => { q.moveTo(60, 176); q.bezierCurveTo(100, 170, 160, 168, 190, 174); q.bezierCurveTo(216, 180, 216, 236, 188, 240); q.bezierCurveTo(140, 246, 92, 246, 56, 240); q.bezierCurveTo(22, 234, 24, 182, 60, 176); q.closePath(); });
  shape(ctx, pass, [body, pupLeg(84)], P.fur, P);                                  // body and near back leg
  shape(ctx, pass, pupPaw(84), P.tan, P);
  if (pass === "fill") {
    line(ctx, P.gloss, 6, [54, 190, 110, 180, 166, 184]);                          // shine along the back
    line(ctx, P.inner, 3.5, [70, 220, 84, 212, 98, 220]);                          // the haunch
    dot(ctx, 198, 206, 10, 14, P.tan, -0.25);                                      // tan chest
  }
}
function puppyPaw(ctx, pass, P, p) {
  const raise = clamp(Math.abs(p.wing || 0) / 1.5);
  ctx.save();
  about(ctx, PUP_SHOULDER, -raise * 2.1);
  shape(ctx, pass, pupLeg(186), P.fur, P);
  shape(ctx, pass, pupPaw(186), P.tan, P);
  if (pass === "fill") { line(ctx, P.inner, 2.5, [184, 262, 185, 266, 186, 270]); line(ctx, P.inner, 2.5, [194, 262, 195, 266, 196, 270]); }
  ctx.restore();
}
function puppyHead(ctx, pass, P, p, t, collar) {
  ctx.save();
  ctx.translate(p.headX || 0, p.headY || 0);
  about(ctx, NECK, headAngle(p));
  const open = clamp(-(p.jaw || 0) / 0.3);
  const flop = -(p.head || 0) * 0.7 + Math.sin(t * 2.1) * 0.04;
  shape(ctx, pass, ellipse(HEAD[0], HEAD[1], HEAD_R, HEAD_R - 2), P.fur, P);      // head
  const muzzle = path((q) => { q.moveTo(176, 126); q.bezierCurveTo(186, 110, 228, 108, 240, 122); q.bezierCurveTo(250, 136, 236, 154, 210, 154); q.bezierCurveTo(186, 154, 170, 142, 176, 126); q.closePath(); });
  shape(ctx, pass, muzzle, P.tan, P);                                              // short tan muzzle
  if (pass === "fill") {
    line(ctx, P.gloss, 6, [128, 92, 136, 70, 158, 62]);                            // shine on the head
    dot(ctx, 148, 88, 6.5, 4.5, P.tan, 0.15); dot(ctx, 194, 88, 6.5, 4.5, P.tan, -0.15); // tan eyebrow dots
    if (open > 0.05) {                                                             // open mouth and tongue
      dot(ctx, 216, 146, 13, 3 + 8 * open, "#4a1a1e");
      dot(ctx, 216, 150 + 3 * open, 8, 2 + 6 * open, "#f07b8c");
    } else line(ctx, P.line, 3.5, [204, 142, 214, 150, 226, 142]);                 // a small smile
    line(ctx, P.line, 3.5, [226, 133, 226, 138, 226, 142]);
    dot(ctx, 228, 126, 11, 8.5, P.nose);                                           // nose
    dot(ctx, 224, 122, 4, 2.4, "rgba(255,255,255,.55)");
    eyes(ctx, P, p, [[150, 108, 11], [194, 108, 11.5]], P.eyeLine);
    // The blue collar on the neck, with a gold buckle; on a holiday, a tag in the holiday's color.
    line(ctx, P.line, 15, [128, 150, 166, 168, 204, 150]);
    line(ctx, P.collar, 10, [128, 150, 166, 168, 204, 150]);
    ctx.fillStyle = "#fbdb87"; ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(174, 152, 13, 13, 3) : ctx.rect(174, 152, 13, 13); ctx.fill(); ctx.stroke();
    if (collar) { dot(ctx, 180, 174, 6.5, 6.5, collar); ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.stroke(); }
  }
  ctx.save(); about(ctx, [124, 70], flop);                                         // the near ear, long and soft, beside the head
  const ear = path((q) => { q.moveTo(132, 60); q.bezierCurveTo(102, 60, 86, 108, 92, 148); q.bezierCurveTo(96, 168, 120, 170, 128, 152); q.bezierCurveTo(138, 128, 146, 88, 132, 60); q.closePath(); });
  shape(ctx, pass, ear, P.shade, P);
  if (pass === "fill") line(ctx, P.gloss, 4, [118, 80, 102, 108, 106, 142]);
  ctx.restore();
  ctx.restore();
}

// ---------- Michi, the Angora kitty ----------
// Sitting up: a smooth pear-shaped body, two front paws side by side, a thick tail curling around her side,
// a round head with fluffy cheeks and big triangle ears.
const CAT_SHOULDER = [180, 200];
function kittyTail(ctx, pass, P, p, t) {
  const wag = (p.tail || 0) * 2 + Math.sin(t * 2.2) * 0.12;
  ctx.save(); about(ctx, [96, 256], wag);
  // A broad plume that rises along her back and curls in at the tip, with soft tufts on its outer edge.
  const plume = path((q) => {
    q.moveTo(104, 264); q.bezierCurveTo(60, 268, 26, 246, 22, 206);
    q.bezierCurveTo(18, 176, 34, 148, 60, 142); q.bezierCurveTo(78, 138, 90, 150, 84, 162);
    q.bezierCurveTo(80, 170, 66, 166, 62, 172); q.bezierCurveTo(52, 186, 54, 214, 70, 230);
    q.bezierCurveTo(80, 240, 96, 244, 108, 244); q.closePath();
  });
  shape(ctx, pass, [plume, tufts(40, 196, 26, 50, 0.55 * Math.PI, 1.35 * Math.PI, 6, 0.12)], P.fur, P);
  if (pass === "fill") { line(ctx, P.inner, 3, [36, 226, 32, 204, 38, 182]); line(ctx, P.inner, 3, [48, 160, 58, 152, 70, 152]); }
  ctx.restore();
}
function kittyBody(ctx, pass, P) {
  const body = path((q) => { q.moveTo(134, 148); q.bezierCurveTo(100, 160, 70, 210, 74, 246); q.bezierCurveTo(76, 270, 104, 272, 140, 272); q.bezierCurveTo(176, 272, 206, 270, 206, 246); q.bezierCurveTo(206, 206, 196, 162, 178, 148); q.closePath(); });
  shape(ctx, pass, [body, ellipse(98, 260, 24, 11)], P.fur, P);                    // body and the back foot
  shape(ctx, pass, path((q) => { q.moveTo(140, 214); q.bezierCurveTo(138, 232, 136, 248, 138, 256); q.bezierCurveTo(140, 272, 166, 272, 166, 256); q.bezierCurveTo(166, 246, 164, 230, 162, 214); q.bezierCurveTo(162, 200, 140, 200, 140, 214); q.closePath(); }), P.shade, P); // far front leg
  if (pass === "fill") {
    line(ctx, P.inner, 3.5, [84, 238, 92, 214, 116, 210]);                         // the haunch
    // A fluffy white bib on the chest.
    ctx.fillStyle = P.light; ctx.fill(tufts(170, 168, 30, 28, 0.05 * Math.PI, 0.95 * Math.PI, 5, 0.2));
    line(ctx, P.inner, 3, [146, 186, 152, 194, 158, 188]); line(ctx, P.inner, 3, [164, 192, 170, 200, 176, 192]);
    line(ctx, P.inner, 2.5, [146, 262, 146, 266, 146, 270]); line(ctx, P.inner, 2.5, [155, 262, 155, 266, 155, 270]);
  }
}
function kittyPaw(ctx, pass, P, p) {
  const raise = clamp(Math.abs(p.wing || 0) / 1.5);
  ctx.save();
  about(ctx, CAT_SHOULDER, -raise * 2.3);
  shape(ctx, pass, path((q) => { q.moveTo(170, 206); q.bezierCurveTo(168, 228, 166, 246, 167, 256); q.bezierCurveTo(169, 273, 197, 273, 197, 256); q.bezierCurveTo(197, 244, 194, 224, 192, 206); q.bezierCurveTo(192, 192, 170, 192, 170, 206); q.closePath(); }), P.fur, P);
  if (pass === "fill") { line(ctx, P.inner, 2.5, [176, 261, 176, 265, 176, 270]); line(ctx, P.inner, 2.5, [186, 261, 186, 265, 186, 270]); }
  ctx.restore();
}
function kittyHead(ctx, pass, P, p, t, collar) {
  ctx.save();
  ctx.translate(p.headX || 0, p.headY || 0);
  about(ctx, NECK, headAngle(p));
  const open = clamp(-(p.jaw || 0) / 0.3);
  const twitch = Math.max(0, Math.sin(t * 1.3) - 0.97) * 6;
  const ear = (a, tip, b) => path((q) => { q.moveTo(...a); q.quadraticCurveTo(a[0] + (tip[0] - a[0]) * 0.4 - 3, tip[1] + 10, ...tip); q.quadraticCurveTo(b[0] + (tip[0] - b[0]) * 0.4 + 3, tip[1] + 10, ...b); q.closePath(); });
  const left = ear([118, 84], [116, 30 - twitch], [154, 60]), right = ear([180, 58], [220, 34], [216, 88]);
  shape(ctx, pass, [left, right], P.fur, P);
  // A round head with fluffy cheeks at the bottom.
  const head = [ellipse(HEAD[0], HEAD[1], HEAD_R + 2, HEAD_R - 4), tufts(HEAD[0], HEAD[1] + 4, HEAD_R + 6, HEAD_R - 6, 0.08 * Math.PI, 0.92 * Math.PI, 6, 0.14)];
  shape(ctx, pass, head, P.fur, P);
  if (pass === "fill") {
    ctx.fillStyle = P.pink;                                                        // pink inside the ears
    [[122, 76, 120, 44, 146, 62], [188, 62, 214, 44, 210, 80]].forEach(([a, b, c, d, e, f]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo(c - 2, d + 12, c, d); ctx.quadraticCurveTo(e - 6, f - 6, e, f); ctx.closePath(); ctx.fill(); });
    line(ctx, P.light, 3, [128, 74, 128, 64, 130, 54]); line(ctx, P.light, 3, [204, 74, 206, 64, 208, 54]); // ear tufts
    dot(ctx, 132, 128, 9, 5.5, "rgba(246, 169, 189, .55)"); dot(ctx, 204, 128, 9, 5.5, "rgba(246, 169, 189, .55)"); // blush
    eyes(ctx, P, p, [[144, 110, 12.5], [190, 110, 12.5]], null);
    ctx.fillStyle = P.nose; ctx.beginPath(); ctx.moveTo(161, 123); ctx.quadraticCurveTo(167, 120, 173, 123); ctx.quadraticCurveTo(170, 129, 167, 130); ctx.quadraticCurveTo(164, 129, 161, 123); ctx.fill(); // tiny nose
    if (open > 0.05) { dot(ctx, 167, 138, 7, 2 + 7 * open, "#4a1a1e"); dot(ctx, 167, 141 + 2 * open, 4.5, 1.5 + 4 * open, "#f07b8c"); }
    else { line(ctx, P.line, 3, [158, 133, 162, 137, 167, 131]); line(ctx, P.line, 3, [167, 131, 172, 137, 176, 133]); } // a little "w" mouth
    const whisker = (pts) => line(ctx, P.whisker, 1.8, pts);
    whisker([122, 126, 108, 122, 94, 122]); whisker([122, 132, 108, 134, 96, 138]);
    whisker([212, 126, 226, 122, 240, 122]); whisker([212, 132, 226, 134, 238, 138]);
    // A ribbon collar with a little gold bell, under the cheeks.
    line(ctx, P.line, 12, [136, 156, 166, 164, 196, 156]);
    line(ctx, collar || P.collar, 8, [136, 156, 166, 164, 196, 156]);
    dot(ctx, 170, 170, 7, 7, "#fbdb87"); ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.stroke();
    line(ctx, "#b8901f", 2, [166, 172, 170, 174, 174, 172]);
  }
  ctx.restore();
}

// Draws the pet with its feet at (x, y). t: seconds, for the tail and the ears. opts.collar: a holiday color
// (Michi's ribbon; Blacky keeps his blue collar and wears it as a tag).
export function drawPet(ctx, kind, x, y, scale, pose, t, opts = {}) {
  const P = PETS[kind] || PETS.puppy;
  const p = Object.assign({}, NEUTRAL, pose);
  // Shadow on the ledge, smaller while hopping.
  const lift = clamp(-p.y / 220);
  ctx.save();
  ctx.globalAlpha *= 0.35 * p.shadow * p.alpha * (1 - lift * 0.5);
  ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(x + (p.x + 8) * p.flip * scale, y, (P.kind === "puppy" ? 100 : 74) * scale * (1 - lift * 0.4), 12 * scale, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= p.alpha;
  toSprite(ctx, x, y, scale, p);
  for (const pass of ["edge", "fill"]) {
    if (P.kind === "puppy") { puppyTail(ctx, pass, P, p, t); puppyBody(ctx, pass, P); puppyHead(ctx, pass, P, p, t, opts.collar); puppyPaw(ctx, pass, P, p); }
    else { kittyTail(ctx, pass, P, p, t); kittyBody(ctx, pass, P); kittyHead(ctx, pass, P, p, t, opts.collar); kittyPaw(ctx, pass, P, p); }
  }
  ctx.restore();
}
