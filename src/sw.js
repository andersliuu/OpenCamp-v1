// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-__VERSION__';
const FILES = __FILES__; // path: SHA-256 of its contents

self.addEventListener('install', (e) => e.waitUntil(save().then(() => {
  // An update waits until the app is closed: the open page must not be handed files from another version.
  if (!self.registration.active) return self.skipWaiting();
})));

/** Fails, to be tried again on the next visit, unless every file is exactly the one this version was built with. */
async function save() {
  const cache = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([path, wanted]) => {
    // Never from the browser's own cache: it may hold the last version's page, or only the pieces read so far of a .pmtiles file.
    const res = await fetch(path, { cache: 'reload' });
    const body = await res.arrayBuffer();
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!res.ok || hash !== wanted) throw new Error(`${path}: HTTP ${res.status}, not the file of this version`);
    // The map reader starts a .pmtiles file afresh when its ETag changes.
    await cache.put(path, new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') ?? '', ETag: `"${hash}"` } }));
  }));
}

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('opencamp-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // Map tiles and place search come from other sites and are left alone.
  if (request.method === 'GET' && new URL(request.url).origin === location.origin) e.respondWith(answer(request));
});

async function answer(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request.mode === 'navigate' ? './' : request.url, { ignoreSearch: true, ignoreVary: true });
  if (!hit) return fetch(request);
  // The .pmtiles files are read in pieces, and a cache only keeps whole files.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return hit;
  const blob = await hit.blob();
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : blob.size - 1, blob.size - 1);
  return new Response(blob.slice(start, end + 1), { status: 206, headers: { 'Content-Range': `bytes ${start}-${end}/${blob.size}`, 'Content-Length': String(end - start + 1), 'Content-Type': 'application/octet-stream', ETag: hit.headers.get('ETag') ?? '' } });
}
