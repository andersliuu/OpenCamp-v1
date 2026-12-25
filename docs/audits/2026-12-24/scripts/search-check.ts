// Runs the app's own offline search (src/search/gazetteer.ts) against the gazetteer the live site serves.
import { readFileSync, writeFileSync } from 'node:fs';
const REPO = '/home/claude/opencamp-v1';
const { Gazetteer } = await import(`${REPO}/src/search/gazetteer.ts`);
const { parseCoords } = await import(`${REPO}/src/geo/coords.ts`);
const g = new Gazetteer(JSON.parse(readFileSync('/home/claude/work/opencamp/snapshot/x/public/data/gazetteer.json', 'utf8')));
const queries = ['Bishop', 'Lone Pine', 'Barstow', 'Ridgecrest', 'Mammoth Lakes', 'Truckee', 'Borrego Springs', 'Alturas', 'Susanville', 'Needles', 'Big Bear Lake', 'Shelter Cove',
  'Mono Lake', 'Lake Isabella', 'Shasta Lake', 'Eagle Lake', 'Convict Lake', 'Salton Sea',
  'Mount Whitney', 'Mount Shasta', 'Telescope Peak', 'Alabama Hills', 'Trona Pinnacles', 'Whitney Portal', 'Afton Canyon', 'Tuttle Creek Campground', 'Amboy Crater', 'Saline Valley', 'mt whitney', 'alabma hills', 'Springfield', 'Paris'];
const out = queries.map((q) => { const r = g.search(q); return { q, n: r.length, top: r.slice(0, 3).map((x: any) => [x.label, x.detail, +x.lngLat[0].toFixed(5), +x.lngLat[1].toFixed(5)]) }; });
const coords = ['36.6066, -118.1090', '-118.1090, 36.6066', '36°36\'23.8"N 118°06\'32.4"W', 'N36 36.397 W118 06.540', '36.6066 118.1090', '40.7128, -74.0060', '36.6066,-118.1090', '36,6066 -118,1090', '36.6066N 118.1090W', '+36.6066 -118.1090'].map((c) => ({ c, r: parseCoords(c) }));
writeFileSync('/home/claude/work/opencamp/results/search-check.json', JSON.stringify({ out, coords }, null, 1));
for (const o of out) console.log(o.q.padEnd(24), o.n, JSON.stringify(o.top[0] ?? null), o.top[1] ? '| 2nd: ' + o.top[1][0] + ' (' + o.top[1][1] + ')' : '');
for (const c of coords) console.log(c.c.padEnd(30), JSON.stringify(c.r));
