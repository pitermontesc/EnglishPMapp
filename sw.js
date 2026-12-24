// Offline support for the web/PWA build: the app shell is served from cache
// when there is no connection. Calls to the Claude API are never cached.
// The page is also served cross-origin isolated (the two headers below; GitHub Pages cannot send them), so the
// natural voice (src/platform/neural.js) can use several threads. "credentialless" still lets the page load
// other sites' files and call their APIs as before; browsers without it simply stay as they were.
const CACHE = "daily-english-v1";

function isolated(res) {
  if (!res || res.type === "opaqueredirect" || res.status === 0) return res;
  const headers = new Headers(res.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "credentialless");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "./index.html", "./manifest.webmanifest"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // Network first for the page, so a new version shows up as soon as it is online.
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("./index.html", copy)); return isolated(res); })
        .catch(() => caches.match("./index.html").then(isolated))
    );
    return;
  }
  // Build assets have hashed names: cache first, then network. A worker's script needs the same headers as the
  // page, or an isolated page may not start it.
  const worker = req.destination === "worker";
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })).then((res) => (worker ? isolated(res) : res))
  );
});
