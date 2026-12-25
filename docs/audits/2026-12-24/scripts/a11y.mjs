// Accessibility checks against a local build: axe-core in each theme, viewport and UI state, plus the
// measurements axe cannot make. usage: node scripts/a11y.mjs <baseUrl> <out.json> [shotsDir]
import puppeteer from 'puppeteer-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const [base, outFile, shots = '/home/claude/work/opencamp/shots'] = process.argv.slice(2);
mkdirSync(shots, { recursive: true });
const axeSrc = readFileSync('/home/claude/work/opencamp/node_modules/axe-core/axe.min.js', 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const out = { base, at: new Date().toISOString(), axe: [], targets: {}, tab: {}, names: {}, reflow: {}, motion: {}, sheet: {}, contrast: {} };
const POINT = '#35.61967,-117.38687'; // Trona Pinnacles: open, with an unconfirmed-rules caution
const VIEWS = { phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desktop: { width: 1280, height: 800, deviceScaleFactor: 1 } };

async function open(view, theme, hash = '', media = []) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(view);
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }, ...media]);
  await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('theme', t); localStorage.setItem('clicked', '1'); } catch {} }, theme);
  await page.goto(base + hash, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => document.documentElement.dataset.started !== undefined && ![...document.querySelectorAll('#notices .notice')].some((n) => /Loading land colours/.test(n.textContent)), { timeout: 45000 }).catch(() => { (out.loadTimeouts ??= []).push(`${view.width}x${view.height} ${theme} ${hash}: "Loading land colours" still shown after 45 s`); });
  if (hash) await page.waitForFunction(() => document.querySelector('#panel .answer h2')?.textContent.length > 0, { timeout: 60000 });
  await sleep(1200);
  return { ctx, page };
}
const runAxe = async (page, label) => {
  await page.evaluate(axeSrc);
  const r = await page.evaluate(async () => { const res = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }); return { violations: res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, tags: v.tags.filter((t) => /^wcag\d/.test(t)), nodes: v.nodes.slice(0, 6).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 140), msg: (n.any[0]?.message ?? n.failureSummary ?? '').slice(0, 200) })), count: v.nodes.length })), incomplete: res.incomplete.map((v) => ({ id: v.id, count: v.nodes.length, sample: v.nodes[0]?.target.join(' ') })), passes: res.passes.length }; });
  out.axe.push({ label, ...r });
};
const STATES = {
  start: async () => {},
  panel: async () => {},
  rules: async (page) => { await page.evaluate(() => document.getElementById('rules-button').click()); await sleep(400); },
  layers: async (page) => { await page.evaluate(() => { const b = document.querySelector('#dock button[popovertarget], #dock button'); b?.click(); }); await sleep(400); },
  search: async (page) => { await page.focus('#search input'); await page.keyboard.type('alabama', { delay: 20 }); await sleep(1500); },
};
for (const theme of ['dark', 'light']) for (const [vname, view] of Object.entries(VIEWS)) for (const state of Object.keys(STATES)) {
  const { ctx, page } = await open(view, theme, state === 'start' || state === 'search' ? '' : POINT);
  try { await STATES[state](page); await runAxe(page, `${theme}/${vname}/${state}`); if (vname === 'phone' && (state === 'panel' || state === 'start')) await page.screenshot({ path: `${shots}/${theme}-${vname}-${state}.png` }); } catch (e) { out.axe.push({ label: `${theme}/${vname}/${state}`, error: String(e).slice(0, 200) }); }
  await ctx.close();
}

