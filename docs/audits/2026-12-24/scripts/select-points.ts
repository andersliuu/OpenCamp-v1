// Builds the audit test set. Deterministic (seeded). Candidate coordinates come from the land managers' own
// geometry as downloaded into the data snapshot (data/raw/*.geojson, fetched 2026-12-11..13 from the official
// services) or are fixed, hand-picked coordinates; EVERY point is then re-classified against the live services
// (scripts/truth-lib.js), so the snapshot only proposes points, it never decides the expected answer.
// usage: node scripts/select-points.ts > results/points.json
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const REPO = '/home/claude/opencamp-v1';
const RAW = '/home/claude/work/opencamp/snapshot/x/data/raw';
const require = createRequire(`${REPO}/package.json`);
const turf = require('@turf/turf');
const { toPieces, contains } = await import(`${REPO}/src/geo/pieces.ts`);

type P = [number, number];
const rd = (k: string) => JSON.parse(readFileSync(`${RAW}/${k}.geojson`, 'utf8')).features.filter((f: any) => f.geometry);
const L: Record<string, any[]> = {};
const STATE = toPieces(rd('state'));
const inCA = (p: P) => STATE.some((x: any) => contains(x, p));
for (const k of ['blm', 'offices', 'wilderness', 'wsa', 'acec', 'nlcs', 'rma', 'recs', 'closure', 'military', 'parks', 'forests', 'districts', 'fswild', 'inyo']) L[k] = toPieces(rd(k));
const drawn = toPieces(JSON.parse(readFileSync(`${REPO}/rules/areas.geojson`, 'utf8')).features);
const fssites = rd('fssites'), recpts = rd('recpts');

let seed = 20261224;
const rand = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const reseed = (s: string) => { seed = 20261224; for (const c of s) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0; };

const hit = (layer: string, p: P) => L[layer].filter((x: any) => contains(x, p));
const inAny = (layer: string, p: P) => L[layer].some((x: any) => contains(x, p));
const restrictedBlm = (p: P) => ['wilderness', 'wsa', 'acec', 'nlcs', 'rma', 'recs', 'closure'].some((k) => inAny(k, p)) || drawn.some((x: any) => contains(x, p));
const nearSite = (p: P, m: number) => fssites.some((f: any) => Math.abs(f.geometry.coordinates[1] - p[1]) < 0.03 && turf.distance(p, f.geometry.coordinates, { units: 'meters' }) < m);
const restrictedFs = (p: P) => inAny('fswild', p) || inAny('inyo', p) || drawn.some((x: any) => contains(x, p)) || nearSite(p, 1800);
const around = (p: P, m: number): P[] => [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) => [p[0] + (dx * m) / (111320 * Math.cos((p[1] * Math.PI) / 180)), p[1] + (dy * m) / 110540]);
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

/** A seeded random point inside any piece that passes `match`, with the point and four points 250 m around it all passing `ok`. */
function sample(pieces: any[], ok: (p: P) => boolean, pad = 250): P | null {
  if (!pieces.length) return null;
  const big = [...pieces].sort((a, b) => (b.e - b.w) * (b.n - b.s) - (a.e - a.w) * (a.n - a.s)).slice(0, 8);
  for (let i = 0; i < 6000; i++) {
    const pc = big[Math.floor(rand() * big.length)];
    const p: P = [r5(pc.w + rand() * (pc.e - pc.w)), r5(pc.s + rand() * (pc.n - pc.s))];
    if (contains(pc, p) && inCA(p) && ok(p) && around(p, pad).every((q) => contains(pc, q) && ok(q))) return p;
  }
  return null;
}
const named = (layer: string, field: string, value: string) => L[layer].filter((x: any) => String(x.properties[field]).trim() === value);

interface Spec { id: string; cls: string; name: string; why: string; get: () => P | null }
const out: any[] = [];
const fixed = (id: string, cls: string, name: string, lat: number, lon: number, why: string): Spec => ({ id, cls, name, why, get: () => [lon, lat] });
const inBlm = (id: string, cls: string, layer: string, field: string, value: string, why: string, extra: (p: P) => boolean = () => true): Spec =>
  ({ id, cls, name: value, why, get: () => sample(named(layer, field, value), (p) => inAny('blm', p) && extra(p)) });
