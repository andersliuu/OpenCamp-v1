// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { FORECAST_URL, keepForecast } from '../src/forecast.ts';
import { pack } from './forecastFile.ts';

const HOUR = 3_600_000, NOW = Date.parse('2026-12-22T14:30Z');
const OLD = pack('2026-12-22T00:00Z'), NEW = pack('2026-12-22T12:00Z');
let saved: Map<string, Uint8Array>, server: () => Response | Promise<Response>;
const heard: [string, EventListener][] = [];
const get = vi.fn(async (_: string, __?: RequestInit) => server());

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const listen = globalThis.addEventListener;
  vi.spyOn(globalThis, 'addEventListener').mockImplementation(((type: string, f: EventListener) => { heard.push([type, f]); listen(type, f); }) as typeof listen);
  localStorage.clear();
  saved = new Map();
  get.mockClear();
  server = () => new Response(NEW);
  const cache = { match: async (key: string) => (saved.has(key) ? new Response(saved.get(key) as Uint8Array<ArrayBuffer>) : undefined), put: async (key: string, r: Response) => { saved.set(key, new Uint8Array(await r.arrayBuffer())); } };
  vi.stubGlobal('caches', { open: async (name: string) => { expect(name).not.toMatch(/^opencamp-/); return cache; } }); // sw.js deletes those at each update
  vi.stubGlobal('fetch', get);
});
afterEach(() => {
  for (const [type, f] of heard.splice(0)) removeEventListener(type, f); // each test starts a page of its own
  vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const KEY = './hrrr.bin.gz';
const start = async () => { const f = keepForecast(Promise.resolve()); await f.ready; await new Promise((r) => setTimeout(r, 20)); return f; };
const run = (f: { current: () => { run: number } | null }) => f.current() && new Date(f.current()!.run).toISOString().slice(8, 13);

test('waits for the land and the details, then downloads without headers of its own, and keeps the file', async () => {
  let done = () => {};
  const f = keepForecast(new Promise<void>((resolve) => { done = resolve; }));
  await new Promise((r) => setTimeout(r, 20));
  expect(get).not.toHaveBeenCalled();
  done();
  await f.ready;
  expect(run(f)).toBe('22T12');
  expect(get.mock.calls[0][0]).toBe(FORECAST_URL);
  expect(get.mock.calls[0][1]!.headers).toBeUndefined();
  await vi.waitFor(() => expect(saved.get(KEY)).toEqual(NEW));
});

test('the saved one is there at once, a newer one replaces it and tells the page', async () => {
  saved.set(KEY, OLD);
  const f = keepForecast(Promise.resolve()), told = vi.fn();
  f.onNew(told);
  await f.ready;
  expect(run(f)).toBe('22T00');
  await vi.waitFor(() => expect(run(f)).toBe('22T12'));
  expect(told).toHaveBeenCalledTimes(2);
  await vi.waitFor(() => expect(saved.get(KEY)).toEqual(NEW));
});

test.each<[string, () => Response | Promise<Response>]>([
  ['missing', () => new Response('404: Not Found', { status: 404 })], ['cut short', () => new Response(NEW.slice(0, 300))], ['empty', () => new Response('')],
  ['damaged', () => { const bad = NEW.slice(); bad[250] ^= 0xff; return new Response(bad); }], ['from a newer format', () => new Response(pack('2026-12-22T12:00Z', { header: { format: 2 } }))],
  ['older', () => new Response(pack('2026-12-21T18:00Z'))], ['out of reach', () => Promise.reject(new TypeError('Failed to fetch'))],
])('a file that is %s never replaces the saved one, and without a saved one there is simply none', async (what, answer) => {
  server = answer;
  saved.set(KEY, OLD);
  expect(run(await start())).toBe('22T00');
  expect(saved.get(KEY)).toEqual(OLD);
  saved.clear();
  localStorage.clear();
  expect(run(await start())).toBe(what === 'older' ? '21T18' : null);
});

test('a saved copy that has gone bad is replaced', async () => {
  saved.set(KEY, OLD.slice(0, 100));
  expect(run(await start())).toBe('22T12');
});

test('asks at most once an hour, and not at all until a newer run can be there', async () => {
  saved.set(KEY, OLD);
  server = () => new Response(OLD);
  const f = await start();
  expect(get).toHaveBeenCalledTimes(1);
  dispatchEvent(new Event('online'));
  await start(); // opened again
  expect(get).toHaveBeenCalledTimes(1);
  vi.setSystemTime(NOW + HOUR + 1);
  server = () => new Response(NEW);
  dispatchEvent(new Event('online'));
  await vi.waitFor(() => expect(run(f)).toBe('22T12'));
  const asked = get.mock.calls.length;
  vi.setSystemTime(Date.parse('2026-12-22T19:00Z')); // 7 hours after the run: the next is not published yet
  dispatchEvent(new Event('online'));
  await new Promise((r) => setTimeout(r, 20));
  expect(get.mock.calls.length).toBe(asked);
});

test('coming back online after a failure asks again without waiting an hour', async () => {
  server = () => Promise.reject(new TypeError('Failed to fetch'));
  const f = await start();
  expect(f.current()).toBeNull();
  server = () => new Response(NEW);
  dispatchEvent(new Event('online'));
  await vi.waitFor(() => expect(run(f)).toBe('22T12'));
});
