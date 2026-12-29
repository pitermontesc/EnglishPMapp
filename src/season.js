// Holiday looks: the app dresses up for the holiday that is coming. Each holiday of the English-speaking
// year has a window before its day; inside it the page gets the holiday's colors, something falling or
// flying behind the page, a string of lights under the top bar, a hat on the logo and on Ravncito, a
// greeting, a countdown and a few holiday words to learn. With reduced motion nothing falls or flies.

import { localHolidays } from "./countries.js";
import { cleanSpecial, specialHoliday } from "./core/special.js";

// ---------- the calendar ----------
const DAY = 86400000;
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ymd = (y, m, d) => new Date(y, m - 1, d);

// Easter Sunday (Gregorian calendar, the anonymous algorithm).
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(y, month, day);
}
// US Thanksgiving: the fourth Thursday of November.
export function thanksgiving(y) {
  const first = ymd(y, 11, 1).getDay();
  return ymd(y, 11, 1 + ((4 - first + 7) % 7) + 21);
}

// day(y): the holiday's date in year y; from, to: days before and after it when the look is on.
// colors: confetti; lights: the four bulbs; glow: three soft lights in the page background;
// accent: the holiday's color for buttons and marks (none keeps the gold).
// shoes: Ravncito's sneakers, [upper, sole].
export const HOLIDAYS = [
  { id: "newyear", name: "New Year's Day", day: (y) => ymd(y, 1, 1), from: 5, to: 5,
    greet: "Happy New Year!", soon: "A new year is almost here!", fall: "sparkles", hat: "newyear", shoes: ["#2b2935", "#f2c24f"], bulbs: ["star", "sparkle"],
    colors: ["#fbdb87", "#ffffff", "#f8e3a0", "#c9b3ff", "#7fd6ff"], lights: ["#fbdb87", "#ffffff", "#c9b3ff", "#7fd6ff"],
    glow: ["rgba(251, 219, 135, .16)", "rgba(185, 163, 255, .14)", "rgba(127, 214, 255, .1)"],
    accent: { c: "#f2d48a", text: "#f6dc9c", soft: "#2a2416", gold: "linear-gradient(#fff4cc, #d9b45a)" },
    words: [["resolution", "propósito de año nuevo"], ["countdown", "cuenta regresiva"], ["fireworks", "fuegos artificiales"], ["midnight", "medianoche"],
      ["toast", "brindis"], ["fresh start", "nuevo comienzo"], ["goal", "meta"], ["celebrate", "celebrar"]],
    story: "it is New Year: a countdown, fireworks, resolutions or planning the new year at work are welcome" },
  { id: "valentine", name: "Valentine's Day", day: (y) => ymd(y, 2, 14), from: 13, to: 1,
    greet: "Happy Valentine's Day!", soon: "Love is in the air!", fall: "hearts", hat: "hearts", shoes: ["#ff6f9c", "#ffffff"], bulbs: ["heart"],
    colors: ["#ff6f9c", "#ffc2d6", "#ffffff", "#e2504f", "#ff9ec0"], lights: ["#ff6f9c", "#ffffff", "#e2504f", "#ffc2d6"],
    glow: ["rgba(255, 111, 156, .18)", "rgba(226, 80, 79, .12)", "rgba(255, 194, 214, .1)"],
    accent: { c: "#ff8fb3", text: "#ffa8c5", soft: "#331a24", gold: "linear-gradient(#ffd0e0, #ff6f9c)" },
    words: [["sweetheart", "cariño"], ["crush", "amor platónico"], ["date", "cita"], ["card", "tarjeta"],
      ["bouquet", "ramo de flores"], ["friendship", "amistad"], ["chocolate", "chocolate"], ["thoughtful", "atento, considerado"]],
    story: "it is Valentine's Day: friendship, a card, flowers, a dinner or kindness between coworkers are welcome" },
  { id: "stpatrick", name: "St. Patrick's Day", day: (y) => ymd(y, 3, 17), from: 16, to: 1,
    greet: "Happy St. Patrick's Day!", soon: "Wear something green!", fall: "shamrocks", hat: "tophat", shoes: ["#1f8a4c", "#fbdb87"], bulbs: ["shamrock", "coin"],
    colors: ["#3fbf6a", "#8ee6a8", "#ffffff", "#fbdb87", "#1f8a4c"], lights: ["#3fbf6a", "#fbdb87", "#8ee6a8", "#ffffff"],
    glow: ["rgba(63, 191, 106, .18)", "rgba(251, 219, 135, .1)", "rgba(142, 230, 168, .1)"],
    accent: { c: "#6ddc8f", text: "#8ee6a8", soft: "#15291c", gold: "linear-gradient(#c8f7d4, #3fbf6a)" },
    words: [["shamrock", "trébol"], ["luck", "suerte"], ["parade", "desfile"], ["rainbow", "arcoíris"],
      ["pot of gold", "olla de oro"], ["Irish", "irlandés"], ["green", "verde"], ["lucky charm", "amuleto de la suerte"]],
    story: "it is St. Patrick's Day: green clothes, a parade, luck or a rainbow are welcome; no alcohol" },
  { id: "easter", name: "Easter", day: easter, from: 14, to: 1,
    greet: "Happy Easter!", soon: "Spring is here!", fall: "petals", hat: "bunny", shoes: ["#c9b3ff", "#ffb3cf"], bulbs: ["egg", "flower"],
    colors: ["#ffd6e5", "#fff1a8", "#c9f2d9", "#d9ccff", "#ffffff"], lights: ["#ffb3cf", "#fff1a8", "#a8ecc6", "#d3c4ff"],
    glow: ["rgba(255, 179, 207, .14)", "rgba(211, 196, 255, .14)", "rgba(168, 236, 198, .1)"],
    accent: { c: "#c4b0ff", text: "#d3c4ff", soft: "#221d36", gold: "linear-gradient(#fff1a8, #c9b3ff)" },
    words: [["egg hunt", "búsqueda de huevos"], ["bunny", "conejito"], ["basket", "canasta"], ["spring", "primavera"],
      ["blossom", "flor, florecer"], ["pastel", "color pastel"], ["hide", "esconder"], ["chick", "pollito"]],
    story: "it is Easter: spring, an egg hunt in a park, flowers or a family brunch are welcome; no religious content" },
  { id: "july4", name: "Independence Day", day: (y) => ymd(y, 7, 4), from: 14, to: 1,
    greet: "Happy Fourth of July!", soon: "Fireworks are coming!", fall: "stars", hat: "stars", shoes: ["#3b5bdb", "#e2504f"], bulbs: ["star"],
    colors: ["#e2504f", "#ffffff", "#5b8cff", "#ffd6d6", "#a9c9ff"], lights: ["#e2504f", "#ffffff", "#5b8cff", "#ffffff"],
    glow: ["rgba(226, 80, 79, .15)", "rgba(91, 140, 255, .16)", "rgba(255, 255, 255, .06)"],
    accent: { c: "#8db8ff", text: "#a9c9ff", soft: "#172238", gold: "linear-gradient(90deg, #ff8080, #ffffff 50%, #8db8ff)" },
    words: [["fireworks", "fuegos artificiales"], ["barbecue", "parrillada"], ["parade", "desfile"], ["flag", "bandera"],
      ["freedom", "libertad"], ["picnic", "pícnic"], ["holiday", "día festivo"], ["sparkler", "bengala"]],
    story: "it is the Fourth of July: a barbecue, a picnic, fireworks or a long weekend are welcome" },
  { id: "halloween", name: "Halloween", day: (y) => ymd(y, 10, 31), from: 30, to: 1,
    greet: "Happy Halloween!", soon: "Spooky season is here!", fall: "bats", hat: "witch", shoes: ["#ff8a1f", "#6a3fa0"], bulbs: ["pumpkin", "bat"],
    colors: ["#ff8a1f", "#a970ff", "#ffffff", "#7ee081", "#ffb067"], lights: ["#ff8a1f", "#a970ff", "#ffb067", "#c49bff"],
    glow: ["rgba(255, 138, 31, .17)", "rgba(169, 112, 255, .17)", "rgba(126, 224, 129, .07)"],
    accent: { c: "#ff9a3d", text: "#ffb067", soft: "#2d1c0d", gold: "linear-gradient(#ffd08a, #ff7a1a)" },
    words: [["trick or treat", "dulce o truco"], ["costume", "disfraz"], ["pumpkin", "calabaza"], ["haunted", "embrujado"],
      ["spooky", "espeluznante"], ["witch", "bruja"], ["candy", "dulces"], ["scary", "que da miedo"]],
    story: "it is Halloween: costumes, pumpkins, candy or a friendly spooky mystery are welcome; nothing gory" },
  { id: "thanksgiving", name: "Thanksgiving", day: thanksgiving, from: 21, to: 1,
    greet: "Happy Thanksgiving!", soon: "Time to give thanks!", fall: "leaves", hat: "pilgrim", shoes: ["#b5651d", "#f5b041"], bulbs: ["leaf", "acorn"],
    colors: ["#e8762b", "#f5b041", "#c0392b", "#8d5524", "#fbdb87"], lights: ["#f5b041", "#e8762b", "#c0392b", "#fbdb87"],
    glow: ["rgba(232, 118, 43, .17)", "rgba(192, 57, 43, .12)", "rgba(245, 176, 65, .1)"],
    accent: { c: "#f0a65a", text: "#f5b977", soft: "#2b1f12", gold: "linear-gradient(#ffd89a, #d9772b)" },
    words: [["grateful", "agradecido"], ["turkey", "pavo"], ["harvest", "cosecha"], ["leftovers", "sobras"],
      ["pie", "pastel, tarta"], ["gather", "reunirse"], ["autumn", "otoño"], ["feast", "banquete"]],
    story: "it is Thanksgiving: gratitude, a family dinner, autumn leaves or thanking a teammate are welcome" },
  { id: "christmas", name: "Christmas", day: (y) => ymd(y, 12, 25), from: 24, to: 1,
    greet: "Merry Christmas!", soon: "Happy holidays!", fall: "snow", hat: "santa", shoes: ["#e2504f", "#ffffff"],
    colors: ["#e2504f", "#f8e3a0", "#ffffff", "#3fa36b", "#fbdb87"], lights: ["#e2504f", "#f8d77a", "#4cc283", "#7fb2ff"],
    glow: ["rgba(214, 59, 59, .17)", "rgba(126, 146, 178, .16)", "rgba(63, 163, 107, .13)"],
    accent: null,
    words: [["gift", "regalo"], ["snowflake", "copo de nieve"], ["wrapping paper", "papel de regalo"], ["mistletoe", "muérdago"],
      ["chimney", "chimenea"], ["cozy", "acogedor"], ["reindeer", "reno"], ["ornament", "adorno"]],
    story: "it is the holiday season: a winter or end-of-year setting is welcome, such as lights, gifts, a family dinner or a year-end release; no religious content" },
];
// One-off events: a look for exact days (start to end, inclusive), ahead of any holiday in automatic mode.
// Original art only: no studio's logos, names or characters.
export const EVENTS = [
  { id: "premiere", name: "Superhero premiere", start: ymd(2026, 12, 16), end: ymd(2026, 12, 16),
    greet: "Premiere day!", soon: "A big superhero movie opens soon!", fall: "embers", hat: "hood", shoes: ["#2a9a5b", "#c9d3dc"], costume: "villain", bulbs: ["bolt", "core"],
    colors: ["#3ddc84", "#c9d3dc", "#ffffff", "#7cf5b0", "#8a99a8"], lights: ["#3ddc84", "#c9d3dc", "#7cf5b0", "#c9d3dc"],
    glow: ["rgba(61, 220, 132, .2)", "rgba(138, 153, 168, .18)", "rgba(61, 220, 132, .1)"],
    accent: { c: "#4ee28f", text: "#7cf5b0", soft: "#10261a", gold: "linear-gradient(#f2f6f9, #8a99a8)" },
    words: [["premiere", "estreno"], ["villain", "villano"], ["superhero", "superhéroe"], ["armor", "armadura"], ["sequel", "secuela"],
      ["spoiler", "spoiler, revelación del final"], ["doomsday", "día del juicio final"], ["team up", "unir fuerzas"], ["multiverse", "multiverso"], ["box office", "taquilla"]],
    story: "today a big superhero movie opens: buying tickets, a premiere night with friends, avoiding spoilers or a team movie outing are welcome; invent original characters, never real movie characters" },
  // A family birthday, asked for by the learner: only on the day itself.
  { id: "birthday-mariangel", name: "Mariangel's 11th birthday", start: ymd(2026, 12, 21), end: ymd(2026, 12, 21),
    greet: "Happy 11th birthday, Mariangel!", soon: "Mariangel's birthday is coming!", fall: "confetti", hat: "party", shoes: ["#ff6fb5", "#fbdb87"], bulbs: ["balloon", "star"],
    colors: ["#ff6fb5", "#fbdb87", "#7fd6ff", "#b9a3ff", "#7cf5b0", "#ffffff"], lights: ["#ff6fb5", "#fbdb87", "#7fd6ff", "#b9a3ff"],
    glow: ["rgba(255, 111, 181, .18)", "rgba(127, 214, 255, .14)", "rgba(185, 163, 255, .13)"],
    accent: null,
    words: [["birthday", "cumpleaños"], ["cake", "pastel, torta"], ["candles", "velas"], ["make a wish", "pedir un deseo"], ["gift", "regalo"],
      ["balloon", "globo"], ["surprise", "sorpresa"], ["celebrate", "celebrar"], ["eleven years old", "once años"], ["party", "fiesta"]],
    story: "today is Mariangel's eleventh birthday: a birthday party, a cake with eleven candles, balloons, gifts, a surprise, friends and family singing are welcome; warm, cheerful and kid-friendly" },
].map((e) => Object.assign(e, { day: () => e.start, from: 0, to: 0 }));
// The countries' own holidays (countries.js): each has country, its code; flag: the stripes on its hat's cockade.
export const LOCAL = localHolidays(easter);
export const holidaysOf = (country) => (country ? LOCAL.filter((h) => h.country === country) : []);
// The learner's own special dates (core/special.js), set from Settings.
let SPECIAL = [];
export function setSpecialDates(list) { SPECIAL = (list || []).map(cleanSpecial).filter(Boolean).map(specialHoliday); }
export const specialDates = () => SPECIAL;
export const byId = (id) => HOLIDAYS.find((h) => h.id === id) || EVENTS.find((h) => h.id === id) || LOCAL.find((h) => h.id === id) || SPECIAL.find((h) => h.id === id) || null;

