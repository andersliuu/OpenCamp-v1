// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
// The name starts with "nevada-" because the California edition, on the same site, deletes every other cache that starts with "opencamp-".
const CACHE = 'nevada-c07991403a96';
const FILES = {"./":"0cc86d9e51f17a0501ec1c4202d0e57f0c7c00525252d2c25493da7fddc8470f","./apple-touch-icon.png":"758253ff8bf09d57bca5133a602100a9659f7d0d9d88d1f288f5fb454bed3454","./assets/geist-latin-300-normal-FJSXOZHt.woff2":"9612fb8a87c3284e441675bb34ea4ddca564b40883794f7f14ff12e7382d3d4a","./assets/geist-latin-400-normal-B40WzpMT.woff2":"ead637fd0b6b887d829b3ce3f25fdc242b1de0cfb69c0d97987933675d1315ba","./assets/geist-latin-500-normal-CTWBw9NS.woff2":"6145bf6706dbc1b6686f04f871489cf724951f00b752745896ccdcac07639a53","./assets/geist-mono-latin-400-normal-DTRLJnHl.woff2":"3f98383b122fe015a48536cd4a1cda855a201718923ffe74931a01597107b9b5","./assets/index-BKc6fvqO.js":"b9b997832606bfe2599bfba366f9f440cb5a458c13cd78f20051bac7cb659394","./assets/index-BV4nieeO.css":"f317a2af150ccbfab7596bb7bce9a048de405fd1ed27ad72aee02920468f4c42","./assets/layers-dark-rr6qLqpf.webp":"46d126d15e20e80b6f369b324b1dd2c0e2f5f4c47718936d1850e8c98c763f7c","./assets/layers-light-D0iipvIO.webp":"958673f2326dff434a97a62d2228eef413a8f7e0634513fc87e0ba58bd8c7d06","./assets/maplibre-gl-worker-b0PAxB_f.js":"7cf7efe2a82bb1e3148816bdbb9bb15c24d944f6750250a10cb8c2651a99781f","./assets/opencamp-mark-CNDv8PkN.svg":"ffac975df0e1d9d5b482f668bfe6c6974c9341edf7a8edb8ee4a422e6eb47af0","./assets/opencamp-mark-dark-DSLmCsQp.svg":"f530ca83bbdc28b2f2709879ca42cee83cfed8874a426000e69eef5ed2644079","./data/blm-routes.pmtiles":"4c5e5b5144253d80197976f922768a3c31c8026e9e945022968ede4174ed3172","./data/crags.json":"b038685e72cc8884227ed798db68ac51e9b4482d55bbd50717b5e5fbeb347498","./data/forest-roads.pmtiles":"800db8ef227b8f524e87db9864b9b3d187690aa1b80149de54681d2eba8048fd","./data/gazetteer.json":"23c6d2e2cdbe5f59f50518b5bef85a5376db2cb7908d35d4991b6fafadaaf8cd","./data/highways.pmtiles":"2bc0c3625943dbe56df437dee5b47495243e5212311682edb3be7aa539f4534f","./data/index.json":"ff84ac420ff88db12217e9450797b14d1546ecc92380fbb5fc2fa3a3c6f4cd30","./data/land.pmtiles":"4d9bab460c08e261dbce1163fb5ae231ff052364277bf815738d0ec292c5410e","./data/manifest.json":"480b5c0f6b6d9e31f5225a86bf5df58235eaeb0fd093051b5adb6e7ae71d368d","./data/normals.json":"27e407bef1d1d8d3f2fa2375de3f1ba48f96ff7539227785e69d12c182d04be4","./data/roads.pmtiles":"ed40619273a68ae03423020eadd3f60f19c1d9da907567078947985edf603cb6","./data/services.json":"b2da34496c68a3bd33dea8e721cbe41e6a722d605fad2496b9416a8c16f37b58","./data/topo.pmtiles":"7cbbe03ce9f5522f8e7639f4208b789ed4cedec89e711bc33c141db617d24fca","./favicon.ico":"86172f9d527ca649eaacb3b89e7bd8e9d50ab526224ad983c056083116010418","./favicon.svg":"9d4f959f8e2bc413facb8d00207f4d0ce2dfd945ecda972954f1f9c517fb9c11","./icon-192.png":"d335903dd3a28bdea5d81b8dfc264f82a41302fd1465aadd9f7cdd30f083f84b","./icon-512.png":"4441fdf061c6cb5713acdf258bb5e422e3814db10d129421585e98bf1a185bab","./icon-maskable-512.png":"ed74f72fb078fffddc153eba7262eaa801733b20eeb8c3523c4060ad089818c8","./manifest.webmanifest":"c80bcb27dc34680bd40be2a6fbe6366e48ae419a8b9021c7692af461cd2f7719"}; // path: SHA-256 of its contents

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
  const older = await Promise.all((await caches.keys()).filter((k) => k.startsWith('nevada-') && k !== CACHE).map((k) => caches.open(k)));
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
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('nevada-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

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
