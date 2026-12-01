// Names a pre-recorded voice clip after the text it says, so the app and the
// recording script (scripts/make-audio.mjs) agree without a lookup table of texts.
// Case and spacing do not change the key: "The cat." and "the  cat." share a clip.

export function normalizeSpoken(text) {
  return String(text).replace(/\s+/g, " ").trim().toLowerCase();
}

// cyrb53: a fast 53-bit string hash, written out in base 36.
export function audioKey(text) {
  const s = normalizeSpoken(text);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// The word a tap on a story token says (same cleanup as the reader's tap handler).
export function tappedWord(raw) {
  return String(raw).replace(/[^\w'’-]+/g, " ").trim();
}

// Every text a lesson can speak with a recorded clip, in the exact form the app passes to speak().
export function spokenTexts(L) {
  const out = new Set();
  const add = (t) => { if (t && normalizeSpoken(t)) out.add(t); };
  (L.sentences || []).forEach((s) => { add(s); String(s).split(/\s+/).forEach((raw) => add(tappedWord(raw))); });
  (L.vocab || []).forEach((v) => { add(v.word); add(v.word + ". " + (v.example || "")); });
  ((L.focus && L.focus.items) || []).forEach((it) => add(it.text));
  return [...out];
}
