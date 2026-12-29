import { describe, it, expect } from "vitest";
import { lessonKey, extraKey, switchStory, shelfOf } from "../../src/core/stories.js";
import { storyXp, sessionXp } from "../../src/core/game.js";

const story = (key, n = 2, extra = {}) => Object.assign({ date: key.slice(0, 10), sentences: Array.from({ length: n }, (_, i) => key + " sentence " + i), drills: [] }, key.length > 10 ? { id: key } : {}, extra);
const sig = (L) => (L && L.sentences ? L.sentences.join("|") : "");
const read = (hit = 5) => ({ hit, total: 5 });
// What dayCarried does in main.js: a fresh session that keeps the day's XP, the old story counted as bonus.
const carry = (prev, L) => ({ date: prev.date, reads: {}, missed: [], drills: {}, speak: "", bonus: (Number(prev.bonus) || 0) + storyXp(prev, L) });

describe("stories of a day", () => {
  it("keys the day's story by its date and the extra ones date-2, date-3", () => {
    expect(lessonKey(story("2026-12-29"))).toBe("2026-12-29");
    expect(lessonKey(story("2026-12-29-2"))).toBe("2026-12-29-2");
    expect(extraKey("2026-12-29", ["2026-12-28", "2026-12-29"])).toBe("2026-12-29-2");
    expect(extraKey("2026-12-29", ["2026-12-29", "2026-12-29-2"])).toBe("2026-12-29-3");
  });

  it("parks the story left behind and brings its results back, without counting its XP twice", () => {
    const today = story("2026-12-29"), old = story("2026-12-20");
    const s0 = { date: "2026-12-29", lesson: "2026-12-29", reads: { 0: read(), 1: read() }, missed: [], drills: {}, speak: "hello", bonus: 3 };
    const xp0 = sessionXp(s0, today);
    const s1 = switchStory(s0, today, old, carry(s0, today), sig);
    expect(s1.reads).toEqual({});
    expect(s1.past).toHaveLength(1);
    expect(s1.past[0]).toMatchObject({ lesson: "2026-12-29", speak: "hello", size: 2 });
    expect(sessionXp(s1, old)).toBe(xp0);
    // reading the old story earns its own XP
    const s1r = Object.assign({}, s1, { reads: { 0: read() } });
    const s2 = switchStory(s1r, old, today, carry(s1r, old), sig);
    expect(s2.reads).toEqual(s0.reads);
    expect(s2.speak).toBe("hello");
    expect(s2.past.map((p) => p.lesson)).toEqual(["2026-12-20"]);
    expect(sessionXp(s2, today)).toBe(xp0 + storyXp(s1r, old));
  });

  it("does not park a story that was only opened", () => {
    const a = story("2026-12-29"), b = story("2026-12-20");
    const s = switchStory({ date: "2026-12-29", reads: {}, drills: {}, speak: "", bonus: 0 }, a, b, { reads: {}, bonus: 0 }, sig);
    expect(s.past).toEqual([]);
  });

  it("lists each story once on the shelf, with its best stars and the last day it was read", () => {
    const L = { "2026-12-20": story("2026-12-20"), "2026-12-29": story("2026-12-29"), "2026-12-29-2": story("2026-12-29-2") };
    const sessions = [
      { date: "2026-12-20", lesson: "2026-12-20", sig: sig(L["2026-12-20"]), title: "Old", reads: { 0: read(5), 1: read(5) } },
      { date: "2026-12-29", lesson: "2026-12-29-2", sig: sig(L["2026-12-29-2"]), title: "Extra", reads: { 0: read(5) },
        past: [{ lesson: "2026-12-29", sig: sig(L["2026-12-29"]), title: "Today", reads: { 0: read(5), 1: read(4) } },
          { lesson: "2026-12-20", sig: sig(L["2026-12-20"]), title: "Old", reads: { 0: read(2), 1: read(2) } }] },
    ];
    const shelf = shelfOf(sessions, (k) => L[k]);
    expect(shelf.map((e) => e.title)).toEqual(["Extra", "Old", "Today"]);
    const old = shelf.find((e) => e.title === "Old");
    expect(old.date).toBe("2026-12-29");
    expect(old.stars).toBe(3);
    expect(shelf.find((e) => e.title === "Extra").stars).toBe(0);
  });
});
