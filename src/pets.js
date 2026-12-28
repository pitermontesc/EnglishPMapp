// Blacky the dachshund and Michi the Angora kitty: the other two reading buddies, besides Ravncito. Original
// characters drawn with canvas shapes. They take the same pose values as Ravncito's puppet (ravncito/anim.js:
// x, y, rot, sx, sy, flip, head, wing, tail, jaw, eye, look), so every motion he has (listen, talk, think,
// cheer, wave, nod, hop, sleep…) works for them too: the wing becomes a front paw, the beak a mouth.
// Sprite space is 256 × 292 with the feet at ANCHOR, like Ravncito's, so hats and effects sit the same way.

const ANCHOR = [128, 272];
const NECK = [150, 150];       // the head turns about this point
const HEAD_TOP = [160, 44], HEAD_LOW = [160, 96];

export const PETS = {
  // A black-and-tan dachshund with a blue collar.
  puppy: {
    name: "Blacky", kind: "puppy",
    fur: "#221c20", shade: "#141013", gloss: "#4a4047", tan: "#c8742c", tanLight: "#e09a52", nose: "#0c090b",
    line: "#5e525a", edge: "#f3e7d3", collar: "#2f8fc4", eyeColor: "#b8661f", eyeLine: "#f0dcc0",
  },
  // A fluffy white Angora cat with blue eyes.
  kitty: {
    name: "Michi", kind: "kitty",
    fur: "#f7f2ea", light: "#ffffff", dark: "#ddd2c4", nose: "#f08aa5", line: "#4a3f3a", edge: "#e9ecf3",
    collar: "#7c5cff", eyeColor: "#5fb0e8", eyeLine: "#4a3f3a", whisker: "#a39488",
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

// Each shape is drawn twice: first all of them with a thick light edge (a sticker outline that reads on the
// dark page), then filled with a thin dark line.
function shape(ctx, pass, path, fill, P, line = true) {
  if (pass === "edge") { ctx.lineWidth = 13; ctx.strokeStyle = P.edge; ctx.lineJoin = "round"; ctx.stroke(path); return; }
  ctx.fillStyle = fill; ctx.fill(path);
  if (line) { ctx.lineWidth = 3; ctx.strokeStyle = P.line; ctx.lineJoin = "round"; ctx.stroke(path); }
}
// Several overlapping shapes outlined as one: a single line around their union (fluffy fur, a plumed tail).
function union(ctx, pass, paths, fill, P) {
  if (pass === "edge") { ctx.lineWidth = 13; ctx.strokeStyle = P.edge; ctx.lineJoin = "round"; paths.forEach((q) => ctx.stroke(q)); return; }
  ctx.lineWidth = 6; ctx.strokeStyle = P.line; ctx.lineJoin = "round"; paths.forEach((q) => ctx.stroke(q));
  ctx.fillStyle = fill; paths.forEach((q) => ctx.fill(q));
}
const ellipse = (cx, cy, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot, 0, TAU); return p; };
const rrect = (x, y, w, h, r) => { const p = new Path2D(); if (p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); return p; };
// An ellipse with a scalloped, fluffy edge: n tufts, each pushed out by amp.
function fluff(cx, cy, rx, ry, n = 14, amp = 0.12, rot = 0, phase = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), pt = (a, k) => { const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k; return [cx + x * c - y * s, cy + x * s + y * c]; };
  const p = new Path2D(), step = TAU / n;
  p.moveTo(...pt(phase, 1));
  for (let i = 0; i < n; i++) { const a = phase + i * step; p.quadraticCurveTo(...pt(a + step / 2, 1 + amp * 2), ...pt(a + step, 1)); }
  p.closePath();
  return p;
}
const dot = (ctx, cx, cy, rx, ry, fill, rot = 0) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU); ctx.fill(); };

