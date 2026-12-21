// Progress tab: how each tricky sound is going week by week (core/sounds.js), and reading speed by day
// (core/pace.js). Both are worked out from the readings already saved.
import { app } from "./ctx.js";
import { soundStats } from "../core/sounds.js";
import { paceByDay, paceLabel } from "../core/pace.js";
import { $, el, es, shortDate } from "../ui/dom.js";
import { rec } from "./mic.js";

const WEEKS = 6;

// One row per sound: its weeks as small columns (the height is the share of words said right), this
// week's number, the change since the first weeks, and the words it missed most (tap one to hear it).
function soundRow(s) {
  const row = el("div", "snd");
  const name = el("div", "snd-name");
  name.append(el("b", "", s.label), es("span", "small", s.es));
  const cols = el("div", "snd-weeks");
  cols.setAttribute("role", "img");
  const said = s.weeks.filter((w) => w.pct != null);
  cols.setAttribute("aria-label", s.label + ": " + (said.length ? said.map((w) => "week of " + shortDate(w.start) + " " + w.pct + "%").join(", ") : "no words yet"));
  s.weeks.forEach((w) => {
    const c = el("span", "snd-col" + (w.pct == null ? " empty" : ""));
    if (w.pct != null) c.style.setProperty("--h", Math.max(6, w.pct) + "%");
    c.title = "Week of " + shortDate(w.start) + ": " + (w.pct == null ? "no words with this sound" : w.pct + "% of " + w.said + (w.said === 1 ? " word" : " words") + " said right");
    cols.appendChild(c);
  });
  const now = el("div", "snd-now");
  now.append(el("b", "", s.pct == null ? "–" : s.pct + "%"), el("span", "small", s.said + (s.said === 1 ? " word" : " words")));
  if (s.trend != null && s.trend !== 0) {
    const t = el("span", "chip " + (s.trend > 0 ? "good" : "miss"), (s.trend > 0 ? "▲ +" : "▼ ") + s.trend);
    t.title = (s.trend > 0 ? "Up " : "Down ") + Math.abs(s.trend) + " points since your first weeks";
    now.appendChild(t);
  }
  row.append(name, cols, now);
  if (s.worst.length) {
    const ws = el("p", "snd-worst small");
    ws.appendChild(el("span", "hint", "Missed most: "));
    s.worst.forEach((w, i) => {
      if (i) ws.appendChild(document.createTextNode(" "));
      const b = el("button", "chip-btn", w); b.title = "Tap to hear it";
      b.onclick = () => { if (!rec) app.say(w, 0.8); };
      ws.appendChild(b);
    });
    row.appendChild(ws);
  }
  return row;
}

function renderSounds() {
  const all = soundStats(app.allSessions, app.lessonOf, app.TODAY, WEEKS), box = $("sounds");
  const list = all.filter((s) => s.said >= 3).sort((a, b) => a.pct - b.pct);
  box.textContent = "";
  list.forEach((s) => box.appendChild(soundRow(s)));
  $("sounds-empty").hidden = list.length > 0;
  const weakest = list[0];
  $("sounds-chip").textContent = weakest ? "Focus: " + weakest.label : "No data yet";
  $("sounds-chip").className = "chip" + (weakest ? " mark" : "");
}

// Words a minute on the last 14 days with readings, with the natural range shaded behind the columns.
function renderPace() {
  const days = paceByDay(app.allSessions).slice(-14), box = $("pace");
  box.textContent = "";
  $("pace-empty").hidden = days.length > 0;
  box.hidden = !days.length;
  const last = days[days.length - 1], lab = last && paceLabel(last.wpm);
  $("pace-chip").textContent = last ? last.wpm + " words/min" : "No data yet";
  $("pace-text").textContent = last ? "Your last story: " + last.wpm + " words a minute, " + lab.label + ". Reading aloud, native speakers are around 150 to 170." : "";
  if (!days.length) return;
  const top = Math.max(200, ...days.map((d) => d.wpm));
  const plot = el("div", "pace-plot");
  plot.setAttribute("role", "img");
  plot.setAttribute("aria-label", "Words a minute by day: " + days.map((d) => shortDate(d.date) + " " + d.wpm).join(", "));
  const band = el("span", "pace-band"); band.style.setProperty("--lo", (150 / top * 100) + "%"); band.style.setProperty("--hi", (170 / top * 100) + "%");
  band.title = "Natural pace: 150 to 170 words a minute";
  plot.appendChild(band);
  days.forEach((d) => {
    const c = el("span", "pace-col" + (d === last ? " last" : ""));
    c.style.setProperty("--h", (d.wpm / top * 100) + "%");
    c.title = shortDate(d.date) + ": " + d.wpm + " words a minute";
    if (d === last) c.appendChild(el("em", "", String(d.wpm)));
    plot.appendChild(c);
  });
  const axis = el("div", "pace-axis small");
  axis.append(el("span", "", shortDate(days[0].date)), el("span", "", shortDate(last.date)));
  box.append(plot, axis);
}

export function renderInsights() {
  if (!$("view-progress").classList.contains("on")) return; // worked out only when the tab is open
  renderSounds(); renderPace();
}
