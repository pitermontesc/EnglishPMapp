// Sync between devices: two browsers with their own storage (the web app and, say, the Mac app)
// share one fake GitHub that keeps gists in memory. Nothing reaches the real GitHub.
import { startServer, openBrowser, createReport } from "./harness.mjs";

const TOKEN = "ghp_test_token", BAD = "ghp_bad";
const gists = new Map(); let nextId = 1; const calls = [];
// Answers the GitHub API as the real one does, for the calls the app makes.
async function github(req) {
  const url = new URL(req.url()), method = req.method();
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, accept, x-github-api-version", "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS" };
  if (method === "OPTIONS") return req.respond({ status: 204, headers: cors });
  const auth = req.headers()["authorization"] || "";
  calls.push(method + " " + url.pathname);
  const json = (status, body) => req.respond({ status, headers: Object.assign({ "content-type": "application/json" }, cors), body: JSON.stringify(body) });
  if (auth !== "Bearer " + TOKEN) return json(401, { message: "Bad credentials" });
  const view = (g) => ({ id: g.id, html_url: "https://gist.github.com/" + g.id, description: g.description, public: false, files: Object.fromEntries(Object.entries(g.files).map(([n, f]) => [n, { filename: n, content: f.content, truncated: false }])) });
  if (url.pathname === "/gists" && method === "GET") return json(200, [...gists.values()].map(view));
  if (url.pathname === "/gists" && method === "POST") {
    const b = JSON.parse(req.postData()); const g = { id: "g" + nextId++, description: b.description, public: b.public, files: b.files };
    gists.set(g.id, g); return json(201, view(g));
  }
  const m = url.pathname.match(/^\/gists\/(\w+)$/);
  if (m && gists.has(m[1])) {
    const g = gists.get(m[1]);
    if (method === "GET") return json(200, view(g));
    if (method === "PATCH") { Object.assign(g.files, JSON.parse(req.postData()).files); return json(200, view(g)); }
  }
  return json(404, { message: "Not Found" });
}

const { check, section, finish } = createReport();
const server = await startServer(4325);
const base = server.base;
const cfg = { bundled: true, clips: false, lesson: {}, coach: {}, feedback: [] };
async function device() {
  const d = await openBrowser(cfg);
  await d.page.setRequestInterception(true);
  d.page.on("request", (req) => { if (req.url().startsWith("https://api.github.com")) github(req); else req.continue(); });
  const { page, h } = d;
  d.sent = (i) => page.$$eval(".sent", (ls, i) => [...ls[i].querySelectorAll(".tok")].map((t) => t.textContent).join(" "), i);
  d.read = async (i) => {
    if (!(await page.$eval("#view-today", (v) => v.classList.contains("on")))) { await page.goto(base + "#today"); await page.waitForSelector(".sent"); }
    await page.evaluate(() => { const c = document.getElementById("opt-handsfree"); if (c.checked) c.click(); });
    await page.$eval("#sentences .sent:nth-child(" + (i + 1) + ")", (e) => e.click());
    await h.say(await d.sent(i)); await page.click("#r-read");
    await page.waitForFunction((k) => !document.querySelectorAll(".sent .score")[k].hidden, { timeout: 20000 }, i); await h.readIdle();
  };
  d.connect = async (token) => {
    await page.goto(base + "#settings"); await page.waitForSelector("#sync-token");
    await page.$eval("#sync-token", (e) => { e.value = ""; }); await page.type("#sync-token", token);
    await page.$eval("#sync-save", (b) => b.scrollIntoView({ block: "center" })); await page.click("#sync-save");
    await h.waitText("#sync-msg", /Connected|rejected|failed|cannot|limiting|connection/, 15000);
    return h.text("#sync-msg");
  };
  d.scores = () => h.scores();
  return d;
}
const remoteReads = () => { const g = [...gists.values()][0]; if (!g) return []; const p = JSON.parse(g.files["daily-english-sync.json"].content); return Object.values(p.data.sessions).flatMap((s) => Object.keys(s.reads)); };

