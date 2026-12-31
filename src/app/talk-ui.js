// Conversations (Play tab): Claude plays a character (a team lead at the standup, a waiter, an interviewer…)
// and speaks each line; the learner answers aloud. After a few turns Claude gives feedback, and its corrections
// go to the mistake notebook. Scenes and requests are in core/roleplay.js.
import { app } from "./ctx.js";
import * as G from "../game-ui.js";
import { SCENES, TURNS, sceneOf, storyScene, customScene, CUSTOM_MAX, turnPrompt, talkFeedbackPrompt, cleanLine } from "../core/roleplay.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { splitFeedback, visibleFeedback } from "../core/mistakes.js";
import { XP } from "../core/game.js";
import { $, el, es, setButton, revealCard } from "../ui/dom.js";
import { dict, rec, startRec, stopRec, micHelp } from "./mic.js";
import { renderGame } from "./rewards-ui.js";
import { noteMistakesFor } from "./mistakes-ui.js";

export let talk = null; // the conversation going on: { scene, history, busy, seq }
const MIN_TURNS = 2;    // answers needed before feedback

const MINE_MAX = 6; // situations of the learner's own kept on this device, newest first
const mine = () => (getSetting("talkMine", []) || []).map(customScene).filter(Boolean);
const scenes = () => { const s = storyScene(app.lesson); return s ? SCENES.concat([s]) : SCENES.slice(); }; // the grid; the learner's own are listed below it
const youTurns = () => (talk ? talk.history.filter((t) => t.by === "you").length : 0);

export function renderTalkLobby() {
  const done = (app.session && app.session.talks) || [];
  $("talk-n").textContent = done.length;
  $("talk-xp").textContent = Math.min(XP.talkMax, done.length) * XP.talk + "/" + XP.talkMax * XP.talk;
  const box = $("talk-scenes"); box.textContent = "";
  const can = !!(app.sample && dict);
  scenes().forEach((s) => {
    const b = el("button", "talk-scene");
    b.append(el("span", "ts-t", s.title), es("span", "ts-es", s.es));
    b.disabled = !can;
    b.onclick = () => startTalk(s.id);
    box.appendChild(b);
  });
  renderMine(can);
  $("talk-need").hidden = can;
  $("talk-need").textContent = !app.sample ? "Conversations need your Anthropic API key (Settings)." : micHelp();
}
// The learner's own situations: one per line, each to play again or to remove.
function renderMine(can) {
  const box = $("talk-mine"); box.textContent = "";
  mine().forEach((s) => {
    const row = el("div", "talk-mine-row");
    const b = el("button", "talk-scene mine"); b.append(el("span", "ts-t", s.title), el("span", "ts-es", "Your situation"));
    b.title = s.text; b.disabled = !can; b.onclick = () => startTalk(s.id);
    const x = el("button", "icon quiet"); setButton(x, "close"); x.setAttribute("aria-label", "Remove “" + s.title + "”"); x.title = "Remove";
    x.onclick = () => { setSettings({ talkMine: (getSetting("talkMine", []) || []).filter((t) => customScene(t).id !== s.id) }); renderTalkLobby(); };
    row.append(b, x); box.appendChild(row);
  });
  $("talk-own-input").disabled = !can; $("talk-own-go").disabled = !can;
}
function startOwn() {
  const input = $("talk-own-input"), s = customScene(input.value);
  if (!s) { $("talk-own-msg").textContent = "Describe the situation in a few words, in English or Spanish."; input.focus(); return; }
  $("talk-own-msg").textContent = "";
  const kept = (getSetting("talkMine", []) || []).filter((t) => customScene(t) && customScene(t).id !== s.id);
  setSettings({ talkMine: [s.text].concat(kept).slice(0, MINE_MAX) });
  input.value = "";
  startTalk(s.id);
}
export function showTalkLobby() {
  renderTalkLobby();
  $("talk-lobby").hidden = false; $("talk-game").hidden = true; $("talk-done").hidden = true;
}

function bubble(t) {
  const b = el("div", "bubble " + (t.by === "you" ? "you" : "bot"));
  b.appendChild(el("p", "bb-text", t.text));
  if (t.by === "bot" && t.text) { const l = el("button", "pill quiet"); app.listenButton(l, t.text, 0.95); b.appendChild(l); }
  return b;
}
function renderLog() {
  const log = $("talk-log"); log.textContent = "";
  talk.history.forEach((t) => log.appendChild(bubble(t)));
  const n = youTurns();
  $("talk-pos").textContent = "Answer " + Math.min(n + 1, TURNS) + " of " + TURNS;
  $("talk-finish").disabled = n < MIN_TURNS || talk.busy;
  $("talk-mic").disabled = talk.busy || talk.over;
  requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
}
function setMic(state) {
  const b = $("talk-mic");
  b.classList.toggle("rec", state === "rec"); b.classList.toggle("closing", state === "closing");
  if (state === "rec") setButton(b, "stop", "Done");
  else if (state === "closing") setButton(b, "dots", "Checking…");
  else setButton(b, "mic", "Answer");
}

