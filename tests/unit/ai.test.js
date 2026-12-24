// Claude calls, with the Anthropic SDK replaced by a fake client (no network, no API key used).
import { describe, it, expect, vi, beforeEach } from "vitest";

const sdk = vi.hoisted(() => {
  class APIError extends Error { constructor(status) { super("api"); this.status = status; } }
  class AuthenticationError extends APIError {}
  class PermissionDeniedError extends APIError {}
  class NotFoundError extends APIError {}
  class RateLimitError extends APIError {}
  class APIConnectionError extends APIError {}
  const state = { reply: null, replies: null, error: null, errors: null, lastParams: null, allParams: [], constructed: [] };
  class Anthropic {
    constructor(opts) {
      state.constructed.push(opts);
      this.beta = { messages: { stream: (params) => {
        state.lastParams = params; state.allParams.push(params);
        const handlers = {};
        return {
          on(ev, fn) { handlers[ev] = fn; return this; },
          async finalMessage() {
            const err = state.errors && state.errors.length ? state.errors.shift() : state.error;
            if (err) throw err;
            const r = state.replies && state.replies.length ? state.replies.shift() : state.reply;
            if (r.content) { // whole blocks: a reply with web search
              for (const b of r.content) {
                handlers.streamEvent && handlers.streamEvent({ type: "content_block_start", content_block: b });
                if (b.type === "text") handlers.text && handlers.text(b.text, b.text);
              }
              return { stop_reason: r.stop_reason || "end_turn", content: r.content };
            }
            let snap = "";
            for (const part of r.parts || []) { snap += part; handlers.text && handlers.text(part, snap); }
            return { stop_reason: r.stop_reason || "end_turn", content: [{ type: "text", text: (r.parts || []).join("") }, { type: "thinking", thinking: "x" }] };
          },
        };
      } } };
    }
  }
  Object.assign(Anthropic, { APIError, AuthenticationError, PermissionDeniedError, NotFoundError, RateLimitError, APIConnectionError });
  return { Anthropic, state };
});
vi.mock("@anthropic-ai/sdk", () => ({ default: sdk.Anthropic }));

const { createAI, parseJSONReply, replyOf, requestParams, SEARCH_TOOL, DEFAULT_MODEL, MODELS } = await import("../../src/platform/ai.js");

beforeEach(() => { sdk.state.reply = { parts: ["ok"] }; sdk.state.replies = null; sdk.state.error = null; sdk.state.errors = null; sdk.state.lastParams = null; sdk.state.allParams = []; sdk.state.constructed = []; });

describe("createAI", () => {
  it("needs an API key", () => {
    expect(createAI("", "x")).toBeNull();
    expect(createAI(undefined)).toBeNull();
  });
  it("uses Opus 5.5 by default and offers only current models", () => {
    expect(DEFAULT_MODEL).toBe("claude-opus-5-5");
    expect(createAI("k").model).toBe("claude-opus-5-5");
    expect(MODELS.map((m) => m.id)).toEqual(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]);
  });
  it("does not set up the SDK client until Claude is first asked", async () => {
    const ai = createAI("sk-test");
    expect(sdk.state.constructed).toEqual([]);
    await ai.ask("a"); await ai.ask("b");
    expect(sdk.state.constructed.length).toBe(1);
  });
  it("streams a JSON reply too, so the app can show progress", async () => {
    sdk.state.reply = { parts: ['{"title":', '"Hi"}'] };
    const seen = [];
    expect(await createAI("k").askJSON("x", { onText: (u) => seen.push(u.text) })).toEqual({ title: "Hi" });
    expect(seen).toEqual(['{"title":', '{"title":"Hi"}']);
  });
  it("calls the API from the app with the learner's key", async () => {
    await createAI("sk-test", "claude-haiku-5-5").ask("hi");
    expect(sdk.state.constructed[0]).toEqual({ apiKey: "sk-test", dangerouslyAllowBrowser: true });
  });
});

