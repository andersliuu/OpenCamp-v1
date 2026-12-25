// Does the first view colour the land on short screens? usage: node scripts/small-screen.mjs <baseUrl>
import puppeteer from 'puppeteer-core';
const base = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const out = [];
for (const [w, h, mobile] of [[640, 400, false], [667, 375, true], [568, 320, true], [390, 844, true], [1280, 800, false]]) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  const tiles = []; page.on('request', (r) => { if (/land\.pmtiles/.test(r.url())) tiles.push(r.headers().range ?? 'whole'); });
  await page.goto(base, { waitUntil: 'load' });
  await sleep(15000);
  const state = () => page.evaluate(() => ({ notices: [...document.querySelectorAll('#notices .notice:not([hidden])')].map((n) => n.textContent), scale: document.querySelector('.maplibregl-ctrl-scale')?.textContent }));
  const first = await state(); const landRequestsFirst = tiles.length;
  const box = await (await page.$('#map canvas')).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel({ deltaY: -400 }); await sleep(900); }
  await sleep(5000);
  out.push({ viewport: `${w}x${h}`, after15s: first, landTileRequestsBeforeZoom: landRequestsFirst, afterZoomingIn: await state(), landTileRequestsAfterZoom: tiles.length });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
