// Cell coverage, from the carriers' reports to the FCC (National Broadband Map). Twice a year: the FCC's site has no open address for these files, so
// they are downloaded by hand. See "Cell coverage" in the README. This finds them in data/raw/cell/ or the Downloads folder and makes public/data/cell.bin.
import { latLngToCell } from 'h3-js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { pixelAt, placeAt, type CellHeader, type Reach } from '../src/geo/cell.ts';
import { STATE_BBOX } from './sources.ts';

const STATE = { fips: '32', name: 'Nevada' };
const OUT = 'public/data/cell.bin';
const CARRIERS: [name: string, brand: RegExp][] = [['Verizon', /verizon/i], ['AT&T', /at\s*&\s*t/i], ['T-Mobile', /t-?\s?mobile/i]];

/** "bdc_06_131425_4GLTE_mobile_broadband_h3_J26_22dec2026": the state, and the half year as a date. Null for any other file, raw coverage and voice included. */
export function parseName(name: string): { fips: string; asOf: string } | null {
  const m = /^bdc_(\d\d)_\d+_[^/]*mobile_broadband_h3_([JD])(\d\d)_/.exec(name);
  return m && { fips: m[1], asOf: `20${m[3]}-${m[2] === 'J' ? '06-30' : '12-31'}` };
}

/** Adds one GeoPackage's hexagons to found, by carrier. Where maps overlap, the further reach counts. Every hexagon is covered outdoors; environmnt 1 is in a car too. */
export function readHexagons(file: string, found: Map<string, Map<string, Reach>>): number {
  const db = new DatabaseSync(file, { readOnly: true });
  let n = 0;
  try {
    const { table_name: table } = db.prepare("SELECT table_name FROM gpkg_contents WHERE data_type = 'features'").get() as { table_name: string };
    const rows = db.prepare(`SELECT h3_res9_id AS id, brandname AS brand, environmnt AS car FROM "${table.replaceAll('"', '""')}"`);
    for (const row of rows.iterate() as Iterable<{ id: string; brand: string; car: number | string }>) {
      const carrier = CARRIERS.find(([, brand]) => brand.test(row.brand))?.[0];
      if (!carrier) throw new Error(`${file}: "${row.brand}" is not Verizon, AT&T or T-Mobile`);
      let hexagons = found.get(carrier);
      if (!hexagons) found.set(carrier, hexagons = new Map());
      if (Number(row.car) === 1) hexagons.set(row.id, 2);
      else if (!hexagons.has(row.id)) hexagons.set(row.id, 1);
      n++;
    }
  } finally { db.close(); }
  return n;
}

/** Each pixel takes the hexagon its middle is in. */
export function toGrid(found: Map<string, Map<string, Reach>>, [w, s, e, n]: [number, number, number, number], asOf: string): { header: CellHeader; grid: Uint8Array } {
  const [x, y] = pixelAt([w, n]).map(Math.floor), [x1, y1] = pixelAt([e, s]).map(Math.ceil);
  const carriers = CARRIERS.map(([name]) => name).filter((name) => found.has(name));
  const header: CellHeader = { format: 1, x, y, w: x1 - x, h: y1 - y, carriers, asOf };
  const grid = new Uint8Array(header.w * header.h), maps = carriers.map((name) => found.get(name)!);
  for (let j = 0; j < header.h; j++) {
    for (let i = 0; i < header.w; i++) {
      const [lng, lat] = placeAt(x + i + 0.5, y + j + 0.5), id = latLngToCell(lat, lng, 9);
      maps.forEach((hexagons, c) => { grid[j * header.w + i] |= (hexagons.get(id) ?? 0) << (2 * c); });
    }
  }
  return { header, grid };
}

export const packCell = ({ header, grid }: { header: CellHeader; grid: Uint8Array }): Buffer => gzipSync(Buffer.concat([Buffer.from(`${JSON.stringify(header)}\n`), grid]), { level: 9 });

/** Every GeoPackage a download holds: the zip itself, or what Safari made of it by unpacking it. */
function packagesIn(path: string, work: string): string[] {
  if (path.endsWith('.gpkg')) return [path];
  let folder = path;
  if (path.endsWith('.zip')) {
    folder = mkdtempSync(join(work, 'zip-'));
    execFileSync('unzip', ['-q', path, '-d', folder]);
  } else if (!statSync(path).isDirectory()) return [];
  return readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.gpkg')).map((f) => join(folder, f));
}

function main() {
  const folders = ['data/raw/cell', join(homedir(), 'Downloads')].filter((folder) => existsSync(folder));
  const files = folders.flatMap((folder) => readdirSync(folder).map((name) => ({ path: join(folder, name), named: parseName(name) }))).filter(({ named }) => named?.fips === STATE.fips);
  const asOf = files.map(({ named }) => named!.asOf).sort().at(-1);
  if (!asOf) throw new Error(`No FCC coverage files for ${STATE.name} in ${folders.join(' or ')}. The README says which to download, under "Cell coverage".`);
  const work = mkdtempSync(join(tmpdir(), 'cell-'));
  try {
    const found = new Map<string, Map<string, Reach>>();
    // Only the newest reports: two half years must not be mixed.
    for (const { path } of files.filter(({ named }) => named!.asOf === asOf)) {
      const packages = packagesIn(path, work);
      if (!packages.length) console.warn(`${path}: no GeoPackage in it, skipped. Choose "Hexagon Coverage - GeoPackage".`);
      for (const file of packages) console.log(`${path}: ${readHexagons(file, found).toLocaleString('en-US')} hexagons`);
    }
    if (!found.size) throw new Error('None of the files held a GeoPackage, so nothing was written.');
    const missing = CARRIERS.map(([name]) => name).filter((name) => !found.has(name));
    if (missing.length) console.warn(`No file for ${missing.join(' or ')}: left out of the app.`);
    const made = toGrid(found, STATE_BBOX, asOf);
    mkdirSync('public/data', { recursive: true });
    writeFileSync(`${OUT}.tmp`, packCell(made));
    renameSync(`${OUT}.tmp`, OUT);
    const share = (c: number) => Math.round((100 * made.grid.reduce((n, byte) => n + ((byte >> (2 * c)) & 3 ? 1 : 0), 0)) / made.grid.length);
    console.log(`${OUT}: ${made.header.carriers.map((name, c) => `${name} on ${share(c)}% of the map's box`).join(', ')}; as of ${asOf}; ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
  } finally { rmSync(work, { recursive: true, force: true }); }
}

if (import.meta.main) main();
