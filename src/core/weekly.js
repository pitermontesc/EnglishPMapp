// The weekly review (Progress tab): the facts of the learner's last seven days, compared with the seven before,
// and the request that asks Claude to turn them into a short review (recurring mistakes, sounds that moved,
// what to practice this week). Pure functions; the card is in app/weekly-ui.js.
import { addDays } from "./text.js";
import { soundStats, weekStart } from "./sounds.js";
import { dayPace } from "./pace.js";
import { storiesOfDay } from "./stories.js";

export const DAYS = 7;
// A review belongs to the week (Monday) it was written in: one a week, written again only on request.
export const reviewWeek = (today) => weekStart(today);

const inRange = (d, from, to) => d && d >= from && d <= to;
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, x) => a + x, 0) / xs.length) : null);

// sessions: saved days; lessonOf(id): their story; mistakes: the notebook's records.
export function weekFacts({ sessions, lessonOf, today, mistakes }) {
  const from = addDays(today, -(DAYS - 1)), prevFrom = addDays(today, -(2 * DAYS - 1)), prevTo = addDays(today, -DAYS);
  const all = sessions || [];
  const week = all.filter((s) => inRange(s.date, from, today)), prev = all.filter((s) => inRange(s.date, prevFrom, prevTo));
  const accs = (list) => list.map((s) => s.accuracy).filter((a) => a != null);
  const sum = (list, f) => list.reduce((a, s) => a + f(s), 0);
  const missed = {};
  week.forEach((s) => storiesOfDay(s).flatMap((x) => x.missed || []).forEach((w) => { const k = String(w).toLowerCase(); missed[k] = (missed[k] || 0) + 1; }));
  const wpms = (list) => list.map(dayPace).filter(Boolean);
  // Sounds: this window against the one before, as two "weeks" of the same length.
  const shifted = week.map((s) => Object.assign({}, s, { date: today })).concat(prev.map((s) => Object.assign({}, s, { date: addDays(today, -DAYS) })));
  const sounds = soundStats(shifted, lessonOf, today, 2).map((x) => {
    const [a, b] = x.weeks;
    return { label: x.label, now: b.said >= 3 ? b.pct : null, before: a.said >= 3 ? a.pct : null, said: b.said, worst: x.worst };
  }).filter((x) => x.now != null);
  const book = mistakes || [];
  return {
    from, to: today,
    days: week.filter((s) => s.accuracy != null || (s.talks || []).length || s.speak).length,
    daysBefore: prev.filter((s) => s.accuracy != null || (s.talks || []).length || s.speak).length,
    accuracy: avg(accs(week)), accuracyBefore: avg(accs(prev)),
    stories: [...new Set(week.flatMap((s) => storiesOfDay(s).map((x) => x.title)).filter(Boolean))].slice(0, 7),
    wpm: avg(wpms(week)), wpmBefore: avg(wpms(prev)),
    talks: sum(week, (s) => (s.talks || []).length),
    listen: week.reduce((a, s) => (s.listen && s.listen.answers ? { right: a.right + (s.listen.right || 0), of: a.of + Object.keys(s.listen.answers).length } : a), { right: 0, of: 0 }),
    speak: week.map((s) => s.speak).filter(Boolean).map((t) => String(t).slice(0, 400)).slice(-3),
    missedWords: Object.entries(missed).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([w, n]) => (n > 1 ? w + " ×" + n : w)),
    newMistakes: book.filter((m) => inRange(m.added, from, today)).slice(0, 15).map((m) => ({ said: m.said, fix: m.fix, why: m.why || "" })),
    fixedMistakes: book.filter((m) => m.retired && inRange(m.lastReview, from, today)).length,
    openMistakes: book.filter((m) => !m.retired).length,
    sounds,
  };
}

// Whether there is enough to review: some practice in the last seven days.
export const hasWeek = (f) => !!f && (f.days > 0 || f.newMistakes.length > 0);

function factsText(f) {
  const line = (k, v) => (v == null || v === "" ? "" : "- " + k + ": " + v + "\n");
  const vs = (a, b, unit) => (a == null ? null : a + (unit || "") + (b != null ? " (the week before: " + b + (unit || "") + ")" : ""));
  return line("Days practiced", vs(f.days, f.daysBefore)) +
    line("Reading accuracy (share of words understood)", vs(f.accuracy, f.accuracyBefore, "%")) +
    line("Reading pace", vs(f.wpm, f.wpmBefore, " words a minute")) +
    line("Stories read", f.stories.join("; ")) +
    line("Conversations with Claude", f.talks || null) +
    line("Listening questions", f.listen.of ? f.listen.right + " right of " + f.listen.of : null) +
    line("Words missed when reading aloud", f.missedWords.join(", ")) +
    line("Sounds (share of words with the sound said right, this week vs the week before)", f.sounds.map((s) => s.label + " " + s.now + "%" + (s.before != null ? " (was " + s.before + "%)" : "") + (s.worst.length ? " missed: " + s.worst.join(", ") : "")).join("; ")) +
    line("Corrections from speaking this week (said -> right)", f.newMistakes.map((m) => "\"" + m.said + "\" -> \"" + m.fix + "\"" + (m.why ? " (" + m.why + ")" : "")).join(" | ")) +
    line("Mistakes mastered and retired this week", f.fixedMistakes || null) +
    line("Mistakes still in the notebook", f.openMistakes || null) +
    (f.speak.length ? "- What they said in Speak freely (speech-recognition transcripts):\n" + f.speak.map((t) => "  \"" + t + "\"").join("\n") + "\n" : "");
}

// The request to Claude: plain text the card shows as it is.
export function weeklyPrompt(f) {
  return "You are the English coach of a Spanish-speaking adult (aiming at C1, works in software QA) who practices with a speaking app every day. " +
    "Here are the facts of their last seven days, from " + f.from + " to " + f.to + ":\n" + factsText(f) + "\n" +
    "Write their weekly review. Plain text, no markdown, no asterisks, at most 200 words, in this order, each part starting on its own line with its label:\n" +
    "Your week: one or two sentences with the numbers that matter (compare with the week before when you can). Be honest and warm, not gushing.\n" +
    "Patterns: the two or three mistakes that repeat, grouped by kind (for example articles, a verb tense, a preposition, word order), each with one example as said -> right and the rule in a few words in Spanish. If there are no corrections, say what the transcripts and missed words suggest.\n" +
    "Sounds: which sounds got better or worse, with one word to practice for each. Skip this part if there is no sound data.\n" +
    "This week: three numbered, concrete things to do in the app (Review notebook, a Conversation situation to pick, Sentences to practice, Sound Sprint, Dictation, Speak freely), each in one line in Spanish.\n" +
    "Use only the facts given; do not invent numbers.";
}
