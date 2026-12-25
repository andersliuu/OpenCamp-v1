// The monthly refresh: every source on its own, then the checks that decide whether the result may be published.
// A source that fails keeps its last good copy and its old date. Writes data/build/refresh-report.md.
// Exits 0 when the data may be published, 2 when it was refused (the working tree then holds the last good data again).
//   node scripts/refresh.ts [--accept]   --accept: publish even though land became more permissive, after a person has read the comparison
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { describe, isTiny, morePermissive } from '../pipeline/compare.ts';
import type { IndexFile } from '../src/geo/landIndex.ts';
import { unpack } from '../src/geo/packed.ts';

// crags.json only once there is one: it came later than the rest.
const OUTPUTS = ['index.json', 'manifest.json', 'land.pmtiles', 'forest-roads.pmtiles', 'blm-routes.pmtiles', 'gazetteer.json', 'services.json', 'roads.pmtiles', 'topo.pmtiles', 'crags.json'].filter((file) => existsSync(`public/data/${file}`));
/** Outside data/build, which pipeline/process.ts empties: the comparison at the end needs this copy. */
export const KEPT = 'data/last-good';

/** Runs each step; one that throws is noted and the rest carry on. Returns a line per step. */
export function runSteps(steps: [name: string, run: () => void][]): { lines: string[]; failed: string[] } {
  const lines: string[] = [], failed: string[] = [];
  for (const [name, run] of steps) {
    try {
      run();
      lines.push(`- ${name}: refreshed`);
    } catch (error) {
      failed.push(name);
      lines.push(`- ${name}: **failed, the last good copy stays**. ${String((error as Error).message).split('\n')[0]}`);
    }
  }
  return { lines, failed };
}

if (import.meta.main) {
  const node = (...args: string[]) => execFileSync('node', args, { stdio: 'inherit' });
  mkdirSync(KEPT, { recursive: true });
  for (const file of OUTPUTS) copyFileSync(`public/data/${file}`, `${KEPT}/${file}`);

  const { lines, failed } = runSteps([
    // Each land source falls back by itself inside the download; data/raw/failed.json names the ones that did.
    ['Land, forests, parks, military, recreation sites and BLM routes', () => { node('pipeline/download.ts'); node('pipeline/process.ts'); }],
    // After the land: each crag's distance to open land is measured on it. Without OpenBeta, the last download is measured again.
    ['Climbing crags (OpenBeta)', () => node('pipeline/crags.ts')],
    ['Place names (GNIS)', () => node('pipeline/gnis.ts')],
    // The OpenStreetMap extract is fetched afresh; without it, water, services and main roads keep their copies.
    ['Water and services (OpenStreetMap)', () => { rmSync('data/raw/california.osm.pbf', { force: true }); node('pipeline/services.ts'); }],
    ['Main roads and towns (OpenStreetMap)', () => node('pipeline/roads.ts')],
    ['Topo map copy (USGS)', () => node('pipeline/basemap.ts')],
  ]);
  const kept: string[] = existsSync('data/raw/failed.json') ? JSON.parse(readFileSync('data/raw/failed.json', 'utf8')) : [];
  const report = [`# Data refresh, ${new Date().toISOString().slice(0, 10)}`, '', ...lines, ...(kept.length ? [`- Land sources that did not answer and kept their last good download: ${kept.join(', ')}`] : []), ''];

  // A bad refresh must never open land.
  const read = (file: string) => unpack(JSON.parse(readFileSync(file, 'utf8'))) as IndexFile;
  const comparison = morePermissive(read(`${KEPT}/index.json`), read('public/data/index.json'));
  let known = true;
  try { execFileSync('npx', ['vitest', 'run', 'tests/realdata.test.ts'], { stdio: 'inherit' }); } catch { known = false; }
  const refused = !known || (!isTiny(comparison) && !process.argv.includes('--accept'));
  report.push('## Did any land become more permissive?', '', describe(comparison), '', `Known places (tests/realdata.test.ts): ${known ? 'all as expected' : '**FAILED**'}`, '');
  if (refused) {
    for (const file of OUTPUTS) copyFileSync(`${KEPT}/${file}`, `public/data/${file}`);
    report.push('## Nothing was published', '', 'The map keeps the data it had. Read the comparison above. If the changes are real, run the workflow by hand with "accept" ticked; if not, the source is wrong, and the next refresh will try again.');
  } else report.push(failed.length || kept.length ? '## Published, with the old copies listed above' : '## Published');
  writeFileSync('data/build/refresh-report.md', report.join('\n'));
  console.log(report.join('\n'));
  process.exit(refused ? 2 : 0);
}
