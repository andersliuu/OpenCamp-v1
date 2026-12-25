// Service worker update path: visit build A until it is saved offline, swap the server to build B, visit again.
// usage: node scripts/sw-update.mjs <dirA> <dirB> <port> <out.json>
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
const [dirA, dirB, port, outFile] = process.argv.slice(2);
const base = `http://127.0.0.1:${port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const serve = async (dir) => { const p = spawn('node', ['/home/claude/work/opencamp/scripts/serve.mjs', dir, port], { stdio: 'ignore' }); await sleep(800); return p; };
const scriptOf = (dir) => /assets\/index-[\w-]+\.js/.exec(readFileSync(`${dir}/index.html`, 'utf8'))[0];
const out = { buildA: scriptOf(dirA), buildB: scriptOf(dirB) };
let server = await serve(dirA);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const state = () => page.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); const keys = await caches.keys(); const counts = {}; for (const k of keys) counts[k] = (await (await caches.open(k)).keys()).length; return { script: [...document.scripts].map((s) => s.src).filter(Boolean).map((s) => s.split('/').pop())[0], controller: !!navigator.serviceWorker.controller, active: reg?.active?.state, waiting: !!reg?.waiting, installing: !!reg?.installing, caches: counts, notices: [...document.querySelectorAll('#notices .notice:not([hidden])')].map((n) => n.textContent) }; });
await page.goto(base, { waitUntil: 'load' });
await page.waitForFunction(async () => { const reg = await navigator.serviceWorker.getRegistration(); return !!reg?.active && !reg.installing; }, { timeout: 240000 });
await sleep(1500);
out.afterFirstVisitA = await state();
server.kill(); await sleep(500); server = await serve(dirB);
// Second visit: still build A from the cache, while the worker of build B installs in the background.
const reqs = []; const cdp = await page.createCDPSession(); await cdp.send('Network.enable');
await page.reload({ waitUntil: 'load' });
out.secondVisitRightAfterLoad = await state();
const found = await page.waitForFunction(() => [...document.querySelectorAll('#notices .notice:not([hidden])')].some((n) => /New version ready/.test(n.textContent)), { timeout: 240000 }).then(() => true).catch(() => false);
out.newVersionNoticeShown = found;
out.whileWaiting = await state();
if (found) {
  await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 60000 }).catch(() => null), page.evaluate(() => [...document.querySelectorAll('#notices .notice button')].find((b) => /Reload/.test(b.textContent)).click())]);
  await sleep(3000);
  out.afterReloadButton = await state();
}
await browser.close(); server.kill();
out.verdict = { servesOldBuildUntilReload: out.secondVisitRightAfterLoad.script === out.buildA.split('/').pop(), switchesToNewBuild: out.afterReloadButton?.script === out.buildB.split('/').pop(), oldCacheRemoved: out.afterReloadButton ? Object.keys(out.afterReloadButton.caches).filter((k) => k.startsWith('opencamp-')).length === 1 : null };
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.verdict), JSON.stringify(out.afterReloadButton?.caches));
