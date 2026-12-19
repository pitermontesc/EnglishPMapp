// Sync between devices: merging this device with the gist copy, and the GitHub calls.
import { describe, it, expect, vi, afterEach } from "vitest";
import { mergeSides, mergeSession, emptySide } from "../../src/core/sync.js";
import { findGist, readGist, createGist, writeGist, GIST_FILE } from "../../src/platform/gist.js";

const side = (data, stamps) => Object.assign(emptySide(), { data: Object.assign(emptySide().data, data), stamps: Object.assign(emptySide().stamps, stamps) });

describe("mergeSides", () => {
  it("takes records only the gist has, and sends records only this device has", () => {
    const local = side({ words: { why: { word: "why", misses: 1 } } }, { words: { why: 10 } });
    const remote = side({ vocab: { bleak: { word: "bleak" } } }, { vocab: { bleak: 20 } });
    const r = mergeSides(local, remote);
    expect(r.pull).toEqual([["vocab", "bleak"]]);
    expect(r.push).toBe(true);
    expect(r.merged.data.words.why.misses).toBe(1);
    expect(r.merged.stamps.vocab.bleak).toBe(20);
  });

  it("keeps the newer copy of a record", () => {
    const local = side({ words: { why: { word: "why", misses: 1 } } }, { words: { why: 10 } });
    const remote = side({ words: { why: { word: "why", misses: 4 } } }, { words: { why: 30 } });
    const r = mergeSides(local, remote);
    expect(r.merged.data.words.why.misses).toBe(4);
    expect(r.pull).toEqual([["words", "why"]]);
    expect(r.push).toBe(false);
    const back = mergeSides(remote, local);
    expect(back.merged.data.words.why.misses).toBe(4);
    expect(back.pull).toEqual([]);
    expect(back.push).toBe(true);
  });

  it("does nothing when both sides match", () => {
    const a = side({ words: { why: { word: "why" } } }, { words: { why: 5 } });
    const r = mergeSides(a, JSON.parse(JSON.stringify(a)));
    expect(r.pull).toEqual([]);
    expect(r.push).toBe(false);
  });

  it("never sends the stories bundled with the app", () => {
    const local = side({ lessons: { "2026-12-04": { date: "2026-12-04", source: "bundled" }, "2026-12-09": { date: "2026-12-09" } } }, { lessons: { "2026-12-04": 1, "2026-12-09": 2 } });
    const r = mergeSides(local, {});
    expect(Object.keys(r.merged.data.lessons)).toEqual(["2026-12-09"]);
  });

  it("works against an empty gist", () => {
    const r = mergeSides(side({ words: { a: { word: "a" } } }, { words: { a: 1 } }), {});
    expect(r.push).toBe(true);
    expect(r.pull).toEqual([]);
  });
});

describe("mergeSession", () => {
  const s = (reads, extra) => Object.assign({ date: "2026-12-04", lesson: "2026-12-04", reads, missed: [], drills: {}, speak: "" }, extra);
  it("keeps the sentences read on both devices the same day", () => {
    const web = s({ 0: { hit: 10, total: 10 }, 1: { hit: 5, total: 10 } }, { missed: ["cryptic"], drills: { 0: "a" } });
    const mac = s({ 1: { hit: 9, total: 10 }, 2: { hit: 8, total: 8 } }, { missed: ["bleak"], speak: "I think" });
    const m = mergeSession(web, 10, mac, 20);
    expect(Object.keys(m.reads).sort()).toEqual(["0", "1", "2"]);
    expect(m.reads[1].hit).toBe(9); // the newer reading of sentence 2
    expect(m.missed.sort()).toEqual(["bleak", "cryptic"]);
    expect(m.drills).toEqual({ 0: "a" });
    expect(m.speak).toBe("I think");
    expect(m.accuracy).toBe(Math.round(100 * 27 / 28));
  });
  it("keeps only the later one when the two devices read different stories that day", () => {
    const m = mergeSession(s({ 0: { hit: 1, total: 1 } }, { lesson: "a" }), 10, s({ 3: { hit: 1, total: 1 } }, { lesson: "b" }), 20);
    expect(m.lesson).toBe("b");
    expect(Object.keys(m.reads)).toEqual(["3"]);
  });
});

