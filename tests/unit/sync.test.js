// @vitest-environment jsdom
// The same progress on every device: merging this device with the rows that changed in the
// account, and the calls the app makes to Supabase.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mergeCloud, mergeSession, emptySide } from "../../src/core/sync.js";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor/preferences", () => ({ Preferences: {} }));

const side = (data, stamps) => Object.assign(emptySide(), { data: Object.assign(emptySide().data, data), stamps: Object.assign(emptySide().stamps, stamps) });
const row = (collection, id, doc, stamp) => ({ collection, id, doc, stamp, updated_at: "2026-12-17T10:00:00+00:00" });

describe("mergeCloud", () => {
  it("takes rows only the account has, and sends records only this device has", () => {
    const local = side({ words: { why: { word: "why", misses: 1 } } }, { words: { why: 10 } });
    const r = mergeCloud(local, [row("vocab", "bleak", { word: "bleak" }, 20)], {});
    expect(r.pull).toEqual([["vocab", "bleak"]]);
    expect(r.merged.data.vocab.bleak).toEqual({ word: "bleak" });
    expect(r.merged.stamps.vocab.bleak).toBe(20);
    expect(r.push).toEqual([{ collection: "words", id: "why", doc: { word: "why", misses: 1 }, stamp: 10 }]);
    expect(r.known).toMatchObject({ words: { why: 10 }, vocab: { bleak: 20 } });
  });

  it("keeps the newer copy of a record, from either side", () => {
    const local = side({ words: { why: { word: "why", misses: 1 } } }, { words: { why: 10 } });
    const newer = mergeCloud(local, [row("words", "why", { word: "why", misses: 4 }, 30)], { words: { why: 10 } });
    expect(newer.pull).toEqual([["words", "why"]]);
    expect(newer.merged.data.words.why.misses).toBe(4);
    expect(newer.push).toEqual([]);
    const older = mergeCloud(local, [row("words", "why", { word: "why", misses: 0 }, 5)], { words: { why: 5 } });
    expect(older.pull).toEqual([]);
    expect(older.push).toEqual([{ collection: "words", id: "why", doc: { word: "why", misses: 1 }, stamp: 10 }]);
    expect(older.known.words.why).toBe(10);
  });

  it("sends only what changed since the account last had it", () => {
    const local = side({ words: { a: { word: "a" }, b: { word: "b" } } }, { words: { a: 1, b: 7 } });
    const r = mergeCloud(local, [], { words: { a: 1, b: 2 } });
    expect(r.push.map((p) => p.id)).toEqual(["b"]);
    expect(mergeCloud(local, [], r.known).push).toEqual([]);
  });

  it("does nothing when its own rows come back unchanged", () => {
    const local = side({ words: { why: { word: "why" } } }, { words: { why: 5 } });
    const r = mergeCloud(local, [row("words", "why", { word: "why" }, 5)], { words: { why: 5 } });
    expect(r.pull).toEqual([]);
    expect(r.push).toEqual([]);
  });

  it("keeps both devices' readings of the same day", () => {
    const s = (reads) => ({ date: "d", lesson: "d", reads, missed: [], drills: {} });
    const local = side({ sessions: { d: s({ 0: { hit: 1, total: 1 } }) } }, { sessions: { d: 10 } });
    const r = mergeCloud(local, [row("sessions", "d", s({ 1: { hit: 1, total: 1 } }), 20)], { sessions: { d: 3 } });
    expect(Object.keys(r.merged.data.sessions.d.reads)).toEqual(["0", "1"]);
    expect(r.pull).toEqual([["sessions", "d"]]);
    expect(r.push.map((p) => [p.id, p.stamp, Object.keys(p.doc.reads).join()])).toEqual([["d", 20, "0,1"]]);
  });

  it("never sends the stories bundled with the app", () => {
    const local = side({ lessons: { "2026-12-04": { date: "2026-12-04", source: "bundled" }, "2026-12-09": { date: "2026-12-09" } } }, { lessons: { "2026-12-04": 1, "2026-12-09": 2 } });
    expect(mergeCloud(local, [], {}).push.map((p) => p.id)).toEqual(["2026-12-09"]);
  });

  it("sends everything the first time, even records saved before stamps existed", () => {
    const r = mergeCloud(side({ words: { a: { word: "a" } } }, {}), [], {});
    expect(r.push).toEqual([{ collection: "words", id: "a", doc: { word: "a" }, stamp: 0 }]);
    expect(mergeCloud(side({ words: { a: { word: "a" } } }, {}), [], r.known).push).toEqual([]);
  });

  it("ignores rows it does not know", () => {
    const r = mergeCloud(emptySide(), [row("secrets", "x", { a: 1 }, 1), row("words", "y", null, 1)], {});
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

// A stand-in for the Supabase client: records what the app asks for.
const calls = [];
let session = null, replies = {};
function query(table) {
  const q = { table, ops: [] };
  const chain = new Proxy(q, {
    get(t, k) {
      if (k === "then") {
        calls.push(q);
        const out = (replies[table] || (() => ({ data: [], error: null })))(q);
        return (res, rej) => Promise.resolve(out).then(res, rej);
      }
      return (...args) => { q.ops.push([k, ...args]); return chain; };
    },
  });
  return chain;
}
vi.mock("@supabase/supabase-js", () => ({
  createClient: (url, key, opts) => {
    calls.push({ createClient: [url, key, opts.auth.detectSessionInUrl, typeof opts.auth.storage.getItem] });
    return {
      auth: {
        signInWithOtp: async (a) => { calls.push({ otp: a }); return replies.otp ? replies.otp(a) : { data: {}, error: null }; },
        verifyOtp: async (a) => { calls.push({ verify: a }); session = { user: { id: "u1", email: a.email } }; return { data: { user: session.user, session }, error: null }; },
        getSession: async () => ({ data: { session }, error: null }),
        signOut: async (a) => { calls.push({ signOut: a }); session = null; return { error: null }; },
      },
      from: (t) => query(t),
      rpc: async (fn) => { calls.push({ rpc: fn }); return { data: null, error: null }; },
    };
  },
}));

async function cloud(configured = true) {
  vi.resetModules();
  window.__cloud = configured ? { url: "https://demo.supabase.co", key: "pk_test" } : { url: "", key: "" };
  return import("../../src/platform/cloud.js");
}

describe("the account client", () => {
  beforeEach(() => { calls.length = 0; session = null; replies = {}; });

  it("says when accounts are not set up, without loading anything", async () => {
    const c = await cloud(false);
    expect(c.cloudSetUp()).toBe(false);
    await expect(c.sendCode("a@b.co")).rejects.toEqual({ code: "not_set_up" });
    expect(calls).toEqual([]);
  });

  it("sends a code only to emails that already have an account, and signs in with it", async () => {
    const c = await cloud();
    await c.sendCode("ana@example.com");
    expect(calls[0].createClient).toEqual(["https://demo.supabase.co", "pk_test", false, "function"]);
    expect(calls[1].otp).toEqual({ email: "ana@example.com", options: { shouldCreateUser: false } });
    expect(await c.verifyCode("ana@example.com", "123456")).toBe("ana@example.com");
    expect(calls[2].verify).toEqual({ email: "ana@example.com", token: "123456", type: "email" });
    expect(await c.account()).toEqual({ id: "u1", email: "ana@example.com" });
    await c.signOut();
    expect(calls.at(-1).signOut).toEqual({ scope: "local" });
    expect(await c.account()).toBe(null);
  });

  it("names what went wrong", async () => {
    const c = await cloud();
    const fail = (error) => { replies.otp = () => ({ data: null, error }); return c.sendCode("x@y.co"); };
    await expect(fail({ code: "otp_disabled", status: 422, message: "Signups not allowed for otp" })).rejects.toEqual({ code: "not_approved" });
    await expect(fail({ code: "over_email_send_rate_limit", status: 429 })).rejects.toEqual({ code: "rate_limited" });
    await expect(fail({ name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 })).rejects.toEqual({ code: "offline" });
    await expect(fail({ code: "otp_expired", status: 403 })).rejects.toEqual({ code: "bad_code" });
    await expect(fail({ code: "email_address_invalid", status: 400 })).rejects.toEqual({ code: "bad_email" });
    await expect(fail({ code: "refresh_token_not_found", status: 400 })).rejects.toEqual({ code: "signed_out" });
    await expect(fail({ code: "something_new", status: 500 })).rejects.toEqual({ code: "error" });
  });

  it("asks only for rows written after the last sync, a page at a time", async () => {
    const c = await cloud();
    const all = Array.from({ length: 501 }, (_, i) => ({ collection: "words", id: "w" + i, doc: {}, stamp: i, updated_at: "t" + i }));
    replies.records = (q) => { const [, from, to] = q.ops.find((o) => o[0] === "range"); return { data: all.slice(from, to + 1), error: null }; };
    const rows = await c.pullRows("2026-12-17T09:00:00+00:00");
    expect(rows.length).toBe(501);
    const first = calls.find((x) => x.table === "records");
    expect(first.ops[0]).toEqual(["select", "collection,id,doc,stamp,updated_at"]);
    expect(first.ops).toContainEqual(["gt", "updated_at", "2026-12-17T09:00:00+00:00"]);
    expect(first.ops).toContainEqual(["order", "updated_at", { ascending: true }]);
    expect(calls.filter((x) => x.table === "records").length).toBe(2);
    calls.length = 0;
    replies.records = () => ({ data: [], error: null });
    await c.pullRows("");
    expect(calls.find((x) => x.table === "records").ops.some((o) => o[0] === "gt")).toBe(false);
  });

  it("saves rows under the signed-in account, in pieces", async () => {
    const c = await cloud();
    await c.verifyCode("ana@example.com", "123456");
    const rows = Array.from({ length: 150 }, (_, i) => ({ collection: "words", id: "w" + i, doc: { word: "w" + i }, stamp: i }));
    await c.pushRows(rows);
    const ups = calls.filter((x) => x.table === "records").map((x) => x.ops.find((o) => o[0] === "upsert"));
    expect(ups.map((u) => u[1].length)).toEqual([100, 50]);
    expect(ups[0][1][0]).toEqual({ user_id: "u1", collection: "words", id: "w0", doc: { word: "w0" }, stamp: 0 });
    expect(ups[0][2]).toEqual({ onConflict: "user_id,collection,id" });
  });

  it("will not save rows when nobody is signed in", async () => {
    const c = await cloud();
    await expect(c.pushRows([{ collection: "words", id: "a", doc: {}, stamp: 1 }])).rejects.toEqual({ code: "signed_out" });
  });

  it("deletes the account and signs out", async () => {
    const c = await cloud();
    await c.verifyCode("ana@example.com", "123456");
    await c.deleteAccount();
    expect(calls.some((x) => x.rpc === "delete_my_account")).toBe(true);
    expect(await c.account()).toBe(null);
  });
});
