// Service worker: aplikacja otwiera siÄ™ offline (dane agenta wymagajÄ… poĹ‚Ä…czenia).
//  - nawigacja (HTML): najpierw sieÄ‡ z pominiÄ™ciem pamiÄ™ci podrÄ™cznej przeglÄ…darki (Ĺ›wieĹĽa wersja przy kaĹĽdym starcie), bez sieci â€“ kopia z pamiÄ™ci, a w ostatecznoĹ›ci index.html,
//  - pliki statyczne (ikony, manifest): najpierw pamiÄ™Ä‡, w tle aktualizacja,
//  - tylko wĹ‚asna domena i GET â€“ nic z zewnÄ…trz nie jest buforowane.
// Po kaĹĽdej zmianie plikĂłw podbij CACHE_VERSION.
const CACHE_VERSION = "v51";
const CACHE = `agent-frisco-${CACHE_VERSION}`;
const APP_SHELL = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request, { cache: "no-cache" }); // zawsze sprawdĹş u serwera (304 â€“ szybko), bez starej kopii przeglÄ…darki
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    return (await cache.match(request)) || (await cache.match("index.html")) || new Response("Offline", { status: 503 });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  const net = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit || new Response("", { status: 503 }));
  return hit || net;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  e.respondWith(request.mode === "navigate" ? networkFirst(request) : staleWhileRevalidate(request));
});
