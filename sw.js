// Keeps the whole app for use offline. vite.config.ts fills in the two constants, so every build gets a cache of its own.
const CACHE = 'opencamp-ee67728baf03';
const FILES = {"./":"e6a66818b743c2f077ad2f11d46c00e9fa75cba1256408ed8667ce144d4eaa43","./apple-touch-icon.png":"758253ff8bf09d57bca5133a602100a9659f7d0d9d88d1f288f5fb454bed3454","./assets/geist-latin-300-normal-FJSXOZHt.woff2":"9612fb8a87c3284e441675bb34ea4ddca564b40883794f7f14ff12e7382d3d4a","./assets/geist-latin-400-normal-B40WzpMT.woff2":"ead637fd0b6b887d829b3ce3f25fdc242b1de0cfb69c0d97987933675d1315ba","./assets/geist-latin-500-normal-CTWBw9NS.woff2":"6145bf6706dbc1b6686f04f871489cf724951f00b752745896ccdcac07639a53","./assets/geist-mono-latin-400-normal-DTRLJnHl.woff2":"3f98383b122fe015a48536cd4a1cda855a201718923ffe74931a01597107b9b5","./assets/index-BV4nieeO.css":"f317a2af150ccbfab7596bb7bce9a048de405fd1ed27ad72aee02920468f4c42","./assets/index-CeFgQZWv.js":"5ac90b9671e715e3b9585a54c23201f2ca5318ec8b5df72006c894b7b4cd7973","./assets/layers-dark-rr6qLqpf.webp":"46d126d15e20e80b6f369b324b1dd2c0e2f5f4c47718936d1850e8c98c763f7c","./assets/layers-light-D0iipvIO.webp":"958673f2326dff434a97a62d2228eef413a8f7e0634513fc87e0ba58bd8c7d06","./assets/maplibre-gl-worker-b0PAxB_f.js":"7cf7efe2a82bb1e3148816bdbb9bb15c24d944f6750250a10cb8c2651a99781f","./assets/opencamp-mark-CNDv8PkN.svg":"ffac975df0e1d9d5b482f668bfe6c6974c9341edf7a8edb8ee4a422e6eb47af0","./assets/opencamp-mark-dark-DSLmCsQp.svg":"f530ca83bbdc28b2f2709879ca42cee83cfed8874a426000e69eef5ed2644079","./data/blm-routes.pmtiles":"fdbd9e743b00d62319119b93ae4f80d0f839726736ac860c77bf079ed41386ce","./data/cell.bin":"b79cce270a9f608acdb0599e23ec73a932a2e062fe5627f13eac65eb3c50dcfb","./data/crags.json":"4f5829c6342f87706fbaf6c56eb3138cbf199a557fd08b1d7c6ee4f9dabf9ce2","./data/forest-roads.pmtiles":"10be6a24537821812d30aacd6018ac6fd0f84d8d93f9014bedaa4ee11691a6d7","./data/gazetteer.json":"63ec872f01709285eb2dab8b859c224fca77fd5cb2a29b6daa0aea872b3351bb","./data/highways.pmtiles":"9dbe5c695ca8438fd40d8d60b071f18d367a73fb1632d93d0767e40ef8493996","./data/index.json":"15b6585b16d2d10bef42e14c089258c25f69de3964b1bc3701df53d3e71b21e8","./data/land.pmtiles":"7364bb094ccac092b5e2882aa3699b5ecf40356014e9836cbfbf77ca41c96da5","./data/manifest.json":"d1851a2952a3af26348aad5d4a28f8ef66ab1cd15f0805f88e505c4bf95c05ee","./data/normals.json":"f7b706d1a81db39c77a3ed760c4cd385586d152e75187382a060a3ab5b22d533","./data/roads.pmtiles":"36e3ccf463421f7415b3bd26cfea6656173f1f6bdb423fbc867734dc36446537","./data/services.json":"5ed08c136f7ded210468a2f9e3140c4d654971a71569e160d73a26a324998aca","./data/topo.pmtiles":"7ed3c50ae9baaa007ffd5f83b1deff561bf81a514e5a4d62167ec9a4b53d57ce","./favicon.ico":"86172f9d527ca649eaacb3b89e7bd8e9d50ab526224ad983c056083116010418","./favicon.svg":"9d4f959f8e2bc413facb8d00207f4d0ce2dfd945ecda972954f1f9c517fb9c11","./icon-192.png":"d335903dd3a28bdea5d81b8dfc264f82a41302fd1465aadd9f7cdd30f083f84b","./icon-512.png":"4441fdf061c6cb5713acdf258bb5e422e3814db10d129421585e98bf1a185bab","./icon-maskable-512.png":"ed74f72fb078fffddc153eba7262eaa801733b20eeb8c3523c4060ad089818c8","./manifest.webmanifest":"4cda3b8822780ad5c2589adb4806536f91929a7dfa212b608956cb3b8a25d6c9"}; // path: SHA-256 of its contents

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
