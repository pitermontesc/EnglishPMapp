// When the Christmas theme is on, and what Ravncito says for the day.
import { describe, it, expect } from "vitest";
import { xmasOn, seasonGreeting } from "../../src/season.js";

const day = (m, d) => new Date(2026, m - 1, d, 12);

describe("xmasOn", () => {
  it("in automatic mode, runs from December 1 to January 6", () => {
    expect(xmasOn("auto", day(11, 30))).toBe(false);
    expect(xmasOn("auto", day(12, 1))).toBe(true);
    expect(xmasOn("auto", day(12, 31))).toBe(true);
    expect(xmasOn("auto", day(1, 6))).toBe(true);
    expect(xmasOn("auto", day(1, 7))).toBe(false);
    expect(xmasOn(undefined, day(12, 6))).toBe(true);
  });
  it("On and Off ignore the date", () => {
    expect(xmasOn("on", day(7, 1))).toBe(true);
    expect(xmasOn("off", day(12, 25))).toBe(false);
  });
});

describe("seasonGreeting", () => {
  it("fits the day", () => {
    expect(seasonGreeting(day(12, 6))).toBe("Happy holidays!");
    expect(seasonGreeting(day(12, 24))).toBe("Merry Christmas!");
    expect(seasonGreeting(day(12, 25))).toBe("Merry Christmas!");
    expect(seasonGreeting(day(12, 31))).toBe("Happy New Year!");
    expect(seasonGreeting(day(1, 3))).toBe("Happy New Year!");
  });
});
