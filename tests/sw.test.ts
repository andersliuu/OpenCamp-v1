import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

/** Runs the service worker with a stand-in for the browser's cache. */
const sha = (text: string) => createHash('sha256').update(text).digest('hex');

function worker(stored: Record<string, string>, names = ['opencamp-v2'], active = false) {
  const on: Record<string, (e: any) => void> = {};
  const cache = { match: async (url: string) => (stored[url] === undefined ? undefined : new Response(stored[url])), put: vi.fn(async () => {}) };
  const caches = { open: async () => cache, keys: async () => names, delete: vi.fn(async () => true) };
  const self = { addEventListener: (type: string, f: (e: any) => void) => (on[type] = f), skipWaiting: vi.fn(), registration: { active: active ? {} : null }, clients: { claim: vi.fn() } };
  const fetch = vi.fn(async (_: unknown, __?: RequestInit) => new Response('network'));
  const code = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', 'v2').replace('__FILES__', JSON.stringify({ './': sha('network'), './a.pmtiles': sha('network') }));
  new Function('self', 'caches', 'fetch', 'location', code)(self, caches, fetch, { origin: 'https://x.test' });
  const get = async (url: string, headers = {}, mode = 'cors') => {
    let answer: Promise<Response> | undefined;
    on.fetch({ request: { url, method: 'GET', mode, headers: new Headers(headers) }, respondWith: (r: Promise<Response>) => (answer = r) });
    return answer && (await answer);
  };
  const install = () => new Promise((resolve, reject) => on.install({ waitUntil: (p: Promise<unknown>) => p.then(resolve, reject) }));
  return { self, on, cache, caches, fetch, get, install };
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

test.each([['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=7-', '789', 'bytes 7-9/10'], ['bytes=8-99', '89', 'bytes 8-9/10']])('serves the piece %s of a saved file', async (range, text, header) => {
  const res = (await worker({ 'https://x.test/a.pmtiles': '0123456789' }).get('https://x.test/a.pmtiles', { range }))!;
  expect([res.status, await res.text(), res.headers.get('content-range')]).toEqual([206, text, header]);
});

test('a new version drops the old caches and nobody else\'s', async () => {
  const { on, caches } = worker({}, ['opencamp-v1', 'opencamp-v2', 'other-app']);
  let done: Promise<unknown>;
  on.activate({ waitUntil: (p: Promise<unknown>) => (done = p) });
  await done!;
  expect(caches.delete.mock.calls).toEqual([['opencamp-v1']]);
});

test('saves every file straight from the server, and refuses one from another version', async () => {
  const { cache, fetch, install } = worker({});
  await install();
  // The browser's own cache can hold the last version's page, the same size as the new one.
  expect(fetch.mock.calls).toEqual([['./', { cache: 'reload' }], ['./a.pmtiles', { cache: 'reload' }]]);
  expect(cache.put).toHaveBeenCalledTimes(2);
  fetch.mockResolvedValueOnce(new Response('oldpage'));
  await expect(install()).rejects.toThrow('./: HTTP 200, not the file of this version');
});

test('the first version starts at once; an update waits until the app is closed', async () => {
  const first = worker({});
  await first.install();
  expect(first.self.skipWaiting).toHaveBeenCalled();
  const update = worker({}, undefined, true);
  await update.install();
  expect(update.self.skipWaiting).not.toHaveBeenCalled();
});
