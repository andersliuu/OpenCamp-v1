import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { LandIndex } from '../src/geo/landIndex.ts';

// Every point was checked against BLM's live service on 2026-12-10.
const FILE = 'public/data/index.json';
const index = existsSync(FILE) ? new LandIndex(JSON.parse(readFileSync(FILE, 'utf8'))) : null;

test.skipIf(!index).each<[string, [number, number], string | null, RegExp]>([
  ['Trona Pinnacles', [-117.373, 35.612], 'open', /Ridgecrest/],
  ['Alabama Hills', [-118.125, 36.606], 'check', /Bishop/],
  ['Imperial Dam, run from Arizona', [-114.495, 32.905], 'check', /Yuma/],
  ['Yosemite Valley', [-119.59, 37.74], null, /Mother Lode/],
  ['downtown Los Angeles', [-118.2437, 34.0522], null, /Palm Springs/],
])('%s', (_, point, status, office) => {
  const r = index!.report(point);
  expect(r.onBlm).toBe(status !== null);
  expect(r.status).toBe(status);
  expect(r.fieldOffice!.name).toMatch(office);
});

test.skipIf(!index).each<[[number, number], [number, number]]>([
  [[-116.48445, 35.01432], [-116.48225, 35.01432]],
  [[-117.7033, 35.28025], [-117.7011, 35.28025]],
  [[-117.4903, 34.65315], [-117.4881, 34.65315]],
])('checkerboard square edge: %j is 100 m inside, %j is 100 m outside', (inside, outside) => {
  expect(index!.report(inside).onBlm).toBe(true);
  expect(index!.report(outside).onBlm).toBe(false);
});

test.skipIf(!index)('inside China Lake: closed military land, with the way to BLM land crossing it', () => {
  const r = index!.report([-117.65, 35.85]);
  expect(r).toMatchObject({ onBlm: false, status: null, restrictions: [], military: { name: 'Naval Air Weapons Station China Lake' } });
  expect(r.nearestBlm).toMatchObject({ crossesMilitary: true });
  expect(r.nearestBlm!.miles).toBeGreaterThan(1);
  expect(r.nearestOpen).toMatchObject({ crossesMilitary: true });
  expect(index!.report([-117.4, 35.45]).military!.name).toBe('Naval Air Weapons Station China Lake'); // the south range
});

test.skipIf(!index).each<[string, [number, number]]>([
  ['Lake Success', [-118.911, 36.08]], ['Lake Kaweah', [-118.978, 36.405]], ['New Hogan Lake', [-120.81, 38.16]], ['Ridgecrest', [-117.67, 35.622]],
])('%s is not military land', (_, point) => expect(index!.report(point).military).toBeNull());

test.skipIf(!index).each<[string | undefined, [number, number]]>([
  ['Yosemite National Park', [-119.59, 37.74]], ['Death Valley National Park', [-116.87, 36.46]], ['Mojave National Preserve', [-115.65, 35.02]],
  ['Sequoia National Park', [-118.75, 36.56]], ['Kings Canyon National Park', [-118.58, 36.8]], ['Muir Woods National Monument', [-122.577, 37.895]], [undefined, [-117.373, 35.612]],
])('park: %s at %j', (name, point) => expect(index!.report(point).park?.name).toBe(name));
