// Claude, called with the learner's own Anthropic API key (kept on the device).
// Replaces the artifact's `sample` capability: ask(prompt, {onText}) streams text,
// askJSON(prompt) returns a parsed JSON object, chat(messages) returns { text, sources } for the Ask section.
// Requests that name skills (opts.skills) get them, with the learner profile, as the system prompt.
// The SDK is most of the app's code, so it loads only when Claude is first needed (or warmed up
// in the background once a key is saved): the app itself starts without waiting for it.
import { systemBlocks } from "../core/skills.js";

let sdkLoad = null;
function loadSDK() {
  if (!sdkLoad) sdkLoad = import("@anthropic-ai/sdk").then((m) => m.default).catch((e) => { sdkLoad = null; throw e; });
  return sdkLoad;
}

// Fetches the SDK and opens the connection to the API ahead of the first request, so a tap on
// "Create today's story" does not also wait for a download and a TLS handshake.
export function warmUp() {
  loadSDK().catch(() => {});
  if (typeof document !== "undefined" && !document.querySelector('link[rel="preconnect"][href="https://api.anthropic.com"]')) {
    const l = document.createElement("link");
    l.rel = "preconnect"; l.href = "https://api.anthropic.com"; l.crossOrigin = "anonymous";
    document.head.appendChild(l);
  }
}

export const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (best quality)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (faster, cheaper)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (fastest, cheapest)" },
];
export const DEFAULT_MODEL = "claude-opus-5-5";
// Models that accept server-side refusal fallbacks.
const FALLBACK_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5"];

// Web search, when a request asks for it: Claude decides whether to search (up to 3 times a request) and cites
// what it used. Each search is billed on the learner's own Anthropic account.
export const SEARCH_TOOL = { type: "web_search_20260209", name: "web_search", max_uses: 3 };

// The request body. messages: a prompt string or a list of { role, content }. opts: effort, skills (array of skill
// names: the skills and the learner profile become the system prompt; leave it out for no system prompt), search.
export function requestParams(model, messages, opts = {}, profile = "") {
  const p = {
    model,
    max_tokens: 64000,
    output_config: { effort: opts.effort || "low" },
    messages: typeof messages === "string" ? [{ role: "user", content: messages }] : messages,
  };
  if (Array.isArray(opts.skills)) p.system = systemBlocks(opts.skills, profile);
  if (opts.search) p.tools = [SEARCH_TOOL];
  if (FALLBACK_MODELS.includes(model)) {
    p.betas = ["server-side-fallback-2026-07-01"];
    p.fallbacks = "default";
  }
  return p;
}

