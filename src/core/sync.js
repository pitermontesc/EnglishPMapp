// Merging this device's data with the copy kept in the learner's account. Pure functions, no I/O.
// A side is { data: { collection: { id: doc } }, stamps: { collection: { id: ms } } }, where a
// stamp is when that record was last written on any device. The newer record wins; a day's
// session read on two devices keeps the sentences, answers and missed words of both.
import { accuracy } from "./text.js";

export const SYNC_COLLECTIONS = ["lessons", "sessions", "words", "vocab"];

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
  if (newer.lesson !== older.lesson) return newer; // different stories that day: the later one stands
  const reads = Object.assign({}, older.reads || {}, newer.reads || {});
  const drills = Object.assign({}, older.drills || {}, newer.drills || {});
  const missed = Array.from(new Set([...(older.missed || []), ...(newer.missed || [])]));
  const union = (k) => Array.from(new Set([...(older[k] || []), ...(newer[k] || [])]));
  const out = Object.assign({}, older, newer, { reads, drills, missed, speak: newer.speak || older.speak || "",
    fixed: union("fixed"), reviews: union("reviews"), bonus: Math.max(Number(older.bonus) || 0, Number(newer.bonus) || 0) });
  // Quests claimed, the chest and the best combo (only on sessions that have them).
  if (older.claimed || newer.claimed) out.claimed = union("claimed");
  if (older.chest || newer.chest) out.chest = true;
  if (older.combo || newer.combo) out.combo = Math.max(Number(older.combo) || 0, Number(newer.combo) || 0);
  if (older.sprint || newer.sprint) {
    const a = older.sprint || {}, b = newer.sprint || {}, max = (k) => Math.max(Number(a[k]) || 0, Number(b[k]) || 0);
    out.sprint = { xp: max("xp"), best: max("best"), plays: max("plays"), right: max("right") };
  }
  out.accuracy = accuracy(reads);
  if (older.updatedAt && (!newer.updatedAt || older.updatedAt > newer.updatedAt)) out.updatedAt = older.updatedAt;
  return out;
}

// One record seen from both sides: which copy stands, and its stamp.
function pick(c, a, ta, b, tb) {
  if (!b) return [a, ta];
  if (!a) return [b, tb];
  if (c === "sessions") return [mergeSession(a, ta, b, tb), Math.max(ta, tb)];
  return tb > ta ? [b, tb] : [a, ta];
}

// Merges this device with the rows that changed in the account since the last sync.
//   local  this device's side ({ data, stamps })
//   rows   [{ collection, id, doc, stamp }] the account sent
//   known  { collection: { id: stamp } } the stamp of each record as the account last had it
// Returns the records to take (merged + pull, for store.applySync), the rows to send, and
// `known` as it will be once those rows are saved.
export function mergeCloud(local, rows, known) {
  const L = Object.assign(emptySide(), local), merged = emptySide(), pull = [], push = [], K = {};
  for (const c of SYNC_COLLECTIONS) K[c] = Object.assign({}, (known || {})[c]);
  const seen = new Set();
  for (const r of rows || []) {
    const c = r.collection;
    if (!SYNC_COLLECTIONS.includes(c) || !r.doc) continue;
    seen.add(c + "/" + r.id);
    const a = (L.data[c] || {})[r.id], ta = (L.stamps[c] || {})[r.id] || 0, tb = Number(r.stamp) || 0;
    if (a && !syncable(c, a)) continue;
    const [doc, t] = pick(c, a, ta, r.doc, tb);
    merged.data[c][r.id] = doc; merged.stamps[c][r.id] = t;
    if (!a || !same(a, doc) || ta !== t) pull.push([c, r.id]);
    K[c][r.id] = tb;
    if (!same(r.doc, doc) || tb !== t) { push.push({ collection: c, id: r.id, doc, stamp: t }); K[c][r.id] = t; }
  }
  for (const c of SYNC_COLLECTIONS) {
    const ld = L.data[c] || {}, ls = L.stamps[c] || {};
    for (const id of Object.keys(ld)) {
      if (seen.has(c + "/" + id) || !syncable(c, ld[id])) continue;
      const ta = ls[id] || 0;
      if (!(id in K[c]) || K[c][id] !== ta) { push.push({ collection: c, id, doc: ld[id], stamp: ta }); K[c][id] = ta; }
    }
  }
  return { merged, pull, push, known: K };
}
