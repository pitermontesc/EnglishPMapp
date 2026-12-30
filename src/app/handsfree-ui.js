// The hands-free round (Play tab): audio only, for the car or a walk. The app says each sentence, opens the
// microphone, says how it went ("Good.", "Almost. Listen again.") and goes on by itself, so the learner never
// has to look at the screen. Due mistakes and sentences to practice move along as if practiced in Review.
// The round can be paused and resumed with the button, Space, or the headphones' play/pause.
// What to practice and what to say are in core/handsfree.js.
import { app } from "./ctx.js";
import * as G from "../game-ui.js";
import { roundQueue, spokenVerdict, roundSummary, ROUND, TRIES, PASS } from "../core/handsfree.js";
import { words, percent, align, grade } from "../core/text.js";
import { XP } from "../core/game.js";
import { $, el, setButton, revealCard } from "../ui/dom.js";
import { dict, rec, startRec, stopRec, expectedPhrases, micHelp } from "./mic.js";
import { renderGame } from "./rewards-ui.js";
import { dueMistakeList, gradeMistakeFor } from "./mistakes-ui.js";
import { duePhraseList, gradePhraseFor, notePhraseFor } from "./phrases-ui.js";

let round = null; // { queue, at, right, paused, over, resume }
let lock = null;  // the screen wake lock while a round runs

const sentenceRate = () => (app.prefs.slow ? 0.8 : 0.95);
const queueNow = () => roundQueue({ mistakes: dueMistakeList(), phrases: duePhraseList(), story: (app.lesson && app.lesson.sentences) || [] });

export function renderHands() {
  const done = (app.session && app.session.rounds) || [];
  $("hands-n").textContent = done.length;
  $("hands-xp").textContent = Math.min(XP.roundMax, done.length) * XP.round + "/" + XP.roundMax * XP.round;
  if (round) return;
  const n = queueNow().length;
  $("hands-chip").textContent = n ? n + (n === 1 ? " sentence" : " sentences") + " ready" : "Nothing to practice yet";
  $("hands-go").disabled = !dict || !n;
  $("hands-need").hidden = !!dict && !!n;
  $("hands-need").textContent = !dict ? micHelp() : "Open today's story first: the round uses its sentences, your mistakes and your sentences to practice.";
}

// ---- keeping the round going with the screen off or out of sight ----
async function holdScreen() {
  try { if ("wakeLock" in navigator && !lock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } } catch (e) { lock = null; }
}
function releaseScreen() { if (lock) { lock.release().catch(() => {}); lock = null; } }
function mediaKeys(on) {
  if (!("mediaSession" in navigator)) return;
  const set = (k, fn) => { try { navigator.mediaSession.setActionHandler(k, on ? fn : null); } catch (e) { /* not supported */ } };
  set("pause", () => pause()); set("play", () => resume()); set("stop", () => stopRound());
}

// ---- one sentence ----
let pending = null; // resolves the take being listened to
const CUT = { cut: true }; // the take was cancelled from elsewhere (another button's voice, for one)
function listen(text) {
  return new Promise((resolve) => {
    const target = words(text);
    pending = resolve;
    const ok = startRec({ key: "hf", btn: $("hands-mic"), live: $("hands-live"), target, phrases: expectedPhrases(text), quiet: 7000,
      onRecState: (state) => { micState(state); if (state === "idle") setTimeout(afterTake, 0); }, // after done()/onEmpty() when they come
      done: (heard, how, okIdx) => {
        const res = align(target, words(heard)), seen = new Set(okIdx || []);
        const missed = target.filter((_, i) => !((res[i] && res[i].ok) || seen.has(i)));
        settle({ pct: percent(target.length - missed.length, target.length), heard, missed });
      },
      onEmpty: () => settle(null),
    });
    if (!ok) settle(null);
  });
}
function settle(v) { const r = pending; pending = null; if (r) r(v); }
// Once a take has closed. Closing clears the live line, so a pause made while listening says so again.
function afterTake() {
  settle(CUT);
  if (round && round.paused) $("hands-live").textContent = "Paused.";
}
function micState(state) {
  const b = $("hands-mic");
  b.classList.toggle("rec", state === "rec"); b.classList.toggle("closing", state === "closing");
  if (state === "rec") setButton(b, "mic", "Listening…");
  else if (state === "closing") setButton(b, "dots", "Checking…");
  else setButton(b, "mic", "Mic off");
  b.disabled = state !== "rec" && state !== "closing"; // it only listens on the learner's turn
}

function show(item, i, n) {
  $("hands-pos").textContent = "Sentence " + (i + 1) + " of " + n + (item.from === "mistake" ? " · from your notebook" : item.from === "phrase" ? " · to practice" : " · today's story");
  $("hands-text").textContent = item.text;
}
function result(r) {
  const live = $("hands-live"); live.textContent = "";
  if (!r) { live.textContent = "Nothing was heard."; return; }
  live.append(el("span", "chip " + grade(r.pct), r.pct + "%"), " ", r.pct >= PASS ? "Well said." : "Heard: “" + r.heard + "”");
}
// Saves what the round learned about a sentence: its best try.
function note(item, best) {
  if (!best) return;
  if (item.from === "mistake") gradeMistakeFor(item.ref, best.pct);
  else if (item.from === "phrase") gradePhraseFor(item.ref, best.pct);
  else if (app.lesson) notePhraseFor(app.lesson, item.ref, best.pct, best.missed);
}