// What a finished reply says: the text after the last web search (what Claude wrote before searching is only
// "let me check"), the pages it cited (or, if it cited none, the first results it found), every page the searches
// found (results) and how many searches ran.
export function replyOf(content) {
  const blocks = content || [];
  let from = 0;
  blocks.forEach((b, i) => { if (b && b.type === "web_search_tool_result") from = i + 1; });
  const texts = blocks.slice(from).filter((b) => b && b.type === "text");
  const sources = [], seen = new Set();
  const add = (url, title) => { if (url && !seen.has(url) && /^https?:\/\//.test(url)) { seen.add(url); sources.push({ url, title: title || url }); } };
  texts.forEach((b) => (b.citations || []).forEach((c) => { if (c && c.type === "web_search_result_location") add(c.url, c.title); }));
  if (!sources.length) blocks.forEach((b) => { if (b && b.type === "web_search_tool_result" && Array.isArray(b.content)) b.content.slice(0, 3).forEach((r) => add(r.url, r.title)); });
  const searched = blocks.filter((b) => b && b.type === "server_tool_use" && b.name === "web_search").length;
  const results = [];
  blocks.forEach((b) => { if (b && b.type === "web_search_tool_result" && Array.isArray(b.content)) b.content.forEach((r) => { if (r && r.url) results.push({ url: r.url, title: r.title || r.url }); }); });
  return { text: texts.map((b) => b.text).join(""), sources: sources.slice(0, 6), results, searched };
}

// profile: a function returning the learner profile text (core/skills.js), read at each request.
export function createAI(apiKey, model, { profile } = {}) {
  if (!apiKey) return null;
  const chosen = model || DEFAULT_MODEL;
  let client = null;

  // One request, streamed. A long turn with web search may pause (stop_reason "pause_turn"): it is sent back as
  // is and continues, a few times at most. onText gets the text so far; after a search it starts over, with the
  // answer. onSearch is told when a search starts.
  async function run(messages, opts, Anthropic) {
    if (!client) client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true }); // the browser flag lets a page or app web view call the API
    const convo = typeof messages === "string" ? [{ role: "user", content: messages }] : messages.slice();
    const who = Array.isArray(opts.skills) && profile ? String(profile() || "") : "";
    let content = [], acc = "";
    for (let turn = 0; turn < 4; turn++) {
      const stream = client.beta.messages.stream(requestParams(chosen, convo, opts, who));
      stream.on("streamEvent", (ev) => {
        if (ev.type !== "content_block_start") return;
        const t = ev.content_block && ev.content_block.type;
        if (t === "server_tool_use" && opts.onSearch) opts.onSearch();
        if (t === "web_search_tool_result") acc = "";
      });
      stream.on("text", (delta) => { acc += delta; if (opts.onText) opts.onText({ text: acc }); });
      const msg = await stream.finalMessage();
      if (msg.stop_reason === "refusal") throw { code: "refusal" };
      content = content.concat(msg.content);
      if (msg.stop_reason !== "pause_turn") break;
      convo.push({ role: "assistant", content: msg.content });
    }
    return replyOf(content);
  }

  // Like run(), but if web search is not allowed for this key (the organization turned it off), answers without
  // it and says so (searchOff).
  async function go(messages, opts = {}) {
    let Anthropic;
    try { Anthropic = await loadSDK(); } catch (e) { throw { code: "offline" }; }
    try {
      return await run(messages, opts, Anthropic);
    } catch (e) {
      if (opts.search && e instanceof Anthropic.APIError && (e.status === 400 || e.status === 403)) {
        try { return Object.assign(await run(messages, Object.assign({}, opts, { search: false }), Anthropic), { searchOff: true }); } catch (e2) { throw toAppError(e2, Anthropic); }
      }
      throw toAppError(e, Anthropic);
    }
  }

  async function ask(prompt, opts = {}) {
    return (await go(prompt, opts)).text;
  }
  // opts.onSources(pages) gets every page the searches found (with opts.search), next to the parsed reply.
  async function askJSON(prompt, opts = {}) {
    const r = await go(prompt, Object.assign({}, opts, { effort: opts.effort || "medium" }));
    if (opts.onSources) opts.onSources(r.results || []);
    return parseJSONReply(r.text);
  }
  // A conversation (the Ask section): returns { text, sources, searched, searchOff }.
  function chat(messages, opts = {}) { return go(messages, opts); }

  return { ask, askJSON, chat, model: chosen };
}

// The JSON object in a reply, even when Claude wraps it in a sentence or a code fence.
export function parseJSONReply(text) {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw { code: "invalid_json" };
  try { return JSON.parse(text.slice(start, end + 1)); } catch (e) { throw { code: "invalid_json" }; }
}

function toAppError(e, Anthropic) {
  if (e && e.code && !(e instanceof Error)) return e; // already ours
  if (e instanceof Anthropic.AuthenticationError) return { code: "bad_key" };
  if (e instanceof Anthropic.PermissionDeniedError) return { code: "no_access" };
  if (e instanceof Anthropic.NotFoundError) return { code: "model_not_found" };
  if (e instanceof Anthropic.RateLimitError) return { code: "rate_limited" };
  if (e instanceof Anthropic.APIConnectionError) return { code: "offline" };
  if (e instanceof Anthropic.APIError) {
    if (e.status === 529) return { code: "overloaded" };
    if (e.status >= 500) return { code: "server_error" };
    return { code: "api_error_" + (e.status || "unknown") };
  }
  return { code: "error" };
}
