// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-bb8b9554a735';
const FILES = {"./":530,"./assets/index-0FoEd8hI.js":1217742,"./assets/index-DdY4QQHB.css":81285,"./assets/maplibre-gl-worker-b0PAxB_f.js":524550,"./assets/public-sans-latin-400-normal-8Rpg0ruU.woff2":14632,"./assets/public-sans-latin-600-normal-Fru-LXNs.woff2":14592,"./data/forest-roads.pmtiles":6494879,"./data/gazetteer.json":2144592,"./data/index.json":26213305,"./data/land.pmtiles":10092983,"./data/manifest.json":3517,"./icon.svg":203,"./manifest.webmanifest":291}; // path: size in bytes

self.addEventListener('install', (e) => e.waitUntil(save().then(() => self.skipWaiting())));

/** Fails, to be tried again on the next visit, unless every file arrived whole. */
async function save() {
  const cache = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([path, size]) => {
    // The page has already read pieces of the .pmtiles files, and Chrome would hand over one of those as if it were the file.
    const res = await fetch(path, { cache: path.endsWith('.pmtiles') ? 'reload' : 'default' });
    const body = await res.blob();
    if (!res.ok || body.size !== size) throw new Error(`${path}: HTTP ${res.status}, ${body.size} of ${size} bytes`);
    await cache.put(path, new Response(body, { headers: { 'Content-Type': res.headers.get('Content-Type') ?? '' } }));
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
  return new Response(blob.slice(start, end + 1), { status: 206, headers: { 'Content-Range': `bytes ${start}-${end}/${blob.size}`, 'Content-Length': String(end - start + 1), 'Content-Type': 'application/octet-stream' } });
}
