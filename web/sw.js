const CACHE = "khatarnak-calculator-v1";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./app3d.js", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", event =>
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)))
);
self.addEventListener("activate", event =>
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
  ))
);
self.addEventListener("fetch", event => {
  if (event.request.method === "GET") {
    event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request)));
  }
});