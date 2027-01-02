import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { LandIndex } from '../src/geo/landIndex.ts';
import { unpack } from '../src/geo/packed.ts';
import { flagFor } from '../src/ui/infoPanel.ts';

// Places whose answer is known, checked on the real map once npm run setup has made it. Skipped until then.
const FILE = 'public/data/index.json';
const index = existsSync(FILE) ? new LandIndex(unpack(JSON.parse(readFileSync(FILE, 'utf8')))) : null;
const at = (p: [number, number]) => index!.report(p);

test.skipIf(!index)('the Las Vegas Strip is not BLM land, and the outskirts are never open', () => {
  expect(at([-115.1728, 36.1147]).agency).toBeNull();
  for (let lng = -115.3; lng < -114.9; lng += 0.02) for (let lat = 36.0; lat < 36.4; lat += 0.02) expect(['open', 'walk-in']).not.toContain(at([lng, lat]).agency === 'BLM' ? at([lng, lat]).status : 'none');
}, 120_000); // some 600 points, each with its nearest open land

test.skipIf(!index)('Red Rock Canyon allows no camping outside its campground', () => {
  expect(at([-115.4483, 36.1508])).toMatchObject({ agency: 'BLM', status: 'no' });
});

test.skipIf(!index)('the Black Rock playa is BLM land and open', () => {
  expect(at([-119.07, 40.88])).toMatchObject({ agency: 'BLM', status: 'open' });
});

test.skipIf(!index)('Sand Mountain is not open', () => {
  expect(at([-118.385, 39.32])).toMatchObject({ agency: 'BLM' });
  expect(at([-118.385, 39.32]).status).not.toBe('open');
});

test.skipIf(!index)('Death Valley Junction, in California, is outside the map', () => {
  expect(flagFor(at([-116.414, 36.302]))).toBe('Outside Nevada');
});

test.skipIf(!index)('around Red Rock Canyon, every place answers what its own office says', () => {
  const says = (p: [number, number]) => flagFor(at(p));
  const places: [string, [number, number], string][] = [
    ['Lovell Canyon', [-115.57, 36.05], 'Open'], ['Highway 160 near Trout Canyon', [-115.68, 36.03], 'Open'], ['Goodsprings', [-115.45, 35.83], 'Open'], ['Jean Dry Lake', [-115.27, 35.78], 'Open'],
    ['south of Blue Diamond Road', [-115.28, 35.95], 'Open'], ['the Scenic Drive', [-115.4483, 36.1508], 'No camping'], ['Sloan Canyon', [-115.08, 35.9], 'No camping'], ['Apex', [-114.9, 36.4], 'No camping'],
    ['Tule Springs', [-115.3, 36.37], 'No camping'], ['lower Kyle Canyon', [-115.40826, 36.30153], 'No camping'], ['Mountain Springs', [-115.49339, 36.00938], 'Open'], ['the Desert refuge at Corn Creek', [-115.3, 36.55], 'Check first'], ['the north of Red Rock Canyon', [-115.5, 36.4], 'No camping'], ['the strip beside US 95', [-115.42446, 36.42568], 'No camping'], ['Lake Mead', [-114.9, 36.13], 'Check first'],
  ];
  expect(places.map(([name, p]) => `${name}: ${says(p)}`)).toEqual(places.map(([name, , wanted]) => `${name}: ${wanted}`));
});

test.skipIf(!index)('the tiles hold the names of short dirt roads too', async () => {
  const { PMTiles } = await import('pmtiles'), { VectorTile } = await import('@mapbox/vector-tile'), { PbfReader } = await import('pbf');
  const file = readFileSync('public/data/forest-roads.pmtiles');
  const tiles = new PMTiles({ getKey: () => 'roads', getBytes: async (from: number, length: number) => ({ data: new Uint8Array(file.subarray(from, from + length)).buffer }) });
  const names = new VectorTile(new PbfReader(new Uint8Array((await tiles.getZxy(12, 733, 1608))!.data))).layers.names; // Mountain Springs
  expect(Array.from({ length: names.length }, (_, i) => names.feature(i).properties.name)).toEqual(expect.arrayContaining(['Coump Rd', 'Historical Monument Rd', 'Slender Hairgrass Rd']));
});
