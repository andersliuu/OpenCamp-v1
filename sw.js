// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-8122b92f5bd1';
const FILES = {"./":"ad9b36ac496c6977fb07b2c757d7ee8dd057d8116052856df17097cead84d4bb","./assets/index-CHVRkMSp.css":"c20c21c4dcf2f266c4ba9bb6a60c167c5780fae4ce60d20d46b31cfd0d51fd45","./assets/index-D8Cg7DuM.js":"07e8d5afaf5d2a1635e2c0054299cf4994aff18d6da9d82684e981233a6982d2","./assets/maplibre-gl-worker-b0PAxB_f.js":"7cf7efe2a82bb1e3148816bdbb9bb15c24d944f6750250a10cb8c2651a99781f","./assets/public-sans-latin-400-normal-8Rpg0ruU.woff2":"36274b5787b4f03b27e65ae971d6c808a96838ccd60c9dabaee154889b6bba82","./assets/public-sans-latin-600-normal-Fru-LXNs.woff2":"c7842f97346df1b3b470e9d71acde90f132dd858508ec5ae6606401e5d0938f7","./data/forest-roads.pmtiles":"3ba659c46d6c08bef31c54eadebba5ff25a5c0a5e44f0d153145100d3de8c717","./data/gazetteer.json":"ad8162a22e46d4b3f415a298e9c4d357750de1911ffe518b88f2f71fe78d3736","./data/index.json":"01f6f2224c2b04760c0fec078ef7c6a9ca7ad39fddbae0f831d072e2887a8f18","./data/land.pmtiles":"e4f4a9d3754f3b6c80b5b9e1ac6c1bbad4eec2284be873b56c27108f43fcec93","./data/manifest.json":"c6c3addfdf076ce7d7eabf7a10877636840ce0152d342aafe122beb49b24f811","./data/services.json":"7c3b130823b756aa457bbace613adf63b94d13e2c90b1ae0d00c5075eb77cd66","./icon.svg":"138a619d23cad11dfc99bd335a81234549179d5a99066e37a546be95f3f34532","./manifest.webmanifest":"18931090ab477261ea1652975dc534a49fbba45b2693cb23bd9803598ba1ae33"}; // path: SHA-256 of its contents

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
