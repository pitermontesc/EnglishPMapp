// Rewards worked out from the saved practice: XP, levels, streaks, the calendar and badges.
import { describe, it, expect } from "vitest";
import { readXp, sessionXp, levelOf, needFor, bestStreak, weekOf, heatmapOf, statsOf, badgesOf, questsOf, chestXp, starsOf, XP } from "../../src/core/game.js";
import { mergeSession } from "../../src/core/sync.js";

const lesson = { sentences: ["a", "b"], drills: [{ answer: "x" }, { answer: "y" }] };

describe("XP", () => {
  it("pays a sentence by the share of words understood, plus a bonus at 100%", () => {
    expect(readXp(10, 10)).toBe(XP.sentence + XP.perfect);
    expect(readXp(5, 10)).toBe(5);
    expect(readXp(0, 0)).toBe(0);
  });
  it("adds the whole story, exercises, speaking, fixed words, reviews and combo bonus", () => {
    const s = { reads: { 0: { hit: 4, total: 4 }, 1: { hit: 2, total: 4 } }, drills: { 0: "x", 1: "z" }, speak: "I think", fixed: ["why"], reviews: ["bleak", "grim"], bonus: 4 };
    expect(sessionXp(s, lesson)).toBe(15 + 5 + XP.story + (XP.drill + XP.drillRight) + XP.drill + XP.speak + XP.fixed + 2 * XP.review + 4);
  });
  it("keeps the best XP of a sentence read again worse", () => {
    expect(sessionXp({ reads: { 0: { hit: 1, total: 4, xp: 15 } } })).toBe(15);
  });
  it("without the story, uses the saved size and counts answers without checking them", () => {
    expect(sessionXp({ reads: { 0: { hit: 1, total: 1 } }, size: 1, drills: { 0: "x" } })).toBe(15 + XP.story + XP.drill);
  });
});

describe("levels", () => {
  it("climbs 100, then 150, then 200 XP per level", () => {
    expect(levelOf(0)).toMatchObject({ level: 1, into: 0, need: 100, title: "Newcomer" });
    expect(levelOf(99).level).toBe(1);
    expect(levelOf(100)).toMatchObject({ level: 2, into: 0, need: 150 });
    expect(levelOf(260)).toMatchObject({ level: 3, into: 10, need: 200, title: "Reader" });
    expect(needFor(5)).toBe(300);
  });
  it("names levels past the last title with a number", () => {
    let xp = 0; for (let l = 1; l < 12; l++) xp += needFor(l);
    expect(levelOf(xp).title).toBe("Legend 2");
  });
});