describe("gist client", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (status, body, headers = {}) => Promise.resolve(new Response(JSON.stringify(body), { status, headers }));

  it("finds the sync gist among the learner's gists", async () => {
    const fetch = vi.fn(() => reply(200, [{ id: "x", files: { "notes.md": {} } }, { id: "g1", html_url: "https://gist.github.com/g1", files: { [GIST_FILE]: {} } }]));
    vi.stubGlobal("fetch", fetch);
    expect(await findGist("tok")).toEqual({ id: "g1", url: "https://gist.github.com/g1" });
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
  });

  it("reads, creates and updates the gist file", async () => {
    const payload = { app: "daily-english", data: {} };
    const fetch = vi.fn((url, opts) => (opts && opts.method === "POST" ? reply(201, { id: "new", html_url: "u" })
      : opts && opts.method === "PATCH" ? reply(200, {})
      : reply(200, { files: { [GIST_FILE]: { content: JSON.stringify(payload) } } })));
    vi.stubGlobal("fetch", fetch);
    expect(await readGist("t", "g1")).toEqual(payload);
    expect(await createGist("t", payload)).toEqual({ id: "new", url: "u" });
    const body = JSON.parse(fetch.mock.calls[1][1].body);
    expect(body.public).toBe(false);
    await writeGist("t", "g1", payload);
    expect(fetch.mock.calls[2][0]).toBe("https://api.github.com/gists/g1");
  });

  it("names what went wrong", async () => {
    vi.stubGlobal("fetch", () => reply(401, {}));
    await expect(findGist("t")).rejects.toEqual({ code: "bad_token" });
    vi.stubGlobal("fetch", () => reply(403, {}, { "x-ratelimit-remaining": "0" }));
    await expect(findGist("t")).rejects.toEqual({ code: "rate_limited" });
    vi.stubGlobal("fetch", () => reply(403, {}, { "x-ratelimit-remaining": "50" }));
    await expect(findGist("t")).rejects.toEqual({ code: "no_permission" });
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await expect(findGist("t")).rejects.toEqual({ code: "offline" });
    vi.stubGlobal("fetch", () => reply(200, { files: { [GIST_FILE]: { content: "not json" } } }));
    await expect(readGist("t", "g")).rejects.toEqual({ code: "bad_file" });
  });
});

describe("two stories with the same date", () => {
  const s = (sig, reads) => ({ date: "2026-12-18", lesson: "2026-12-18", sig, reads, missed: [], drills: {} });
  it("never lays one device's reads over the other story's sentences", () => {
    const m = mergeSession(s("aaa", { 0: { hit: 3, total: 9 } }), 10, s("bbb", { 1: { hit: 9, total: 9 } }), 20);
    expect(m.sig).toBe("bbb");
    expect(Object.keys(m.reads)).toEqual(["1"]);
  });
  it("still joins the reads of the same story read on two devices", () => {
    const m = mergeSession(s("aaa", { 0: { hit: 3, total: 9 } }), 10, s("aaa", { 1: { hit: 9, total: 9 } }), 20);
    expect(Object.keys(m.reads).sort()).toEqual(["0", "1"]);
  });
});

describe("stories bundled with the app", () => {
  it("keep another device's own story for that date in the gist", () => {
    const local = side({ lessons: { "2026-12-20": { date: "2026-12-20", source: "bundled" } } }, { lessons: { "2026-12-20": 5 } });
    const remote = side({ lessons: { "2026-12-20": { date: "2026-12-20", source: "app", title: "B's story" } } }, { lessons: { "2026-12-20": 9 } });
    const r = mergeSides(local, remote);
    expect(r.merged.data.lessons["2026-12-20"].title).toBe("B's story");
    expect(r.pull).toEqual([]); // this device keeps showing its bundled copy
  });
});

describe("GitHub's secondary rate limit", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("is a pause, not a token without the gist permission", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify({ message: "You have exceeded a secondary rate limit." }), { status: 403, headers: { "x-ratelimit-remaining": "4000", "retry-after": "60" } })));
    await expect(findGist("t")).rejects.toEqual({ code: "rate_limited" });
  });
});
