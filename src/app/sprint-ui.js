// Sound Sprint, the Play tab's word game: the lobby, a round of ten words and the end screen.
import { app } from "./ctx.js";
import * as G from "../game-ui.js";
import { store, deviceId } from "../platform/storage.js";
import { bumpTally } from "../core/tally.js";
import { norm, words, docId } from "../core/text.js";
import { XP } from "../core/game.js";
import { lessonKey } from "../core/stories.js";
import { pickRound, syllables, saidIt, points, multiplier, wordXp, HEARTS, FAST_MS } from "../core/sprint.js";
import { $, el, setButton, revealCard } from "../ui/dom.js";
import { dict, rec, expectedPhrases, micHelp, startRec, stopRec } from "./mic.js";
import { renderGame } from "./rewards-ui.js";

// ---------- Sound Sprint: say words the way they sound ----------
// Ten words a round, each with its syllables (the stressed one in capitals) and IPA. The model
// voice says the word; the learner presses Say it (the microphone opens only then) and says it.
export let sp = null; // the round being played
export const SP_FROM = { hard: "One of your difficult words", story: "From today's story", review: "A word to review", more: "From an earlier story" };
// Every word the app knows how to say: the learner's difficult words first, then today's story,
// the cards due for review, and the words of earlier stories.
export function sprintPool() {
  const out = [], phon = {};
  const lessons = store.all("lessons").filter((L) => L && lessonKey(L) !== lessonKey(app.lesson));
  const index = (L, from) => {
    (L.vocab || []).forEach((v) => { const k = words(v.word).join(" "); if (!phon[k]) phon[k] = v; out.push({ word: v.word, say: v.say, ipa: v.ipa, es: v.es, meaning: v.meaning, from }); });
    (Array.isArray(L.hard) ? L.hard : []).forEach((x) => { if (!x) return; const k = words(x.word).join(" "); if (!phon[k]) phon[k] = x; out.push({ word: x.word, say: x.say, ipa: x.ipa, from }); });
  };
  const story = []; const keep = out.length;
  if (app.lesson) index(app.lesson, "story");
  story.push(...out.splice(keep));
  lessons.forEach((L) => index(L, "more"));
  const more = out.splice(0);
  const hard = app.hardList().map((t) => { const ph = t.coach || phon[t.word] || {}; return { word: t.word, say: ph.say, ipa: ph.ipa, from: "hard" }; });
  const review = app.dueList().map((v) => ({ word: v.word, say: v.say, ipa: v.ipa, es: v.es, meaning: v.meaning, from: "review" }));
  return [...hard, ...story, ...review, ...more];
}
export function sprintCounts(list) { const c = {}; list.forEach((e) => { c[e.from] = (c[e.from] || 0) + 1; }); return c; }
export function renderSprintInfo(st) {
  const best = st.sprintBest || 0, me = app.session.sprint || {};
  $("spp-x").textContent = best ? "Best score: " + best.toLocaleString("en-US") + (me.plays ? " · " + me.plays + (me.plays === 1 ? " round" : " rounds") + " today" : "") : "Play your first round: about 2 minutes.";
  $("sprint-promo").hidden = !dict;
  if (!sp) renderLobby(st);
}
export function renderLobby(st = app.gameStats()) {
  const me = app.session.sprint || {};
  $("sp-best").textContent = (st.sprintBest || 0).toLocaleString("en-US");
  $("sp-plays").textContent = me.plays || 0;
  $("sp-xp").textContent = Math.min(XP.sprintCap, me.xp || 0) + "/" + XP.sprintCap;
  const round = pickRound(sprintPool(), 1), c = sprintCounts(round), parts = [];
  if (c.hard) parts.push(c.hard + " of your difficult " + (c.hard === 1 ? "word" : "words"));
  if (c.story) parts.push(c.story + " from today's story");
  if (c.review) parts.push(c.review + " to review");
  if (c.more) parts.push(c.more + " from earlier stories");
  $("sp-sources").textContent = round.length ? "Each round mixes " + parts.join(", ") + "." : "";
  setButton($("sp-start"), "gamepad", me.plays ? "Play again" : "Play");
  $("sp-start").disabled = !dict || round.length < 3;
  $("sp-need").hidden = !!dict; $("sp-need").textContent = dict ? "" : micHelp();
}
export function showLobby() { renderLobby(); $("sp-lobby").hidden = false; $("sp-game").hidden = true; $("sp-end").hidden = true; }
export function startSprint() {
  if (!dict) { app.status(micHelp(), { key: "nomic" }); return; }
  const list = pickRound(sprintPool());
  if (list.length < 3) return;
  sp = { list, i: -1, attempt: 1, streak: 0, best: 0, score: 0, hearts: HEARTS, right: 0, xp: 0, results: [], readyAt: 0, busy: false };
  $("sp-lobby").hidden = true; $("sp-end").hidden = true; $("sp-game").hidden = false;
  const dots = $("sp-dots"); dots.textContent = ""; list.forEach(() => dots.appendChild(el("li")));
  $("sp-score").textContent = "0";
  nextWord();
}
export function spWord() { return sp && sp.list[sp.i]; }
export function nextWord() {
  if (!sp) return;
  sp.i++; sp.attempt = 1; sp.busy = false; sp.readyAt = 0;
  if (sp.i >= sp.list.length) { endSprint(); return; }
  const e = spWord(), card = $("sp-card");
  card.className = "sp-card"; void card.offsetWidth; card.classList.add("enter");
  $("sp-from").textContent = SP_FROM[e.from] || "";
  $("sp-word").textContent = e.word;
  const sy = $("sp-say"); sy.textContent = "";
  syllables(e.say).forEach((x, k) => { if (k) sy.appendChild(el("span", "sp-dash", "·")); sy.appendChild(el("span", "syl" + (x.stress ? " stress" : ""), x.t)); });
  sy.hidden = !e.say;
  $("sp-ipa").textContent = e.ipa || ""; $("sp-ipa").hidden = !e.ipa;
  $("sp-es").textContent = e.es || ""; $("sp-es").hidden = !e.es;
  $("sp-heard").textContent = "Listen, then press Say it.";
  $("sp-heard").className = "sp-heard";
  spTop();
  const i = sp.i, g = sp;
  setTimeout(() => { if (sp === g && sp.i === i && !rec) app.say(e.word, 0.9).then(() => { if (sp === g && sp.i === i) sp.readyAt = Date.now(); }); }, 250);
}
export function spTop() {
  Array.from($("sp-hearts").children).forEach((h, k) => h.classList.toggle("on", k < sp.hearts));
  Array.from($("sp-dots").children).forEach((d, k) => {
    const r = sp.results[k];
    d.className = r ? (r.ok ? (r.attempt === 1 ? "ok" : "ok2") : r.skip ? "skip" : "miss") : k === sp.i ? "now" : "";
  });
  $("sp-mult").textContent = "×" + multiplier(sp.streak).toFixed(1).replace(".0", "");
  $("sp-mult").classList.toggle("hot", sp.streak >= 2);
}
export function sprintSay() {
  if (!sp || sp.busy || $("sp-game").hidden) return;
  if (rec) { if (rec.key === "sprint") stopRec("manual"); return; }
  const e = spWord(), pressed = Date.now();
  sp.fast = sp.attempt === 1 && sp.readyAt > 0 && pressed - sp.readyAt <= FAST_MS;
  startRec({ key: "sprint", btn: $("sp-mic"), live: $("sp-heard"), target: words(e.word), phrases: expectedPhrases(e.word), quiet: 5000, short: true, done: sprintTake });
}
export function spFloat(text, cls) {
  const f = el("span", "sp-pts " + (cls || ""), text); $("sp-card").appendChild(f);
  setTimeout(() => f.remove(), 1300);
}
export function sprintTake(text, how, okIdx) {
  if (!sp) return;
  const e = spWord(), card = $("sp-card"), heard = $("sp-heard");
  card.classList.remove("enter", "wrong", "right", "miss"); void card.offsetWidth;
  if (saidIt(e.word, text, okIdx)) {
    const pts = points(sp.attempt, sp.streak, sp.fast);
    sp.score += pts; sp.right++;
    sp.streak = sp.attempt === 1 ? sp.streak + 1 : 0; sp.best = Math.max(sp.best, sp.streak);
    const gx = wordXp(sp.attempt); sp.xp += gx;
    sp.results.push({ e, ok: true, attempt: sp.attempt });
    card.classList.add("right");
    heard.className = "sp-heard ok";
    heard.textContent = sp.attempt === 1 ? (sp.fast ? "Fast and clear!" : sp.streak >= 3 ? sp.streak + " in a row!" : "Clear!") : "Got it on the second try.";
    spFloat("+" + pts, sp.fast ? "fast" : "");
    G.countTo($("sp-score"), sp.score - pts, sp.score, (v) => v.toLocaleString("en-US"));
    G.chime("ok", Math.min(sp.streak, 8) * 2);
    bumpTally(app.session, "sprint", deviceId(), { xp: gx }); app.saveSession(); // per device, so two devices add up
    renderGame({ anchor: $("sp-word"), tune: "none" });
    sp.busy = true; spTop();
    const g = sp; setTimeout(() => { if (sp === g) nextWord(); }, 1050); // only for this round: Exit and Play again starts another
    return;
  }
  sp.streak = 0;
  heard.className = "sp-heard bad";
  if (sp.attempt === 1) {
    sp.attempt = 2;
    card.classList.add("wrong");
    heard.textContent = "Heard “" + text + "”. Listen to the sounds and try again.";
    G.chime("tap");
    const i = sp.i, g = sp;
    setTimeout(() => { if (sp === g && sp.i === i && !rec) app.say(e.word, 0.75).then(() => { if (sp === g && sp.i === i) sp.readyAt = Date.now(); }); }, 450);
    spTop();
    return;
  }
  sp.hearts--; sp.results.push({ e, ok: false });
  card.classList.add("miss");
  heard.textContent = "Heard “" + text + "”. It sounds like " + (e.say || e.ipa) + ". It comes back in your review.";
  G.chime("miss");
  if (app.troub[norm(e.word)] == null && words(e.word).length === 1) { const w = norm(e.word); app.troub[w] = { word: w, misses: 1, hits: 0, last: app.TODAY, heardAs: text }; app.save("words", docId(w), app.troub[w], { stamp: 1 }); app.renderHard(); }
  sp.busy = true; spTop();
  const g = sp, then = sp.hearts <= 0 ? endSprint : nextWord;
  setTimeout(() => { if (sp === g) then(); }, 1800);
}
export function sprintSkip() {
  if (!sp || sp.busy || $("sp-game").hidden) return;
  if (rec && rec.key === "sprint") stopRec("cancel");
  sp.results.push({ e: spWord(), ok: false, skip: true }); sp.streak = 0;
  nextWord();
}
// Leaving a round early: the microphone and the voice stop, the XP already earned stays, and the
// round does not count toward the best score or the rounds played.
export function quitSprint() {
  if (!sp) return;
  if (rec && rec.key === "sprint") stopRec("cancel");
  app.stopAudio();
  sp = null;
  showLobby();
  setTimeout(() => $("sp-start").focus({ preventScroll: true }), 30);
}
export function endSprint() {
  if (!sp) return;
  if (rec && rec.key === "sprint") stopRec("cancel");
  const prevBest = app.gameStats().sprintBest || 0, g = sp;
  bumpTally(app.session, "sprint", deviceId(), { plays: 1, best: g.score, right: g.right });
  app.saveSession();
  sp = null;
  renderGame({ tune: "none" });
  const n = g.list.length, newBest = g.score > prevBest && g.score > 0, perfect = g.right === n;
  $("sp-end-title").textContent = newBest ? "New best score!" : perfect ? "Perfect round!" : g.hearts <= 0 ? "Out of hearts" : "Round complete";
  $("sp-end-text").textContent = perfect ? "Every word said right. Try for a longer streak next time." : g.hearts <= 0 ? "The words you missed are below. Listen to them, then play again." : newBest ? "Beat it next time: say each word on the first try to keep the multiplier growing." : "Your best is " + prevBest.toLocaleString("en-US") + ". Words in a row multiply your points.";
  G.countTo($("sp-final"), 0, g.score, (v) => v.toLocaleString("en-US"));
  $("sp-right").textContent = g.right + "/" + n; $("sp-combo").textContent = g.best;
  $("sp-gain").textContent = "+" + g.xp; $("sp-left").textContent = g.hearts;
  const box = $("sp-review"); box.textContent = "";
  const missed = g.results.filter((r) => !r.ok);
  if (missed.length) box.appendChild(el("p", "sp-rev-h", "Practice these"));
  missed.forEach((r) => {
    const row = el("div", "sp-rev");
    const b = el("button", "pill quiet"); app.listenButton(b, r.e.word, 0.8);
    row.append(el("span", "vword", r.e.word), el("span", "sp-rev-say", r.e.say || ""), el("span", "ipa", r.e.ipa || ""), b);
    box.appendChild(row);
  });
  setButton($("sp-again"), "gamepad", "Play again");
  $("sp-game").hidden = true; $("sp-end").hidden = false; $("sp-lobby").hidden = true;
  $("sp-end").classList.remove("in"); void $("sp-end").offsetWidth; $("sp-end").classList.add("in");
  if (newBest || perfect) { G.burst("top", 130); G.chime("level"); } else G.chime("goal");
  setTimeout(() => $("sp-again").focus({ preventScroll: true }), 60);
}
export function wireSprint() {
  $("sp-start").onclick = startSprint;
  $("sp-again").onclick = startSprint;
  $("sp-back").onclick = () => { showLobby(); revealCard($("sprint")); };
  setButton($("sp-mic"), "mic", "Say it");
  setButton($("sp-slow"), "turtle"); setButton($("sp-skip"), "skip");
  app.listenButton($("sp-listen"), () => (spWord() || {}).word || "", 0.9, () => { if (rec && rec.key === "sprint") stopRec("cancel"); });
  $("sp-mic").onclick = sprintSay;
  $("sp-slow").onclick = () => { const e = spWord(); if (e && !rec) app.say(e.word, 0.6); };
  $("sp-skip").onclick = sprintSkip;
  setButton($("sp-quit"), "close", "Exit");
  $("sp-quit").onclick = quitSprint;
  document.addEventListener("keydown", (e) => {
    if (!$("view-play").classList.contains("on") || $("sp-game").hidden) return;
    if (e.key === "Escape") { e.preventDefault(); quitSprint(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, select, button, a")) return;
    if (e.code === "Space") { e.preventDefault(); sprintSay(); }
    else if (e.key === "l" || e.key === "L") { e.preventDefault(); $("sp-listen").click(); }
    else if (e.key === "s" || e.key === "S") { e.preventDefault(); $("sp-slow").click(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); sprintSkip(); }
  });
}
