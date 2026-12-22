// Ask about English: the learner's own questions to Claude (app/ask-ui.js shows them). Pure helpers: the messages
// for a question and its follow-ups, the saved list of earlier questions, and the questions the app writes for
// the learner from a mistake or a word.

export const ASK_MAX = 600;      // characters in one question
export const ASK_KEEP = 20;      // earlier questions kept on the device
export const ASK_CONTEXT = 3;    // earlier questions and answers of the same thread sent with a follow-up
export const ASK_MARK = "The learner asks in the Ask section of the app";

// thread: the questions and answers so far in this thread ({ q, a }); q: the new question.
export function askMessages(thread, q) {
  const msgs = [];
  (thread || []).filter((t) => t && t.q && t.a).slice(-ASK_CONTEXT).forEach((t) => {
    msgs.push({ role: "user", content: ASK_MARK + ":\n" + t.q });
    msgs.push({ role: "assistant", content: t.a });
  });
  msgs.push({ role: "user", content: ASK_MARK + ":\n" + String(q).trim().slice(0, ASK_MAX) });
  return msgs;
}

// The saved list with a new answer first; the same question asked again replaces the older one.
export function keepAsked(log, entry, max = ASK_KEEP) {
  const same = (e) => e && String(e.q).trim().toLowerCase() === String(entry.q).trim().toLowerCase();
  return [entry].concat((log || []).filter((e) => !same(e))).slice(0, max);
}

// "dictionary.cambridge.org" for a link, for the list of sources.
export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
}

// The English sentence after "Pruébalo:" at the end of an answer, to listen to it, or "".
export function tryLine(text) {
  const m = /(?:^|\n)\s*Pruébalo:\s*(.+)\s*$/i.exec(String(text || "").trim());
  return m ? m[1].trim().replace(/^["“]|["”]$/g, "") : "";
}

// The questions the app asks for the learner, from a mistake in the notebook or a word card.
export const mistakeQuestion = (m) => '¿Por qué "' + m.said + '" no está bien y se dice "' + m.fix + '"? Explícame la regla y dame más ejemplos.';
export const wordQuestion = (w) => '¿Cómo se usa "' + w + '"? Dime con qué palabras se combina más y dame ejemplos para el trabajo y el día a día.';
