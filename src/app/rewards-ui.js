// Rewards on screen: XP pops, the goal bar, streak flame, daily quests and chest, the results dialog
// after a story, levels, badges, the story shelf and the Progress tab.
import { app } from "./ctx.js";
import * as G from "../game-ui.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { reactBuddy } from "../buddy.js";
import { badgesOf, weekOf, heatmapOf, questsOf, starsOf, chestXp, XP } from "../core/game.js";
import { shelfOf, lessonKey } from "../core/stories.js";
import { $, el, icon, shortDate } from "../ui/dom.js";
import { renderSprintInfo } from "./sprint-ui.js";
import { syncReminder } from "./reminder.js";
import { paceOf, paceLabel } from "../core/pace.js";
import { renderDictStats } from "./dictation-ui.js";
import { dict } from "./mic.js";

let lastGame = null, lastQuests = null;
// Repaints every reward surface. With an anchor, "+N XP" rises from it; then the daily goal,
// a new level and new badges are celebrated, one after another, without blocking the page.
export function renderGame(opts = {}) {
  const st = app.gameStats(), sk = app.streak(), badges = badgesOf(st, sk);
  const qs = app.lesson ? questsOf(app.session, app.lesson, app.TODAY, { canSpeak: !!dict }) : [];
  renderHud(st, sk); renderGoalbar(st, sk, qs); renderQuests(qs); renderRewards(st, sk, badges); renderSprintInfo(st);
  renderDictStats();
  let seen = getSetting("seenBadges", null);
  if (!Array.isArray(seen)) { seen = badges.filter((b) => b.done).map((b) => b.id); setSettings({ seenBadges: seen }); }
  const prev = lastGame, prevQs = lastQuests; lastGame = st; lastQuests = qs;
  if (!prev || opts.silent) return;
  const gained = st.today - prev.today;
  if (gained > 0) { G.xpPop(opts.anchor, gained, opts.extra); G.chime(opts.tune || "ok"); }
  // The first XP of the day keeps the streak alive: the flame lights up with a short note.
  if (prev.today === 0 && st.today > 0) syncReminder(); // today's reminder is no longer needed
  if (prev.today === 0 && st.today > 0) setTimeout(() => {
    G.toast({ kind: "streak", icon: "flame", kicker: sk > 1 ? "Streak extended" : "Streak started", title: sk + (sk === 1 ? "-day streak!" : "-day streak!"), text: "Come back tomorrow to make it " + (sk + 1) + ".", ms: 3800 });
    const f = $("hero-flame"); f.classList.remove("ignite"); void f.offsetWidth; f.classList.add("ignite");
    G.chime("streak");
  }, 420);
  // A quest just done: say so and point at its Claim button.
  qs.filter((q) => q.done && !q.claimed && prevQs && prevQs.some((p) => p.id === q.id && !p.done)).forEach((q, i) => setTimeout(() => {
    G.toast({ kind: "quest", icon: "quest", kicker: "Quest complete", title: q.title, text: "Claim your +" + q.xp + " XP in Daily quests.", ms: 4200 });
    G.chime("claim");
  }, 1300 + i * 900));
  const queue = [];
  if (prev.today < st.goal && st.today >= st.goal && getSetting("goalShown", "") !== app.TODAY) {
    setSettings({ goalShown: app.TODAY });
    queue.push(() => {
      G.toast({ kind: "goal", icon: "flame", kicker: "Daily goal reached", title: st.today + " XP today", text: (sk > 1 ? sk + "-day streak. " : "Your streak has started. ") + "Come back tomorrow to keep it going.", ms: 5200 });
      G.burst("sides"); G.chime("goal");
    });
  }
  if (st.level.level > prev.level.level) {
    queue.push(() => {
      G.toast({ kind: "level", icon: "trophy", kicker: "Level up!", title: "Level " + st.level.level + " · " + st.level.title, text: (st.level.need - st.level.into) + " XP to level " + (st.level.level + 1) + ".", ms: 5200 });
      G.burst("top", 160); G.chime("level");
      reactBuddy("eureka", "Level " + st.level.level + "! New title: " + st.level.title + ".", 4200);
    });
  }
  const fresh = badges.filter((b) => b.done && !seen.includes(b.id));
  if (fresh.length) setSettings({ seenBadges: seen.concat(fresh.map((b) => b.id)) });
  fresh.forEach((b) => queue.push(() => { G.toast({ kind: "badge", icon: b.icon, kicker: "Badge unlocked", title: b.title, text: b.desc + ".", ms: 4600 }); G.chime("badge"); }));
  queue.forEach((fn, i) => setTimeout(fn, 700 + i * 1500));
}
export function renderHud(st, sk) {
  const today = st.today > 0, hs = $("hud-streak");
  hs.classList.toggle("lit", sk > 0 && today); hs.classList.toggle("risk", sk > 0 && !today);
  hs.title = sk > 0 && !today ? "Practice today to keep your streak" : "";
  $("hud-xp").textContent = st.today + "/" + st.goal + " XP";
  const g = $("hud-goal"); G.ring(g, st.today / st.goal); g.classList.toggle("met", st.today >= st.goal);
  $("hud-level").textContent = "Lv " + st.level.level;
  $("hud").setAttribute("aria-label", (sk ? sk + "-day streak, " : "") + st.today + " of " + st.goal + " XP today, level " + st.level.level + ". Open Progress.");
}
export function weekList(box, st) {
  box.textContent = "";
  weekOf(st.xpByDay, app.TODAY, st.goal).forEach((d) => {
    const li = el("li", "day" + (d.met ? " met" : d.practiced ? " practiced" : "") + (d.today ? " today" : ""));
    const dot = el("span", "d-dot"); if (d.met) dot.dataset.icon = "flame";
    li.append(dot, el("span", "d-l", d.label));
    li.title = shortDate(d.date) + ": " + d.xp + " XP"; li.setAttribute("aria-label", li.title);
    box.appendChild(li);
  });
}
export function renderGoalbar(st, sk, qs) {
  const met = st.today >= st.goal, left = st.goal - st.today, practiced = st.today > 0;
  const prevN = +$("gb-xp").textContent || 0;
  G.countTo($("gb-xp"), prevN, st.today);
  $("gb-goal").textContent = st.goal;
  $("gb-fill").style.width = Math.round(100 * Math.min(1, st.today / st.goal)) + "%";
  $("goalbar").classList.toggle("met", met);
  $("gb-title").textContent = met ? "Daily goal reached" : !practiced && sk > 0 ? "Keep your streak alive" : "Today's goal";
  $("gb-text").textContent = met
    ? (sk > 1 ? sk + "-day streak. " : "") + "Every extra XP still counts toward your next level."
    : !practiced
      ? (sk > 0 ? "Your " + sk + "-day streak ends at midnight. One sentence saves it." : "Read a few sentences to start a streak.")
      : left + " XP to go, about " + Math.max(1, Math.ceil(left / 12)) + (left > 12 ? " sentences." : " sentence.");
  weekList($("gb-week"), st);
  // The streak flame: lit once today counts, flickering when the streak is at risk, grey with none.
  const f = $("hero-flame"); f.classList.toggle("lit", sk > 0 && practiced); f.classList.toggle("risk", sk > 0 && !practiced); f.classList.toggle("none", !sk);
  $("hf-n").textContent = sk; $("hf-l").textContent = sk === 1 ? "day streak" : "day streak";
  f.setAttribute("aria-label", sk ? sk + "-day streak" + (practiced ? "" : ", at risk today") + ". Open Progress." : "No streak yet. Open Progress.");
  const L = st.level;
  $("gb-lvl").textContent = L.level; $("gb-lvl-title").textContent = L.title;
  $("gb-lvl-fill").style.width = Math.round(100 * L.into / L.need) + "%";
  $("gb-lvl-text").textContent = L.into + " / " + L.need + " XP to level " + (L.level + 1);
  // The one thing to do next, and the quests at a glance.
  const act = nextAction(qs), cta = $("hero-cta");
  cta.innerHTML = icon(act.icon) + "<span>" + act.label + "</span>" + (act.xp ? '<em class="cta-xp">+' + act.xp + " XP</em>" : "");
  cta.disabled = !act.go; cta.onclick = act.go || null;
  const claimed = qs.filter((q) => q.claimed).length, ready = qs.filter((q) => q.done && !q.claimed).length, pill = $("hero-quests");
  const chestReady = qs.length && claimed === qs.length && !app.session.chest;
  $("hero-q-text").textContent = chestReady ? "Chest ready!" : ready ? ready + (ready === 1 ? " reward to claim" : " rewards to claim") : app.session.chest ? "Chest opened" : "Quests " + claimed + "/" + qs.length;
  pill.classList.toggle("ready", !!(ready || chestReady));
  $("hero-q-n").textContent = chestReady || ready ? "!" : claimed + "/" + qs.length;
  pill.setAttribute("aria-label", "Daily quests: " + $("hero-q-text").textContent);
  pill.onclick = (e) => { e.preventDefault(); app.goToCard("quest-card"); };
}
// What the big button on Today does: the next unfinished part of the day. It never turns the
// microphone on; it brings the right place into view.
export function nextAction(qs) {
  if (!app.lesson) return { icon: "play", label: "Loading…" };
  const steps = app.planSteps(), [story, fix, drill, speak] = steps;
  const read = Object.keys(app.session.reads).length;
  if (!story.done) return { icon: "play", label: read ? "Continue the story" : "Start today's story", xp: story.xp, go: app.goToReader };
  if (fix.left) return { icon: "arrow", label: "Fix " + fix.left + (fix.left === 1 ? " word" : " words"), xp: fix.xp, go: () => app.goToCard("fix-card") };
  if (!drill.done && drill.left) return { icon: "arrow", label: "Do the exercises", xp: drill.xp, go: () => app.goToCard("drill-card") };
  if (!speak.done && dict) return { icon: "arrow", label: "Speak freely", xp: speak.xp, go: () => app.goToCard("speak-card") };
  if (dict && !(app.session.sprint && app.session.sprint.plays)) return { icon: "gamepad", label: "Play Sound Sprint", go: () => { location.hash = "#play"; } };
  const ready = qs.filter((q) => q.done && !q.claimed);
  if (ready.length) return { icon: "gift", label: "Claim your rewards", xp: ready.length * XP.quest, go: () => app.goToCard("quest-card") };
  if (qs.length && qs.every((q) => q.claimed) && !app.session.chest) return { icon: "gift", label: "Open the chest", go: () => app.goToCard("quest-card") };
  if (starsOf(app.session, app.lesson) < 3) return { icon: "play", label: "Read again for 3 stars", go: () => { app.select(0); app.goToReader(); } };
  if (app.sample && app.haveToday) return { icon: "book", label: "Read another story", go: () => app.makeLesson(true) };
  return { icon: "check", label: "All done for today" };
}
// ---------- daily quests and the chest ----------
export function renderQuests(qs) {
  const box = $("quests"); box.textContent = "";
  qs.forEach((q) => {
    const li = el("li", "quest" + (q.done ? " done" : "") + (q.claimed ? " claimed" : ""));
    const ic = el("span", "q-ic"); ic.dataset.icon = q.claimed ? "check" : q.icon; ic.setAttribute("aria-hidden", "true");
    const body = el("div", "q-body");
    const tr = el("span", "q-track"), f = el("span", "q-fill"); f.style.width = Math.round(100 * q.have / q.n) + "%"; tr.appendChild(f);
    body.append(el("p", "q-t", q.title), el("div", "q-prog"));
    body.lastChild.append(tr, el("span", "q-n", q.have + " / " + q.n));
    let end;
    if (q.claimed) end = el("span", "q-got", "+" + q.xp + " XP");
    else if (q.done) { end = el("button", "primary q-claim"); end.innerHTML = icon("gift") + "<span>Claim +" + q.xp + "</span>"; end.onclick = () => claimQuest(q, end); }
    else end = el("span", "q-xp", "+" + q.xp + " XP");
    li.append(ic, body, end);
    li.setAttribute("aria-label", q.title + ": " + (q.claimed ? "claimed" : q.done ? "done, claim " + q.xp + " XP" : q.have + " of " + q.n));
    box.appendChild(li);
  });
  const claimed = qs.filter((q) => q.claimed).length, all = qs.length > 0 && claimed === qs.length;
  const chest = $("chest"), btn = $("chest-open");
  chest.classList.toggle("ready", all && !app.session.chest); chest.classList.toggle("opened", !!app.session.chest);
  $("chest-t").textContent = app.session.chest ? "Chest opened: +" + chestXp(app.TODAY) + " XP" : all ? "Your chest is ready!" : "Daily chest";
  $("chest-x").textContent = app.session.chest ? "A new chest and new quests arrive tomorrow." : all ? "Open it to see how much XP is inside." : "Claim all 3 quests to open it (" + claimed + "/3).";
  btn.hidden = !(all && !app.session.chest);
  const h = 24 - new Date().getHours();
  $("quest-reset").textContent = "New quests in " + (h <= 1 ? "under an hour" : h + " h");
}
export function claimQuest(q, btn) {
  if (app.session.claimed.includes(q.id)) return;
  app.session.claimed.push(q.id); app.saveSession();
  renderGame({ anchor: btn, extra: "Quest reward", tune: "claim" });
}
export function openChest() {
  if (app.session.chest) return;
  const art = $("chest-art"), chest = $("chest");
  chest.classList.add("opening"); $("chest-open").hidden = true;
  G.chime("chest");
  setTimeout(() => {
    app.session.chest = true; app.saveSession();
    chest.classList.remove("opening");
    renderGame({ anchor: art, extra: "Chest", tune: "level" });
    G.burst("top", 90);
    reactBuddy("eureka", "+" + chestXp(app.TODAY) + " XP from the chest!", 3600);
  }, 750);
}

