// Reading speed: words a minute while reading a sentence aloud. A take's speaking time comes from the
// microphone (app/mic.js): from the first to the last sound of the voice when the level is known (Mac app),
// otherwise from when the first to the last word was recognized. Pure functions.

import { storiesOfDay } from "./stories.js";

// Words a minute for one take, or null when the take is too short or the time cannot be right.
export function wpm(wordCount, ms) {
  if (!(wordCount >= 4) || !(ms >= 1000)) return null;
  const v = wordCount / (ms / 60000);
  return v >= 40 && v <= 320 ? Math.round(v) : null;
}
// The speaking time of a take. v0/v1: first and last moment the voice was heard (null without a level);
// t0/t1: when the first word was recognized and when the last new one was; n: words recognized at t1.
// Recognized words arrive just after they are said, so t1 − t0 spans words 2 to n: scaled up by n / (n − 1).
export function spokenMs({ v0, v1, t0, t1, n }) {
  if (v0 && v1 && v1 - v0 >= 600) return v1 - v0;
  if (t0 && t1 && t1 > t0 && n >= 2) return Math.round((t1 - t0) * n / (n - 1));
  return null;
}
// The pace of a set of graded sentences { idx: { total, ms } }: all words over all time, or null.
export function paceOf(reads) {
  let w = 0, ms = 0;
  for (const k in reads || {}) { const r = reads[k]; if (r && r.ms && wpm(r.total, r.ms)) { w += r.total; ms += r.ms; } }
  return ms ? wpm(w, ms) : null;
}
// The pace of a saved day, over every story read that day (the ones set aside too).
export const dayPace = (s) => paceOf(storiesOfDay(s).flatMap((x) => Object.values(x.reads || {})));
// One entry per day with a pace, oldest first: { date, wpm }.
export function paceByDay(sessions) {
  return (sessions || []).map((s) => ({ date: s.date, wpm: dayPace(s) })).filter((d) => d.wpm).sort((a, b) => (a.date < b.date ? -1 : 1));
}
// How a pace sounds. Reading aloud, native speakers are around 150–170 words a minute.
export function paceLabel(v) {
  if (!v) return null;
  if (v < 90) return { id: "slow", label: "slow and careful", es: "lento y cuidadoso" };
  if (v < 130) return { id: "steady", label: "steady", es: "constante" };
  if (v <= 175) return { id: "natural", label: "a natural pace", es: "un ritmo natural" };
  return { id: "fast", label: "fast", es: "rápido: cuida la claridad" };
}
