// Which holiday's look is on, when, and what the app says about it.
import { describe, it, expect } from "vitest";
import { holidayOn, nextHoliday, easter, thanksgiving, countdown, holidayGreeting, holidayWord, HOLIDAYS, EVENTS, LOCAL, LOGO_HATS, BULBS, hatSvg, byId, comingYear } from "../../src/season.js";
import { detectCountry, countryOfZone, COUNTRIES } from "../../src/countries.js";

const day = (y, m, d) => new Date(y, m - 1, d, 12);
const on = (y, m, d) => (holidayOn("auto", day(y, m, d)) || { id: null }).id;

describe("the holiday dates", () => {
  it("finds Easter Sunday", () => {
    expect(easter(2026)).toEqual(new Date(2026, 3, 5));
    expect(easter(2027)).toEqual(new Date(2027, 2, 28));
    expect(easter(2030)).toEqual(new Date(2030, 3, 21));
  });
  it("finds Thanksgiving, the fourth Thursday of November", () => {
    expect(thanksgiving(2026)).toEqual(new Date(2026, 10, 26));
    expect(thanksgiving(2027)).toEqual(new Date(2027, 10, 25));
    expect(thanksgiving(2029)).toEqual(new Date(2029, 10, 22));
  });
});

describe("special events", () => {
  it("the superhero premiere takes over Christmas for its one day only", () => {
    expect(on(2026, 12, 15)).toBe("christmas");
    expect(on(2026, 12, 16)).toBe("premiere");
    expect(on(2026, 12, 17)).toBe("christmas");
    const h = holidayOn("auto", day(2026, 12, 16));
    expect(holidayGreeting(h)).toMatch(/Premiere day/);
    expect(countdown(h)).toBe("today");
  });
  it("can be previewed on any day", () => expect(holidayOn("premiere", day(2027, 5, 1)).id).toBe("premiere"));
});

describe("holidayOn in automatic mode", () => {
  it("dresses up for Christmas from December 1 to 26, then for New Year until January 6", () => {
    expect(on(2026, 11, 30)).toBe(null);
    expect(on(2026, 12, 1)).toBe("christmas");
    expect(on(2026, 12, 26)).toBe("christmas");
    expect(on(2026, 12, 27)).toBe("newyear");
    expect(on(2027, 1, 6)).toBe("newyear");
    expect(on(2027, 1, 7)).toBe(null);
  });
  it("follows the rest of the year", () => {
    expect(on(2027, 1, 31)).toBe(null);
    expect(on(2027, 2, 1)).toBe("valentine");
    expect(on(2027, 2, 15)).toBe("valentine");
    expect(on(2027, 3, 1)).toBe("stpatrick");
    expect(on(2027, 3, 17)).toBe("stpatrick");
    expect(on(2026, 3, 30)).toBe("easter");
    expect(on(2026, 5, 10)).toBe(null);
    expect(on(2026, 6, 20)).toBe("july4");
    expect(on(2026, 7, 5)).toBe("july4");
    expect(on(2026, 8, 15)).toBe(null);
    expect(on(2026, 10, 1)).toBe("halloween");
    expect(on(2026, 10, 31)).toBe("halloween");
    expect(on(2026, 11, 10)).toBe("thanksgiving");
    expect(on(2026, 11, 27)).toBe("thanksgiving");
  });
  it("when two windows overlap, the holiday still to come wins", () => {
    // 2027: Easter is March 28, so its window opens March 14, inside St. Patrick's.
    expect(on(2027, 3, 16)).toBe("stpatrick");
    expect(on(2027, 3, 18)).toBe("easter");
    // November 1 is the day after Halloween and inside Thanksgiving's window.
    expect(on(2029, 11, 1)).toBe("thanksgiving");
  });
  it("counts the days to the holiday", () => {
    const h = holidayOn("auto", day(2026, 12, 14));
    expect(h.days).toBe(11);
    expect(countdown(h)).toBe("in 11 days");
    expect(countdown(holidayOn("auto", day(2026, 12, 24)))).toBe("tomorrow");
    expect(countdown(holidayOn("auto", day(2026, 12, 25)))).toBe("today");
    expect(countdown(holidayOn("auto", day(2026, 12, 26)))).toBe("");
  });
  it("treats an unknown or old setting as automatic", () => {
    expect(holidayOn(undefined, day(2026, 12, 6)).id).toBe("christmas");
    expect(holidayOn("on", day(2026, 10, 20)).id).toBe("halloween");
  });
});