function startTalk(id) {
  const scene = sceneOf(id) || scenes().concat(mine()).find((s) => s.id === id);
  if (!scene || !app.sample) return;
  talk = { scene, history: [], busy: false, over: false, seq: 0 };
  $("talk-title").textContent = scene.title;
  $("talk-live").textContent = "";
  $("talk-lobby").hidden = true; $("talk-done").hidden = true; $("talk-game").hidden = false;
  setMic("idle");
  if (scene.first) botLine(scene.first);
  else askNext(false);
}
// The character's line: shown, then spoken; the Answer button invites the reply.
async function botLine(text) {
  const me = talk; if (!me) return;
  me.history.push({ by: "bot", text });
  renderLog();
  await app.say(text, 0.95);
  if (talk !== me) return;
  if (me.over) { finishTalk(); return; }
  const b = $("talk-mic"); b.classList.remove("nudge"); void b.offsetWidth; b.classList.add("nudge");
}
function askNext(last) {
  const me = talk; if (!me) return;
  me.busy = true; const seq = ++me.seq;
  const wait = { by: "bot", text: "" }; me.history.push(wait);
  renderLog();
  const live = $("talk-log").lastChild.querySelector(".bb-text"); live.textContent = "…";
  app.sample.ask(turnPrompt(me.scene, me.history.filter((t) => t !== wait), last), { effort: "low", skills: ["conversation", "workplace"], onText: (u) => { if (talk === me && me.seq === seq) live.textContent = cleanLine(u.text) || "…"; } })
    .then((text) => {
      if (talk !== me || me.seq !== seq) return;
      me.history.pop(); me.busy = false;
      if (last) me.over = true;
      botLine(cleanLine(text) || "Sorry, could you say that again?");
    })
    .catch((e) => {
      if (talk !== me) return;
      me.history.pop(); me.busy = false; renderLog();
      $("talk-live").textContent = app.aiError(e, "The reply").replace(" could not be created.", " did not arrive.");
      const again = el("button", "pill", "Try again"); again.onclick = () => { $("talk-live").textContent = ""; askNext(last); };
      $("talk-live").append(" ", again);
    });
}
function answer() {
  if (!talk || talk.busy || talk.over) return;
  if (rec) { if (rec.key === "talk") stopRec("manual"); return; }
  if (!dict) { app.status(micHelp(), { key: "nomic" }); return; }
  const me = talk;
  // The answer is sent by itself after a pause (Done sends it at once).
  startRec({ key: "talk", btn: $("talk-mic"), live: $("talk-live"), onRecState: setMic, free: 2500,
    done: (text) => {
      if (talk !== me) return;
      me.history.push({ by: "you", text });
      renderLog();
      askNext(youTurns() >= TURNS);
    },
  });
}
function finishTalk() {
  const me = talk; if (!me || me.finishing) return;
  if (rec && rec.key === "talk") stopRec("cancel");
  if (youTurns() < MIN_TURNS) { $("talk-live").textContent = "Answer at least " + MIN_TURNS + " times to get feedback."; return; }
  me.finishing = true; me.seq++; me.busy = true; app.stopAudio();
  $("talk-game").hidden = true; $("talk-done").hidden = false;
  $("talk-done-title").textContent = me.scene.title;
  $("talk-saved").textContent = "";
  askFeedback(me, me.scene.id + "@" + Date.now());
  setButton($("talk-again"), "talk", "New conversation");
}
// Claude's feedback on the conversation. When it fails, Try again asks once more with the same conversation:
// the answers given are not lost, and their corrections still reach the notebook.
function askFeedback(me, id) {
  const out = $("talk-feedback"); out.textContent = "Claude is reading your conversation…";
  app.sample.ask(talkFeedbackPrompt(me.scene, me.history), { effort: "low", skills: ["grammar", "vocabulary"], onText: (u) => { out.textContent = visibleFeedback(u.text); } })
    .then((full) => {
      const fb = splitFeedback(full);
      out.textContent = fb.shown;
      const n = noteMistakesFor(fb.fixes, "talk:" + me.scene.title);
      $("talk-saved").textContent = n ? (n === 1 ? "1 correction was added to your mistake notebook. Practice it in Review." : n + " corrections were added to your mistake notebook. Practice them in Review.") : "";
      app.session.talks = (app.session.talks || []).concat(id);
      app.saveSession();
      renderGame({ anchor: $("talk-done-title"), tune: "perfect" });
      G.chime("goal");
    })
    .catch((e) => {
      if ($("talk-done").hidden) return; // the learner has left this screen
      out.textContent = app.aiError(e, "The feedback");
      const again = el("button", "pill", "Try again"); again.id = "talk-retry";
      again.onclick = () => askFeedback(me, id);
      out.append(" ", again); again.focus({ preventScroll: true });
    })
    .finally(() => { if (talk === me) talk = null; });
}
function quitTalk() {
  if (!talk) return;
  if (rec && rec.key === "talk") stopRec("cancel");
  talk = null; app.stopAudio();
  showTalkLobby();
}
export function wireTalk() {
  setButton($("talk-quit"), "close", "Exit");
  $("talk-quit").onclick = quitTalk;
  $("talk-mic").onclick = answer;
  const own = $("talk-own-input"); own.maxLength = CUSTOM_MAX;
  setButton($("talk-own-go"), "send", "Start");
  $("talk-own-go").onclick = startOwn;
  own.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); startOwn(); } });
  setButton($("talk-finish"), "flag", "Finish and get feedback");
  $("talk-finish").onclick = () => { if (talk) { talk.over = true; finishTalk(); } };
  $("talk-again").onclick = () => { showTalkLobby(); revealCard($("talk")); };
  $("talk-back").onclick = () => { showTalkLobby(); revealCard($("talk")); };
  document.addEventListener("keydown", (e) => {
    if (!$("view-play").classList.contains("on") || !talk || $("talk-game").hidden) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, select, button, a")) return;
    if (e.code === "Space") { e.preventDefault(); answer(); }
    else if (e.key === "Escape") { e.preventDefault(); quitTalk(); }
  });
}