// ---------- the results screen after a story ----------
let resultsBack = null, resultsTimer = 0;
// The results open a moment after the story's last sentence; leaving Today or reading on cancels them.
export function scheduleResults(ms) { clearTimeout(resultsTimer); resultsTimer = setTimeout(openResults, ms); }
export function cancelResults() { clearTimeout(resultsTimer); }
export function openResults() {
  const n = app.count(); if (!n || Object.keys(app.session.reads).length < n || !$("view-today").classList.contains("on")) return;
  const acc = app.accuracy(app.session), stars = starsOf(app.session, app.lesson), st = app.gameStats(), sk = app.streak();
  const reads = Object.values(app.session.reads), perfect = reads.filter((r) => r.total && r.hit >= r.total).length;
  $("res-title").textContent = stars === 3 ? "Flawless!" : stars === 2 ? "Great reading!" : "Story complete!";
  $("res-k").textContent = (app.lesson.title || "Today's story");
  $("res-text").textContent = stars === 3 ? "Every sentence at 100%. That is all three stars." : stars === 2 ? "Read every sentence at 100% to earn the third star." : "Reach 90% understood for the second star. Read it again any time.";
  $("res-acc").textContent = acc + "%"; $("res-perfect").textContent = perfect + "/" + n; $("res-combo").textContent = "×" + (app.session.combo || 0);
  G.countTo($("res-xp"), 0, st.today, (v) => "+" + v);
  $("res-streak-t").textContent = sk ? sk + "-day streak" + (sk > 1 ? ". Keep it going tomorrow!" : " started. Come back tomorrow!") : "";
  $("res-streak").hidden = !sk;
  const pace = paceOf(app.session.reads);
  $("res-pace").hidden = !pace;
  if (pace) $("res-pace").textContent = "Reading speed: " + pace + " words a minute, " + paceLabel(pace).label + ".";
  const after = nextAction(lessonQs());
  const next = $("res-next");
  next.innerHTML = icon(after.icon) + "<span>" + (after.go ? after.label : "Done") + "</span>";
  next.onclick = () => { closeResults(); if (after.go) setTimeout(after.go, 60); };
  const box = $("results"), sl = $("res-stars");
  Array.from(sl.children).forEach((i) => i.classList.remove("on", "pop"));
  resultsBack = document.activeElement;
  box.hidden = false; box.classList.remove("in"); void box.offsetWidth; box.classList.add("in");
  document.body.classList.add("results-open"); // toasts move out of the dialog's way (styles.css)
  setTimeout(() => next.focus({ preventScroll: true }), 50);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  Array.from(sl.children).forEach((i, k) => {
    if (k >= stars) return;
    setTimeout(() => { i.classList.add("on", "pop"); G.chime("star" + k); }, reduce ? 0 : 450 + k * 380);
  });
  if (stars === 3) setTimeout(() => G.burst("top", 140), reduce ? 0 : 1600);
}
export function lessonQs() { return app.lesson ? questsOf(app.session, app.lesson, app.TODAY, { canSpeak: !!dict }) : []; }
export function closeResults() {
  const box = $("results"); if (box.hidden) return;
  box.hidden = true; document.body.classList.remove("results-open");
  if (resultsBack && resultsBack.focus) resultsBack.focus({ preventScroll: true });
}
export function wireResults() {
  $("res-x").onclick = closeResults;
  $("res-again").onclick = () => { closeResults(); app.endFlow(); app.select(0); app.goToReader(); };
  $("results").onclick = (e) => { if (e.target === $("results")) closeResults(); };
  document.addEventListener("keydown", (e) => {
    if ($("results").hidden) return;
    if (e.key === "Escape") { e.preventDefault(); closeResults(); return; }
    // A modal dialog keeps the keyboard inside: Tab wraps around its buttons.
    if (e.key === "Tab") {
      const f = [...$("results").querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hidden && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1], inside = $("results").contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    }
  }, true);
  $("chest-open").onclick = openChest;
}
// ---------- Progress: the stories read, with their stars; a tap opens one again on Today ----------
export function renderShelf() {
  const list = shelfOf(app.allSessions, app.lessonOf);
  const box = $("shelf"); box.textContent = "";
  let total = 0;
  list.forEach((s) => {
    const L = s.L, stars = s.stars; total += stars;
    // It opens when its story is still saved as it was read (two devices may each have written a story that day).
    const open = !!(L && Array.isArray(L.sentences) && L.sentences.length && (!s.sig || s.sig === app.storySig(L)));
    const here = open && app.lesson && lessonKey(app.lesson) === s.lesson;
    const tile = el(open ? "button" : "div", "book" + (stars ? "" : " unfinished") + (here ? " here" : ""));
    if (open) { tile.type = "button"; tile.onclick = () => app.openStory(s.lesson); }
    const cov = el("span", "book-cover");
    const sc = L ? app.scenesOf(L)[0] : null;
    if (sc) { const img = el("img"); img.alt = ""; img.decoding = "async"; img.loading = "lazy"; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sc.svg); cov.appendChild(img); }
    else cov.dataset.icon = "book";
    const st = el("span", "stars"); st.innerHTML = "<i></i><i></i><i></i>"; app.starsHtml(st, stars);
    tile.append(cov, el("span", "book-t", s.title || "Story"), el("span", "book-d", here ? "On Today now" : shortDate(s.date) + (stars ? "" : " · not finished")), st);
    tile.setAttribute("aria-label", (s.title || "Story") + ", " + shortDate(s.date) + ": " + stars + " of 3 stars" + (here ? ", on Today now" : open ? ". Read it again" : ""));
    box.appendChild(tile);
  });
  if (!list.length) box.appendChild(el("p", "hint", "Your stories appear here once you read them."));
  $("stories-chip").textContent = total + (total === 1 ? " star" : " stars");
}
export function renderRewards(st, sk, badges) {
  const L = st.level;
  $("pg-lvl").textContent = L.level; $("pg-lvl-title").textContent = L.title;
  $("pg-lvl-text").textContent = (L.need - L.into) + " XP to level " + (L.level + 1);
  $("pg-lvl-fill").style.width = Math.round(100 * L.into / L.need) + "%";
  $("pg-total").textContent = st.total.toLocaleString("en-US") + " XP in total · " + st.today + " today";
  $("pg-streak").textContent = sk; $("pg-streak-l").textContent = sk === 1 ? "day in a row" : "days in a row";
  $("pg-best").textContent = "Best: " + Math.max(st.best, sk) + (Math.max(st.best, sk) === 1 ? " day" : " days");
  weekList($("pg-week"), st);
  $("pg-streak-text").textContent = st.today > 0 ? "Today counts. Come back tomorrow to make it " + (sk + 1) + "." : sk > 0 ? "Practice today to keep it going." : "Practice today to start one.";
  const heat = $("heat"); heat.textContent = "";
  heatmapOf(st.xpByDay, app.TODAY, st.goal).forEach((c) => {
    const i = el("i", "s" + c.shade + (c.future ? " future" : "") + (c.date === app.TODAY ? " today" : ""));
    if (!c.future) i.title = shortDate(c.date) + ": " + c.xp + " XP";
    heat.appendChild(i);
  });
  const box = $("badges"); box.textContent = "";
  badges.forEach((b) => {
    const card = el("div", "badge" + (b.done ? " done" : ""));
    const ic = el("span", "badge-ic"); ic.dataset.icon = b.done ? b.icon : "lock"; ic.setAttribute("aria-hidden", "true");
    const body = el("div", "badge-body");
    body.append(el("p", "badge-t", b.title), el("p", "badge-d", b.desc));
    if (!b.done) { const tr = el("span", "lvl-track"), f = el("span", "lvl-fill"); f.style.width = Math.round(100 * b.have / b.n) + "%"; tr.appendChild(f); body.append(tr, el("p", "badge-n", b.have.toLocaleString("en-US") + " / " + b.n.toLocaleString("en-US"))); }
    card.append(ic, body); card.setAttribute("aria-label", b.title + ": " + b.desc + (b.done ? ". Unlocked." : ". " + b.have + " of " + b.n + "."));
    box.appendChild(card);
  });
  $("badge-chip").textContent = badges.filter((b) => b.done).length + " of " + badges.length;
  renderShelf();
}
export function renderProgress() {
  const done = app.allSessions.filter((s) => s.accuracy != null).sort((a, b) => (a.date < b.date ? 1 : -1));
  const st = app.streak();
  $("streak").textContent = st ? st + "-day streak" : "No streak yet";
  $("st-streak").textContent = st; $("st-days").textContent = done.length;
  $("st-acc").textContent = done.length ? Math.round(done.reduce((a, s) => a + s.accuracy, 0) / done.length) + "%" : "–";
  $("st-vocab").textContent = Object.keys(app.vocabDocs).length;
  const bars = $("bars"); bars.textContent = ""; $("bars-empty").hidden = done.length > 0;
  done.slice(0, 14).forEach((s) => { const r = el("div", "bar"); r.appendChild(el("span", "", s.date)); const t = el("div", "track"), f = el("div", "fill"); f.style.width = s.accuracy + "%"; t.appendChild(f); r.append(t, el("span", "", s.accuracy + "%")); bars.appendChild(r); });
  const tb = $("miss-table"); tb.textContent = "";
  const rows = Object.values(app.troub).sort((a, b) => (b.misses || 0) - (a.misses || 0)).slice(0, 25);
  if (!rows.length) { const tr0 = el("tr"); const td0 = el("td", "hint", "No missed words recorded yet."); td0.colSpan = 5; tr0.appendChild(td0); tb.appendChild(tr0); }
  rows.forEach((t) => { const tr = el("tr"); tr.append(el("td", "", t.word), el("td", "ipa", (t.coach && t.coach.ipa) || ""), el("td", "num", String(t.misses || 0)), el("td", "num", String(t.hits || 0)), el("td", "date", shortDate(t.last))); tb.appendChild(tr); });
  tb.closest("table").classList.toggle("no-sound", !rows.some((t) => t.coach && t.coach.ipa));
}
