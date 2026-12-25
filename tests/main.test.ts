// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, expect, test, vi } from 'vitest';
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

beforeAll(async () => {
  document.body.innerHTML = new DOMParser().parseFromString(readFileSync('index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''), 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  vi.stubGlobal('fetch', async (url: string) => (url in files ? Response.json(files[url]) : Promise.reject(new Error('offline'))));
  vi.spyOn(console, 'error').mockImplementation(() => {});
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

test('after a search the keyboard is on the answer', async () => {
  await searchFor('36.00400, -116.98500');
  await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('#panel h2')));
  expect(document.activeElement!.textContent).toBe('Open to camping');
});

test('the answer says what day the land data on this page is from', async () => {
  await searchFor('36.00500, -116.98500');
  expect(document.querySelector('#view-overview footer')!.textContent).toMatch(/^Land data from December 11, 2026\. /);
});
