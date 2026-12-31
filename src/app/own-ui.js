// Your own text (Play tab): the learner pastes an email, a presentation or what to say in a meeting, and reads
// it aloud sentence by sentence with the same grading as the story. The text stays on this device; sentences
// read below 90% go to Sentences to practice, like the story's.
import { app } from "./ctx.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { words, percent, grade, align } from "../core/text.js";
import { splitSentences, leftOutNote, MAX_CHARS, MAX_SENTENCES } from "../core/own.js";
import { phraseId } from "../core/phrases.js";
import { XP } from "../core/game.js";
import { $, el, setButton } from "../ui/dom.js";
import { dict, rec, startRec, stopRec, expectedPhrases, micHelp } from "./mic.js";
import { renderGame } from "./rewards-ui.js";
import { notePhraseFor } from "./phrases-ui.js";
import { keepClip, clipButtons } from "./voice-ui.js";

let sentences = [];
const results = {}; // sentence → { pct, heard, ok } for this visit
const TITLE = "Your own text";

function sentenceLine(text, r) {
  const line = el("p", "own-text");
  const target = words(text), res = r ? align(target, words(r.heard)) : null, seen = new Set((r && r.ok) || []);
  let k = 0;
  String(text).split(/\s+/).forEach((raw, i) => {
    if (i) line.appendChild(document.createTextNode(" "));
    const parts = words(raw), sp = el("span", "sw", raw);
    if (res && parts.length) { const ok = parts.every(() => { const at = k++; return (res[at] && res[at].ok) || seen.has(at); }); sp.classList.add(ok ? "ok" : "miss"); }
    sp.onclick = () => { if (!rec && parts.length) app.say(raw.replace(/[^\p{L}\p{N}'’-]/gu, ""), 0.8); };
    line.appendChild(sp);
  });
  return line;
}

function row(text, idx) {
  const li = el("li", "own-row"), live = el("div", "live");
  live.setAttribute("aria-live", "polite");
  const r = results[text];
  let line = sentenceLine(text, r);
  const listen = el("button", "pill"); app.listenButton(listen, text, () => (app.prefs.slow ? 0.75 : 0.95));
  const slow = el("button", "icon"); setButton(slow, "turtle"); slow.setAttribute("aria-label", "Listen slowly"); slow.title = "Listen slowly";
  slow.onclick = () => { if (!rec) app.say(text, 0.65); };
  const read = el("button", "primary pill"); setButton(read, "mic", r ? "Read again" : "Read");
  const acts = el("div", "word-actions"); acts.append(listen, slow, read);
  const paint = (res) => {
    live.textContent = "";
    if (!res) return;
    live.append(el("span", "chip " + grade(res.pct), res.pct + "%"), " ", res.pct >= 90 ? "Well read." : "Heard: “" + res.heard + "”. Tap a red word to hear it.");
    const mine = clipButtons(text, () => (app.prefs.slow ? 0.75 : 0.95)); if (mine) live.append(" ", mine);
  };
  read.onclick = () => {
    if (rec) { if (rec.key === "own" + idx) stopRec("manual"); return; }
    if (!dict) { app.status(micHelp(), { key: "nomic" }); return; }
    const target = words(text);
    startRec({ key: "own" + idx, btn: read, live, target, phrases: expectedPhrases(text), record: true, quiet: 6000,
      done: (heard, how, okIdx, ms, clip) => {
        keepClip(text, clip);
        const res = align(target, words(heard)), seen = new Set(okIdx || []);
        const hit = target.filter((_, i) => (res[i] && res[i].ok) || seen.has(i)).length, pct = percent(hit, target.length);
        results[text] = { pct, heard, ok: okIdx || [] };
        const fresh = sentenceLine(text, results[text]); li.replaceChild(fresh, line); line = fresh;
        setButton(read, "mic", "Read again");
        paint(results[text]);
        notePhraseFor({ sentences, title: TITLE, date: "" }, idx, pct, target.filter((_, i) => !((res[i] && res[i].ok) || seen.has(i))));
        const id = phraseId(text), first = !(app.session.own || []).includes(id);
        if (first) { app.session.own = (app.session.own || []).concat(id); app.saveSession(); }
        renderCount();
        if (first) renderGame({ anchor: read, tune: pct >= 90 ? "perfect" : "ok" });
      },
    });
  };
  li.append(el("span", "own-n", String(idx + 1)), line, acts, live);
  paint(r);
  return li;
}

function renderCount() {
  const done = sentences.filter((s) => results[s]).length;
  $("own-chip").textContent = sentences.length ? done + "/" + sentences.length + " read" : "Paste a text";
  const xp = Math.min(XP.ownCap, ((app.session && app.session.own) || []).length * XP.own);
  $("own-xp").textContent = xp + "/" + XP.ownCap + " XP today";
}
function practice() {
  const text = $("own-input").value;
  const all = splitSentences(text, Infinity);
  sentences = all.slice(0, MAX_SENTENCES);
  setSettings({ ownText: text.slice(0, MAX_CHARS) });
  const list = $("own-list"); list.textContent = "";
  sentences.forEach((s, i) => list.appendChild(row(s, i)));
  $("own-msg").textContent = sentences.length ? leftOutNote(all.length) : "Paste or write a few English sentences first.";
  $("own-reading").hidden = !sentences.length;
  renderCount();
  if (sentences.length) list.firstChild.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
}
export function renderOwn() { renderCount(); }
export function wireOwn() {
  const input = $("own-input");
  input.maxLength = MAX_CHARS;
  input.value = getSetting("ownText", "");
  setButton($("own-go"), "filetext", "Practice this text");
  $("own-go").onclick = practice;
  const count = () => { $("own-count").textContent = input.value.length + "/" + MAX_CHARS; };
  // Clearing also empties the note and the character count (setting the value by code fires no input event).
  $("own-clear").onclick = () => { input.value = ""; setSettings({ ownText: "" }); sentences = []; $("own-list").textContent = ""; $("own-reading").hidden = true; $("own-msg").textContent = ""; count(); renderCount(); input.focus(); };
  input.addEventListener("input", count);
  count();
}