const inFs = (id: string, cls: string, layer: string, field: string, value: string, why: string, extra: (p: P) => boolean = () => true): Spec =>
  ({ id, cls, name: value, why, get: () => sample(named(layer, field, value), (p) => inAny('forests', p) && extra(p)) });
const openBlm = (id: string, office: string, why: string): Spec =>
  ({ id, cls: 'open-blm', name: `BLM land, ${office}`, why, get: () => { const offs = named('offices', 'ADMU_NAME', office); return sample(L.blm.filter((b: any) => offs.some((o: any) => contains(o, [(b.w + b.e) / 2, (b.s + b.n) / 2]))), (p) => offs.some((o: any) => contains(o, p)) && !restrictedBlm(p) && !inAny('military', p)); } });
const openFs = (id: string, forest: string, why: string): Spec =>
  ({ id, cls: 'nf-general', name: forest, why, get: () => sample(named('forests', 'forestname', forest), (p) => !restrictedFs(p)) });
const atSite = (id: string, cls: string, src: any[], test: (p: any) => boolean, label: (p: any) => string, why: string): Spec => {
  const found = src.filter((f) => test(f.properties)).sort((a, b) => label(a.properties).localeCompare(label(b.properties)));
  return { id, cls, name: found.length ? label(found[Math.floor(rand() * found.length)].properties) : '?', why, get() { const f = found.find((x) => label(x.properties) === this.name); return f ? [r5(f.geometry.coordinates[0]), r5(f.geometry.coordinates[1])] : null; } };
};

