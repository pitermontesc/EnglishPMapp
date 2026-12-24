// Read on a phone: recording the learner's voice beside the recognizer takes the microphone from it, so phones
// read without recording (Hear yourself stays on computers and the Apple apps).
import { describe, it, expect, vi, afterEach } from "vitest";

const platform = { native: false, name: "web" };
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => platform.native, getPlatform: () => platform.name } }));
const { sharesMic } = await import("../../src/platform/voice-rec.js");

const as = (ua, touch = 0) => vi.stubGlobal("navigator", { userAgent: ua, maxTouchPoints: touch });
afterEach(() => { vi.unstubAllGlobals(); platform.native = false; platform.name = "web"; });

describe("recording beside the recognizer", () => {
  it("is on for desktop browsers", () => {
    as("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36");
    expect(sharesMic()).toBe(true);
    as("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36");
    expect(sharesMic()).toBe(true);
  });
  it("is off in phone browsers, an iPad included", () => {
    as("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36");
    expect(sharesMic()).toBe(false);
    as("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1");
    expect(sharesMic()).toBe(false);
    as("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", 5);
    expect(sharesMic()).toBe(false);
  });
  it("is off in the Android app and on in the Apple apps", () => {
    platform.native = true; platform.name = "android";
    expect(sharesMic()).toBe(false);
    platform.name = "ios";
    expect(sharesMic()).toBe(true);
  });
});