// Waits while the round is paused. Returns false when the round ended meanwhile.
async function going(me) {
  while (round === me && me.paused) await new Promise((r) => { me.resume = r; });
  return round === me;
}
// Says a line: true when it was said to the end, null when it was cut (the round pauses), false when the round ended.
async function voice(me, text, rate) {
  if (!(await going(me))) return false;
  const how = await app.say(text, rate || 1);
  if (round !== me) return false;
  if (how === "cancelled") { pause(); return null; }
  return true;
}

async function run(me) {
  const n = me.queue.length;
  if ((await voice(me, "Hands-free round. Listen, then repeat after me.")) === false) return;
  for (; me.at < n; me.at++) {
    const item = me.queue[me.at];
    let tries = 0, best = null;
    while (tries < TRIES) {
      if (!(await going(me))) return;
      show(item, me.at, n);
      const said = await voice(me, item.text, sentenceRate());
      if (said === false) return;
      if (said === null) continue; // paused while speaking: say it again after resuming
      const r = await listen(item.text);
      if (round !== me) return;
      if (r === CUT && !me.paused) pause();
      if (me.paused) continue;     // paused while listening: this try does not count
      result(r);
      if (r && (!best || r.pct > best.pct)) best = r;
      const verdict = !r ? (tries + 1 < TRIES ? "I didn't hear you. Once more." : "Let's move on.") : spokenVerdict(r.pct, tries);
      if (r && r.pct >= PASS) { me.right++; G.chime("perfect"); }
      tries++;
      if ((await voice(me, verdict)) === false) return;
      if (r && r.pct >= PASS) break;
    }
    note(item, best);
  }
  finish(me);
}

async function finish(me) {
  const id = "round@" + Date.now();
  app.session.rounds = (app.session.rounds || []).concat(id);
  app.saveSession();
  const text = roundSummary(me.right, me.queue.length);
  $("hands-pos").textContent = "Round complete";
  $("hands-text").textContent = me.right + " of " + me.queue.length + " right";
  $("hands-live").textContent = "";
  G.chime("goal");
  renderGame({ anchor: $("hands-text"), tune: "perfect" });
  await app.say(text, 1);
  if (round === me) end();
}

function start() {
  if (round || !dict) return;
  const queue = queueNow();
  if (!queue.length) { renderHands(); return; }
  app.endFlow(); app.stopAudio();
  round = { queue, at: 0, right: 0, paused: false };
  $("hands-run").hidden = false; $("hands-go").hidden = true; $("hands-ctl").hidden = false;
  $("hands-pos").textContent = "Starting…"; $("hands-text").textContent = ""; $("hands-live").textContent = "";
  setButton($("hands-pause"), "pause", "Pause");
  micState("idle");
  holdScreen(); mediaKeys(true);
  $("hands-chip").textContent = "Round in progress";
  run(round);
}
function pause() {
  const me = round; if (!me || me.paused) return;
  me.paused = true;
  setButton($("hands-pause"), "play", "Resume");
  $("hands-live").textContent = "Paused.";
  if (rec && rec.key === "hf") { stopRec("cancel"); settle(null); }
  app.stopAudio();
}
function resume() {
  const me = round; if (!me || !me.paused) return;
  me.paused = false;
  setButton($("hands-pause"), "pause", "Pause");
  $("hands-live").textContent = "";
  if (me.resume) { const r = me.resume; me.resume = null; r(); }
}
function end() {
  const me = round; round = null;
  if (me && me.resume) me.resume();
  releaseScreen(); mediaKeys(false);
  $("hands-run").hidden = true; $("hands-go").hidden = false; $("hands-ctl").hidden = true;
  renderHands();
}
export function stopRound() {
  if (!round) return;
  if (rec && rec.key === "hf") stopRec("cancel");
  settle(null);
  end();
  app.stopAudio();
}
export const handsBusy = () => !!round;

export function wireHands() {
  setButton($("hands-go"), "walk", "Start the round");
  $("hands-go").onclick = () => { start(); revealCard($("hands")); };
  $("hands-pause").onclick = () => (round && round.paused ? resume() : pause());
  setButton($("hands-stop"), "stop", "Stop");
  $("hands-stop").onclick = stopRound;
  $("hands-mic").onclick = () => { if (rec && rec.key === "hf") stopRec("manual"); };
  document.addEventListener("visibilitychange", () => { if (round && document.visibilityState === "visible") holdScreen(); });
  document.addEventListener("keydown", (e) => {
    if (!round || !$("view-play").classList.contains("on")) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, select, button, a")) return;
    if (e.code === "Space") { e.preventDefault(); round.paused ? resume() : pause(); }
    else if (e.key === "Escape") { e.preventDefault(); stopRound(); }
  });
  micState("idle");
  $("hands-round-n").textContent = ROUND;
}
