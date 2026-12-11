import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { searchNominatim } from '../src/search/nominatim.ts';

beforeEach(() => void vi.useFakeTimers({ now: 1e12 }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const run = async (q: string) => { const p = searchNominatim(q); await vi.runAllTimersAsync(); return p; };

test('asks for US places inside California', async () => {
  const fetchFn = reply([]);
  vi.stubGlobal('fetch', fetchFn);
  await run('10 Main St & 5th');
  expect((fetchFn.mock.calls as unknown[][])[0][0]).toBe('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&viewbox=-124.48,42.01,-114.13,32.53&bounded=1&q=10%20Main%20St%20%26%205th');
});

test('turns results into search results', async () => {
  vi.stubGlobal('fetch', reply([{ name: 'Alabama Hills Cafe', display_name: 'Alabama Hills Cafe, Lone Pine, California', lat: '36.6', lon: '-118.06' }, { name: '', display_name: '10 Main Street, Lone Pine', lat: '36.61', lon: '-118.07' }]));
  expect(await run('cafe')).toEqual([
    { label: 'Alabama Hills Cafe', detail: 'Alabama Hills Cafe, Lone Pine, California', lngLat: [-118.06, 36.6], source: 'nominatim' },
    { label: '10 Main Street', detail: '10 Main Street, Lone Pine', lngLat: [-118.07, 36.61], source: 'nominatim' },
  ]);
});

test.each([['a network failure', vi.fn(async () => { throw new TypeError('offline'); })], ['a server error', reply({}, 503)]])('%s gives no results', async (_, fetchFn) => {
  vi.stubGlobal('fetch', fetchFn);
  expect(await run('x')).toEqual([]);
});

test('calls are at least a second apart', async () => {
  const times: number[] = [];
  vi.stubGlobal('fetch', vi.fn(async () => { times.push(Date.now()); return new Response('[]'); }));
  const all = Promise.all(['a', 'b', 'c'].map((q) => searchNominatim(q)));
  await vi.runAllTimersAsync();
  await all;
  expect(times[1] - times[0]).toBeGreaterThanOrEqual(1000);
  expect(times[2] - times[1]).toBeGreaterThanOrEqual(1000);
});
