// Rewards for daily practice: XP, levels, the daily goal, streaks and badges.
// Everything here is worked out from the records the app already keeps (sessions, words, vocab),
// so it syncs between devices with them and nothing new has to be stored.
import { addDays, accuracy } from "./text.js";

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
  quest: 10,        // a daily quest claimed
  sprintCap: 50,    // most XP a day from Sound Sprint (3 per word right first time, 1 on the second try)
  dictationCap: 30, // most XP a day from Dictation (4 per sentence written perfectly, 2 at 80% or better)
  shadow: 5,        // a sentence practiced in Review (listen, then repeat it)
  talk: 20,         // a conversation finished (up to talkMax a day)
  talkMax: 2,
  round: 10,        // a hands-free round finished (up to roundMax a day)
  roundMax: 2,
  corrected: 4,     // a mistake from the notebook said right in Review
  listen: 5,        // a listening question answered right
  own: 3,           // a sentence of your own text read aloud (up to ownCap a day)
  ownCap: 30,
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
// The XP that belongs to one story: its sentences, finishing it, its exercises and Speak freely.
export function storyXp(s, lesson) {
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
  return xp;
}
export function sessionXp(s, lesson) {
  if (!s) return 0;
  let xp = storyXp(s, lesson);
  xp += (s.fixed || []).length * XP.fixed;
  xp += (s.reviews || []).length * XP.review;
  xp += Number(s.bonus) || 0;
  xp += Math.min(XP.sprintCap, Number(s.sprint && s.sprint.xp) || 0);
  xp += Math.min(XP.dictationCap, Number(s.dictation && s.dictation.xp) || 0);
  xp += (s.shadowed || []).length * XP.shadow;
  xp += Math.min(XP.talkMax, (s.talks || []).length) * XP.talk;
  xp += Math.min(XP.roundMax, (s.rounds || []).length) * XP.round;
  xp += (s.corrected || []).length * XP.corrected;
  xp += (Number(s.listen && s.listen.right) || 0) * XP.listen;
  xp += Math.min(XP.ownCap, (s.own || []).length * XP.own);
  xp += questXp(s);
  return xp;
}
// XP from the day's quests the learner claimed, and the chest once it is opened.
function questXp(s) {
  return (Array.isArray(s.claimed) ? s.claimed.length : 0) * XP.quest + (s.chest ? chestXp(s.date || "") : 0);
}

// ---------- daily quests and the chest ----------
// Three small goals a day, the same on every device: one about reading, one about reading well,
// and one more. Each pays XP when claimed; all three claimed open a chest worth 15–40 XP.
function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function chestXp(date) { return 15 + (hash(date + "#chest") % 26); }
const QUESTS = [
  [ { id: "read5", icon: "mic", title: "Read 5 sentences aloud", stat: "sentences", n: 5 },
    { id: "read8", icon: "mic", title: "Read 8 sentences aloud", stat: "sentences", n: 8 } ],
  [ { id: "perfect3", icon: "star", title: "Read 3 sentences at 100%", stat: "perfect", n: 3 },
    { id: "combo3", icon: "zap", title: "Get a \u00d73 combo", stat: "combo", n: 3 },
    { id: "great5", icon: "target", title: "Read 5 sentences at 90% or better", stat: "great", n: 5 } ],
  [ { id: "story", icon: "bookcheck", title: "Finish the story", stat: "story", n: 1 },
    { id: "drills3", icon: "brain", title: "Answer 3 exercises right", stat: "drillsRight", n: 3, needs: "drills" },
    { id: "speak", icon: "chat", title: "Speak freely once", stat: "speak", n: 1 },
    { id: "xp60", icon: "zap", title: "Earn 60 XP today", stat: "xp", n: 60 },
    { id: "sprint", icon: "gamepad", title: "Play a round of Sound Sprint", stat: "sprints", n: 1, needs: "speak" } ],
];
// What one day's session counts toward the quests.
function questStats(s, lesson) {
  const reads = Object.values((s && s.reads) || {});
  const size = (lesson && lesson.sentences && lesson.sentences.length) || (s && s.size) || 0;
  const ds = (lesson && lesson.drills) || [];
  let drillsRight = 0; for (const k in (s && s.drills) || {}) if (ds[k] && ds[k].answer === s.drills[k]) drillsRight++;
  const base = s ? sessionXp(Object.assign({}, s, { claimed: [], chest: false }), lesson) : 0;
  return {
    sentences: reads.length,
    perfect: reads.filter((r) => r.total && r.hit >= r.total).length,
    great: reads.filter((r) => r.total && r.hit / r.total >= 0.9).length,
    combo: Number(s && s.combo) || 0,
    story: size && reads.length >= size ? 1 : 0,
    drillsRight, speak: s && s.speak && String(s.speak).trim() ? 1 : 0, xp: base,
    sprints: Number(s && s.sprint && s.sprint.plays) || 0,
  };
}
// The day's three quests with progress. s may be null (nothing done yet today).
// opts.canSpeak false (no microphone dictation on this device) leaves out the speaking quest.
export function questsOf(s, lesson, date, opts = {}) {
  const st = questStats(s, lesson), claimed = (s && Array.isArray(s.claimed)) ? s.claimed : [];
  const drills = ((lesson && lesson.drills) || []).length;
  return QUESTS.map((pool, slot) => {
    const fit = pool.filter((q) => (q.needs !== "drills" || drills >= 3) && (q.stat !== "speak" && q.needs !== "speak" || opts.canSpeak !== false));
    const q = fit[hash(date + "#" + slot) % fit.length];
    const have = Math.min(st[q.stat] || 0, q.n);
    return Object.assign({}, q, { have, done: have >= q.n, claimed: claimed.includes(q.id), xp: XP.quest });
  });
}

