// Sync between devices through a secret gist on the learner's GitHub (merging rules in core/sync.js).
import { app } from "./ctx.js";
import { store, getSetting, setSettings } from "../platform/storage.js";
import { findGist, readGist, createGist, writeGist } from "../platform/gist.js";
import { mergeSides } from "../core/sync.js";
import { $ } from "../ui/dom.js";
import { rec } from "./mic.js";

// ---------- sync between devices: a secret gist on the learner's GitHub ----------
// Each write is sent a few seconds later; the app takes in what changed elsewhere when it opens,
// when it comes back to the front and on Sync now. The newer record wins, and a day's
// session read on two devices keeps both (core/sync.js).
let syncing = null, syncAgain = false, syncTimer = 0, syncAt = 0;
export const syncToken = () => getSetting("syncToken", "");
export function syncNow() {
  const token = syncToken(); if (!token) return Promise.resolve(null);
  if (syncing) { syncAgain = true; return syncing; }
  clearTimeout(syncTimer); syncTimer = 0;
  const p = (async () => {
    let id = getSetting("syncGist", ""), remote = null;
    if (id) { try { remote = await readGist(token, id); } catch (e) { if (!e || e.code !== "not_found") throw e; id = ""; } }
    if (!id) { const g = await findGist(token); if (g) { id = g.id; await setSettings({ syncGist: g.id, syncUrl: g.url }); remote = await readGist(token, id); } }
    const { merged, pull, push } = mergeSides(store.exportSync(), remote || {});
    if (pull.length) await store.applySync(merged, pull);
    const payload = { app: "daily-english", version: 1, savedAt: new Date().toISOString(), data: merged.data, stamps: merged.stamps };
    let pushed = push;
    if (!id) { const g = await createGist(token, payload); await setSettings({ syncGist: g.id, syncUrl: g.url }); pushed = true; }
    else if (push) await writeGist(token, id, payload);
    await setSettings({ syncLast: new Date().toISOString(), syncError: "" });
    return { pulled: pull.length, pushed };
  })();
  syncing = p;
  p.catch((e) => setSettings({ syncError: (e && e.code) || "error" })).finally(() => {
    syncing = null; syncAt = Date.now(); renderSync();
    if (syncAgain) { syncAgain = false; syncAndRefresh(); }
  });
  return p;
}
// Syncs, then shows what came in. During a take or a reading the reload waits until it ends, so the
// copies in memory never stay older than the store (a later save would put the old copy back).
let refreshPending = false;
export function syncAndRefresh() {
  return syncNow().then((r) => { pulledIn(r); return r; });
}
// After a sync (this one or the one started at start-up): reload what came in, once the app is idle.
export function pulledIn(r) { if (app.booted && r && r.pulled) { refreshPending = true; refreshIfIdle(); } }
export function refreshIfIdle() {
  if (!refreshPending || rec || app.flow) return;
  refreshPending = false; app.loadFromStore();
}
export function syncSoon() {
  if (!syncToken() || !app.booted) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { syncAndRefresh().catch(() => {}); }, 8000);
}
export function syncMessage(code) {
  return {
    bad_token: "GitHub rejected the token. Create a new one with the gist permission and paste it here.",
    no_permission: "This token cannot use gists. Create one with the gist permission (classic token) or Gists: read and write (fine-grained).",
    rate_limited: "GitHub is limiting requests right now. Try again in a few minutes.",
    offline: "No connection to GitHub. Your progress stays on this device and syncs next time.",
    bad_file: "The sync gist was changed by hand and can no longer be read. Delete it on GitHub, then press Sync now.",
  }[code] || "Sync failed (" + code + "). Your progress stays on this device.";
}
export function renderSync() {
  const on = !!syncToken(), err = getSetting("syncError", ""), last = getSetting("syncLast", ""), url = getSetting("syncUrl", "");
  const chip = $("sync-chip"); chip.textContent = !on ? "Off" : err ? "Paused" : "On"; chip.className = "chip " + (!on ? "" : err ? "miss" : "good");
  $("sync-token").value = getSetting("syncToken", "");
  $("sync-now").disabled = !on; $("sync-off").hidden = !on;
  $("sync-save").textContent = on ? "Save token" : "Connect";
  const link = $("sync-link"); link.hidden = !(on && url); if (url) link.href = url;
  if (syncing) return;
  $("sync-msg").textContent = !on ? "" : err ? syncMessage(err)
    : last ? "Last synced " + new Date(last).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "." : "";
}
export function wireSync() {
  store.onChange(syncSoon);
  $("sync-save").onclick = async () => {
    const token = $("sync-token").value.trim();
    if (!token) { $("sync-msg").textContent = "Paste a GitHub token first."; return; }
    const changed = token !== syncToken();
    await setSettings(changed ? { syncToken: token, syncGist: "", syncUrl: "", syncError: "" } : { syncError: "" });
    $("sync-msg").textContent = "Connecting to GitHub…"; renderSync();
    try {
      const r = await syncAndRefresh();
      $("sync-msg").textContent = "Connected. " + (r.pulled ? r.pulled + (r.pulled === 1 ? " record" : " records") + " came from your other devices." : "Your progress is saved in your gist.");
    } catch (e) { $("sync-msg").textContent = syncMessage((e && e.code) || "error"); }
  };
  $("sync-now").onclick = async () => {
    $("sync-msg").textContent = "Syncing…";
    try {
      const r = await syncAndRefresh();
      $("sync-msg").textContent = "Synced. " + (r.pulled ? r.pulled + (r.pulled === 1 ? " record" : " records") + " came from your other devices." : "Everything is up to date.");
    } catch (e) { $("sync-msg").textContent = syncMessage((e && e.code) || "error"); }
  };
  $("sync-off").onclick = async () => {
    clearTimeout(syncTimer);
    await setSettings({ syncToken: "", syncGist: "", syncUrl: "", syncLast: "", syncError: "" });
    renderSync(); $("sync-msg").textContent = "Sync is off on this device. Your gist stays on GitHub.";
  };
  document.addEventListener("visibilitychange", () => {
    if (!syncToken()) return;
    if (document.hidden) { if (syncTimer) syncNow().catch(() => {}); } // send what is waiting
    else if (Date.now() - syncAt > 60000) syncAndRefresh().catch(() => {});
  });
}
