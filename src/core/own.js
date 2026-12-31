// Practice your own text (Play tab): an email, a presentation or what to say in a meeting, pasted by the learner
// and read aloud sentence by sentence with the same grading as the story. Pure functions.
import { words } from "./text.js";

export const MAX_CHARS = 3000;
export const MAX_SENTENCES = 30;

// The sentences of a pasted text: split after . ! ? (and line breaks), very short bits joined to the next one.
export function splitSentences(text, max = MAX_SENTENCES) {
  const t = String(text || "").slice(0, MAX_CHARS).replace(/\r/g, "");
  const parts = [];
  t.split(/\n+/).forEach((para) => {
    // A full stop ends a sentence when a space and a capital, a digit or a quote follow (not "e.g. this").
    const bits = para.replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["”’)]?)\s+(?=["“‘(]?[A-Z0-9¿¡])/);
    bits.forEach((b) => { const s = b.trim(); if (s) parts.push(s); });
  });
  const out = [];
  let carry = "";
  for (const p of parts) {
    const s = carry ? carry + " " + p : p;
    if (words(s).length < 3) { carry = s; continue; }
    out.push(s); carry = "";
  }
  if (carry) { if (out.length) out[out.length - 1] += " " + carry; else if (words(carry).length) out.push(carry); }
  return out.filter((s) => words(s).length).slice(0, max);
}
// What the learner is told when the text has more sentences than a practice holds; "" when it all fits.
export function leftOutNote(total, max = MAX_SENTENCES) {
  const n = total - max;
  return n > 0 ? "Only the first " + max + " sentences are here: " + (n === 1 ? "1 sentence was" : n + " sentences were") + " left out. To practice the rest, paste it as a new text." : "";
}