// ---------- stars for a story ----------
// 0 until every sentence is read; then 1, 2 at 90% understood or better, 3 when every sentence was read at 100%.
export function starsOf(s, lesson) {
  const reads = Object.values((s && s.reads) || {});
  const size = (lesson && lesson.sentences && lesson.sentences.length) || (s && s.size) || 0;
  if (!size || reads.length < size) return 0;
  if (reads.every((r) => r.total && r.hit >= r.total)) return 3;
  return (accuracy(s.reads) || 0) >= 90 ? 2 : 1;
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
  let total = 0, sentences = 0, perfect = 0, stories = 0, flawless = 0, drillsRight = 0, speaks = 0, fixed = 0, reviews = 0, sprintBest = 0, sprintPlays = 0, dictRight = 0, shadowed = 0, talks = 0, corrected = 0, listenRight = 0;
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
    if (s.sprint) { sprintBest = Math.max(sprintBest, Number(s.sprint.best) || 0); sprintPlays += Number(s.sprint.plays) || 0; }
    dictRight += Number(s.dictation && s.dictation.right) || 0; shadowed += (s.shadowed || []).length;
    talks += (s.talks || []).length; corrected += (s.corrected || []).length; listenRight += Number(s.listen && s.listen.right) || 0;
  }
  // A practiced day: any XP, or a sentence read (history saved by older versions has reads without XP).
  const practiced = [...new Set([...Object.keys(xpByDay).filter((d) => xpByDay[d] > 0), ...sessions.filter((s) => s.accuracy != null).map((s) => s.date)])];
  const goalDays = practiced.filter((d) => xpByDay[d] >= goal).length;
  return {
    xpByDay, total, today: xpByDay[today] || 0, goal, level: levelOf(total),
    sentences, perfect, stories, flawless, drillsRight, speaks, fixed, reviews, goalDays, sprintBest, sprintPlays, dictRight, shadowed, talks, corrected, listenRight,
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
    { id: "ear", icon: "pencil", title: "Sharp ear", desc: "Write 20 sentences right in Dictation", have: st.dictRight, n: 20 },
    { id: "echo", icon: "wave", title: "Echo", desc: "Practice 10 sentences in Review", have: st.shadowed, n: 10 },
    { id: "talk5", icon: "talk", title: "Chatterbox", desc: "Finish 5 conversations", have: st.talks, n: 5 },
    { id: "fixed10", icon: "notebook", title: "Self-corrector", desc: "Say 10 mistakes from your notebook right", have: st.corrected, n: 10 },
    { id: "listen15", icon: "headphones", title: "Good listener", desc: "Answer 15 listening questions right", have: st.listenRight, n: 15 },
    { id: "sprint1000", icon: "gamepad", title: "Echo master", desc: "Score 1,000 in one round of Sound Sprint", have: st.sprintBest, n: 1000 },
    { id: "xp1000", icon: "rocket", title: "Liftoff", desc: "Earn 1,000 XP", have: st.total, n: 1000 },
  ];
  return list.map((b) => Object.assign(b, { have: Math.min(b.have || 0, b.n), done: (b.have || 0) >= b.n }));
}
