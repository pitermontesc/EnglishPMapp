// The weekly review card (Progress tab): Claude reads the last seven days (core/weekly.js) and writes what
// repeats, what moved and what to practice. One review a week is kept on this device; a new week asks for a new one.
import { app } from "./ctx.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { weekFacts, weeklyPrompt, hasWeek, reviewWeek } from "../core/weekly.js";
import { $, setButton, shortDate } from "../ui/dom.js";
import { allMistakes } from "./mistakes-ui.js";

let writing = false;
const facts = () => weekFacts({ sessions: app.allSessions, lessonOf: app.lessonOf, today: app.TODAY, mistakes: allMistakes() });

export function renderWeekly() {
  if (writing) return;
  const saved = getSetting("weekReview", null), week = reviewWeek(app.TODAY), f = facts();
  const fresh = !!(saved && saved.week === week), can = !!app.sample && hasWeek(f);
  $("weekly-text").hidden = !saved; $("weekly-text").textContent = saved ? saved.text : "";
  $("weekly-meta").hidden = !saved;
  $("weekly-meta").textContent = saved ? (fresh ? "This week's review" : "Last review") + " · " + shortDate(saved.from) + " to " + shortDate(saved.to) : "";
  $("weekly-chip").textContent = fresh ? "Week of " + shortDate(week) : saved ? "New week" : "Not written yet";
  $("weekly-chip").className = "chip" + (!fresh && can ? " mark" : "");
  const go = $("weekly-go");
  setButton(go, "sparkles", fresh ? "Write it again" : saved ? "Write this week's review" : "Write my weekly review");
  go.className = fresh ? "pill quiet" : "primary pill";
  go.disabled = !can;
  $("weekly-need").hidden = can;
  $("weekly-need").textContent = !app.sample ? "The weekly review needs your Anthropic API key (Settings)." : "Practice a day or two first: the review needs something to look at.";
}

function write() {
  const f = facts();
  if (writing || !app.sample || !hasWeek(f)) return;
  writing = true;
  const out = $("weekly-text"), go = $("weekly-go");
  out.hidden = false; out.textContent = "Claude is looking at your week…";
  $("weekly-meta").hidden = true;
  go.disabled = true; setButton(go, "dots", "Writing…");
  let failed = "";
  app.sample.ask(weeklyPrompt(f), { effort: "low", skills: ["grammar", "pronunciation"], onText: (u) => { out.textContent = u.text; } })
    .then((text) => { setSettings({ weekReview: { week: reviewWeek(app.TODAY), from: f.from, to: f.to, text: String(text).trim() } }); })
    .catch((e) => { failed = app.aiError(e, "The weekly review"); })
    .finally(() => {
      writing = false; renderWeekly();
      if (failed) { $("weekly-need").hidden = false; $("weekly-need").textContent = failed; }
    });
}

export function wireWeekly() {
  $("weekly-go").onclick = write;
}
