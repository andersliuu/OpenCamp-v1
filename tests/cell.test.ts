import { gridDisk, latLngToCell } from 'h3-js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, expect, test, vi } from 'vitest';
import { packCell, parseName, readHexagons, toGrid, type Hexagons } from '../pipeline/cell.ts';
import { codeOf, loadCell, pixelAt, placeAt, strength } from '../src/geo/cell.ts';
import type { LngLat } from '../src/types.ts';

afterEach(() => vi.unstubAllGlobals());

const TOWN: LngLat = [-117.5, 38.5], DESERT: LngLat = [-116.2, 38.1];
const BOX: [number, number, number, number] = [-118, 38, -116, 39];
const id = ([lng, lat]: LngLat) => latLngToCell(lat, lng, 9);

/** A GeoPackage with the columns the FCC's hexagon files have. */
function geopackage(rows: [hexagon: string, brand: string, car: number, dbm: number][]): string {
  const file = join(mkdtempSync(join(tmpdir(), 'gpkg-')), 'a.gpkg'), db = new DatabaseSync(file);
  db.exec("CREATE TABLE gpkg_contents (table_name TEXT, data_type TEXT); INSERT INTO gpkg_contents VALUES ('cover-age', 'features'); CREATE TABLE \"cover-age\" (h3_res9_id TEXT, brandname TEXT, environmnt INTEGER, minsignal INTEGER)");
  const add = db.prepare('INSERT INTO "cover-age" VALUES (?, ?, ?, ?)');
  for (const row of rows) add.run(...row);
  db.close();
  return file;
}

test('knows the FCC\'s hexagon files by their names', () => {
  expect(parseName('bdc_06_131425_4GLTE_mobile_broadband_h3_J26_22dec2026.zip')).toEqual({ fips: '06', asOf: '2026-06-30' });
  expect(parseName('bdc_32_130403_5GNR_mobile_broadband_h3_D25_01jun2026')).toEqual({ fips: '32', asOf: '2025-12-31' });
  for (const other of ['bdc_06_131425_fixed_broadband_J26_22dec2026.zip', 'bdc_06_131425_4GLTE_mobile_broadband_raw_J26_22dec2026.zip', 'photo.zip']) expect(parseName(other)).toBeNull();
});

test('where a hexagon is listed twice the better signal counts, in either order, and a car counts if either has it', () => {
  const found: Hexagons = new Map();
  expect(readHexagons(geopackage([['a', 'Verizon Wireless', 1, -110], ['a', 'Verizon Wireless', 0, -90], ['b', 'Verizon Wireless', 0, -100]]), found)).toBe(3);
  readHexagons(geopackage([['b', 'Verizon Wireless', 1, -120], ['c', 'T-Mobile', 0, -80]]), found);
  expect(Object.fromEntries([...found].map(([carrier, hexagons]) => [carrier, Object.fromEntries(hexagons)]))).toEqual({
    Verizon: { a: codeOf({ dbm: -90, car: true }), b: codeOf({ dbm: -100, car: true }) }, 'T-Mobile': { c: codeOf({ dbm: -80, car: false }) } });
});

test('another carrier\'s file, or one without strengths, is an error', () => {
  expect(() => readHexagons(geopackage([['a', 'Some Rural Cellular', 0, -90]]), new Map())).toThrow(/Some Rural Cellular/);
  expect(() => readHexagons(geopackage([['a', 'Verizon', 0, null as any]]), new Map())).toThrow(/without a signal strength/);
});

test('a place and its pixel are the same place', () => {
  const [lng, lat] = placeAt(...pixelAt(TOWN));
  expect([lng, lat]).toEqual([expect.closeTo(TOWN[0], 9), expect.closeTo(TOWN[1], 9)]);
});

const disk = (p: LngLat, code: number) => new Map(gridDisk(id(p), 12).map((h) => [h, code] as const));
async function made(found: Hexagons) {
  const packed = packCell(toGrid(found, BOX, '2026-06-30'));
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(packed)));
  return (await loadCell())!;
}

test('from the hexagons to the app: what each carrier reports, at the right places', async () => {
  const cell = await made(new Map([['T-Mobile', disk(DESERT, codeOf({ dbm: -110, car: false }))], ['Verizon', disk(TOWN, codeOf({ dbm: -70, car: true }))]]));
  expect(cell.header).toMatchObject({ carriers: ['Verizon', 'T-Mobile'], asOf: '2026-06-30' });
  expect(cell.at(TOWN)).toEqual([{ carrier: 'Verizon', signal: { dbm: -70, car: true } }, { carrier: 'T-Mobile', signal: null }]);
  expect(cell.at(DESERT)).toEqual([{ carrier: 'Verizon', signal: null }, { carrier: 'T-Mobile', signal: { dbm: -110, car: false } }]);
  expect(cell.at([-120, 38.5])).toBeNull();
});

test('the words follow the strength', () => {
  expect([-50, -80, -90, -100, -110, -120].map((dbm) => strength({ dbm, car: false }))).toEqual(['strong', 'strong', 'good', 'fair', 'weak', 'weak']);
});

test('the heat map: at every zoom the colour of a place is its strength, and nothing is drawn without signal', async () => {
  const cell = await made(new Map([['Verizon', new Map([...disk(TOWN, codeOf({ dbm: -70, car: true })), ...disk(DESERT, codeOf({ dbm: -120, car: false }))])]]));
  /** The pixel over a place, at a zoom. */
  const pixel = (p: LngLat, z: number, ramp: 'dark' | 'light' = 'dark') => {
    const [x, y] = pixelAt(p).map((n) => n * 2 ** (z - 9)), at = (Math.floor(y) % 256 * 256 + Math.floor(x) % 256) * 4;
    return [...cell.tile('Verizon', ramp, z, Math.floor(x / 256), Math.floor(y / 256)).subarray(at, at + 4)];
  };
  for (const z of [7, 9, 10, 12]) {
    const [strong, weak] = [pixel(TOWN, z), pixel(DESERT, z)];
    expect(strong[0] + strong[1]).toBeGreaterThan(450); // pale yellow
    expect(weak[2]).toBeGreaterThan(weak[1]); // indigo
    expect(Math.min(strong[3], weak[3])).toBeGreaterThan(100);
    expect(pixel([-117.0, 38.8], z)[3]).toBe(0);
  }
  expect(pixel(TOWN, 11, 'light')[1]).toBeLessThan(pixel(DESERT, 11, 'light')[1]); // on the light map strong is the deep end
  expect(cell.tile('Verizon', 'dark', 9, 0, 0).some(Boolean)).toBe(false); // elsewhere in the world
});

test('without the file the app goes on without cell coverage: a 404, or the page itself from Vite', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
  expect(await loadCell()).toBeNull();
  vi.stubGlobal('fetch', async () => new Response('<!doctype html>'));
  expect(await loadCell()).toBeNull();
});
