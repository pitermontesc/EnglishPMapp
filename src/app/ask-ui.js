// Ask about English (Review tab): the learner asks anything (a rule, two words, how to say something) and Claude
// answers with the tutor skills and what it knows about the learner, searching the web when it is not sure and
// listing the pages it used. Follow-ups continue the same thread; earlier questions are kept on this device.
// A mistake in the notebook or a word card can open it with a question already written (askAbout).
import { app } from "./ctx.js";
import { getSetting, setSettings } from "../platform/storage.js";
import { askMessages, keepAsked, hostOf, tryLine, ASK_MAX } from "../core/ask.js";
import { $, el, setButton, shortDate } from "../ui/dom.js";

let thread = [];   // this thread's questions and answers: { q, a, sources, date }
let asking = false;

const web = () => getSetting("askWeb", true) !== false;
const log = () => { const l = getSetting("askLog", []); return Array.isArray(l) ? l : []; };

function answerBox(t, live) {
  const box = el("div", "ask-turn");
  box.appendChild(el("p", "ask-q", t.q));
  const a = el("div", "feedback ask-a", t.a || "");
  if (live) a.id = "ask-live";
  box.appendChild(a);
  if (t.note) box.appendChild(el("p", "small hint", t.note));
  if (t.sources && t.sources.length) {
    const src = el("div", "ask-sources");
    src.appendChild(el("p", "small ask-src-k", "Sources"));
    const ol = el("ol");
    t.sources.forEach((s) => {
      const li = el("li"), link = el("a", "", s.title || s.url);
      link.href = s.url; link.target = "_blank"; link.rel = "noopener";
      li.append(link, " ", el("span", "small hint", hostOf(s.url)));
      ol.appendChild(li);
    });
    src.appendChild(ol); box.appendChild(src);
  }
  const line = !live && tryLine(t.a);
  if (line) { const b = el("button", "pill quiet ask-try"); app.listenButton(b, line, 0.9); box.appendChild(b); }
  return box;
}

export function renderAsk() {
  const can = !!app.sample;
  $("ask-need").hidden = can;
  $("ask-need").textContent = "Asking needs your Anthropic API key (Settings).";
  $("ask-input").disabled = !can;
  $("ask-web").checked = web();
  $("ask-chip").textContent = web() ? "Web search on" : "Web search off";
  if (!asking) {
    setButton($("ask-go"), "ask", thread.length ? "Ask a follow-up" : "Ask");
    $("ask-go").disabled = !can;
    const box = $("ask-thread"); box.textContent = "";
    thread.forEach((t) => box.appendChild(answerBox(t, false)));
    box.hidden = !thread.length;
  }
  $("ask-new").hidden = !thread.length || asking;
  $("ask-input").placeholder = thread.length ? "Ask a follow-up…" : "e.g. When do I say “I have done” and when “I did”?";
  const past = log(), list = $("ask-history");
  $("ask-history-box").hidden = !past.length;
  list.textContent = "";
  past.forEach((e) => {
    const b = el("button", "ask-past");
    b.append(el("span", "", e.q), el("span", "small hint", shortDate(e.date)));
    b.onclick = () => { if (asking) return; thread = [e]; renderAsk(); $("ask-card").scrollIntoView({ block: "start", behavior: "smooth" }); };
    list.appendChild(b);
  });
}

function ask() {
  const q = $("ask-input").value.trim().slice(0, ASK_MAX);
  if (asking || !app.sample) return;
  if (q.length < 3) { $("ask-msg").textContent = "Write your question first."; $("ask-input").focus(); return; }
  asking = true;
  $("ask-msg").textContent = "";
  const turn = { q, a: "", sources: [], date: app.TODAY };
  const box = $("ask-thread"); box.hidden = false;
  const shown = answerBox(turn, true); box.appendChild(shown);
  const live = shown.querySelector(".ask-a"); live.textContent = "Thinking…";
  const go = $("ask-go"); go.disabled = true; setButton(go, "dots", "Thinking…");
  $("ask-new").hidden = true;
  $("ask-input").value = "";
  const search = web();
  app.sample.chat(askMessages(thread, q), {
    effort: "medium", search, skills: ["research", "grammar", "vocabulary", "pronunciation", "workplace", "answer"],
    onSearch: () => { live.textContent = "Searching the web…"; setButton(go, "search", "Searching…"); },
    onText: (u) => { live.textContent = u.text; },
  }).then((r) => {
    turn.a = String(r.text || "").trim();
    turn.sources = r.sources || [];
    if (r.searchOff) turn.note = "Web search is not available for this API key, so Claude answered without it.";
    if (!turn.a) throw { code: "empty" };
    thread.push(turn);
    setSettings({ askLog: keepAsked(log(), { q: turn.q, a: turn.a, sources: turn.sources, date: turn.date }) });
  }).catch((e) => {
    shown.remove();
    $("ask-input").value = q;
    $("ask-msg").textContent = e && e.code === "empty" ? "Claude did not answer. Try asking again." : app.aiError(e, "The answer");
  }).finally(() => {
    asking = false; renderAsk();
    const last = $("ask-thread").lastElementChild;
    if (last && thread.length) last.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
}

// Opens Ask in the Review tab with this question and sends it (from a mistake or a word card).
export function askAbout(q) {
  if (asking) return;
  thread = [];
  if (location.hash !== "#review") location.hash = "#review";
  setTimeout(() => {
    $("ask-input").value = q;
    renderAsk();
    $("ask-card").scrollIntoView({ block: "start", behavior: "smooth" });
    if (app.sample) ask(); else $("ask-input").focus();
  }, 60);
}

export function wireAsk() {
  $("ask-go").onclick = ask;
  $("ask-input").maxLength = ASK_MAX;
  $("ask-input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } });
  $("ask-web").onchange = () => { setSettings({ askWeb: $("ask-web").checked }); renderAsk(); };
  setButton($("ask-new"), "plus", "New question");
  $("ask-new").onclick = () => { if (asking) return; thread = []; $("ask-msg").textContent = ""; renderAsk(); $("ask-input").focus(); };
  renderAsk();
}
