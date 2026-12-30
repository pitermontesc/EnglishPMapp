// Progress per sound: the sounds Spanish speakers most often trip on in English, and how well the learner
// says words that have them, week by week. Worked out from the readings already saved (sessions and their
// stories), so nothing new is stored. Pure functions.
import { words, align, addDays } from "./text.js";

const VOWELS = /[aeiouy]+/g;
// Rough syllable count from spelling: vowel groups, minus a silent final e.
export function syllableCount(w) {
  const s = String(w).toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return 0;
  let n = (s.match(VOWELS) || []).length;
  if (/[^aeiouyl]e$/.test(s) && n > 1) n--;
  else if (/[^aeiouy]le$/.test(s) && n > 1) { /* "table": the -le is a syllable */ }
  return Math.max(1, n);
}
const ED_NOT = new Set(["need", "speed", "seed", "feed", "bleed", "breed", "indeed", "proceed", "succeed", "exceed", "bed", "red", "shed", "fled", "led", "wed", "bred", "sled", "shred", "embed"]);

// Each sound: how to spot it in a word's spelling (or its IPA when known), and how it is called in the app.
export const SOUNDS = [
  { id: "th", label: "th", es: "la th: think, this", test: (w) => /th/.test(w) },
  { id: "ed", label: "-ed endings", es: "la -ed final: asked, wanted", test: (w) => w.length > 3 && /ed$/.test(w) && !ED_NOT.has(w) },
  { id: "s", label: "s + consonant", es: "la s inicial: school, street", test: (w) => /^s[ptkcmnlwq]/.test(w) && !/^sh/.test(w) },
  { id: "v", label: "v", es: "la v: very, never", test: (w) => /v/.test(w) },
  { id: "sh", label: "sh, ch, -tion", es: "sh, ch y -tion: she, choose, nation", test: (w) => /sh|(?<!s)ch|tion|sion|sure/.test(w) }, // "school" is sk
  { id: "end", label: "final consonants", es: "consonantes finales: months, texts, world", test: (w) => { const x = w.replace(/e$/, ""); return x.length > 2 && /[bcdfgklmnprstvxz][bcdfghklmnprstvxz]+$/.test(x) && !/(ss|ll|ng|ck|th|sh|ch|gh|ph|dg)$/.test(x); } },
  { id: "long", label: "long words (stress)", es: "palabras largas y su acento: comfortable, development", test: (w) => syllableCount(w) >= 3 },
];
export const soundsOf = (w) => SOUNDS.filter((s) => s.test(w)).map((s) => s.id);

// Monday of the week a "YYYY-MM-DD" day falls in.
export function weekStart(key) {
  const d = new Date(key + "T12:00:00"), back = (d.getDay() + 6) % 7;
  return addDays(key, -back);
}

// Each word of a saved reading, understood or not (the same rule the reader paints with: in the final
// text, or recognized at some moment of the take).
export function wordResults(sentence, read) {
  const target = words(sentence), res = align(target, words((read && read.heard) || "")), seen = new Set((read && read.ok) || []);
  return target.map((w, i) => ({ w, ok: !!(res[i] && res[i].ok) || seen.has(i) }));
}

// sessions: saved days, with the stories set aside during each day; lessonOf(id): the story a session was read from. Returns one entry per sound with
// its last `weeks` weeks (oldest first, { start, said, missed, pct }), totals, a trend (change in points
// between the first and the second half of the weeks that have data) and the words it missed most.
export function soundStats(sessions, lessonOf, today, weeks = 6) {
  const thisWeek = weekStart(today), starts = [];
  for (let i = weeks - 1; i >= 0; i--) starts.push(addDays(thisWeek, -7 * i));
  const blank = () => ({ said: 0, missed: 0 });
  const by = {}; SOUNDS.forEach((s) => { by[s.id] = { weeks: starts.map(blank), total: blank(), misses: {} }; });
  // A day may hold more than one story: the one on screen and the ones set aside in `past` (core/stories.js).
  const reads = (sessions || []).flatMap((s) => [...(s.past || []), s].map((x) => ({ date: s.date, lesson: x.lesson, reads: x.reads })));
  for (const s of reads) {
    const L = lessonOf ? lessonOf(s.lesson) : null;
    if (!L || !Array.isArray(L.sentences) || !s.date) continue;
    const wk = starts.indexOf(weekStart(s.date));
    for (const k in s.reads || {}) {
      const text = L.sentences[k]; if (!text) continue;
      for (const r of wordResults(text, s.reads[k])) {
        if (r.w.length < 2) continue;
        for (const id of soundsOf(r.w)) {
          const b = by[id];
          b.total.said++; if (!r.ok) { b.total.missed++; b.misses[r.w] = (b.misses[r.w] || 0) + 1; }
          if (wk >= 0) { b.weeks[wk].said++; if (!r.ok) b.weeks[wk].missed++; }
        }
      }
    }
  }
  const pct = (x) => (x.said ? Math.floor(100 * (x.said - x.missed) / x.said) : null);
  return SOUNDS.map((s) => {
    const b = by[s.id], ws = b.weeks.map((w, i) => Object.assign({ start: starts[i], pct: pct(w) }, w));
    const known = ws.filter((w) => w.pct != null), half = Math.floor(known.length / 2);
    const avg = (list) => list.reduce((a, w) => a + w.pct, 0) / list.length;
    const trend = known.length >= 2 ? Math.round(avg(known.slice(half)) - avg(known.slice(0, half || 1))) : null;
    const worst = Object.entries(b.misses).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([w]) => w);
    return { id: s.id, label: s.label, es: s.es, weeks: ws, said: b.total.said, missed: b.total.missed, pct: pct(b.total), trend, worst };
  });
}
