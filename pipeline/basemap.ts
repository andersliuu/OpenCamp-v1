import { bboxPolygon, booleanIntersects } from '@turf/turf';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { setDate } from './dates.ts';
import { STATE_BBOX } from './sources.ts';

// A copy of the USGS topo map of Nevada, for when its server does not answer. Public domain; see the README.
const TILES = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile';
const MIN_ZOOM = 5;
export const MAX_ZOOM = 10; // about 21 MB; each zoom level less is a quarter of the level above
const PAUSE = 500; // ms between requests: about two a second
const OUT = 'public/data/topo.pmtiles', WORK = 'data/build/topo.mbtiles';

const lngOf = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const latOf = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
const xOf = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const yOf = (lat: number, z: number) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);

/** Every tile from minZoom to maxZoom that touches the area, as [z, x, y]. */
export function tilesOver(touches: (bbox: [number, number, number, number]) => boolean, [w, s, e, n]: [number, number, number, number], minZoom: number, maxZoom: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    for (let x = xOf(w, z); x <= xOf(e, z); x++) {
      for (let y = yOf(n, z); y <= yOf(s, z); y++) {
        if (touches([lngOf(x, z), latOf(y + 1, z), lngOf(x + 1, z), latOf(y, z)])) out.push([z, x, y]);
      }
    }
  }
  return out;
}

async function tile(z: number, x: number, y: number): Promise<Uint8Array> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`${TILES}/${z}/${y}/${x}`, { signal: AbortSignal.timeout(60_000) });
      const body = new Uint8Array(await res.arrayBuffer());
      // A JPEG starts with FF D8. The server answers errors, and tiles it has not drawn, in other ways.
      if (res.ok && body[0] === 0xff && body[1] === 0xd8) return body;
      throw new Error(`HTTP ${res.status}, ${body.length} bytes`);
    } catch (error) {
      if (attempt === 3) throw new Error(`Tile ${z}/${x}/${y}: ${(error as Error).message}. The saved base map was left as it was.`);
      await new Promise((resolve) => setTimeout(resolve, 5000 * 2 ** attempt));
    }
  }
}

async function main() {
  const state = JSON.parse(readFileSync('data/raw/state.geojson', 'utf8')).features[0];
  const wanted = tilesOver((bbox) => booleanIntersects(bboxPolygon(bbox), state), STATE_BBOX, MIN_ZOOM, MAX_ZOOM);
  console.log(`${wanted.length} tiles, about ${Math.ceil((wanted.length * PAUSE) / 60_000)} minutes`);
  mkdirSync('data/build', { recursive: true });
  rmSync(WORK, { force: true });
  const db = new DatabaseSync(WORK);
  db.exec('CREATE TABLE metadata (name TEXT, value TEXT); CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB); CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row);');
  const meta = db.prepare('INSERT INTO metadata VALUES (?, ?)');
  for (const [name, value] of Object.entries({ name: 'USGS Topo, Nevada', format: 'jpg', type: 'baselayer', minzoom: MIN_ZOOM, maxzoom: MAX_ZOOM, bounds: STATE_BBOX.join(','), attribution: 'USGS The National Map' })) meta.run(name, String(value));
  const insert = db.prepare('INSERT INTO tiles VALUES (?, ?, ?, ?)');
  for (const [i, [z, x, y]] of wanted.entries()) {
    insert.run(z, x, 2 ** z - 1 - y, await tile(z, x, y)); // MBTiles counts rows from the south
    if (i % 100 === 99) console.log(`  ${i + 1} of ${wanted.length}`);
    await new Promise((resolve) => setTimeout(resolve, PAUSE));
  }
  db.close();
  execFileSync('pmtiles', ['convert', WORK, `${WORK}.pmtiles`], { stdio: ['ignore', 'ignore', 'inherit'] });
  renameSync(`${WORK}.pmtiles`, OUT);
  setDate('topo', new Date().toISOString());
  console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
}

if (import.meta.main) await main();
