import { afterEach, expect, test, vi } from 'vitest';
import { loadSpots, placeSpots } from '../src/spots.ts';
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

test('hides spots outside California, and keeps the status of the rest', () => {
  const office = { name: 'O', url: 'https://x' };
  const reports: Partial<PointReport>[] = [{ onBlm: true, status: 'open', fieldOffice: office }, { onBlm: false, status: null, fieldOffice: office }, { onBlm: false, status: null, fieldOffice: null }];
  const placed = placeSpots([spot, spot, spot], { report: () => reports.shift() as PointReport });
  expect(placed.map((s) => s.status)).toEqual(['open', null]);
});
