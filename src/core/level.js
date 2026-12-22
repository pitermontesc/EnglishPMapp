// How hard the daily story is. In automatic mode it follows the learner: three finished stories in a row read
// at 95% or better step it up, two in a row below 75% step it down. Pure functions.
export const LEVELS = [
  { name: "B2", label: "Gentler", prose: "clear, friendly B2 prose", rare: 4, len: "10 to 16", count: "8 to 9", rate: 0.92 },
  { name: "C1", label: "Standard", prose: "natural C1 prose", rare: 7, len: "12 to 22", count: "9 to 11", rate: 1 },
  { name: "C1+", label: "Harder", prose: "rich C1 prose with a few idioms and phrasal verbs", rare: 8, len: "14 to 24", count: "10 to 12", rate: 1.04 },
  { name: "C2", label: "Advanced", prose: "sophisticated C2 prose with idioms, phrasal verbs and varied sentence structure", rare: 9, len: "16 to 24", count: "10 to 12", rate: 1.08 },
];
export const DEFAULT_LEVEL = 1;
export const UP = 95, DOWN = 75; // accuracy that steps the level up (3 stories in a row) or down (2 in a row)

const clamp = (n) => Math.max(0, Math.min(LEVELS.length - 1, Math.round(Number(n))));
export const levelInfo = (n) => LEVELS[clamp(Number.isFinite(Number(n)) ? n : DEFAULT_LEVEL)];

// Accuracy of each story finished after `since` (a date key, exclusive), newest first.
export function finishedSince(sessions, since) {
  return (sessions || [])
    .filter((s) => s && s.date && (!since || s.date > since) && s.size && Object.keys(s.reads || {}).length >= s.size && s.accuracy != null)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((s) => Number(s.accuracy));
}

// The level to use next. state: { level, since } as saved; returns the same shape plus step: 1 (up), -1 (down) or 0.
// Only stories finished after the last change count, so one change is never followed by another the same day.
export function adaptLevel(state, sessions, today) {
  const level = clamp(state && Number.isFinite(Number(state.level)) ? state.level : DEFAULT_LEVEL), since = (state && state.since) || "";
  const acc = finishedSince(sessions, since).filter((_, i) => i < 3);
  if (acc.length >= 3 && acc.every((a) => a >= UP) && level < LEVELS.length - 1) return { level: level + 1, since: today, step: 1 };
  if (acc.length >= 2 && acc[0] < DOWN && acc[1] < DOWN && level > 0) return { level: level - 1, since: today, step: -1 };
  return { level, since, step: 0 };
}
// The part of the story request that sets its difficulty.
export function levelPrompt(n) {
  const L = levelInfo(n);
  return { prose: L.prose + " with exactly " + L.rare + " C2-level words", rare: L.rare, len: L.len, count: L.count, label: L.name + " + C2 words" };
}
