// Accounts and the copy of each learner's progress in Supabase. Sign-in is a one-time code sent
// to the learner's email; only emails the owner added to the project can sign in (sign-ups are
// off and the app never asks to create a user). The client library is loaded the first time it
// is needed, so the app starts as fast without it. Errors come back as { code } with code one of:
// not_set_up, not_approved, bad_email, bad_code, rate_limited, offline, signed_out, error.
import { CLOUD } from "./cloud-config.js";
import { authStorage } from "./storage.js";

export const cloudSetUp = () => !!(CLOUD.url && CLOUD.key);

let clientLoad = null;
function client() {
  if (!cloudSetUp()) return Promise.reject({ code: "not_set_up" });
  if (!clientLoad) {
    clientLoad = import("@supabase/supabase-js")
      .then(({ createClient }) => createClient(CLOUD.url, CLOUD.key, {
        auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      }))
      .catch(() => { clientLoad = null; throw { code: "offline" }; });
  }
  return clientLoad;
}

// What went wrong, in the app's words.
export function cloudError(e) {
  if (!e) return { code: "error" };
  if (e.code && /^(not_set_up|not_approved|bad_email|bad_code|rate_limited|offline|signed_out|error)$/.test(e.code) && !e.status) return { code: e.code };
  const code = String(e.code || ""), msg = String(e.message || ""), status = Number(e.status) || 0;
  if (e.name === "AuthRetryableFetchError" || e instanceof TypeError || /failed to fetch|network|load failed/i.test(msg)) return { code: "offline" };
  if (/rate_limit/.test(code) || status === 429) return { code: "rate_limited" };
  if (/^(otp_disabled|signup_disabled|user_not_found)$/.test(code) || /signups not allowed/i.test(msg)) return { code: "not_approved" };
  if (/^(validation_failed|email_address_invalid)$/.test(code)) return { code: "bad_email" };
  if (/^(otp_expired|invalid_credentials)$/.test(code) || /token has expired or is invalid/i.test(msg)) return { code: "bad_code" };
  if (/^(session_not_found|refresh_token_not_found|refresh_token_already_used|user_banned|bad_jwt)$/.test(code) || code === "PGRST301" || status === 401) return { code: "signed_out" };
  return { code: "error" };
}
async function run(fn) {
  let out;
  try { out = await fn(await client()); } catch (e) { throw cloudError(e); }
  if (out && out.error) throw cloudError(out.error);
  return out ? out.data : undefined;
}

export const sendCode = (email) => run((sb) => sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }));

// Signs in with the code from the email; returns the account's email.
export async function verifyCode(email, token) {
  const data = await run((sb) => sb.auth.verifyOtp({ email, token, type: "email" }));
  return (data && data.user && data.user.email) || email;
}

// The signed-in account on this device ({ id, email }) or null. Reads only what is saved here.
export async function account() {
  const data = await run((sb) => sb.auth.getSession());
  const u = data && data.session && data.session.user;
  return u ? { id: u.id, email: u.email } : null;
}

export async function signOut() {
  try { await run((sb) => sb.auth.signOut({ scope: "local" })); } catch (e) { /* signed out here either way */ }
}

// Rows of this account written after `since` (the server's updated_at; "" for all), oldest first.
export async function pullRows(since) {
  const rows = [], page = 500;
  for (let from = 0; ; from += page) {
    const batch = await run((sb) => {
      let q = sb.from("records").select("collection,id,doc,stamp,updated_at");
      if (since) q = q.gt("updated_at", since);
      return q.order("updated_at", { ascending: true }).order("collection").order("id").range(from, from + page - 1);
    });
    rows.push(...(batch || []));
    if (!batch || batch.length < page) return rows;
  }
}

// Saves rows ({ collection, id, doc, stamp }) to the account, a few hundred kilobytes at a time.
export async function pushRows(rows) {
  const me = await account();
  if (!me) throw { code: "signed_out" };
  let chunk = [], size = 0;
  const send = async () => {
    if (!chunk.length) return;
    const body = chunk; chunk = []; size = 0;
    await run((sb) => sb.from("records").upsert(body, { onConflict: "user_id,collection,id" }));
  };
  for (const r of rows) {
    const row = { user_id: me.id, collection: r.collection, id: r.id, doc: r.doc, stamp: r.stamp || 0 };
    const n = JSON.stringify(row).length;
    if (chunk.length && (size + n > 800000 || chunk.length >= 100)) await send();
    chunk.push(row); size += n;
  }
  await send();
}

// Deletes the account and every row it has, then signs out on this device.
export async function deleteAccount() {
  await run((sb) => sb.rpc("delete_my_account"));
  await signOut();
}
