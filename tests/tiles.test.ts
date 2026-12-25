import { existsSync, readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import { createTileReader } from '../src/tiles.ts';

// Reads the real land file, which npm run setup makes. Skipped until then.
const made = existsSync('public/data/land.pmtiles');
const file = made ? readFileSync('public/data/land.pmtiles') : Buffer.alloc(0);
afterEach(() => vi.unstubAllGlobals());

/** A server with the real land file. answer() may return another status or ETag for some of the reads. */
function open(answer: (offset: number, read: number) => { status?: number; etag?: string } | void) {
  let reads = 0;
  const server = vi.fn(async (_: string, { headers }: { headers: Headers; cache?: RequestCache }) => {
    const [from, to] = /(\d+)-(\d+)/.exec(headers.get('range')!)!.slice(1).map(Number);
    const { status = 206, etag = '"new"' } = answer(from, reads++) ?? {};
    return new Response(status === 206 ? new Uint8Array(file.subarray(from, to + 1)) : null, { status, headers: { etag } });
  });
  vi.stubGlobal('fetch', server);
  const read = createTileReader([0, 0]);
  return { server, tile: (abort = new AbortController()) => read({ url: 'pmtiles://land.pmtiles/8/44/99', type: 'arrayBuffer' }, abort) };
}
const size = (answer: { data: unknown }) => (answer.data as Uint8Array).length;

test.skipIf(!made)('a tile is read again when the server fails once, whichever piece it was', async () => {
  for (const failing of [0, 1, 2]) { // the header, a directory, the tile itself
    const { tile, server } = open((_, read) => (read === failing ? { status: 503 } : undefined));
    expect(size(await tile())).toBeGreaterThan(100);
    expect(server.mock.calls.length).toBeGreaterThan(3);
    // What failed may be a damaged copy in the browser's cache.
    expect(server.mock.calls.map(([, { cache }]) => cache)).toEqual([...Array(failing + 1).fill(undefined), 'reload', 'reload', 'reload']);
  }
});

test.skipIf(!made)('a deploy that is only half out, so that the pieces do not match, is tried again', async () => {
  const { tile } = open((offset, read) => (offset > 0 && read < 5 ? { etag: '"old"' } : undefined));
  expect(size(await tile())).toBeGreaterThan(100);
});

test.skipIf(!made)('after giving up, the next tile starts afresh instead of failing for good', async () => {
  let down = true;
  const { tile } = open((offset) => (down && offset > 0 ? { status: 503 } : undefined));
  await expect(tile()).rejects.toThrow('503');
  down = false;
  expect(size(await tile())).toBeGreaterThan(100);
});

test.skipIf(!made)('a tile that is no longer wanted is not read again', async () => {
  const abort = new AbortController();
  const { tile, server } = open((offset) => { if (offset > 0) { abort.abort(); return { status: 503 }; } });
  await expect(tile(abort)).rejects.toThrow();
  expect(server).toHaveBeenCalledTimes(2); // the header and the directory
});
