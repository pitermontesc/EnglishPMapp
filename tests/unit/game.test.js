// Rewards worked out from the saved practice: XP, levels, streaks, the calendar and badges.
import { describe, it, expect } from "vitest";
import { readXp, sessionXp, levelOf, needFor, bestStreak, weekOf, heatmapOf, statsOf, badgesOf, XP } from "../../src/core/game.js";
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
