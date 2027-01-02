import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, statSync } from 'node:fs';
import { setDate } from './dates.ts';
import { osmExtract } from './services.ts';

// Main roads and towns from OpenStreetMap, for when the USGS map and road servers do not answer. © OpenStreetMap contributors, ODbL.
const WORK = 'data/build', OUT = 'public/data/roads.pmtiles';
// Each kind of road from the zoom where the map has room for it.
const FROM: Record<string, number> = { motorway: 5, trunk: 5, primary: 7, secondary: 9, tertiary: 10 };
const PLACES: Record<string, number> = { city: 5, town: 8, village: 10 };
const shownFrom = (key: string, from: Record<string, number>) => ['any', ...Object.entries(from).map(([kind, zoom]) => ['all', ['==', key, kind], ['>=', '$zoom', zoom]])];

function main() {
  const { path, date } = osmExtract();
  mkdirSync(WORK, { recursive: true });
  const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: ['ignore', 'ignore', 'inherit'] });
  const extract = (name: string, ...filters: string[]) => {
    run('osmium', ['tags-filter', '--overwrite', '-o', `${WORK}/${name}.osm.pbf`, path, ...filters]);
    run('osmium', ['export', '--overwrite', '-f', 'geojsonseq', '-o', `${WORK}/${name}.geojsonseq`, `${WORK}/${name}.osm.pbf`]);
  };
  extract('main-roads', `w/highway=${Object.keys(FROM).join(',')}`);
  extract('towns', `n/place=${Object.keys(PLACES).join(',')}`);
  const tiles = (name: string, layer: string, keep: string[], filter: unknown, ...more: string[]) => run('tippecanoe', ['-q', '-f', '-o', `${WORK}/${name}.mbtiles`, '-l', layer, '-Z5', '-z11',
    ...keep.flatMap((k) => ['-y', k]), '-j', JSON.stringify({ [layer]: filter }), ...more, `${WORK}/${name}.geojsonseq`]);
  tiles('main-roads', 'roads', ['highway', 'ref', 'name'], shownFrom('highway', FROM), '--coalesce', '--reorder', '--drop-densest-as-needed');
  tiles('towns', 'places', ['place', 'name'], ['all', ['==', '$type', 'Point'], shownFrom('place', PLACES)], '-r1');
  run('tile-join', ['-q', '-f', '-o', `${WORK}/roads.pmtiles`, `${WORK}/main-roads.mbtiles`, `${WORK}/towns.mbtiles`]);
  // Zoomed out: the highways alone, for the first view of the state.
  run('osmium', ['tags-filter', '--overwrite', '-o', `${WORK}/highways.osm.pbf`, path, 'w/highway=motorway,trunk,primary']);
  run('osmium', ['export', '--overwrite', '-f', 'geojsonseq', '-o', `${WORK}/highways.geojsonseq`, `${WORK}/highways.osm.pbf`]);
  run('tippecanoe', ['-q', '-f', '-o', `${WORK}/highways.pmtiles`, '-l', 'roads', '-Z3', '-z9', '-y', 'highway', '-y', 'ref', '--coalesce', '--reorder', '--drop-densest-as-needed', `${WORK}/highways.geojsonseq`]);
  const size = statSync(`${WORK}/roads.pmtiles`).size;
  if (size < 200_000) throw new Error(`roads.pmtiles is only ${size} bytes: nothing was published.`);
  renameSync(`${WORK}/roads.pmtiles`, OUT);
  renameSync(`${WORK}/highways.pmtiles`, 'public/data/highways.pmtiles');
  setDate('roads', date);
  console.log(`${OUT}: ${(size / 1e6).toFixed(1)} MB; OpenStreetMap as of ${date}`);
}

if (import.meta.main) main();
