// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-c7036a09e0a4';
const FILES = {"./":"dd1437fae0365fad30d3d8f9c90e992d4bdaf9d6beb509ddb58d8ff3d535bfbb","./apple-touch-icon.png":"758253ff8bf09d57bca5133a602100a9659f7d0d9d88d1f288f5fb454bed3454","./assets/index-D_JwY95W.js":"84fc83b53b7f9b17603ac38a3eb12cab36f68265f582997ed13ef070cb7c32f5","./assets/index-cpbgN0Xv.css":"f2fd423b2746942db807809fe263c238815dcae9d594e2fba5826ff23b5688fd","./assets/maplibre-gl-worker-b0PAxB_f.js":"7cf7efe2a82bb1e3148816bdbb9bb15c24d944f6750250a10cb8c2651a99781f","./assets/opencamp-logo-DYf3H1WP.svg":"5b1a9376d2f9319f501c92a61d08be4c4694cb78364fc3ab7d4ac82005436a81","./assets/opencamp-mark-CNDv8PkN.svg":"ffac975df0e1d9d5b482f668bfe6c6974c9341edf7a8edb8ee4a422e6eb47af0","./assets/public-sans-latin-400-normal-8Rpg0ruU.woff2":"36274b5787b4f03b27e65ae971d6c808a96838ccd60c9dabaee154889b6bba82","./assets/public-sans-latin-600-normal-Fru-LXNs.woff2":"c7842f97346df1b3b470e9d71acde90f132dd858508ec5ae6606401e5d0938f7","./data/forest-roads.pmtiles":"3ba659c46d6c08bef31c54eadebba5ff25a5c0a5e44f0d153145100d3de8c717","./data/gazetteer.json":"ad8162a22e46d4b3f415a298e9c4d357750de1911ffe518b88f2f71fe78d3736","./data/index.json":"01f6f2224c2b04760c0fec078ef7c6a9ca7ad39fddbae0f831d072e2887a8f18","./data/land.pmtiles":"e4f4a9d3754f3b6c80b5b9e1ac6c1bbad4eec2284be873b56c27108f43fcec93","./data/manifest.json":"c6c3addfdf076ce7d7eabf7a10877636840ce0152d342aafe122beb49b24f811","./data/services.json":"7c3b130823b756aa457bbace613adf63b94d13e2c90b1ae0d00c5075eb77cd66","./favicon.ico":"86172f9d527ca649eaacb3b89e7bd8e9d50ab526224ad983c056083116010418","./favicon.svg":"9d4f959f8e2bc413facb8d00207f4d0ce2dfd945ecda972954f1f9c517fb9c11","./icon-192.png":"d335903dd3a28bdea5d81b8dfc264f82a41302fd1465aadd9f7cdd30f083f84b","./icon-512.png":"4441fdf061c6cb5713acdf258bb5e422e3814db10d129421585e98bf1a185bab","./icon-maskable-512.png":"ed74f72fb078fffddc153eba7262eaa801733b20eeb8c3523c4060ad089818c8","./manifest.webmanifest":"94eec43d4831481a96f7a83a690bed085f2861877db9ce61052bd8140ab2546f"}; // path: SHA-256 of its contents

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