const A = await device(), B = await device();
try {
  section("S1. Turning sync on, on the first device");
  await A.page.goto(base + "#today", { waitUntil: "networkidle0" }); await A.page.waitForSelector(".sent");
  await A.read(0);
  check("before connecting, nothing is sent to GitHub", calls.length === 0, calls.join(", "));
  await A.page.goto(base + "#settings"); await A.page.waitForSelector("#sync-chip");
  check("Settings shows sync as Off, with a link to create a token", (await A.h.text("#sync-chip")) === "Off" && /tokens\/new\?scopes=gist/.test(await A.page.$eval("#sync-card a", (a) => a.href)));
  const msgA = await A.connect(TOKEN);
  check("Connect creates the secret gist and saves the progress in it", /Connected/.test(msgA) && gists.size === 1 && [...gists.values()][0].public === false && remoteReads().join() === "0", msgA + " | " + remoteReads().join());
  check("the stories bundled with the app are not sent", (() => { const p = JSON.parse([...gists.values()][0].files["daily-english-sync.json"].content); return !Object.values(p.data.lessons).some((l) => l.source === "bundled"); })());
  check("the chip says On and the gist can be opened", (await A.h.text("#sync-chip")) === "On" && !(await A.page.$eval("#sync-link", (a) => a.hidden)));

  section("S2. The second device takes the progress in");
  await B.page.goto(base + "#today", { waitUntil: "networkidle0" }); await B.page.waitForSelector(".sent");
  check("a fresh device starts with nothing read", (await B.scores())[0] === "");
  const msgB = await B.connect(TOKEN);
  check("connecting finds the same gist and brings the records in", /came from your other devices/.test(msgB) && gists.size === 1, msgB);
  await B.page.goto(base + "#today"); await B.page.waitForSelector(".sent");
  check("the sentence read on the first device shows its score here", (await B.scores())[0] === "100%");

  section("S3. Reading on both devices the same day");
  await B.read(1);
  await B.page.waitForFunction(() => true); await new Promise((r) => setTimeout(r, 9500)); // sent about 8 s after the write
  check("a sentence read on the second device is sent by itself a few seconds later", remoteReads().sort().join() === "0,1", remoteReads().join());
  await A.read(2);
  await A.page.goto(base + "#settings"); await A.page.click("#sync-now");
  await A.h.waitText("#sync-msg", /Synced|failed/, 15000);
  check("Sync now on the first device brings in the other device's sentence", /came from your other devices/.test(await A.h.text("#sync-msg")), await A.h.text("#sync-msg"));
  await A.page.goto(base + "#today"); await A.page.waitForSelector(".sent");
  const sa = await A.scores();
  check("the first device now has the sentences read on both", sa[0] && sa[1] && sa[2], sa.slice(0, 3).join(" "));
  check("both readings of the day are kept in the gist", remoteReads().sort().join() === "0,1,2", remoteReads().join());
  await B.page.reload({ waitUntil: "networkidle0" }); await B.page.waitForSelector(".sent");
  const sb = await B.scores();
  check("opening the app again takes in the latest progress before showing the story", sb[0] && sb[1] && sb[2], sb.slice(0, 3).join(" "));
  check("the plan counts all three", /3\/11/.test((await B.h.plan())[0].text));

  section("S4. A bad token, and turning sync off");
  const C = await device();
  await C.page.goto(base + "#today", { waitUntil: "networkidle0" }); await C.page.waitForSelector(".sent");
  const msgC = await C.connect(BAD);
  check("a rejected token says so and nothing is written", /rejected the token/.test(msgC) && gists.size === 1 && (await C.h.text("#sync-chip")) === "Paused", msgC);
  await C.close();
  await A.page.goto(base + "#settings"); await A.page.waitForSelector("#sync-off");
  await A.page.$eval("#sync-off", (b) => b.scrollIntoView({ block: "center" })); await A.page.click("#sync-off");
  check("Disconnect turns sync off on this device and keeps the gist", (await A.h.text("#sync-chip")) === "Off" && gists.size === 1 && /stays on GitHub/.test(await A.h.text("#sync-msg")));
  const before = calls.length;
  await A.page.goto(base + "#today"); await A.read(3); await new Promise((r) => setTimeout(r, 9000));
  check("after Disconnect, readings stay on the device", calls.length === before, calls.slice(before).join(", "));
  check("no page errors", A.pageErrors.length === 0 && B.pageErrors.length === 0, A.pageErrors.concat(B.pageErrors).join(" | "));
} catch (e) { check("the drill ran to the end", false, String(e.stack || e)); }
finally { await A.close(); await B.close(); await server.close(); }
process.exit(finish());
