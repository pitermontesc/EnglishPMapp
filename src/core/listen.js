// Listening comprehension (Play tab): the story is heard without its text, then a few questions check that it
// was understood. The questions come with the story (field "listen") or are asked for later. Pure functions.
export const QUESTIONS = 3;

// The usable questions of a story: a question, 3 or 4 different options and the right one among them.
export function cleanQuestions(list) {
  const out = [];
  for (const q of Array.isArray(list) ? list : []) {
    if (!q || typeof q !== "object") continue;
    const options = Array.isArray(q.options) ? Array.from(new Set(q.options.map((o) => String(o).trim()).filter(Boolean))).slice(0, 4) : [];
    const answer = String(q.answer == null ? "" : q.answer).trim();
    if (!String(q.q || "").trim() || options.length < 3 || !options.includes(answer)) continue;
    out.push({ q: String(q.q).trim(), options, answer, why: String(q.why || "").trim(), qEs: String(q.qEs || "").trim() });
    if (out.length >= QUESTIONS) break;
  }
  return out;
}
// The request for questions about a story that has none yet.
export function questionsPrompt(L) {
  return "Write listening comprehension questions for this short English story, which a Spanish-speaking learner (C1) will hear without seeing the text" + (L.title ? ', "' + L.title + '"' : "") + ":\n" +
    (L.sentences || []).join(" ") + "\n\nReply with only a JSON object with one field:\n" + LISTEN_SPEC;
}
export const LISTEN_SPEC = '"listen": array of 3 listening comprehension questions about the story, in story order, each {"q" (a question in English about a detail or the gist that is clear when heard once),"options" (4 short English answers, only one right),"answer" (the right option, exactly as written in options),"why" (one short English sentence pointing to what the story said),"qEs" (the question in Latin American Spanish)}';

// Right answers so far. answers: { index: option picked }.
export function listenScore(questions, answers) {
  const qs = cleanQuestions(questions);
  let right = 0, done = 0;
  qs.forEach((q, i) => { const a = answers && answers[i]; if (a != null) { done++; if (a === q.answer) right++; } });
  return { right, done, total: qs.length };
}
