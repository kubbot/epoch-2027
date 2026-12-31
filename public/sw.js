// Replaced by the production build. Only a fully installed release may take over.
const { version, files } = /*__SHELL__*/ null;
const home = self.registration.scope;
const prefix = 'epoch-2027:' + encodeURIComponent(home) + ':';
const cacheName = prefix + version;
const pathIsHashed = url => url.startsWith(new URL('assets/', home).href);
const shell = new Map(files.map(([path, integrity]) => [new URL(path, home).href, integrity]));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(Array.from(shell, ([url, integrity]) =>
      new Request(url, { cache: pathIsHashed(url) ? 'default' : 'reload', integrity, mode: 'same-origin' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(home)) return;
  if (req.mode === 'navigate') {
    // Always ask for the latest document online. Never replace the installed
    // page with a query-specific response, a redirect or an error page.
    url.search = url.hash = '';
    if (url.href === home + 'index.html') url.href = home;
    for (const lang of ['en', 'ja']) {
      if (url.href === home + lang || url.href === home + lang + '/') url.href = home + lang + '.html';
    }
    if (!shell.has(url.href)) return;
    event.respondWith((async () => {
      try {
        const response = await fetch(req, { cache: 'no-cache' });
        if (response.status < 500) return response;
      } catch { /* offline */ }
      return (await caches.match(url.href, { cacheName, ignoreVary: true })) || Response.error();
    })());
  } else if (shell.has(url.href) && url.href !== home) {
    // Precache uses same-origin mode. Module and font loads can send an
    // Origin header later. Match the canonical URL only inside the verified
    // release manifest so Vary: Origin cannot break offline startup.
    event.respondWith((async () => (await caches.match(url.href, { cacheName, ignoreVary: true })) || fetch(req))());
  }
});
