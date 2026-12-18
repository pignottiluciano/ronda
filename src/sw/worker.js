// Service worker for offline use. Served as /sw.js by src/pages/sw.js.ts, which stamps a build version into the cache name.
const CACHE = 'ronda-__VERSION__';
const PAGES = ['/', '/en/', '/documentation/', '/en/documentation/', '/privacy/', '/en/privacy/'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const urls = new Set(['/favicon.svg', '/manifest.webmanifest', '/icon-192.png']);
      // Each page links its styles, fonts and entry script.
      for (const page of PAGES) {
        const response = await fetch(page, { cache: 'reload' });
        if (!response.ok) throw new Error(`Could not fetch ${page}`);
        await cache.put(page, response.clone());
        for (const [url] of (await response.text()).matchAll(/\/_astro\/[^"'\s)]+/g)) urls.add(url);
      }
      // A page names only its entry script; the chunks that script imports ("./x.js", or `./x.js` in a lazy import()) are found by
      // reading the scripts themselves. `urls` grows while it is walked, so imports of imports are found too.
      for (const url of urls) {
        if (!url.startsWith('/_astro/') || !url.endsWith('.js')) continue;
        const response = await fetch(url, { cache: 'reload' });
        if (!response.ok) throw new Error(`Could not fetch ${url}`);
        for (const [, name] of (await response.text()).matchAll(/["'`]\.\/([\w.-]+\.js)["'`]/g)) urls.add(`/_astro/${name}`);
      }
      await cache.addAll([...urls]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  if (request.mode === 'navigate') {
    // Network first so a new deploy shows up right away; the cached page is the offline fallback.
    // ponytail: on a very slow connection this waits for the network to time out before falling back.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request, { ignoreSearch: true })) ?? caches.match('/')),
    );
    return;
  }

  // Assets are fingerprinted, so a cached copy is always the right one. ignoreVary: a script loaded as a module sends an
  // Origin header the install fetch did not, so a server that answers `Vary: Origin` would otherwise never match.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
});