function eyes(ctx, P, p, kind, cx, cy, far) {
  const [lx, ly] = p.look || [0, 0];
  ctx.lineCap = "round";
  const draw = (ex, ey, r) => {
    switch (p.eye) {
      case "closed": case "sleep": ctx.strokeStyle = P.eyeLine; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ex, ey - 2, r * 0.9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); break;
      case "happy": ctx.strokeStyle = P.eyeLine; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(ex, ey + 4, r * 0.9, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke(); break;
      case "dizzy": ctx.strokeStyle = P.eyeLine; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(ex - r * 0.7, ey - r * 0.7); ctx.lineTo(ex + r * 0.7, ey + r * 0.7); ctx.moveTo(ex + r * 0.7, ey - r * 0.7); ctx.lineTo(ex - r * 0.7, ey + r * 0.7); ctx.stroke(); break;
      default: {
        const rr = p.eye === "wide" ? r * 1.2 : r;
        if (kind === "kitty") {
          dot(ctx, ex, ey, rr, rr * 1.1, P.eyeColor);
          ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.stroke();
          dot(ctx, ex + lx * 3, ey + ly * 3, rr * 0.4, rr * 0.9, "#1b1d24");
        } else {
          // Amber eyes with a light rim, so they read on the black head.
          dot(ctx, ex, ey, rr + 2, rr * 1.12 + 2, P.eyeLine);
          dot(ctx, ex, ey, rr, rr * 1.12, P.eyeColor);
          dot(ctx, ex + lx * 2.5, ey + ly * 2.5, rr * 0.6, rr * 0.7, "#120c0a");
        }
        dot(ctx, ex + lx * 3 + rr * 0.32, ey + ly * 3 - rr * 0.38, rr * 0.3, rr * 0.3, "#ffffff");
        if (p.eye === "worried") { ctx.strokeStyle = P.eyeLine; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - r, ey - r * 1.6); ctx.lineTo(ex + r, ey - r * 2.1); ctx.stroke(); }
      }
    }
  };
  draw(cx, cy, kind === "kitty" ? 10 : 8);
  draw(far[0], far[1], kind === "kitty" ? 8.5 : 6.5); // the far eye, smaller in three-quarter view
}

