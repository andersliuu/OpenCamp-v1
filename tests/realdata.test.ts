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
