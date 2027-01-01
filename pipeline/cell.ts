// Cell coverage, from the carriers' reports to the FCC (National Broadband Map). Twice a year: the FCC's site has no open address for these files, so
// they are downloaded by hand. See "Cell coverage" in the README. This finds them in data/raw/cell/ or the Downloads folder and makes public/data/cell.bin.
import { latLngToCell } from 'h3-js';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { codeOf, pixelAt, placeAt, planeSize, type CellHeader } from '../src/geo/cell.ts';
import { STATE_BBOX } from './sources.ts';

const STATE = { fips: '32', name: 'Nevada' };
const OUT = 'public/data/cell.bin';
const CARRIERS: [name: string, brand: RegExp][] = [['Verizon', /verizon/i], ['AT&T', /at\s*&\s*t/i], ['T-Mobile', /t-?\s?mobile/i]];

/** "bdc_06_131425_4GLTE_mobile_broadband_h3_J26_22dec2026": the state, and the half year as a date. Null for any other file, raw coverage and voice included. */
export function parseName(name: string): { fips: string; asOf: string } | null {
  const m = /^bdc_(\d\d)_\d+_[^/]*mobile_broadband_h3_([JD])(\d\d)_/.exec(name);
  return m && { fips: m[1], asOf: `20${m[3]}-${m[2] === 'J' ? '06-30' : '12-31'}` };
}

/** For each carrier, the code of each hexagon with signal. */
export type Hexagons = Map<string, Map<string, number>>;
/** The better signal of two codes, and in a car if either is. */
const best = (a: number, b: number) => (a > 7 || b > 7 ? Math.max(a > 7 ? a : a + 7, b > 7 ? b : b + 7) : Math.max(a, b));

/** Adds one GeoPackage's hexagons to found, by carrier. Where maps overlap, the better signal counts, and a car counts if any of them has it. Every hexagon is covered outdoors; environmnt 1 is in a car too. */
export function readHexagons(file: string, found: Hexagons): number {
  const db = new DatabaseSync(file, { readOnly: true });
  let n = 0;
  try {
    const { table_name: table } = db.prepare("SELECT table_name FROM gpkg_contents WHERE data_type = 'features'").get() as { table_name: string };
    const rows = db.prepare(`SELECT h3_res9_id AS id, brandname AS brand, environmnt AS car, minsignal AS dbm FROM "${table.replaceAll('"', '""')}"`);
    for (const row of rows.iterate() as Iterable<{ id: string; brand: string; car: number | string; dbm: number | string }>) {
      const carrier = CARRIERS.find(([, brand]) => brand.test(row.brand))?.[0];
      if (!carrier) throw new Error(`${file}: "${row.brand}" is not Verizon, AT&T or T-Mobile`);
      let hexagons = found.get(carrier);
      if (!hexagons) found.set(carrier, hexagons = new Map());
      if (!(Number(row.dbm) < 0)) throw new Error(`${file}: a hexagon without a signal strength`);
      const code = codeOf({ dbm: Number(row.dbm), car: Number(row.car) === 1 }), before = hexagons.get(row.id);
      hexagons.set(row.id, before ? best(before, code) : code);
      n++;
    }
  } finally { db.close(); }
  return n;
}

/** Each pixel takes the hexagon its middle is in. */
export function toGrid(found: Hexagons, [w, s, e, n]: [number, number, number, number], asOf: string): { header: CellHeader; planes: Uint8Array } {
  const [x, y] = pixelAt([w, n]).map(Math.floor), [x1, y1] = pixelAt([e, s]).map(Math.ceil);
  const carriers = CARRIERS.map(([name]) => name).filter((name) => found.has(name));
  const header: CellHeader = { format: 2, x, y, w: x1 - x, h: y1 - y, carriers, asOf };
  const size = planeSize(header), planes = new Uint8Array(size * carriers.length), maps = carriers.map((name) => found.get(name)!);
  for (let j = 0, at = 0; j < header.h; j++) {
    for (let i = 0; i < header.w; i++, at++) {
      const [lng, lat] = placeAt(x + i + 0.5, y + j + 0.5), id = latLngToCell(lat, lng, 9);
      maps.forEach((hexagons, c) => { planes[c * size + (at >> 1)] |= (hexagons.get(id) ?? 0) << (at & 1 ? 4 : 0); });
    }
  }
  return { header, planes };
}

export const packCell = ({ header, planes }: { header: CellHeader; planes: Uint8Array }): Buffer => gzipSync(Buffer.concat([Buffer.from(`${JSON.stringify(header)}\n`), planes]), { level: 9 });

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
    const found: Hexagons = new Map();
    // Only the newest reports: two half years must not be mixed.
    for (const { path } of files.filter(({ named }) => named!.asOf === asOf)) {
      const packages = packagesIn(path, work);
      if (!packages.length) console.warn(`${path}: no GeoPackage in it, skipped. Choose "Hexagon Coverage - GeoPackage".`);
      for (const file of packages) console.log(`${path}: ${readHexagons(file, found).toLocaleString('en-US')} hexagons`);
      for (const unpacked of readdirSync(work)) rmSync(join(work, unpacked), { recursive: true, force: true }); // half a gigabyte each
    }
    if (!found.size) throw new Error('None of the files held a GeoPackage, so nothing was written.');
    const missing = CARRIERS.map(([name]) => name).filter((name) => !found.has(name));
    if (missing.length) console.warn(`No file for ${missing.join(' or ')}: left out of the app.`);
    const made = toGrid(found, STATE_BBOX, asOf);
    mkdirSync('public/data', { recursive: true });
    writeFileSync(`${OUT}.tmp`, packCell(made));
    renameSync(`${OUT}.tmp`, OUT);
    console.log(`${OUT}: ${made.header.carriers.join(', ')}; as of ${asOf}; ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
  } finally { rmSync(work, { recursive: true, force: true }); }
}

if (import.meta.main) main();
