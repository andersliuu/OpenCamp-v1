import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

/** Runs the service worker with a stand-in for the browser's cache. */
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

/** stored: what this version's cache holds. old: the caches of earlier versions, by name. */
function worker(stored: Record<string, string>, old: Record<string, Record<string, string>> = {}, active = false) {
  const on: Record<string, (e: any) => void> = {};
  const box = (files: Record<string, string>) => ({
    match: async (url: string) => (files[url] === undefined ? undefined : new Response(files[url])),
    put: vi.fn(async (url: string, res: Response) => { files[url] = await res.text(); }),
  });
  const all: Record<string, ReturnType<typeof box>> = { 'opencamp-v2': box(stored), ...Object.fromEntries(Object.entries(old).map(([name, files]) => [name, box(files)])) };
  const cache = all['opencamp-v2'];
  const caches = { open: async (name: string) => all[name], keys: async () => Object.keys(all), delete: vi.fn(async () => true) };
  const self = { addEventListener: (type: string, f: (e: any) => void) => (on[type] = f), skipWaiting: vi.fn(), registration: { active: active ? {} : null }, clients: { claim: vi.fn() } };
  const fetch = vi.fn(async (_: unknown, __?: RequestInit) => new Response('network'));
  const code = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', 'v2').replace('__FILES__', JSON.stringify({ './': sha('network'), './a.pmtiles': sha('network') }));
  // The waits between tries pass at once.
  new Function('self', 'caches', 'fetch', 'location', 'setTimeout', code)(self, caches, fetch, { origin: 'https://x.test' }, (f: () => void) => f());
  const get = async (url: string, headers = {}, mode = 'cors') => {
    let answer: Promise<Response> | undefined;
    on.fetch({ request: { url, method: 'GET', mode, headers: new Headers(headers) }, respondWith: (r: Promise<Response>) => (answer = r) });
    return answer && (await answer);
  };
  const install = () => new Promise((resolve, reject) => on.install({ waitUntil: (p: Promise<unknown>) => p.then(resolve, reject) }));
  return { self, on, cache, caches, fetch, get, install, stored };
}

test('answers from the cache, opens the app for any address, and goes online only for what it lacks', async () => {
  const { get, fetch } = worker({ './': 'app', 'https://x.test/a.js': 'script' });
  expect(await (await get('https://x.test/a.js'))!.text()).toBe('script');
  expect(await (await get('https://x.test/', {}, 'navigate'))!.text()).toBe('app');
  expect(fetch).not.toHaveBeenCalled();
  expect(await (await get('https://x.test/new.js'))!.text()).toBe('network');
});

test('leaves other sites alone', async () => {
  expect(await worker({}).get('https://tiles.test/1.png')).toBeUndefined();
});

test('leaves the Nevada edition alone, which would otherwise open as this map', async () => {
  for (const path of ['nevada', 'nevada/']) expect(await worker({ './': 'app' }).get(`https://x.test/${path}`, {}, 'navigate')).toBeUndefined();
  expect(await worker({}).get('https://x.test/nevada/data/index.json')).toBeUndefined();
});

test.each([['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=8-99', '89', 'bytes 8-9/10']])('serves the piece %s of a saved file', async (range, text, header) => {
  const res = (await worker({ 'https://x.test/a.pmtiles': '0123456789' }).get('https://x.test/a.pmtiles', { range }))!;
  expect([res.status, await res.text(), res.headers.get('content-range')]).toEqual([206, text, header]);
});

test('a new version drops the old caches and nobody else\'s', async () => {
  const { on, caches } = worker({}, { 'opencamp-v1': {}, 'other-app': {} });
  let done: Promise<unknown>;
  on.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
  await done!;
  expect(caches.delete.mock.calls).toEqual([['opencamp-v1']]);
});

test('saves every file straight from the server', async () => {
  const { cache, fetch, install } = worker({});
  await install();
  // The browser's own cache can hold the last version's page, the same size as the new one.
  expect(fetch.mock.calls).toEqual([['./', { cache: 'reload' }], ['./a.pmtiles', { cache: 'reload' }]]);
  expect(cache.put).toHaveBeenCalledTimes(2);
});

test('a file that arrives empty is asked for again, and the update goes through', async () => {
  const { fetch, install, stored } = worker({});
  fetch.mockResolvedValueOnce(new Response('')).mockRejectedValueOnce(new TypeError('cut off'));
  await install();
  expect(stored).toEqual({ './': 'network', './a.pmtiles': 'network' });
});

test('a broken update keeps the files that were right, and the next try fetches only the rest', async () => {
  const { fetch, install, stored, self } = worker({});
  fetch.mockImplementation(async (path) => new Response(path === './' ? 'network' : ''));
  await expect(install()).rejects.toThrow('Not the files of this version: ./a.pmtiles');
  expect(stored).toEqual({ './': 'network' });
  expect(self.skipWaiting).not.toHaveBeenCalled(); // never a mix of versions
  fetch.mockClear().mockImplementation(async () => new Response('network'));
  await install();
  expect(fetch.mock.calls).toEqual([['./a.pmtiles', { cache: 'reload' }]]);
  expect(self.skipWaiting).toHaveBeenCalled();
});

test('a file the last version already had is copied, not downloaded; a changed one is downloaded', async () => {
  const { fetch, install, stored } = worker({}, { 'opencamp-v1': { './': 'old page', './a.pmtiles': 'network' } });
  await install();
  expect(fetch.mock.calls).toEqual([['./', { cache: 'reload' }]]);
  expect(stored).toEqual({ './': 'network', './a.pmtiles': 'network' });
});

test('the first version starts at once; an update waits for the Reload button', async () => {
  const first = worker({});
  await first.install();
  expect(first.self.skipWaiting).toHaveBeenCalled();
  const update = worker({}, {}, true);
  await update.install();
  expect(update.self.skipWaiting).not.toHaveBeenCalled();
  update.on.message({ data: 'update' });
  expect(update.self.skipWaiting).toHaveBeenCalled();
});
