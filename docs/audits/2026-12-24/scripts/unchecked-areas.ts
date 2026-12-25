// Every BLM area the app paints open while its own note says "rules not confirmed": name, kind, acres of BLM land (from the index the live site serves).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const REPO = process.env.OC_REPO ?? '/home/claude/opencamp-v1';
const turf = createRequire(`${REPO}/package.json`)('@turf/turf');
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const idx = unpack(JSON.parse(readFileSync(process.argv[2] ?? '/home/claude/work/opencamp/snapshot/x/public/data/index.json', 'utf8')));
const by: Record<string, { kind: string; name: string; agency: string; acres: number; point?: number[] }> = {};
for (const f of idx.restrictions.features) {
  const p = f.properties as any;
  if (p.status !== 'open' || !/not confirmed/i.test(p.note ?? '') || p.kind === 'override') continue;
  const k = `${p.agency}|${p.kind}|${p.name}`;
  const a = turf.area(f) / 4046.86;
  const e = (by[k] ??= { kind: p.kind, name: p.name, agency: p.agency, acres: 0 });
  if (!e.point || a > (e as any).big) { (e as any).big = a; e.point = turf.pointOnFeature(f).geometry.coordinates.map((n: number) => +n.toFixed(5)); }
  e.acres += a;
}
const list = Object.values(by).sort((a, b) => b.acres - a.acres).map((e) => ({ kind: e.kind, name: e.name, agency: e.agency, acres: Math.round(e.acres), point: e.point }));
writeFileSync(process.argv[3] ?? '/home/claude/work/opencamp/results/unchecked-areas.json', JSON.stringify(list, null, 1));
const sum = (k: string) => Math.round(list.filter((e) => e.kind === k).reduce((s, e) => s + e.acres, 0));
console.log('unchecked open areas:', list.length, 'acec', list.filter((e) => e.kind === 'acec').length, sum('acec'), 'srma', list.filter((e) => e.kind === 'srma').length, sum('srma'), 'nlcs', list.filter((e) => e.kind === 'nlcs').length, sum('nlcs'));
console.log(list.slice(0, 70).map((e) => `${e.kind}:${e.name}:${e.acres}`).join('; '));
