// A day's game counters (Sound Sprint, Dictation) kept per device, so two devices playing on the same day
// add up when they sync instead of one replacing the other. Each device only ever raises its own counters,
// so merging two copies takes the larger value per device, and the day's totals are the sum over devices.
// A session holds the totals in s[k] (what the rest of the app reads) and the per-device counters in s[k + "By"].

const ZERO = { xp: 0, plays: 0, right: 0, best: 0 };
const num = (v) => Number(v) || 0;
const has = (t) => !!t && (num(t.xp) || num(t.plays) || num(t.right) || num(t.best)) > 0;

// The per-device counters of a session. One saved before devices were told apart has only totals:
// they count as one device, "legacy", so they are neither lost nor counted twice.
export function tallyOf(s, k) {
  const by = s && s[k + "By"];
  if (by && typeof by === "object" && Object.keys(by).length) return by;
  return s && has(s[k]) ? { legacy: Object.assign({}, ZERO, s[k]) } : {};
}
export function totalsOf(by) {
  const t = Object.assign({}, ZERO);
  for (const d of Object.values(by || {})) { t.xp += num(d.xp); t.plays += num(d.plays); t.right += num(d.right); t.best = Math.max(t.best, num(d.best)); }
  return t;
}
export function mergeTallies(a, b) {
  const out = {};
  for (const dev of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const x = (a || {})[dev] || {}, y = (b || {})[dev] || {};
    out[dev] = { xp: Math.max(num(x.xp), num(y.xp)), plays: Math.max(num(x.plays), num(y.plays)), right: Math.max(num(x.right), num(y.right)), best: Math.max(num(x.best), num(y.best)) };
  }
  return out;
}
// Adds to this device's counters in session s (changed in place): delta { xp, plays, right, best }.
export function bumpTally(s, k, dev, delta) {
  const by = Object.assign({}, tallyOf(s, k));
  const mine = Object.assign({}, ZERO, by[dev]);
  mine.xp += num(delta.xp); mine.plays += num(delta.plays); mine.right += num(delta.right); mine.best = Math.max(mine.best, num(delta.best));
  by[dev] = mine;
  s[k + "By"] = by; s[k] = totalsOf(by);
  return s;
}
// The merged counters of two copies of a session's day, or null when neither has any.
export function mergeTallyOf(older, newer, k) {
  const a = tallyOf(older, k), b = tallyOf(newer, k);
  if (!Object.keys(a).length && !Object.keys(b).length) return null;
  const by = mergeTallies(a, b);
  return { by, totals: totalsOf(by) };
}
