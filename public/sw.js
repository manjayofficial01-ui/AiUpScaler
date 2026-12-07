/**
 * Ai_UpScaler service worker.
 *
 * Minimal by design: it exists to make the studio installable (a fetch
 * handler is one of Chrome's install criteria) and to cache immutable
 * build assets. API routes and documents are always fetched live — the
 * studio is local-first, not offline-shell.
 */
const CACHE = "ai-upscaler-static-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never intercept API traffic or documents — always live.
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") return;

  // Cache-first only for immutable build output and static assets.
  const cacheable =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname === "/icon.svg" ||
    url.pathname.startsWith("/samples/");

  if (!cacheable) return;

  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
