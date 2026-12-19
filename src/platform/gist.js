// The sync copy lives in one secret gist on the learner's GitHub account, reached with their
// own token (classic, "gist" scope; or fine-grained with Gists: read and write). The token is
// kept only on the device. Errors come back as { code } with code one of:
// bad_token, no_permission, rate_limited, not_found, offline, bad_file, http_<status>.
export const GIST_FILE = "daily-english-sync.json";
export const GIST_DESCRIPTION = "Daily English: progress sync (written by the app, do not edit)";
const API = "https://api.github.com";

async function gh(token, path, opts = {}) {
  let res;
  try {
    res = await fetch(API + path, Object.assign({}, opts, {
      headers: Object.assign({ Accept: "application/vnd.github+json", Authorization: "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28" },
        opts.body ? { "Content-Type": "application/json" } : {}),
    }));
  } catch (e) { throw { code: "offline" }; }
  if (res.ok) return res.json();
  if (res.status === 401) throw { code: "bad_token" };
  if (res.status === 403 || res.status === 429) {
    // GitHub's secondary limit answers 403 with retry-after (or says "rate limit") while requests remain:
    // that is a pause, not a token without the gist permission.
    let body = ""; try { body = await res.text(); } catch (e) { /* no body */ }
    const limited = res.status === 429 || res.headers.get("x-ratelimit-remaining") === "0" || res.headers.get("retry-after") != null || /rate limit/i.test(body);
    throw { code: limited ? "rate_limited" : "no_permission" };
  }
  if (res.status === 404) throw { code: "not_found" };
  throw { code: "http_" + res.status };
}

// The learner's sync gist, or null if there is none yet. Looks through their newest 300 gists.
export async function findGist(token) {
  for (let page = 1; page <= 3; page++) {
    const list = await gh(token, "/gists?per_page=100&page=" + page);
    const hit = list.find((g) => g.files && g.files[GIST_FILE]);
    if (hit) return { id: hit.id, url: hit.html_url };
    if (list.length < 100) break;
  }
  return null;
}

// The payload saved in the gist, or null if its file is missing or empty.
export async function readGist(token, id) {
  const g = await gh(token, "/gists/" + encodeURIComponent(id));
  const f = g.files && g.files[GIST_FILE];
  if (!f) return null;
  let text = f.content;
  if (f.truncated) { // over 1 MB: GitHub sends the whole file from its raw address
    try { const r = await fetch(f.raw_url); if (!r.ok) throw new Error(); text = await r.text(); } catch (e) { throw { code: "offline" }; }
  }
  if (!text) return null;
  try { const v = JSON.parse(text); if (v && v.app === "daily-english") return v; } catch (e) { /* fall through */ }
  throw { code: "bad_file" };
}

export async function createGist(token, payload) {
  const g = await gh(token, "/gists", { method: "POST", body: JSON.stringify({ description: GIST_DESCRIPTION, public: false, files: { [GIST_FILE]: { content: JSON.stringify(payload) } } }) });
  return { id: g.id, url: g.html_url };
}

export async function writeGist(token, id, payload) {
  await gh(token, "/gists/" + encodeURIComponent(id), { method: "PATCH", body: JSON.stringify({ files: { [GIST_FILE]: { content: JSON.stringify(payload) } } }) });
}
