/* كنف PWA — service worker
   يخزّن هيكل التطبيق للعمل دون اتصال، ويحدّثه عند توفر نسخة جديدة.
   طلبات قاعدة البيانات (Supabase) لا تُخزَّن أبدًا. */
const CACHE = "knf-v31";
const SHELL = [
  ".",
  "index.html",
  "styles.css",
  "app.js",
  "parse.js",
  "pdf.js",
  "xlsx.js",
  "drive.js",
  "config.js",
  "manifest.webmanifest",
  "icons/icon-192-v3.png",
  "icons/icon-512-v3.png",
  "icons/maskable-512-v3.png",
  "icons/apple-touch-icon-v3.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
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
  // الشبكة أولًا دائمًا حتى تصل التحديثات فورًا، والتخزين للعمل دون اتصال فقط
  // شبكة ضعيفة: بعد 4 ثوانٍ نفتح النسخة المحفوظة بدل ما يعلّق التطبيق
  const cached = () => caches.match(e.request, { ignoreSearch: true });
  // no-cache: نسأل الموقع عن الأحدث بدل نسخة المتصفح المحفوظة 10 دقائق
  const net = fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) { // بدون ما بعد «؟» حتى لا يُحفظ رمز رابط العقد
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(url.origin + url.pathname, copy));
        }
        return res;
      });
  const slow = new Promise((ok) => setTimeout(ok, 4000)).then(cached).then((hit) => hit || net);
  e.respondWith(Promise.race([net, slow]).catch(cached));
});

/* ---------- الإشعارات ---------- */
self.addEventListener("push", (e) => {
  let m = {};
  try { m = e.data.json(); } catch (x) { /* إشعار بلا محتوى */ }
  e.waitUntil(self.registration.showNotification(m.title || "كنف", {
    body: m.body || "", tag: m.tag, dir: "rtl", lang: "ar",
    icon: "icons/icon-192-v3.png", badge: "icons/icon-192-v3.png", data: { id: m.id || "" }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const id = (e.notification.data && e.notification.data.id) || "";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // نتجاهل صفحة توقيع الزبون إن كانت مفتوحة
    const win = wins.find((w) => !new URL(w.url).searchParams.has("sign"));
    if (win) { await win.focus(); if (id) win.postMessage({ open: id }); return; }
    await self.clients.openWindow("./" + (id ? "?open=" + encodeURIComponent(id) : ""));
  })());
});
