import { expect, test } from 'vitest';
import { newestRun, problem } from '../scripts/forecast.ts';
import { gridPosition } from '../src/hrrr.ts';
import { GRID, pack, type Values } from './forecastFile.ts';

const RUN = '2026-12-22T12:00Z', NOW = Date.parse('2026-12-22T14:20Z');
// One cell under each place the check looks at.
const PLACES: [number, number][] = [[-124.2, 41.76], [-120.54, 41.49], [-121.49, 38.58], [-118.4, 37.36], [-118.24, 34.05], [-114.61, 34.85], [-115.56, 32.79]];
const rows = PLACES.map((p) => gridPosition(GRID, p).map(Math.round)).map(([i, j]) => [j, i, 1]);
const file = (changes: Partial<Values> = {}, run = RUN, options = {}) => pack(run, { rows, step: (_, cell) => (cell === 3 ? changes : {}), ...options });

test('the newest run that can be ready: about 2 hours after 00, 06, 12 and 18 UTC', () => {
  const at = (time: string) => new Date(newestRun(Date.parse(`2026-12-22T${time}Z`))).toISOString().slice(8, 13);
  expect([at('14:17'), at('13:30'), at('15:23'), at('02:17'), at('00:30')]).toEqual(['22T12', '22T06', '22T12', '22T00', '21T18']);
});

test('a good file may be published, once', async () => {
  expect(await problem(file(), null, NOW)).toBeNull();
  expect(await problem(file(), Date.parse('2026-12-22T06:00Z'), NOW)).toBeNull();
  expect(await problem(file(), Date.parse(RUN), NOW)).toMatch('not newer');
  expect(await problem(file(), Date.parse('2026-12-22T18:00Z'), NOW)).toMatch('not newer');
});

test('every reason to refuse one', async () => {
  const refused = async (f: Uint8Array<ArrayBuffer>, now = NOW) => (await problem(f, null, now)) ?? 'published';
  expect(await refused(new Uint8Array(6_000_001))).toMatch('too large');
  expect(await refused(file().slice(0, -30))).toMatch('cannot read');
  expect(await refused(file({}, RUN, { header: { format: 2 } }))).toMatch('format 2');
  expect(await refused(file(), NOW + 25 * 3_600_000)).toMatch('its run is from'); // a day old
  expect(await refused(file(), Date.parse('2026-12-22T11:00Z'))).toMatch('its run is from'); // from the future
  expect(await refused(pack(RUN, { rows: rows.slice(1) }))).toMatch('nothing for Crescent City');
  expect(await refused(file({}, RUN, { periods: [] }))).toMatch('no whole night');
  for (const bad of [{ low: 60, high: 150 }, { low: -50 }, { wind: 201, gust: 201 }]) expect(await refused(file(bad))).toMatch('numbers for Bishop are impossible');
});
