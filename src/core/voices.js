// Choosing the system voice: the most natural American English voice the device has. Apple lists its
// Siri voices ("com.apple.siri.natural…"), then Premium and Enhanced voices, then the small compact ones;
// browsers add their own (Edge's "… Online (Natural)", Chrome's "Google US English"). Novelty voices
// (Bubbles, Zarvox…) and the old Eloquence voices (Eddy, Flo, Grandma…) are never chosen. Pure functions.

const NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|fred|good news|jester|junior|kathy|organ|superstar|ralph|trinoids|whisper|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b|eloquence|novelty/i;
const GOOD_NAMES = /\b(ava|allison|evan|nathan|noelle|nora|aaron|zoe|samantha|susan|tom|joelle|nicky|jenny|aria|guy|michelle)\b/i;

export const isAmerican = (v) => !!v && /^en[-_]us$/i.test(String(v.lang || "").trim());

// Higher is more natural; below 0 means never pick it on its own.
export function voiceScore(v) {
  if (!isAmerican(v)) return -100;
  const id = (v.voiceURI || "") + " " + (v.name || "");
  if (NOVELTY.test(id)) return -50;
  let s = 0;
  if (/siri|\(natural\)|online \(natural\)|neural/i.test(id)) s = 50;
  else if (/premium/i.test(id)) s = 40;
  else if (/enhanced/i.test(id)) s = 30;
  else if (/google us english/i.test(id)) s = 25;
  if (/super-compact/i.test(id)) s -= 6; else if (/compact/i.test(id)) s -= 4;
  if (GOOD_NAMES.test(v.name || "")) s += 5;
  if (v.default) s += 1;
  return s;
}

// The American voices worth offering, best first, each with its index in the list the system gave.
export function rankVoices(list) {
  return (list || []).map((v, index) => ({ v, index, score: voiceScore(v) }))
    .filter((x) => x.score > -50)
    .sort((a, b) => b.score - a.score || String(a.v.name).localeCompare(String(b.v.name)));
}

// The voice to use: the one the learner chose (by voiceURI or name) if the device still has it, else the best.
export function chooseVoice(list, chosen) {
  const all = list || [];
  if (chosen && chosen !== "auto" && chosen !== "natural") {
    const i = all.findIndex((v) => v && (v.voiceURI === chosen || v.name === chosen));
    if (i >= 0) return { v: all[i], index: i };
  }
  const best = rankVoices(all)[0];
  return best ? { v: best.v, index: best.index } : null;
}

// A short label for a voice in Settings: "Nora (Siri)", "Ava (Premium)", "Google US English".
export function voiceLabel(v) {
  const id = String(v.voiceURI || "");
  // Apple names some Siri voices "Voice 4"; the identifier ends with the real name.
  const siriName = /siri/i.test(id) && /^voice \d+$/i.test(String(v.name || "")) ? id.split(".").pop() : "";
  const name = siriName || String(v.name || id || "Voice").replace(/\s*\(English \((?:US|United States)\)\)/i, "");
  const kind = /siri/i.test(id) && !/siri/i.test(name) ? "Siri" : /premium/i.test(id) && !/premium/i.test(name) ? "Premium" : /enhanced/i.test(id) && !/enhanced/i.test(name) ? "Enhanced" : "";
  return kind ? name + " (" + kind + ")" : name;
}
