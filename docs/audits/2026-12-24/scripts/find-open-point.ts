// A point where the app answers "open" inside a named raw area (seeded), for the extra rule checks. usage: node find-open-point.ts <layer> <field> <name>
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const REPO = '/home/claude/opencamp-v1';
const turf = createRequire(`${REPO}/package.json`)('@turf/turf');
const { toPieces, contains } = await import(`${REPO}/src/geo/pieces.ts`);
const { LandIndex } = await import(`${REPO}/src/geo/landIndex.ts`);
const { unpack } = await import(`${REPO}/src/geo/packed.ts`);
const idx = new LandIndex(unpack(JSON.parse(readFileSync('/home/claude/work/opencamp/snapshot/x/public/data/index.json', 'utf8'))));
const [layer, field, name] = process.argv.slice(2);
const feats = JSON.parse(readFileSync(`/home/claude/work/opencamp/snapshot/x/data/raw/${layer}.geojson`, 'utf8')).features.filter((f: any) => String(f.properties[field]).trim() === name);
const pieces = toPieces(feats).sort((a: any, b: any) => (b.e - b.w) * (b.n - b.s) - (a.e - a.w) * (a.n - a.s));
let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let open = 0, total = 0, pick: number[] | null = null;
for (let i = 0; i < 4000; i++) { const pc = pieces[Math.floor(rand() * Math.min(pieces.length, 6))]; const p = [+(pc.w + rand() * (pc.e - pc.w)).toFixed(5), +(pc.s + rand() * (pc.n - pc.s)).toFixed(5)]; if (!contains(pc, p)) continue; const st = idx.status(p); if (st === null) continue; total++; if (st === 'open') { open++; pick ??= p; } }
console.log(JSON.stringify({ name, features: feats.length, rawAcres: Math.round(feats.reduce((s: number, f: any) => s + turf.area(f), 0) / 4046.86), sampledOnBlmOrForest: total, open, pick }));
