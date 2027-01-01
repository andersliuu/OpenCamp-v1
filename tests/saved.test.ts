// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { isSaved, savedSpots, toggleSaved } from '../src/saved.ts';
import { withTitle } from '../src/spots.ts';

beforeEach(() => localStorage.clear());

test('a saved point is kept in this browser and nowhere else, and a second press forgets it', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect(toggleSaved([-118.08, 36.52], 'BLM land, Bishop Field Office')).toBe(true);
  expect(toggleSaved([-117, 35], 'Mojave')).toBe(true);
  expect(isSaved([-118.080001, 36.520001])).toBe(true); // the same metre
  expect(isSaved([-118.0801, 36.52])).toBe(false);
  expect(savedSpots().map(withTitle)[0]).toMatchObject({ name: 'BLM land, Bishop Field Office', note: '36.52000, -118.08000', lists: ['Saved here'], lngLat: [-118.08, 36.52], own: true });
  expect(toggleSaved([-118.08, 36.52], 'BLM land, Bishop Field Office')).toBe(false);
  expect(savedSpots().map((s) => s.note)).toEqual(['Mojave']);
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

test('a damaged store is read as empty, and a full or blocked one is told apart from saving', () => {
  for (const bad of ['{oops', '{}', '[null, {"lngLat": ["a", 1], "where": "x"}]']) { localStorage.setItem('nevada-saved-spots', bad); expect(savedSpots()).toEqual([]); }
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
  expect(toggleSaved([-118, 36], 'x')).toBeNull();
  set.mockRestore();
});
