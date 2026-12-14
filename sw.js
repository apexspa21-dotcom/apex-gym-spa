const CACHE_VERSION = "the-apex-pwa-v5";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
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
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never serve cached admin panel from customer PWA service worker
  if (url.pathname.endsWith("admin.html") || url.pathname.endsWith("admin.js")) {
    return;
  }

  // Network-first for HTML, JS, CSS, and manifest so updates arrive immediately while still working offline
  const isAppShell =
    req.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".webmanifest");

  if (isAppShell) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match("./index.html"))
        )
    );
    return;
  }

  // Cache-first with background refresh for images & icons
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
