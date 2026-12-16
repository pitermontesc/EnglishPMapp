import { drawPuppet, drawShadow, NEUTRAL, ANCHOR, WING_PIVOT, WING_TIP } from './puppet.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const sin = (t, hz, ph = 0) => Math.sin((t * hz + ph) * Math.PI * 2);
const bump = (t, a, d) => { const k = (t - a) / d; return k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0; };
const env = (t, dur, inT = 0.25, outT = 0.25) => smooth(t / inT) * (1 - smooth((t - (dur - outT)) / outT));
const mod = (a, n) => ((a % n) + n) % n;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export function blinkEye(t, base = 'open', { every = 3.4, seed = 0 } = {}) {
  const n = Math.floor(t / every);
  for (const k of [n - 1, n]) {
    const t0 = k * every + hash(k + seed) * every * 0.6;
    const starts = hash(k + seed + 0.37) < 0.25 ? [t0, t0 + 0.24] : [t0];
    for (const s of starts) {
      const u = t - s;
      if (u >= 0 && u < 0.035) return 'half';
      if (u >= 0.035 && u < 0.115) return 'closed';
      if (u >= 0.115 && u < 0.15) return 'half';
    }
  }
  return base;
}

export function saccade(t, { amount = 0.6, seed = 3 } = {}) {
  let t0 = -1, k = 0;
  while (t0 + 1 + hash(k + seed) * 2 <= t && k < 1e4) { t0 += 1 + hash(k + seed) * 2; k++; }
  const target = (i) => [(hash(i + seed + 0.11) - 0.5) * 2 * amount, (hash(i + seed + 0.71) - 0.5) * amount * 0.5];
  const a = target(k - 1), b = target(k), m = smooth((t - t0) / 0.08);
  return [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
}

const eyes = (t, base = 'open') => blinkEye(t, base);
const LEG = 46;

function gait(speed, amp) {
  return Math.max(0.6, speed / (4 * LEG * Math.sin(amp)));
}

export const ANIMATIONS = {
  idle: {
    desc: 'Standing, breathing, glancing around with small eye darts, tail swaying, blinking at irregular times.',
    loop: true,
    pose: (t) => ({ sy: 1 + sin(t, 0.5) * 0.012, head: sin(t, 0.23) * 0.04, tail: sin(t, 0.31) * 0.05, look: saccade(t), eye: eyes(t) }),
  },
  blink: { desc: 'One blink.', dur: 0.25, pose: (t) => ({ eye: t < 0.04 || t > 0.16 ? (t > 0.2 || t < 0.01 ? 'open' : 'half') : 'closed' }) },
  look: {
    desc: 'Looks toward a point: opts.dir is -1 (behind him) to 1 (ahead), opts.up -1 to 1. The head turns and the eye follows. For a point on screen, use aim on the beat instead.',
    dur: 0.6,
    pose: (t, o) => { const k = smooth(t / 0.3); const dir = o.dir ?? 1, up = o.up ?? 0; return { head: (-up * 0.22 + (dir < 0 ? 0.08 : 0)) * k, look: [dir * k, -up * k], eye: eyes(t) }; },
  },
  look_back: {
    desc: 'Turns around to face the other way, holds, and turns back. The flip itself takes three frames inside a squash and a little hop, so he is never seen edge-on for long.',
    dur: 1.6,
    pose: (t) => {
      const out = smooth((t - 0.12) / 0.1), back = smooth((t - 1.36) / 0.1), k = out - back;
      const sq = bump(t, 0.04, 0.3) + bump(t, 1.28, 0.3);
      return { flip: k > 0.5 ? -1 : 1, sx: 1 - Math.sin(k * Math.PI) * 0.45, sy: 1 - sq * 0.08, y: -sq * 14, tail: sq * 0.2, eye: eyes(t) };
    },
  },
  tilt: { desc: 'Curious head tilt, a "huh?" beat; pair with a drawn question mark.', dur: 1.3, pose: (t) => ({ head: -0.28 * env(t, 1.3, 0.25, 0.3), look: [0, -0.6 * env(t, 1.3)], eye: 'open' }) },
  think: { desc: 'Head up and back, eye up, wing tip raised to the chin; holds while he thinks.', loop: true, pose: (t) => ({ head: -0.2 + sin(t, 0.4) * 0.03, look: [0.4, -1], wing: -3.05 + sin(t, 0.8) * 0.04, wingS: 0.55, wingX: 70, wingY: -6, tail: sin(t, 0.4) * 0.04, eye: eyes(t) }) },
  nod: { desc: 'Two nods, a yes.', dur: 0.9, pose: (t) => ({ head: 0.2 * Math.max(0, Math.sin(t / 0.9 * Math.PI * 4)), eye: 'open' }) },
  shake: { desc: 'Shakes his head, a no.', dur: 1.0, pose: (t) => ({ head: 0.06 * Math.sin(t * Math.PI * 8) * env(t, 1, 0.1, 0.2), headX: 5 * Math.sin(t * Math.PI * 8) * env(t, 1, 0.1, 0.2), eye: 'closed' }) },
  talk: {
    desc: 'Speaks. With opts.text (and opts.cps, characters per second, default 14) the beak opens once per syllable and closes on spaces and punctuation, so it matches the words in his bubble; without text it chatters. Loop it while the bubble shows.',
    loop: true,
    pose: (t, o) => {
      let open;
      if (o.text) {
        const cps = o.cps ?? 14, i = Math.floor(t * cps), ch = o.text[i] ?? ' ', u = mod(t * cps, 1);
        open = i < o.text.length && /[aeiouáéíóúãõâêôy]/i.test(ch) ? Math.sin(u * Math.PI) : /[a-z0-9]/i.test(ch) ? 0.35 * Math.sin(u * Math.PI) : 0;
      } else open = Math.max(0, Math.sin(t * Math.PI * 7));
      return { jaw: -0.3 * open, head: sin(t, 1.4) * 0.05, eye: eyes(t) };
    },
  },
  wave: { desc: 'Raises the wing and waves, a hello.', dur: 1.8, pose: (t) => ({ wing: env(t, 1.8, 0.3, 0.3) * (1.35 + sin(t, 3) * 0.3), head: -0.06 * env(t, 1.8), tail: env(t, 1.8) * sin(t, 1.5) * 0.06, eye: t > 0.3 && t < 1.5 ? 'happy' : 'open' }) },
  point: {
    desc: 'Points with his wing at something in front of him; give the beat aim: { x, y, scale, target: [tx, ty] } and he turns to face the target and aims eye, head, and wing at it. Holds.',
    dur: 1.0,
    pose: (t) => { const k = smooth(t / 0.35), j = bump(t, 0.35, 0.3); return { wing: -2.65 * k - j * 0.12, wingS: 1 - 0.4 * k, wingX: 70 * k, wingY: 40 * k, look: [k, 0], head: -0.04 * k, x: j * 4, eye: 'open' }; },
  },
  present: {
    desc: 'Leans back toward content behind him and sweeps the wing open toward it, "look at this"; holds. With aim, he turns his back to the target so the wing opens toward it.',
    dur: 1.2,
    pose: (t) => { const k = smooth(t / 0.4); return { wing: 1.0 * k + bump(t, 0.4, 0.35) * 0.15, head: 0.05 * k, look: [-k, 0.2 * k], rot: -0.04 * k, eye: 'open' }; },
  },
  cheer: { desc: 'Triumph: wing thrown up, head back, happy eyes, a little bounce.', loop: true, pose: (t) => ({ wing: 1.6 + sin(t, 2) * 0.12, head: -0.16, eye: 'happy', y: -Math.abs(sin(t, 1)) * 10, tail: sin(t, 2) * 0.08, jaw: -0.05 }) },
  flap: { desc: 'Fast flapping with a little lift off the ground.', loop: true, pose: (t) => { const f = (sin(t, 4) + 1) / 2; return { wing: 0.15 + f * 1.3, y: -8 - f * 12, legL: 0.1, legR: -0.1, eye: 'wide' }; } },
  walk: {
    desc: 'A walk cycle whose cadence follows opts.speed (sprite px per second, default 120), so the feet do not skate: the planted foot stays put while the body passes over it. The pose carries x = t * speed in the direction he faces, so a flipped walk goes left.',
    loop: true,
    pose: (t, o) => {
      const speed = o.speed ?? 120, amp = 0.32, hz = gait(speed, amp), e = smooth(t / 0.3);
      const s = sin(t, hz) * e, c = sin(t, hz, 0.25) * e;
      return { x: t * speed, legL: s * amp, legR: -s * amp, liftL: Math.max(0, c) * 12, liftR: Math.max(0, -c) * 12, y: -Math.abs(c) * 6, rot: s * 0.035, head: -s * 0.05, tail: -s * 0.06, wing: 0.05 + Math.abs(s) * 0.12, eye: eyes(t) };
    },
  },
  hop: { desc: 'Crouch, jump, land with squash.', dur: 1.0, pose: (t) => { const air = bump(t, 0.18, 0.55); const crouch = bump(t, 0, 0.18) + bump(t, 0.73, 0.27); return { y: -air * 170, sy: 1 - crouch * 0.15 + air * 0.07, sx: 1 + crouch * 0.08, wing: air * 1.0, legL: air * 0.3, legR: air * 0.2, head: -air * 0.08, tail: air * 0.2 - crouch * 0.1, eye: 'open' }; } },
  jump_happy: { desc: 'A big happy jump, wing up, legs kicking.', dur: 1.0, pose: (t) => { const air = bump(t, 0.18, 0.55); const crouch = bump(t, 0, 0.18) + bump(t, 0.73, 0.27); return { y: -air * 210, sy: 1 - crouch * 0.15 + air * 0.09, sx: 1 + crouch * 0.08, wing: air * 1.6, legL: air * 0.5, legR: -air * 0.35, head: -air * 0.15, tail: air * 0.25, eye: air > 0.1 ? 'happy' : 'open', rot: -air * 0.06 }; } },
  dance: {
    desc: 'Dances on the beat (opts.bpm, default 120): sways, head bobs, steps foot to foot, wing pumps.',
    loop: true,
    pose: (t, o) => { const b = (o.bpm ?? 120) / 60, s = sin(t, b / 2); return { rot: s * 0.09, y: -Math.abs(sin(t, b)) * 14, head: sin(t, b) * 0.12, tail: -s * 0.12, legL: s * 0.2, legR: s * 0.2, liftL: Math.max(0, s) * 8, liftR: Math.max(0, -s) * 8, wing: 0.3 + Math.max(0, s) * 1.1, eye: Math.floor(t * b) % 4 === 3 ? 'happy' : 'open', jaw: -0.06 }; },
  },
  surprised: { desc: 'Startled: jumps back a little, eye wide, wing out.', dur: 0.9, pose: (t) => { const k = bump(t, 0, 0.35); return { y: -k * 50, x: -k * 20, eye: 'wide', wing: 0.9 * smooth(t / 0.15), head: -0.15 * smooth(t / 0.15), tail: 0.2 * smooth(t / 0.15), sy: 1 + k * 0.06 }; } },
  eureka: { desc: 'An idea lands: a small hop, eye wide then happy, wing shoots up. Pair with a spark or lightbulb.', dur: 1.2, pose: (t) => { const air = bump(t, 0.1, 0.4); return { y: -air * 60, eye: t < 0.35 ? 'wide' : 'happy', wing: 1.7 * smooth((t - 0.1) / 0.2), head: -0.18 * smooth(t / 0.2), tail: air * 0.25, sy: 1 + air * 0.06 }; } },
  sad: { desc: 'Deflated: head down, eye closed, wing drooping, body squashed.', loop: true, pose: (t) => ({ head: 0.25, eye: 'closed', sy: 0.95, wing: -0.08, tail: -0.1, y: 3 + sin(t, 0.3) * 1.5 }) },
  shiver: { desc: 'Nervous tremble.', loop: true, pose: (t) => ({ x: Math.sin(t * 90) * 2, head: 0.05, eye: 'worried', sy: 0.97, wing: 0.1, tail: Math.sin(t * 70) * 0.03 }) },
  sleep: { desc: 'Dozes standing up: eye closed, head drooped, slow deep breaths. Draw floating "z" glyphs above his head.', loop: true, pose: (t) => ({ eye: 'closed', head: 0.3 + sin(t, 0.25) * 0.03, sy: 1 + sin(t, 0.25) * 0.03, tail: -0.05, jaw: 0.1 }) },
  dizzy: { desc: 'Dazed after a bump: spiral eye, body sways in a circle.', loop: true, pose: (t) => ({ eye: 'dizzy', spin: t * 8, rot: sin(t, 0.8) * 0.06, head: sin(t, 0.8, 0.25) * 0.12, x: sin(t, 0.8) * 6, tail: sin(t, 0.8) * 0.1 }) },
  bow: { desc: 'Bows forward and comes back up, for thank-yous and end cards.', dur: 1.6, pose: (t) => { const k = env(t, 1.6, 0.35, 0.45); return { rot: 0.32 * k, head: 0.22 * k, wing: -0.5 * k, tail: -0.2 * k, eye: k > 0.5 ? 'closed' : 'open', y: 6 * k }; } },
  wait: { desc: 'Waits impatiently: taps a foot, glances aside, sighs.', loop: true, pose: (t) => ({ liftR: Math.max(0, sin(t, 2.2)) * 7, legR: Math.max(0, sin(t, 2.2)) * 0.08, look: [-0.8 * smooth((sin(t, 0.2) + 1) / 2), 0], eye: blinkEye(t, 'half'), head: sin(t, 0.2) * 0.04, tail: sin(t, 2.2) * 0.03 }) },
  inspect: { desc: 'Leans in to examine something ahead of him, eye narrowed, head forward. Use aim to point his gaze at it.', loop: true, pose: (t) => ({ rot: 0.08, head: 0.12, headX: 6, look: [1, 0.3], eye: blinkEye(t, 'half'), tail: 0.1 + sin(t, 0.5) * 0.03, x: 8 }) },
  type: {
    desc: 'Types on a laptop on a desk in front of him: head down toward the screen, wing tip tapping the keys. Draw him with drawRavncito(..., { prop: \'laptop\' }) so the desk sits between his body and his wing.',
    loop: true,
    pose: (t) => ({ head: 0.16 + sin(t, 0.7) * 0.02, look: [1, 0.6], wing: -2.5 + Math.abs(sin(t, 5)) * 0.16, wingS: 0.6, wingX: 84, wingY: 22, eye: eyes(t) }),
  },
  hold_sign: {
    desc: 'Holds a sign up over his head with his wing. Draw him with drawRavncito(..., { prop: \'sign\', sign: text }) so the sign sits between his body and his wing.',
    loop: true,
    pose: (t) => ({ wing: 2.62 + sin(t, 0.8) * 0.03, wingS: 0.8, wingX: -22, wingY: -2, head: 0.04, look: [0, -0.8], y: sin(t, 0.8) * 1.5, eye: eyes(t) }),
  },
  fly: {
    desc: 'Flies: both wings beat (the far wing shows behind his body), legs tucked, body bobbing opts.height sprite px (default 140) above his ground line. Move him with extra x/y; the shadow shrinks with height.',
    loop: true,
    pose: (t, o) => { const f = sin(t, o.hz ?? 3); return { y: -(o.height ?? 140) + sin(t, 1.5) * 8, wing: 0.5 + f * 0.9, farWing: 0.85 + f * 0.9, farWingShow: 1, legL: 0.7, legR: 0.6, liftL: 12, liftR: 12, rot: -0.08 + sin(t, 1.5) * 0.02, tail: -f * 0.08, head: -0.05, eye: eyes(t) }; },
  },
  take_off: {
    desc: 'Crouches, flaps, and rises to opts.height (default 140); follow it with a fly beat with the same height.',
    dur: 0.9,
    pose: (t, o) => { const k = smooth((t - 0.2) / 0.7), crouch = bump(t, 0, 0.25), f = sin(t, 3); return { y: -(o.height ?? 140) * k + crouch * 8, sy: 1 - crouch * 0.12, wing: (0.5 + f * 0.9) * smooth(t / 0.2), farWing: (0.85 + f * 0.9) * smooth(t / 0.2), farWingShow: smooth(t / 0.15), legL: 0.7 * k, legR: 0.6 * k, liftL: 12 * k, liftR: 12 * k, rot: -0.08 * k, eye: 'open' }; },
  },
  land: {
    desc: 'Glides down from opts.height (default 140) and lands with a squash; follow it with any standing beat.',
    dur: 0.9,
    pose: (t, o) => { const k = smooth(t / 0.7), squash = bump(t, 0.68, 0.22), f = sin(t, 3) * (1 - k); return { y: -(o.height ?? 140) * (1 - k), sy: 1 - squash * 0.14, sx: 1 + squash * 0.08, wing: 0.5 * (1 - k) + f * 0.9, farWing: 0.85 * (1 - k) + f * 0.9, farWingShow: 1 - smooth((t - 0.7) / 0.15), legL: 0.7 * (1 - k), legR: 0.6 * (1 - k), liftL: 12 * (1 - k), liftR: 12 * (1 - k), rot: -0.08 * (1 - k), tail: squash * -0.2, eye: 'open' }; },
  },
  lurk: { desc: 'Peeks up from below a line, glances, sinks back. Clip at the ground line yourself.', dur: 2.2, pose: (t) => { const up = env(t, 2.2, 0.45, 0.45); return { y: 300 - up * 200, look: [clamp(sin(t, 0.6) * 2.5, -1, 1), 0], eye: eyes(t), shadow: 0 }; } },
};

const BREATH = (t) => ({ sy: 1 + sin(t, 0.5) * 0.012, head: sin(t, 0.23) * 0.02, tail: sin(t, 0.31) * 0.04, eye: blinkEye(t, 'open', { seed: 5 }) });

export function pose(name, t, opts = {}) {
  const a = ANIMATIONS[name];
  if (!a) throw new Error(`unknown Ravncito animation: ${name}`);
  if (a.loop) {
    const p = a.pose(Math.max(0, t), opts);
    return t < 0.2 ? blend(NEUTRAL, p, smooth(t / 0.2)) : p;
  }
  const p = a.pose(clamp(t, 0, a.dur), opts);
  if (t <= a.dur) return p;
  const b = BREATH(t - a.dur);
  const base = p.eye ?? 'open';
  return { ...p, sy: (p.sy ?? 1) * b.sy, head: (p.head ?? 0) + b.head, tail: (p.tail ?? 0) + b.tail, eye: base === 'open' ? b.eye : base };
}

export function blend(a, b, k) {
  const out = {};
  for (const key of new Set([...Object.keys(NEUTRAL), ...Object.keys(a), ...Object.keys(b)])) {
    const va = a[key] ?? NEUTRAL[key], vb = b[key] ?? NEUTRAL[key];
    if (typeof vb === 'number' && typeof va === 'number') out[key] = va * (1 - k) + vb * k;
    else if (Array.isArray(vb) && Array.isArray(va)) out[key] = vb.map((v, i) => va[i] * (1 - k) + v * k);
    else out[key] = k < 0.5 ? va : vb;
  }
  return out;
}

export function aimAt(p, { x, y, scale, target }, mode = 'point') {
  const [tx, ty] = target;
  const facing = tx >= x + (p.x ?? 0) * (p.flip ?? 1) * scale ? 1 : -1;
  const flip = mode === 'present' ? -facing : facing;
  const eyeY = y + (p.y ?? 0) * scale - 225 * scale;
  const dx = Math.abs(tx - x), dy = ty - eyeY, ang = Math.atan2(dy, Math.max(1, dx));
  const out = { ...p, flip };
  const lk = mode === 'present' ? -1 : 1;
  out.look = [lk * Math.cos(ang), clamp(Math.sin(ang) * 1.2, -1, 1)];
  out.head = (p.head ?? 0) + clamp(ang, -0.6, 0.6) * 0.35;
  if (mode === 'point') out.wing = (p.wing ?? 0) + clamp(ang, -0.8, 0.8) * 0.6 * smooth(Math.abs(p.wing ?? 0) / 2);
  return out;
}

function beatPose(beats, i, t) {
  const b = beats[i], u = t - b.at, a = ANIMATIONS[b.anim];
  if (!a) throw new Error(`unknown Ravncito animation: ${b.anim}`);
  const lt = b.repeat && !a.loop ? mod(u, a.dur) : u;
  const inherited = i > 0 ? heldFlip(beats, i - 1) : 1;
  const base = pose(b.anim, lt, b.opts);
  if (base.flip !== undefined) base.flip *= inherited;
  let p = { ...base, ...b.extra };
  if (b.aim) p = aimAt(p, b.aim, b.aim.mode ?? (b.anim === 'present' ? 'present' : 'point'));
  else if (p.flip === undefined) p.flip = inherited;
  return p;
}

function heldFlip(beats, i) {
  const b = beats[i];
  if (b.aim) return aimAt({ ...pose(b.anim, 0, b.opts), ...b.extra }, b.aim, b.aim.mode ?? (b.anim === 'present' ? 'present' : 'point')).flip;
  if (b.extra && b.extra.flip !== undefined) return b.extra.flip;
  return i > 0 ? heldFlip(beats, i - 1) : 1;
}

function rawTrack(beats, t, xf) {
  let i = 0;
  while (i + 1 < beats.length && t >= beats[i + 1].at) i++;
  const cur = beatPose(beats, i, t);
  const lt = t - beats[i].at;
  return i > 0 && lt < xf ? blend(beatPose(beats, i - 1, t), cur, smooth(lt / xf)) : cur;
}

export function track(beats, t, { xf = 0.2, follow = true } = {}) {
  const p = rawTrack(beats, t, xf);
  if (!follow) return p;
  const dt = 1 / 30, p1 = rawTrack(beats, t - dt, xf), p2 = rawTrack(beats, t - 2 * dt, xf);
  const vy = ((p.y ?? 0) - (p1.y ?? 0)) / dt, vy1 = ((p1.y ?? 0) - (p2.y ?? 0)) / dt, ay = (vy - vy1) / dt;
  const vx = ((p.x ?? 0) - (p1.x ?? 0)) / dt, vrot = ((p.rot ?? 0) - (p1.rot ?? 0)) / dt;
  const stretch = clamp(Math.abs(vy) * 0.00016, 0, 0.07);
  return {
    ...p,
    head: (p.head ?? 0) + clamp(-vy * 0.00035 + ay * 0.000012 - vrot * 0.05, -0.14, 0.14),
    wing: (p.wing ?? 0) + clamp(vy * 0.0007, -0.25, 0.25),
    tail: (p.tail ?? 0) + clamp(-vy * 0.0008 - vx * 0.0006 + ay * 0.00003, -0.3, 0.3),
    sy: (p.sy ?? 1) * (1 + stretch),
    sx: (p.sx ?? 1) / Math.sqrt(1 + stretch),
  };
}

export function events(beats, duration, { fps = 30, at = 0, x = 960, scale = 1, W = 1920 } = {}) {
  const out = [];
  const push = (t, kind, p) => {
    const bx = typeof x === 'function' ? x(t) : x;
    const sx = bx + (p.x ?? 0) * (p.flip ?? 1) * scale;
    out.push({ t: +(at + t).toFixed(4), kind, x: +sx.toFixed(1), pan: +clamp((sx - W / 2) / (W / 2) * 0.7, -0.7, 0.7).toFixed(3) });
  };
  let prev = rawTrack(beats, 0, 0.2), prevVw = 0;
  for (let f = 1; f <= duration * fps; f++) {
    const t = f / fps, p = rawTrack(beats, t, 0.2);
    for (const leg of ['liftL', 'liftR']) if ((prev[leg] ?? 0) > 1.5 && (p[leg] ?? 0) <= 1.5 && (p.y ?? 0) > -6) push(t, 'step', p);
    if ((prev.y ?? 0) < -6 && (p.y ?? 0) >= -6) push(t, 'land', p);
    if ((prev.y ?? 0) >= -6 && (p.y ?? 0) < -6) push(t, 'takeoff', p);
    const vw = (p.wing ?? 0) - (prev.wing ?? 0);
    if (prevVw > 0.01 && vw <= 0 && (p.farWingShow ?? 0) > 0.5) push(t, 'flap', p);
    if ((prev.jaw ?? 0) > -0.12 && (p.jaw ?? 0) <= -0.12) push(t, 'blip', p);
    prevVw = vw;
    prev = p;
  }
  return out;
}

export function wingTip(p) {
  const a = p.wing ?? 0, k = p.wingS ?? 1;
  const dx = (WING_TIP[0] - WING_PIVOT[0]) * k, dy = (WING_TIP[1] - WING_PIVOT[1]) * k;
  return [WING_PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a) + (p.wingX ?? 0), WING_PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a) + (p.wingY ?? 0)];
}

