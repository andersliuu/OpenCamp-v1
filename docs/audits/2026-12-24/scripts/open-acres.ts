// How much land answers "Open to camping", and how much of that carries a caution, counted on a 0.02 degree grid
// with the app's own index (the one the live site serves). Each grid point stands for roughly 760 acres.
import { readFileSync, writeFileSync } from 'node:fs';
const REPO = process.env.OC_REPO ?? '/home/claude/opencamp-v1';
const { LandIndex } = await import(`${REPO}/src/geo/landIndex.ts`);
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const idx = new LandIndex(unpack(JSON.parse(readFileSync(process.argv[2] ?? '/home/claude/work/opencamp/snapshot/x/public/data/index.json', 'utf8'))));
const [w, s, e, n] = [-124.48, 32.53, -114.13, 42.01], step = 0.02;
const acres: Record<string, number> = {}; const kinds: Record<string, number> = {};
for (let lat = s + step / 2; lat < n; lat += step) {
  const cell = step * 111.32 * step * 111.32 * Math.cos((lat * Math.PI) / 180) * 247.105;
  for (let lng = w + step / 2; lng < e; lng += step) {
    const st = idx.status([lng, lat]);
    if (st === null) continue;
    if (st !== 'open') { acres[`not open (${st})`] = (acres[`not open (${st})`] ?? 0) + cell; continue; }
    const r = idx.report([lng, lat]);
    const unconfirmed = r.restrictions.filter((x: any) => /not confirmed/i.test(x.note ?? ''));
    const key = `${r.agency} open` + (r.forest?.unmapped ? ', closures not mapped' : '') + (unconfirmed.length ? ', rules not confirmed' : '') + (!r.forest?.unmapped && !unconfirmed.length ? ', no caution' : '');
    acres[key] = (acres[key] ?? 0) + cell;
    if (unconfirmed.length) { const k = [...new Set(unconfirmed.map((x: any) => x.kind))].sort().join('+'); kinds[k] = (kinds[k] ?? 0) + cell; }
  }
}
const round = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v / 1000) * 1000]));
const out = { grid: step, acres: round(acres), unconfirmedByKind: round(kinds) };
writeFileSync(process.argv[3] ?? '/home/claude/work/opencamp/results/open-acres.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
