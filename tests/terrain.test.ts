// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { elevation, usgs } from '../src/online.ts';
import { pixelAt, terrain } from '../src/terrain.ts';
import { createLiveInfo, formatHeight } from '../src/ui/liveInfo.ts';

const signal = new AbortController().signal, P: [number, number] = [-118.5, 36.1];
type Rgb = [number, number, number];
const colour = (metres: number): Rgb => { const n = Math.round((metres + 32768) * 256); return [n >> 16, (n >> 8) & 255, n & 255]; };

/** A tile server and a browser that can decode its pictures. at() gives the colour of a pixel; USGS says 1,234 ft unless told otherwise. */
function world(at: (x: number, y: number) => Rgb, { tile = () => new Response('png'), damaged = false, ground = () => Response.json({ value: '1234.4' }) }: { tile?: () => Response | Promise<Response>; damaged?: boolean; ground?: () => Response } = {}) {
  const asked = vi.fn(async (url: string) => (url.includes('elevation-tiles-prod') ? tile() : url.includes('epqs') ? ground() : Promise.reject(new TypeError('offline'))));
  const decode = vi.fn(async (_: Blob, _options: object) => { if (damaged) throw new DOMException('The source image could not be decoded.', 'InvalidStateError'); return { close() {} }; });
  vi.stubGlobal('fetch', asked);
  vi.stubGlobal('createImageBitmap', decode);
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() {
      let left = 0, top = 0;
      return { drawImage: (_: unknown, x: number, y: number) => { [left, top] = [-x, -y]; }, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: Uint8ClampedArray.from(Array.from({ length: w * h }, (_, i) => [...at(left + (i % w), top + Math.floor(i / w)), 255]).flat()) }) };
    }
  });
  return { asked, decode };
}
beforeEach(() => localStorage.clear());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test('the tile and pixel of a point, also at the edges of a tile', () => {
  expect(pixelAt([0, 0], 1)).toEqual({ tile: '1/1/1', x: 0, y: 0 });
  expect(pixelAt([-0.0001, 0.0001], 1)).toEqual({ tile: '1/0/0', x: 255, y: 255 });
  expect(pixelAt([-118.2923, 36.5785])).toMatchObject({ tile: '15/5616/12802' });
});

test('reads the height under the point, with the colours left alone', async () => {
  const { x, y } = pixelAt(P);
  const { decode, asked } = world((a, b) => colour(a === x && b === y ? 1000 : 1010));
  expect(await terrain(P, signal)).toBeCloseTo(1000 / 0.3048, 1);
  expect(asked.mock.calls[0][0]).toBe(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${pixelAt(P).tile}.png`);
  expect(decode.mock.calls[0][1]).toEqual({ colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
});

test('at the corners of a tile it still reads its own pixel, never one outside', async () => {
  for (const p of [[0.000001, -0.000001], [-0.000001, 0.000001]] as [number, number][]) {
    const { x, y } = pixelAt(p);
    world((a, b) => { if (a < 0 || b < 0 || a > 255 || b > 255) throw new Error(`outside: ${a}, ${b}`); return colour(a === x && b === y ? 50 : 60); });
    expect(await terrain(p, signal)).toBeCloseTo(50 / 0.3048, 1);
  }
});

test('Death Valley counts; no data, the sea floor and colours changed by the browser do not', async () => {
  world(() => colour(-86));
  expect(await terrain(P, signal)).toBeCloseTo(-282, 0);
  for (const at of [() => [0, 0, 0] as Rgb, () => colour(-900), (x: number) => { const [r, g, b] = colour(1000); return [r + (x % 2), g, b] as Rgb; }]) {
    world(at);
    expect(await terrain(P, signal)).toBeNull();
  }
});

test('USGS answers when the tile is missing, damaged, blank or late', async () => {
  const high = () => colour(1000);
  const cases = [[high, { tile: () => new Response('', { status: 404 }) }], [high, { damaged: true }], [() => [0, 0, 0] as Rgb, {}], [high, { tile: () => Promise.reject(new DOMException('late', 'TimeoutError')) }]] as const;
  for (const [i, [at, options]] of cases.entries()) {
    const { asked } = world(at, options);
    expect(await elevation([-118 - i / 10, 36], signal, [terrain, usgs])).toBe(1234);
    expect(asked).toHaveBeenCalledTimes(2);
  }
  world(high, { damaged: true, ground: () => new Response('', { status: 500 }) });
  expect(await elevation([-117, 36], signal, [terrain, usgs])).toBeNull();
});

test('a tile\'s answer is kept, USGS is not asked, and the panel shows it to 10 ft', async () => {
  const { asked } = world(() => colour(1000));
  const live = createLiveInfo(P, signal);
  await vi.waitFor(() => expect(live.textContent).toContain('Elevation 3,280 ft'));
  expect(asked.mock.calls.some(([url]) => url.includes('epqs'))).toBe(false);
  expect(JSON.parse(localStorage.getItem('elevations')!)).toEqual({ '36.1000,-118.5000': 3281 });
  expect([formatHeight(-4), formatHeight(-282), formatHeight(14494)]).toEqual(['0 ft', '-280 ft', '14,490 ft']);
});

test('without being told of the tiles, as in the import of saved places, only USGS is asked', async () => {
  const { asked } = world(() => colour(1000));
  expect(await elevation(P, signal)).toBe(1234);
  expect(asked.mock.calls.map(([url]) => new URL(url).host)).toEqual(['epqs.nationalmap.gov']);
});
