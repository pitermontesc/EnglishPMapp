// The learner's country and its own holidays. The country comes from the device's time zone
// (America/La_Paz is Bolivia), then from the language's region (es-BO), so nothing is sent anywhere
// and it works offline. Settings can pick a country by hand. Each country adds its national day, in
// its flag's colors, and some add a festival of their own; the general holidays stay for everyone.

const ymd = (y, m, d) => new Date(y, m - 1, d);

// zones: IANA time zones of the country; prefix: zones that start with it.
export const COUNTRIES = {
  AR: { name: "Argentina", prefix: ["America/Argentina/"], zones: ["America/Buenos_Aires", "America/Cordoba", "America/Mendoza", "America/Jujuy", "America/Catamarca"] },
  BO: { name: "Bolivia", zones: ["America/La_Paz"] },
  BR: { name: "Brazil", zones: ["America/Sao_Paulo", "America/Bahia", "America/Fortaleza", "America/Recife", "America/Belem", "America/Manaus", "America/Cuiaba", "America/Campo_Grande", "America/Porto_Velho", "America/Boa_Vista", "America/Rio_Branco", "America/Araguaina", "America/Maceio", "America/Santarem", "America/Noronha", "America/Eirunepe"] },
  CL: { name: "Chile", zones: ["America/Santiago", "America/Punta_Arenas", "America/Coyhaique", "Pacific/Easter"] },
  CO: { name: "Colombia", zones: ["America/Bogota"] },
  CR: { name: "Costa Rica", zones: ["America/Costa_Rica"] },
  DO: { name: "Dominican Republic", zones: ["America/Santo_Domingo"] },
  EC: { name: "Ecuador", zones: ["America/Guayaquil", "Pacific/Galapagos"] },
  SV: { name: "El Salvador", zones: ["America/El_Salvador"] },
  GT: { name: "Guatemala", zones: ["America/Guatemala"] },
  HN: { name: "Honduras", zones: ["America/Tegucigalpa"] },
  MX: { name: "Mexico", zones: ["America/Mexico_City", "America/Cancun", "America/Merida", "America/Monterrey", "America/Matamoros", "America/Chihuahua", "America/Ciudad_Juarez", "America/Ojinaga", "America/Mazatlan", "America/Bahia_Banderas", "America/Hermosillo", "America/Tijuana"] },
  NI: { name: "Nicaragua", zones: ["America/Managua"] },
  PA: { name: "Panama", zones: ["America/Panama"] },
  PY: { name: "Paraguay", zones: ["America/Asuncion"] },
  PE: { name: "Peru", zones: ["America/Lima"] },
  ES: { name: "Spain", zones: ["Europe/Madrid", "Africa/Ceuta", "Atlantic/Canary"] },
  US: { name: "United States", prefix: ["America/Indiana/", "America/Kentucky/", "America/North_Dakota/"], zones: ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "America/Juneau", "America/Sitka", "America/Nome", "America/Adak", "America/Boise", "America/Detroit", "America/Menominee", "America/Metlakatla", "America/Yakutat", "Pacific/Honolulu", "America/Indianapolis", "America/Louisville", "America/Puerto_Rico", "America/St_Thomas", "Pacific/Guam", "Pacific/Saipan", "Pacific/Pago_Pago"] },
  UY: { name: "Uruguay", zones: ["America/Montevideo"] },
  VE: { name: "Venezuela", zones: ["America/Caracas"] },
};

