// The mistake notebook (Review tab): corrections from Speak freely and from conversations come back here. The
// learner sees what they said and why it was wrong, says the right version aloud, and only then sees it.
// Said right three times in a row, a mistake leaves the notebook. Scheduling is in core/mistakes.js.
import { app } from "./ctx.js";
import { store } from "../platform/storage.js";
import { words, grade, align } from "../core/text.js";
import { noteMistakes, gradeMistake, dueMistakes, scoreFix, GOOD } from "../core/mistakes.js";
import { $, el, es, setButton } from "../ui/dom.js";
import { dict, rec, startRec, stopRec, expectedPhrases, micHelp } from "./mic.js";
import { renderGame } from "./rewards-ui.js";
import { keepClip, clipButtons } from "./voice-ui.js";
import { askAbout } from "./ask-ui.js";
import { mistakeQuestion } from "../core/ask.js";

let book = {}; // id → record, as saved in the "mistakes" collection
const SHOWN = 6;

export function loadMistakes() {
  book = {};
  store.all("mistakes").forEach((m) => { if (m && m.id) book[m.id] = m; });
}
// Keeps new corrections (from Speak freely: source "speak"; from a conversation: "talk:<scene title>").
// Returns how many were added.
export function noteMistakesFor(fixes, source) {
  const fresh = noteMistakes(book, fixes, app.TODAY, source);
  fresh.forEach((m) => { book[m.id] = m; app.save("mistakes", m.id, m); });
  if (fresh.length) renderMistakes();
  return fresh.length;
}
export const allMistakes = () => Object.values(book);
export const dueMistakeList = () => dueMistakes(Object.values(book), app.TODAY);
// A try from outside the notebook (the hands-free round): moves the mistake along like Say it right would.
export function gradeMistakeFor(m, pct) {
  const cur = m && book[m.id]; if (!cur) return;
  const next = gradeMistake(cur, pct, app.TODAY);
  book[m.id] = next; app.save("mistakes", m.id, next);
  if (pct >= GOOD && !(app.session.corrected || []).includes(m.id)) { app.session.corrected = (app.session.corrected || []).concat(m.id); app.saveSession(); }
  renderMistakes();
}
// The right versions still being learned, for the story request (Claude can use them naturally).
export const openFixes = (n = 4) => Object.values(book).filter((m) => !m.retired).sort((a, b) => (a.added < b.added ? 1 : -1)).slice(0, n).map((m) => m.fix);

const fromLabel = (m) => (m.source || "").startsWith("talk:") ? "From a conversation: " + m.source.slice(5) : "From Speak freely";
const dayName = (key) => new Date(key + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

// The right version, word by word: after a try, each word heard or not.
function fixLine(m, heard) {
  const line = el("p", "mk-fix");
  const target = words(m.fix), res = heard != null ? align(target, words(heard)) : null;
  let k = 0;
  String(m.fix).split(/\s+/).forEach((raw, i) => {
    if (i) line.appendChild(document.createTextNode(" "));
    const parts = words(raw), sp = el("span", "sw", raw);
    if (res && parts.length) { const ok = parts.every(() => { const r = res[k++]; return r && r.ok; }); sp.classList.add(ok ? "ok" : "miss"); }
    line.appendChild(sp);
  });
  return line;
}

function mistakeRow(m) {
  const row = el("div", "mistake"), live = el("div", "live");
  live.setAttribute("aria-live", "polite");
  row.appendChild(el("p", "ph-from", fromLabel(m) + (m.tries ? " · tried " + m.tries + (m.tries === 1 ? " time" : " times") : "")));
  const said = el("p", "mk-said"); said.append(el("span", "mk-k", "You said"), " ", el("s", "", m.said));
  row.appendChild(said);
  if (m.why) row.appendChild(es("p", "mk-why small", m.why));
  const answer = el("div", "mk-answer"); answer.hidden = true;
  const say = el("button", "primary pill"); setButton(say, "mic", "Say it right");
  const show = el("button", "pill quiet"); setButton(show, "eye", "Show the right version");
  const acts = el("div", "word-actions"); acts.append(say, show);
  row.append(acts, answer, live);
  let peeked = false;
  const reveal = (heard) => {
    answer.textContent = "";
    answer.append(el("span", "mk-k", "Right version"), fixLine(m, heard));
    const listen = el("button", "pill"); app.listenButton(listen, m.fix, 0.9);
    const tools = el("div", "row"); tools.appendChild(listen);
    const mine = heard != null ? clipButtons(m.fix, 0.9) : null; if (mine) tools.appendChild(mine);
    if (app.sample) { const why = el("button", "pill quiet mk-ask"); setButton(why, "ask", "Ask Claude why"); why.onclick = () => askAbout(mistakeQuestion(m)); tools.appendChild(why); }
    answer.appendChild(tools);
    answer.hidden = false;
  };
  show.onclick = () => { peeked = true; reveal(null); show.hidden = true; };
  say.onclick = () => {
    if (rec) { if (rec.key === "mk" + m.id) stopRec("manual"); return; }
    if (!dict) { app.status(micHelp(), { key: "nomic" }); return; }
    startRec({ key: "mk" + m.id, btn: say, live, target: words(m.fix), phrases: expectedPhrases(m.fix), record: true, quiet: 6000,
      done: (heard, how, okIdx, ms, clip) => {
        keepClip(m.fix, clip);
        const pct = scoreFix(m.fix, heard), right = pct >= GOOD;
        // Looking at the answer first makes it practice: the try does not move the mistake along.
        const next = peeked ? m : gradeMistake(m, pct, app.TODAY);
        if (!peeked) { book[m.id] = next; app.save("mistakes", m.id, next); Object.assign(m, next); }
        const first = right && !peeked && !(app.session.corrected || []).includes(m.id);
        if (first) { app.session.corrected = (app.session.corrected || []).concat(m.id); app.saveSession(); }
        reveal(heard); show.hidden = true;
        live.textContent = "";
        live.append(el("span", "chip " + grade(pct), pct + "%"), " ",
          !right ? "Heard: “" + heard + "”. Listen to the right version and try again." :
          peeked ? "Well said. Next time try it before looking." :
          next.retired ? "Right three times in a row: this mistake leaves your notebook." : "Right! It comes back on " + dayName(next.due) + ".");
        renderChip();
        if (first) renderGame({ anchor: say, tune: "perfect" });
      },
    });
  };
  return row;
}

function renderChip() {
  const n = dueMistakeList().length;
  $("mistake-chip").textContent = n + " due";
  $("mistake-chip").className = "chip" + (n ? " mark" : "");
}
export function renderMistakes() {
  if (rec && /^mk/.test(rec.key || "")) return; // a take is open in the list: it is redrawn after it
  const due = dueMistakeList(), box = $("mistake-list");
  box.textContent = "";
  due.slice(0, SHOWN).forEach((m) => box.appendChild(mistakeRow(m)));
  const total = Object.values(book).filter((m) => !m.retired).length;
  $("mistake-empty").hidden = due.length > 0;
  $("mistake-empty").textContent = total ? "Nothing due today. " + total + (total === 1 ? " mistake is" : " mistakes are") + " in your notebook for the coming days." : "No mistakes yet. After Speak freely or a conversation, ask for feedback: each correction is kept here to practice.";
  $("mistake-more").hidden = due.length <= SHOWN;
  $("mistake-more").textContent = due.length > SHOWN ? (due.length - SHOWN) + " more come up after these." : "";
  renderChip();
}
