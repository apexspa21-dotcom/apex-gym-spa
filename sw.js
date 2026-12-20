const CACHE_VERSION = "the-apex-spa-v6";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./video-db.js",
  "./store.js",
  "./qr.js",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icons/icon-192.png?v=2",
  "./assets/icons/icon-512.png?v=2",
  "./assets/icons/icon-maskable-512.png?v=2",
  "./assets/icons/apple-touch-icon.png?v=2",
  "./assets/images/apex-logo.jpg",
  "./assets/images/cardio-treadmills.jpg",
  "./assets/images/gym-panorama-lane.jpg",
  "./assets/images/apex-hero-poster.jpg",
  "./assets/images/freeweights-cardio.jpg",
  "./assets/images/strength-machines.jpg",
  "./assets/images/cardio-window-view.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (url.origin !== self.location.origin) return;

  const isShell =
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".webmanifest");

  if (isShell) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
