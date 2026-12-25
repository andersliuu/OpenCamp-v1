// Phone-style measurements against a local build. usage: node scripts/perf.mjs <baseUrl> <out.json>
// Headless Chrome renders WebGL in software here, on a shared 2-core container: frame times are only
// comparable between runs of this same script, never with a real phone.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';
const [base, outFile] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const out = { base, at: new Date().toISOString() };
const VIEW = { width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function open(ctx, { throttle = 1, hash = '' } = {}) {
  const page = await ctx.newPage();
  await page.setViewport(VIEW);
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36');
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const reqs = new Map(), errors = [];
  cdp.on('Network.requestWillBeSent', (e) => reqs.set(e.requestId, { url: e.request.url, range: e.request.headers.Range ?? e.request.headers.range, type: e.type, t: e.timestamp }));
  cdp.on('Network.responseReceived', (e) => { const r = reqs.get(e.requestId); if (r) { r.status = e.response.status; r.sw = e.response.fromServiceWorker; r.cache = e.response.fromDiskCache; } });
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) { r.bytes = e.encodedDataLength; r.end = e.timestamp; } });
  cdp.on('Network.loadingFailed', (e) => { const r = reqs.get(e.requestId); if (r) r.failed = e.errorText; });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => errors.push('pageerror ' + String(e).slice(0, 160)));
  const t0 = Date.now();
  await page.goto(base + hash, { waitUntil: 'load', timeout: 120000 });
  return { page, cdp, reqs, errors, t0 };
}
const landDrawn = (page) => page.waitForFunction(() => document.documentElement.dataset.started !== undefined && ![...document.querySelectorAll('#notices .notice')].some((n) => /Loading land colours/.test(n.textContent)), { timeout: 120000 });
const summarise = (reqs, origin) => {
  const all = [...reqs.values()], own = all.filter((r) => r.url.startsWith(origin)), kind = (r) => (/\.pmtiles/.test(r.url) ? 'pmtiles (range requests)' : /\/data\/.*\.json/.test(r.url) ? 'data json' : /\.(js)(\?|$)/.test(r.url) ? 'js' : /\.css/.test(r.url) ? 'css' : /\.woff2?/.test(r.url) ? 'fonts' : /\.(png|svg|webp|ico)/.test(r.url) ? 'images' : 'html/other');
  const by = {};
  for (const r of own) { const k = kind(r); by[k] ??= { requests: 0, kB: 0 }; by[k].requests++; by[k].kB += (r.bytes ?? 0) / 1000; }
  for (const k of Object.keys(by)) by[k].kB = Math.round(by[k].kB);
  const third = all.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith('data:') && !r.url.startsWith('blob:'));
  return { ownRequests: own.length, ownKB: Math.round(own.reduce((s, r) => s + (r.bytes ?? 0), 0) / 1000), byKind: by, thirdParty: { requests: third.length, failed: third.filter((r) => r.failed || !r.status).length, hosts: [...new Set(third.map((r) => new URL(r.url).host))] } };
};

