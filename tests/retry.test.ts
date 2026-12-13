import { afterEach, expect, test, vi } from 'vitest';
import { fetchRetrying, loadData } from '../src/retry.ts';

afterEach(() => vi.unstubAllGlobals());
const { signal } = new AbortController();
const stub = (...answers: (Response | Error)[]) => {
  const fetchFn = vi.fn(async (_url: string, _init?: RequestInit) => { const a = answers.shift()!; if (a instanceof Error) throw a; return a; });
  vi.stubGlobal('fetch', fetchFn);
  return fetchFn;
};

test('a busy server gets another try', async () => {
  const fetchFn = stub(new TypeError('Failed to fetch'), new Response('', { status: 502 }), new Response('tile'));
  expect(new TextDecoder().decode(await fetchRetrying('u', signal, [0, 0]))).toBe('tile');
  expect(fetchFn).toHaveBeenCalledTimes(3);
});

test('gives up after the last try', async () => {
  const fetchFn = stub(new TypeError('a'), new TypeError('b'));
  await expect(fetchRetrying('u', signal, [0])).rejects.toThrow('b');
  expect(fetchFn).toHaveBeenCalledTimes(2);
});

test('a cancelled tile is not tried again', async () => {
  const fetchFn = stub(new Error('aborted'));
  await expect(fetchRetrying('u', AbortSignal.abort(), [0, 0])).rejects.toThrow();
  expect(fetchFn).toHaveBeenCalledOnce();
});

test('a data file that arrives cut off is read again, past the copy the browser kept', async () => {
  const fetchFn = stub(new Response(''), new Response('{"a":1'), new Response('{"a":1}'));
  expect(await loadData('x.json', 'low', [0, 0])).toEqual({ a: 1 });
  expect(fetchFn.mock.calls.map(([url, init]) => [url, init!.cache])).toEqual([['data/x.json', 'default'], ['data/x.json', 'reload'], ['data/x.json', 'reload']]);
});
