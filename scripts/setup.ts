// First run of the Nevada edition: checks the tools, then downloads and builds every data file. Safe to run again: a step that is done is skipped.
//   npm run setup            what is missing
//   npm run setup -- --all   everything again
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const TOOLS: [command: string, brew: string][] = [['tippecanoe', 'tippecanoe'], ['tile-join', 'tippecanoe'], ['osmium', 'osmium-tool'], ['pmtiles', 'pmtiles']];
const missing = [...new Set(TOOLS.filter(([command]) => { try { execFileSync('which', [command], { stdio: 'ignore' }); return false; } catch { return true; } }).map(([, brew]) => brew))];
if (missing.length) { console.error(`Install these first, then run this again:\n  brew install ${missing.join(' ')}`); process.exit(1); }

const all = process.argv.includes('--all');
/** In this order: place names, crags and the topo copy are made from the land. */
const STEPS: [name: string, output: string, scripts: string[]][] = [
  ['Land, forests, parks, military land and routes', 'index.json', ['pipeline/download.ts', 'pipeline/process.ts']],
  ['Place names', 'gazetteer.json', ['pipeline/gnis.ts']],
  ['Water, gas and services', 'services.json', ['pipeline/services.ts']],
  ['Main roads and towns', 'highways.pmtiles', ['pipeline/roads.ts']],
  ['Typical temperatures', 'normals.json', ['pipeline/normals.ts']],
  ['Climbing crags', 'crags.json', ['pipeline/crags.ts']],
  ['Saved topo map', 'topo.pmtiles', ['pipeline/basemap.ts']],
];
const failed: string[] = [];
for (const [name, output, scripts] of STEPS) {
  if (!all && existsSync(`public/data/${output}`)) { console.log(`\n== ${name}: already here`); continue; }
  console.log(`\n== ${name}`);
  try {
    for (const script of scripts) execFileSync('node', [script], { stdio: 'inherit' });
  } catch {
    failed.push(name);
    if (output === 'index.json') { console.error('\nThe land data failed, and everything else is built on it. Stopped here.'); process.exit(1); }
  }
}
console.log(failed.length ? `\nFailed: ${failed.join('; ')}. Run npm run setup again to retry only those.` : '\nAll data is here. Start the map with: npm run dev');
process.exit(failed.length ? 1 : 0);
