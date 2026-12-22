import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { gridPosition, Hrrr } from '../src/hrrr.ts';
import { GRID, pack } from './forecastFile.ts';

const RUN = '2026-12-22T12:00Z';
const FIRST: [number, number] = [GRID.lng, GRID.lat]; // the middle of the first cell

test('finds a place on the grid: the corners NOAA gives for it, and 14 degrees off north in California', () => {
  const at = (p: [number, number]) => gridPosition(GRID, p).map((n) => Number(n.toFixed(2)));
  expect(at(FIRST)).toEqual([0, 0]);
  const [i, j] = gridPosition(GRID, [-60.917193, 47.84219502]); // the last point, as in the file's own list
  expect(Math.abs(i - 1798)).toBeLessThan(0.05);
  expect(Math.abs(j - 1058)).toBeLessThan(0.05);
  const [a, b] = [gridPosition(GRID, [-120, 37]), gridPosition(GRID, [-120, 37.5])];
  expect((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI).toBeCloseTo(22.5 * Math.sin((38.5 * Math.PI) / 180), 0);
});

test('reads every number back, for the nearest cell', async () => {
  const forecast = await Hrrr.read(pack(RUN, {
    rows: [[0, 0, 2, 4, 1], [1, 1, 1]], ground: (c) => [-80, 1000, 4000, 20][c],
    half: (kind, k, c) => (c === 1 ? { low: -12, high: 101, wind: 30, from: 15, gust: 28, rain: 12.34, snow: 134.4, cloud: 70, sky: 18, smoke: 4958 } : {}),
    step: (k, c) => (c === 1 ? { low: k, high: k + 3 } : {}),
  }));
  expect([forecast.model, forecast.run, forecast.end]).toEqual(['HRRR', Date.parse(RUN), Date.parse('2026-12-24T12:00Z')]);
  const east = (cells: number): [number, number] => [FIRST[0] + (cells * 3000) / (111_195 * Math.cos((FIRST[1] * Math.PI) / 180)), FIRST[1]];
  expect(forecast.at(FIRST)!.ground).toBe(-262);
  const one = forecast.at(east(0.9))!; // the grid leans, so a step east is also a small step down
  expect(one.ground).toBe(3281);
  const { rain, snow, ...rest } = one.halves[0];
  expect(rest).toEqual({ kind: 'day', start: Date.parse('2026-12-22T14:00Z'), end: Date.parse('2026-12-23T02:00Z'), since: Date.parse('2026-12-22T14:00Z'), low: -12, high: 101, wind: 30, from: 337.5, gust: 28, cloud: 70, sky: 18, smoke: 4958 });
  expect([rain, snow]).toEqual([expect.closeTo(12.34), expect.closeTo(134.4)]);
  expect(one.steps.map((s) => [s.low, s.high])).toEqual(Array.from({ length: 16 }, (_, k) => [k, k + 3]));
  expect(one.steps[1].start).toBe(Date.parse('2026-12-22T15:00Z'));
});

test('a place outside the cells has no forecast', async () => {
  const forecast = await Hrrr.read(pack(RUN));
  for (const p of [[-118, 37], [-119.5, 36], [0, 0], [-122.75, 21.1]] as [number, number][]) expect(forecast.at(p)).toBeNull();
});

test('a file that is cut short, damaged, from a newer format or that does not fit its header is refused', async () => {
  const good = pack(RUN);
  const bytes = (b: Buffer) => new Uint8Array(b);
  const damaged = good.slice(); damaged[Math.floor(good.length * 0.7)] ^= 0xff;
  const plain = gunzipSync(good);
  for (const bad of [good.slice(0, good.length - 40), good.slice(0, 200), damaged, new Uint8Array(), bytes(Buffer.from('<html>404</html>')), bytes(gzipSync(plain.subarray(0, plain.length - 5))), bytes(gzipSync(Buffer.from('{}\n')))]) {
    await expect(Hrrr.read(bad)).rejects.toThrow();
  }
  await expect(Hrrr.read(pack(RUN, { header: { format: 2 } }))).rejects.toThrow('format 2');
  await expect(Hrrr.read(pack(RUN, { header: { cells: 4 } }))).rejects.toThrow('do not fit');
  await expect(Hrrr.read(pack(RUN, { header: { fields: [] } }))).rejects.toThrow('incomplete');
});
