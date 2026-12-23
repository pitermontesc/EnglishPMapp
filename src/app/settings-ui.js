// The Settings tab: Claude key and model, reading options, goal, sounds, backup and import, device info.
import { app } from "./ctx.js";
import * as G from "../game-ui.js";
import { store, getSetting, setSettings } from "../platform/storage.js";
import { micLog } from "../platform/speech.js";
import { ttsAvailable, setVoicePref, deviceVoices, speak } from "../platform/tts.js";
import { neuralUsable, neuralState, onNeural } from "../platform/neural.js";
import { voiceLabel } from "../core/voices.js";
import { Capacitor } from "@capacitor/core";
import { showBuddy, redrawBuddy, setBuddyKind, buddyName, reactBuddy } from "../buddy.js";
import { byId } from "../season.js";
import { createAI, MODELS, DEFAULT_MODEL } from "../platform/ai.js";
import { saveTextFile } from "../platform/files.js";
import { GOALS } from "../core/game.js";
import { $, el } from "../ui/dom.js";
import { renderGame } from "./rewards-ui.js";
import { dressUp, fillCountry, seasonSetting, wireSpecial, renderSpecial } from "./holidays-ui.js";
import { reminderSetting, askPermission, syncReminder, canRemind } from "./reminder.js";
import { dict } from "./mic.js";
import { recordOn } from "./voice-ui.js";
import { renderLevelSetting, wireLevelSetting } from "./level-ui.js";
import { canRecord } from "../platform/voice-rec.js";

