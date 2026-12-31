// The learning extras: special dates, per-device game counters, progress per sound, reading speed,
// sentences to practice and dictation.
import { describe, it, expect, afterEach } from "vitest";
import { cleanSpecial, specialHoliday, ordinal, numberWords } from "../../src/core/special.js";
import { holidayOn, nextHoliday, setSpecialDates, byId } from "../../src/season.js";
import { tallyOf, bumpTally, mergeTallies, totalsOf } from "../../src/core/tally.js";
import { mergeSession } from "../../src/core/sync.js";
import { soundsOf, soundStats, syllableCount, weekStart, wordResults } from "../../src/core/sounds.js";
import { wpm, spokenMs, paceOf, paceByDay, paceLabel } from "../../src/core/pace.js";
import { phraseId, notePhrase, gradePhrase, duePhrases } from "../../src/core/phrases.js";
import { pickDictation, checkDictation, dictationXp, dictationNotes } from "../../src/core/dictation.js";
import { sessionXp, statsOf, badgesOf, XP } from "../../src/core/game.js";

const d = (y, m, day) => new Date(y, m - 1, day, 10);

describe("special dates", () => {
  afterEach(() => setSpecialDates([]));
  it("checks what was typed", () => {
    expect(cleanSpecial({ name: "  Ana  ", month: 4, day: 31 })).toBe(null); // April has 30 days
    expect(cleanSpecial({ name: "", month: 4, day: 3 })).toBe(null);
    const s = cleanSpecial({ name: "Ana", month: "4", day: "3", year: "2015", kind: "nope", palette: "nope" });
    expect(s).toMatchObject({ name: "Ana", month: 4, day: 3, year: 2015, kind: "birthday", palette: "pink" });
    expect(s.id).toMatch(/^my-/);
    expect(cleanSpecial({ name: "Ana", month: 2, day: 29, year: 1700 }).year).toBe(null);
  });
  it("words and ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th"]);
    expect(numberWords(11)).toBe("eleven");
    expect(numberWords(42)).toBe("forty-two");
    expect(numberWords(100)).toBe("one hundred");
  });
  it("dresses the app on the day, with the age, and counts down two days before", () => {
    setSpecialDates([{ id: "my-ana", name: "Ana", month: 6, day: 10, year: 2015, kind: "birthday", palette: "blue" }]);
    const on = holidayOn("auto", d(2027, 6, 10));
    expect(on.id).toBe("my-ana");
    expect(on.greet).toBe("Happy 12th birthday, Ana!");
    expect(on.words.some(([en]) => en === "twelve years old")).toBe(true);
    expect(on.colors[0]).toBe("#5aa9ff");
    expect(holidayOn("auto", d(2027, 6, 8)).id).toBe("my-ana");
    expect(holidayOn("auto", d(2027, 6, 8)).days).toBe(2);
    expect(holidayOn("auto", d(2027, 6, 7))).toBe(null);
    expect(holidayOn("auto", d(2027, 6, 11))).toBe(null); // only on the day itself, not after
    expect(nextHoliday(d(2027, 6, 1)).id).toBe("my-ana");
  });
  it("wins over a general holiday on its day", () => {
    setSpecialDates([{ id: "my-x", name: "Leo", month: 12, day: 24, kind: "birthday" }]);
    expect(holidayOn("auto", d(2027, 12, 24)).id).toBe("my-x");
    expect(holidayOn("auto", d(2027, 12, 24)).greet).toBe("Happy birthday, Leo!");
    expect(holidayOn("auto", d(2027, 12, 25)).id).toBe("christmas");
  });
  it("wins over a one-off event on the same day", () => {
    setSpecialDates([{ id: "my-y", name: "Sol", month: 12, day: 21, kind: "birthday" }]);
    expect(holidayOn("auto", d(2026, 12, 21)).id).toBe("my-y");
  });
  it("can be previewed from Settings, and other kinds greet their own way", () => {
    setSpecialDates([{ id: "my-p", name: "Mom and Dad", month: 3, day: 2, year: 1995, kind: "anniversary" }, { id: "my-q", name: "Family Day", month: 9, day: 1, kind: "celebration" }]);
    expect(byId("my-p")).toBeTruthy();
    expect(holidayOn("my-p", d(2027, 3, 2)).greet).toBe("Happy 32nd anniversary, Mom and Dad!");
    expect(holidayOn("auto", d(2027, 9, 1)).greet).toBe("Happy Family Day!");
    expect(specialHoliday(cleanSpecial({ name: "James", month: 1, day: 1 })).place({ at: d(2027, 1, 1) }).soon).toBe("James' birthday is coming!");
  });
  it("a February 29 birthday falls on February 28 in other years", () => {
    setSpecialDates([{ id: "my-l", name: "Lia", month: 2, day: 29, kind: "birthday" }]);
    expect(holidayOn("auto", d(2027, 2, 28)).id).toBe("my-l");
    expect(holidayOn("auto", d(2028, 2, 29)).id).toBe("my-l");
  });
});