describe("streaks and calendar", () => {
  it("finds the longest run of days", () => {
    expect(bestStreak(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-07", "2026-12-08"])).toBe(3);
    expect(bestStreak([])).toBe(0);
  });
  it("lays out the week ending today", () => {
    const w = weekOf({ "2026-12-14": 60, "2026-12-12": 10 }, "2026-12-14", 50);
    expect(w).toHaveLength(7);
    expect(w[6]).toMatchObject({ date: "2026-12-14", today: true, met: true, label: "M" });
    expect(w[4]).toMatchObject({ practiced: true, met: false });
  });
  it("shades the activity map from Monday, with nothing after today", () => {
    const cells = heatmapOf({ "2026-12-14": 120, "2026-12-13": 20 }, "2026-12-14", 50, 2);
    expect(cells).toHaveLength(14);
    expect(cells[0].date).toBe("2026-12-07"); // a Monday
    expect(cells.find((c) => c.date === "2026-12-14").shade).toBe(4);
    expect(cells.find((c) => c.date === "2026-12-13").shade).toBe(1);
    expect(cells.find((c) => c.date === "2026-12-15").future).toBe(true);
  });
});

describe("stats and badges", () => {
  const sessions = [
    { date: "2026-12-13", lesson: "L", reads: { 0: { hit: 4, total: 4 }, 1: { hit: 4, total: 4 } }, drills: { 0: "x" } },
    { date: "2026-12-14", lesson: "L", reads: { 0: { hit: 3, total: 4 } }, speak: "hello" },
  ];
  const st = statsOf(sessions, () => lesson, { why: {} }, { a: {}, b: {} }, "2026-12-14", 50);
  it("adds up the days", () => {
    expect(st.stories).toBe(1); expect(st.flawless).toBe(1); expect(st.perfect).toBe(2);
    expect(st.drillsRight).toBe(1); expect(st.speaks).toBe(1); expect(st.best).toBe(2);
    expect(st.today).toBe(8 + XP.speak); expect(st.total).toBe(st.xpByDay["2026-12-13"] + st.today);
  });
  it("unlocks badges by count and caps the progress", () => {
    const b = Object.fromEntries(badgesOf(st, 2).map((x) => [x.id, x]));
    expect(b.first.done && b.perfect.done && b.story.done && b.flawless.done && b.speak.done).toBe(true);
    expect(b.streak3).toMatchObject({ done: false, have: 2, n: 3 });
    expect(b.first.have).toBe(1);
  });
});

describe("sync keeps the rewards of both devices", () => {
  it("joins words fixed and cards reviewed, and keeps the larger bonus", () => {
    const a = { lesson: "L", reads: {}, fixed: ["why"], reviews: ["a"], bonus: 2 };
    const b = { lesson: "L", reads: {}, fixed: ["how"], reviews: ["a", "b"], bonus: 6 };
    const m = mergeSession(a, 1, b, 2);
    expect(m.fixed.sort()).toEqual(["how", "why"]);
    expect(m.reviews.sort()).toEqual(["a", "b"]);
    expect(m.bonus).toBe(6);
  });
});

describe("daily quests and the chest", () => {
  const L5 = { sentences: ["a", "b", "c", "d", "e"], drills: [{ answer: "x" }, { answer: "y" }, { answer: "z" }] };
  it("gives three quests a day, the same for the same day, one from each kind", () => {
    const a = questsOf(null, L5, "2026-12-16"), b = questsOf(null, L5, "2026-12-16");
    expect(a).toHaveLength(3);
    expect(a.map((q) => q.id)).toEqual(b.map((q) => q.id));
    expect(["read5", "read8"]).toContain(a[0].id);
    expect(["perfect3", "combo3", "great5"]).toContain(a[1].id);
    expect(a.every((q) => q.have === 0 && !q.done && !q.claimed && q.xp === XP.quest)).toBe(true);
  });
  it("changes the quests from one day to the next over a week", () => {
    const ids = new Set();
    for (let d = 10; d < 24; d++) ids.add(questsOf(null, L5, "2026-12-" + d).map((q) => q.id).join());
    expect(ids.size).toBeGreaterThan(2);
  });
  it("counts progress from the day's session and knows what was claimed", () => {
    const reads = {}; for (let i = 0; i < 5; i++) reads[i] = { hit: 4, total: 4 };
    const s = { date: "2026-12-16", reads, combo: 5, drills: { 0: "x", 1: "y", 2: "z" }, speak: "hi", sprint: { plays: 1 }, claimed: [] };
    const qs = questsOf(s, L5, "2026-12-16");
    const read = qs[0];
    expect(read.have).toBe(Math.min(5, read.n));
    expect(qs[1].done).toBe(true); // 5 perfect, combo 5, 5 at 90%+: every skill quest is done
    expect(qs[2].done).toBe(true); // story read, 3 right, spoke, 60+ XP, played a round
    s.claimed = [qs[1].id];
    expect(questsOf(s, L5, "2026-12-16")[1].claimed).toBe(true);
  });
  it("leaves out the exercise quest when the story has fewer than 3 exercises", () => {
    for (let d = 1; d <= 28; d++) expect(questsOf(null, { sentences: ["a"], drills: [] }, "2026-11-" + String(d).padStart(2, "0"))[2].id).not.toBe("drills3");
  });
  it("leaves out the speaking quest on a device without dictation", () => {
    for (let d = 1; d <= 28; d++) expect(questsOf(null, L5, "2026-11-" + String(d).padStart(2, "0"), { canSpeak: false })[2].id).not.toBe("speak");
  });
  it("pays claimed quests and the opened chest, 15 to 40 XP fixed by the day", () => {
    const c = chestXp("2026-12-16");
    expect(c).toBeGreaterThanOrEqual(15); expect(c).toBeLessThanOrEqual(40);
    expect(chestXp("2026-12-16")).toBe(c);
    expect(sessionXp({ date: "2026-12-16", reads: {}, claimed: ["a", "b", "c"], chest: true })).toBe(3 * XP.quest + c);
  });
  it("keeps claimed quests, the chest and the best combo from both devices", () => {
    const m = mergeSession({ lesson: "L", reads: {}, claimed: ["read5"], combo: 4 }, 1, { lesson: "L", reads: {}, claimed: ["story"], chest: true, combo: 2 }, 2);
    expect(m.claimed.sort()).toEqual(["read5", "story"]);
    expect(m.chest).toBe(true); expect(m.combo).toBe(4);
  });
});

describe("stars for a story", () => {
  const L3 = { sentences: ["a", "b", "c"] };
  it("has none until the story is read", () => {
    expect(starsOf({ reads: { 0: { hit: 3, total: 3 } } }, L3)).toBe(0);
  });
  it("gives 1, 2 at 90% or better, and 3 when every sentence is at 100%", () => {
    expect(starsOf({ reads: { 0: { hit: 3, total: 4 }, 1: { hit: 2, total: 4 }, 2: { hit: 4, total: 4 } } }, L3)).toBe(1);
    expect(starsOf({ reads: { 0: { hit: 10, total: 10 }, 1: { hit: 9, total: 10 }, 2: { hit: 10, total: 10 } } }, L3)).toBe(2);
    expect(starsOf({ reads: { 0: { hit: 4, total: 4 }, 1: { hit: 4, total: 4 }, 2: { hit: 4, total: 4 } } }, L3)).toBe(3);
  });
});

describe("the XP of one story", () => {
  it("counts its sentences, finishing it, its exercises and Speak freely, and nothing day-wide", async () => {
    const { storyXp } = await import("../../src/core/game.js");
    const L = { sentences: ["a", "b"], drills: [{ answer: "x" }] };
    const s = { reads: { 0: { hit: 5, total: 5 }, 1: { hit: 5, total: 5 } }, drills: { 0: "x" }, speak: "hi", reviews: ["r"], fixed: ["f"], bonus: 7, sprint: { xp: 20 } };
    const day = sessionXp(s, L), story = storyXp(s, L);
    expect(story).toBe(readXp(5, 5) * 2 + XP.story + XP.drill + XP.drillRight + XP.speak);
    expect(day - story).toBe(XP.fixed + XP.review + 7 + 20);
  });
});
