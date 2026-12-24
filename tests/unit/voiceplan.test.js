import { describe, it, expect } from "vitest";
import { pieces, planChunks, speechSeconds, PAUSE } from "../../src/core/voiceplan.js";

const joined = (plan) => plan.map((c) => c.t).join(" ");

describe("natural voice plan", () => {
  it("cuts sentences, then clauses, but never inside a number", () => {
    const p = pieces("Well, it costs 1,000 dollars. Okay!");
    expect(p.map((x) => x.t)).toEqual(["Well,", "it costs 1,000 dollars.", "Okay!"]);
    expect(p.map((x) => x.kind)).toEqual(["clause", "end", "end"]);
    expect(p[1].at).toBe(6);
  });

  it("keeps every word, in order, and maps each piece back to the text", () => {
    const text = "Hi! This is the voice that reads your stories and answers you when you talk. Do you like it? Tell me, because I want to know.";
    const plan = planChunks(text, { k: 0.7 });
    expect(joined(plan).replace(/\s+/g, " ")).toBe(text);
    plan.forEach((c) => expect(text.slice(c.at, c.at + c.t.length)).toBe(c.t));
    expect(plan.reduce((n, c) => n + c.len, 0)).toBe(text.length);
    expect(plan[plan.length - 1].pause).toBe(PAUSE.last);
  });

  it("starts short and makes each next piece before the queued audio runs out", () => {
    const text = "Hi! This is the voice that reads your stories and answers you when you talk. It was made on this computer, so nothing is sent anywhere, and it sounds like a person. Do you like it?";
    const k = 0.6, plan = planChunks(text, { k });
    expect(plan[0].t).toBe("Hi! This is the voice"); // "Hi!" alone would end before the next piece is ready
    let slack = 0, worst = 0;
    plan.forEach((c, i) => {
      const s = speechSeconds(c.t.length);
      if (i) worst = Math.max(worst, k * s - slack);
      slack += s + c.pause - (i ? k * s : 0);
    });
    expect(worst).toBeLessThan(0.7);
  });

  it("joins sentences when there is time to spare", () => {
    const text = "Let me tell you a long story about my weekend at the lake with friends. We swam. We ate. We slept.";
    const plan = planChunks(text, { k: 0.3 });
    expect(plan.length).toBeLessThan(pieces(text).length);
    expect(plan[plan.length - 1].t).toContain("We slept.");
  });

  it("cuts a long first sentence at a joining word, for a fast start", () => {
    const plan = planChunks("I went to the market this morning with my sister because we needed fresh fruit for the party.", { k: 0.6 });
    expect(plan[0].t.length).toBeLessThanOrEqual(40);
    expect(plan[0].pause).toBe(PAUSE.word);
  });

  it("handles empty text and a single word", () => {
    expect(planChunks("   ")).toEqual([]);
    expect(planChunks("Hello").map((c) => [c.t, c.at, c.len, c.pause])).toEqual([["Hello", 0, 5, 0]]);
  });
});
