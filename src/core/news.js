// Stories written from the week's news (main.js, makeLesson) keep a link to the article. Pure functions.

// The article a story is based on: the one Claude names, only if the search really found it (found: every page the
// searches returned). An address the search never returned may be made up, so then there is no link.
export function newsOf(n, found) {
  const pages = (found || []).filter((s) => s && /^https:\/\//.test(s.url || ""));
  const named = n && typeof n.url === "string" ? pages.find((s) => s.url === n.url || s.url.replace(/\/$/, "") === n.url.replace(/\/$/, "")) : null;
  return named ? { title: String(n.title || named.title || ""), url: named.url, site: String(n.site || "") } : undefined;
}
