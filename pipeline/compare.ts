import { readFileSync } from 'node:fs';
import { LandIndex, type IndexFile } from '../src/geo/landIndex.ts';
import { unpack } from '../src/geo/packed.ts';
import type { Status } from '../src/types.ts';
import { displayName } from './names.ts';
import { STATE_BBOX } from './sources.ts';

// A bad refresh must never open land. This compares the new index.json with the last good one and lists everything that became more permissive.
// node pipeline/compare.ts <last good index.json> <new index.json>   exits 1 when the list is not tiny

/** From least to most allowed. Land that is neither BLM nor National Forest (null) allows nothing. */
const ALLOWED: (Status | null)[] = [null, 'no', 'check', 'walk-in', 'open'];
const label = (status: Status | null) => status ?? 'not public land';
/** Above this, or with any named area loosened, nothing is published. A grid point stands for about 190 acres, so this is some 25 points in 1.2 million. */
export const TINY_ACRES = 5000;

export interface Comparison { acres: number; byChange: Record<string, number>; places: string[] }

/** Acres that became more permissive, counted on a grid, and the named areas whose rule loosened or vanished. */
export function morePermissive(before: IndexFile, after: IndexFile, step = 0.01, [w, s, e, n] = STATE_BBOX): Comparison {
  const [old, now] = [new LandIndex(before), new LandIndex(after)];
  const byChange: Record<string, number> = {};
  for (let lat = s + step / 2; lat < n; lat += step) {
    const cell = step * 111.32 * step * 111.32 * Math.cos((lat * Math.PI) / 180) * 247.105; // acres
    for (let lng = w + step / 2; lng < e; lng += step) {
      const [a, b] = [old.status([lng, lat]), now.status([lng, lat])];
      if (ALLOWED.indexOf(b) > ALLOWED.indexOf(a)) byChange[`${label(a)} -> ${label(b)}`] = (byChange[`${label(a)} -> ${label(b)}`] ?? 0) + cell;
    }
  }
  // Names are compared as they are shown, so that tidying one is not taken for a rule that vanished.
  // The grid misses a campground or a picnic area, so every named rule is compared too.
  const rules = (file: IndexFile) => new Map<string, Status>([
    ...file.restrictions.features.map(({ properties: p }): [string, Status] => [`${p.agency} ${p.kind}: ${displayName(p.name)}`, p.status]),
    ...file.districts.features.flatMap(({ properties: d }) => (d.rules ?? []).map((r): [string, Status] => [`USFS ${d.district || d.forest}: ${r.name}`, r.status])),
  ]);
  const [was, is] = [rules(before), rules(after)];
  const places = [...was].flatMap(([name, status]) => {
    const next = is.get(name);
    if (next === undefined) return status === 'open' ? [] : [`${name}: was "${status}", now gone`];
    return ALLOWED.indexOf(next) > ALLOWED.indexOf(status) ? [`${name}: "${status}" -> "${next}"`] : [];
  });
  return { acres: Math.round(Object.values(byChange).reduce((a, b) => a + b, 0)), byChange: Object.fromEntries(Object.entries(byChange).map(([k, v]) => [k, Math.round(v)])), places };
}

export const isTiny = ({ acres, places }: Comparison) => acres <= TINY_ACRES && !places.length;

export function describe(c: Comparison): string {
  return [`More permissive than the last good data: ${c.acres.toLocaleString('en-US')} acres (limit ${TINY_ACRES.toLocaleString('en-US')}).`,
    ...Object.entries(c.byChange).sort((a, b) => b[1] - a[1]).map(([change, acres]) => `- ${change}: about ${acres.toLocaleString('en-US')} acres`),
    c.places.length ? `Named areas whose rule loosened or vanished (${c.places.length}):` : 'No named area loosened or vanished.',
    ...c.places.map((place) => `- ${place}`)].join('\n');
}

if (import.meta.main) {
  const [before, after] = process.argv.slice(2).map((file) => unpack(JSON.parse(readFileSync(file, 'utf8'))) as IndexFile);
  const result = morePermissive(before, after);
  console.log(describe(result));
  if (!isTiny(result)) process.exit(1);
}