// Where a holiday stands on a day: its nearest date and the days left until it (negative once it passed).
function placed(h, date) {
  const t = midnight(date), y = t.getFullYear();
  const near = [y - 1, y, y + 1].map(h.day).reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
  const out = Object.assign({}, h, { at: near, days: Math.round((near - t) / DAY) });
  return h.place ? h.place(out) : out; // a special date's greeting depends on its year (an 11th birthday)
}

// The holiday whose look is on for this setting ("auto", "off" or a holiday's id to preview it), day and
// country (a code from countries.js, or none for the general holidays only), or null.
// When two windows overlap, the country's own holiday wins, then the one still to come, then the nearest.
export function holidayOn(setting, date = new Date(), country = null) {
  if (setting === "off") return null;
  const forced = byId(setting);
  if (forced) return placed(forced, date);
  const t = midnight(date);
  // The learner's own special date on its day comes first, then the one-off events.
  const mine = SPECIAL.map((h) => placed(h, date)).find((h) => h.days === 0);
  if (mine) return mine;
  const ev = EVENTS.find((e) => t >= e.start && t <= e.end);
  if (ev) return Object.assign({}, ev, { at: t, days: 0 });
  const live = [...HOLIDAYS, ...holidaysOf(country), ...SPECIAL].map((h) => placed(h, date)).filter((h) => h.days <= h.from && -h.days <= h.to);
  if (!live.length) return null;
  // The learner's own special date wins on its day; the days before, it counts like any other coming holiday.
  const rank = (h) => (h.special && h.days === 0 ? -1 : (h.country ? 0 : 10000) + (h.days >= 0 ? h.days : 1000 - h.days));
  return live.reduce((a, b) => (rank(b) < rank(a) ? b : a));
}

