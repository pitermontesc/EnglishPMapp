// The hands-free round (Play tab): an audio-only practice for the car or a walk. The app says a sentence, the
// learner repeats it, and the app says how it went, with no need to look at the screen. What to practice and
// what to say are here; pure functions. The round itself is in app/handsfree-ui.js.

export const ROUND = 8;   // sentences in a round
export const TRIES = 2;   // attempts at each sentence
export const PASS = 85;   // share of words heard for an attempt to count as right

const wordsIn = (t) => String(t || "").trim().split(/\s+/).filter(Boolean).length;
// mistakes: due records of the notebook ({ fix }); phrases: due Sentences to practice ({ text });
// story: today's sentences. Due mistakes come first, then sentences to practice, then the story.
export function roundQueue({ mistakes, phrases, story } = {}, size = ROUND) {
  const out = [], seen = new Set();
  const add = (text, from, ref) => {
    const t = String(text || "").trim(), k = t.toLowerCase();
    if (out.length >= size || wordsIn(t) < 3 || wordsIn(t) > 30 || seen.has(k)) return;
    seen.add(k); out.push({ text: t, from, ref });
  };
  (mistakes || []).forEach((m) => add(m.fix, "mistake", m));
  (phrases || []).forEach((p) => add(p.text, "phrase", p));
  (story || []).forEach((s, i) => add(s, "story", i));
  return out;
}

// What the app says after an attempt. tries: attempts before this one.
export function spokenVerdict(pct, tries) {
  if (pct >= 95) return "Perfect.";
  if (pct >= PASS) return "Good.";
  if (tries + 1 < TRIES) return pct >= 50 ? "Almost. Listen again." : "Let's try that again.";
  return "Let's move on.";
}

export function roundSummary(right, total) {
  if (!total) return "No sentences this time.";
  if (right === total) return "Round complete: all " + total + " right. Great job!";
  return "Round complete: " + right + " of " + total + " right.";
}
