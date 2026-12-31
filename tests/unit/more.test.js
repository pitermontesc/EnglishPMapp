// The mistake notebook, conversations, listening questions, your own text and the adaptive story level.
import { describe, it, expect } from "vitest";
import { splitFeedback, visibleFeedback, fixesFromLines, noteMistakes, gradeMistake, dueMistakes, scoreFix, mistakeId, cleanFix, FIXES_MARK } from "../../src/core/mistakes.js";
import { SCENES, turnPrompt, talkFeedbackPrompt, cleanLine, storyScene, TURNS } from "../../src/core/roleplay.js";
import { cleanQuestions, listenScore, questionsPrompt } from "../../src/core/listen.js";
import { splitSentences, leftOutNote } from "../../src/core/own.js";
import { adaptLevel, finishedSince, levelPrompt, levelInfo, LEVELS } from "../../src/core/level.js";
import { sessionXp, statsOf, badgesOf, XP } from "../../src/core/game.js";
import { mergeSession, SYNC_COLLECTIONS } from "../../src/core/sync.js";

const SPEAK_FEEDBACK = [
  "You told a clear story with a good beginning and end.",
  "Corrections:",
  "we launch -> we launched (pasado: añade -ed)",
  "nervous for the release -> nervous about the release (preposición)",
  "the customers was happy -> the customers were happy (plural: were)",
  "Upgrade: very nervous -> on edge; was quiet -> stayed eerily quiet",
  "Repeat: Last year we launched a new checkout, and I was on edge about the release.",
].join("\n");

describe("mistake notebook", () => {
  it("reads the corrections from Speak freely's lines, not the upgrades", () => {
    const f = fixesFromLines(SPEAK_FEEDBACK);
    expect(f.map((x) => x.said)).toEqual(["we launch", "nervous for the release", "the customers was happy"]);
    expect(f[0]).toEqual({ said: "we launch", fix: "we launched", why: "pasado: añade -ed" });
  });
  it("reads numbered lines and other arrows", () => {
    const f = fixesFromLines("1) Good job.\n2) Corrections:\n- I have 30 years → I am 30 years old (edad con be)\n- \"she go\" => \"she goes\"\n3) Upgrade: good -> great");
    expect(f).toEqual([{ said: "I have 30 years", fix: "I am 30 years old", why: "edad con be" }, { said: "she go", fix: "she goes", why: "" }]);
  });
  it("takes the JSON after the marker and hides it", () => {
    const text = "Nice work.\nCorrections:\na -> b (x)\n" + FIXES_MARK + ' [{"said":"I am agree","fix":"I agree","why":"agree es verbo"}]';
    const r = splitFeedback(text);
    expect(r.shown).toBe("Nice work.\nCorrections:\na -> b (x)");
    expect(r.fixes).toEqual([{ said: "I am agree", fix: "I agree", why: "agree es verbo" }]);
  });
  it("falls back to the lines when the JSON is broken", () => {
    const r = splitFeedback("Corrections:\nhe have -> he has (tercera persona)\n" + FIXES_MARK + " [{oops");
    expect(r.fixes).toEqual([{ said: "he have", fix: "he has", why: "tercera persona" }]);
  });
  it("hides the marker while it streams in", () => {
    expect(visibleFeedback("Tip: practice.\n@@FI")).toBe("Tip: practice.");
    expect(visibleFeedback("Tip: practice.\n@@FIXES [")).toBe("Tip: practice.");
    expect(visibleFeedback("Tip: a@b")).toBe("Tip: a@b");
  });
  it("drops corrections that change nothing", () => {
    expect(cleanFix({ said: "Hello.", fix: "hello" })).toBeNull();
    expect(cleanFix({ said: "", fix: "x" })).toBeNull();
  });
  it("keeps a correction once, with the same id on every device", () => {
    expect(mistakeId("We launch", "we launched!")).toBe(mistakeId("we launch", "We launched"));
    const fresh = noteMistakes({}, fixesFromLines(SPEAK_FEEDBACK), "2026-12-21", "speak");
    expect(fresh).toHaveLength(3);
    expect(fresh[0]).toMatchObject({ said: "we launch", fix: "we launched", due: "2026-12-21", source: "speak", streak: 0 });
    const book = Object.fromEntries(fresh.map((m) => [m.id, m]));
    expect(noteMistakes(book, fixesFromLines(SPEAK_FEEDBACK), "2026-12-22")).toHaveLength(0);
    book[fresh[0].id].retired = true;
    expect(noteMistakes(book, fixesFromLines(SPEAK_FEEDBACK), "2026-12-22")).toHaveLength(1);
  });
  it("grades a try against the right version and retires after 3 right in a row", () => {
    expect(scoreFix("we launched a new checkout", "we launched a new checkout")).toBe(100);
    expect(scoreFix("we launched a new checkout", "we launch a new checkout")).toBe(80);
    let m = noteMistakes({}, [{ said: "we launch", fix: "we launched" }], "2026-12-21")[0];
    m = gradeMistake(m, 100, "2026-12-21");
    expect(m).toMatchObject({ streak: 1, due: "2026-12-24", retired: false });
    m = gradeMistake(m, 50, "2026-12-24");
    expect(m).toMatchObject({ streak: 0, due: "2026-12-25" });
    m = gradeMistake(gradeMistake(gradeMistake(m, 90, "2026-12-25"), 90, "2026-12-28"), 100, "2027-01-04");
    expect(m.retired).toBe(true);
    expect(dueMistakes([m], "2027-06-01")).toEqual([]);
  });
});

