// Your account on two devices: two browsers with their own storage (the web app and, say, the
// Mac app) share one fake Supabase that keeps accounts and rows in memory. Only approved emails
// can sign in. Nothing reaches the real Supabase.
import { startServer, openBrowser, createReport } from "./harness.mjs";

const PROJECT = "https://fake-project.supabase.co", KEY = "pk_test_fake";
const APPROVED = { "ana@example.com": "u-ana" }, CODE = "123456";
const rows = new Map(); // "user/collection/id" -> row
const tokens = new Map(); // access or refresh token -> user id
const calls = [], unknown = [], gets = [];
let clock = Date.parse("2026-12-17T10:00:00Z"), nextToken = 1;
const now = () => new Date(clock++).toISOString();
const mine = (uid) => [...rows.values()].filter((r) => r.user_id === uid);
function session(uid, email) {
  const access = "at" + nextToken, refresh = "rt" + nextToken++;
  tokens.set(access, uid); tokens.set(refresh, uid);
  return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refresh,
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-12-01T00:00:00Z" } };
}
// Answers the Supabase Auth and REST calls the app makes, as the real project does.
function supabase(req) {
  const url = new URL(req.url()), method = req.method(), path = url.pathname;
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": req.headers()["access-control-request-headers"] || "*", "Access-Control-Expose-Headers": "content-range" };
  if (method === "OPTIONS") return req.respond({ status: 204, headers: cors });
  calls.push(method + " " + path);
  const json = (status, body, extra) => req.respond({ status, headers: Object.assign({ "content-type": "application/json" }, cors, extra), body: body === undefined ? "" : JSON.stringify(body) });
  const body = () => JSON.parse(req.postData() || "{}");
  if (req.headers()["apikey"] !== KEY) return json(401, { message: "Invalid API key" });
  const uid = tokens.get((req.headers()["authorization"] || "").replace(/^Bearer /, ""));
  if (path === "/auth/v1/otp" && method === "POST") {
    const b = body();
    if (b.create_user !== false) return json(400, { code: "validation_failed", msg: "the app must not create users" });
    if (!APPROVED[b.email]) return json(422, { code: "otp_disabled", error_code: "otp_disabled", msg: "Signups not allowed for otp" });
    return json(200, {});
  }
  if (path === "/auth/v1/verify" && method === "POST") {
    const b = body();
    if (!APPROVED[b.email] || b.token !== CODE || b.type !== "email") return json(403, { code: "otp_expired", error_code: "otp_expired", msg: "Token has expired or is invalid" });
    return json(200, session(APPROVED[b.email], b.email));
  }
  if (path === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
    const b = body(), u = tokens.get(b.refresh_token);
    if (!u) return json(400, { code: "refresh_token_not_found", error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
    return json(200, session(u, Object.keys(APPROVED).find((e) => APPROVED[e] === u)));
  }
  if (path === "/auth/v1/logout") return json(204);
  if (path.startsWith("/rest/v1/") && !uid) return json(401, { code: "PGRST301", message: "JWT expired" });
  if (path === "/rest/v1/records" && method === "GET") {
    gets.push(url.searchParams.get("updated_at") || "");
    const gt = (url.searchParams.get("updated_at") || "").replace(/^gt\./, "");
    let list = mine(uid).filter((r) => !gt || r.updated_at > gt).sort((a, b) => (a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : (a.collection + a.id).localeCompare(b.collection + b.id)));
    let from = Number(url.searchParams.get("offset") || 0), limit = Number(url.searchParams.get("limit") || 1000);
    const range = req.headers()["range"]; if (range) { const [a, b] = range.split("-").map(Number); from = a; limit = b - a + 1; }
    list = list.slice(from, from + limit).map(({ collection, id, doc, stamp, updated_at }) => ({ collection, id, doc, stamp, updated_at }));
    return json(200, list);
  }
  if (path === "/rest/v1/records" && method === "POST") {
    const list = [].concat(body());
    if (list.some((r) => r.user_id !== uid)) return json(403, { code: "42501", message: "new row violates row-level security policy" });
    for (const r of list) rows.set(r.user_id + "/" + r.collection + "/" + r.id, Object.assign({}, r, { updated_at: now() }));
    return json(201);
  }
  if (path === "/rest/v1/rpc/delete_my_account" && method === "POST") {
    for (const k of [...rows.keys()]) if (k.startsWith(uid + "/")) rows.delete(k);
    for (const e of Object.keys(APPROVED)) if (APPROVED[e] === uid) delete APPROVED[e];
    return json(204);
  }
  unknown.push(method + " " + url.pathname + url.search);
  return json(404, { message: "not faked: " + method + " " + path });
}

const { check, section, finish } = createReport();
const server = await startServer(4325);
const base = server.base;
const cfg = { bundled: true, clips: false, lesson: {}, coach: {}, feedback: [] };
async function device(opts = { cloud: true }) {
  // The refusals the drill asks for on purpose (an unapproved email, a wrong code) show up as failed requests in the console.
  const d = await openBrowser(cfg, { ignoreConsole: (t) => /Failed to load resource: .*status of (422|403)\b/.test(t) });
  if (opts.cloud) await d.page.evaluateOnNewDocument((url, key) => { window.__cloud = { url, key }; }, PROJECT, KEY);
  await d.page.setRequestInterception(true);
  d.page.on("request", (req) => { if (req.url().startsWith(PROJECT)) supabase(req); else req.continue(); });
  d.page.on("dialog", (dlg) => dlg.accept());
  const { page, h } = d;
  d.sent = (i) => page.$$eval(".sent", (ls, i) => [...ls[i].querySelectorAll(".tok")].map((t) => t.textContent).join(" "), i);
  d.read = async (i) => {
    if (!(await page.$eval("#view-today", (v) => v.classList.contains("on")))) { await page.goto(base + "#today"); await page.waitForSelector(".sent"); }
    await page.evaluate(() => { const c = document.getElementById("opt-handsfree"); if (c.checked) c.click(); });
    await page.$eval("#sentences .sent:nth-child(" + (i + 1) + ")", (e) => e.click());
    await h.say(await d.sent(i)); await page.click("#r-read");
    await page.waitForFunction((k) => !document.querySelectorAll(".sent .score")[k].hidden, { timeout: 20000 }, i); await h.readIdle();
  };
  d.press = async (sel) => { await page.$eval(sel, (b) => b.scrollIntoView({ block: "center" })); await page.click(sel); };
  d.msg = () => h.text("#acct-msg");
  d.waitMsg = (re) => h.waitText("#acct-msg", re, 15000).then(() => d.msg());
  d.sendCode = async (email) => {
    await page.goto(base + "#settings"); await page.waitForSelector("#acct-email");
    await page.$eval("#acct-email", (e) => { e.value = ""; }); await page.type("#acct-email", email);
    await d.press("#acct-send");
    return d.waitMsg(/sent a code|not approved|wrong|connection|not look|went wrong/);
  };
  d.signIn = async (code) => {
    await page.$eval("#acct-code", (e) => { e.value = ""; }); await page.type("#acct-code", code);
    await d.press("#acct-verify");
    return d.waitMsg(/Signed in as|wrong or has expired|went wrong|connection/);
  };
  d.scores = () => h.scores();
  return d;
}
const reads = (uid) => mine(uid).filter((r) => r.collection === "sessions").flatMap((r) => Object.keys(r.doc.reads || {}));

const A = await device(), B = await device();
try {
  section("S1. Signing in on the first device");
  await A.page.goto(base + "#today", { waitUntil: "networkidle0" }); await A.page.waitForSelector(".sent");
  await A.read(0);
  check("before signing in, nothing is sent", calls.length === 0, calls.join(", "));
  await A.page.goto(base + "#settings"); await A.page.waitForSelector("#acct-chip");
  check("Settings shows the account card, signed out, with no GitHub token field", (await A.h.text("#acct-chip")) === "Signed out" && !(await A.page.$("#sync-token")));
  const refused = await A.sendCode("someone@else.com");
  check("an email the owner did not approve is refused, and no account is created", /not approved/.test(refused) && Object.keys(APPROVED).length === 1, refused);
  check("the code field stays hidden after a refusal", await A.page.$eval("#acct-code-row", (e) => e.hidden));
  const sent = await A.sendCode("Ana@Example.com ");
  check("an approved email gets a code, and the code field shows", /sent a code to ana@example\.com/.test(sent) && !(await A.page.$eval("#acct-code-row", (e) => e.hidden)), sent);
  const wrong = await A.signIn("000000");
  check("a wrong code says so", /wrong or has expired/.test(wrong) && (await A.h.text("#acct-chip")) === "Signed out", wrong);
  const ok = await A.signIn(CODE);
  check("the right code signs in and saves the progress in the account", /Signed in as ana@example\.com/.test(ok) && reads("u-ana").join() === "0", ok + " | " + reads("u-ana").join());
  check("the stories bundled with the app are not sent", !mine("u-ana").some((r) => r.collection === "lessons" && r.doc.source === "bundled"));
  check("the card says who is signed in", (await A.h.text("#acct-chip")) === "Signed in" && (await A.h.text("#acct-shown")) === "ana@example.com" && await A.page.$eval("#acct-in", (e) => e.hidden));
  check("the Claude key and settings are not in the account", !mine("u-ana").some((r) => /sk-ant|apiKey/.test(JSON.stringify(r))));

  section("S2. The second device takes the progress in");
  await B.page.goto(base + "#today", { waitUntil: "networkidle0" }); await B.page.waitForSelector(".sent");
  check("a fresh device starts with nothing read", (await B.scores())[0] === "");
  await B.sendCode("ana@example.com");
  const msgB = await B.signIn(CODE);
  check("signing in brings the records in", /came from your other devices/.test(msgB), msgB);
  await B.page.goto(base + "#today"); await B.page.waitForSelector(".sent");
  check("the sentence read on the first device shows its score here", (await B.scores())[0] === "100%");

  section("S3. Reading on both devices the same day");
  await B.read(1);
  await new Promise((r) => setTimeout(r, 9500)); // sent about 8 s after the write
  check("a sentence read on the second device is sent by itself a few seconds later", reads("u-ana").sort().join() === "0,1", reads("u-ana").join());
  const before = calls.filter((c) => c === "GET /rest/v1/records").length;
  await A.read(2);
  await A.page.goto(base + "#settings"); await A.press("#acct-sync");
  const syncA = await A.waitMsg(/Synced|went wrong|connection/);
  check("Sync now on the first device brings in the other device's sentence", /came from your other devices/.test(syncA), syncA);
  check("a device that has synced before asks only for what changed since then", calls.filter((c) => c === "GET /rest/v1/records").length === before + 1 && /^gt\.2026-12-17T10:00/.test(gets[2]), JSON.stringify(gets));
  await A.page.goto(base + "#today"); await A.page.waitForSelector(".sent");
  const sa = await A.scores();
  check("the first device now has the sentences read on both", sa[0] && sa[1] && sa[2], sa.slice(0, 3).join(" "));
  check("both readings of the day are kept in the account", reads("u-ana").sort().join() === "0,1,2", reads("u-ana").join());
  await B.page.reload({ waitUntil: "networkidle0" }); await B.page.waitForSelector(".sent");
  const sb = await B.scores();
  check("opening the app again takes in the latest progress before showing the story", sb[0] && sb[1] && sb[2], sb.slice(0, 3).join(" "));
  check("the plan counts all three", /3\/11/.test((await B.h.plan())[0].text));

  section("S4. Signing out, the old GitHub sync, deleting the account");
  await B.page.goto(base + "#settings"); await B.page.waitForSelector("#acct-out");
  await B.press("#acct-out");
  const out = await B.waitMsg(/Signed out on this device/);
  check("Sign out keeps the progress on the device and in the account", /stays here and in your account/.test(out) && reads("u-ana").length === 3 && (await B.h.text("#acct-chip")) === "Signed out");
  const n = calls.length;
  await B.page.goto(base + "#today"); await B.page.waitForSelector(".sent"); await B.read(3); await new Promise((r) => setTimeout(r, 9000));
  check("after signing out, readings stay on the device", calls.length === n && (await B.scores())[3], calls.slice(n).join(", "));

  const C = await device();
  await C.page.goto(base + "#today", { waitUntil: "networkidle0" }); await C.page.waitForSelector(".sent");
  await C.page.evaluate(() => { const s = JSON.parse(localStorage.getItem("de:settings") || "{}"); s.syncToken = "ghp_old"; s.syncGist = "g1"; localStorage.setItem("de:settings", JSON.stringify(s)); });
  await C.page.reload({ waitUntil: "networkidle0" }); await C.page.waitForSelector(".sent");
  const left = await C.page.evaluate(() => JSON.parse(localStorage.getItem("de:settings") || "{}"));
  check("a GitHub token from the old sync is removed from the device", !left.syncToken && !left.syncGist, JSON.stringify(left));
  await C.page.goto(base + "#settings"); await C.page.waitForSelector("#acct-msg");
  check("Settings says GitHub sync was replaced by accounts", /replaced by accounts/.test(await C.msg()), await C.msg());
  await C.close();

  const D = await device({ cloud: false });
  await D.page.goto(base + "#settings", { waitUntil: "networkidle0" }); await D.page.waitForSelector("#acct-msg");
  check("a build with no Supabase project says accounts are not set up", /not set up/.test(await D.msg()) && await D.page.$eval("#acct-send", (b) => b.disabled), await D.msg());
  check("and it never loads the Supabase library", !(await D.page.evaluate(() => performance.getEntriesByType("resource").some((e) => /supabase/i.test(e.name)))));
  await D.close();

  await A.page.goto(base + "#settings"); await A.page.waitForSelector("#acct-delete");
  await A.press("#acct-delete");
  const del = await A.waitMsg(/were deleted|went wrong/);
  check("Delete account removes the account and every row in it", /were deleted/.test(del) && mine("u-ana").length === 0 && !APPROVED["ana@example.com"], del);
  check("the progress stays on the device", !!(await A.page.goto(base + "#today").then(() => A.page.waitForSelector(".sent")).then(() => A.scores()))[0]);
  check("every call the app made is one the real project answers", unknown.length === 0, unknown.join(", "));
  check("no page errors", A.pageErrors.length === 0 && B.pageErrors.length === 0, A.pageErrors.concat(B.pageErrors).join(" | "));
} catch (e) { check("the drill ran to the end", false, String(e.stack || e)); }
finally { await A.close(); await B.close(); await server.close(); }
process.exit(finish());
