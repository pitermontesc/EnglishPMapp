// Sentences to practice (Review tab): story sentences read below 90% come back on later days. The learner
// listens, then presses Repeat: the voice says the sentence once more and the microphone opens right after it,
// so the sentence is said while the model is still in the ear (shadowing). Scheduling is in core/phrases.js.
import { app } from "./ctx.js";
import { store } from "../platform/storage.js";
import { words, percent, grade, align } from "../core/text.js";
import { notePhrase, gradePhrase, duePhrases, phraseId } from "../core/phrases.js";
import { $, el, es, setButton } from "../ui/dom.js";
import { dict, rec, startRec, stopRec, expectedPhrases, micHelp } from "./mic.js";
import { renderGame } from "./rewards-ui.js";
import { keepClip, clipButtons } from "./voice-ui.js";

let phrases = {}; // id → record, as saved in the "phrases" collection
let shadowing = null; // the phrase whose model voice is playing before its take: { id, seq }
let seq = 0;

export function loadPhrases() {
  phrases = {};
  store.all("phrases").forEach((p) => { if (p && p.id) phrases[p.id] = p; });
}
// Called after a story sentence is graded.
export function notePhraseFor(L, idx, pct, missed) {
  const text = L && L.sentences && L.sentences[idx];
  if (!text) return;
  const id = phraseId(text);
  const p = notePhrase(phrases[id] || null, { text, es: (L.sentencesEs || [])[idx] || "", lesson: L.date || "", title: L.title || "", pct, missed, today: app.TODAY });
  if (!p) return;
  phrases[id] = p; app.save("phrases", id, p);
  renderPhrases();
}
export const duePhraseList = () => duePhrases(Object.values(phrases), app.TODAY);
// A try from outside the list (the hands-free round): moves the sentence along like a Repeat would.
export function gradePhraseFor(p, pct) {
  if (!p || !phrases[p.id]) return;
  const next = gradePhrase(phrases[p.id], pct, app.TODAY);
  phrases[p.id] = next; app.save("phrases", p.id, next);
  if (!(app.session.shadowed || []).includes(p.id)) { app.session.shadowed = (app.session.shadowed || []).concat(p.id); app.saveSession(); }
  if (!(rec && /^ph/.test(rec.key || ""))) renderPhrases();
}

// The sentence with its words: the ones missed before underlined; after a take, each word right or wrong.
function sentenceLine(p, result) {
  const line = el("p", "ph-text"), missed = new Set(p.missed || []);
  let k = 0;
  String(p.text).split(/\s+/).forEach((raw, i) => {
    if (i) line.appendChild(document.createTextNode(" "));
    const parts = words(raw), sp = el("span", "sw", raw);
    if (result) { const ok = parts.every(() => result[k++]); if (parts.length) sp.classList.add(ok ? "ok" : "miss"); }
    else if (parts.some((w) => missed.has(w))) sp.classList.add("was");
    sp.onclick = () => { if (!rec && parts.length) app.say(raw.replace(/[^\p{L}\p{N}'’-]/gu, ""), 0.8); };
    line.appendChild(sp);
  });
  return line;
}

function phraseRow(p) {
  const row = el("div", "phrase"), live = el("div", "live");
  live.setAttribute("aria-live", "polite");
  const head = el("div", "ph-head");
  head.appendChild(el("span", "ph-from", (p.title ? "From “" + p.title + "”" : "From a story") + (p.best != null ? " · best " + p.best + "%" : "")));
  const text = sentenceLine(p);
  const tr = p.es ? es("p", "ph-es small", p.es) : null;
  const listen = el("button", "pill"); app.listenButton(listen, p.text, () => (app.prefs.slow ? 0.75 : 0.9));
  const slow = el("button", "icon"); setButton(slow, "turtle"); slow.setAttribute("aria-label", "Listen slowly"); slow.title = "Listen slowly";
  slow.onclick = () => { if (!rec) app.say(p.text, 0.65); };
  const go = el("button", "primary pill"); setButton(go, "mic", "Repeat");
  go.onclick = () => shadow(p, go, live, row);
  const acts = el("div", "word-actions"); acts.append(listen, slow, go);
  row.append(head, text, ...(tr ? [tr] : []), acts, live);
  row._text = text;
  return row;
}

// Listen, then repeat: the voice says the sentence and the microphone opens as soon as it ends.
// Pressing the button again while the voice plays cancels; during the take it stops the take.
async function shadow(p, btn, live, row) {
  if (rec) { if (rec.key === "ph" + p.id) stopRec("manual"); return; }
  if (shadowing && shadowing.id === p.id) { shadowing = null; app.stopAudio(); setButton(btn, "mic", "Repeat"); return; }
  if (!dict) { app.status(micHelp(), { key: "nomic" }); return; }
  const me = { id: p.id, seq: ++seq }; shadowing = me;
  setButton(btn, "speaker", "Listen…"); live.textContent = "Listen to the sentence…";
  const how = await app.say(p.text, app.prefs.slow ? 0.75 : 0.9);
  if (shadowing !== me) return;
  shadowing = null;
  setButton(btn, "mic", "Repeat");
  if (how !== "end") { live.textContent = ""; return; }
  const target = words(p.text);
  startRec({ key: "ph" + p.id, btn, live, target, phrases: expectedPhrases(p.text), record: true, quiet: 6000,
    done: (heard, how2, okIdx, ms, clip) => {
      keepClip(p.text, clip);
      const res = align(target, words(heard)), seen = new Set(okIdx || []);
      const result = target.map((_, i) => !!(res[i] && res[i].ok) || seen.has(i));
      const pct = percent(result.filter(Boolean).length, target.length);
      const next = gradePhrase(p, pct, app.TODAY);
      phrases[p.id] = next; app.save("phrases", p.id, next);
      const first = !(app.session.shadowed || []).includes(p.id);
      if (first) { app.session.shadowed = (app.session.shadowed || []).concat(p.id); app.saveSession(); }
      const fresh = sentenceLine(next, result); row.replaceChild(fresh, row._text); row._text = fresh;
      live.textContent = "";
      live.append(el("span", "chip " + grade(pct), pct + "%"), " ",
        next.retired ? "Read well four times in a row: this sentence leaves the list." : pct >= 90 ? "Well said. It comes back on " + dayName(next.due) + "." : "Heard: “" + heard + "”. It comes back tomorrow; listen and try again now if you like.");
      const mine = clipButtons(p.text, 0.9); if (mine) live.append(" ", mine);
      renderDueChip();
      if (first) renderGame({ anchor: btn, tune: pct >= 90 ? "perfect" : "ok" });
    },
  });
}
const dayName = (key) => new Date(key + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

function renderDueChip() {
  const n = duePhraseList().length;
  $("phrase-chip").textContent = n + " due";
  $("phrase-chip").className = "chip" + (n ? " mark" : "");
}
export function renderPhrases() {
  if (rec && /^ph/.test(rec.key || "")) return; // a take is open in the list: it is redrawn after it
  const due = duePhraseList(), box = $("phrase-list");
  box.textContent = "";
  due.slice(0, 6).forEach((p) => box.appendChild(phraseRow(p)));
  $("phrase-empty").hidden = due.length > 0;
  $("phrase-more").hidden = due.length <= 6;
  $("phrase-more").textContent = due.length > 6 ? (due.length - 6) + " more come up after these." : "";
  renderDueChip();
}
