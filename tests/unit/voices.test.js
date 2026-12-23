import { describe, it, expect } from "vitest";
import { voiceScore, rankVoices, chooseVoice, voiceLabel, isAmerican } from "../../src/core/voices.js";

const MAC = [
  { name: "Albert", voiceURI: "com.apple.speech.synthesis.voice.Albert", lang: "en-US" },
  { name: "Samantha", voiceURI: "com.apple.voice.compact.en-US.Samantha", lang: "en-US" },
  { name: "Eddy (English (US))", voiceURI: "com.apple.eloquence.en-US.Eddy", lang: "en-US" },
  { name: "Daniel", voiceURI: "com.apple.voice.compact.en-GB.Daniel", lang: "en-GB" },
  { name: "Voice 4", voiceURI: "com.apple.siri.natural.Nora", lang: "en-US" },
  { name: "Ava", voiceURI: "com.apple.voice.premium.en-US.Ava", lang: "en-US" },
  { name: "Zoe", voiceURI: "com.apple.voice.enhanced.en-US.Zoe", lang: "en-US" },
];

describe("choosing the system voice", () => {
  it("only American English voices count", () => {
    expect(isAmerican({ lang: "en-US" })).toBe(true);
    expect(isAmerican({ lang: "en_US" })).toBe(true);
    expect(isAmerican({ lang: "en-GB" })).toBe(false);
    expect(voiceScore(MAC[3])).toBeLessThan(-50);
  });
  it("ranks Siri, then Premium, then Enhanced, then compact voices", () => {
    expect(rankVoices(MAC).map((x) => x.v.voiceURI.split(".").pop())).toEqual(["Nora", "Ava", "Zoe", "Samantha"]);
  });
  it("never offers novelty or Eloquence voices", () => {
    const names = rankVoices(MAC).map((x) => x.v.name);
    expect(names).not.toContain("Albert");
    expect(names.join()).not.toMatch(/Eddy/);
  });
  it("prefers Google US English to a compact voice in Chrome, and Edge's natural voices to both", () => {
    const chrome = [{ name: "Samantha", voiceURI: "Samantha", lang: "en-US", default: true }, { name: "Google US English", voiceURI: "Google US English", lang: "en-US" }];
    expect(chooseVoice(chrome, "auto").v.name).toBe("Google US English");
    const edge = chrome.concat([{ name: "Microsoft Ava Online (Natural) - English (United States)", voiceURI: "x", lang: "en-US" }]);
    expect(chooseVoice(edge, "auto").v.name).toMatch(/Natural/);
  });
  it("keeps the voice the learner chose, with its index in the system's list, or the best one if it is gone", () => {
    expect(chooseVoice(MAC, "com.apple.voice.enhanced.en-US.Zoe")).toEqual({ v: MAC[6], index: 6 });
    expect(chooseVoice(MAC, "Samantha").index).toBe(1);
    expect(chooseVoice(MAC, "com.apple.voice.premium.en-US.Missing").index).toBe(4);
    expect(chooseVoice(MAC, "natural").index).toBe(4);
    expect(chooseVoice([], "auto")).toBe(null);
  });
  it("labels voices plainly", () => {
    expect(voiceLabel(MAC[4])).toBe("Nora (Siri)");
    expect(voiceLabel(MAC[5])).toBe("Ava (Premium)");
    expect(voiceLabel(MAC[2])).toBe("Eddy");
    expect(voiceLabel({ name: "Google US English", voiceURI: "Google US English" })).toBe("Google US English");
  });
});
