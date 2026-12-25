// Acres of BLM land whose answer changes between two builds of the index, per rule. usage: node scripts/repaint.ts <before.json> <after.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const REPO = process.env.OC_REPO ?? '/home/claude/opencamp-v1';
const turf = createRequire(`${REPO}/package.json`)('@turf/turf');
const { LandIndex } = await import(`${REPO}/src/geo/landIndex.ts`);
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const load = (f: string) => unpack(JSON.parse(readFileSync(f, 'utf8')));
const before = new LandIndex(load(process.argv[2])), after = load(process.argv[3]), then = new LandIndex(after);
const out: any = {}, all: Record<string, number> = {}, step = 0.0005, seen = new Set<string>();
for (const name of ['Big Morongo Canyon', 'Cosumnes River', 'Dos Palmas', 'Pine Hill', 'Ione Manzanita', 'Mill Creek', 'Kanaka Valley', 'East Mesa No Camping Zone', 'Tumco Historic Townsite', 'Middle Fork Cosumnes River', 'South Fork American River', 'Swasey Drive']) {
  const c: Record<string, number> = {};
  for (const f of after.restrictions.features.filter((f: any) => f.properties.name === name)) { const [w, s, e, n] = turf.bbox(f);
    for (let i = Math.ceil(w / step); i * step < e; i++) for (let j = Math.ceil(s / step); j * step < n; j++) { const p: [number, number] = [i * step, j * step]; if (!turf.booleanPointInPolygon(p, f)) continue;
      const a = before.status(p), b = then.status(p); if (a === b || !b) continue; const k = `${a} -> ${b}`, ac = (step * 111320) ** 2 * Math.cos(p[1] * Math.PI / 180) / 4046.86;
      c[k] = (c[k] ?? 0) + ac; if (!seen.has(`${i},${j}`)) { seen.add(`${i},${j}`); all[k] = (all[k] ?? 0) + ac; } } }
  out[name] = Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v)]));
}
out['together (overlaps counted once)'] = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Math.round(v)]));
writeFileSync(process.argv[4], JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