describe("game counters per device", () => {
  it("rounds played on two devices the same day add up", () => {
    const a = bumpTally({ lesson: "L", reads: {} }, "sprint", "mac", { xp: 12, plays: 2, right: 8, best: 900 });
    const b = bumpTally({ lesson: "L", reads: {} }, "sprint", "web", { xp: 6, plays: 1, right: 4, best: 1200 });
    const m = mergeSession(a, 1, b, 2);
    expect(m.sprint).toEqual({ xp: 18, plays: 3, right: 12, best: 1200 });
    expect(mergeSession(m, 3, a, 1).sprint).toEqual({ xp: 18, plays: 3, right: 12, best: 1200 }); // merging again never counts twice
  });
  it("totals saved before devices were told apart count once", () => {
    const old = { lesson: "L", reads: {}, sprint: { xp: 10, plays: 1, right: 5, best: 500 } };
    expect(tallyOf(old, "sprint")).toEqual({ legacy: { xp: 10, plays: 1, right: 5, best: 500 } });
    const later = bumpTally(JSON.parse(JSON.stringify(old)), "sprint", "mac", { xp: 3, plays: 1 });
    expect(later.sprint.xp).toBe(13);
    expect(mergeSession(old, 1, later, 2).sprint.xp).toBe(13);
    expect(tallyOf({ sprint: { xp: 0, plays: 0, right: 0, best: 0 } }, "sprint")).toEqual({});
  });
  it("merges per device with the larger value", () => {
    expect(mergeTallies({ a: { xp: 5, plays: 1 } }, { a: { xp: 3, plays: 2 }, b: { xp: 1 } })).toEqual({ a: { xp: 5, plays: 2, right: 0, best: 0 }, b: { xp: 1, plays: 0, right: 0, best: 0 } });
    expect(totalsOf({ a: { xp: 5, best: 3 }, b: { xp: 1, best: 9 } })).toEqual({ xp: 6, plays: 0, right: 0, best: 9 });
  });
  it("dictation merges the same way, and sentences practiced join", () => {
    const a = bumpTally({ lesson: "L", reads: {}, shadowed: ["p1"] }, "dictation", "mac", { xp: 8, plays: 1, right: 2 });
    const b = bumpTally({ lesson: "L", reads: {}, shadowed: ["p2"] }, "dictation", "web", { xp: 4, plays: 1, right: 1 });
    const m = mergeSession(a, 1, b, 2);
    expect(m.dictation.xp).toBe(12);
    expect(m.shadowed.sort()).toEqual(["p1", "p2"]);
  });
});

