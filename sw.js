/* كنف PWA — service worker
   يخزّن هيكل التطبيق للعمل دون اتصال، ويحدّثه عند توفر نسخة جديدة.
   طلبات قاعدة البيانات (Supabase) لا تُخزَّن أبدًا. */
const CACHE = "knf-v5";
const SHELL = [
  ".",
  "index.html",
  "styles.css",
  "app.js",
  "config.js",
  "manifest.webmanifest",
  "icons/icon-192-v2.png",
  "icons/icon-512-v2.png",
  "icons/maskable-512-v2.png",
  "icons/apple-touch-icon-v2.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // لا تخزين لأي طلب خارجي (قاعدة البيانات، واتساب، خطوط…)
  if (url.origin !== self.location.origin) return;
  // config.js: الشبكة أولًا حتى يصل أي تعديل إعدادات فورًا
  if (url.pathname.endsWith("config.js")) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const network = fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
