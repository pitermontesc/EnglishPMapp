// Sound Sprint: a quick game of saying words aloud one at a time, each shown with its sounds.
// Pure functions: choosing the words of a round, splitting a respelling into syllables, and points.
import { words } from "./text.js";

export const ROUND = 10;     // words in a round
export const HEARTS = 3;     // misses allowed (a word missed twice costs one)
export const FAST_MS = 3000; // pressing Say it this soon after the model voice ends earns a bonus

// A small seeded random generator, so a round can be replayed in tests.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(list, rand) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Words that can be played: one to three words, with a respelling or IPA to show.
export function playable(e) {
  const ws = words(e && e.word);
  return ws.length >= 1 && ws.length <= 3 && ws.join("").length >= 3 && !!(e.say || e.ipa);
}

// The words of one round. pool: entries { word, say, ipa, from } in order of priority, where from
// is "hard" (the learner's difficult words), "story" (today's story), "review" (cards due) or
// "more" (earlier stories). A round mixes up to 4 difficult words, 4 from the story and 2 to
// review, fills up from the rest, and comes out shuffled. Each word appears once.
export function pickRound(pool, seed = Date.now(), n = ROUND) {
  const rand = rng(seed), seen = new Set(), by = { hard: [], story: [], review: [], more: [] };
  for (const e of pool || []) {
    if (!playable(e)) continue;
    const key = words(e.word).join(" ");
    if (seen.has(key)) continue;
    seen.add(key); (by[e.from] || by.more).push(e);
  }
  const take = (list, k) => shuffle(list, rand).slice(0, k);
  const picked = [...take(by.hard, 4), ...take(by.story, 4), ...take(by.review, 2)];
  const rest = shuffle([...by.hard, ...by.story, ...by.review, ...by.more].filter((e) => !picked.includes(e)), rand);
  return shuffle(picked.concat(rest).slice(0, n), rand);
}

// "AR-dyu-es" → [{ t: "AR", stress: true }, { t: "dyu" }, { t: "es" }]. Capitals mark the stressed syllable.
export function syllables(say) {
  return String(say || "").split(/[\s\-·.]+/).filter(Boolean).map((t) => ({ t, stress: /[A-ZÁÉÍÓÚ]/.test(t) && t === t.toUpperCase() }));
}

// Did the take say the word? okIdx: target words the recognizer matched; heard: what it wrote.
export function saidIt(target, heard, okIdx) {
  const t = words(target), h = words(heard);
  if (!t.length) return false;
  if (okIdx && okIdx.length >= t.length) return true;
  return t.every((w) => h.includes(w));
}

// Points for a word said right. streak: words in a row said right on the first try before this one.
// First try: 100 × (1 + 0.5 per word in the streak, up to ×3), +25 when fast. Second try: 50.
export function multiplier(streak) { return 1 + 0.5 * Math.min(Math.max(streak, 0), 4); }
export function points(attempt, streak, fast) {
  if (attempt > 1) return 50;
  return Math.round(100 * multiplier(streak)) + (fast ? 25 : 0);
}
// XP for a word said right: 3 on the first try, 1 on the second (the day's game XP is capped in game.js).
export function wordXp(attempt) { return attempt > 1 ? 1 : 3; }