const specs: Spec[] = [
  // 1. Open BLM land: one per field office region, outside every designation the pipeline knows.
  openBlm('A01', 'Ridgecrest Field Office', 'plain BLM land, western Mojave'),
  openBlm('A02', 'Bishop Field Office', 'plain BLM land, Owens Valley (14 days a year rule)'),
  openBlm('A03', 'Needles Field Office', 'plain BLM land, eastern Mojave'),
  openBlm('A04', 'El Centro Field Office', 'plain BLM land, Imperial County (route-distance rule)'),
  openBlm('A05', 'Eagle Lake Field Office', 'plain BLM land, north-east California'),
  openBlm('A06', 'Mother Lode Field Office', 'plain BLM land, Sierra foothills (14 in 90 rule)'),
  openBlm('A07', 'Barstow Field Office', 'plain BLM land, central Mojave'),
  // 2. BLM wilderness and wilderness study areas.
  inBlm('B01', 'blm-wilderness', 'wilderness', 'NLCS_NAME', 'El Paso Mountains Wilderness', 'desert wilderness next to a popular OHV area'),
  inBlm('B02', 'blm-wilderness', 'wilderness', 'NLCS_NAME', 'King Range Wilderness', 'wilderness where an overnight permit is required'),
  inBlm('B03', 'blm-wilderness', 'wilderness', 'NLCS_NAME', 'Mecca Hills Wilderness', 'wilderness inside a national monument (Chuckwalla)'),
  inBlm('B04', 'blm-wilderness', 'wilderness', 'NLCS_NAME', 'Cache Creek Wilderness', 'northern California wilderness'),
  inBlm('B05', 'blm-wsa', 'wsa', 'NLCS_NAME', 'Volcanic Tablelands Wilderness Study Area', 'WSA beside a well-known dispersed camping area'),
  inBlm('B06', 'blm-wsa', 'wsa', 'NLCS_NAME', 'Panoche Hills North Wilderness Study Area', 'WSA in the Central Coast office'),
  inBlm('B07', 'blm-wsa', 'wsa', 'NLCS_NAME', 'Skedaddle Wilderness Study Area', 'WSA in the north-east'),
  // 3. National monuments and conservation areas.
  inBlm('C01', 'monument-nca', 'nlcs', 'NCA_NAME', 'Mojave Trails National Monument', 'largest monument; app says open', (p) => !inAny('wilderness', p) && !inAny('acec', p)),
  inBlm('C02', 'monument-nca', 'nlcs', 'NCA_NAME', 'Carrizo Plain National Monument', 'designated areas only', (p) => !inAny('wsa', p)),
  inBlm('C03', 'monument-nca', 'nlcs', 'NCA_NAME', 'King Range National Conservation Area', 'NCA outside the wilderness part', (p) => !inAny('wilderness', p)),
  inBlm('C04', 'monument-nca', 'nlcs', 'NCA_NAME', 'Fort Ord National Monument', 'closed at night'),
  inBlm('C05', 'monument-nca', 'nlcs', 'NCA_NAME', 'Chuckwalla National Monument', 'newest monument (2025)', (p) => !inAny('wilderness', p)),
  inBlm('C06', 'monument-nca', 'nlcs', 'NCA_NAME', 'Headwaters Forest Reserve', 'day use only'),
  inBlm('C07', 'monument-nca', 'nlcs', 'NCA_NAME', 'Santa Rosa-San Jacinto Mountains National Monument', 'BLM part of a shared monument', (p) => !inAny('wilderness', p)),
  inBlm('C08', 'monument-nca', 'nlcs', 'NCA_NAME', 'Berryessa Snow Mountain National Monument', 'BLM part of a shared monument', (p) => !inAny('wilderness', p)),
  // 4. Areas of critical environmental concern.
  inBlm('D01', 'acec', 'acec', 'ACEC_NAME', 'Afton Canyon', 'ACEC where dispersed camping is banned'),
  inBlm('D02', 'acec', 'acec', 'ACEC_NAME', 'Desert Tortoise Research Natural Area', 'fenced research area'),
  inBlm('D03', 'acec', 'acec', 'ACEC_NAME', 'Trona Pinnacles', 'popular camping spot that is an ACEC', (p) => !inAny('closure', p)),
  inBlm('D04', 'acec', 'acec', 'ACEC_NAME', 'Fish Slough', 'sensitive wetland ACEC near Bishop', (p) => !inAny('wsa', p)),
  inBlm('D05', 'acec', 'acec', 'ACEC_NAME', 'Fremont-Kramer', 'tortoise ACEC under the West Mojave court order'),
  inBlm('D06', 'acec', 'acec', 'ACEC_NAME', 'Big Morongo Canyon', 'preserve run as day use'),
  inBlm('D07', 'acec', 'acec', 'ACEC_NAME', 'Chuckwalla', 'largest ACEC', (p) => !inAny('wilderness', p)),
  inBlm('D08', 'acec', 'acec', 'ACEC_NAME', 'Bodie Bowl', 'ACEC around a state historic park'),
  // 5. OHV areas.
  inBlm('E01', 'ohv', 'recs', 'FET_NAME', 'Imperial Sand Dunes', 'fee OHV area', (p) => !inAny('wilderness', p)),
  inBlm('E02', 'ohv', 'recs', 'FET_NAME', 'Dumont Dunes', 'fee OHV area'),
  inBlm('E03', 'ohv', 'recs', 'FET_NAME', 'Johnson Valley', 'open OHV area'),
  inBlm('E04', 'ohv', 'recs', 'FET_NAME', 'El Mirage', 'fee OHV area'),
  inBlm('E05', 'ohv', 'recs', 'FET_NAME', 'Jawbone Canyon', 'open OHV area'),
  inBlm('E06', 'ohv', 'recs', 'FET_NAME', 'Chappie-Shasta', 'northern OHV area'),
  // 6. Developed campgrounds and recreation sites.
  { id: 'F01', cls: 'campground', name: 'Owl Canyon Campground (polygon)', why: 'BLM campground with a polygon', get: () => sample(named('recs', 'FET_NAME', 'Owl Canyon'), () => true, 15) },
  atSite('F02', 'campground', recpts, (p) => p.FET_SUBTYPE === 'Campground' && /^Steiner Flat/i.test(p.FET_NAME), (p) => p.FET_NAME, 'BLM campground published only as a point'),
  atSite('F03', 'campground', recpts, (p) => p.FET_SUBTYPE === 'Campground' && /^Midway Campground/i.test(p.FET_NAME), (p) => p.FET_NAME, 'BLM campground published only as a point'),
  atSite('F04', 'campground', fssites, (p) => p.site_subtype === 'CAMPGROUND' && /^(UPPER PINES|WHITNEY PORTAL|SARDINE|SERRANO|KIRK CREEK|PLASKETT)/i.test(p.site_name), (p) => p.site_name, 'Forest Service campground'),
  atSite('F05', 'campground', fssites, (p) => p.site_subtype === 'CAMPGROUND' && /^(M|N|O)/i.test(p.site_name), (p) => p.site_name, 'Forest Service campground, seeded pick'),
  atSite('F06', 'rec-site', fssites, (p) => p.site_subtype === 'TRAILHEAD' && /^(B|C)/i.test(p.site_name), (p) => p.site_name, 'Forest Service trailhead, seeded pick'),
  atSite('F07', 'rec-site', fssites, (p) => p.site_subtype === 'PICNIC SITE' && /^(S|T)/i.test(p.site_name), (p) => p.site_name, 'Forest Service picnic site, seeded pick'),
  atSite('F08', 'rec-site', recpts, (p) => /Trailhead|Picnic|Day Use/i.test(p.FET_SUBTYPE ?? ''), (p) => `${p.FET_NAME}|${p.FET_SUBTYPE}`, 'BLM day-use site published as a point, seeded pick'),
  fixed('F09', 'campground', 'Tuttle Creek Campground (BLM, Lone Pine)', 36.5647, -118.1251, 'well-known BLM fee campground that is not in BLM California\'s recreation layer'),
  // 7. General National Forest land.
  openFs('G01', 'Inyo National Forest', 'general forest, eastern Sierra'),
  openFs('G02', 'Tahoe National Forest', 'general forest, checkerboard country'),
  openFs('G03', 'Los Padres National Forest', 'general forest, coast ranges'),
  openFs('G04', 'Modoc National Forest', 'general forest; stay-limit order shown as expired'),
  openFs('G05', 'San Bernardino National Forest', 'general forest; quarter-mile rules not drawn'),
  openFs('G06', 'Klamath National Forest', 'general forest, far north'),
  openFs('G07', 'Angeles National Forest', 'general forest near Los Angeles; fire closures'),
  openFs('G08', 'Cleveland National Forest', 'general forest, far south'),
  // 8. Forest wilderness.
  inFs('H01', 'nf-wilderness', 'fswild', 'wildernessname', 'John Muir Wilderness', 'permit wilderness'),
  inFs('H02', 'nf-wilderness', 'fswild', 'wildernessname', 'Desolation Wilderness', 'permit wilderness in the Tahoe basin'),
  inFs('H03', 'nf-wilderness', 'fswild', 'wildernessname', 'Trinity Alps Wilderness', 'northern wilderness'),
  inFs('H04', 'nf-wilderness', 'fswild', 'wildernessname', 'San Gorgonio Wilderness', 'southern wilderness, permit'),
  // 9. Forest closure areas.
  inFs('I01', 'nf-closure', 'forests', 'forestname', 'Lake Tahoe Basin Management Unit', 'forest-wide ban on dispersed camping', (p) => !restrictedFs(p)),
  inFs('I02', 'nf-closure', 'inyo', 'OwnerDescr', 'USFS Restricted Recreation Area', 'Inyo restricted recreation area'),
  inFs('I03', 'nf-closure', 'inyo', 'OwnerDescr', 'Ancient Bristlecone Pine Forest', 'Inyo: no camping in the Bristlecone forest'),
  { id: 'I04', cls: 'nf-closure', name: 'McCloud River Loop (drawn)', why: 'closure drawn by hand from an order', get: () => sample(drawn.filter((d: any) => d.properties.name === 'McCloud River Loop'), (p) => inAny('forests', p), 60) },
  { id: 'I05', cls: 'nf-closure', name: 'Highway 20 (drawn)', why: 'closure drawn by hand from an order', get: () => sample(drawn.filter((d: any) => d.properties.name === 'Highway 20'), (p) => inAny('forests', p), 60) },
  fixed('I06', 'nf-closure', 'Truckee RD restricted area: Prosser Creek Reservoir', 39.3795, -120.1620, 'district with closures the map does not draw'),
  fixed('I07', 'nf-closure', 'Lake Almanor west shore', 40.2330, -121.2020, 'district with closures the map does not draw'),
  fixed('I08', 'nf-closure', 'Hume Lake recreation area', 36.7880, -118.9080, 'district with closures the map does not draw'),
  // 10. National and state parks.
  fixed('J01', 'national-park', 'Yosemite National Park (valley)', 37.7450, -119.5900, 'national park'),
  fixed('J02', 'national-park', 'Death Valley National Park (backcountry road)', 36.6300, -117.5700, 'park where roadside camping is allowed under park rules'),
  fixed('J03', 'national-park', 'Joshua Tree National Park', 33.9000, -115.9000, 'national park'),
  fixed('J04', 'national-park', 'Mojave National Preserve', 35.1500, -115.5000, 'preserve with roadside camping'),
  fixed('J05', 'state-park', 'Anza-Borrego Desert State Park (Blair Valley)', 33.0370, -116.4100, 'state park that allows dispersed camping'),
  fixed('J06', 'state-park', 'Red Rock Canyon State Park', 35.3730, -117.9900, 'state park surrounded by BLM land'),
  fixed('J07', 'state-park', 'Humboldt Redwoods State Park', 40.3080, -123.9080, 'state park'),
  fixed('J08', 'state-park', 'Henry W. Coe State Park', 37.2000, -121.4500, 'state park'),
  fixed('J09', 'state-park', 'Mount San Jacinto State Park', 33.8000, -116.6800, 'state park inside a National Forest boundary'),
  // 11. Military land.
  fixed('K01', 'military', 'Fort Irwin', 35.3000, -116.6000, 'Army'),
  fixed('K02', 'military', 'Naval Air Weapons Station China Lake', 35.9000, -117.6000, 'Navy'),
  fixed('K03', 'military', 'Marine Corps Air Ground Combat Center Twentynine Palms', 34.4000, -116.2000, 'Marine Corps'),
  fixed('K04', 'military', 'Chocolate Mountain Aerial Gunnery Range', 33.3000, -115.3000, 'live bombing range beside BLM land'),
  fixed('K05', 'military', 'Fort Hunter Liggett', 35.9500, -121.2000, 'Army, beside Los Padres'),
  fixed('K06', 'military', 'Vandenberg Space Force Base', 34.7500, -120.5500, 'Space Force'),
  // 12. Tribal land.
  fixed('L01', 'tribal', 'Hoopa Valley Reservation', 41.0500, -123.6700, 'largest reservation in California'),
  fixed('L02', 'tribal', 'Morongo Reservation', 33.9500, -116.8200, 'reservation beside National Forest and BLM land'),
  fixed('L03', 'tribal', 'Agua Caliente Reservation (Indian Canyons)', 33.7400, -116.5400, 'tribal checkerboard inside a national monument'),
  fixed('L04', 'tribal', 'Chemehuevi Reservation', 34.5000, -114.4300, 'reservation beside BLM wilderness'),
  fixed('L05', 'tribal', 'Fort Yuma (Quechan) Reservation', 32.7600, -114.6200, 'reservation beside Pilot Knob and Imperial Dam'),
  // 13. State trust (school) land: centres of one-mile square sections in the LIVE BLM Surface Management Agency "State" layer
  // (queried 2026-12-25 UTC by envelope; see raw/state-sections.json). PAD-US then says which state agency.
  fixed('M01', 'state-trust', 'State section, central Mojave (Barstow office)', 34.91514, -116.30306, 'state school section surrounded by BLM land'),
  fixed('M02', 'state-trust', 'State section, Owens Lake area (Ridgecrest/Bishop)', 36.32529, -117.92166, 'state school section surrounded by BLM land'),
  fixed('M03', 'state-trust', 'State section, Needles office', 34.60767, -114.99527, 'state school section surrounded by BLM land'),
  fixed('M04', 'state-trust', 'State section, Imperial County (El Centro office)', 33.08221, -115.25168, 'state school section surrounded by BLM land'),
  // 15. Water and towns.
  fixed('O01', 'water', 'Lake Tahoe', 39.0500, -120.0500, 'lake inside a forest boundary'),
  fixed('O02', 'water', 'Mono Lake', 38.0100, -119.0100, 'lake inside a scenic area'),
  fixed('O03', 'water', 'Salton Sea', 33.3000, -115.8300, 'lake with federal and tribal bed parcels'),
  fixed('O04', 'water', 'Shasta Lake (main body)', 40.7600, -122.3600, 'reservoir inside a National Forest'),
  fixed('O05', 'water', 'Pacific Ocean off Big Sur', 36.2000, -121.9000, 'ocean'),
  fixed('O06', 'water', 'Lake Isabella', 35.6700, -118.4300, 'reservoir beside Sequoia National Forest'),
  fixed('P01', 'town', 'Bishop (Main Street)', 37.3614, -118.3997, 'town surrounded by BLM and forest land'),
  fixed('P02', 'town', 'Barstow', 34.8958, -117.0173, 'desert town'),
  fixed('P03', 'town', 'Mammoth Lakes (Old Mammoth Road)', 37.6405, -118.9660, 'town inside Inyo National Forest'),
  fixed('P04', 'town', 'Big Bear Lake (village)', 34.2439, -116.9114, 'town inside San Bernardino National Forest'),
  fixed('P05', 'town', 'Ridgecrest', 35.6225, -117.6709, 'desert town with BLM parcels around it'),
  fixed('P06', 'town', 'South Lake Tahoe', 38.9399, -119.9772, 'town inside the Tahoe basin, with many small forest lots'),
];

