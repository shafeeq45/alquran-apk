const CACHE_NAME = "bilalquran-shell-v2";
const CORE_ASSETS = [
  "/",
  "/quran",
  "/jadwal-sholat",
  "/kiblat",
  "/tafsir",
  "/pengaturan",
  "/halaman/1",
  "/surat/1",
  "/manifest.json",
  "/icons/logo.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          CORE_ASSETS.map((url) => cache.add(url).catch(() => {}))
        )
      )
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
            .filter((k) => k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function matchDynamicShell(request, url) {
  const cachedExact = await caches.match(request);
  if (cachedExact) return cachedExact;

  const cachedPath = await caches.match(url.pathname);
  if (cachedPath) return cachedPath;

  if (url.pathname.startsWith("/halaman/")) {
    const shell = await caches.match("/halaman/1");
    if (shell) return shell;
  }
  if (url.pathname.startsWith("/surat/")) {
    const shell = await caches.match("/surat/1");
    if (shell) return shell;
  }
  return caches.match("/");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isGoogleFont =
    url.hostname.includes("fonts.googleapis.com") ||
    url.hostname.includes("fonts.gstatic.com");

  // Jangan intercept API eksternal atau streaming audio MP3
  if (url.origin !== self.location.origin && !isGoogleFont) {
    return;
  }

  // Navigasi HTML: network-first dengan fallback shell rute dinamis (/halaman/*, /surat/*)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy);
              if (url.pathname.startsWith("/halaman/")) {
                cache.put("/halaman/1", response.clone());
              } else if (url.pathname.startsWith("/surat/")) {
                cache.put("/surat/1", response.clone());
              }
            });
          }
          return response;
        })
        .catch(() => matchDynamicShell(request, url))
    );
    return;
  }

  // Request RSC payload Next.js (?_rsc=...)
  if (url.searchParams.has("_rsc")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Aset statis Next.js, ikon, & Google Fonts: stale-while-revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json" ||
    isGoogleFont
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});