describe("conversations", () => {
  it("has the scenes with an opening line", () => {
    expect(SCENES.length).toBeGreaterThanOrEqual(6);
    SCENES.forEach((s) => { expect(s.first.length).toBeGreaterThan(5); expect(s.role.length).toBeGreaterThan(20); });
  });
  it("sends the conversation so far and asks to wrap up on the last turn", () => {
    const h = [{ by: "bot", text: "Hi! How's your week going?" }, { by: "you", text: "pretty good thanks" }];
    const p = turnPrompt(SCENES[0], h, false);
    expect(p).toContain("You are role-playing");
    expect(p).toContain("You: Hi! How's your week going?\nLearner: pretty good thanks");
    expect(p).toContain("End your turn with a question");
    expect(turnPrompt(SCENES[0], h, true)).toContain("This is your last turn");
    expect(TURNS).toBe(6);
  });
  it("asks for feedback with the corrections as JSON after the marker", () => {
    const p = talkFeedbackPrompt(SCENES[1], [{ by: "you", text: "the bug happen yesterday" }]);
    expect(p).toContain("role-play conversation is over");
    expect(p).toContain(FIXES_MARK);
    expect(p).toContain("Learner: the bug happen yesterday");
  });
  it("cleans a line from the character", () => {
    expect(cleanLine('Waiter: "Sure, right away!" *smiles*')).toBe("Sure, right away!");
    expect(cleanLine("  Of course (laughs) I can help.  ")).toBe("Of course I can help.");
  });
  it("makes a scene from today's story", () => {
    expect(storyScene({ title: "The Quiet Release", topic: "work" }).role).toContain("The Quiet Release");
    expect(storyScene(null)).toBeNull();
  });
});

describe("listening questions", () => {
  const qs = [
    { q: "When did the release go out?", options: ["Monday", "Friday", "Sunday", "Tuesday"], answer: "Monday", why: "It went out on Monday." },
    { q: "Bad", options: ["a", "b"], answer: "a" },
    { q: "No answer", options: ["a", "b", "c"], answer: "d" },
    { q: "How did the team feel?", options: ["Calm", "Calm", "Angry", "Tired", "Bored"], answer: "Calm" },
  ];
  it("keeps only usable questions", () => {
    const c = cleanQuestions(qs);
    expect(c).toHaveLength(2);
    expect(c[1].options).toEqual(["Calm", "Angry", "Tired", "Bored"]);
  });
  it("counts right answers", () => {
    expect(listenScore(qs, { 0: "Monday", 1: "Angry" })).toEqual({ right: 1, done: 2, total: 2 });
  });
  it("asks Claude with the story's text", () => {
    expect(questionsPrompt({ title: "T", sentences: ["One.", "Two."] })).toContain("One. Two.");
  });
});