describe("Off and a chosen holiday ignore the calendar", () => {
  it("Off shows nothing", () => expect(holidayOn("off", day(2026, 12, 25))).toBe(null));
  it("a chosen holiday shows even out of season", () => {
    const h = holidayOn("halloween", day(2026, 7, 1));
    expect(h.id).toBe("halloween");
    expect(h.at).toEqual(new Date(2026, 9, 31));
  });
});

describe("what the app says", () => {
  it("greets on the day and the day after, and announces the holiday before", () => {
    expect(holidayGreeting(holidayOn("auto", day(2026, 12, 6)))).toBe("Happy holidays!");
    expect(holidayGreeting(holidayOn("auto", day(2026, 12, 25)))).toBe("Merry Christmas!");
    expect(holidayGreeting(holidayOn("auto", day(2026, 12, 31)))).toBe("A new year is almost here!");
    expect(holidayGreeting(holidayOn("auto", day(2027, 1, 1)))).toBe("Happy New Year!");
    expect(holidayGreeting(holidayOn("auto", day(2026, 10, 12)))).toBe("Spooky season is here!");
  });
  it("gives a holiday word with its Spanish, a different one on the next day", () => {
    const h = holidayOn("auto", day(2026, 10, 12));
    const a = holidayWord(h, day(2026, 10, 12)), b = holidayWord(h, day(2026, 10, 13));
    expect(h.words.map((w) => w[0])).toContain(a.en);
    expect(a.es).toBeTruthy();
    expect(a.en).not.toBe(b.en);
  });
  it("names the next holiday and when its look starts", () => {
    const n = nextHoliday(day(2026, 8, 15));
    expect(n.id).toBe("halloween");
    expect(n.starts).toEqual(new Date(2026, 9, 1));
    expect(nextHoliday(day(2026, 12, 16)).id).toBe("newyear");
  });
});

