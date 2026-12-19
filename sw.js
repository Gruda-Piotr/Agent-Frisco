// Service worker: aplikacja otwiera się offline (dane agenta wymagają połączenia).
//  - nawigacja (HTML): najpierw sieć z pominięciem pamięci podręcznej przeglądarki (świeża wersja przy każdym starcie), bez sieci – kopia z pamięci, a w ostateczności index.html,
//  - pliki statyczne (ikony, manifest): najpierw pamięć, w tle aktualizacja,
//  - tylko własna domena i GET – nic z zewnątrz nie jest buforowane.
// Po każdej zmianie plików podbij CACHE_VERSION.
const CACHE_VERSION = "v45";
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
    const res = await fetch(request, { cache: "no-cache" }); // zawsze sprawdź u serwera (304 – szybko), bez starej kopii przeglądarki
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
