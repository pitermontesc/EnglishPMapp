// How hard the daily story is (Settings → Goal and rewards). Automatic by default: before each new story the
// level follows the last finished stories (core/level.js), and the buddy says when it changes.
import { app } from "./ctx.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { reactBuddy } from "../buddy.js";
import { adaptLevel, levelInfo, LEVELS, DEFAULT_LEVEL, UP, DOWN } from "../core/level.js";
import { $, el } from "../ui/dom.js";

const mode = () => String(getSetting("storyLevelMode", "auto"));
const state = () => Object.assign({ level: DEFAULT_LEVEL, since: "" }, getSetting("storyLevel", {}));
// The level the next story is written at (and the voice's pace for it).
export function storyLevel() { return mode() === "auto" ? state().level : Number(mode()); }
export const voiceRate = () => levelInfo(storyLevel()).rate;

// Called right before a new story is asked for. In automatic mode it may move the level one step.
export function adaptBeforeStory() {
  if (mode() !== "auto") return 0;
  const next = adaptLevel(state(), app.allSessions, app.TODAY);
  if (!next.step) return 0;
  setSettings({ storyLevel: { level: next.level, since: next.since } });
  const L = levelInfo(next.level);
  setTimeout(() => reactBuddy(next.step > 0 ? "eureka" : "nod", next.step > 0
    ? "You read your last three stories at " + UP + "% or better. Stories step up to " + L.name + " (" + L.label.toLowerCase() + ")."
    : "The last two stories were tough. The next ones are a little gentler: " + L.name + ".", 6500), 400);
  return next.step;
}

export function renderLevelSetting() {
  const sel = $("set-level");
  if (!sel.options.length) {
    const auto = el("option", "", "Automatic: follows how you read"); auto.value = "auto"; sel.appendChild(auto);
    LEVELS.forEach((L, i) => { const o = el("option", "", L.label + ": " + L.name + " stories"); o.value = String(i); sel.appendChild(o); });
  }
  sel.value = mode();
  const L = levelInfo(storyLevel());
  $("level-hint").textContent = mode() === "auto"
    ? "Now: " + L.name + " (" + L.label.toLowerCase() + "). Three finished stories in a row at " + UP + "% or better make the next ones harder and the voice a little faster; two in a row below " + DOWN + "% make them gentler."
    : "Every new story is written at " + L.name + ". Choose Automatic to let it follow how you read.";
}
export function wireLevelSetting() {
  $("set-level").onchange = () => {
    const v = $("set-level").value;
    // Back to automatic from a fixed level: start from that level, counting only the stories after now.
    if (v === "auto" && mode() !== "auto") setSettings({ storyLevelMode: "auto", storyLevel: { level: Number(mode()), since: app.TODAY } });
    else setSettings({ storyLevelMode: v });
    renderLevelSetting();
  };
}
