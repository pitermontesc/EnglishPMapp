// Dictation: the voice says a sentence from the learner's stories and the learner writes it. Pure functions:
// choosing the sentences of a round and grading what was typed, word by word.
import { words, norm } from "./text.js";
import { rng } from "./sprint.js";

export const ROUND = 5;   // sentences in a round
export const XP_CAP = 30; // most XP a day from Dictation

// Sentences that make a good dictation: 5 to 24 words (the stories Claude writes have 12 to 22 a sentence).
export const fits = (t) => { const n = words(t).length; return n >= 5 && n <= 24; };

// The sentences of a round from a pool of { text, es, from } ("story": today's story, "more": earlier ones):
// up to 3 from today's story, the rest from earlier stories, each sentence once, in story order per source.
export function pickDictation(pool, seed = Date.now(), n = ROUND) {
  const rand = rng(seed), seen = new Set(), by = { story: [], more: [] };
  for (const e of pool || []) {
    if (!e || !fits(e.text)) continue;
    const k = words(e.text).join(" ");
    if (seen.has(k)) continue;
    seen.add(k); (by[e.from] || by.more).push(e);
  }
  const take = (list, k) => { const a = list.slice(), out = []; while (a.length && out.length < k) out.push(a.splice(Math.floor(rand() * a.length), 1)[0]); return out; };
  const story = take(by.story, Math.min(3, n)), more = take(by.more, n - story.length);
  return story.concat(more, take(by.story.filter((e) => !story.includes(e)), n - story.length - more.length));
}

// Edit distance, for spelling slips.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// A word typed with one letter off (two in long words) is "close": it counts half.
const close = (t, h) => !!h && t.length >= 4 && distance(t, h) <= (t.length >= 8 ? 2 : 1);

// Grades a typed sentence against the one said. Returns one entry per word of the target sentence
// ({ w, state: "ok" | "close" | "wrong" | "missing", typed }), the words typed that are not in it,
// and pct (0–100: right words count 1, close ones half).
export function checkDictation(target, typed) {
  const t = words(target), h = words(typed).map(norm);
  // A wrong word costs a hair over 1: when swapping words ties with "one extra, one missing", the alignment keeps
  // the words written right in place ("the big rollout" for "the rollout on": big is extra, on is missing).
  const n = t.length, m = h.length, cost = (a, b) => (a === b ? 0 : close(a, b) ? 0.5 : 1.001);
  const dp = Array.from({ length: n + 1 }, (_, i) => { const r = new Array(m + 1).fill(0); r[0] = i; return r; });
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    dp[i][j] = Math.min(dp[i - 1][j - 1] + cost(t[i - 1], h[j - 1]), dp[i - 1][j] + 1, dp[i][j - 1] + 1);
  const out = new Array(n), extra = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + cost(t[i - 1], h[j - 1])) {
      const c = cost(t[i - 1], h[j - 1]);
      out[i - 1] = { w: t[i - 1], state: c === 0 ? "ok" : c === 0.5 ? "close" : "wrong", typed: h[j - 1] }; i--; j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) { out[i - 1] = { w: t[i - 1], state: "missing", typed: "" }; i--; }
    else { extra.unshift(h[j - 1]); j--; }
  }
  const score = out.reduce((a, r) => a + (r.state === "ok" ? 1 : r.state === "close" ? 0.5 : 0), 0);
  const pct = n ? Math.max(0, Math.floor(100 * (score - extra.length * 0.5) / n)) : 0;
  return { words: out, extra, pct };
}
// The notes under a graded sentence, in words: what was misspelled, what was left out and what is not in it.
// Colors and the title on each word don't reach a phone or a screen reader, so every slip is named here.
export function dictationNotes(g) {
  const pick = (states) => g.words.filter((w) => states.includes(w.state)), out = [];
  const wrote = pick(["close", "wrong"]).map((w) => w.typed + " → " + w.w), gone = pick(["missing"]).map((w) => w.w);
  if (wrote.length) out.push("You wrote: " + wrote.join(", ") + ".");
  if (gone.length) out.push("Missing: " + gone.join(", ") + ".");
  if (g.extra.length) out.push("Not in the sentence: " + g.extra.join(", ") + ".");
  return out;
}
// XP for one sentence: 4 when perfect, 2 at 80% or better.
export function dictationXp(pct) { return pct >= 100 ? 4 : pct >= 80 ? 2 : 0; }
