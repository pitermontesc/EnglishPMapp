// The weekly review, intonation, situations of the learner's own and the hands-free round.
import { describe, it, expect } from "vitest";
import { weekFacts, weeklyPrompt, hasWeek, reviewWeek } from "../../src/core/weekly.js";
import { pitchTrack, profile, compareMelody, fill, bridge, downsample } from "../../src/core/pitch.js";
import { customScene, turnPrompt } from "../../src/core/roleplay.js";
import { roundQueue, ROUND, spokenVerdict } from "../../src/core/handsfree.js";

// A voice-like tone gliding from f0 to f1 Hz over `secs`, with harmonics, at `rate` samples a second.
function glide(f0, f1, secs = 1.2, rate = 48000, lead = 0.2) {
  const n = Math.round((secs + 2 * lead) * rate), out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate - lead;
    if (t < 0 || t > secs) continue;
    const f = f0 + (f1 - f0) * (t / secs);
    phase += 2 * Math.PI * f / rate;
    out[i] = 0.5 * Math.sin(phase) + 0.25 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase);
  }
  return out;
}

describe("intonation", () => {
  it("brings samples down to about 16 kHz", () => {
    const d = downsample(new Float32Array(48000), 48000);
    expect(d.rate).toBe(16000); expect(d.data.length).toBe(16000);
  });
  it("finds the pitch of a steady voice", () => {
    const t = pitchTrack(glide(150, 150), 48000), voiced = t.hz.filter((h) => h > 0);
    expect(voiced.length).toBeGreaterThan(80);
    const mid = voiced.sort((a, b) => a - b)[Math.floor(voiced.length / 2)];
    expect(Math.abs(mid - 150)).toBeLessThan(3);
    expect(t.hz.slice(0, 10).every((h) => h === 0)).toBe(true); // the silence before it
  });
  it("follows a rising voice and a falling one", () => {
    const up = profile(pitchTrack(glide(120, 220), 48000)), down = profile(pitchTrack(glide(220, 120), 44100));
    expect(up[55] - up[4]).toBeGreaterThan(8); // about 10.5 semitones
    expect(down[55] - down[4]).toBeLessThan(-8);
  });
  it("scores the same melody high, at another pitch and speed too", () => {
    const model = profile(pitchTrack(glide(200, 300, 1.0), 48000)), you = profile(pitchTrack(glide(110, 165, 1.6), 48000));
    const c = compareMelody(model, you);
    expect(c.score).toBeGreaterThan(90);
    expect(c.tip).toMatch(/follows/);
  });
  it("tells a rising ending from a falling one", () => {
    const model = profile(pitchTrack(glide(220, 120), 48000)), you = profile(pitchTrack(glide(120, 220), 48000));
    const c = compareMelody(model, you);
    expect(c.score).toBe(0);
    expect(c.tip).toMatch(/falls at the end/);
  });
  it("notices a flat voice", () => {
    const model = profile(pitchTrack(glide(140, 240), 48000)), flat = profile(pitchTrack(glide(150, 160), 48000));
    expect(compareMelody(model, flat).tip).toMatch(/flatter/);
  });
  it("has no melody for silence and fills gaps in a curve", () => {
    expect(profile(pitchTrack(new Float32Array(48000), 48000))).toBeNull();
    expect(compareMelody(null, [1, 2])).toBeNull();
    expect(fill([null, 1, null, 3, null])).toEqual([1, 1, 2, 3, 3]);
    expect(bridge([1, null, 3, null, null, null, null, 4], 2)).toEqual([1, 2, 3, null, null, null, null, 4]);
  });
});

const lessons = { L1: { sentences: ["The thirty three thieves thought that they thrilled the throne.", "We need a very good reason."] } };
const sess = (date, over) => Object.assign({ date, lesson: "L1", title: "Story " + date, accuracy: 80, reads: { 0: { heard: "the tirty tree tieves taught that they trilled the throne", total: 10 } }, missed: ["thirty", "thieves"], talks: [] }, over);