// The next holiday whose look has not started yet, with the day its look starts.
export function nextHoliday(date = new Date(), country = null) {
  const t = midnight(date), y = t.getFullYear();
  let best = null;
  for (const h of [...HOLIDAYS, ...holidaysOf(country), ...SPECIAL]) for (const yy of [y, y + 1]) {
    const at = h.day(yy), starts = new Date(at.getFullYear(), at.getMonth(), at.getDate() - h.from); // calendar days, so a DST change never shifts it
    if (starts > t && (!best || starts < best.starts)) { best = Object.assign({}, h, { at, starts, days: Math.round((at - t) / DAY) }); if (h.place) best = h.place(best); }
  }
  return best;
}

// "in 9 days", "tomorrow", "today".
export function countdown(h) {
  if (!h || h.days < 0) return "";
  return h.days === 0 ? "today" : h.days === 1 ? "tomorrow" : "in " + h.days + " days";
}
// What Ravncito says: the greeting on the day and the day after, the "coming soon" line before.
export function holidayGreeting(h) {
  if (!h) return "";
  return h.days <= 0 ? h.greet : h.soon;
}
// The holiday word of the day: one of the holiday's words, a different one each day.
export function holidayWord(h, date = new Date()) {
  if (!h) return null;
  const t = midnight(date), n = Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY); // a calendar-day count, the same in every time zone
  const [en, es] = h.words[((n % h.words.length) + h.words.length) % h.words.length];
  return { en, es };
}

// ---------- the look on the page ----------
// Read live, so turning on reduced motion while the app is open stops what falls at once.
const MOTION = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const reduced = () => !!(MOTION && MOTION.matches);
if (MOTION && MOTION.addEventListener) MOTION.addEventListener("change", () => { if (cur) applyHoliday(cur); });
let cur = null, falling = null, lights = null;

export function currentHoliday() { return cur; }
export function holidayColors() { return cur ? cur.colors : null; }

export function applyHoliday(h) {
  cur = h || null;
  const root = document.documentElement;
  if (lights) { lights.remove(); lights = null; }
  stopFalling();
  if (!cur) { root.removeAttribute("data-holiday"); for (const k of ACCENT_VARS) root.style.removeProperty(k); return; }
  root.setAttribute("data-holiday", cur.id);
  const a = cur.accent, set = (k, v) => (v ? root.style.setProperty(k, v) : root.style.removeProperty(k));
  set("--accent", a && a.c); set("--accent-text", a && a.text); set("--accent-soft", a && a.soft); set("--gold", a && a.gold);
  cur.glow.forEach((g, i) => root.style.setProperty("--hg" + (i + 1), g));
  root.style.setProperty("--hol-hat", hatUrl(cur.hat, cur.flag));
  addLights(cur.lights, cur.bulbs);
  if (!reduced()) startFalling(cur.fall, cur.fallColors || (cur.fall === "confetti" ? cur.colors : null));
}
const ACCENT_VARS = ["--accent", "--accent-text", "--accent-soft", "--gold", "--hg1", "--hg2", "--hg3", "--hol-hat"];

// ---------- lights under the top bar ----------
// Christmas keeps classic bulbs; the other holidays hang their own shapes (24 x 24 SVG paths,
// filled with the light's color; holes are cut with the even-odd rule).
export const BULBS = {
  star: "M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z",
  balloon: "M12 1.5c3.9 0 7 3.1 7 7.3 0 4.2-3.3 7.7-6 8.5l1.1 2.2H9.9l1.1-2.2C8.3 16.5 5 13 5 8.8 5 4.6 8.1 1.5 12 1.5zM11.3 20h1.4v2.5h-1.4z",
  sparkle: "M12 1c.7 5.4 2.6 8.3 10 11-7.4 2.7-9.3 5.6-10 11-.7-5.4-2.6-8.3-10-11 7.4-2.7 9.3-5.6 10-11z",
  heart: "M12 21C5 16 2 12.5 2 8.5 2 5.4 4.4 3 7.4 3c1.9 0 3.5 1 4.6 2.6C13.1 4 14.7 3 16.6 3 19.6 3 22 5.4 22 8.5c0 4-3 7.5-10 12.5z",
  shamrock: "M12 2.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM7 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm10 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM11.2 12h1.6l1.4 10h-1.6l-.6-4.4-.6 4.4H9.8z",
  coin: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
  egg: "M12 2C8 2 5 9 5 14a7 7 0 0 0 14 0c0-5-3-12-7-12zM5.6 11.5c2.2 1.2 4.4-.8 6.4 0s4.2 1.2 6.4 0l.3 1.6c-2.2 1.2-4.5.8-6.7 0s-4.2 1.2-6.6 0z",
  flower: "M12 2a3.2 3.2 0 0 1 3 4.4A3.2 3.2 0 1 1 17.6 12 3.2 3.2 0 1 1 15 17.6a3.2 3.2 0 1 1-6 0A3.2 3.2 0 1 1 6.4 12 3.2 3.2 0 1 1 9 6.4 3.2 3.2 0 0 1 12 2zm0 7.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z",
  pumpkin: "M12 6c-1-.2-2-.1-2.9.3C7.8 5.4 5.6 5.6 4.3 7 2.4 9 2.2 14.5 4.4 18c1.3 2 3.4 2.6 5.2 1.9.8.4 1.6.6 2.4.6s1.6-.2 2.4-.6c1.8.7 3.9.1 5.2-1.9 2.2-3.5 2-9-.1-11-1.3-1.4-3.5-1.6-4.8-.7C14 5.9 13 5.8 12 6zM7.5 10.6l2.1 2.6H5.4zm9 0l2.1 2.6h-4.2zM6.6 15.2c1.6 1.6 3.4 2.3 5.4 2.3s3.8-.7 5.4-2.3l-1.8.3-.9 1.1-1.2-1-1.5 1-1.5-1-1.2 1-.9-1.1zM11 1.8h2.6v1.6h-1.1v2.3H11z",
  bat: "M12 8.4c.5-.9 1-1.3 1.4-1.5l.3 1.3c.9-.4 1.9-.1 2.5.8 1.2-1.6 3.7-2.4 5.8-1.5-1.4.8-2.1 2.3-2.1 3.9-1.2-.6-2.7-.2-3.3 1-.9-.6-2.1-.4-2.7.5L12 15.2l-1.9-2.3c-.6-.9-1.8-1.1-2.7-.5-.6-1.2-2.1-1.6-3.3-1 0-1.6-.7-3.1-2.1-3.9 2.1-.9 4.6-.1 5.8 1.5.6-.9 1.6-1.2 2.5-.8l.3-1.3c.4.2.9.6 1.4 1.5z",
  leaf: "M12 1.5l1.8 3.8 2.9-1-.8 4 3.9 1-3 2.8 1.2 3-3.9-.9-1.1 2.9h-2l-1.1-2.9-3.9.9 1.2-3-3-2.8 3.9-1-.8-4 2.9 1zM11.3 16h1.4v6.5h-1.4z",
  acorn: "M5 9c0-3 3-5 7-5s7 2 7 5zm6.2-7.5h1.6V4h-1.6zM6 10h12c0 6-3 10.5-6 12-3-1.5-6-6-6-12z",
  bolt: "M13.5 1.5L4 14h6.5L9.5 22.5 20 9.5h-6.6z",
  pennant: "M3 2h18l-9 20z",
  sun: "M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM10.6 1h2.8L12 5zM10.6 23h2.8L12 19zM1 10.6v2.8L5 12zM23 10.6v2.8L19 12zM3.6 5.6l2-2 2.2 4.2zM18.4 3.6l2 2-4.2 2.2zM20.4 18.4l-2 2-2.2-4.2zM5.6 20.4l-2-2 4.2-2.2z",
  core: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 2.6a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8zm0 2.4a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
};
function addLights(colors, shapes) {
  const bar = document.querySelector(".topbar"); if (!bar) return;
  lights = document.createElement("div");
  lights.className = "hol-lights"; lights.setAttribute("aria-hidden", "true");
  colors.forEach((c, i) => lights.style.setProperty("--l" + (i + 1), c));
  // Enough bulbs for the widest window this screen allows (about 31 px each); the rest is clipped.
  const n = Math.max(64, Math.ceil(((typeof screen !== "undefined" && screen.width) || 0) / 31) + 2);
  for (let i = 0; i < n; i++) {
    const b = document.createElement("i");
    b.style.setProperty("--d", ((i * 7) % 11) / 4 + "s");
    const shape = shapes && shapes[i % shapes.length];
    if (shape && BULBS[shape]) {
      b.className = "shape"; b.dataset.shape = shape;
      b.innerHTML = '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="' + BULBS[shape] + '"/></svg>';
    }
    lights.appendChild(b);
  }
  bar.appendChild(lights);
}