function fontPx(font) {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? +m[1] : 30;
}

function drawSign(ctx, p, text, { font = '600 30px Inter', w = 210, h = 120, fill = '#F8E3A0', ink = '#0E0E0E' } = {}) {
  const lines = String(text).split('\n');
  let px = fontPx(font);
  ctx.font = font;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > w - 28) px *= (w - 28) / widest;
  const lineH = px * 1.18;
  h = Math.max(h, lines.length * lineH + 28);
  const [tx, ty] = wingTip(p);
  const cx = ANCHOR[0] + 12, bottom = Math.min(ty - 18, ANCHOR[1] - 290);
  ctx.strokeStyle = '#929292';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tx, ty + 6);
  ctx.lineTo(cx, bottom + 4);
  ctx.stroke();
  ctx.strokeStyle = '#6B5A3A';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.translate(cx, bottom);
  ctx.rotate(Math.sin((p.y ?? 0) * 0.5) * 0.02);
  ctx.scale(p.flip ?? 1, 1);
  ctx.fillStyle = '#929292';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 7, -h - 7, w + 14, h + 14, 14);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h, w, h, 10);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.font = font.replace(/\d+(?:\.\d+)?px/, `${px.toFixed(1)}px`);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, 0, -h / 2 + (i - (lines.length - 1) / 2) * lineH));
}

