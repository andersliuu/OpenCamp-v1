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
  for (let lng = -115.4; lng < -114.9; lng += 0.02) for (let lat = 36.0; lat < 36.5; lat += 0.02) expect(['open', 'walk-in']).not.toContain(at([lng, lat]).agency === 'BLM' ? at([lng, lat]).status : 'none');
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