export function countryOfZone(zone) {
  if (!zone) return null;
  for (const [code, c] of Object.entries(COUNTRIES)) {
    if (c.zones.includes(zone) || (c.prefix || []).some((p) => zone.startsWith(p))) return code;
  }
  return null;
}
// The country this device is in: its time zone first, then the region of its languages.
export function detectCountry(zone, langs) {
  try { if (zone === undefined) zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { zone = null; }
  const byZone = countryOfZone(zone);
  if (byZone) return byZone;
  if (langs === undefined) langs = typeof navigator !== "undefined" ? (navigator.languages || [navigator.language]) : [];
  for (const l of langs || []) {
    const m = /^[a-z]{2,3}[-_]([A-Za-z]{2})\b/.exec(l || "");
    if (m && COUNTRIES[m[1].toUpperCase()]) return m[1].toUpperCase();
  }
  return null;
}

// ---------- the countries' own holidays ----------
// Dark flag colors are lifted for things that glow on the near-black page (lights, falling bits).
function lift(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (l >= 0.32) return hex;
  const k = 0.42, to = (v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, "0");
  return "#" + to(r) + to(g) + to(b);
}
const rgba = (hex, a) => "rgba(" + [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ") + ", " + a + ")";
const unique = (xs) => [...new Set(xs.map((x) => x.toLowerCase()))];

const INDEPENDENCE_WORDS = [["independence", "independencia"], ["parade", "desfile"], ["flag", "bandera"], ["national anthem", "himno nacional"],
  ["freedom", "libertad"], ["heritage", "herencia, patrimonio"], ["proud", "orgulloso"], ["fireworks", "fuegos artificiales"],
  ["homeland", "patria"], ["traditional dance", "danza tradicional"]];
const NATIONAL_WORDS = [["national holiday", "fiesta nacional"], ["parade", "desfile"], ["flag", "bandera"], ["national anthem", "himno nacional"],
  ["heritage", "herencia, patrimonio"], ["proud", "orgulloso"], ["long weekend", "puente, fin de semana largo"], ["celebrate", "celebrar"]];

// A national day in the flag's colors. flag: the stripes in order (the rings of the hat's cockade); shoes: [upper, sole].
function nationalDay(code, { id = "independence", month, day, title, flag, shoes, words = INDEPENDENCE_WORDS, story }) {
  const c = COUNTRIES[code], glowing = unique(flag).map(lift), main = glowing.filter((x) => x !== "#ffffff");
  const lights = [0, 1, 2, 3].map((i) => glowing[i % glowing.length]);
  return {
    id: code.toLowerCase() + "-" + id, country: code, name: title || c.name + "'s Independence Day", day: (y) => ymd(y, month, day), from: 7, to: 1,
    greet: "Happy " + (title ? title.replace(c.name + "'s ", "") : "Independence Day") + ", " + c.name + "!",
    soon: (title || c.name + "'s Independence Day") + " is coming!",
    fall: "confetti", hat: "flag", flag, shoes: shoes || [flag[0], flag[1]], bulbs: ["pennant", "star"],
    colors: unique([...flag, "#ffffff", "#fbdb87"]), lights,
    glow: [rgba(main[0] || "#ffffff", 0.17), rgba(main[1] || main[0] || "#ffffff", 0.13), rgba(main[2] || main[0] || "#ffffff", 0.1)],
    accent: null, words,
    story: story || "it is " + (title || c.name + "'s Independence Day") + ": a school parade, the flag, family food, traditional music and dance or pride in local traditions are welcome; no politics or war",
  };
}

// Carnival: Shrove Tuesday, 47 days before Easter (counted in calendar days, so DST never moves it).
const CARNIVAL = (code, easter) => ({
  id: code.toLowerCase() + "-carnival", country: code, name: "Carnival in " + COUNTRIES[code].name, day: (y) => { const e = easter(y); return new Date(e.getFullYear(), e.getMonth(), e.getDate() - 47); }, from: 7, to: 1,
  greet: "Happy Carnival!", soon: "Carnival is coming!", fall: "confetti", hat: "carnival", shoes: ["#ff4fa3", "#ffd23f"], bulbs: ["star", "sparkle"],
  colors: ["#ff4fa3", "#ffd23f", "#33d6c4", "#9b6bff", "#ffffff"], lights: ["#ff4fa3", "#ffd23f", "#33d6c4", "#9b6bff"],
  glow: ["rgba(255, 79, 163, .16)", "rgba(51, 214, 196, .13)", "rgba(155, 107, 255, .12)"],
  accent: null,
  words: [["costume", "disfraz"], ["mask", "máscara"], ["parade", "desfile"], ["float", "carro alegórico"], ["confetti", "confeti"],
    ["streamer", "serpentina"], ["band", "banda de música"], ["dance", "bailar"]],
  story: "it is Carnival in " + COUNTRIES[code].name + ": colorful costumes, masks, music, dancing in the streets, water games or a parade are welcome; no alcohol",
});

export function localHolidays(easter) {
  return [
    nationalDay("AR", { month: 7, day: 9, flag: ["#74acdf", "#ffffff", "#74acdf"], shoes: ["#74acdf", "#f6b40e"] }),
    nationalDay("BO", { month: 8, day: 6, flag: ["#d52b1e", "#f9e300", "#007934"] }),
    nationalDay("BR", { month: 9, day: 7, flag: ["#009c3b", "#ffdf00", "#002776"] }),
    nationalDay("CL", { id: "fiestas", month: 9, day: 18, title: "Chile's Fiestas Patrias", flag: ["#ffffff", "#0039a6", "#d52b1e"], shoes: ["#d52b1e", "#ffffff"] }),
    nationalDay("CO", { month: 7, day: 20, flag: ["#fcd116", "#fcd116", "#003893", "#ce1126"], shoes: ["#fcd116", "#003893"] }),
    nationalDay("CR", { month: 9, day: 15, flag: ["#002b7f", "#ffffff", "#ce1126", "#ffffff", "#002b7f"], shoes: ["#ce1126", "#ffffff"] }),
    nationalDay("DO", { month: 2, day: 27, flag: ["#002d62", "#ffffff", "#ce1126"] }),
    nationalDay("EC", { month: 8, day: 10, flag: ["#ffdd00", "#ffdd00", "#034ea2", "#ed1c24"], shoes: ["#ffdd00", "#034ea2"] }),
    nationalDay("SV", { month: 9, day: 15, flag: ["#0047ab", "#ffffff", "#0047ab"], shoes: ["#0047ab", "#ffffff"] }),
    nationalDay("GT", { month: 9, day: 15, flag: ["#4997d0", "#ffffff", "#4997d0"], shoes: ["#4997d0", "#ffffff"] }),
    nationalDay("HN", { month: 9, day: 15, flag: ["#00bce4", "#ffffff", "#00bce4"], shoes: ["#00bce4", "#ffffff"] }),
    nationalDay("MX", { month: 9, day: 16, flag: ["#006847", "#ffffff", "#ce1126"], shoes: ["#006847", "#ce1126"] }),
    nationalDay("NI", { month: 9, day: 15, flag: ["#0067c6", "#ffffff", "#0067c6"], shoes: ["#0067c6", "#ffffff"] }),
    nationalDay("PA", { month: 11, day: 3, flag: ["#da121a", "#ffffff", "#072357"] }),
    nationalDay("PY", { month: 5, day: 15, flag: ["#d52b1e", "#ffffff", "#0038a8"] }),
    nationalDay("PE", { month: 7, day: 28, flag: ["#d91023", "#ffffff", "#d91023"], shoes: ["#d91023", "#ffffff"] }),
    nationalDay("ES", { id: "national", month: 10, day: 12, title: "Spain's National Day", flag: ["#aa151b", "#f1bf00", "#aa151b"], words: NATIONAL_WORDS,
      story: "it is Spain's National Day: a parade, the flag, a long weekend, family food or a trip around Spain are welcome; no politics or history debates" }),
    nationalDay("UY", { month: 8, day: 25, flag: ["#0038a8", "#ffffff", "#fcd116"] }),
    nationalDay("VE", { month: 7, day: 5, flag: ["#ffcc00", "#00247d", "#cf142b"] }),
    // Mexico: Day of the Dead, November 1 and 2.
    { id: "mx-muertos", country: "MX", name: "Day of the Dead", day: (y) => ymd(y, 11, 2), from: 7, to: 1,
      greet: "Happy Day of the Dead!", soon: "The Day of the Dead is coming!", fall: "petals", fallColors: ["#ff9f1c", "#ffbf3f", "#ff7a00", "#e0457b"], hat: "marigold",
      shoes: ["#e0457b", "#ff9f1c"], bulbs: ["pennant", "flower"],
      colors: ["#ff9f1c", "#e0457b", "#9b5de5", "#ffbf3f", "#ffffff"], lights: ["#ff9f1c", "#e0457b", "#9b5de5", "#3ec1d3"],
      glow: ["rgba(255, 159, 28, .17)", "rgba(224, 69, 123, .14)", "rgba(155, 93, 229, .12)"],
      accent: null,
      words: [["marigold", "cempasúchil"], ["offering", "ofrenda"], ["candle", "vela"], ["sugar skull", "calaverita de azúcar"],
        ["ancestors", "antepasados"], ["remember", "recordar"], ["memories", "recuerdos"], ["papel picado", "papel picado"]],
      story: "it is the Day of the Dead in Mexico: remembering family with marigolds, photos, candles, favorite foods and music are welcome; warm and respectful, nothing scary; no religious content" },
    // Peru: Inti Raymi, the sun festival in Cusco, June 24.
    { id: "pe-inti", country: "PE", name: "Inti Raymi", day: (y) => ymd(y, 6, 24), from: 7, to: 1,
      greet: "Happy Inti Raymi!", soon: "The sun festival is coming!", fall: "sparkles", fallColors: ["#ffd23f", "#ffb627", "#ffffff", "#ff8c42"], hat: "sun",
      shoes: ["#ffb627", "#d91023"], bulbs: ["sun", "star"],
      colors: ["#ffd23f", "#ffb627", "#ff8c42", "#d91023", "#ffffff"], lights: ["#ffd23f", "#ff8c42", "#ffb627", "#ff6b6b"],
      glow: ["rgba(255, 210, 63, .18)", "rgba(255, 140, 66, .14)", "rgba(217, 16, 35, .1)"],
      accent: null,
      words: [["sun", "sol"], ["festival", "festival"], ["harvest", "cosecha"], ["ancient", "antiguo"],
        ["reenactment", "recreación"], ["costume", "vestuario"], ["mountains", "montañas"], ["winter solstice", "solsticio de invierno"]],
      story: "it is Inti Raymi, the sun festival in Cusco, Peru: the colorful reenactment, music, dancing, the Andes or a trip to Cusco are welcome; a cultural festival, no religious content" },
    ...["BO", "BR", "CO", "DO", "PA", "UY"].map((code) => CARNIVAL(code, easter)),
  ];
}
