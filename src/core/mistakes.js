// The mistake notebook: the corrections Claude gives after Speak freely or a conversation are kept, and each
// comes back in Review until the learner says the right version on their own several times. Pure functions.
import { words, nextReview, align, percent } from "./text.js";

export const GOOD = 85;   // share of the right version's words heard for a try to count as right
export const RETIRE = 3;  // right this many times in a row: the mistake leaves the notebook
// Claude ends its feedback with this marker and a JSON list of the corrections; the app hides that part.
export const FIXES_MARK = "@@FIXES";

// A storage id for a correction, the same on every device.
export function mistakeId(said, fix) {
  const key = words(said).join(" ") + "|" + words(fix).join(" ");
  let h = 2166136261;
  for (const c of key) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return "m" + (h >>> 0).toString(36) + "_" + key.length;
}

const cut = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
// One correction as the app keeps it, or null when it is not a usable correction.
export function cleanFix(f) {
  if (!f || typeof f !== "object") return null;
  const said = cut(f.said, 160).replace(/^["“']+|["”']+$/g, ""), fix = cut(f.fix, 160).replace(/^["“']+|["”']+$/g, ""), why = cut(f.why, 200);
  if (!words(said).length || !words(fix).length) return null;
  if (words(said).join(" ") === words(fix).join(" ")) return null;
  return { said, fix, why };
}

// Corrections written as lines "what they said -> the correction (reason)", the format of Speak freely's
// feedback. Only the lines of the Corrections part count (an Upgrade line also has arrows, but it is not a mistake).
export function fixesFromLines(text) {
  const lines = String(text || "").split(/\n/);
  const head = (l, re) => re.test(l.replace(/^\s*(\d+[).]\s*|[-*•]\s*)/, ""));
  let from = lines.findIndex((l) => head(l, /^corrections?\b/i));
  const out = [];
  for (let i = from < 0 ? 0 : from; i < lines.length; i++) {
    let l = lines[i];
    if (head(l, /^(upgrades?|repeat|consejo|tip)\b/i)) { if (from >= 0) break; continue; }
    l = l.replace(/^\s*(\d+[).]\s*|[-*•]\s*)/, "").replace(/^corrections?\s*:?\s*/i, "");
    const m = /^(.+?)\s*(?:->|→|=>)\s*(.+?)\s*(?:\(([^()]*)\))?\s*$/.exec(l);
    if (!m) continue;
    const f = cleanFix({ said: m[1], fix: m[2], why: m[3] || "" });
    if (f) out.push(f);
  }
  return out.slice(0, 8);
}

// Splits Claude's feedback into the part to show and the corrections to keep. The corrections come from the
// JSON after FIXES_MARK when it is there (and readable); otherwise from the Corrections lines of the text.
export function splitFeedback(text) {
  const t = String(text || ""), at = t.indexOf(FIXES_MARK);
  const shown = (at < 0 ? t : t.slice(0, at)).trimEnd();
  let fixes = null;
  if (at >= 0) {
    const rest = t.slice(at + FIXES_MARK.length), a = rest.indexOf("["), b = rest.lastIndexOf("]");
    if (a >= 0 && b > a) { try { const list = JSON.parse(rest.slice(a, b + 1)); if (Array.isArray(list)) fixes = list.map(cleanFix).filter(Boolean).slice(0, 8); } catch (e) { /* not complete or not JSON */ } }
  }
  return { shown, fixes: fixes || fixesFromLines(shown) };
}
// While the feedback streams in: the text without the hidden part (also when only its first letters arrived).
export function visibleFeedback(text) {
  const t = String(text || ""), at = t.indexOf(FIXES_MARK);
  if (at >= 0) return t.slice(0, at).trimEnd();
  for (let k = FIXES_MARK.length - 1; k > 0; k--) if (t.endsWith(FIXES_MARK.slice(0, k))) return t.slice(0, -k).trimEnd();
  return t;
}

// The records to save for new corrections. book: id → saved record. A correction already in the notebook
// (and not retired) is left as it is, so its review dates are kept; a retired one comes back.
export function noteMistakes(book, fixes, today, source) {
  const out = [];
  for (const f0 of fixes || []) {
    const f = cleanFix(f0); if (!f) continue;
    const id = mistakeId(f.said, f.fix), old = book && book[id];
    if (old && !old.retired) continue;
    out.push({ id, said: f.said, fix: f.fix, why: f.why, source: source || "speak", added: today, due: today, step: 0, streak: 0, tries: 0 });
  }
  return out;
}
// How much of the right version was heard, from 0 to 100.
export function scoreFix(fix, heard) {
  const target = words(fix);
  const res = align(target, words(heard));
  return percent(res.filter((r) => r && r.ok).length, target.length);
}
// After a try in Review: the record with its next date, or retired.
export function gradeMistake(m, pct, today) {
  const knew = pct >= GOOD, streak = knew ? (m.streak || 0) + 1 : 0;
  const next = nextReview(m.step || 0, knew, today);
  return Object.assign({}, m, next, { last: pct, streak, tries: (m.tries || 0) + 1, lastReview: today, retired: streak >= RETIRE });
}
export function dueMistakes(list, today) {
  return (list || []).filter((m) => m && !m.retired && m.due && m.due <= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : (a.added < b.added ? -1 : 1)));
}
