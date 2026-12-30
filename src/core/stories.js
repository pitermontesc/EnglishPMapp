// More than one story a day: the day's story, extra stories asked for after it ("Read another story"),
// and earlier stories opened again from Your stories. A day still has one session; the stories set aside
// during the day wait in its `past` list with their results, so their stars stay on the shelf.
import { storyXp, starsOf } from "./game.js";

// The key a story is saved under: its date for the day's story; date-2, date-3… for the extra ones.
export const lessonKey = (L) => (L && (L.id || L.date)) || "";
export function extraKey(date, keys) {
  const have = new Set(keys);
  let n = 2;
  while (have.has(date + "-" + n)) n++;
  return date + "-" + n;
}

// Every story read on a saved day: the ones set aside first, then the one on screen at the end.
export const storiesOfDay = (s) => (s ? [...(s.past || []), s] : []);

// Moving to another story during the day. carried: the fresh session that keeps what the day earned,
// with the story left behind already counted as bonus XP (dayCarried in main.js). The story left behind
// is parked in `past` with its results. Coming back to a parked story brings its results back and takes
// their XP out of the bonus again, so nothing is counted twice and nothing is lost.
export function switchStory(prev, prevLesson, next, carried, sigOf) {
  const out = Object.assign({}, carried);
  const from = lessonKey(prevLesson), to = lessonKey(next);
  let past = ((prev && prev.past) || []).filter((p) => p.lesson !== from);
  const used = prev && (Object.keys(prev.reads || {}).length || Object.keys(prev.drills || {}).length || String(prev.speak || "").trim());
  if (used && from) {
    past.push({ lesson: from, sig: sigOf(prevLesson), title: (prevLesson && prevLesson.title) || prev.title || "", reads: prev.reads || {}, missed: prev.missed || [],
      drills: prev.drills || {}, speak: prev.speak || "", size: (prevLesson && Array.isArray(prevLesson.sentences) && prevLesson.sentences.length) || prev.size || 0 });
  }
  const i = past.findIndex((p) => p.lesson === to && (!p.sig || p.sig === sigOf(next)));
  if (i >= 0) {
    const p = past[i];
    past = past.filter((_, k) => k !== i);
    Object.assign(out, { reads: p.reads || {}, missed: p.missed || [], drills: p.drills || {}, speak: p.speak || "" });
    out.bonus = Math.max(0, (Number(out.bonus) || 0) - storyXp(p, next));
  }
  out.past = past;
  return out;
}

// Your stories: every story read, newest first, each once. A story read on several days (or set aside and
// read again) shows its best stars and the last day it was read. Within a day the story on screen comes
// first, then the ones set aside, the latest first. lessonOf finds a story by its key.
export function shelfOf(sessions, lessonOf, n = 12) {
  const seen = new Map();
  const add = (date, rec, seq) => {
    if (!Object.keys(rec.reads || {}).length) return;
    const L = lessonOf(rec.lesson), stars = starsOf(rec, L), k = (rec.lesson || date) + "|" + (rec.sig || "");
    const cur = seen.get(k);
    if (!cur) { seen.set(k, { date, seq, lesson: rec.lesson || "", sig: rec.sig || "", title: rec.title || (L && L.title) || "", L, stars }); return; }
    if (date > cur.date || (date === cur.date && seq > cur.seq)) { cur.date = date; cur.seq = seq; }
    cur.stars = Math.max(cur.stars, stars);
  };
  for (const s of sessions || []) {
    const past = s.past || [];
    past.forEach((p, i) => add(s.date, p, i));
    add(s.date, s, past.length);
  }
  return [...seen.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.seq - a.seq)).slice(0, n);
}