describe("progress per sound", () => {
  it("spots the sounds in a word", () => {
    expect(soundsOf("think")).toContain("th");
    expect(soundsOf("asked")).toContain("ed");
    expect(soundsOf("world")).toContain("end");
    expect(soundsOf("with")).not.toContain("end");
    expect(soundsOf("need")).not.toContain("ed");
    expect(soundsOf("school")).toContain("s");
    expect(soundsOf("school")).not.toContain("sh"); // sch sounds like sk
    expect(soundsOf("she")).not.toContain("s");
    expect(soundsOf("never")).toContain("v");
    expect(soundsOf("nation")).toContain("sh");
    expect(soundsOf("months")).toContain("end");
    expect(soundsOf("development")).toContain("long");
    expect(syllableCount("make")).toBe(1);
    expect(syllableCount("comfortable")).toBeGreaterThanOrEqual(3);
  });
  it("weeks start on Monday", () => {
    expect(weekStart("2026-12-21")).toBe("2026-12-21"); // a Monday
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
  });
  it("words understood follow the same rule as the reader", () => {
    expect(wordResults("I think so", { heard: "I sink so", ok: [] }).map((r) => r.ok)).toEqual([true, false, true]);
    expect(wordResults("I think so", { heard: "I sink so", ok: [1] }).map((r) => r.ok)).toEqual([true, true, true]);
  });
  it("tallies each sound by week, with a trend and the words missed most", () => {
    const L = { sentences: ["They think the weather is better.", "We asked three questions."] };
    const sessions = [
      { date: "2026-12-08", lesson: "A", reads: { 0: { heard: "they sink the wedder is better", ok: [] } } },
      { date: "2026-12-21", lesson: "A", reads: { 0: { heard: "they think the weather is better", ok: [] }, 1: { heard: "we ask tree questions", ok: [] } } },
    ];
    const st = soundStats(sessions, () => L, "2026-12-21", 3);
    const th = st.find((s) => s.id === "th");
    expect(th.weeks.map((w) => w.start)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
    expect(th.weeks[0].pct).toBe(50); // they ✓, think ✗ (sink), the ✓, weather ✗ (wedder)
    expect(th.weeks[1].pct).toBe(null);
    expect(th.trend).toBeGreaterThan(0);
    expect(th.worst).toContain("think");
    expect(st.find((s) => s.id === "ed").missed).toBe(1);
  });
  it("counts the stories set aside during the day too, not only the one on screen at the end", () => {
    const L = { A: { sentences: ["They think the weather is better."] }, B: { sentences: ["We asked three questions."] } };
    const day = { date: "2026-12-21", lesson: "B", reads: { 0: { heard: "we asked three questions", ok: [] } },
      past: [{ lesson: "A", reads: { 0: { heard: "they sink the wedder is better", ok: [] } } }] };
    const st = soundStats([day], (k) => L[k], "2026-12-21", 1);
    const th = st.find((s) => s.id === "th");
    expect(th.said).toBe(5); // they, think, the, weather from A (set aside) + three from B (on screen)
    expect(th.missed).toBe(2);
    expect(th.worst).toEqual(expect.arrayContaining(["think", "weather"]));
  });
});

describe("reading speed", () => {
  it("words a minute, only when the take makes sense", () => {
    expect(wpm(10, 4000)).toBe(150);
    expect(wpm(3, 2000)).toBe(null);
    expect(wpm(10, 500)).toBe(null);
    expect(wpm(30, 3000)).toBe(null); // 600 a minute: the time is wrong
  });
  it("speaking time from the voice level, else from the words recognized", () => {
    expect(spokenMs({ v0: 1000, v1: 4000, t0: 1500, t1: 4500, n: 10 })).toBe(3000);
    expect(spokenMs({ t0: 1000, t1: 4600, n: 10 })).toBe(4000);
    expect(spokenMs({ t0: 1000, t1: 1000, n: 1 })).toBe(null);
  });
  it("pace of a story and by day", () => {
    const reads = { 0: { total: 10, ms: 4000 }, 1: { total: 10, ms: 4000 }, 2: { total: 10 } };
    expect(paceOf(reads)).toBe(150);
    // a day with a story set aside: its takes count in the day's pace
    expect(paceByDay([{ date: "2026-12-22", reads: { 0: { total: 10, ms: 4000 } }, past: [{ reads: { 0: { total: 10, ms: 6000 } } }] }])).toEqual([{ date: "2026-12-22", wpm: 120 }]);
    expect(paceByDay([{ date: "2026-12-21", reads }, { date: "2026-12-20", reads: { 0: { total: 12, ms: 6000 } } }, { date: "2026-12-19", reads: {} }]))
      .toEqual([{ date: "2026-12-20", wpm: 120 }, { date: "2026-12-21", wpm: 150 }]);
    expect(paceLabel(150).id).toBe("natural");
    expect(paceLabel(80).id).toBe("slow");
  });
});

describe("sentences to practice", () => {
  const r = { text: "The release went out quietly.", es: "La versión salió en silencio.", lesson: "2026-12-21", title: "T", today: "2026-12-21" };
  it("a sentence read below 90% comes back tomorrow", () => {
    const p = notePhrase(null, Object.assign({ pct: 60, missed: ["quietly"] }, r));
    expect(p).toMatchObject({ id: phraseId(r.text), due: "2026-12-22", step: 0, missed: ["quietly"], best: 60 });
    expect(notePhrase(null, Object.assign({ pct: 95, missed: [] }, r))).toBe(null);
    expect(phraseId("The release went out, quietly!")).toBe(p.id); // the same sentence on every device
  });
  it("reading it badly again keeps its dates and adds the words", () => {
    const p = notePhrase(null, Object.assign({ pct: 60, missed: ["quietly"] }, r));
    const q = notePhrase(Object.assign({}, p, { due: "2026-12-25", step: 2 }), Object.assign({ pct: 70, missed: ["release"] }, r));
    expect(q.due).toBe("2026-12-25");
    expect(q.missed.sort()).toEqual(["quietly", "release"]);
    expect(q.best).toBe(70);
  });
  it("practiced well it comes back later, and retires after four in a row", () => {
    let p = notePhrase(null, Object.assign({ pct: 60, missed: [] }, r));
    p = gradePhrase(p, 95, "2026-12-22");
    expect(p.due).toBe("2026-12-25");
    p = gradePhrase(p, 50, "2026-12-25");
    expect(p).toMatchObject({ due: "2026-12-26", step: 0, streak: 0 });
    for (let i = 0; i < 4; i++) p = gradePhrase(p, 100, "2026-12-26");
    expect(p.retired).toBe(true);
    expect(duePhrases([p], "2027-06-01")).toEqual([]);
  });
});

describe("dictation", () => {
  it("picks up to three sentences from today's story, then earlier ones", () => {
    const pool = [
      ...["One two three four five.", "Six seven eight nine ten.", "Red green blue black white.", "A b c d e f."].map((text) => ({ text, from: "story" })),
      ...["Earlier stories had long sentences too.", "Short one.", "This old sentence fits the round well."].map((text) => ({ text, from: "more" })),
    ];
    const round = pickDictation(pool, 7);
    expect(round).toHaveLength(5);
    expect(round.filter((e) => e.from === "story")).toHaveLength(3);
    expect(round.some((e) => e.text === "Short one.")).toBe(false);
  });
  it("takes the long sentences the daily stories have", () => {
    const long = "On Friday afternoon the whole team stayed late to check every payment twice before the release went out.";
    const pool = [long, long.replace("Friday", "Monday"), long.replace("team", "crew")].map((text) => ({ text, from: "story" }));
    expect(pickDictation(pool, 3)).toHaveLength(3);
  });
  it("grades word by word, with half credit for a spelling slip", () => {
    const g = checkDictation("We widened the rollout on Tuesday.", "we widenned the rollout tuesday");
    expect(g.words.map((w) => w.state)).toEqual(["ok", "close", "ok", "ok", "missing", "ok"]);
    expect(g.pct).toBe(75);
    expect(checkDictation("Nobody complained.", "Nobody complained.").pct).toBe(100);
    expect(checkDictation("Nobody complained.", "nobody really complained").extra).toEqual(["really"]);
    expect(dictationXp(100)).toBe(4);
    expect(dictationXp(85)).toBe(2);
    expect(dictationXp(50)).toBe(0);
  });
  it("names every slip in words: misspelled, missing and extra", () => {
    expect(dictationNotes(checkDictation("We widened the rollout on Tuesday.", "we widenned the rollout tuesday")))
      .toEqual(["You wrote: widenned → widened.", "Missing: on."]);
    expect(dictationNotes(checkDictation("Nobody complained.", "nobody really complained"))).toEqual(["Not in the sentence: really."]);
    expect(dictationNotes(checkDictation("Nobody complained.", "Nobody complained."))).toEqual([]);
  });
  it("an extra word does not push the words written right out of place", () => {
    const g = checkDictation("We widened the rollout on Tuesday.", "we widenned the big rollout tuesday");
    expect(g.words.map((w) => w.state)).toEqual(["ok", "close", "ok", "ok", "missing", "ok"]);
    expect(dictationNotes(g)).toEqual(["You wrote: widenned → widened.", "Missing: on.", "Not in the sentence: big."]);
    expect(g.pct).toBe(66); // 4.5 of 6 words, less half a word for the extra one
    // A plain swap is still a wrong word, not "one extra, one missing".
    expect(checkDictation("We shipped it slowly.", "we sent it slowly").words.map((w) => w.state)).toEqual(["ok", "wrong", "ok", "ok"]);
  });
});

describe("XP and badges for the extras", () => {
  it("dictation XP is capped and each sentence practiced pays", () => {
    expect(sessionXp({ reads: {}, dictation: { xp: 80 } })).toBe(XP.dictationCap);
    expect(sessionXp({ reads: {}, shadowed: ["a", "b"] })).toBe(2 * XP.shadow);
  });
  it("counts sentences written right and sentences practiced", () => {
    const st = statsOf([{ date: "2026-12-21", reads: {}, dictation: { right: 20 }, shadowed: ["a", "b", "c"] }], null, {}, {}, "2026-12-21", 50);
    const b = Object.fromEntries(badgesOf(st, 1).map((x) => [x.id, x]));
    expect(b.ear.done).toBe(true);
    expect(b.echo.have).toBe(3);
  });
});

import { reminderPlan, parseTime, BASE_ID } from "../../src/core/remind.js";
describe("daily reminder", () => {
  it("plans one notification a day at the chosen time", () => {
    const now = new Date(2026, 11, 21, 9, 0);
    const plan = reminderPlan(now, "19:30", false, 4);
    expect(plan).toHaveLength(14);
    expect(plan[0]).toMatchObject({ id: BASE_ID, body: "Keep your 4-day streak: read one sentence today." });
    expect([plan[0].at.getDate(), plan[0].at.getHours(), plan[0].at.getMinutes()]).toEqual([21, 19, 30]);
    expect(plan[13].at.getDate()).toBe(3); // January 3
  });
  it("skips today once practiced, or once the time has passed", () => {
    expect(reminderPlan(new Date(2026, 11, 21, 9), "19:00", true, 4)[0].at.getDate()).toBe(22);
    expect(reminderPlan(new Date(2026, 11, 21, 20), "19:00", false, 4)[0].at.getDate()).toBe(22);
    expect(reminderPlan(new Date(2026, 11, 21, 20), "19:00", false, 4)).toHaveLength(13);
  });
  it("reads the time, falling back to 7 pm", () => {
    expect(parseTime("07:05")).toEqual([7, 5]);
    expect(parseTime("25:00")).toEqual([19, 0]);
    expect(parseTime("")).toEqual([19, 0]);
  });
});