writeFileSync(outFile, JSON.stringify(out, null, 1));
// Target sizes (WCAG 2.5.8: 24 by 24 CSS px, or enough spacing), measured on a phone with the panel open.
const measureTargets = () => [...document.querySelectorAll('a[href], button, input, select, summary, [role=tab], [role=option], [tabindex]:not([tabindex="-1"])')].filter((n) => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !n.closest('[hidden]') && r.bottom > 0 && r.top < innerHeight; }).map((n) => { const r = n.getBoundingClientRect(); return { el: (n.id ? '#' + n.id : n.tagName.toLowerCase() + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')), name: (n.getAttribute('aria-label') || n.title || n.textContent || n.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), inline: getComputedStyle(n).display === 'inline' }; });
for (const theme of ['dark']) {
  const { ctx, page } = await open(VIEWS.phone, theme, POINT);
  const all = await page.evaluate(measureTargets);
  out.targets.phonePanel = { total: all.length, under24: all.filter((t) => t.w < 24 || t.h < 24), under44: all.filter((t) => (t.w < 44 || t.h < 44) && !(t.w < 24 || t.h < 24)).length };
  await page.evaluate(() => document.getElementById('rules-button').click()); await sleep(400);
  const dlg = await page.evaluate(measureTargets);
  out.targets.phoneRulesDialog = { total: dlg.length, under24: dlg.filter((t) => t.w < 24 || t.h < 24) };
  // The bottom sheet: its handle, and whether folded content can still take focus while out of sight.
  await page.keyboard.press('Escape'); await sleep(300);
  out.sheet.handle = await page.evaluate(() => { const h = document.querySelector('#panel .handle'); const r = h.getBoundingClientRect(); return { label: h.getAttribute('aria-label'), expanded: h.getAttribute('aria-expanded'), w: Math.round(r.width), h: Math.round(r.height), tag: h.tagName }; });
  await page.focus('#panel .handle'); await page.keyboard.press('Enter'); await sleep(500);
  out.sheet.afterEnter = await page.evaluate(() => { const p = document.getElementById('panel'); const h = p.querySelector('.handle'); return { collapsed: p.classList.contains('collapsed'), label: h.getAttribute('aria-label'), expanded: h.getAttribute('aria-expanded'), panelHeight: Math.round(p.getBoundingClientRect().height), viewport: innerHeight }; });
  const hiddenFocus = [];
  for (let i = 0; i < 30; i++) { await page.keyboard.press('Tab'); const f = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const r = a.getBoundingClientRect(); const inPanel = !!a.closest('#panel'); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const top = document.elementFromPoint(cx, cy); const visible = r.width > 0 && r.height > 0 && cy >= 0 && cy <= innerHeight && cx >= 0 && cx <= innerWidth && (top === a || a.contains(top) || top?.contains(a)); return { el: a.id ? '#' + a.id : a.tagName.toLowerCase() + '.' + String(a.className).split(' ')[0], name: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30), inPanel, visible, y: Math.round(cy) }; }); if (f && !f.visible) hiddenFocus.push(f); }
  out.sheet.focusStopsOutOfSightWhileFolded = hiddenFocus;
  await page.screenshot({ path: `${shots}/dark-phone-sheet-folded.png` });
  await ctx.close();
}

writeFileSync(outFile, JSON.stringify(out, null, 1));
// Keyboard: Tab order from the top, whether every stop shows a focus ring, and whether it is in view.
for (const [theme, vname] of [['dark', 'desktop'], ['light', 'desktop'], ['dark', 'phone']]) {
  const { ctx, page } = await open(VIEWS[vname], theme, POINT);
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  const stops = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; const s = getComputedStyle(a); const r = a.getBoundingClientRect(); const field = a.closest('#search .field'); const fs = field ? getComputedStyle(field) : null; const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const top = document.elementFromPoint(cx, cy); return { el: a.id ? '#' + a.id : a.tagName.toLowerCase() + (typeof a.className === 'string' && a.className ? '.' + a.className.trim().split(/\s+/)[0] : ''), role: a.getAttribute('role') || '', name: (a.getAttribute('aria-label') || a.title || a.textContent || a.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 36), outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, ring: (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || (fs && fs.outlineStyle !== 'none' && parseFloat(fs.outlineWidth) >= 2) || s.boxShadow !== 'none', inView: cy >= 0 && cy <= innerHeight && cx >= 0 && cx <= innerWidth, notCovered: top === a || a.contains(top) || !!top?.closest('label')?.contains(a) || top?.contains(a) }; });
    if (!f) { stops.push({ el: '(body or browser chrome)' }); continue; }
    if (stops.length > 3 && stops[0].el === f.el && stops[0].name === f.name) break;
    stops.push(f);
  }
  out.tab[`${theme}/${vname}`] = { count: stops.length, order: stops.map((s) => `${s.el}${s.role ? '[' + s.role + ']' : ''} "${s.name ?? ''}"`), noRing: stops.filter((s) => s.ring === false).map((s) => `${s.el} "${s.name}" (${s.outline})`), outOfView: stops.filter((s) => s.inView === false).map((s) => `${s.el} "${s.name}"`), covered: stops.filter((s) => s.inView && s.notCovered === false).map((s) => `${s.el} "${s.name}"`) };
  // Esc closes the panel and returns focus somewhere sensible; the rules dialog traps and returns focus.
  if (vname === 'desktop' && theme === 'dark') {
    await page.focus('#rules-button'); await page.keyboard.press('Enter'); await sleep(300);
    const inDialog = await page.evaluate(() => !!document.activeElement?.closest('dialog[open]'));
    for (let i = 0; i < 25; i++) await page.keyboard.press('Tab');
    const stillIn = await page.evaluate(() => !!document.activeElement?.closest('dialog[open]') || document.activeElement === document.body);
    await page.keyboard.press('Escape'); await sleep(300);
    const back = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
    out.tab.rulesDialog = { focusMovesIn: inDialog, staysInAfter25Tabs: stillIn, focusAfterEsc: back };
    // Search by typed coordinates, keyboard only: is the answer reached and announced?
    await page.focus('#search input'); await page.keyboard.type('36.6066, -118.1090'); await page.keyboard.press('Enter'); await sleep(2500);
    out.tab.coordsByKeyboard = await page.evaluate(() => ({ answer: document.querySelector('#panel .answer h2')?.textContent, statusText: document.querySelector('#panel [role=status]')?.textContent, focusNow: document.activeElement?.id || document.activeElement?.tagName }));
    await page.keyboard.press('Tab');
    out.tab.coordsByKeyboard.nextTabStop = await page.evaluate(() => { const a = document.activeElement; return (a.id ? '#' + a.id : a.tagName.toLowerCase() + '.' + String(a.className).split(' ')[0]) + ' in panel: ' + !!a.closest('#panel'); });
  }
  // Accessible names: every focusable thing must have one.
  const snap = await page.accessibility.snapshot({ interestingOnly: true });
  const flat = []; (function walk(n) { if (!n) return; flat.push(n); (n.children || []).forEach(walk); })(snap);
  const interactive = flat.filter((n) => ['button', 'link', 'textbox', 'combobox', 'searchbox', 'tab', 'checkbox', 'radio', 'switch', 'menuitem', 'option', 'slider'].includes(n.role));
  out.names[`${theme}/${vname}`] = { interactive: interactive.length, unnamed: interactive.filter((n) => !n.name?.trim()).map((n) => n.role), landmarks: flat.filter((n) => ['main', 'region', 'complementary', 'search', 'navigation', 'banner', 'contentinfo', 'dialog'].includes(n.role)).map((n) => `${n.role} "${n.name ?? ''}"`), headings: flat.filter((n) => n.role === 'heading').map((n) => `h${n.level} ${n.name}`), mapNode: flat.filter((n) => /map/i.test(n.name ?? '') && ['region', 'application', 'img', 'canvas', 'generic'].includes(n.role)).map((n) => `${n.role} "${n.name}"`).slice(0, 4) };
  await ctx.close();
}

