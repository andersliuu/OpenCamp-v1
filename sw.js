// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-0c0bf7622d7e';
const FILES = {"./":"e7759779c078687fa52497e119c871b8f55c1e3b6fe18d5853da7d18424232da","./apple-touch-icon.png":"758253ff8bf09d57bca5133a602100a9659f7d0d9d88d1f288f5fb454bed3454","./assets/geist-latin-300-normal-FJSXOZHt.woff2":"9612fb8a87c3284e441675bb34ea4ddca564b40883794f7f14ff12e7382d3d4a","./assets/geist-latin-400-normal-B40WzpMT.woff2":"ead637fd0b6b887d829b3ce3f25fdc242b1de0cfb69c0d97987933675d1315ba","./assets/geist-latin-500-normal-CTWBw9NS.woff2":"6145bf6706dbc1b6686f04f871489cf724951f00b752745896ccdcac07639a53","./assets/geist-mono-latin-400-normal-DTRLJnHl.woff2":"3f98383b122fe015a48536cd4a1cda855a201718923ffe74931a01597107b9b5","./assets/index-CNsnYUAL.js":"107272107c9b23437fd47dee439c82de708524e45df44abbedd4ff4cd99f0f3b","./assets/index-Czttd5i1.css":"a6ae6ae7e182e8a011fee885a9d0d27db3965d337d3e3847a9540464b1505235","./assets/layers-dark-rr6qLqpf.webp":"46d126d15e20e80b6f369b324b1dd2c0e2f5f4c47718936d1850e8c98c763f7c","./assets/layers-light-D0iipvIO.webp":"958673f2326dff434a97a62d2228eef413a8f7e0634513fc87e0ba58bd8c7d06","./assets/maplibre-gl-worker-b0PAxB_f.js":"7cf7efe2a82bb1e3148816bdbb9bb15c24d944f6750250a10cb8c2651a99781f","./assets/opencamp-mark-CNDv8PkN.svg":"ffac975df0e1d9d5b482f668bfe6c6974c9341edf7a8edb8ee4a422e6eb47af0","./assets/opencamp-mark-dark-DSLmCsQp.svg":"f530ca83bbdc28b2f2709879ca42cee83cfed8874a426000e69eef5ed2644079","./data/._blm-routes.pmtiles":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._forest-roads.pmtiles":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._gazetteer.json":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._index.json":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._land.pmtiles":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._manifest.json":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._normals.json":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._roads.pmtiles":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._services.json":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/._topo.pmtiles":"9c9952b16116c53d62026a0e8e124bfdb21f880817d768bfb6e01f412c8b180d","./data/blm-routes.pmtiles":"f72d51d961112fc4c0fd767b2fe82c13387241d65051380854b1827effafe660","./data/forest-roads.pmtiles":"3ba659c46d6c08bef31c54eadebba5ff25a5c0a5e44f0d153145100d3de8c717","./data/gazetteer.json":"ad8162a22e46d4b3f415a298e9c4d357750de1911ffe518b88f2f71fe78d3736","./data/highways.pmtiles":"15ad0c9c1af00c485f5de0c6665509f958cfaaf0b792f621a40fb89e0497d6bc","./data/index.json":"2d2784bb5c06ba8f8c06983d5d186dea4cfa40d7f8204a1362fbdf7a3fb37c66","./data/land.pmtiles":"fde104ebadac029b04ffe3945c1ca582c5f4f1f9ae505c0e922b08d58ad2bdbf","./data/manifest.json":"6170f0890d0a13ada330d5c603bc3c601d43924125e446ff8721785bce139ffd","./data/normals.json":"f7b706d1a81db39c77a3ed760c4cd385586d152e75187382a060a3ab5b22d533","./data/roads.pmtiles":"4efa4ec11f23e9266429f6bc0fcd935f11aae453cb06c232b9dab78b2ff8f83a","./data/services.json":"7c3b130823b756aa457bbace613adf63b94d13e2c90b1ae0d00c5075eb77cd66","./data/topo.pmtiles":"d07175302c8bc82c670ea0825bd98b837b25aa0fff73f2af4d1c897b9b52451b","./favicon.ico":"86172f9d527ca649eaacb3b89e7bd8e9d50ab526224ad983c056083116010418","./favicon.svg":"9d4f959f8e2bc413facb8d00207f4d0ce2dfd945ecda972954f1f9c517fb9c11","./icon-192.png":"d335903dd3a28bdea5d81b8dfc264f82a41302fd1465aadd9f7cdd30f083f84b","./icon-512.png":"4441fdf061c6cb5713acdf258bb5e422e3814db10d129421585e98bf1a185bab","./icon-maskable-512.png":"ed74f72fb078fffddc153eba7262eaa801733b20eeb8c3523c4060ad089818c8","./manifest.webmanifest":"4cda3b8822780ad5c2589adb4806536f91929a7dfa212b608956cb3b8a25d6c9"}; // path: SHA-256 of its contents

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