// ---------- what falls (or flies) behind the page ----------
const TAU = Math.PI * 2;
const SHAPES = {
  snow: { n: [28, 90, 22000], color: () => "#ffffff", size: [0.8, 3], speed: [14, 40], alpha: [0.25, 0.7],
    draw(c, r) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); } },
  sparkles: { n: [24, 70, 26000], color: (i) => ["#fbdb87", "#ffffff", "#f8e3a0", "#c9b3ff"][i % 4], size: [1.5, 4.5], speed: [10, 26], alpha: [0.35, 0.9], twinkle: true,
    draw(c, r) { c.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8, d = k % 2 ? r * 0.28 : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.closePath(); c.fill(); } },
  hearts: { n: [12, 34, 42000], color: (i) => ["#ff6f9c", "#ffc2d6", "#e2504f", "#ff9ec0"][i % 4], size: [5, 10], speed: [12, 28], alpha: [0.25, 0.6], spin: 0.4,
    draw(c, r) { c.beginPath(); c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.6, -r * 1.2, 0, -r * 0.4); c.bezierCurveTo(r * 0.6, -r * 1.2, r * 1.4, -r * 0.1, 0, r * 0.9); c.fill(); } },
  shamrocks: { n: [12, 32, 42000], color: (i) => ["#3fbf6a", "#8ee6a8", "#2ea85a"][i % 3], size: [5, 9], speed: [14, 30], alpha: [0.3, 0.6], spin: 1,
    draw(c, r) { for (let k = 0; k < 3; k++) { c.save(); c.rotate((k * TAU) / 3); c.beginPath(); c.arc(-r * 0.32, -r * 0.62, r * 0.42, 0, TAU); c.arc(r * 0.32, -r * 0.62, r * 0.42, 0, TAU); c.fill(); c.restore(); }
      c.fillRect(-r * 0.08, 0, r * 0.16, r * 1.1); } },
  petals: { n: [16, 44, 34000], color: (i) => ["#ffd6e5", "#fff1a8", "#c9f2d9", "#d9ccff"][i % 4], size: [3, 6], speed: [12, 26], alpha: [0.35, 0.7], spin: 1.6,
    draw(c, r) { c.beginPath(); c.ellipse(0, 0, r, r * 0.55, 0, 0, TAU); c.fill(); } },
  stars: { n: [16, 46, 34000], color: (i) => ["#e2504f", "#ffffff", "#5b8cff"][i % 3], size: [3, 6.5], speed: [10, 22], alpha: [0.35, 0.8], twinkle: true, spin: 0.5,
    draw(c, r) { c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * TAU) / 10, d = k % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.closePath(); c.fill(); } },
  leaves: { n: [12, 32, 42000], color: (i) => ["#e8762b", "#f5b041", "#c0392b", "#a0612b"][i % 4], size: [6, 11], speed: [16, 34], alpha: [0.3, 0.6], spin: 1.4,
    draw(c, r) { c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.9, -r * 0.4, r * 0.55, r * 0.35); c.quadraticCurveTo(r * 0.2, r * 0.5, 0, r * 0.75);
      c.quadraticCurveTo(-r * 0.2, r * 0.5, -r * 0.55, r * 0.35); c.quadraticCurveTo(-r * 0.9, -r * 0.4, 0, -r); c.fill(); c.fillRect(-r * 0.05, r * 0.6, r * 0.1, r * 0.5); } },
  // Paper confetti in the holiday's own colors (passed to startFalling), tumbling as it falls.
  confetti: { n: [18, 54, 30000], color: (i) => ["#fbdb87", "#ffffff", "#7fd6ff", "#ff6f9c"][i % 4], size: [3, 6], speed: [16, 34], alpha: [0.4, 0.8], spin: 2.4,
    draw(c, r, ph) { c.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(ph * 3))); c.fillRect(-r * 0.5, -r, r, r * 2); } },
  // Glowing sparks of energy that rise instead of falling.
  embers: { n: [22, 64, 26000], color: (i) => ["#3ddc84", "#7cf5b0", "#c9d3dc", "#ffffff"][i % 4], size: [1.2, 3.4], speed: [18, 46], alpha: [0.35, 0.85], twinkle: true, rise: true,
    draw(c, r) { c.shadowColor = "#3ddc84"; c.shadowBlur = r * 4; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); } },
  // Bats fly across instead of falling, flapping their wings.
  bats: { n: [5, 12, 110000], color: (i) => ["#5a3f86", "#6b4a9e", "#4a3570"][i % 3], size: [7, 13], speed: [26, 52], alpha: [0.55, 0.85], fly: true,
    draw(c, r, ph) { const f = Math.sin(ph * 9) * 0.55; c.beginPath(); c.moveTo(0, 0);
      c.quadraticCurveTo(-r * 0.6, -r * (0.2 + f), -r * 1.6, -r * f); c.quadraticCurveTo(-r * 1.1, r * 0.1, -r * 0.9, r * 0.35); c.quadraticCurveTo(-r * 0.5, r * 0.1, 0, r * 0.45);
      c.quadraticCurveTo(r * 0.5, r * 0.1, r * 0.9, r * 0.35); c.quadraticCurveTo(r * 1.1, r * 0.1, r * 1.6, -r * f); c.quadraticCurveTo(r * 0.6, -r * (0.2 + f), 0, 0); c.fill();
      c.beginPath(); c.arc(0, -r * 0.05, r * 0.3, 0, TAU); c.fill(); } },
};

