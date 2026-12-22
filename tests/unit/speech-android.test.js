// The Android app's dictation adapter: Google's recognizer ends at the first pause unless asked for a
// segmented session, and carries finished segments in `accumulated`.
import { describe, it, expect, vi } from "vitest";

const plugin = vi.hoisted(() => ({
  listeners: {},
  available: vi.fn(async () => ({ available: true })),
  checkPermissions: vi.fn(async () => ({ speechRecognition: "granted" })),
  requestPermissions: vi.fn(async () => ({ speechRecognition: "granted" })),
  start: vi.fn(async () => {}),
  stop: vi.fn(async () => {}),
  addListener: vi.fn(async (name, fn) => { plugin.listeners[name] = fn; return { remove() {} }; }),
  emit(name, data) { plugin.listeners[name] && plugin.listeners[name](data); },
}));
vi.mock("@capgo/capacitor-speech-recognition", () => ({ SpeechRecognition: plugin }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
  CapacitorHttp: { post: vi.fn(async () => ({})) },
}));

const { createDictation } = await import("../../src/platform/speech.js");

describe("Android dictation", () => {
  it("asks the recognizer to keep listening across pauses", async () => {
    const d = await createDictation();
    await d.start({ phrases: ["why"] });
    expect(plugin.start).toHaveBeenCalledWith(expect.objectContaining({ language: "en-US", partialResults: true, popup: false, keepListeningMs: 120000 }));
  });

  it("joins finished segments with the one being heard", async () => {
    const d = await createDictation();
    const partials = [];
    d.onPartial((e) => partials.push(e.text));
    await d.start();
    plugin.emit("partialResults", { matches: ["every friday"] });
    plugin.emit("partialResults", { accumulated: "every friday" }); // the segment ended at a pause
    plugin.emit("partialResults", { matches: ["afternoon"], accumulated: "every friday" });
    expect(partials).toEqual(["every friday", "every friday", "every friday afternoon"]);
  });
});