describe("every holiday is complete", () => {
  it("has colors, lights, glow, a hat drawn on the logo, sneaker colors, words and a story hint", () => {
    for (const h of [...HOLIDAYS, ...EVENTS, ...LOCAL]) {
      expect(h.colors.length, h.id).toBeGreaterThan(2);
      expect(h.lights.length, h.id).toBe(4);
      expect(h.glow.length, h.id).toBe(3);
      expect(LOGO_HATS[h.hat], h.id).toBeTruthy();
      expect(h.shoes, h.id).toHaveLength(2);
      for (const c of h.shoes) expect(c, h.id).toMatch(/^#[0-9a-f]{6}$/);
      expect(h.words.length, h.id).toBeGreaterThanOrEqual(6);
      expect(h.story, h.id).toBeTruthy();
      for (const b of h.bulbs || []) expect(BULBS[b], h.id + " " + b).toBeTruthy();
    }
  });
});

describe("the learner's country", () => {
  it("is found from the device's time zone", () => {
    expect(countryOfZone("America/La_Paz")).toBe("BO");
    expect(countryOfZone("America/Lima")).toBe("PE");
    expect(countryOfZone("America/El_Salvador")).toBe("SV");
    expect(countryOfZone("America/Argentina/Salta")).toBe("AR");
    expect(countryOfZone("America/Indiana/Indianapolis")).toBe("US");
    expect(countryOfZone("America/Puerto_Rico")).toBe("US");
    expect(countryOfZone("Asia/Tokyo")).toBe(null);
  });
  it("falls back to the region of the device's languages", () => {
    expect(detectCountry("Etc/UTC", ["es-BO", "en-US"])).toBe("BO");
    expect(detectCountry("America/Lima", ["en-US"])).toBe("PE");
    expect(detectCountry("Etc/UTC", ["en", "fr-FR"])).toBe(null);
  });
  it("every country has its national day", () => {
    for (const code of Object.keys(COUNTRIES)) {
      if (code === "US") continue; // the US already has July 4 among the general holidays
      expect(LOCAL.some((h) => h.country === code), code).toBe(true);
    }
  });
});

describe("the country's own holidays", () => {
  const at = (c, y, m, d) => (holidayOn("auto", day(y, m, d), c) || { id: null }).id;
  it("adds the national day of the learner's country only", () => {
    expect(at("BO", 2027, 8, 1)).toBe("bo-independence");
    expect(at("BO", 2027, 8, 7)).toBe("bo-independence");
    expect(at("BO", 2027, 8, 8)).toBe(null);
    expect(at(null, 2027, 8, 1)).toBe(null);
    expect(at("PE", 2027, 8, 1)).toBe(null);
    expect(at("PE", 2027, 7, 25)).toBe("pe-independence");
    expect(at("SV", 2027, 9, 12)).toBe("sv-independence");
    expect(at("MX", 2027, 9, 12)).toBe("mx-independence");
  });
  it("puts the country's holiday ahead of a general one in the same days", () => {
    expect(at("MX", 2027, 10, 28)).toBe("mx-muertos");
    expect(at(null, 2027, 10, 28)).toBe("halloween");
    expect(at("PE", 2027, 6, 22)).toBe("pe-inti");
    expect(at("VE", 2027, 7, 2)).toBe("ve-independence");
  });
  it("keeps the general holidays for everyone", () => {
    expect(at("BO", 2027, 12, 20)).toBe("christmas");
    expect(at("BO", 2027, 10, 15)).toBe("halloween");
  });
  it("finds Carnival 47 days before Easter", () => {
    expect(byId("bo-carnival").day(2027)).toEqual(new Date(2027, 1, 9));
    expect(at("BO", 2027, 2, 5)).toBe("bo-carnival");
    expect(at("PE", 2027, 2, 5)).toBe("valentine");
  });
  it("counts the country's holidays in what comes next", () => {
    expect(nextHoliday(day(2027, 7, 10), "BO").id).toBe("bo-independence");
    expect(nextHoliday(day(2027, 7, 10)).id).not.toBe("bo-independence");
  });
  it("draws the flag hat as a bicorne whose cockade wears the flag's stripes, top stripe the outer ring", () => {
    const svg = hatSvg("flag", byId("bo-independence").flag);
    expect(svg.indexOf("#d52b1e")).toBeLessThan(svg.indexOf("#007934"));
    expect(svg).toContain("#f9e300");
    expect(svg).not.toContain("M6 24L16 1l9 23z"); // not the birthday cone
  });
});

// Daylight saving time: dates are counted in calendar days, so a clock change inside a window moves nothing.
describe("holiday dates across a clock change", () => {
  const inZone = (tz, fn) => { const was = process.env.TZ; process.env.TZ = tz; try { fn(); } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; } };

  it("starts Halloween's look on October 1 in Madrid, so Settings never says it is both now and next", () => {
    inZone("Europe/Madrid", () => {
      const d = new Date(2026, 9, 1, 12);
      expect(holidayOn("auto", d).id).toBe("halloween");
      expect(nextHoliday(d).id).not.toBe("halloween");
    });
  });

  it("puts Carnival on Shrove Tuesday at midnight where clocks move between Carnival and Easter", () => {
    inZone("America/New_York", () => {
      const br = LOCAL.find((h) => h.id === "br-carnival"), at = br.day(2026);
      expect([at.getMonth(), at.getDate(), at.getHours()]).toEqual([1, 17, 0]);
    });
  });

  it("gives a new holiday word each day, even on the day the clocks change", () => {
    inZone("Atlantic/Canary", () => {
      const h = byId("stpatrick");
      const words = [28, 29, 30].map((d) => holidayWord(h, new Date(2026, 2, d, 12)).en);
      expect(new Set(words).size).toBe(3);
    });
  });
});

describe("time zones browsers report for the country", () => {
  it("knows the short ICU names and the newer zones", () => {
    expect(countryOfZone("America/Indianapolis")).toBe("US");
    expect(countryOfZone("America/Louisville")).toBe("US");
    expect(countryOfZone("America/Coyhaique")).toBe("CL");
  });
});

describe("Mariangel's birthday", () => {
  it("dresses the app only on December 21, 2026, ahead of Christmas", () => {
    expect(holidayOn("auto", new Date(2026, 11, 21, 9)).id).toBe("birthday-mariangel");
    expect(holidayOn("auto", new Date(2026, 11, 21, 9)).greet).toBe("Happy 11th birthday, Mariangel!");
    expect(holidayOn("auto", new Date(2026, 11, 20, 9)).id).toBe("christmas");
    expect(holidayOn("auto", new Date(2026, 11, 22, 9)).id).toBe("christmas");
  });
});

describe("the New Year hat", () => {
  it("is a top hat, not the birthday cone, and shows the year that is coming", () => {
    expect(byId("newyear").hat).toBe("newyear");
    expect(hatSvg("newyear")).toContain("<svg");
    expect(comingYear(new Date(2026, 11, 28))).toBe(2027);
    expect(comingYear(new Date(2027, 0, 3))).toBe(2027);
  });
});
