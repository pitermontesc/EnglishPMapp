// Rewards for daily practice: XP, levels, the daily goal, streaks and badges.
// Everything here is worked out from the records the app already keeps (sessions, words, vocab),
// so it syncs between devices with them and nothing new has to be stored.
import { addDays } from "./text.js";

// ---------- XP ----------
export const XP = {
  sentence: 10,     // up to 10 per sentence, by the share of words understood
  perfect: 5,       // extra for a sentence read at 100%
  story: 25,        // every sentence of the story read
  drill: 3,         // an exercise answered
  drillRight: 5,    // ...and answered right
  speak: 20,        // Speak freely
  fixed: 5,         // a word to fix said well
  review: 3,        // a vocabulary card reviewed
};

// XP for one reading of a sentence.
export function readXp(hit, total) {
  if (!total) return 0;
  return Math.round(XP.sentence * hit / total) + (hit >= total ? XP.perfect : 0);
}
// A reading keeps the best XP it ever earned, so reading a sentence again never takes XP away.
function sentenceXp(r) {
  if (!r) return 0;
  return Math.max(Number(r.xp) || 0, readXp(r.hit || 0, r.total || 0));
}

// XP earned in one day's session. lesson (optional) is the story it was read from: it tells
// which exercise answers were right and how many sentences the story has.
export function sessionXp(s, lesson) {
  if (!s) return 0;
  const reads = s.reads || {};
  let xp = 0;
  for (const k in reads) xp += sentenceXp(reads[k]);
  const size = (lesson && lesson.sentences && lesson.sentences.length) || s.size || 0;
  if (size && Object.keys(reads).length >= size) xp += XP.story;
  const drills = s.drills || {}, ds = (lesson && lesson.drills) || [];
  for (const k in drills) {
    if (drills[k] == null) continue;
    xp += XP.drill;
    if (ds[k] && ds[k].answer === drills[k]) xp += XP.drillRight;
  }
  if (s.speak && String(s.speak).trim()) xp += XP.speak;
  xp += (s.fixed || []).length * XP.fixed;
  xp += (s.reviews || []).length * XP.review;
  xp += Number(s.bonus) || 0;
  return xp;
}

// ---------- levels ----------
export const TITLES = ["Newcomer", "Explorer", "Reader", "Speaker", "Storyteller", "Wordsmith", "Orator", "Scholar", "Virtuoso", "Master", "Legend"];
// Level n needs 100 + 50·(n−1) XP more than level n−1: 100, 150, 200…
export function needFor(level) { return 100 + 50 * (level - 1); }
export function levelOf(total) {
  let level = 1, left = Math.max(0, Math.floor(total || 0));
  while (left >= needFor(level)) { left -= needFor(level); level++; }
  const title = TITLES[Math.min(level - 1, TITLES.length - 1)] + (level > TITLES.length ? " " + (level - TITLES.length + 1) : "");
  return { level, into: left, need: needFor(level), title };
}

// ---------- daily goal ----------
export const GOALS = [
  { xp: 30, label: "Light" },
  { xp: 50, label: "Regular" },
  { xp: 100, label: "Serious" },
  { xp: 150, label: "Intense" },
];
export const DEFAULT_GOAL = 50;

// ---------- streaks and calendar ----------
// The longest run of consecutive days in a list of date keys.
export function bestStreak(dates) {
  const days = [...new Set(dates)].sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}
// The week ending today: one entry per day, oldest first.
const DAY = ["S", "M", "T", "W", "T", "F", "S"];
export function weekOf(xpByDay, today, goal) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i), xp = xpByDay[date] || 0;
    out.push({ date, xp, practiced: xp > 0, met: xp >= goal, today: i === 0, label: DAY[new Date(date + "T12:00:00").getDay()] });
  }
  return out;
}
// The last `weeks` weeks for the activity map, Monday to Sunday, with a shade 0–4 by XP.
export function heatmapOf(xpByDay, today, goal, weeks = 12) {
  const t = new Date(today + "T12:00:00"), back = (t.getDay() + 6) % 7; // days since Monday
  const start = addDays(today, -(back + 7 * (weeks - 1)));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i), xp = xpByDay[date] || 0, future = date > today;
    const shade = future || !xp ? 0 : xp >= goal * 2 ? 4 : xp >= goal ? 3 : xp >= goal / 2 ? 2 : 1;
    cells.push({ date, xp, shade, future });
  }
  return cells;
}

