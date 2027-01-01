// @vitest-environment jsdom
import { beforeAll, expect, test, vi } from 'vitest';
import { ended } from '../src/ui/el.ts';
import { savedDates, sourceNotes } from '../src/ui/sources.ts';

const DATES = { land: '2026-12-11T18:00:00Z', topo: '2026-12-01T20:00:00Z', roads: '2026-12-12T21:21:21Z' };
const NOW = Date.parse('2026-12-21T12:00:00-08:00');
beforeAll(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); }); // a date from another year is shown with its year

test('each source that is down gets one line saying what is shown instead, with the copy\'s date', () => {
  expect(sourceNotes(new Set(), DATES)).toEqual([]);
  expect(sourceNotes(new Set(['topo']), DATES)).toEqual(["USGS map isn't answering. Showing the copy from Dec 1."]);
  expect(sourceNotes(new Set(['roads']), DATES)).toEqual(["USGS roads aren't answering. Showing main roads from Dec 12."]);
  expect(sourceNotes(new Set(['imagery']), DATES)).toEqual(["USGS imagery isn't answering. Showing the topo map."]);
  expect(sourceNotes(new Set(['imagery', 'topo', 'roads-far', 'other']), DATES)).toEqual([
    "USGS imagery isn't answering. Showing the topo map, from the copy saved Dec 1.",
    "USGS roads aren't answering. Showing main roads from Dec 12.",
    "Other public land isn't answering, so it isn't shown.",
  ]);
});

test('a copy from another year says which year, so nothing old looks current', () => {
  expect(sourceNotes(new Set(['topo']), { ...DATES, topo: '2025-06-01T20:00:00Z' })).toEqual(["USGS map isn't answering. Showing the copy from Jun 1, 2025."]);
});

test('the Layers menu lists each copy\'s date, and says so plainly once the land data is over 60 days old', () => {
  const fresh = savedDates(DATES, NOW);
  expect([...fresh.querySelectorAll('li:not([hidden])')].map((li) => li.textContent)).toEqual(['Land, forests and BLM routes: December 11, 2026', 'Main roads: December 12, 2026', 'Topo map copy: December 1, 2026']);
  expect(fresh.querySelector('.ended')).toBeNull();
  expect([...savedDates({ ...DATES, crags: '2026-12-24T08:00:00Z' }, NOW).querySelectorAll('li:not([hidden])')].map((li) => li.textContent)).toContain('Climbing crags: December 24, 2026');
  expect(savedDates(DATES, NOW + 60 * 86_400_000).querySelector('.ended')!.textContent).toMatch(/^The land data is 70 days old\. It should refresh every month, so that has stopped\./);
});

test('a rule past its end date says so; one in force, or with no end, says nothing', () => {
  expect(ended('2023-03-17', 'forest')!.textContent).toBe('This order ended on March 17, 2023 and may have been renewed. Check with the forest.');
  expect(ended('2999-01-01', 'forest')).toBeNull();
  expect(ended(undefined, 'forest')).toBeNull();
});