describe("weekly review", () => {
  const today = "2026-12-22"; // a Tuesday
  const sessions = [sess("2026-12-10", { accuracy: 70 }), sess("2026-12-12", { accuracy: 72 }), sess("2026-12-17"), sess("2026-12-21", { accuracy: 90, talks: ["standup@1"], speak: "yesterday I go to the office" }), sess("2026-11-01")];
  const mistakes = [
    { id: "a", said: "I go yesterday", fix: "I went yesterday", why: "pasado", added: "2026-12-21" },
    { id: "b", said: "for the release", fix: "about the release", why: "preposición", added: "2026-12-01", retired: true, lastReview: "2026-12-20" },
    { id: "c", said: "old", fix: "older", added: "2026-12-02" },
  ];
  const f = weekFacts({ sessions, lessonOf: (id) => lessons[id], today, mistakes });
  it("counts the last seven days against the seven before", () => {
    expect(f.from).toBe("2026-12-16"); expect(f.to).toBe(today);
    expect(f.days).toBe(2); expect(f.daysBefore).toBe(2);
    expect(f.accuracy).toBe(85); expect(f.accuracyBefore).toBe(71);
    expect(f.talks).toBe(1);
    expect(f.missedWords).toEqual(["thirty ×2", "thieves ×2"]);
    expect(f.speak).toEqual(["yesterday I go to the office"]);
  });
  it("counts the stories set aside during a day too: their missed words, their pace and their titles", () => {
    const day = sess("2026-12-21", { reads: { 0: { heard: "x", total: 10, ms: 4000 } }, missed: ["thirty"],
      past: [{ lesson: "L1", title: "Set aside", reads: { 0: { heard: "y", total: 10, ms: 6000 } }, missed: ["throne", "thirty"] }] });
    const g = weekFacts({ sessions: [day], lessonOf: (id) => lessons[id], today, mistakes: [] });
    expect(g.missedWords).toEqual(["thirty ×2", "throne"]);
    expect(g.wpm).toBe(120); // 20 words in 10 seconds, not only the 150 of the story on screen
    expect(g.stories).toEqual(["Set aside", "Story 2026-12-21"]);
  });
  it("keeps this week's corrections and the mistakes mastered", () => {
    expect(f.newMistakes).toEqual([{ said: "I go yesterday", fix: "I went yesterday", why: "pasado" }]);
    expect(f.fixedMistakes).toBe(1); expect(f.openMistakes).toBe(2);
  });
  it("compares sounds with the week before", () => {
    const th = f.sounds.find((s) => /th/i.test(s.label));
    expect(th).toBeTruthy(); expect(th.now).not.toBeNull(); expect(th.before).not.toBeNull();
  });
  it("asks Claude for a short review with only these facts", () => {
    const p = weeklyPrompt(f);
    expect(p).toMatch(/2026-12-16 to 2026-12-22/);
    expect(p).toMatch(/"I go yesterday" -> "I went yesterday" \(pasado\)/);
    expect(p).toMatch(/85% \(the week before: 71%\)/);
    expect(p).toMatch(/do not invent numbers/);
  });
  it("needs some practice, and a review belongs to its week", () => {
    expect(hasWeek(f)).toBe(true);
    expect(hasWeek(weekFacts({ sessions: [], lessonOf: () => null, today, mistakes: [] }))).toBe(false);
    expect(reviewWeek(today)).toBe("2026-12-21");
    expect(reviewWeek("2026-12-27")).toBe("2026-12-21");
  });
});

describe("a situation of your own", () => {
  it("turns a description into a scene Claude starts", () => {
    const s = customScene("  negotiate a delivery date with a client   who wants it sooner ");
    expect(s.title).toBe("Negotiate a delivery date with a client who…");
    expect(s.text).toBe("negotiate a delivery date with a client who wants it sooner");
    expect(s.first).toBe("");
    expect(s.id).toBe(customScene("Negotiate a delivery date with a client who wants it sooner").id);
    expect(turnPrompt(s, [], false)).toMatch(/as the learner described it: "negotiate a delivery date/);
  });
  it("ignores text too short to play", () => {
    expect(customScene("hi")).toBeNull();
    expect(customScene("x".repeat(500)).text.length).toBe(240);
  });
});

describe("hands-free round", () => {
  it("puts due mistakes first, then sentences to practice, then the story, without repeats", () => {
    const q = roundQueue({ mistakes: [{ fix: "I went yesterday." }], phrases: [{ text: "A long sentence to practice here." }, { text: "I went yesterday." }], story: ["One.", "Two words here.", "Three words are here."] });
    expect(q.map((x) => x.text)).toEqual(["I went yesterday.", "A long sentence to practice here.", "Two words here.", "Three words are here."]);
    expect(q[0].from).toBe("mistake"); expect(q[1].from).toBe("phrase"); expect(q[2].from).toBe("story");
  });
  it("keeps a round short", () => {
    const story = Array.from({ length: 30 }, (_, i) => "Sentence number " + i + " is here.");
    expect(roundQueue({ story }).length).toBe(ROUND);
  });
  it("says how it went in a few words", () => {
    expect(spokenVerdict(100, 0)).toBe("Perfect.");
    expect(spokenVerdict(80, 0)).toMatch(/again/i);
    expect(spokenVerdict(40, 1)).toMatch(/move on/i);
  });
});
