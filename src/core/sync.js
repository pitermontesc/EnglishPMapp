// Merging this device's data with the copy kept in the sync gist. Pure functions, no I/O.
// A side is { data: { collection: { id: doc } }, stamps: { collection: { id: ms } } }, where a
// stamp is when that record was last written on any device. The newer record wins; a day's
// session read on two devices keeps the sentences, answers and missed words of both.
import { accuracy } from "./text.js";
import { mergeTallyOf } from "./tally.js";

export const SYNC_COLLECTIONS = ["lessons", "sessions", "words", "vocab", "phrases", "mistakes"];

// Stories bundled with the app are on every device already, so they are not sent.
export function syncable(col, doc) { return !(col === "lessons" && doc && doc.source === "bundled"); }

export function emptySide() {
  const s = { data: {}, stamps: {} };
  SYNC_COLLECTIONS.forEach((c) => { s.data[c] = {}; s.stamps[c] = {}; });
  return s;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Two versions of one day's session.
export function mergeSession(a, ta, b, tb) {
  const [newer, older] = (ta || 0) >= (tb || 0) ? [a, b] : [b, a];
  // Different stories that day (two devices can each write a story for the same date: same id, other
  // sentences, told apart by sig): the later one stands, so reads are never laid over the wrong sentences.
  if (newer.lesson !== older.lesson || (newer.sig && older.sig && newer.sig !== older.sig)) return newer;
  const reads = Object.assign({}, older.reads || {}, newer.reads || {});
  const drills = Object.assign({}, older.drills || {}, newer.drills || {});
  const missed = Array.from(new Set([...(older.missed || []), ...(newer.missed || [])]));
  const union = (k) => Array.from(new Set([...(older[k] || []), ...(newer[k] || [])]));
  const out = Object.assign({}, older, newer, { reads, drills, missed, speak: newer.speak || older.speak || "",
    fixed: union("fixed"), reviews: union("reviews"), shadowed: union("shadowed"), talks: union("talks"), rounds: union("rounds"), corrected: union("corrected"), own: union("own"), bonus: Math.max(Number(older.bonus) || 0, Number(newer.bonus) || 0) });
  // Quests claimed, the chest and the best combo (only on sessions that have them).
  if (older.claimed || newer.claimed) out.claimed = union("claimed");
  if (older.chest || newer.chest) out.chest = true;
  if (older.combo || newer.combo) out.combo = Math.max(Number(older.combo) || 0, Number(newer.combo) || 0);
  // Sound Sprint and Dictation: counted per device, so rounds played on two devices the same day add up (core/tally.js).
  for (const k of ["sprint", "dictation"]) {
    const t = mergeTallyOf(older, newer, k);
    if (t) { out[k] = t.totals; out[k + "By"] = t.by; }
  }
  // Listening answers on the same story: keep the side that answered more.
  if (older.listen || newer.listen) {
    const n = (l) => (l && l.answers ? Object.keys(l.answers).length : -1);
    out.listen = n(older.listen) > n(newer.listen) ? older.listen : newer.listen;
  }
  out.accuracy = accuracy(reads);
  if (older.updatedAt && (!newer.updatedAt || older.updatedAt > newer.updatedAt)) out.updatedAt = older.updatedAt;
  return out;
}

// Returns the merged data, the records this device must take ([col, id] pairs) and whether
// the gist must be written.
export function mergeSides(local, remote) {
  const L = Object.assign(emptySide(), local), R = Object.assign(emptySide(), remote);
  const out = emptySide(), pull = [];
  let push = false;
  for (const c of SYNC_COLLECTIONS) {
    const ld = L.data[c] || {}, rd = R.data[c] || {}, ls = L.stamps[c] || {}, rs = R.stamps[c] || {};
    const ids = new Set([...Object.keys(ld), ...Object.keys(rd)]);
    for (const id of ids) {
      const a = ld[id], b = rd[id];
      // A story bundled with this build is not sent, but another device's own story for that date is kept.
      if (a && !syncable(c, a)) { if (b && syncable(c, b)) { out.data[c][id] = b; out.stamps[c][id] = rs[id] || 0; } continue; }
      const ta = ls[id] || 0, tb = rs[id] || 0;
      let doc, t;
      if (!b) { doc = a; t = ta; }
      else if (!a) { doc = b; t = tb; }
      else if (c === "sessions") { doc = mergeSession(a, ta, b, tb); t = Math.max(ta, tb); }
      else if (tb > ta) { doc = b; t = tb; }
      else { doc = a; t = ta; }
      out.data[c][id] = doc; out.stamps[c][id] = t;
      if (!a || !same(a, doc)) pull.push([c, id]);
      if (!b || !same(b, doc) || (rs[id] || 0) !== t) push = true;
    }
  }
  return { merged: out, pull, push };
}