writeFileSync(outFile, JSON.stringify(out, null, 1));
// Reflow at 320 CSS px wide (1.4.10) and at 200% zoom of a 1280x800 window (1.4.4), which is a 640x400 viewport.
for (const [label, view] of [['320x568', { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ['640x400 (1280x800 at 200%)', { width: 640, height: 400, deviceScaleFactor: 2 }]]) {
  for (const hash of ['', POINT]) {
    const { ctx, page } = await open(view, 'dark', hash);
    const r = await page.evaluate(() => { const off = [...document.querySelectorAll('button, a[href], input, summary, [role=tab], h2, #panel p, #legend li, .chip')].filter((n) => { const b = n.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !n.closest('[hidden]') && getComputedStyle(n).visibility !== 'hidden' && (b.right > innerWidth + 1 || b.left < -1); }).map((n) => { const b = n.getBoundingClientRect(); const scroller = (() => { let p = n.parentElement; while (p) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return p.id || p.className; p = p.parentElement; } return null; })(); return { el: (n.id ? '#' + n.id : n.tagName.toLowerCase()), text: n.textContent.trim().slice(0, 24), left: Math.round(b.left), right: Math.round(b.right), inHorizontalScroller: scroller }; }); const clipped = [...document.querySelectorAll('#panel h2, #panel .where, #panel .rule span, .chip, #legend li, #panel [role=tab]')].filter((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== 'visible' && n.getBoundingClientRect().width > 0).map((n) => n.textContent.trim().slice(0, 30)); return { pageScrollsSideways: document.documentElement.scrollWidth > innerWidth, docWidth: document.documentElement.scrollWidth, offScreen: off.slice(0, 12), offScreenCount: off.length, textClipped: clipped.slice(0, 8) }; });
    out.reflow[`${label} ${hash ? 'panel open' : 'start'}`] = r;
    await page.screenshot({ path: `${shots}/reflow-${view.width}-${hash ? 'panel' : 'start'}.png` });
    await ctx.close();
  }
}

writeFileSync(outFile, JSON.stringify(out, null, 1));
// Reduced motion: no CSS animation or transition may run.
{
  const { ctx, page } = await open(VIEWS.phone, 'dark', POINT, [{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  out.motion.reduce = await page.evaluate(() => { const moving = [...document.querySelectorAll('*')].filter((n) => { const s = getComputedStyle(n); return (s.animationName !== 'none' && parseFloat(s.animationDuration) > 0) || (parseFloat(s.transitionDuration) > 0 && s.transitionProperty !== 'none'); }).map((n) => (n.id ? '#' + n.id : n.tagName.toLowerCase() + '.' + String(n.className).slice(0, 30))); return { matches: matchMedia('(prefers-reduced-motion: reduce)').matches, elementsWithAnimationOrTransition: moving.slice(0, 10), count: moving.length }; });
  await ctx.close();
  const { ctx: c2, page: p2 } = await open(VIEWS.phone, 'dark', POINT, [{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  out.motion.noPreference = await p2.evaluate(() => [...document.querySelectorAll('*')].filter((n) => { const s = getComputedStyle(n); return (s.animationName !== 'none' && parseFloat(s.animationDuration) > 0) || (parseFloat(s.transitionDuration) > 0 && s.transitionProperty !== 'none'); }).length);
  await c2.close();
}

writeFileSync(outFile, JSON.stringify(out, null, 1));
// Colours as computed in each theme: text on its surface, the focus ring, and the answer band.
for (const theme of ['dark', 'light']) {
  const { ctx, page } = await open(VIEWS.desktop, theme, POINT);
  out.contrast[theme] = await page.evaluate(() => { const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); }; const bgOf = (n) => { while (n) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\(.*, 0\)|transparent/.test(c)) return c; n = n.parentElement; } return getComputedStyle(document.documentElement).backgroundColor; }; const pick = (sel) => { const n = document.querySelector(sel); if (!n) return null; const s = getComputedStyle(n); return { sel, fg: s.color, bg: bgOf(n), ratio: ratio(s.color, bgOf(n)), px: s.fontSize, weight: s.fontWeight }; }; const root = getComputedStyle(document.documentElement); const vars = Object.fromEntries(['--ink', '--surface', '--muted', '--line', '--accent'].map((v) => [v, root.getPropertyValue(v).trim()])); const btn = document.querySelector('#panel .actions button'); return { vars, text: ['#panel .answer h2', '#panel .answer .label', '#panel .answer .where', '#panel .rule span', '#panel .rule.caution span', '#panel .small', '#panel footer p', '#panel footer a', '#panel [role=tab][aria-selected=true]', '#panel [role=tab][aria-selected=false]', '#search input', '.chip', '#legend summary', '#panel .actions .button.primary', '#panel .actions button'].map(pick).filter(Boolean), focusRingVsSurface: btn ? ratio(getComputedStyle(btn).outlineColor === 'rgba(0, 0, 0, 0)' ? root.getPropertyValue('--ink').trim() || getComputedStyle(document.body).color : getComputedStyle(document.body).color, bgOf(btn)) : null }; });
  await ctx.close();
}
await browser.close();
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log('axe states:', out.axe.length, 'with violations:', out.axe.filter((a) => a.violations?.length).length, 'errors:', out.axe.filter((a) => a.error).length);
