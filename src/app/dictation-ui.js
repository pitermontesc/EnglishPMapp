// Dictation (Play tab): the voice says a sentence from the learner's stories and the learner writes it.
// Five sentences a round, graded word by word (core/dictation.js). No microphone: it works on every device.
import { app } from "./ctx.js";
import { lessonKey } from "../core/stories.js";
import * as G from "../game-ui.js";
import { store, deviceId } from "../platform/storage.js";
import { pickDictation, checkDictation, dictationXp, XP_CAP } from "../core/dictation.js";
import { bumpTally } from "../core/tally.js";
import { grade } from "../core/text.js";
import { $, el, es, setButton, revealCard } from "../ui/dom.js";
import { rec } from "./mic.js";
import { renderGame } from "./rewards-ui.js";

export let dz = null; // the round being played: { list, i, results, xp, checked }

// Today's story first, then the sentences of earlier stories, each with its translation.
function pool() {
  const out = [], add = (L, from) => (L.sentences || []).forEach((text, i) => out.push({ text, es: (L.sentencesEs || [])[i] || "", from, title: L.title || "" }));
  if (app.lesson) add(app.lesson, "story");
  store.all("lessons").filter((L) => L && lessonKey(L) !== lessonKey(app.lesson) && !(L.date > app.TODAY)).forEach((L) => add(L, "more"));
  return out;
}
const sentence = () => dz && dz.list[dz.i];

