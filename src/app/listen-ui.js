// Listening comprehension (Play tab): today's story is played without its text, then three questions check
// that it was understood. The questions come with the story; for older stories Claude writes them on demand.
import { app } from "./ctx.js";
import * as G from "../game-ui.js";
import { cleanQuestions, questionsPrompt, listenScore } from "../core/listen.js";
import { XP } from "../core/game.js";
import { lessonKey } from "../core/stories.js";
import { $, el, es, setButton } from "../ui/dom.js";
import { rec } from "./mic.js";
import { renderGame } from "./rewards-ui.js";

let playing = 0;   // the run of the story being played (0: none)
let asking = null; // the lesson whose questions Claude is writing
let shown = false; // the story's text is visible

const L = () => app.lesson;
const questions = () => cleanQuestions(L() && L().listen);
// Today's answers, when they belong to the story on screen.
function mine() {
  const s = app.session.listen;
  return s && L() && s.lesson === lessonKey(L()) && s.title === (L().title || "") ? s : null;
}

export function renderListen() {
  const lesson = L(); if (!lesson) return;
  $("ls-title").textContent = "Story: " + (lesson.title || "today's story");
  const qs = questions(), box = $("ls-qs"); box.textContent = "";
  const answers = (mine() || {}).answers || {};
  qs.forEach((q, i) => box.appendChild(questionRow(q, i, answers[i])));
  const need = !qs.length;
  $("ls-get").hidden = !need || !app.sample;
  $("ls-get").disabled = asking === lesson;
  setButton($("ls-get"), "sparkles", asking === lesson ? "Writing the questions…" : "Get the questions");
  $("ls-need").hidden = !need || !!app.sample;
  const sc = listenScore(qs, answers);
  $("ls-chip").textContent = qs.length ? sc.done < sc.total ? sc.done + "/" + sc.total + " answered" : sc.right + "/" + sc.total + " right" : "No questions yet";
  $("ls-chip").className = "chip" + (qs.length && sc.done === sc.total ? (sc.right === sc.total ? " good" : " mark") : "");
  renderText();
}
function renderText() {
  const t = $("ls-text"); t.hidden = !shown; t.textContent = "";
  if (shown) (L().sentences || []).forEach((s) => t.appendChild(el("p", "ls-sent", s)));
  setButton($("ls-show"), "eye", shown ? "Hide the text" : "Show the text");
}
function questionRow(q, i, picked) {
  const row = el("div", "drill ls-q");
  row.appendChild(el("div", "q", (i + 1) + ". " + q.q));
  if (q.qEs) row.appendChild(es("div", "small hint", q.qEs));
  const opts = el("div", "row"), note = el("div", "small hint");
  note.tabIndex = -1;
  q.options.forEach((o) => {
    const b = el("button", "opt", o);
    if (picked != null) { b.disabled = true; if (o === q.answer) b.classList.add("right"); else if (o === picked) b.classList.add("wrong"); }
    b.onclick = () => pick(i, o, b);
    opts.appendChild(b);
  });
  if (picked != null) { note.textContent = (picked === q.answer ? "Right. " : "Not quite. ") + q.why; note.className = "small hint answer " + (picked === q.answer ? "good" : "miss"); }
  row.append(opts, note);
  return row;
}
function pick(i, option, btn) {
  const lesson = L(), qs = questions(); if (!lesson || !qs[i]) return;
  const s = mine() || { lesson: lessonKey(lesson), title: lesson.title || "", answers: {}, right: 0 };
  if (s.answers[i] != null) return;
  s.answers = Object.assign({}, s.answers, { [i]: option });
  s.right = listenScore(qs, s.answers).right;
  app.session.listen = s; app.saveSession();
  renderListen();
  // The questions are drawn again, so the button pressed is gone: the focus goes to its note, which says right or not.
  const note = $("ls-qs").children[i] && $("ls-qs").children[i].querySelector(".answer");
  if (note) note.focus({ preventScroll: true });
  const right = option === qs[i].answer;
  renderGame({ anchor: $("ls-qs").children[i] || btn, tune: right ? "perfect" : "tap" });
  if (listenScore(qs, s.answers).done === qs.length && s.right === qs.length) G.burst("top", 90);
}

// Plays every sentence of the story, one after another; pressing the button again stops.
async function playStory(rate) {
  if (playing) { playing = 0; app.stopAudio(); setPlay(false); return; }
  if (rec || !L()) return;
  const me = playing = Date.now(); setPlay(true);
  if (!questions().length && app.sample) getQuestions(); // written while the story plays
  for (const s of L().sentences || []) {
    const how = await app.say(s, rate);
    if (playing !== me || how !== "end") break;
    await new Promise((r) => setTimeout(r, 250));
    if (playing !== me) break;
  }
  if (playing === me) { playing = 0; setPlay(false); }
}
function setPlay(on) { setButton($("ls-play"), on ? "stop" : "headphones", on ? "Stop" : "Play the story"); $("ls-play").classList.toggle("playing", on); }

function getQuestions() {
  const lesson = L();
  if (!lesson || !app.sample || asking === lesson) return;
  // A new try clears the last failure, also when it starts from Play the story and not from the button.
  asking = lesson; $("ls-msg").textContent = ""; renderListen();
  app.sample.askJSON(questionsPrompt(lesson), { effort: "low", skills: [] }).then((out) => {
    const qs = cleanQuestions(out && out.listen);
    if (!qs.length) throw { code: "invalid_json" };
    lesson.listen = qs;
    if (lessonKey(lesson)) app.save("lessons", lessonKey(lesson), lesson);
  }).catch((e) => { if (L() === lesson) $("ls-msg").textContent = app.aiError(e, "The questions"); }) // not under another story
    .finally(() => { if (asking === lesson) asking = null; if (L() === lesson) renderListen(); });
}
// Leaving the tab or a new story stops the playback, and the last failure belongs to the story it was about.
export function stopListen() { if (playing) { playing = 0; app.stopAudio(); setPlay(false); } shown = false; $("ls-msg").textContent = ""; }
export function wireListen() {
  setPlay(false);
  $("ls-play").onclick = () => playStory(app.prefs.slow ? 0.75 : 0.95);
  setButton($("ls-slow"), "turtle"); $("ls-slow").onclick = () => playStory(0.7);
  $("ls-show").onclick = () => { shown = !shown; renderText(); };
  $("ls-get").onclick = getQuestions;
  $("ls-xp").textContent = "+" + XP.listen + " XP for each right answer.";
}