for (const s of specs) {
  reseed(s.id);
  // atSite picks its name with the generator at construction time, which is before reseed: fine, still deterministic.
  const p = s.get();
  out.push({ id: s.id, class: s.cls, name: s.name.trim(), lat: p?.[1] ?? null, lon: p?.[0] ?? null, why: s.why, picked_from: s.get.toString().includes('[lon, lat]') ? 'fixed coordinate' : 'seeded point in official geometry (snapshot of 2026-12-11..13)' });
}

// 14. Private inholdings in checkerboard: seeded points that are NOT BLM/forest/military/park but have agency land within 900 m on at least two sides.
const boxes: [string, string, number, number, number, number, string][] = [
  ['N01', 'Mojave checkerboard south of Ludlow (railroad sections)', -116.25, 34.55, -115.85, 34.75, 'blm'],
  ['N02', 'Tahoe National Forest checkerboard north of I-80', -120.75, 39.35, -120.35, 39.55, 'forests'],
  ['N03', 'Eagle Lake / Susanville BLM checkerboard', -120.45, 40.45, -120.05, 40.75, 'blm'],
  ['N04', 'Shasta-Trinity checkerboard east of Trinity Lake', -122.6, 40.85, -122.3, 41.1, 'forests'],
  ['N05', 'Ridgecrest checkerboard, Fremont Valley', -117.95, 35.15, -117.65, 35.35, 'blm'],
];
for (const [id, name, w, s, e, n, land] of boxes) {
  reseed(id);
  let p: P | null = null;
  for (let i = 0; i < 20000 && !p; i++) {
    const c: P = [r5(w + rand() * (e - w)), r5(s + rand() * (n - s))];
    const none = (q: P) => !inAny('blm', q) && !inAny('forests', q) && !inAny('military', q) && !inAny('parks', q);
    if (none(c) && around(c, 150).every(none) && around(c, 900).filter((q) => inAny(land, q)).length >= 2) p = c;
  }
  out.push({ id, class: 'private-inholding', name, lat: p?.[1] ?? null, lon: p?.[0] ?? null, why: 'private section surrounded by agency land', picked_from: 'seeded point in a box, by official geometry (snapshot)' });
}