// ---------- totals ----------
// sessions: the saved days; lessonOf(id): the story a session was read from (or undefined).
export function statsOf(sessions, lessonOf, words, vocab, today, goal) {
  const xpByDay = {};
  let total = 0, sentences = 0, perfect = 0, stories = 0, flawless = 0, drillsRight = 0, speaks = 0, fixed = 0, reviews = 0;
  for (const s of sessions) {
    const L = lessonOf ? lessonOf(s.lesson) : undefined, xp = sessionXp(s, L);
    xpByDay[s.date] = (xpByDay[s.date] || 0) + xp; total += xp;
    const reads = Object.values(s.reads || {});
    sentences += reads.length;
    perfect += reads.filter((r) => r.total && r.hit >= r.total).length;
    const size = (L && L.sentences && L.sentences.length) || s.size || 0;
    if (size && reads.length >= size) { stories++; if (reads.every((r) => r.total && r.hit >= r.total)) flawless++; }
    const ds = (L && L.drills) || [];
    for (const k in s.drills || {}) if (ds[k] && ds[k].answer === s.drills[k]) drillsRight++;
    if (s.speak && String(s.speak).trim()) speaks++;
    fixed += (s.fixed || []).length; reviews += (s.reviews || []).length;
  }
  const practiced = Object.keys(xpByDay).filter((d) => xpByDay[d] > 0);
  const goalDays = practiced.filter((d) => xpByDay[d] >= goal).length;
  return {
    xpByDay, total, today: xpByDay[today] || 0, goal, level: levelOf(total),
    sentences, perfect, stories, flawless, drillsRight, speaks, fixed, reviews, goalDays,
    best: bestStreak(practiced), days: practiced.length,
    hardWords: Object.keys(words || {}).length, vocab: Object.keys(vocab || {}).length,
  };
}

// ---------- badges ----------
// have: the learner's count toward n. icon: a data-icon name from icons.css.
export function badgesOf(st, streakNow) {
  const best = Math.max(st.best || 0, streakNow || 0);
  const list = [
    { id: "first", icon: "mic", title: "First words", desc: "Read your first sentence aloud", have: st.sentences, n: 1 },
    { id: "perfect", icon: "star", title: "Spot on", desc: "Read a sentence at 100%", have: st.perfect, n: 1 },
    { id: "perfect25", icon: "zap", title: "Sharpshooter", desc: "Read 25 sentences at 100%", have: st.perfect, n: 25 },
    { id: "story", icon: "bookcheck", title: "The end", desc: "Read a whole story", have: st.stories, n: 1 },
    { id: "stories7", icon: "book", title: "Bookworm", desc: "Read 7 whole stories", have: st.stories, n: 7 },
    { id: "flawless", icon: "gem", title: "Flawless", desc: "Read a whole story at 100%", have: st.flawless, n: 1 },
    { id: "streak3", icon: "flame", title: "On fire", desc: "Practice 3 days in a row", have: best, n: 3 },
    { id: "streak7", icon: "medal", title: "Week warrior", desc: "Practice 7 days in a row", have: best, n: 7 },
    { id: "streak30", icon: "crown", title: "Unstoppable", desc: "Practice 30 days in a row", have: best, n: 30 },
    { id: "goal5", icon: "goal", title: "Goal getter", desc: "Reach your daily goal on 5 days", have: st.goalDays, n: 5 },
    { id: "fixer", icon: "target", title: "Fixer", desc: "Say 10 words to fix correctly", have: st.fixed, n: 10 },
    { id: "quiz", icon: "brain", title: "Quiz whiz", desc: "Answer 20 exercises right", have: st.drillsRight, n: 20 },
    { id: "speak", icon: "chat", title: "Open mic", desc: "Speak freely for the first time", have: st.speaks, n: 1 },
    { id: "memory", icon: "cards", title: "Memory keeper", desc: "Review 25 vocabulary cards", have: st.reviews, n: 25 },
    { id: "xp1000", icon: "rocket", title: "Liftoff", desc: "Earn 1,000 XP", have: st.total, n: 1000 },
  ];
  return list.map((b) => Object.assign(b, { have: Math.min(b.have || 0, b.n), done: (b.have || 0) >= b.n }));
}