function drawLaptop(ctx, { open = 1, glow = '#F8E3A0', desk = true } = {}) {
  ctx.translate(ANCHOR[0] - 40, ANCHOR[1]);
  if (desk) {
    ctx.fillStyle = '#929292';
    ctx.beginPath();
    ctx.roundRect(88, -150, 200, 26, 8);
    ctx.fill();
    ctx.fillRect(250, -130, 22, 130);
    ctx.fillStyle = '#1C1C1C';
    ctx.beginPath();
    ctx.roundRect(94, -145, 188, 16, 5);
    ctx.fill();
    ctx.fillRect(255, -125, 12, 125);
  }
  ctx.translate(0, desk ? -150 : 0);
  ctx.fillStyle = '#929292';
  ctx.beginPath();
  ctx.roundRect(104, -16, 150, 18, 6);
  ctx.fill();
  ctx.fillStyle = '#2A2A2A';
  ctx.fillRect(110, -12, 138, 8);
  ctx.translate(250, -10);
  ctx.rotate(-Math.PI / 2 * open + 0.28 * open);
  ctx.fillStyle = '#929292';
  ctx.beginPath();
  ctx.roundRect(-4, -12, 122, 16, 6);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.globalAlpha *= open;
  ctx.fillRect(10, -14, 96, 4);
}

export function drawRavncito(ctx, legs, x, y, scale, p, { prop, sign = '', signStyle, laptop, rim, laptopAt, between: extra } = {}) {
  if (laptopAt) {
    ctx.save();
    ctx.translate(laptopAt[0], laptopAt[1]);
    ctx.scale(scale * (laptopAt[2] ?? 1), scale);
    ctx.translate(-ANCHOR[0], -ANCHOR[1]);
    drawLaptop(ctx, laptop);
    ctx.restore();
  }
  drawShadow(ctx, x, y, scale, p);
  const between = extra || (prop === 'laptop' ? (c) => drawLaptop(c, laptop) : prop === 'sign' ? (c, q) => drawSign(c, q, sign, signStyle) : undefined);
  drawPuppet(ctx, legs, x, y, scale, p, { between, rim });
  return p;
}