// colors: what falls takes these instead of the shape's own colors.
function startFalling(kind, colors) {
  const S = SHAPES[kind]; if (!S) return;
  const cv = document.createElement("canvas");
  cv.className = "hol-fall"; cv.dataset.kind = kind; cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  const c = cv.getContext("2d");
  if (!c) { cv.remove(); return; }
  const rnd = (a, b) => a + Math.random() * (b - a);
  let w = 0, h = 0, dpr = 1, bits = [], raf = 0, last = 0, made = 0;
  const make = (fresh) => {
    const b = { i: made++, r: rnd(S.size[0], S.size[1]), v: rnd(S.speed[0], S.speed[1]), ph: Math.random() * TAU, a: rnd(S.alpha[0], S.alpha[1]),
      rot: Math.random() * TAU, vr: (Math.random() - 0.5) * (S.spin || 0) * 2, dir: Math.random() < 0.5 ? -1 : 1 };
    if (S.fly) { b.x = fresh ? (b.dir > 0 ? -30 : w + 30) : Math.random() * w; b.y = rnd(h * 0.05, h * 0.75); }
    else { b.x = Math.random() * w; b.y = fresh ? (S.rise ? h + 12 : -12) : Math.random() * h; }
    b.c = colors && colors.length ? colors[b.i % colors.length] : S.color(b.i);
    return b;
  };
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + "px"; cv.style.height = h + "px";
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [lo, hi, per] = S.n, n = Math.round(Math.min(hi, Math.max(lo, (w * h) / per)));
    while (bits.length < n) bits.push(make(false));
    bits.length = n;
  };
  const frame = (ts) => {
    raf = 0;
    if (document.hidden) return;
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0); last = ts;
    if (Math.min(2, devicePixelRatio || 1) !== dpr) size(); // moved to a screen with another pixel density: no resize event fires
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    for (let k = 0; k < bits.length; k++) {
      let b = bits[k];
      b.ph += dt * 0.8; b.rot += b.vr * dt;
      let x;
      if (S.fly) { b.x += b.dir * b.v * dt; x = b.x; b.y += Math.sin(b.ph * 2) * 10 * dt; if (b.x < -40 || b.x > w + 40) b = bits[k] = make(true); }
      else if (S.rise) { b.y -= b.v * dt; x = b.x + Math.sin(b.ph) * 16; if (b.y < -14) b = bits[k] = make(true); }
      else { b.y += b.v * dt; x = b.x + Math.sin(b.ph) * 12; if (b.y > h + 14) b = bits[k] = make(true); }
      c.save(); c.translate(x, b.y); c.rotate(S.fly ? Math.sin(b.ph * 2) * 0.15 : b.rot);
      c.globalAlpha = S.twinkle ? b.a * (0.55 + 0.45 * Math.sin(b.ph * 4)) : b.a; c.fillStyle = b.c;
      S.draw(c, b.r, b.ph); c.restore();
    }
    raf = requestAnimationFrame(frame);
  };
  const resume = () => { if (!document.hidden && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  size();
  addEventListener("resize", size);
  document.addEventListener("visibilitychange", resume);
  resume();
  falling = { stop: () => { cancelAnimationFrame(raf); removeEventListener("resize", size); document.removeEventListener("visibilitychange", resume); cv.remove(); } };
}
function stopFalling() { if (falling) { falling.stop(); falling = null; } }

// ---------- Ravncito's hat ----------
// base: the crown of his head on screen; up: unit vector pointing out of his head; back: +1 or -1,
// the side the tip flops to (behind him); s: size in pixels; paint: the flag's stripes for the "flag" hat's cockade.
export function drawHat(ctx, kind, [bx, by], [ux, uy], back, s, paint) {
  const draw = HATS[kind]; if (!draw) return;
  ctx.save();
  ctx.translate(bx, by); ctx.rotate(Math.atan2(ux, -uy));
  ctx.lineJoin = "round"; ctx.lineWidth = 1.6; ctx.strokeStyle = "#1a0d0d";
  draw(ctx, back, s, paint);
  ctx.restore();
}
// The year on the New Year hat: next year in December, this year in January.
export const comingYear = (d = new Date()) => d.getFullYear() + (d.getMonth() === 11 ? 1 : 0);
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
const heart = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.6, y - r * 1.2, x, y - r * 0.4); ctx.bezierCurveTo(x + r * 0.6, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); };
const star = (ctx, x, y, r) => { ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * TAU) / 10, d = k % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } ctx.closePath(); };
const HATS = {
  santa(ctx, back, s) {
    ctx.fillStyle = "#d63b3b";
    ctx.beginPath();
    ctx.moveTo(-0.55 * s, 0.05 * s);
    ctx.quadraticCurveTo(-0.35 * s, -0.75 * s, back * 0.35 * s, -0.95 * s);
    ctx.quadraticCurveTo(back * 0.75 * s, -0.9 * s, back * 0.95 * s, -0.45 * s);
    ctx.quadraticCurveTo(back * 0.45 * s, -0.7 * s, 0.55 * s, 0.05 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.beginPath();
    ctx.moveTo(back * 0.1 * s, -0.05 * s);
    ctx.quadraticCurveTo(back * 0.35 * s, -0.6 * s, back * 0.9 * s, -0.48 * s);
    ctx.quadraticCurveTo(back * 0.45 * s, -0.55 * s, back * 0.5 * s, 0.02 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f6f2ea";
    rr(ctx, -0.68 * s, -0.12 * s, 1.36 * s, 0.32 * s, 0.16 * s); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(back * 0.98 * s, -0.42 * s, 0.17 * s, 0, TAU); ctx.fill(); ctx.stroke();
  },
  witch(ctx, back, s) {
    ctx.fillStyle = "#2a1840";
    ctx.beginPath(); ctx.ellipse(0, 0.06 * s, 0.95 * s, 0.2 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.5 * s, 0.02 * s);
    ctx.quadraticCurveTo(-0.3 * s, -0.7 * s, back * 0.2 * s, -1.05 * s);
    ctx.quadraticCurveTo(back * 0.55 * s, -1.2 * s, back * 0.75 * s, -1.0 * s);
    ctx.quadraticCurveTo(back * 0.35 * s, -0.75 * s, 0.5 * s, 0.02 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ff8a1f"; rr(ctx, -0.48 * s, -0.17 * s, 0.96 * s, 0.17 * s, 0.04 * s); ctx.fill();
    ctx.fillStyle = "#ffd08a"; rr(ctx, -0.12 * s, -0.2 * s, 0.24 * s, 0.23 * s, 0.04 * s); ctx.fill(); ctx.stroke();
  },
  party(ctx, back, s) {
    ctx.fillStyle = "#b9a3ff";
    ctx.beginPath(); ctx.moveTo(-0.45 * s, 0.08 * s); ctx.lineTo(back * 0.12 * s, -1.0 * s); ctx.lineTo(0.45 * s, 0.08 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = "#fbdb87"; ctx.lineWidth = 0.14 * s;
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-s, -0.15 * s - k * 0.28 * s); ctx.lineTo(s, 0.15 * s - k * 0.28 * s); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = "#fbdb87"; star(ctx, back * 0.12 * s, -1.05 * s, 0.2 * s); ctx.fill(); ctx.stroke();
  },
  // New Year's Eve: a shiny black top hat, tipped to one side, with a gold band that shows the year that is
  // coming and two sparkles. Not the party cone, which is for birthdays.
  newyear(ctx, back, s) {
    ctx.rotate(-0.16 * back);
    ctx.fillStyle = "#1d1b26";
    ctx.beginPath(); ctx.ellipse(0, 0.04 * s, 0.82 * s, 0.16 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
    rr(ctx, -0.44 * s, -0.86 * s, 0.88 * s, 0.9 * s, 0.07 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.16)"; rr(ctx, -0.34 * s, -0.8 * s, 0.12 * s, 0.5 * s, 0.06 * s); ctx.fill();
    ctx.fillStyle = "#fbdb87"; ctx.fillRect(-0.44 * s, -0.36 * s, 0.88 * s, 0.3 * s);
    ctx.beginPath(); ctx.rect(-0.44 * s, -0.36 * s, 0.88 * s, 0.3 * s); ctx.stroke();
    ctx.fillStyle = "#1d1b26"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `800 ${(0.25 * s).toFixed(1)}px Inter, system-ui, sans-serif`;
    ctx.fillText(String(comingYear()), 0, -0.205 * s);
    ctx.fillStyle = "#fbdb87"; star(ctx, back * 0.62 * s, -0.95 * s, 0.17 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c9b3ff"; star(ctx, -back * 0.66 * s, -0.62 * s, 0.11 * s); ctx.fill(); ctx.stroke();
  },
  hearts(ctx, back, s) {
    ctx.strokeStyle = "#1a0d0d"; ctx.lineWidth = 0.06 * s;
    ctx.beginPath(); ctx.moveTo(-0.25 * s, 0.05 * s); ctx.quadraticCurveTo(-0.45 * s, -0.4 * s, -0.4 * s, -0.7 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.25 * s, 0.05 * s); ctx.quadraticCurveTo(0.45 * s, -0.4 * s, 0.42 * s, -0.7 * s); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.fillStyle = "#ff6f9c";
    heart(ctx, -0.4 * s, -0.82 * s, 0.22 * s); ctx.fill(); ctx.stroke();
    heart(ctx, 0.42 * s, -0.82 * s, 0.22 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#e2504f"; rr(ctx, -0.5 * s, -0.04 * s, 1.0 * s, 0.16 * s, 0.08 * s); ctx.fill(); ctx.stroke();
  },
  tophat(ctx, back, s) {
    ctx.fillStyle = "#1f8a4c";
    ctx.beginPath(); ctx.ellipse(0, 0.04 * s, 0.8 * s, 0.16 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
    rr(ctx, -0.45 * s, -0.85 * s, 0.9 * s, 0.9 * s, 0.06 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#14301f"; ctx.fillRect(-0.45 * s, -0.25 * s, 0.9 * s, 0.2 * s);
    ctx.fillStyle = "#fbdb87"; rr(ctx, -0.13 * s, -0.28 * s, 0.26 * s, 0.26 * s, 0.03 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#8ee6a8";
    for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(0.3 * s * back, -0.55 * s); ctx.rotate((k * TAU) / 3); ctx.beginPath(); ctx.arc(0, -0.1 * s, 0.09 * s, 0, TAU); ctx.fill(); ctx.restore(); }
  },
  bunny(ctx, back, s) {
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(side * 0.25 * s, 0); ctx.rotate(side * 0.18);
      ctx.fillStyle = "#f6f2ea"; ctx.beginPath(); ctx.ellipse(0, -0.55 * s, 0.17 * s, 0.55 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#ffb3cf"; ctx.beginPath(); ctx.ellipse(0, -0.55 * s, 0.08 * s, 0.4 * s, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#c9b3ff"; rr(ctx, -0.5 * s, -0.06 * s, 1.0 * s, 0.17 * s, 0.08 * s); ctx.fill(); ctx.stroke();
  },
  stars(ctx, back, s) {
    ctx.fillStyle = "#f6f2ea";
    ctx.beginPath(); ctx.ellipse(0, 0.04 * s, 0.78 * s, 0.15 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
    rr(ctx, -0.42 * s, -0.85 * s, 0.84 * s, 0.9 * s, 0.06 * s); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = "#e2504f"; for (let k = 0; k < 3; k++) ctx.fillRect(-0.42 * s + k * 0.3 * s, -0.85 * s, 0.14 * s, 0.9 * s);
    ctx.fillStyle = "#3b5bdb"; ctx.fillRect(-0.42 * s, -0.3 * s, 0.84 * s, 0.24 * s);
    ctx.restore();
    ctx.beginPath(); ctx.rect(-0.42 * s, -0.85 * s, 0.84 * s, 0.9 * s); ctx.stroke();
    ctx.fillStyle = "#ffffff"; star(ctx, 0, -0.18 * s, 0.1 * s); ctx.fill();
  },
  // A hero's green hood with a steel clasp.
  hood(ctx, back, s) {
    ctx.fillStyle = "#1f7a47";
    ctx.beginPath();
    ctx.moveTo(-0.85 * s, 0.6 * s);
    ctx.quadraticCurveTo(-0.95 * s, -0.7 * s, back * 0.15 * s, -0.9 * s);
    ctx.quadraticCurveTo(0.95 * s, -0.7 * s, 0.85 * s, 0.6 * s);
    ctx.quadraticCurveTo(0.55 * s, 0.08 * s, 0, 0.02 * s);
    ctx.quadraticCurveTo(-0.55 * s, 0.08 * s, -0.85 * s, 0.6 * s);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath(); ctx.moveTo(back * 0.1 * s, -0.7 * s); ctx.quadraticCurveTo(back * 0.75 * s, -0.5 * s, back * 0.72 * s, 0.3 * s); ctx.quadraticCurveTo(back * 0.45 * s, 0.05 * s, back * 0.2 * s, 0.03 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c9d3dc"; ctx.beginPath(); ctx.arc(0, 0.02 * s, 0.11 * s, 0, TAU); ctx.fill(); ctx.stroke();
  },
  // A national day: the bicorne of the independence heroes, navy with gold edging, and a cockade in the
  // flag's colors (top stripe the outer ring). Not the party cone, which is for birthdays.
  flag(ctx, back, s, paint = ["#ffffff"]) {
    const body = (k) => {
      ctx.beginPath();
      ctx.moveTo(-0.98 * s, -0.16 * s * k);
      ctx.bezierCurveTo(-0.72 * s * k, -0.7 * s * k, -0.36 * s * k, -0.88 * s * k, 0, -0.88 * s * k);
      ctx.bezierCurveTo(0.36 * s * k, -0.88 * s * k, 0.72 * s * k, -0.7 * s * k, 0.98 * s, -0.16 * s * k);
      ctx.quadraticCurveTo(0, 0.34 * s, -0.98 * s, -0.16 * s * k);
      ctx.closePath();
    };
    ctx.fillStyle = "#1f2a44"; body(1); ctx.fill();
    ctx.save(); body(1); ctx.clip();
    ctx.strokeStyle = "#fbdb87"; ctx.lineWidth = 0.09 * s;
    ctx.beginPath(); ctx.moveTo(-0.9 * s, -0.12 * s);
    ctx.bezierCurveTo(-0.66 * s, -0.6 * s, -0.33 * s, -0.76 * s, 0, -0.76 * s);
    ctx.bezierCurveTo(0.33 * s, -0.76 * s, 0.66 * s, -0.6 * s, 0.9 * s, -0.12 * s); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.ellipse(back * 0.42 * s, -0.42 * s, 0.22 * s, 0.1 * s, back * 0.5, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "#1a0d0d"; ctx.lineWidth = 1.6; body(1); ctx.stroke();
    ctx.fillStyle = "#fbdb87"; rr(ctx, -0.07 * s, -0.8 * s, 0.14 * s, 0.4 * s, 0.04 * s); ctx.fill(); ctx.stroke();
    const cy = -0.36 * s, R = 0.34 * s;
    ctx.fillStyle = paint[0]; ctx.beginPath();
    for (let k = 0; k < 24; k++) { const a = (k * TAU) / 24, d = (k % 2 ? 0.9 : 1) * R; ctx.lineTo(Math.cos(a) * d, cy + Math.sin(a) * d); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    paint.slice(1).forEach((c, k) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, cy, R * 0.88 * (paint.length - 1 - k) / paint.length, 0, TAU); ctx.fill(); });
    ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, cy, R * 0.88 * (paint.length - 1) / paint.length, 0, TAU); ctx.stroke();
  },
  // A crown of marigolds for the Day of the Dead.
  marigold(ctx, back, s) {
    ctx.fillStyle = "#3a7d44"; rr(ctx, -0.55 * s, -0.08 * s, 1.1 * s, 0.16 * s, 0.08 * s); ctx.fill(); ctx.stroke();
    [[-0.42, -0.2, 0.2, "#ff9f1c"], [0.42, -0.2, 0.2, "#ff9f1c"], [-0.2, -0.32, 0.22, "#ffbf3f"], [0.2, -0.32, 0.22, "#ffbf3f"], [0, -0.42, 0.25, "#ff7a00"]].forEach(([x, y, r, c]) => {
      ctx.fillStyle = c; ctx.beginPath();
      for (let k = 0; k < 16; k++) { const a = (k * TAU) / 16, d = (k % 2 ? 0.78 : 1) * r * s; ctx.lineTo(x * s + Math.cos(a) * d, y * s + Math.sin(a) * d); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(160, 60, 0, .55)"; ctx.beginPath(); ctx.arc(x * s, y * s, r * 0.35 * s, 0, TAU); ctx.fill();
    });
  },
  // A carnival headband with three tall feathers and a gem.
  carnival(ctx, back, s) {
    [[-0.28, -0.22, "#33d6c4"], [0.28, 0.22, "#9b6bff"], [0, 0, "#ff4fa3"]].forEach(([x, rot, c]) => {
      ctx.save(); ctx.translate(x * s, -0.05 * s); ctx.rotate(rot);
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, -0.5 * s, 0.17 * s, 0.5 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 0.04 * s; ctx.beginPath(); ctx.moveTo(0, -0.05 * s); ctx.lineTo(0, -0.9 * s); ctx.stroke();
      ctx.restore();
    });
    ctx.fillStyle = "#ffd23f"; rr(ctx, -0.55 * s, -0.08 * s, 1.1 * s, 0.17 * s, 0.08 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ff4fa3"; ctx.beginPath(); ctx.moveTo(0, -0.16 * s); ctx.lineTo(0.12 * s, 0); ctx.lineTo(0, 0.16 * s); ctx.lineTo(-0.12 * s, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  },
  // A golden sun crown for Inti Raymi.
  sun(ctx, back, s) {
    ctx.fillStyle = "#ffb627";
    ctx.beginPath();
    for (let k = 0; k < 24; k++) { const a = Math.PI + (k * Math.PI) / 23, d = (k % 2 ? 0.55 : 0.9) * s; ctx.lineTo(Math.cos(a) * d, -0.1 * s + Math.sin(a) * d); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.arc(0, -0.32 * s, 0.3 * s, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#d91023"; rr(ctx, -0.6 * s, -0.1 * s, 1.2 * s, 0.18 * s, 0.08 * s); ctx.fill(); ctx.stroke();
  },
  pilgrim(ctx, back, s) {
    ctx.fillStyle = "#2b2420";
    ctx.beginPath(); ctx.ellipse(0, 0.04 * s, 0.85 * s, 0.17 * s, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.45 * s, 0.02 * s); ctx.lineTo(-0.36 * s, -0.75 * s); ctx.lineTo(0.36 * s, -0.75 * s); ctx.lineTo(0.45 * s, 0.02 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#4a3426"; ctx.fillRect(-0.43 * s, -0.24 * s, 0.86 * s, 0.18 * s);
    ctx.strokeStyle = "#f5b041"; ctx.lineWidth = 0.06 * s; ctx.strokeRect(-0.12 * s, -0.27 * s, 0.24 * s, 0.24 * s);
  },
};

// ---------- Ravncito's costumes ----------
// A whole outfit instead of a hat, drawn in the puppet's sprite space (256 x 292, beak to the right):
// back() before the puppet (a cape behind him), front(ctx, pose, t) between his head and his front
// wing (hood and visor follow his head; the clasp sits on his chest). Original design.
const HEAD_PIVOT = [150, 100];
export const COSTUMES = {
  villain: {
    back(ctx) {
      // A long cape falling behind his back, flaring past his tail.
      const g = ctx.createLinearGradient(0, 90, 0, 255);
      g.addColorStop(0, "#1f7a47"); g.addColorStop(1, "#0f4428");
      ctx.fillStyle = g; ctx.strokeStyle = "#0a2416"; ctx.lineWidth = 5; ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(110, 86);
      ctx.bezierCurveTo(40, 96, 0, 170, -40, 252);
      ctx.quadraticCurveTo(-14, 244, 8, 254); ctx.quadraticCurveTo(34, 242, 58, 254); ctx.quadraticCurveTo(86, 242, 116, 252);
      ctx.bezierCurveTo(150, 190, 190, 130, 196, 102);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,.28)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(70, 116); ctx.quadraticCurveTo(30, 180, 2, 248); ctx.moveTo(110, 126); ctx.quadraticCurveTo(80, 190, 58, 248); ctx.stroke();
    },
    front(ctx, p, t = 0) {
      ctx.save();
      ctx.translate(p.headX || 0, p.headY || 0);
      if (p.head) { ctx.translate(HEAD_PIVOT[0], HEAD_PIVOT[1]); ctx.rotate(p.head); ctx.translate(-HEAD_PIVOT[0], -HEAD_PIVOT[1]); }
      ctx.lineJoin = "round"; ctx.strokeStyle = "#0a2416"; ctx.lineWidth = 5;
      // Hood over the top and back of his head, open at the face.
      const g = ctx.createLinearGradient(60, -10, 170, 110);
      g.addColorStop(0, "#2a9a5b"); g.addColorStop(1, "#145a34");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(176, 17);
      ctx.bezierCurveTo(165, -6, 110, -16, 80, 6);
      ctx.bezierCurveTo(52, 28, 50, 80, 62, 116);
      ctx.lineTo(104, 120);
      ctx.bezierCurveTo(94, 96, 88, 66, 98, 42);
      ctx.bezierCurveTo(108, 22, 140, 10, 176, 17);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(0,0,0,.3)"; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(100, 40); ctx.bezierCurveTo(90, 64, 94, 96, 102, 116); ctx.stroke();
      // Steel visor across his eyes, with one glowing green slit.
      const m = ctx.createLinearGradient(0, 26, 0, 68);
      m.addColorStop(0, "#f2f6f9"); m.addColorStop(0.5, "#b7c3ce"); m.addColorStop(1, "#6f7d8b");
      ctx.fillStyle = m; ctx.strokeStyle = "#1a1d22"; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(100, 32); ctx.quadraticCurveTo(136, 20, 174, 27);
      ctx.lineTo(176, 61); ctx.quadraticCurveTo(136, 72, 98, 62); ctx.quadraticCurveTo(93, 47, 100, 32);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(108, 34); ctx.quadraticCurveTo(136, 26, 166, 30); ctx.stroke();
      ctx.fillStyle = "#3c4550";
      for (const [rx, ry] of [[108, 56], [166, 55]]) { ctx.beginPath(); ctx.arc(rx, ry, 2.6, 0, TAU); ctx.fill(); }
      const shut = p.eye === "closed" || p.eye === "sleep" || p.eye === "happy";
      const glow = shut ? 0.35 : 0.8 + 0.2 * Math.sin(t * 3);
      ctx.save();
      ctx.shadowColor = "#3ddc84"; ctx.shadowBlur = 14 * glow;
      ctx.fillStyle = "rgba(124, 245, 176," + glow.toFixed(2) + ")";
      ctx.beginPath(); ctx.ellipse(145, 46, 15, shut ? 1.8 : 4.6, -0.08, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.restore();
      // A mantle over his shoulders and a steel clasp with a green stone on his chest.
      const sh = ctx.createLinearGradient(0, 100, 0, 150);
      sh.addColorStop(0, "#2a9a5b"); sh.addColorStop(1, "#145a34");
      ctx.fillStyle = sh; ctx.strokeStyle = "#0a2416"; ctx.lineWidth = 5; ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(58, 108); ctx.quadraticCurveTo(130, 128, 200, 104);
      ctx.lineTo(196, 122); ctx.quadraticCurveTo(150, 146, 118, 150); ctx.quadraticCurveTo(84, 140, 60, 132);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#c9d3dc"; ctx.strokeStyle = "#1a1d22"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(194, 114, 10, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#3ddc84"; ctx.beginPath(); ctx.arc(194, 114, 4.5, 0, TAU); ctx.fill();
    },
  },
};

// ---------- the hat on the logo (and the art of the holiday banner) ----------
const K = "stroke='#1a0d0d' stroke-width='1.2' stroke-linejoin='round'";
export const LOGO_HATS = {
  santa: `<path d='M4 21C6 10 12 3 21 3c4 0 7 3 7 8-2-3-5-4-7-3-3 2-3 8-3 13z' fill='#d63b3b' ${K}/><rect x='2' y='18' width='19' height='6' rx='3' fill='#f6f2ea' ${K}/><circle cx='27' cy='12' r='2.8' fill='#f6f2ea' ${K}/>`,
  witch: `<ellipse cx='13' cy='21.5' rx='12' ry='3' fill='#2a1840' ${K}/><path d='M6 21C8 13 13 6 25 1c-4 5-6 10-5 20z' fill='#2a1840' ${K}/><path d='M6.6 17.5h13.6v3H6.3z' fill='#ff8a1f'/><rect x='11' y='16.8' width='4' height='4.4' rx='.8' fill='#ffd08a' ${K}/>`,
  party: `<path d='M6 24L16 1l9 23z' fill='#b9a3ff' ${K}/><path d='M9.8 15.2l9.6 3.6M12.6 8.6l6.2 2.4' stroke='#fbdb87' stroke-width='2.4'/><path d='M16 0l1.2 2.6 2.8.3-2.1 1.9.6 2.8L16 6.2l-2.5 1.4.6-2.8L12 2.9l2.8-.3z' fill='#fbdb87' ${K}/>`,
  newyear: `<g transform='rotate(-8 15 22)'><ellipse cx='15' cy='22' rx='13' ry='3' fill='#1d1b26' ${K}/><rect x='7' y='5' width='16' height='17' rx='1.5' fill='#1d1b26' ${K}/><rect x='8.6' y='6.4' width='2' height='8' rx='1' fill='#ffffff' opacity='.2'/><rect x='7.6' y='14.4' width='14.8' height='4.4' fill='#fbdb87' ${K}/></g><path d='M25.5 1.5l.9 2 2.1.2-1.6 1.4.5 2.1-1.9-1.1-1.9 1.1.5-2.1-1.6-1.4 2.1-.2z' fill='#fbdb87' ${K}/><path d='M3.5 6.5l.6 1.3 1.4.1-1 .9.3 1.4-1.3-.7-1.3.7.3-1.4-1-.9 1.4-.1z' fill='#c9b3ff' ${K}/>`,
  hearts: `<path d='M10 24C9 18 8 13 6 9M19 24c1-6 2-11 4-15' fill='none' stroke='#1a0d0d' stroke-width='1.3'/><path d='M6 11C1 7 2 2 6 4c4-2 5 3 0 7z' fill='#ff6f9c' ${K}/><path d='M23 11c-5-4-4-9 0-7 4-2 5 3 0 7z' fill='#ff6f9c' ${K}/><rect x='4' y='21' width='22' height='4' rx='2' fill='#e2504f' ${K}/>`,
  tophat: `<ellipse cx='15' cy='22' rx='13' ry='3' fill='#1f8a4c' ${K}/><rect x='7' y='4' width='16' height='18' rx='1.5' fill='#1f8a4c' ${K}/><rect x='7.6' y='15' width='14.8' height='3.6' fill='#14301f'/><rect x='12.6' y='14.4' width='4.8' height='4.8' rx='.6' fill='#fbdb87' ${K}/><g fill='#8ee6a8'><circle cx='19' cy='7.4' r='1.6'/><circle cx='20.8' cy='9.6' r='1.6'/><circle cx='17.4' cy='9.8' r='1.6'/></g>`,
  bunny: `<ellipse cx='10' cy='11' rx='3.6' ry='10' transform='rotate(-12 10 11)' fill='#f6f2ea' ${K}/><ellipse cx='10' cy='11' rx='1.6' ry='7' transform='rotate(-12 10 11)' fill='#ffb3cf'/><ellipse cx='20' cy='11' rx='3.6' ry='10' transform='rotate(12 20 11)' fill='#f6f2ea' ${K}/><ellipse cx='20' cy='11' rx='1.6' ry='7' transform='rotate(12 20 11)' fill='#ffb3cf'/><rect x='4' y='20' width='22' height='4.4' rx='2.2' fill='#c9b3ff' ${K}/>`,
  stars: `<ellipse cx='15' cy='22' rx='13' ry='3' fill='#f6f2ea' ${K}/><path d='M8 4h14v18H8z' fill='#f6f2ea'/><path d='M8 4h3.4v18H8zM14.3 4h3.4v18h-3.4z' fill='#e2504f'/><path d='M8 14.4h14v4.4H8z' fill='#3b5bdb'/><path d='M8 4h14v18H8z' fill='none' ${K}/><path d='M15 15.2l.8 1.5 1.6.2-1.2 1.1.3 1.6-1.5-.8-1.5.8.3-1.6-1.2-1.1 1.6-.2z' fill='#fff'/>`,
  hood: `<path d='M3 25C2 13 7 4 15 3c8 1 13 10 12 22-3-4-7-6-12-6S6 21 3 25z' fill='#1f7a47' ${K}/><path d='M15 3c5 1 11 7 12 22-2-3-4-5-7-5 1-7-1-13-5-17z' fill='rgba(0,0,0,.25)'/><path d='M9 20l6-3 6 3' fill='none' stroke='#c9d3dc' stroke-width='1.6'/><circle cx='15' cy='18' r='1.8' fill='#c9d3dc' ${K}/>`,
  pilgrim: `<ellipse cx='15' cy='22' rx='13' ry='3' fill='#2b2420' ${K}/><path d='M8 22L9.6 5h10.8L22 22z' fill='#2b2420' ${K}/><path d='M8.6 16h12.8v3.6H8.4z' fill='#4a3426'/><rect x='12.4' y='15.2' width='5.2' height='5.2' fill='none' stroke='#f5b041' stroke-width='1.4'/>`,
};
// The flag hat on the logo: the bicorne with a cockade in the flag's colors, top stripe the outer ring.
LOGO_HATS.flag = (paint = ["#ffffff"]) => {
  const n = paint.length, R = 4.2;
  return `<path d='M1 21C3 12 8.4 4.6 15 4.6S27 12 29 21Q15 15.4 1 21z' fill='#2a3658' ${K}/>` +
    `<path d='M3.6 18.4C5.8 11.6 9.8 7 15 7s9.2 4.6 11.4 11.4' fill='none' stroke='#fbdb87' stroke-width='1.4' stroke-linecap='round'/>` +
    paint.map((c, k) => `<circle cx='15' cy='12.6' r='${(k ? R * 0.86 * (n - k) / n : R).toFixed(2)}' fill='${c}'${k ? "" : " " + K}/>`).join("");
};
LOGO_HATS.marigold = `<rect x='2' y='19' width='26' height='4.4' rx='2.2' fill='#3a7d44' ${K}/>` +
  [[5, 16, 4, "#ff9f1c"], [25, 16, 4, "#ff9f1c"], [10, 12.5, 4.6, "#ffbf3f"], [20, 12.5, 4.6, "#ffbf3f"], [15, 9.5, 5.2, "#ff7a00"]]
    .map(([x, y, r, c]) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${c}' ${K}/><circle cx='${x}' cy='${y}' r='${(r * 0.35).toFixed(1)}' fill='#a33c00' opacity='.55'/>`).join("");
LOGO_HATS.carnival = `<ellipse cx='9' cy='11' rx='3.4' ry='9' transform='rotate(-14 9 11)' fill='#33d6c4' ${K}/><ellipse cx='21' cy='11' rx='3.4' ry='9' transform='rotate(14 21 11)' fill='#9b6bff' ${K}/>` +
  `<ellipse cx='15' cy='9.5' rx='3.6' ry='9.5' fill='#ff4fa3' ${K}/><rect x='3' y='19.5' width='24' height='4.4' rx='2.2' fill='#ffd23f' ${K}/><path d='M15 18.6l2.4 3.1-2.4 3.1-2.4-3.1z' fill='#ff4fa3' ${K}/>`;
LOGO_HATS.sun = `<path d='M2 21L4.5 15 2.6 11.8 7 10.6 6.8 6.4 10.8 7.6 12.6 3.6 15 7.2 17.4 3.6 19.2 7.6 23.2 6.4 23 10.6 27.4 11.8 25.5 15 28 21z' fill='#ffb627' ${K}/>` +
  `<circle cx='15' cy='14.5' r='5' fill='#ffd23f' ${K}/><rect x='2' y='19.5' width='26' height='4.4' rx='2.2' fill='#d91023' ${K}/>`;
export function hatSvg(kind, paint) {
  const hat = LOGO_HATS[kind], inner = typeof hat === "function" ? hat(paint) : hat; if (!inner) return "";
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 26'>${inner}</svg>`;
}
export const hatUrl = (kind, paint) => 'url("data:image/svg+xml,' + encodeURIComponent(hatSvg(kind, paint)) + '")';