// ---- the voice ----
// "natural" (the neural voice, web only), "auto" (the best system voice) or a system voice's voiceURI.
// The natural voice is the default on a computer's browser; phones keep the system voice unless chosen
// (it downloads about 90 MB), and so do the automated tests.
const WEB = Capacitor.getPlatform() === "web";
const MOBILE = typeof navigator !== "undefined" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
export function voiceSetting() {
  const v = getSetting("voice", WEB && !MOBILE && !navigator.webdriver ? "natural" : "auto");
  return v === "natural" && !WEB ? "auto" : v || "auto";
}
const SAMPLE = "Hi! This is the voice that reads your stories and answers you when you talk.";
const APPLE = Capacitor.getPlatform() === "ios" || (WEB && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
function voiceHint() {
  const h = $("voice-hint"); if (!h) return;
  const pref = voiceSetting(), n = neuralState();
  let t;
  if (pref === "natural") {
    if (!neuralUsable()) t = "This browser cannot make the natural voice (it works in Chrome, Edge and Firefox; if you just updated the app, reload the page once). The best voice of this device speaks for now.";
    else if (n.state === "ready") t = "The natural voice is ready: the same voice as the recorded stories, made on this device. Nothing you hear is sent anywhere.";
    else if (n.state === "failed") t = "The natural voice could not be downloaded. Check the connection and choose it again. The device voice speaks for now.";
    else t = "Downloading the natural voice" + (n.pct ? ": " + n.pct + "%" : "") + ". It is about 90 MB, only once, and then it works offline. Until it is ready, the device voice speaks.";
  } else {
    t = "Recorded stories always use the natural voice; this voice says everything else.";
    if (APPLE) t += " For a more natural one on a Mac, iPhone or iPad: Settings, Accessibility, Spoken Content (Read & Speak), Voices, English, and download a Siri voice or Ava, Zoe or Evan (Premium). Then choose it here.";
    else if (Capacitor.getPlatform() === "android") t += " You can add more natural voices in Android Settings, Accessibility, Text-to-speech output.";
  }
  h.textContent = t;
}
onNeural(() => voiceHint());
async function renderVoice() {
  const sel = $("set-voice"), pref = voiceSetting();
  const voices = await deviceVoices();
  sel.textContent = "";
  const add = (parent, value, label) => { const o = el("option", "", label); o.value = value; parent.appendChild(o); };
  if (WEB) add(sel, "natural", "Natural voice (the same as the recorded stories)");
  add(sel, "auto", "Best voice on this device" + (voices[0] ? ": " + voiceLabel(voices[0].v) : ""));
  if (voices.length > 1) {
    const g = el("optgroup"); g.label = "Voices on this device";
    voices.forEach((x) => add(g, x.v.voiceURI || x.v.name, voiceLabel(x.v)));
    sel.appendChild(g);
  }
  sel.value = pref;
  if (sel.value !== pref) sel.value = "auto";
  voiceHint();
}
function wireVoice() {
  $("set-voice").onchange = () => {
    const v = $("set-voice").value;
    setSettings({ voice: v }); setVoicePref(v); voiceHint();
    speak(SAMPLE, 1);
  };
  $("set-voice-test").onclick = () => speak(SAMPLE, 1);
}

const GOAL_HINT = { 30: "a few sentences", 50: "about 4 sentences", 100: "about 8 sentences", 150: "most of a story" };
export function renderSettings() {
  const sel = $("set-model"); sel.textContent = "";
  MODELS.forEach((m) => { const o = el("option", "", m.label); o.value = m.id; sel.appendChild(o); });
  sel.value = getSetting("model", DEFAULT_MODEL);
  $("set-key").value = getSetting("apiKey", "");
  $("set-auto").checked = getSetting("autoLesson", true);
  $("set-pause").value = getSetting("pause", "long");
  $("set-expect").checked = getSetting("expectWords", true);
  $("set-record-wrap").hidden = !canRecord() || !dict;
  $("set-record").checked = recordOn();
  $("record-hint").textContent = "After each reading, Hear yourself plays your voice and Compare plays it and then the model voice. Recordings stay in memory only while the app is open: nothing is saved or sent." +
    (app.PLATFORM === "web" ? "" : " In the app it starts off: turn it on to try it, and turn it off again if the microphone starts cutting you off.");
  $("set-buddy").checked = getSetting("buddy", true);
  $("set-buddy-kind").value = getSetting("buddyKind", "ravncito"); $("set-buddy-kind").disabled = !$("set-buddy").checked;
  fillCountry();
  $("set-season").value = seasonSetting();
  renderSpecial(); renderReminder();
  const gs = $("set-goal");
  if (!gs.options.length) GOALS.forEach((g) => { const o = el("option", "", g.label + ": " + g.xp + " XP a day (" + GOAL_HINT[g.xp] + ")"); o.value = g.xp; gs.appendChild(o); });
  gs.value = String(app.goal());
  renderLevelSetting();
  $("set-sounds").checked = getSetting("sounds", true);
  renderVoice();
  const chip = $("ai-chip"); chip.textContent = app.sample ? "Connected" : "No API key"; chip.className = "chip " + (app.sample ? "good" : "mark");
  const info = $("dev-info"); info.textContent = "";
  // The iOS build runs on iPhone, iPad and (Designed for iPad) on the Mac.
  const ios = /iPhone/.test(navigator.userAgent) ? "iPhone app" : "iPad or Mac app";
  const platformName = { web: "Web browser", ios, android: "Android app" }[app.PLATFORM] || app.PLATFORM;
  [
    "Platform: " + platformName,
    "Microphone (speech recognition): " + (dict ? "available" : "not available"),
    "Voice (text to speech): " + (ttsAvailable() ? "available" : "not available"),
    "Claude: " + (app.sample ? "connected with " + app.sample.model : "no API key"),
  ].forEach((t) => info.appendChild(el("li", "", t)));
}
export function wireSettings() {
  wireVoice();
  $("set-goal").onchange = () => { setSettings({ dailyGoal: +$("set-goal").value }); renderGame({ silent: true }); };
  $("set-sounds").onchange = () => { setSettings({ sounds: $("set-sounds").checked }); G.setSounds($("set-sounds").checked); G.chime("badge"); };
  $("set-pause").onchange = () => setSettings({ pause: $("set-pause").value });
  $("set-expect").onchange = () => setSettings({ expectWords: $("set-expect").checked });
  $("set-record").onchange = () => setSettings({ recordVoice: $("set-record").checked });
  $("set-buddy").onchange = () => { setSettings({ buddy: $("set-buddy").checked }); showBuddy($("set-buddy").checked); $("set-buddy-kind").disabled = !$("set-buddy").checked; };
  $("set-buddy-kind").onchange = () => {
    setSettings({ buddyKind: $("set-buddy-kind").value }); setBuddyKind($("set-buddy-kind").value);
    $("buddy-btn").setAttribute("aria-label", buddyName() + ", your reading buddy. Tap for a tip.");
    reactBuddy("wave", "Hi, I'm " + buddyName() + "! I'll read along with you.", 3800);
  };
  wireSpecial(); wireLevelSetting();
  const saveReminder = async () => {
    const on = $("set-remind").checked, time = $("set-remind-time").value || "19:00";
    if (on && !reminderSetting().on && !(await askPermission())) {
      $("set-remind").checked = false;
      $("remind-msg").textContent = app.PLATFORM === "web" ? "This browser does not allow notifications for the app. Allow them in the site settings, then try again." : app.PLATFORM === "android" ? "Notifications are off for Daily English. Turn them on in Settings, Apps, Daily English, Notifications, then try again." : "Notifications are off for Daily English. Turn them on in System Settings, Notifications, then try again.";
      return;
    }
    setSettings({ reminder: { on, time } });
    $("remind-msg").textContent = on ? "Reminder on at " + time + " on days you have not practiced yet." : "Reminder off.";
    renderReminder(); syncReminder(true);
  };
  $("set-remind").onchange = saveReminder;
  $("set-remind-time").onchange = saveReminder;
  $("set-season").onchange = () => { setSettings({ season: $("set-season").value }); dressUp(); redrawBuddy(); };
  $("set-country").onchange = () => {
    const was = byId(seasonSetting()), patch = { country: $("set-country").value };
    if (was && was.country) patch.season = "auto"; // a preview of the old country's holiday ends
    setSettings(patch); fillCountry(); $("set-season").value = seasonSetting(); dressUp(); redrawBuddy();
  };
  $("log-copy").onclick = async () => {
    const box = $("log-text"), msg = $("log-msg");
    const text = micLog();
    if (!text) { msg.textContent = "The log is empty. Read a sentence first."; box.hidden = true; return; }
    box.value = text; box.hidden = false;
    try { await navigator.clipboard.writeText(text); msg.textContent = "Copied. Paste it in your message (⌘V)."; }
    catch (e) { box.focus(); box.select(); msg.textContent = "Selected below: press ⌘C to copy it."; }
  };
  $("set-save").onclick = async () => {
    try { await setSettings({ apiKey: $("set-key").value.trim(), model: $("set-model").value, autoLesson: $("set-auto").checked }); }
    catch (e) { $("set-msg").textContent = "Could not save: this device's storage is full. Free some space and try again."; return; }
    app.refreshAI(); renderSettings(); app.updateAIButtons();
    $("set-msg").textContent = app.sample ? "Saved." : "Saved. Without an API key you can still use the starter story and the stories you already have.";
    if (app.sample && app.statusKey === "nokey") app.status(""); // the "add your key" note is done
    if (app.sample && !app.lessonIsToday && getSetting("autoLesson", true)) app.makeLesson();
  };
  $("set-test").onclick = async () => {
    const ai = createAI($("set-key").value.trim(), $("set-model").value);
    if (!ai) { $("set-msg").textContent = "Enter an API key first."; return; }
    $("set-msg").textContent = "Testing…";
    try { await ai.ask("Reply with the single word: ready"); $("set-msg").textContent = "Connected. Press Save to keep this key."; }
    catch (e) {
      $("set-msg").textContent = e && e.code === "bad_key"
        ? "The API key was rejected. Copy it again from console.anthropic.com and paste it here."
        : app.aiError(e, "The test").replace(" could not be created.", " failed.").replace(" in Settings.", " here.");
    }
  };
  $("exp-btn").onclick = async () => {
    try { await saveTextFile("daily-english-backup-" + app.TODAY + ".json", JSON.stringify(store.exportAll(), null, 1)); $("data-msg").textContent = "Backup ready."; }
    catch (e) { $("data-msg").textContent = "The backup could not be saved."; }
  };
  $("imp-btn").onclick = () => $("imp-file").click();
  $("imp-file").onchange = async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (!f) return;
    try {
      const n = await store.importAll(JSON.parse(await f.text()));
      $("data-msg").textContent = "Imported " + n + " records.";
      app.loadFromStore();
    } catch (e) { $("data-msg").textContent = "That file is not a Daily English backup."; }
  };
}

function renderReminder() {
  const r = reminderSetting();
  $("remind-card").hidden = !canRemind();
  $("set-remind").checked = r.on; $("set-remind-time").value = r.time; $("set-remind-time").disabled = !r.on;
  $("remind-hint").textContent = app.PLATFORM === "web"
    ? "In a browser the reminder can only appear while this tab is open. The app for Mac, iPhone or Android reminds you even when it is closed."
    : "A notification at this time on days you have not practiced yet. Practicing earlier takes that day's reminder away.";
}
