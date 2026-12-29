// Prvo mreža (da nova pitanja odmah stignu), a kad je nema ili je prespora, keš.
const CACHE = "sumarski-kviz-v2";
const NETWORK_TIMEOUT_MS = 3000;
const ASSETS = [
  "./", "index.html", "style.css", "script.js", "utils.js", "store.js", "rings.js", "offline-builder.js",
  "questions.js", "firebase-config.js", "firebase-init.js", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png",
  ...["latin", "latin-ext"].flatMap((s) => [
    `fonts/barlow-${s}-400-normal.woff2`,
    `fonts/barlow-${s}-600-normal.woff2`,
    `fonts/barlow-condensed-${s}-700-normal.woff2`,
  ]),
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("sumarski-kviz-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function respond(event) {
  const cache = await caches.open(CACHE);
  const network = fetch(event.request).then(async (response) => {
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  });
  event.waitUntil(network.catch(() => {}));

  const cached = await cache.match(event.request, { ignoreSearch: true });
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS, cached));
  return Promise.race([network.catch(() => cached), timeout]);
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  event.respondWith(respond(event));
});
