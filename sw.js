// WFLP Media service worker. Pass-through only, no caching, so visitors always get the latest site.
self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  // Only handle this site's own files. Other sites (like the podcast feed) load normally.
  if (new URL(request.url).origin !== self.location.origin) return;
  // Ask the network first so nothing stale is served. Use the browser cache only if offline.
  event.respondWith(
    fetch(request, { cache: "no-store" }).catch(function () {
      return fetch(request);
    })
  );
});
