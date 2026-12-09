const CACHE_NAME = "soleira-shell-v14";
const ICON_NAMES = [
  "add", "camera", "cameraSwitch", "checkin", "clock", "close", "conflict", "copy", "credential", "dashboard", "download", "edit", "error", "event", "expand", "export", "filter", "history", "info", "more", "offline", "organization", "participant", "people", "print", "refresh", "scan", "search", "success", "sync", "team", "ticket", "venue", "warning"
];
const ICON_ASSETS = [
  ...ICON_NAMES.map(name => "./images/icons-raster/" + name + ".png"),
  ...ICON_NAMES.map(name => "./images/icons-raster/on-dark/" + name + ".png")
];
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles-v4.css?v=14",
  "./data.js?v=14",
  "./app.js?v=14",
  "./manifest.webmanifest",
  "./images/brand/soleira-logo.png",
  "./images/brand/icon-192.png",
  "./images/brand/icon-512.png",
  "./images/events/festival.webp",
  "./images/events/summit.webp",
  "./images/events/sabores.webp",
  "./images/events/corrida.webp",
  "./images/events/criativa.webp",
  "./images/events/bem-estar.webp",
  ...ICON_ASSETS
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put("./index.html", copy));
      return response;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && url.origin === self.location.origin) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});
