// The skills Claude reads before it answers, and the learner profile that goes with them.
import { describe, it, expect } from "vitest";
import { SKILLS, SKILL_NAMES, skillText, learnerProfile, systemBlocks } from "../../src/core/skills.js";

describe("skills", () => {
  it("always starts with the tutor skill and adds each named skill once", () => {
    const t = skillText(["grammar", "tutor", "grammar", "nope", "workplace"]);
    expect(t.match(/## Skill: /g).length).toBe(3);
    expect(t.indexOf("## Skill: tutor")).toBeLessThan(t.indexOf("## Skill: grammar"));
    expect(t.indexOf("## Skill: grammar")).toBeLessThan(t.indexOf("## Skill: workplace"));
    expect(skillText([]).match(/## Skill: /g).length).toBe(1);
  });
  it("has the skills the app uses, each with its heading", () => {
    expect(SKILL_NAMES).toEqual(["tutor", "grammar", "pronunciation", "vocabulary", "conversation", "workplace", "research", "answer"]);
    SKILL_NAMES.forEach((n) => expect(SKILLS[n].startsWith("## Skill: " + n)).toBe(true));
  });
  it("lets the task's format win over the guides", () => {
    expect(SKILLS.tutor).toMatch(/the task's format always wins/);
  });
});

describe("learner profile", () => {
  it("says what the app knows, weakest sounds first", () => {
    const p = learnerProfile({
      level: "C1 + C2 words",
      mistakes: [{ said: "I go yesterday", fix: "I went yesterday", why: "pasado" }, { said: "x", fix: "" }],
      hardWords: ["thirty", "rollout"],
      sounds: [{ label: "v vs b", pct: 80 }, { label: "th", pct: 55 }, { label: "schwa", pct: null }],
    });
    expect(p).toMatch(/^# About this learner/);
    expect(p).toMatch(/Story level now: C1 \+ C2 words\./);
    expect(p).toMatch(/"I go yesterday" -> "I went yesterday" \(pasado\)\./);
    expect(p).toMatch(/mispronounce: thirty, rollout\./);
    expect(p).toMatch(/th 55%, v vs b 80%\./);
    expect(p).not.toMatch(/schwa/);
  });
  it("is empty when nothing is known yet, and keeps long text short", () => {
    expect(learnerProfile({})).toBe("");
    expect(learnerProfile(null)).toBe("");
    expect(learnerProfile({ mistakes: [{ said: "a".repeat(300), fix: "b" }] })).toMatch(/a{79}…/);
  });
  it("puts the cached skills first and the profile after them", () => {
    const b = systemBlocks(["conversation"], "# About this learner\n- x");
    expect(b.length).toBe(2);
    expect(b[0].cache_control).toEqual({ type: "ephemeral" });
    expect(b[1].cache_control).toBeUndefined();
    expect(systemBlocks([], "").length).toBe(1);
  });
});

import { askMessages, keepAsked, hostOf, tryLine, mistakeQuestion, wordQuestion, ASK_MARK, ASK_MAX } from "../../src/core/ask.js";

describe("ask helpers", () => {
  it("sends the last three questions and answers of the thread before the new one", () => {
    const thread = [1, 2, 3, 4].map((i) => ({ q: "q" + i, a: "a" + i })).concat({ q: "failed", a: "" });
    const m = askMessages(thread, "  new  ");
    expect(m.length).toBe(7);
    expect(m[0]).toEqual({ role: "user", content: ASK_MARK + ":\nq2" });
    expect(m[1]).toEqual({ role: "assistant", content: "a2" });
    expect(m[6]).toEqual({ role: "user", content: ASK_MARK + ":\nnew" });
    expect(askMessages([], "x".repeat(900))[0].content.length).toBe(ASK_MARK.length + 2 + ASK_MAX);
  });
  it("keeps the newest questions first, without asking the same twice", () => {
    const log = keepAsked([{ q: "A?" }, { q: "b?" }], { q: "a?", a: "new" }, 2);
    expect(log).toEqual([{ q: "a?", a: "new" }, { q: "b?" }]);
  });
  it("names the site of a source and finds the sentence to try", () => {
    expect(hostOf("https://www.merriam-webster.com/dictionary/rollout")).toBe("merriam-webster.com");
    expect(hostOf("not a url")).toBe("");
    expect(tryLine("Regla.\n\nPruébalo: “I've lived here for ten years.”")).toBe("I've lived here for ten years.");
    expect(tryLine("No line here.")).toBe("");
  });
  it("writes the question for a mistake and for a word", () => {
    expect(mistakeQuestion({ said: "I go yesterday", fix: "I went yesterday" })).toMatch(/^¿Por qué "I go yesterday" no está bien y se dice "I went yesterday"\?/);
    expect(wordQuestion("rollout")).toMatch(/^¿Cómo se usa "rollout"\?/);
  });
});
