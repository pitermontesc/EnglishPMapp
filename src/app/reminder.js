// The daily reminder (Settings → Daily reminder). In the Mac app it schedules local notifications for the
// next two weeks (core/remind.js) and takes today's off once the learner practices. In a browser it can only
// notify while the app's tab is open: at the chosen time, if today has no practice yet.
// Permission is asked only when the learner turns the reminder on.
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { app } from "./ctx.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { reminderPlan, parseTime, DAYS, BASE_ID } from "../core/remind.js";

const NATIVE = Capacitor.isNativePlatform();
export const canRemind = () => NATIVE || typeof Notification === "function";

export function reminderSetting() {
  const r = getSetting("reminder", null) || {};
  return { on: !!r.on, time: /^\d{1,2}:\d{2}$/.test(r.time || "") ? r.time : "19:00" };
}
function today() { const st = app.gameStats(); return { practiced: st.today > 0, streak: app.streak() }; }

// Asks for permission to notify. Returns true when allowed.
export async function askPermission() {
  try {
    if (NATIVE) {
      let p = await LocalNotifications.checkPermissions();
      if (p.display !== "granted") p = await LocalNotifications.requestPermissions();
      return p.display === "granted";
    }
    if (typeof Notification !== "function") return false;
    if (Notification.permission === "granted") return true;
    return (await Notification.requestPermission()) === "granted";
  } catch (e) { return false; }
}

// Brings the scheduled notifications in line with the setting and today's practice. Cheap to call often:
// it only reschedules when something that matters changed.
let lastKey = "", busy = Promise.resolve();
export function syncReminder(force) {
  if (!NATIVE) return Promise.resolve();
  const r = reminderSetting(), t = today(), key = JSON.stringify([r, t, app.TODAY]);
  if (key === lastKey && !force) return busy;
  lastKey = key;
  busy = busy.then(async () => {
    try {
      const ids = Array.from({ length: DAYS }, (_, i) => ({ id: BASE_ID + i }));
      await LocalNotifications.cancel({ notifications: ids });
      if (!r.on) return;
      if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
      const plan = reminderPlan(new Date(), r.time, t.practiced, t.streak);
      if (plan.length) await LocalNotifications.schedule({ notifications: plan.map((p) => ({ id: p.id, title: p.title, body: p.body, schedule: { at: p.at, allowWhileIdle: true } })) });
    } catch (e) { lastKey = ""; } // tried again next time
  });
  return busy;
}

// In a browser: once a minute, while the tab is open.
function webCheck() {
  const r = reminderSetting();
  if (!r.on || typeof Notification !== "function" || Notification.permission !== "granted") return;
  if (getSetting("remindShown", "") === app.TODAY) return;
  const [h, m] = parseTime(r.time), now = new Date();
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
  const t = today();
  if (t.practiced) return;
  setSettings({ remindShown: app.TODAY });
  const p = reminderPlan(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0), r.time, false, t.streak, 1)[0];
  try { new Notification(p.title, { body: p.body, icon: "./icons/icon-192.png", tag: "daily-english-reminder" }); } catch (e) { /* not allowed here */ }
}
export function startReminder() {
  if (NATIVE) syncReminder(true);
  else setInterval(webCheck, 60000);
}
