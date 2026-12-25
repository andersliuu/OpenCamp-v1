import { expect, test } from 'vitest';
import { isTiny, morePermissive } from '../pipeline/compare.ts';
import type { IndexFile } from '../src/geo/landIndex.ts';
import type { Status } from '../src/types.ts';

const square = (w: number, s: number, size: number) => ({ type: 'Polygon' as const, coordinates: [[[w, s], [w + size, s], [w + size, s + size], [w, s + size], [w, s]]] });
const none = { type: 'FeatureCollection' as const, features: [] };
/** One degree of BLM land; the listed squares inside it carry a rule. */
const index = (rules: [name: string, status: Status, w: number, size: number][], land = 1): IndexFile => ({
  land: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { agency: 'BLM' }, geometry: square(0, 0, land) }] },
  restrictions: { type: 'FeatureCollection', features: rules.map(([name, status, w, size]) => ({ type: 'Feature', properties: { agency: 'BLM', kind: 'acec', name, status }, geometry: square(w, 0, size) })) },
  open: none, offices: none, districts: none, recsites: none, military: none, parks: none,
});
const BOX: [number, number, number, number] = [-0.5, -0.5, 1.5, 1.5];
const compare = (before: IndexFile, after: IndexFile) => morePermissive(before, after, 0.05, BOX);

test('the same data twice opens nothing', () => {
  const data = index([['Dunes', 'no', 0, 0.5]]);
  expect(compare(data, data)).toEqual({ acres: 0, byChange: {}, places: [] });
  expect(isTiny(compare(data, data))).toBe(true);
});

test('a closed area that comes back open is refused, with its name and acreage', () => {
  const result = compare(index([['Dunes', 'no', 0, 0.5]]), index([['Dunes', 'open', 0, 0.5]]));
  expect(result.places).toEqual(['BLM acec: Dunes: "no" -> "open"']);
  expect(result.byChange['no -> open']).toBeGreaterThan(700_000); // half a degree square at the equator is about 760,000 acres
  expect(isTiny(result)).toBe(false);
});

test('a closed area missing from the new data is refused, even one too small for the grid to see', () => {
  const result = compare(index([['Campground', 'no', 0.501, 0.001]]), index([]));
  expect(result).toMatchObject({ acres: 0, places: ['BLM acec: Campground: was "no", now gone'] });
  expect(isTiny(result)).toBe(false);
});

test('land that appears out of nowhere counts as opened', () => {
  const result = compare(index([], 0.5), index([], 1));
  expect(Object.keys(result.byChange)).toEqual(['not public land -> open']);
  expect(isTiny(result)).toBe(false);
});

test('stricter data passes', () => {
  expect(isTiny(compare(index([['Dunes', 'check', 0, 0.5]]), index([['Dunes', 'no', 0, 0.5], ['New closure', 'no', 0.5, 0.2]])))).toBe(true);
});
