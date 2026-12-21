// The learner's own special dates (Settings → Your special dates): birthdays, anniversaries and other family
// days that come back every year. Each becomes a holiday look for season.js, with its greeting, words and colors.
// Pure functions: no DOM, no storage.

export const KINDS = {
  birthday: { label: "Birthday", fall: "confetti", hat: "party", bulbs: ["balloon", "star"],
    words: [["birthday", "cumpleaños"], ["cake", "pastel, torta"], ["candles", "velas"], ["make a wish", "pedir un deseo"], ["gift", "regalo"],
      ["balloon", "globo"], ["surprise", "sorpresa"], ["celebrate", "celebrar"], ["party", "fiesta"], ["blow out the candles", "soplar las velas"]] },
  anniversary: { label: "Anniversary", fall: "hearts", hat: "tophat", bulbs: ["heart", "sparkle"],
    words: [["anniversary", "aniversario"], ["toast", "brindis"], ["cherish", "atesorar, querer mucho"], ["milestone", "hito"], ["memories", "recuerdos"],
      ["devoted", "dedicado, entregado"], ["celebrate", "celebrar"], ["together", "juntos"], ["bouquet", "ramo de flores"], ["vows", "votos"]] },
  celebration: { label: "Other celebration", fall: "sparkles", hat: "party", bulbs: ["star", "sparkle"],
    words: [["celebration", "celebración"], ["gathering", "reunión"], ["cheers", "salud (al brindar)"], ["festive", "festivo"], ["treat", "un gusto, algo especial"],
      ["get-together", "reunión informal"], ["look forward to", "esperar con ilusión"], ["family", "familia"], ["occasion", "ocasión"], ["joy", "alegría"]] },
};

export const PALETTES = {
  pink: { label: "Pink and gold", colors: ["#ff6fb5", "#fbdb87", "#7fd6ff", "#b9a3ff", "#ffffff"], shoes: ["#ff6fb5", "#fbdb87"],
    glow: ["rgba(255, 111, 181, .18)", "rgba(251, 219, 135, .14)", "rgba(185, 163, 255, .12)"] },
  blue: { label: "Blue and silver", colors: ["#5aa9ff", "#c9d3dc", "#7fd6ff", "#ffffff", "#9b8cff"], shoes: ["#3b7ddd", "#c9d3dc"],
    glow: ["rgba(90, 169, 255, .2)", "rgba(201, 211, 220, .14)", "rgba(127, 214, 255, .12)"] },
  green: { label: "Green and yellow", colors: ["#4ee28f", "#fbdb87", "#b7f171", "#ffffff", "#7fd6ff"], shoes: ["#2a9a5b", "#fbdb87"],
    glow: ["rgba(78, 226, 143, .18)", "rgba(251, 219, 135, .14)", "rgba(183, 241, 113, .12)"] },
  purple: { label: "Purple and pink", colors: ["#b9a3ff", "#ff8ad8", "#7c5cff", "#ffffff", "#fbdb87"], shoes: ["#7c5cff", "#ff8ad8"],
    glow: ["rgba(185, 163, 255, .2)", "rgba(255, 138, 216, .14)", "rgba(124, 92, 255, .12)"] },
  gold: { label: "Gold and red", colors: ["#fbdb87", "#ff6b5a", "#ffb347", "#ffffff", "#f8e3a0"], shoes: ["#e2504f", "#fbdb87"],
    glow: ["rgba(251, 219, 135, .2)", "rgba(255, 107, 90, .14)", "rgba(255, 179, 71, .12)"] },
};

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
  "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
// 0–999 in words: 42 → "forty-two".
export function numberWords(n) {
  n = Math.floor(n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + numberWords(n % 100) : "");
}
// 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st…
export function ordinal(n) {
  const t = n % 100;
  if (t >= 11 && t <= 13) return n + "th";
  return n + (["th", "st", "nd", "rd"][n % 10] || "th");
}

const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// A special date as typed in Settings, checked: { id, name, kind, month, day, year?, palette } or null.
export function cleanSpecial(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const month = Math.floor(Number(raw.month)), day = Math.floor(Number(raw.day));
  if (!name || !(month >= 1 && month <= 12) || !(day >= 1 && day <= DAYS_IN[month - 1])) return null;
  const year = Math.floor(Number(raw.year));
  return {
    id: /^my-[a-z0-9]{1,16}$/.test(String(raw.id)) ? String(raw.id) : "my-" + Date.now().toString(36),
    name, month, day,
    year: year >= 1900 && year <= 2200 ? year : null,
    kind: KINDS[raw.kind] ? raw.kind : "birthday",
    palette: PALETTES[raw.palette] ? raw.palette : "pink",
  };
}

// The date of a special day in a given year. February 29 falls on February 28 in other years.
function dayIn(s, y) {
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return new Date(y, s.month - 1, s.month === 2 && s.day === 29 && !leap ? 28 : s.day);
}
const possessive = (name) => name + (/s$/i.test(name) ? "'" : "'s");

// The holiday-look entry for one special date (same shape as season.js HOLIDAYS). Its greeting and words
// depend on the year it falls in (an 11th birthday, a 30th anniversary), so place() fills them in once
// season.js knows that date.
export function specialHoliday(s) {
  const k = KINDS[s.kind], p = PALETTES[s.palette];
  const base = {
    id: s.id, special: true, name: s.name, from: 2, to: 0, day: (y) => dayIn(s, y),
    fall: k.fall, hat: k.hat, bulbs: k.bulbs, shoes: p.shoes, colors: p.colors, lights: p.colors.slice(0, 4), glow: p.glow, accent: null,
  };
  base.place = (h) => {
    const n = s.year ? h.at.getFullYear() - s.year : 0, count = n >= 1 && n <= 150 ? n : 0;
    const words = k.words.slice();
    let name, greet, soon, story;
    if (s.kind === "birthday") {
      name = possessive(s.name) + (count ? " " + ordinal(count) : "") + " birthday";
      greet = "Happy " + (count ? ordinal(count) + " " : "") + "birthday, " + s.name + "!";
      soon = possessive(s.name) + " birthday is coming!";
      if (count) words.push([numberWords(count) + (count === 1 ? " year old" : " years old"), count + (count === 1 ? " año" : " años")]);
      story = "today is " + possessive(s.name) + " birthday" + (count ? " (turning " + numberWords(count) + ")" : "") +
        ": a birthday party, a cake with candles, balloons, gifts, a surprise and friends and family singing are welcome; warm and cheerful";
    } else if (s.kind === "anniversary") {
      name = possessive(s.name) + (count ? " " + ordinal(count) : "") + " anniversary";
      greet = "Happy " + (count ? ordinal(count) + " " : "") + "anniversary, " + s.name + "!";
      soon = possessive(s.name) + " anniversary is coming!";
      if (count) words.push([numberWords(count) + (count === 1 ? " year together" : " years together"), count + (count === 1 ? " año juntos" : " años juntos")]);
      story = "today is " + possessive(s.name) + " anniversary" + (count ? " (" + numberWords(count) + " years)" : "") +
        ": a special dinner, a toast, old photos and shared memories are welcome; warm and heartfelt";
    } else {
      name = s.name;
      greet = "Happy " + s.name + "!";
      soon = s.name + " is coming!";
      story = "today is a family celebration, " + s.name + ": a get-together, good food and time with family and friends are welcome; warm and cheerful";
    }
    return Object.assign(h, { name, greet, soon, words, story });
  };
  return base;
}