// 1. First load, cold, no service worker yet (the worker's own downloads are counted separately below).
{
  const ctx = await browser.createBrowserContext();
  const { page, cdp, reqs, errors, t0 } = await open(ctx, { throttle: 4 });
  await landDrawn(page);
  const landMs = Date.now() - t0;
  await sleep(3000);
  const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const p = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)])); return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), ...p }; });
  out.firstLoad = { cpuThrottle: 4, msUntilLandColoursDrawn: landMs, nav, ...summarise(reqs, base), consoleErrors: errors.slice(0, 4), http4xx: [...reqs.values()].filter((r) => (r.status ?? 0) >= 400).map((r) => `${r.status} ${r.url.replace(base, '')}`) };
  // 2. The service worker saving everything for offline use.
  const tSw = Date.now();
  const saved = await page.waitForFunction(async () => { const reg = await navigator.serviceWorker.getRegistration(); return !!reg?.active && !reg.installing; }, { timeout: 240000 }).then(() => true).catch(() => false);
  await sleep(1000);
  out.offline = { workerActive: saved, msToSaveAfterLandDrawn: Date.now() - tSw };
  out.offline.cache = await page.evaluate(async () => { const keys = await caches.keys(); const res = []; for (const k of keys) { const c = await caches.open(k); const rs = await c.keys(); let bytes = 0; const names = []; for (const r of rs) { const b = await (await c.match(r)).blob(); bytes += b.size; names.push(new URL(r.url).pathname); } res.push({ name: k, entries: rs.length, MB: +(bytes / 1e6).toFixed(1), names }); } const est = await navigator.storage.estimate(); return { caches: res, storageUsageMB: +(est.usage / 1e6).toFixed(1), persisted: await navigator.storage.persisted() }; });
  const swText = await (await fetch(base + 'sw.js')).text();
  const wanted = Object.keys(JSON.parse(swText.match(/const FILES = (\{.*?\});/s)[1]));
  const have = new Set(out.offline.cache.caches.flatMap((c) => c.names));
  out.offline.filesInWorkerList = wanted.length;
  out.offline.missingFromCache = wanted.map((w) => new URL(w, base).pathname).filter((p) => !have.has(p));
  for (const c of out.offline.cache.caches) delete c.names;
  // 3. Offline reload: does the app start, colour the land and answer a point with no network at all?
  await page.close();
  const { page: p2, cdp: c2, reqs: r2, errors: e2 } = await open(ctx, {});
  await sleep(1500);
  await c2.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await p2.setOfflineMode(true);
  r2.clear();
  let offlineOk = true, why = '';
  try {
    await p2.goto(base + '#36.60660,-118.10900', { waitUntil: 'load', timeout: 60000 });
    await landDrawn(p2);
    await p2.waitForFunction(() => document.querySelector('#panel .answer h2')?.textContent.length > 0, { timeout: 60000 });
  } catch (e) { offlineOk = false; why = String(e).slice(0, 200); }
  await sleep(2500);
  out.offline.reload = { startedOffline: offlineOk, why, answer: await p2.evaluate(() => [document.querySelector('#panel .answer h2')?.textContent, document.querySelector('#panel .answer .where')?.textContent, [...document.querySelectorAll('#notices .notice:not([hidden])')].map((n) => n.textContent)]).catch(() => null), servedByWorker: [...r2.values()].filter((r) => r.sw).length, ownRequests: [...r2.values()].filter((r) => r.url.startsWith(base)).length, ownFailedByReason: Object.entries([...r2.values()].filter((r) => r.url.startsWith(base) && (r.failed || (r.status ?? 0) >= 400)).reduce((m, r) => { const k = `${r.failed ?? r.status} ${r.url.replace(base, '').replace(/\?.*/, '')}`; m[k] = (m[k] ?? 0) + 1; return m; }, {})), consoleErrors: e2.slice(0, 6) };
  await ctx.close();
}

// 4. Pan and zoom with 4x CPU throttle: frame gaps from requestAnimationFrame, long tasks, and JS heap before and after.
{
  const ctx = await browser.createBrowserContext();
  const { page, cdp } = await open(ctx, { throttle: 4, hash: '#36.60660,-118.10900' });
  await landDrawn(page);
  await sleep(4000);
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Performance.getMetrics').catch(() => null); const viaEval = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0); return +(viaEval / 1e6).toFixed(1); };
  await cdp.send('Performance.enable');
  const before = await heap();
  await page.evaluate(() => { window.__gaps = []; window.__long = []; let last = performance.now(); const tick = (t) => { window.__gaps.push(t - last); last = t; window.__raf = requestAnimationFrame(tick); }; window.__raf = requestAnimationFrame(tick); new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); });
  const box = await (await page.$('#map canvas')).boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height * 0.3;
  const client = cdp;
  const drag = async (dx, dy) => { // a touch drag in 12 steps
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] });
    for (let i = 1; i <= 12; i++) { await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + (dx * i) / 12, y: cy + (dy * i) / 12 }] }); await sleep(16); }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(500);
  };
  const t0 = Date.now();
  for (let round = 0; round < 3; round++) {
    for (const [dx, dy] of [[-150, 0], [0, 120], [150, 0], [0, -120], [-120, 80]]) await drag(dx, dy);
    for (const delta of [-300, -300, 300, -300, 300, 300]) { await page.mouse.move(cx, cy); await page.mouse.wheel({ deltaY: delta }); await sleep(700); }
  }
  const panMs = Date.now() - t0;
  await sleep(1500);
  const gaps = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return { gaps: window.__gaps.slice(5), long: window.__long }; });
  const g = gaps.gaps.sort((a, b) => a - b), q = (p) => +g[Math.min(g.length - 1, Math.floor(g.length * p))].toFixed(1);
  const after = await heap();
  out.panZoom = { cpuThrottle: 4, gestures: 33, seconds: +(panMs / 1000).toFixed(1), frames: g.length, fpsAverage: +(g.length / (g.reduce((a, b) => a + b, 0) / 1000)).toFixed(1), frameGapMs: { median: q(0.5), p90: q(0.9), p95: q(0.95), p99: q(0.99), max: +g[g.length - 1].toFixed(1) }, framesOver50ms: g.filter((x) => x > 50).length, framesOver100ms: g.filter((x) => x > 100).length, longTasks: { count: gaps.long.length, totalMs: gaps.long.reduce((a, b) => a + b, 0), maxMs: Math.max(0, ...gaps.long) }, jsHeapMB: { afterLoad: before, afterPanZoom: after } };
  await ctx.close();
}
await browser.close();
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
