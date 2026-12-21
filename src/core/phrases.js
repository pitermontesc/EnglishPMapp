// Sentences to practice: a story sentence read below 90% comes back on later days, to be listened to and
// repeated right after the voice (shadowing). It follows the same spaced review as vocabulary cards
// (1, 3, 7, 14 days) and retires once it has been read well four times in a row. Pure functions.
import { norm, words, nextReview } from "./text.js";

export const GOOD = 90;   // a reading at or above this counts as known
export const RETIRE = 4;  // known this many times in a row: it leaves the list

// A storage id for a sentence, the same on every device.
export function phraseId(text) {
  const key = words(text).join(" ");
  let h = 2166136261;
  for (const c of key) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return "p" + (h >>> 0).toString(36) + "_" + key.length;
}

// After a story sentence is graded: the phrase record to save, or null when nothing changes.
// old: the saved record for this sentence (or null). r: { text, es, lesson, title, pct, missed (words), today }.
export function notePhrase(old, r) {
  if (r.pct >= GOOD) return null; // read well: a sentence already on the list keeps its own review dates
  const missed = Array.from(new Set([...((old && !old.retired && old.missed) || []), ...(r.missed || []).map(norm).filter(Boolean)])).slice(0, 12);
  if (old && !old.retired) return Object.assign({}, old, { missed, last: r.pct, best: Math.max(old.best || 0, r.pct), es: old.es || r.es || "" });
  return { id: phraseId(r.text), text: String(r.text), es: String(r.es || ""), lesson: r.lesson || "", title: String(r.title || ""),
    missed, last: r.pct, best: r.pct, added: r.today, due: nextReview(0, false, r.today).due, step: 0, streak: 0 };
}
// After practicing a phrase in Review: the record with its next date (or retired).
export function gradePhrase(p, pct, today) {
  const knew = pct >= GOOD, streak = knew ? (p.streak || 0) + 1 : 0;
  const next = nextReview(p.step || 0, knew, today);
  return Object.assign({}, p, next, { last: pct, best: Math.max(p.best || 0, pct), streak, lastReview: today, retired: streak >= RETIRE });
}
export function duePhrases(list, today) {
  return (list || []).filter((p) => p && !p.retired && p.due && p.due <= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : (a.best || 0) - (b.best || 0)));
}
