// Permite instalar el panel como app. Los datos siempre se piden en vivo (nunca se guardan copias).
var CACHE = "aogane-panel-v1";
var BASE = ["/panel/", "/panel/panel.css", "/panel/panel.js", "/panel/icon-192.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.indexOf("/api/") === 0) return;
  // Primero internet; si no hay conexión, la última versión guardada del panel
  e.respondWith(
    fetch(e.request).then(function (r) {
      if (r.ok && url.pathname.indexOf("/panel/") === 0) {
        var copia = r.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copia); });
      }
      return r;
    }).catch(function () { return caches.match(e.request); })
  );
});
