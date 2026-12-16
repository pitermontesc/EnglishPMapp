// Sound Sprint: choosing the words of a round, syllables, checking a take, points and XP.
import { describe, it, expect } from "vitest";
import { pickRound, playable, syllables, saidIt, points, multiplier, wordXp, ROUND } from "../../src/core/sprint.js";
import { sessionXp, statsOf, badgesOf, questsOf, XP } from "../../src/core/game.js";
import { mergeSession } from "../../src/core/sync.js";

const entry = (word, from, say = "SAY") => ({ word, from, say, ipa: "/x/" });

describe("choosing the words of a round", () => {
  const pool = [
    ...["thorough", "climb", "weird", "breathe", "focus", "though"].map((w) => entry(w, "hard")),
    ...["arduous", "summit", "gusty", "pristine", "trail", "ridge"].map((w) => entry(w, "story")),
    ...["candid", "robust", "meticulous"].map((w) => entry(w, "review")),
    ...["luggage", "carousel", "deadline", "bug", "release"].map((w) => entry(w, "more")),
  ];
  it("gives 10 different words, at most 4 difficult, 4 from the story and 2 to review when there are more", () => {
    const r = pickRound(pool, 7);
    expect(r).toHaveLength(ROUND);
    expect(new Set(r.map((e) => e.word)).size).toBe(ROUND);
    expect(r.filter((e) => e.from === "hard").length).toBeGreaterThanOrEqual(4);
    expect(r.filter((e) => e.from === "story").length).toBeGreaterThanOrEqual(4);
  });
  it("is the same for the same seed and changes with another", () => {
    expect(pickRound(pool, 3).map((e) => e.word)).toEqual(pickRound(pool, 3).map((e) => e.word));
    expect(pickRound(pool, 3).map((e) => e.word)).not.toEqual(pickRound(pool, 4).map((e) => e.word));
  });
  it("keeps the first entry of a word and leaves out words with nothing to show", () => {
    const r = pickRound([entry("Climb", "hard", "KLAIM"), entry("climb", "story", "x"), { word: "plain", from: "story" }, entry("a", "story")], 1);
    expect(r.map((e) => e.say)).toEqual(["KLAIM"]);
    expect(playable({ word: "look forward to", say: "luk" })).toBe(true);
    expect(playable({ word: "one two three four", say: "x" })).toBe(false);
  });
  it("plays what there is when the pool is small", () => {
    expect(pickRound([entry("climb", "story"), entry("summit", "story")], 1)).toHaveLength(2);
  });
});

describe("syllables from a respelling", () => {
  it("splits on dashes and marks the stressed one in capitals", () => {
    expect(syllables("AR-dyu-es")).toEqual([{ t: "AR", stress: true }, { t: "dyu", stress: false }, { t: "es", stress: false }]);
    expect(syllables("di-SKRAIBD").map((s) => s.stress)).toEqual([false, true]);
    expect(syllables("")).toEqual([]);
  });
});

describe("checking a take", () => {
  it("accepts the word when the recognizer matched it or wrote it", () => {
    expect(saidIt("arduous", "arduous", [0])).toBe(true);
    expect(saidIt("arduous", "it was arduous", [])).toBe(true);
    expect(saidIt("look forward to", "look forward to it", [])).toBe(true);
  });
  it("rejects another word", () => {
    expect(saidIt("arduous", "ardent", [])).toBe(false);
    expect(saidIt("climb", "", [])).toBe(false);
  });
});

describe("points and XP", () => {
  it("multiplies first-try answers by the streak, up to ×3, with a bonus for speed", () => {
    expect(points(1, 0, false)).toBe(100);
    expect(points(1, 2, false)).toBe(200);
    expect(points(1, 9, true)).toBe(325);
    expect(multiplier(4)).toBe(3);
    expect(points(2, 5, true)).toBe(50);
  });
  it("gives 3 XP on the first try and 1 on the second, at most 50 a day", () => {
    expect(wordXp(1)).toBe(3); expect(wordXp(2)).toBe(1);
    expect(sessionXp({ reads: {}, sprint: { xp: 21 } })).toBe(21);
    expect(sessionXp({ reads: {}, sprint: { xp: 90 } })).toBe(XP.sprintCap);
  });
  it("counts the best round for a badge and the rounds played for a quest", () => {
    const st = statsOf([{ date: "2026-12-15", reads: {}, sprint: { best: 1200, plays: 2 } }, { date: "2026-12-16", reads: {}, sprint: { best: 400, plays: 1 } }], null, {}, {}, "2026-12-16", 50);
    expect(st.sprintBest).toBe(1200); expect(st.sprintPlays).toBe(3);
    expect(badgesOf(st, 0).find((b) => b.id === "sprint1000").done).toBe(true);
    const L = { sentences: ["a"], drills: [] };
    let found = false;
    for (let d = 1; d <= 28 && !found; d++) {
      const date = "2026-11-" + String(d).padStart(2, "0"), q = questsOf({ date, reads: {}, sprint: { plays: 1 } }, L, date)[2];
      if (q.id === "sprint") { found = true; expect(q.done).toBe(true); }
      expect(questsOf(null, L, date, { canSpeak: false })[2].id).not.toBe("sprint");
    }
    expect(found).toBe(true);
  });
  it("keeps the larger numbers from both devices", () => {
    const m = mergeSession({ lesson: "L", reads: {}, sprint: { xp: 12, best: 900, plays: 2, right: 8 } }, 1, { lesson: "L", reads: {}, sprint: { xp: 20, best: 600, plays: 1, right: 9 } }, 2);
    expect(m.sprint).toEqual({ xp: 20, best: 900, plays: 2, right: 9 });
  });
});
