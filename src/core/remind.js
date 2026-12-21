// The daily reminder's plan: one notification a day at the chosen time, for the next days, skipping today
// once the learner has practiced (or once today's time has passed). Pure: the app schedules what it returns.

export const DAYS = 14;      // notifications planned ahead: if the app is not opened for two weeks, they stop
export const BASE_ID = 7100; // their ids: BASE_ID … BASE_ID + DAYS − 1

// "19:30" → [19, 30], or the default when the text is not a time.
export function parseTime(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
  const h = m ? +m[1] : 19, min = m ? +m[2] : 0;
  return h < 24 && min < 60 ? [h, min] : [19, 0];
}
// now: a Date; practiced: today already has XP; streak: days in a row so far.
export function reminderPlan(now, time, practiced, streak, days = DAYS) {
  const [h, m] = parseTime(time), out = [];
  for (let i = 0; i < days; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (i === 0 && (practiced || at <= now)) continue;
    const body = i === 0 && streak > 0
      ? "Keep your " + streak + "-day streak: read one sentence today."
      : i === 1 && (streak > 0 || practiced) ? "Keep your streak going: today's story is waiting."
      : "Today's story is waiting. One sentence is enough to practice today.";
    out.push({ id: BASE_ID + i, at, title: "Daily English", body });
  }
  return out;
}