describe("ask", () => {
  it("streams the text as it arrives and returns the whole answer", async () => {
    sdk.state.reply = { parts: ["Good ", "job."] };
    const seen = [];
    const out = await createAI("k").ask("feedback please", { onText: (u) => seen.push(u.text) });
    expect(out).toBe("Good job.");
    expect(seen).toEqual(["Good ", "Good job."]);
  });
  it("sends the effort and the refusal fallback for Opus and Sonnet only", async () => {
    await createAI("k", "claude-opus-5-5").ask("x", { effort: "low" });
    expect(sdk.state.lastParams).toMatchObject({ model: "claude-opus-5-5", output_config: { effort: "low" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    expect(sdk.state.lastParams.messages).toEqual([{ role: "user", content: "x" }]);
    await createAI("k", "claude-haiku-5-5").ask("x");
    expect(sdk.state.lastParams.betas).toBeUndefined();
    expect(sdk.state.lastParams.fallbacks).toBeUndefined();
    expect(sdk.state.lastParams.output_config).toEqual({ effort: "low" });
  });
  it("reports a refusal", async () => {
    sdk.state.reply = { parts: [], stop_reason: "refusal" };
    await expect(createAI("k").ask("x")).rejects.toEqual({ code: "refusal" });
  });
  it.each([
    [() => new sdk.Anthropic.AuthenticationError(401), "bad_key"],
    [() => new sdk.Anthropic.PermissionDeniedError(403), "no_access"],
    [() => new sdk.Anthropic.NotFoundError(404), "model_not_found"],
    [() => new sdk.Anthropic.RateLimitError(429), "rate_limited"],
    [() => new sdk.Anthropic.APIConnectionError(), "offline"],
    [() => new sdk.Anthropic.APIError(529), "overloaded"],
    [() => new sdk.Anthropic.APIError(500), "server_error"],
    [() => new sdk.Anthropic.APIError(400), "api_error_400"],
    [() => new Error("boom"), "error"],
  ])("turns API errors into app error codes (%#)", async (make, code) => {
    sdk.state.error = make();
    await expect(createAI("k").ask("x")).rejects.toEqual({ code });
  });
});

describe("askJSON and parseJSONReply", () => {
  it("reads the JSON object even inside prose or a code fence", () => {
    expect(parseJSONReply('Here it is:\n```json\n{"a": {"b": [1, 2]}}\n```\nDone.')).toEqual({ a: { b: [1, 2] } });
  });
  it("rejects replies without valid JSON", () => {
    expect(() => parseJSONReply("no json here")).toThrow();
    try { parseJSONReply("{ broken: }"); } catch (e) { expect(e).toEqual({ code: "invalid_json" }); }
  });
  it("asks Claude and returns the parsed lesson", async () => {
    sdk.state.reply = { parts: ['{"title":"A story","sentences":["One."]}'] };
    const out = await createAI("k").askJSON("make a lesson");
    expect(out).toEqual({ title: "A story", sentences: ["One."] });
    expect(sdk.state.lastParams.output_config).toEqual({ effort: "medium" });
  });
});

// A reply that searched the web: a sentence before the search, the search and its results, then the cited answer.
const searched = () => [
  { type: "text", text: "Let me check a dictionary." },
  { type: "server_tool_use", id: "srvtoolu_1", name: "web_search", input: { query: "since vs for" } },
  { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: "https://dictionary.cambridge.org/grammar/for-since", title: "For or since? - Cambridge", encrypted_content: "x" }, { type: "web_search_result", url: "https://example.com/b", title: "B", encrypted_content: "y" }] },
  { type: "text", text: "Usa since con un momento", citations: [{ type: "web_search_result_location", url: "https://dictionary.cambridge.org/grammar/for-since", title: "For or since? - Cambridge", cited_text: "since + point in time", encrypted_index: "z" }] },
  { type: "text", text: " y for con un periodo.", citations: null },
];

describe("skills, web search and sources", () => {
  it("sends the skills and the learner profile as the system prompt, only when a request names skills", async () => {
    const ai = createAI("k", "claude-opus-5-5", { profile: () => "# About this learner\n- Story level now: C1." });
    await ai.ask("x", { skills: ["grammar"] });
    const sys = sdk.state.lastParams.system;
    expect(sys[0].text).toMatch(/## Skill: tutor[\s\S]*## Skill: grammar/);
    expect(sys[0].cache_control).toEqual({ type: "ephemeral" });
    expect(sys[1].text).toMatch(/Story level now: C1/);
    await ai.ask("draw", {});
    expect(sdk.state.lastParams.system).toBeUndefined();
    expect(sdk.state.lastParams.tools).toBeUndefined();
  });
  it("adds web search only when asked", () => {
    expect(requestParams("claude-haiku-5-5", "q", { search: true }).tools).toEqual([SEARCH_TOOL]);
    expect(SEARCH_TOOL).toEqual({ type: "web_search_20260209", name: "web_search", max_uses: 3 });
    expect(requestParams("claude-haiku-5-5", "q", {}).tools).toBeUndefined();
  });
  it("keeps the answer after the search, with the cited pages", () => {
    const r = replyOf(searched());
    expect(r.text).toBe("Usa since con un momento y for con un periodo.");
    expect(r.sources).toEqual([{ url: "https://dictionary.cambridge.org/grammar/for-since", title: "For or since? - Cambridge" }]);
    expect(r.searched).toBe(1);
  });
  it("falls back to the first results when nothing was cited, and has no sources without a search", () => {
    const blocks = searched().map((b) => (b.type === "text" ? Object.assign({}, b, { citations: null }) : b));
    expect(replyOf(blocks).sources.map((s) => s.title)).toEqual(["For or since? - Cambridge", "B"]);
    expect(replyOf([{ type: "text", text: "Hi" }])).toEqual({ text: "Hi", sources: [], results: [], searched: 0 });
  });
  it("lists every page the searches returned, for the story's news link", () => {
    expect(replyOf(searched()).results.map((s) => s.title)).toEqual(["For or since? - Cambridge", "B"]);
  });
  it("chat streams only the answer once a search is done, and reports the search", async () => {
    sdk.state.reply = { content: searched() };
    const seen = [], searches = [];
    const r = await createAI("k").chat([{ role: "user", content: "since or for?" }], { search: true, skills: ["research"], onText: (u) => seen.push(u.text), onSearch: () => searches.push(1) });
    expect(r.text).toBe("Usa since con un momento y for con un periodo.");
    expect(searches.length).toBe(1);
    expect(seen[0]).toBe("Let me check a dictionary.");
    expect(seen[seen.length - 1]).toBe("Usa since con un momento y for con un periodo.");
    expect(sdk.state.lastParams.tools).toEqual([SEARCH_TOOL]);
  });
  it("continues a paused turn with what Claude has written so far", async () => {
    const first = searched().slice(0, 3);
    sdk.state.replies = [{ content: first, stop_reason: "pause_turn" }, { content: searched().slice(3) }];
    const r = await createAI("k").chat([{ role: "user", content: "q" }], { search: true });
    expect(sdk.state.allParams.length).toBe(2);
    expect(sdk.state.allParams[1].messages).toEqual([{ role: "user", content: "q" }, { role: "assistant", content: first }]);
    expect(r.text).toBe("Usa since con un momento y for con un periodo.");
    expect(r.sources.length).toBe(1);
  });
  it("answers without the web when the key may not search", async () => {
    sdk.state.errors = [new sdk.Anthropic.APIError(400)];
    sdk.state.reply = { parts: ["Sin búsqueda."] };
    const r = await createAI("k").chat([{ role: "user", content: "q" }], { search: true });
    expect(r).toMatchObject({ text: "Sin búsqueda.", searchOff: true });
    expect(sdk.state.allParams[1].tools).toBeUndefined();
  });
});
