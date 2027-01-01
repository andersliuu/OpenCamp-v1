// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-__VERSION__';
const FILES = __FILES__; // path: SHA-256 of its contents

self.addEventListener('install', (e) => e.waitUntil(save().then(() => {
  // An update waits for the page's Reload button, or until the app is closed: the open page must not be handed files from another version.
  if (!self.registration.active) return self.skipWaiting();
})));

// The page's Reload button asks for this once the new version is saved whole.
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });

const WAITS = [2000, 6000, 20000]; // ms before each new try at a file that arrived wrong
const hashOf = async (body) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', body))].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Fails, to be tried again on the next visit, unless every file is exactly the one this version was built with.
 * A file is only ever saved when it is right, so the next try fetches just what is still missing.
 */
async function save() {
  const cache = await caches.open(CACHE);
  const older = await Promise.all((await caches.keys()).filter((k) => k.startsWith('opencamp-') && k !== CACHE).map((k) => caches.open(k)));
  const missing = [];
  await Promise.all(Object.entries(FILES).map(async ([path, wanted]) => {
    if (await cache.match(path)) return;
    // The map reader starts a .pmtiles file afresh when its ETag changes.
    const keep = (body, type) => cache.put(path, new Response(body, { headers: { 'Content-Type': type ?? '', ETag: `"${wanted}"` } }));
    // Unchanged since an earlier version: copied, so a small update does not download the map data again.
    for (const old of older) {
      const hit = await old.match(path);
      const body = await hit?.arrayBuffer();
      if (body && await hashOf(body) === wanted) return keep(body, hit.headers.get('Content-Type'));
    }
    for (let i = 0; ; i++) {
      try {
        // Never from the browser's own cache: it may hold the last version's page, or only the pieces read so far of a .pmtiles file.
        const res = await fetch(path, { cache: 'reload' });
        const body = await res.arrayBuffer();
        if (res.ok && await hashOf(body) === wanted) return keep(body, res.headers.get('Content-Type'));
      } catch { /* cut off: the same as a wrong file */ }
      if (i >= WAITS.length) return missing.push(path);
      await new Promise((resolve) => setTimeout(resolve, WAITS[i]));
    }
  }));
  if (missing.length) throw new Error(`Not the files of this version: ${missing.join(', ')}`);
}

self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('opencamp-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  // Map tiles and place search come from other sites and are left alone, and so is the Nevada edition, which lives in a folder of this one.
  if (request.method === 'GET' && origin === location.origin && !/\/nevada(\/|$)/.test(pathname)) e.respondWith(answer(request));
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
