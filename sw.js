// Service worker: aplikacja otwiera się offline (dane agenta wymagają połączenia).
//  - nawigacja (HTML): od razu kopia z pamięci (bez białego ekranu przy wolnej sieci – 20.12.2026), świeża wersja pobierana
//    w tle na następne otwarcie; nowa wersja aplikacji (podbity CACHE_VERSION) przeładowuje stronę przez controllerchange,
//  - pliki statyczne (ikony, manifest): najpierw pamięć, w tle aktualizacja,
//  - tylko własna domena i GET – nic z zewnątrz nie jest buforowane.
// Po każdej zmianie plików podbij CACHE_VERSION.
const CACHE_VERSION = "v57";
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

async function cacheFirstNavigate(e) {
  const cache = await caches.open(CACHE);
  const hit = (await cache.match(e.request, { ignoreSearch: true })) || (await cache.match("index.html"));
  const net = fetch(e.request, { cache: "no-cache" }).then((res) => {
    if (res.ok) return cache.put(e.request, res.clone()).then(() => res);
    return res;
  });
  if (hit) {
    e.waitUntil(net.catch(() => {})); // aktualizacja w tle, bez czekania
    return hit;
  }
  return net.catch(() => new Response("Offline", { status: 503 }));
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
  e.respondWith(request.mode === "navigate" ? cacheFirstNavigate(e) : staleWhileRevalidate(request));
});