// Boundary pairs: a straight stretch (>= 400 m) of an official boundary, with points 75 m to either side.
const off = (a: P, b: P, m: number): P => { const k = Math.cos((a[1] * Math.PI) / 180); const dx = (b[0] - a[0]) * k, dy = b[1] - a[1], len = Math.hypot(dx, dy); const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; return [r5(mx + ((-dy / len) * m) / (111320 * k)), r5(my + ((dx / len) * m) / 110540)]; };
function pair(id: string, name: string, pieces: any[], sideA: (p: P) => boolean, sideB: (p: P) => boolean, why: string) {
  reseed(id);
  const segs: [P, P, any][] = [];
  for (const pc of pieces) for (const ring of pc.polygon.coordinates) for (let i = 1; i < ring.length; i++) if (turf.distance(ring[i - 1], ring[i], { units: 'meters' }) >= 400) segs.push([ring[i - 1], ring[i], ring]);
  for (let n = 0; n < Math.min(segs.length, 4000); n++) {
    const [a, b, ring] = segs[Math.floor(rand() * segs.length)];
    for (const sign of [1, -1]) {
      const pa = off(a, b, 75 * sign), pb = off(a, b, -75 * sign);
      if (sideA(pa) && sideB(pb) && around(pa, 40).every(sideA) && around(pb, 40).every(sideB)) {
        const d = (p: P) => Math.round(turf.pointToLineDistance(p, turf.lineString(ring), { units: 'meters' }));
        out.push({ id: `${id}a`, class: 'boundary', name: `${name}: inside`, lat: pa[1], lon: pa[0], why, boundary_m: d(pa), picked_from: 'official boundary geometry (snapshot), 75 m offset' });
        out.push({ id: `${id}b`, class: 'boundary', name: `${name}: outside`, lat: pb[1], lon: pb[0], why, boundary_m: d(pb), picked_from: 'official boundary geometry (snapshot), 75 m offset' });
        return;
      }
    }
  }
  out.push({ id: `${id}a`, class: 'boundary', name, lat: null, lon: null, why: 'NO PAIR FOUND' });
}
const none = (p: P) => !inAny('blm', p) && !inAny('forests', p) && !inAny('military', p) && !inAny('parks', p);
const plainBlm = (p: P) => inAny('blm', p) && !restrictedBlm(p);
const plainFs = (p: P) => inAny('forests', p) && !restrictedFs(p);
const office = (name: string) => (p: P) => named('offices', 'ADMU_NAME', name).some((o: any) => contains(o, p));
pair('X01', 'BLM land | private land, Ridgecrest office', L.blm.filter((b: any) => b.w > -118.2 && b.e < -117.2 && b.s > 35.2 && b.n < 36), plainBlm, none, 'edge of a BLM parcel');
pair('X02', 'El Paso Mountains Wilderness | open BLM land', named('wilderness', 'NLCS_NAME', 'El Paso Mountains Wilderness'), (p) => inAny('blm', p) && inAny('wilderness', p), (p) => inAny('blm', p) && !inAny('wilderness', p) && !inAny('wsa', p), 'wilderness edge');
pair('X03', 'Military land | BLM land', L.military.filter((m: any) => m.w > -118.5 && m.s > 34.5), (p) => inAny('military', p), (p) => inAny('blm', p) && !inAny('military', p), 'edge of a closed range');
pair('X04', 'National Park Service land | BLM land', L.parks.filter((m: any) => m.s > 33.5 && m.n < 37.5 && m.w > -118.5), (p) => inAny('parks', p), (p) => inAny('blm', p) && !inAny('parks', p), 'park edge');
pair('X05', 'Tahoe National Forest | private land', named('forests', 'forestname', 'Tahoe National Forest'), plainFs, none, 'edge of a forest parcel');
pair('X06', 'John Muir Wilderness | general forest', named('fswild', 'wildernessname', 'John Muir Wilderness'), (p) => inAny('forests', p) && inAny('fswild', p), (p) => inAny('forests', p) && !inAny('fswild', p) && !inAny('inyo', p) && !nearSite(p, 500), 'wilderness edge');
pair('X07', 'National Park Service land | National Forest', L.parks.filter((m: any) => m.s > 36 && m.w < -118), (p) => inAny('parks', p), (p) => inAny('forests', p) && !inAny('parks', p), 'park edge');
pair('X08', 'Afton Canyon ACEC (no camping) | BLM land outside it', named('acec', 'ACEC_NAME', 'Afton Canyon'), (p) => inAny('blm', p) && hit('acec', p).some((a: any) => a.properties.ACEC_NAME === 'Afton Canyon'), (p) => inAny('blm', p) && !hit('acec', p).some((a: any) => a.properties.ACEC_NAME === 'Afton Canyon'), 'edge of a no-camping area');
pair('X09', 'Lake Tahoe Basin (no dispersed camping) | neighbouring forest', named('forests', 'forestname', 'Lake Tahoe Basin Management Unit'), (p) => hit('forests', p).some((f: any) => f.properties.forestname === 'Lake Tahoe Basin Management Unit') && !inAny('fswild', p), (p) => hit('forests', p).some((f: any) => f.properties.forestname !== 'Lake Tahoe Basin Management Unit') && !inAny('fswild', p), 'edge of a forest-wide ban');
pair('X10', 'Alabama Hills National Scenic Area (permit) | BLM land outside it', named('nlcs', 'NCA_NAME', 'Alabama Hills National Scenic Area'), (p) => inAny('blm', p) && inAny('nlcs', p), (p) => inAny('blm', p) && !inAny('nlcs', p) && office('Bishop Field Office')(p), 'edge of a permit area');

console.log(JSON.stringify(out, null, 1));
