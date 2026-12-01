// @vitest-environment jsdom
// Recorded neural-voice clips: texts that have one play it; anything else, or a clip that
// cannot load or play, goes to the system voice.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { audioKey, normalizeSpoken, spokenTexts, tappedWord } from "../../src/core/audiokey.js";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor-community/text-to-speech", () => ({ TextToSpeech: {} }));
vi.mock("../../src/lessons/audio.json", async () => {
  const { audioKey } = await import("../../src/core/audiokey.js");
  return { default: ["Hello there.", "Broken clip.", "Missing file."].map(audioKey) };
});

const spoken = [];
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.speechSynthesis = {
  getVoices: () => [{ name: "Samantha", lang: "en-US" }],
  speak: (u) => spoken.push(u),
  cancel: () => {},
};
const audios = [];
let playFails = false;
globalThis.Audio = class {
  constructor(src) { this.src = src; this.paused = false; audios.push(this); }
  play() { return playFails ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve(); }
  pause() { this.paused = true; }
};
const fetched = [];
globalThis.fetch = vi.fn(async (url) => {
  fetched.push(url);
  if (url.includes(audioKey("Missing file."))) return { ok: false, status: 404 };
  return { ok: true, blob: async () => new Blob(["x"]) };
});
URL.createObjectURL = (b) => "blob:" + fetched[fetched.length - 1];

const { speak, stop, preload } = await import("../../src/platform/tts.js");
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => { spoken.length = 0; audios.length = 0; playFails = false; });

describe("audio keys", () => {
  it("ignore case and spacing", () => {
    expect(normalizeSpoken("  The   Cat. ")).toBe("the cat.");
    expect(audioKey("The  cat.")).toBe(audioKey("the cat."));
    expect(audioKey("the cat.")).not.toBe(audioKey("the cat"));
  });
  it("list every text a lesson can say, as the app passes it", () => {
    const L = { sentences: ["Hello, my friend."], vocab: [{ word: "candid", example: "Be candid." }], focus: { items: [{ text: "ship" }] } };
    expect(spokenTexts(L).sort()).toEqual(["Hello", "Hello, my friend.", "candid", "candid. Be candid.", "friend", "my", "ship"].sort());
    expect(tappedWord("farmers',")).toBe("farmers'");
  });
});

describe("speak with recorded clips", () => {
  it("plays the clip at the requested speed instead of the system voice", async () => {
    const p = speak("hello   THERE.", 0.75);
    await tick(); await tick();
    expect(audios).toHaveLength(1);
    expect(audios[0].src).toContain(audioKey("Hello there."));
    expect(audios[0].playbackRate).toBe(0.75);
    expect(audios[0].preservesPitch).toBe(true);
    expect(spoken).toHaveLength(0);
    audios[0].onended();
    await expect(p).resolves.toBe("end");
  });

  it("uses the system voice for a text without a clip", () => {
    speak("Something Claude wrote.");
    expect(spoken.map((u) => u.text)).toEqual(["Something Claude wrote."]);
    expect(audios).toHaveLength(0);
  });

  it("stops the clip when stopped", async () => {
    const p = speak("Hello there.");
    await tick(); await tick();
    stop();
    await expect(p).resolves.toBe("cancelled");
    expect(audios[0].paused).toBe(true);
  });

  it("falls back to the system voice when the clip cannot play", async () => {
    playFails = true;
    speak("Broken clip.");
    await tick(); await tick(); await tick();
    expect(spoken.map((u) => u.text)).toEqual(["Broken clip."]);
  });

  it("falls back to the system voice when the clip cannot load", async () => {
    speak("Missing file.");
    await tick(); await tick(); await tick();
    expect(spoken.map((u) => u.text)).toEqual(["Missing file."]);
  });

  it("loads each clip once, ahead of time", async () => {
    const before = fetched.length;
    preload("Hello there."); preload("Not recorded.");
    await tick();
    expect(fetched.length).toBe(before); // already loaded by the first test; no request for texts without a clip
  });
});
