import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { checkLive } from '../scripts/check-live.ts';

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const SITE: Record<string, string> = { './': 'page', './data/land.pmtiles': 'x'.repeat(20000) };
const worker = `const FILES = ${JSON.stringify(Object.fromEntries(Object.entries(SITE).map(([path, text]) => [path, sha(text)])))};`;

/** A server that answers like GitHub Pages; empty(path, n) says whether the n-th request for a path comes back empty. */
function server(empty: (path: string, n: number) => boolean = () => false) {
  const seen: Record<string, number> = {};
  return (async (url: URL, init: RequestInit) => {
    const path = `./${url.pathname.slice(1)}`;
    const n = (seen[path] = (seen[path] ?? 0) + 1);
    if (path === './sw.js') return new Response(worker);
    if (empty(path, n)) return new Response('');
    const range = (init.headers as Record<string, string>).Range;
    return range ? new Response(SITE[path].slice(0, 16384), { status: 206 }) : new Response(SITE[path]);
  }) as unknown as typeof fetch;
}

test('a whole site passes, with the first piece of each .pmtiles file asked for too', async () => {
  expect(await checkLive('https://x.test/', 3, 0, server())).toEqual([]);
});

test('names the file and the round when one answer in several is empty', async () => {
  expect(await checkLive('https://x.test/', 3, 0, server((path, n) => path === './' && n === 2)))
    .toEqual(['round 2: ./: HTTP 200, 0 bytes, not the file of this version']);
});

test('a .pmtiles file whose piece arrives empty fails, even when the whole file is right', async () => {
  expect(await checkLive('https://x.test/', 1, 0, server((path, n) => path.endsWith('.pmtiles') && n === 2)))
    .toEqual(['round 1: ./data/land.pmtiles: its first 16384 bytes came as HTTP 200, 0 bytes']);
});