// ---------- Blacky, the dachshund ----------
// Long and low: the body runs back from the chest to a thin tail; four short legs with tan socks.
const PUP_SHOULDER = [190, 226];
function puppyTail(ctx, pass, P, p, t) {
  const wag = (p.tail || 0) * 2 + Math.sin(t * 9) * 0.3;
  ctx.save(); about(ctx, [52, 206], wag);
  const q = new Path2D(); q.moveTo(58, 198); q.bezierCurveTo(34, 196, 18, 182, 10, 160); q.bezierCurveTo(24, 176, 40, 184, 58, 216); q.closePath();
  shape(ctx, pass, q, P.fur, P);
  ctx.restore();
}
function puppyBody(ctx, pass, P) {
  shape(ctx, pass, rrect(56, 230, 20, 40, 10), P.shade, P);                     // far back leg
  shape(ctx, pass, rrect(166, 232, 20, 38, 10), P.shade, P);                    // far front leg
  if (pass === "fill") { dot(ctx, 66, 266, 13, 6, P.tan); dot(ctx, 176, 266, 13, 6, P.tan); }
  union(ctx, pass, [rrect(40, 180, 166, 68, 34), ellipse(180, 170, 32, 36), rrect(66, 230, 24, 42, 12)], P.fur, P); // body, neck, near back leg
  if (pass === "fill") { ctx.strokeStyle = P.line; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(76, 226, 22, 0.75 * Math.PI, 1.45 * Math.PI); ctx.stroke(); } // the haunch
  if (pass === "fill") {
    ctx.strokeStyle = P.gloss; ctx.lineWidth = 6; ctx.lineCap = "round";        // shine along the back
    ctx.beginPath(); ctx.moveTo(62, 192); ctx.quadraticCurveTo(110, 182, 150, 186); ctx.stroke();
    dot(ctx, 204, 196, 9, 13, P.tan, -0.3);                                     // tan chest
    dot(ctx, 79, 268, 15, 7, P.tan);                                            // near back paw
    dot(ctx, 76, 262, 9, 4, P.tanLight);
  }
}
function puppyPaw(ctx, pass, P, p) {
  const raise = clamp(Math.abs(p.wing || 0) / 1.5);
  ctx.save();
  about(ctx, PUP_SHOULDER, -raise * 2.1);
  shape(ctx, pass, rrect(180, 222, 24, 48, 12), P.fur, P);
  if (pass === "fill") { ctx.fillStyle = P.tan; ctx.fill(rrect(181, 252, 22, 17, 8)); }
  shape(ctx, pass, ellipse(193, 268, 16, 7), P.tan, P);
  ctx.restore();
}
function puppyHead(ctx, pass, P, p, t, collar) {
  ctx.save();
  ctx.translate(p.headX || 0, p.headY || 0);
  about(ctx, NECK, headAngle(p));
  const open = clamp(-(p.jaw || 0) / 0.3);
  const flop = -(p.head || 0) * 0.8 + Math.sin(t * 2.1) * 0.04;
  // The collar sits on the neck and turns with the head.
  if (pass === "fill") {
    ctx.fillStyle = P.collar; ctx.strokeStyle = P.line; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(170, 156, 30, 9, -0.25, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fbdb87"; ctx.fillRect(178, 154, 11, 11); ctx.strokeStyle = "#7a5a1a"; ctx.strokeRect(180.5, 156.5, 6, 6);
    if (collar) { dot(ctx, 196, 170, 6, 6, collar); ctx.strokeStyle = P.line; ctx.stroke(); }
  }
  ctx.save(); about(ctx, [134, 70], flop * 0.6);                                // far ear
  const far = new Path2D(); far.moveTo(134, 64); far.bezierCurveTo(110, 70, 104, 120, 112, 146); far.bezierCurveTo(126, 150, 140, 120, 146, 74); far.closePath();
  shape(ctx, pass, far, P.shade, P); ctx.restore();
  shape(ctx, pass, ellipse(160, 100, 50, 50), P.fur, P);                        // head
  const snout = new Path2D(); snout.moveTo(176, 90); snout.bezierCurveTo(210, 88, 236, 98, 240, 112); snout.bezierCurveTo(242, 126, 222, 136, 196, 136); snout.bezierCurveTo(178, 136, 170, 118, 176, 90); snout.closePath();
  shape(ctx, pass, snout, P.fur, P);                                             // long snout
  if (pass === "fill") {
    ctx.fillStyle = P.tan; ctx.beginPath(); ctx.moveTo(182, 118); ctx.bezierCurveTo(200, 124, 222, 126, 238, 118); ctx.bezierCurveTo(232, 132, 212, 138, 194, 136); ctx.bezierCurveTo(184, 134, 180, 126, 182, 118); ctx.fill(); // tan muzzle
    dot(ctx, 170, 124, 12, 9, P.tan, 0.3);                                       // tan cheek
    dot(ctx, 184, 74, 6.5, 4.5, P.tan, -0.2); dot(ctx, 152, 74, 5, 3.6, P.tan, 0.1); // tan eyebrow dots
    ctx.strokeStyle = P.gloss; ctx.lineWidth = 5; ctx.lineCap = "round";        // shine on the head
    ctx.beginPath(); ctx.arc(152, 96, 38, 1.15 * Math.PI, 1.42 * Math.PI); ctx.stroke();
    if (open > 0.05) {                                                           // open mouth and tongue
      dot(ctx, 214, 138, 14, 3 + 9 * open, "#5a1f22");
      dot(ctx, 212, 142 + 4 * open, 9, 3 + 6 * open, "#f07b8c");
    } else { ctx.strokeStyle = P.eyeLine; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(196, 134); ctx.quadraticCurveTo(214, 138, 230, 128); ctx.stroke(); }
    dot(ctx, 238, 108, 10, 8, P.nose);                                           // nose
    dot(ctx, 236, 105, 3.5, 2, "rgba(255,255,255,.55)");
    eyes(ctx, P, p, "puppy", 184, 90, [154, 89]);
  }
  ctx.save(); about(ctx, [146, 68], flop);                                       // near ear, long and floppy
  const ear = new Path2D(); ear.moveTo(144, 62); ear.bezierCurveTo(116, 66, 108, 132, 120, 160); ear.bezierCurveTo(136, 168, 156, 150, 160, 126); ear.bezierCurveTo(164, 100, 162, 76, 144, 62); ear.closePath();
  shape(ctx, pass, ear, P.shade, P);
  if (pass === "fill") { ctx.strokeStyle = P.gloss; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(140, 76); ctx.quadraticCurveTo(128, 104, 130, 140); ctx.stroke(); }
  ctx.restore();
  ctx.restore();
}

// ---------- Michi, the Angora kitty ----------
// Sitting up: a fluffy body, a big ruff around the face, tufted ears and a plumed tail.
const CAT_SHOULDER = [168, 200];
function kittyTail(ctx, pass, P, p, t) {
  const wag = (p.tail || 0) * 2 + Math.sin(t * 2.2) * 0.14;
  ctx.save(); about(ctx, [84, 248], wag);
  // A plume of tufts along a curve that rises behind the back.
  const pts = [[84, 252, 14], [64, 246, 17], [46, 232, 20], [36, 210, 22], [36, 186, 23], [44, 164, 22], [56, 148, 19]];
  union(ctx, pass, pts.map(([x, y, r], i) => fluff(x, y, r, r, 8, 0.14, 0, i)), P.fur, P);
  if (pass === "fill") { ctx.strokeStyle = P.dark; ctx.lineWidth = 3; ctx.lineCap = "round"; [[44, 222, 54, 196], [40, 190, 48, 170]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo(a + 10, (b + d) / 2, c, d); ctx.stroke(); }); }
  ctx.restore();
}
function kittyBody(ctx, pass, P) {
  union(ctx, pass, [fluff(120, 214, 52, 54, 16, 0.07), fluff(96, 246, 38, 26, 10, 0.1, 0, 0.3), fluff(156, 172, 34, 32, 10, 0.12, 0, 0.2)], P.fur, P); // body, haunch, chest mane
  shape(ctx, pass, fluff(92, 265, 20, 9, 8, 0.12), P.fur, P);                   // back foot
  // The far front leg, in front of the body and just behind the near one, a shade darker: both front paws show.
  union(ctx, pass, [rrect(134, 210, 26, 56, 13), fluff(146, 263, 17, 10, 8, 0.12)], "#ede6db", P);
  if (pass === "fill") {
    ctx.strokeStyle = P.line; ctx.globalAlpha = 0.35; ctx.lineWidth = 2.5; ctx.lineCap = "round";
    [[141, 259, 141, 268], [147, 259, 147, 269], [153, 259, 153, 268]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
    ctx.globalAlpha = 1;
  }
  if (pass === "fill") {
    ctx.strokeStyle = P.dark; ctx.lineWidth = 3; ctx.lineCap = "round";         // a few strands of fur
    [[100, 196, 92, 214], [84, 230, 80, 246], [150, 200, 146, 216], [124, 236, 120, 252]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
  }
}
function kittyPaw(ctx, pass, P, p) {
  const raise = clamp(Math.abs(p.wing || 0) / 1.5);
  ctx.save();
  about(ctx, CAT_SHOULDER, -raise * 2.3);
  union(ctx, pass, [rrect(160, 204, 28, 62, 14), fluff(174, 262, 19, 11, 8, 0.12)], P.fur, P);
  if (pass === "fill") {
    ctx.strokeStyle = P.dark; ctx.lineWidth = 2.5; ctx.lineCap = "round";
    [[168, 258, 168, 268], [175, 258, 175, 269], [182, 258, 182, 268]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(164, 222); ctx.lineTo(166, 240); ctx.stroke();
  }
  ctx.restore();
}
function kittyHead(ctx, pass, P, p, t, collar) {
  ctx.save();
  ctx.translate(p.headX || 0, p.headY || 0);
  about(ctx, NECK, headAngle(p));
  const open = clamp(-(p.jaw || 0) / 0.3);
  const twitch = Math.max(0, Math.sin(t * 1.3) - 0.97) * 6;
  const ear = (a, tip, b) => { const e = new Path2D(); e.moveTo(a[0], a[1]); e.quadraticCurveTo((a[0] + tip[0]) / 2 - 4, (a[1] + tip[1]) / 2, tip[0], tip[1]); e.quadraticCurveTo((b[0] + tip[0]) / 2 + 4, (b[1] + tip[1]) / 2, b[0], b[1]); e.closePath(); return e; };
  const farEar = ear([108, 82], [112, 30 - twitch], [146, 62]), nearEar = ear([170, 58], [200, 30], [206, 84]);
  shape(ctx, pass, farEar, P.fur, P);
  // The ruff: fluffy cheeks around the round face.
  union(ctx, pass, [fluff(158, 108, 62, 48, 16, 0.09, 0, 0.1), ellipse(158, 98, 52, 48)], P.fur, P);
  shape(ctx, pass, nearEar, P.fur, P);
  if (pass === "fill") {
    ctx.fillStyle = "rgba(240, 138, 165, .55)";                                  // pink inside the ears
    [[116, 44, 120, 72, 140, 64], [194, 42, 196, 76, 178, 64]].forEach(([a, b, c, d, e, f]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.lineTo(e, f); ctx.closePath(); ctx.fill(); });
    ctx.strokeStyle = P.light; ctx.lineWidth = 2.5; ctx.lineCap = "round";      // white tufts in the ears
    [[124, 70, 120, 52], [130, 68, 128, 54], [188, 70, 192, 54], [182, 68, 186, 56]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
    dot(ctx, 196, 122, 24, 16, P.light, -0.1);                                   // muzzle
    if (open > 0.05) {
      dot(ctx, 202, 132, 8, 2 + 8 * open, "#5a1f22");
      dot(ctx, 202, 135 + 3 * open, 5, 2 + 4 * open, "#f07b8c");
    } else { ctx.strokeStyle = P.line; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(206, 120); ctx.quadraticCurveTo(204, 129, 197, 129); ctx.moveTo(206, 120); ctx.quadraticCurveTo(208, 129, 215, 128); ctx.stroke(); }
    ctx.fillStyle = P.nose; ctx.beginPath(); ctx.moveTo(200, 112); ctx.lineTo(213, 112); ctx.lineTo(206.5, 120); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = P.whisker; ctx.lineWidth = 1.6;                           // whiskers
    [[214, 122, 246, 114], [214, 126, 248, 126], [214, 130, 244 , 138], [186, 124, 164, 120], [186, 128, 164, 132]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); });
    eyes(ctx, P, p, "kitty", 186, 96, [150, 94]);
    dot(ctx, 176, 118, 7, 4.5, "rgba(240, 138, 165, .4)");                       // cheek
    // A ribbon collar with a little bell, under the ruff.
    ctx.fillStyle = collar || P.collar; ctx.beginPath(); ctx.ellipse(164, 152, 26, 6, -0.12, 0, TAU); ctx.fill();
    dot(ctx, 172, 160, 6, 6, "#fbdb87"); ctx.strokeStyle = P.line; ctx.lineWidth = 2; ctx.stroke();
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
  ctx.fillStyle = "#000"; ctx.beginPath(); ctx.ellipse(x + (p.x + 8) * p.flip * scale, y, (P.kind === "puppy" ? 96 : 70) * scale * (1 - lift * 0.4), 12 * scale, 0, 0, TAU); ctx.fill();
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
