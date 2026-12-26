import { gridDisk, latLngToCell } from 'h3-js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { afterEach, expect, test, vi } from 'vitest';
import { packCell, parseName, readHexagons, toGrid } from '../pipeline/cell.ts';
import { CellCoverage, loadCell, pixelAt, placeAt, type Reach } from '../src/geo/cell.ts';
import type { LngLat } from '../src/types.ts';

afterEach(() => vi.unstubAllGlobals());

const TOWN: LngLat = [-117.5, 38.5], DESERT: LngLat = [-116.2, 38.1];
const BOX: [number, number, number, number] = [-118, 38, -116, 39];
const id = ([lng, lat]: LngLat) => latLngToCell(lat, lng, 9);

/** A GeoPackage with the columns the FCC's hexagon files have. */
function geopackage(rows: [hexagon: string, brand: string, car: number][]): string {
  const file = join(mkdtempSync(join(tmpdir(), 'gpkg-')), 'a.gpkg'), db = new DatabaseSync(file);
  db.exec("CREATE TABLE gpkg_contents (table_name TEXT, data_type TEXT); INSERT INTO gpkg_contents VALUES ('cover-age', 'features'); CREATE TABLE \"cover-age\" (h3_res9_id TEXT, brandname TEXT, environmnt INTEGER, minsignal INTEGER)");
  const add = db.prepare('INSERT INTO "cover-age" VALUES (?, ?, ?, -100)');
  for (const row of rows) add.run(...row);
  db.close();
  return file;
}

test('knows the FCC\'s hexagon files by their names', () => {
  expect(parseName('bdc_06_131425_4GLTE_mobile_broadband_h3_J26_22dec2026.zip')).toEqual({ fips: '06', asOf: '2026-06-30' });
  expect(parseName('bdc_32_130403_5GNR_mobile_broadband_h3_D25_01jun2026')).toEqual({ fips: '32', asOf: '2025-12-31' });
  for (const other of ['bdc_06_131425_fixed_broadband_J26_22dec2026.zip', 'bdc_06_131425_4GLTE_mobile_broadband_raw_J26_22dec2026.zip', 'photo.zip']) expect(parseName(other)).toBeNull();
});

test('the further reach counts where a hexagon is listed twice, in either order', () => {
  const found = new Map<string, Map<string, Reach>>();
  expect(readHexagons(geopackage([['a', 'Verizon Wireless', 1], ['a', 'Verizon Wireless', 0], ['b', 'Verizon Wireless', 0]]), found)).toBe(3);
  readHexagons(geopackage([['b', 'Verizon Wireless', 1], ['a', 'AT&T Mobility', 0], ['c', 'T-Mobile', 0]]), found);
  expect(Object.fromEntries([...found].map(([carrier, hexagons]) => [carrier, Object.fromEntries(hexagons)]))).toEqual({ Verizon: { a: 2, b: 2 }, 'AT&T': { a: 1 }, 'T-Mobile': { c: 1 } });
});

test('another carrier\'s file is an error, not a layer under the wrong name', () => {
  expect(() => readHexagons(geopackage([['a', 'Some Rural Cellular', 0]]), new Map())).toThrow(/Some Rural Cellular/);
});

test('a place and its pixel are the same place', () => {
  const [lng, lat] = placeAt(...pixelAt(TOWN));
  expect([lng, lat]).toEqual([expect.closeTo(TOWN[0], 9), expect.closeTo(TOWN[1], 9)]);
});

test('from the hexagons to the app: what each carrier reports, at the right places', async () => {
  const found = new Map<string, Map<string, Reach>>([
    ['T-Mobile', new Map(gridDisk(id(DESERT), 6).map((h) => [h, 1] as const))],
    ['Verizon', new Map(gridDisk(id(TOWN), 6).map((h) => [h, 2] as const))],
  ]);
  const packed = packCell(toGrid(found, BOX, '2026-06-30'));
  vi.stubGlobal('fetch', async () => new Response(new Uint8Array(packed)));
  const cell = (await loadCell())!;
  expect(cell.header).toMatchObject({ carriers: ['Verizon', 'T-Mobile'], asOf: '2026-06-30' });
  expect(cell.at(TOWN)).toEqual([{ carrier: 'Verizon', reach: 2 }, { carrier: 'T-Mobile', reach: 0 }]);
  expect(cell.at(DESERT)).toEqual([{ carrier: 'Verizon', reach: 0 }, { carrier: 'T-Mobile', reach: 1 }]);
  expect(cell.at([-120, 38.5])).toBeNull();
  // The picture has the same pixel in the same place.
  const [x, y] = pixelAt(DESERT).map(Math.floor), picture = cell.paint('T-Mobile', [[1, 2, 3, 80], [1, 2, 3, 150]]);
  const i = ((y - cell.header.y) * cell.header.w + x - cell.header.x) * 4;
  expect([...picture.subarray(i, i + 4)]).toEqual([1, 2, 3, 80]);
  expect(picture.filter((_, k) => k % 4 === 3 && picture[k]).length).toBe(CellCoverage.read(gunzipSync(packed)).paint('T-Mobile', [[0, 0, 0, 1], [0, 0, 0, 1]]).reduce((a, b) => a + b, 0));
  const [topLeft, , bottomRight] = cell.corners();
  expect(topLeft[0]).toBeLessThanOrEqual(-118); expect(topLeft[1]).toBeGreaterThanOrEqual(39);
  expect(bottomRight[0]).toBeGreaterThanOrEqual(-116); expect(bottomRight[1]).toBeLessThanOrEqual(38);
});

test('without the file the app goes on without cell coverage: a 404, or the page itself from Vite', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
  expect(await loadCell()).toBeNull();
  vi.stubGlobal('fetch', async () => new Response('<!doctype html>'));
  expect(await loadCell()).toBeNull();
});
