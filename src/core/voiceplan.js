// How the natural voice (platform/neural.js) cuts a text into pieces it makes one at a time. The first piece is
// short, so the voice starts at once; each next piece must be made before the audio already queued runs out, so
// pieces grow as the queue grows and there is no wait between them. Cuts fall at sentence ends, then at commas
// (never inside "1,000"), and only when there is no other way at a word like "and" or "because". Pure functions.

// Seconds of speech in `chars` characters at `speed` (Kokoro's af_heart: about 19 characters a second).
export const speechSeconds = (chars, speed = 1) => (0.25 + chars / 19) / speed;

// The pause after a piece: a sentence end, a comma, a cut between words, or nothing after the last one.
export const PAUSE = { end: 0.24, clause: 0.13, word: 0.03, last: 0 };

const SENTENCES = /[^.!?]+[.!?]*["”’)]*\s*/g;
const JOIN_WORDS = /^(and|but|or|so|because|that|which|who|when|where|while|if|to|with|for|about|after|before|than)$/i;
const MAX = 280; // characters in one piece (Kokoro reads up to ~500 phonemes at a time)

// Sentences, then clauses: [{ t, at, kind: "end" | "clause" }], at = where the piece starts in the text.
export function pieces(text) {
  const all = String(text), out = [];
  let from = 0;
  (all.match(SENTENCES) || [all]).forEach((s) => {
    const t = s.trim(); if (!t) return;
    const found = all.indexOf(t, from), at = found < 0 ? from : found;
    from = at + t.length;
    const cl = t.split(/(?<=[,;:—–])\s+/).filter(Boolean);
    let off = 0;
    cl.forEach((c, i) => {
      const o = t.indexOf(c, off); off = o + c.length;
      out.push({ t: c, at: at + o, kind: i === cl.length - 1 ? "end" : "clause" });
    });
  });
  return out;
}

// Ways to cut a piece between words, before a joining word: [index into p.t], each part at least 12 characters.
function wordCuts(p) {
  const cuts = [], re = /\s+(\S+)/g;
  let m;
  while ((m = re.exec(p.t))) {
    const i = m.index + (m[0].length - m[1].length);
    if (JOIN_WORDS.test(m[1].replace(/[^a-z]/gi, "")) && i >= 12 && p.t.length - i >= 12) cuts.push(i);
  }
  return cuts;
}
function cut(p, i) {
  return [{ t: p.t.slice(0, i).trim(), at: p.at, kind: "word" }, { t: p.t.slice(i).trim(), at: p.at + i, kind: p.kind }];
}

// The pieces to make, in order: [{ t, at, len, pause }]. k: seconds to make one second of speech on this device.
export function planChunks(text, { k = 0.8, speed = 1 } = {}) {
  const ps = pieces(text), out = [];
  const say = (c) => speechSeconds(c.t.length, speed);
  const make = (c) => k * say(c);
  let slack = 0; // seconds of audio queued ahead when the next piece starts being made
  for (let i = 0; i < ps.length; i++) {
    let c = ps[i];
    if (!out.length) {
      // A fast start, without a wait after it: a very short first piece ("Hi!") takes the next one with it (made
      // alone, it would end before the next is ready), and a long one is cut at a joining word, near 40 characters.
      if (c.t.length < 15 && i + 1 < ps.length) { const n = ps[++i]; c = { t: c.t + " " + n.t, at: c.at, kind: n.kind }; }
      if (c.t.length > 45) { const cuts = wordCuts(c), best = cuts.filter((x) => x <= 40).pop() ?? cuts[0]; if (best != null && best <= 60) { const [a, b] = cut(c, best); c = a; ps.splice(i + 1, 0, b); } }
    } else if (make(c) > slack) {
      // Too long to be ready in time: cut it where the first part fits, or, when the wait would be long, at the first cut.
      // Only where the voice is made faster than it is spoken: elsewhere the queue never grows, and cuts only add breaks.
      if (k >= 0.9) { push(c, i); continue; }
      const cuts = wordCuts(c);
      const fit = cuts.filter((x) => k * speechSeconds(x, speed) <= slack).pop();
      const at = fit != null ? fit : make(c) - slack > 0.6 ? cuts[0] : null;
      if (at != null) { const [a, b] = cut(c, at); c = a; ps.splice(i + 1, 0, b); }
    } else {
      // Room to spare: join the next pieces, so there are fewer cuts.
      c = { ...c };
      while (i + 1 < ps.length && c.t.length + 1 + ps[i + 1].t.length <= MAX && k * speechSeconds(c.t.length + 1 + ps[i + 1].t.length, speed) <= slack) {
        const n = ps[++i];
        c = { t: c.t + " " + n.t, at: c.at, kind: n.kind };
      }
    }
    push(c, i);
  }
  return out;
  function push(c, i) {
    const last = i === ps.length - 1;
    const end = last ? String(text).trimEnd().length : ps[i + 1].at;
    const pause = last ? PAUSE.last : PAUSE[c.kind];
    out.push({ t: c.t, at: c.at, len: Math.max(c.t.length, end - c.at), pause });
    slack += say(c) + pause - (out.length > 1 ? make(c) : 0);
  }
}
