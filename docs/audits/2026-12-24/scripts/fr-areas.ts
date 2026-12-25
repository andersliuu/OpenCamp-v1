// For every area named in a Federal Register camping rule: what the app answers there today, in acres per answer (grid, live index).
// usage: node scripts/fr-areas.ts <index.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const REPO = process.env.OC_REPO ?? '/home/claude/opencamp-v1';
const turf = createRequire(`${REPO}/package.json`)('@turf/turf');
const { LandIndex } = await import(`${REPO}/src/geo/landIndex.ts`);
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const data = unpack(JSON.parse(readFileSync(process.argv[2] ?? '/home/claude/work/opencamp/snapshot/x/public/data/index.json', 'utf8')));
const index = new LandIndex(data);
const sec = JSON.parse(readFileSync('/home/claude/work/opencamp/raw/fr-sections.json', 'utf8'));
const poly = (rings: number[][][]) => rings.map((r) => turf.polygon([r]));
const all = (...ks: string[]) => poly(ks.flatMap((k) => Object.values(sec[k]) as number[][][]));
const named = (kind: string, name: string) => data.restrictions.features.filter((f: any) => f.properties.kind === kind && f.properties.name === name);
const areas: Record<string, any[]> = {
  'Ione Manzanita ACEC': named('acec', 'Ione Manzanita'), 'Mill Creek ACEC': named('acec', 'Mill Creek'), 'Stornetta ACEC': named('acec', 'Stornetta'), 'Swasey Drive ACEC': named('acec', 'Swasey Drive'),
  'South Fork American River SRMA': named('srma', 'South Fork American River'), 'Merced River SRMA': named('srma', 'Merced River'), 'Red Hills SRMA': named('srma', 'Red Hills'),
  'Pine Hill ACEC': named('acec', 'Pine Hill'), 'Cosumnes River ACEC': named('acec', 'Cosumnes River'),
  'Kanaka Valley (5 sections)': all('kan1', 'kan2'), 'East Mesa No Camping Zone (14 whole sections)': all('em1'), 'East Mesa zone, T16S R20E 30-31': all('em2'),
  'Middle Fork Cosumnes (2 sections)': all('cos1', 'cos2'), 'Honeydew Creek parcel (2 sections)': all('hon'), 'Tumco (4 sections)': all('tum'), 'Kane Spring Road (2 of 10 sections)': all('kane'), 'Elliot Mine (3 sections)': all('ell'), 'Round Mountain (secs 29, 30)': all('rnd'),
};
const out: any = {};
for (const [name, fs] of Object.entries(areas)) {
  const seen = new Set<string>(), acres: Record<string, number> = {}, at: Record<string, any> = {};
  const total = fs.reduce((s, f) => s + turf.area(f), 0) / 4046.86, step = Math.min(0.004, Math.sqrt(total / 1500) * 0.0006);
  for (const f of fs) { const [w, s, e, n] = turf.bbox(f);
    for (let i = Math.ceil(w / step); i * step <= e; i++) for (let j = Math.ceil(s / step); j * step <= n; j++) {
      const p: [number, number] = [+(i * step).toFixed(6), +(j * step).toFixed(6)], k = `${i},${j}`;
      if (seen.has(k) || !turf.booleanPointInPolygon(p, f)) continue; seen.add(k);
      const r = index.report(p), a = r.agency ? `${r.agency} ${r.status}` : 'not covered', strict = r.restrictions.filter((x: any) => x.status === r.status).map((x: any) => x.name).join(' + ');
      const cell = (step * 111320) ** 2 * Math.cos(p[1] * Math.PI / 180) / 4046.86; const key = `${a}${r.agency ? ` (${strict || 'no named area'})` : ''}`;
      acres[key] = (acres[key] ?? 0) + cell; (at[key] ??= []).push(p);
    } }
  out[name] = { polygons: fs.length, acres: Math.round(total), answers: Object.fromEntries(Object.entries(acres).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, { acres: Math.round(v), point: at[k][at[k].length >> 1] }])) };
  console.log(name, fs.length, Math.round(total), JSON.stringify(out[name].answers));
}
writeFileSync(process.argv[3] ?? '/home/claude/work/opencamp/results/fr-areas.json', JSON.stringify(out, null, 1));