describe("your own text", () => {
  it("splits sentences and joins very short bits", () => {
    expect(splitSentences("Hi team. Quick update on the release: it went out today. Thanks!\n\nAny questions, e.g. about timing? Let me know."))
      .toEqual(["Hi team. Quick update on the release: it went out today.", "Thanks! Any questions, e.g. about timing?", "Let me know."]);
  });
  it("is empty for blank text and caps long text", () => {
    expect(splitSentences("   ")).toEqual([]);
    expect(splitSentences(Array.from({ length: 50 }, (_, i) => "This is sentence number " + i + ".").join(" "))).toHaveLength(30);
  });
  it("says how many sentences a long text left out", () => {
    const long = Array.from({ length: 50 }, (_, i) => "This is sentence number " + i + ".").join(" ");
    expect(splitSentences(long, Infinity)).toHaveLength(50);
    expect(leftOutNote(50)).toBe("Only the first 30 sentences are here: 20 sentences were left out. To practice the rest, paste it as a new text.");
    expect(leftOutNote(31)).toMatch(/: 1 sentence was left out\./);
    expect(leftOutNote(30)).toBe("");
  });
});

describe("adaptive story level", () => {
  const day = (date, accuracy, size = 10) => ({ date, accuracy, size, reads: Object.fromEntries(Array.from({ length: size }, (_, i) => [i, { hit: 1, total: 1 }])) });
  it("steps up after three finished stories at 95% or better", () => {
    const s = [day("2026-12-18", 96), day("2026-12-19", 100), day("2026-12-20", 97)];
    expect(adaptLevel({ level: 1, since: "" }, s, "2026-12-21")).toEqual({ level: 2, since: "2026-12-21", step: 1 });
  });
  it("counts only stories after the last change", () => {
    const s = [day("2026-12-18", 96), day("2026-12-19", 100), day("2026-12-20", 97)];
    expect(adaptLevel({ level: 2, since: "2026-12-19" }, s, "2026-12-21").step).toBe(0);
  });
  it("steps down after two below 75%", () => {
    const s = [day("2026-12-19", 70), day("2026-12-20", 60)];
    expect(adaptLevel({ level: 1 }, s, "2026-12-21")).toEqual({ level: 0, since: "2026-12-21", step: -1 });
    expect(adaptLevel({ level: 0 }, s, "2026-12-21").step).toBe(0);
  });
  it("ignores unfinished stories", () => {
    const half = Object.assign(day("2026-12-20", 100), { size: 20 });
    expect(finishedSince([half], "")).toEqual([]);
  });
  it("describes the level for the story request", () => {
    expect(levelPrompt(1).label).toBe("C1 + C2 words");
    expect(levelPrompt(0).len).toBe("10 to 16");
    expect(levelInfo(99)).toBe(LEVELS[LEVELS.length - 1]);
    expect(levelInfo(undefined)).toBe(LEVELS[1]);
  });
});

describe("rewards and sync for the new practice", () => {
  it("pays XP for conversations (2 a day), mistakes, listening and your own text (capped)", () => {
    expect(sessionXp({ talks: ["a", "b", "c"] })).toBe(2 * XP.talk);
    expect(sessionXp({ corrected: ["m1", "m2"] })).toBe(2 * XP.corrected);
    expect(sessionXp({ listen: { right: 2 } })).toBe(2 * XP.listen);
    expect(sessionXp({ own: Array.from({ length: 20 }, (_, i) => "p" + i) })).toBe(XP.ownCap);
  });
  it("counts them for the badges", () => {
    const st = statsOf([{ date: "2026-12-21", talks: ["a"], corrected: ["m"], listen: { right: 3 } }], null, {}, {}, "2026-12-21", 50);
    expect([st.talks, st.corrected, st.listenRight]).toEqual([1, 1, 3]);
    const ids = badgesOf(st, 0).map((b) => b.id);
    expect(ids).toEqual(expect.arrayContaining(["talk5", "fixed10", "listen15"]));
    expect(ids).toHaveLength(21);
  });
  it("merges two devices' day without losing any of it", () => {
    const a = { date: "d", lesson: "d", talks: ["x"], corrected: ["m1"], own: ["p1"], listen: { right: 1, answers: { 0: "a" } } };
    const b = { date: "d", lesson: "d", talks: ["y"], corrected: ["m2"], own: ["p1", "p2"], listen: { right: 2, answers: { 0: "a", 1: "b" } } };
    const m = mergeSession(a, 2, b, 1);
    expect(m.talks.sort()).toEqual(["x", "y"]);
    expect(m.corrected.sort()).toEqual(["m1", "m2"]);
    expect(m.own.sort()).toEqual(["p1", "p2"]);
    expect(m.listen.right).toBe(2);
    expect(SYNC_COLLECTIONS).toContain("mistakes");
  });
});
