// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { beforeAll, expect, test, vi } from 'vitest';
import { pixelAt } from '../src/geo/cell.ts';
import { pack } from '../src/geo/packed.ts';

// The page as src/main.ts puts it together, on the small test map: the parts have tests of their own, and these are for what connects them.
const { canvas } = vi.hoisted(() => ({ canvas: document.createElement('canvas') }));
vi.mock('../src/map.ts', async (original) => ({
  ...Object.fromEntries(Object.keys(await original<object>()).map((name) => [name, vi.fn()])),
  showLand: async () => {},
  surface: () => canvas,
}));
vi.mock('maplibre-gl', () => ({ setWorkerUrl() {}, addProtocol() {} }));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }));

const files: Record<string, unknown> = {
  'data/index.json': pack(JSON.parse(readFileSync('tests/fixtures/mini-index.json', 'utf8'))),
  'data/manifest.json': { builtAt: '2026-12-11T18:00:00.000Z', dates: {} },
  'data/services.json': null, 'data/normals.json': [], 'data/crags.json': null,
};

// One carrier, and no signal anywhere near the test map.
const [w, n] = pixelAt([-117.1, 36.1]).map(Math.floor);
const coverage = gzipSync(Buffer.concat([Buffer.from(`${JSON.stringify({ format: 1, x: w, y: n, w: 60, h: 60, carriers: ['Verizon'], asOf: '2026-06-30' })}\n`), Buffer.alloc(3600)]));

beforeAll(async () => {
  document.body.innerHTML = new DOMParser().parseFromString(readFileSync('index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  vi.stubGlobal('fetch', async (url: string) => (url === 'data/cell.bin' ? new Response(new Uint8Array(coverage)) : url in files ? Response.json(files[url]) : Promise.reject(new Error('offline'))));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  location.hash = '#36.00400,-116.98500';
  await import('../src/main.ts');
});

/** Types coordinates in the search field and presses Enter. */
async function searchFor(coords: string) {
  const input = document.querySelector<HTMLInputElement>('#search input')!;
  input.focus();
  input.value = coords;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await vi.waitFor(() => expect(document.querySelector('#panel .number')!.textContent).toBe(coords));
}

test('a place opened from a link has its cell signal, though both load at once', async () => {
  await vi.waitFor(() => expect(document.querySelector('#panel .lead .signal')?.textContent).toBe('Cell signal reported: none from any carrier'));
  expect(document.querySelector<HTMLElement>('#chip-cell')!.hidden).toBe(false);
});

test('after a search the keyboard is on the answer', async () => {
  await searchFor('36.00400, -116.98500');
  await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('#panel h2')));
  expect(document.activeElement!.textContent).toBe('Open to camping');
});

test('the answer says what day the land data on this page is from', async () => {
  await searchFor('36.00500, -116.98500');
  expect(document.querySelector('#view-overview footer')!.textContent).toMatch(/^Land data from December 11, 2026\. /);
});
