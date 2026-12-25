import { afterEach, expect, test, vi } from 'vitest';
import { loadSpots, placeSpots, withTitle } from '../src/spots.ts';
import type { PointReport, Spot } from '../src/types.ts';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const spot: Spot = { name: 'A', lists: ['One'], note: '', lngLat: [-117, 35], url: 'https://www.google.com/maps/search/35,-117', found: 'pin' };
const answer = (body: string, type: string, status = 200) => vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': type } }));

test('reads the file', async () => {
  answer(JSON.stringify([spot]), 'application/json');
  expect(await loadSpots()).toEqual([spot]);
});

test.each([['the dev server sends the app page', '<!doctype html>', 'text/html', 200], ['404', '', 'text/plain', 404]])('no file (%s): no spots and no error', async (_, body, type, status) => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  answer(body, type, status);
  expect(await loadSpots()).toEqual([]);
  expect(log).not.toHaveBeenCalled();
});

test('a broken file: no spots, and the reason in the console', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  answer('[{', 'application/json');
  expect(await loadSpots()).toEqual([]);
  expect(log).toHaveBeenCalledOnce();
});

test('hides spots outside Nevada; the pin shows the land status, or campground if it is one, and the answer is the panel\'s own', () => {
  const office = { name: 'O', url: 'https://x' };
  const off: Partial<PointReport> = { agency: null, status: null, fieldOffice: office, restrictions: [] };
  const open: Partial<PointReport> = { ...off, agency: 'BLM', status: 'open' };
  const unmapped: Partial<PointReport> = { ...open, agency: 'USFS', forest: { forest: 'Tahoe National Forest', district: 'Truckee Ranger District', unmapped: true } };
  const reports = [open, unmapped, off, off, { ...off, fieldOffice: null }];
  const placed = placeSpots([spot, spot, spot, { ...spot, category: 'campground' }, spot], { report: () => reports.shift() as PointReport });
  expect(placed.map((s) => s.pin)).toEqual(['open', 'open', 'other', 'campground']);
  expect(placed.map((s) => s.answer)).toEqual(['Open to camping', 'Closures not mapped', 'Not covered by this map', 'Campground']);
});

test.each([
  ['a pin with a note: the note', `35°30'00.0"N 117°15'00.0"W`, 'Good pullout', 'Good pullout', `35°30'00.0"N 117°15'00.0"W`],
  ['only the first line of the note', '35.5, -117.25', 'Good pullout\nbring water', 'Good pullout', '35.5, -117.25\nbring water'],
  ['outside Nevada too', '48.8584, 2.2945', 'Tower', 'Tower', '48.8584, 2.2945'],
  ['a pin without a note keeps its coordinates', '35.5, -117.25', '', '35.5, -117.25', ''],
  ['a named place keeps its name', 'Test Flat', 'windy', 'Test Flat', 'windy'],
])('title of %s', (_, name, note, title, rest) => {
  expect(withTitle({ name, note })).toEqual({ name: title, note: rest });
});

test('the published app never asks for the file: it is not there, and each visit logged a 404', async () => {
  const fetched = vi.fn(async () => new Response('', { status: 404 }));
  vi.stubGlobal('fetch', fetched);
  expect(await loadSpots(true)).toEqual([]);
  expect(fetched).not.toHaveBeenCalled();
});
