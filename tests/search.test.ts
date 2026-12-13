import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const gazetteer = { kinds: ['Populated Place'], counties: ['Inyo'], places: [['Lone Pine', 0, 0, -118.0629, 36.606]] };
const online = [
  { name: 'Lone Pine', display_name: 'Lone Pine, Inyo County', lat: '36.6065', lon: '-118.0632' },
  { name: 'Lone Pine Film Museum', display_name: 'Lone Pine Film Museum, Lone Pine', lat: '36.6000', lon: '-118.0600' },
];
let search: typeof import('../src/search/search.ts').search;
let fetchFn: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  vi.resetModules();
  fetchFn = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('gazetteer') ? gazetteer : online)));
  vi.stubGlobal('fetch', fetchFn);
  ({ search } = await import('../src/search/search.ts'));
});
afterEach(() => vi.unstubAllGlobals());

test('coordinates are the only result, and nothing is fetched', async () => {
  expect(await search('36.6066, -118.1090', { online: true })).toEqual([expect.objectContaining({ lngLat: [-118.109, 36.6066], source: 'coords' })]);
  expect(fetchFn).not.toHaveBeenCalled();
});

test('coordinates outside California reject with the message', async () => {
  await expect(search('40.7, -74.0', { online: true })).rejects.toThrow(/California/);
});

test('offline search uses only the gazetteer', async () => {
  expect((await search('lone pine', { online: false })).map((r) => r.source)).toEqual(['gazetteer']);
  expect(fetchFn).toHaveBeenCalledTimes(1);
});

test('online search adds Nominatim results, leaving out the same place', async () => {
  expect((await search('lone pine', { online: true })).map((r) => `${r.source}: ${r.label}`)).toEqual(['gazetteer: Lone Pine', 'nominatim: Lone Pine Film Museum']);
});

test('a gazetteer that failed to load is tried again on the next search', async () => {
  vi.useFakeTimers();
  for (let i = 0; i < 3; i++) fetchFn.mockImplementationOnce(async () => { throw new TypeError('gone'); });
  const failed = expect(search('lone pine', { online: false })).rejects.toThrow('Could not load the place names');
  await vi.runAllTimersAsync();
  await failed;
  vi.useRealTimers();
  expect(await search('lone pine', { online: false })).toHaveLength(1);
});

test('an empty query finds nothing', async () => {
  expect(await search('  ', { online: true })).toEqual([]);
});