// The lobby's numbers (rounds, sentences right and XP today); the screens shown stay as they are.
export function renderDictStats() {
  const me = (app.session && app.session.dictation) || {};
  $("dz-plays").textContent = me.plays || 0;
  $("dz-xp").textContent = Math.min(XP_CAP, me.xp || 0) + "/" + XP_CAP;
  $("dz-right").textContent = me.right || 0;
  const n = pickDictation(pool(), 1).length;
  setButton($("dz-start"), "pencil", me.plays ? "Play again" : "Start");
  $("dz-start").disabled = n < 3;
  $("dz-need").hidden = n >= 3;
}
export function showDictLobby() {
  renderDictStats();
  $("dz-lobby").hidden = false; $("dz-game").hidden = true; $("dz-end").hidden = true;
}
function startDict() {
  const list = pickDictation(pool());
  if (list.length < 3) return;
  dz = { list, i: -1, results: [], xp: 0, checked: false };
  const dots = $("dz-dots"); dots.textContent = ""; list.forEach(() => dots.appendChild(el("li")));
  $("dz-lobby").hidden = true; $("dz-end").hidden = true; $("dz-game").hidden = false;
  nextSentence();
}
function play(rate) { const e = sentence(); if (e && !rec) app.say(e.text, rate); }
function nextSentence() {
  if (!dz) return;
  dz.i++; dz.checked = false;
  if (dz.i >= dz.list.length) { endDict(); return; }
  const e = sentence();
  $("dz-pos").textContent = "Sentence " + (dz.i + 1) + " of " + dz.list.length;
  $("dz-from").textContent = e.from === "story" ? "From today's story" : "From “" + (e.title || "an earlier story") + "”";
  const input = $("dz-input"); input.value = ""; input.disabled = false;
  $("dz-result").textContent = ""; $("dz-check").hidden = false; $("dz-next").hidden = true;
  dots();
  setTimeout(() => input.focus({ preventScroll: true }), 30);
  const g = dz, i = dz.i;
  setTimeout(() => { if (dz === g && dz.i === i) play(0.9); }, 300);
}
function dots() {
  Array.from($("dz-dots").children).forEach((d, k) => {
    const r = dz.results[k];
    d.className = r ? (r.pct >= 100 ? "ok" : r.pct >= 80 ? "ok2" : "miss") : k === dz.i ? "now" : "";
  });
}
function check() {
  if (!dz || dz.checked) return;
  const e = sentence(), typed = $("dz-input").value;
  if (!typed.trim()) { $("dz-result").textContent = "Write what you heard first. Press Listen to hear it again."; return; }
  const g = checkDictation(e.text, typed), xp = dictationXp(g.pct);
  dz.checked = true; dz.results.push({ e, pct: g.pct }); dz.xp += xp;
  $("dz-input").disabled = true;
  bumpTally(app.session, "dictation", deviceId(), { xp, right: g.pct >= 80 ? 1 : 0 });
  app.saveSession();
  const box = $("dz-result"); box.textContent = "";
  const head = el("p", "dz-score");
  head.append(el("span", "chip " + grade(g.pct), g.pct + "%"), " ", g.pct >= 100 ? "Perfect!" : g.pct >= 80 ? "Almost all of it." : "Compare it word by word.");
  const line = el("p", "dz-line");
  g.words.forEach((w, k) => {
    if (k) line.appendChild(document.createTextNode(" "));
    const sp = el("span", "sw " + w.state, w.w);
    if (w.state === "close" || w.state === "wrong") sp.title = "You wrote “" + w.typed + "”";
    if (w.state === "missing") sp.title = "Missing";
    line.appendChild(sp);
  });
  box.append(head, line);
  const notes = g.words.filter((w) => w.state === "close" || w.state === "wrong").map((w) => w.typed + " → " + w.w);
  if (notes.length) box.appendChild(el("p", "small hint", "You wrote: " + notes.join(", ") + "."));
  if (g.extra.length) box.appendChild(el("p", "small hint", "Not in the sentence: " + g.extra.join(", ") + "."));
  if (e.es) box.appendChild(es("p", "small", e.es));
  dots();
  $("dz-check").hidden = true; $("dz-next").hidden = false;
  setButton($("dz-next"), "next", dz.i + 1 >= dz.list.length ? "See results" : "Next sentence");
  $("dz-next").focus({ preventScroll: true });
  G.chime(g.pct >= 100 ? "perfect" : g.pct >= 80 ? "ok" : "tap");
  renderGame({ anchor: head, tune: "none" });
}
function endDict() {
  const g = dz; if (!g) return;
  const avg = Math.round(g.results.reduce((a, r) => a + r.pct, 0) / g.results.length);
  bumpTally(app.session, "dictation", deviceId(), { plays: 1, best: avg });
  app.saveSession();
  dz = null;
  renderGame({ tune: "none" });
  const right = g.results.filter((r) => r.pct >= 80).length, n = g.results.length;
  $("dz-end-title").textContent = right === n ? "Sharp ear!" : right >= n / 2 ? "Good listening" : "Round complete";
  $("dz-final").textContent = avg + "%";
  $("dz-end-right").textContent = right + "/" + n; $("dz-gain").textContent = "+" + g.xp;
  const box = $("dz-review"); box.textContent = "";
  const missed = g.results.filter((r) => r.pct < 100);
  if (missed.length) box.appendChild(el("p", "sp-rev-h", "Listen to these again"));
  missed.forEach((r) => {
    const row = el("div", "sp-rev"), b = el("button", "pill quiet");
    app.listenButton(b, r.e.text, 0.9);
    row.append(el("span", "dz-rev-t", r.e.text), b);
    box.appendChild(row);
  });
  $("dz-lobby").hidden = true; $("dz-game").hidden = true; $("dz-end").hidden = false;
  if (right === n) G.burst("top", 110);
  G.chime(right === n ? "level" : "goal");
  setButton($("dz-again"), "pencil", "Play again");
  setTimeout(() => $("dz-again").focus({ preventScroll: true }), 60);
}
function quitDict() {
  if (!dz) return;
  dz = null; app.stopAudio();
  showDictLobby();
}
export function wireDictationGame() {
  $("dz-start").onclick = startDict;
  $("dz-again").onclick = startDict;
  $("dz-back").onclick = () => { showDictLobby(); revealCard($("dictation")); };
  app.listenButton($("dz-listen"), () => (sentence() || {}).text || "", 0.9);
  setButton($("dz-slow"), "turtle");
  $("dz-slow").onclick = () => play(0.65);
  setButton($("dz-quit"), "close", "Exit");
  $("dz-quit").onclick = quitDict;
  setButton($("dz-check"), "check", "Check");
  $("dz-check").onclick = check;
  $("dz-next").onclick = nextSentence;
  $("dz-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (dz && dz.checked) nextSentence(); else check(); }
  });
  document.addEventListener("keydown", (e) => {
    if (!$("view-play").classList.contains("on") || !dz) return;
    if (e.key === "Escape") { e.preventDefault(); quitDict(); return; }
    // After Check, Enter goes on from anywhere in the round (a focused button does it by itself).
    if (e.key === "Enter" && dz.checked && !e.target.closest("button, textarea")) { e.preventDefault(); nextSentence(); }
  });
}
