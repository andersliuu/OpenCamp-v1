// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';
import { ABOVE_ROADS, CRAG_LAYERS, DARK, LAND_LAYERS, LAND_OPACITY, MAP_IMAGES, ROAD_NAMES, SAVED_LAYERS, SIGN_LAYERS } from '../src/style.ts';

type Layer = { id: string; paint?: Record<string, unknown>; layout?: Record<string, unknown> };
const OURS = [...LAND_LAYERS, ...ABOVE_ROADS, ...SAVED_LAYERS, ROAD_NAMES, ...CRAG_LAYERS, ...SIGN_LAYERS] as Layer[];
const BASE = ['background', 'topo', 'topo-saved', 'roads', 'roads-far', 'roads-near', 'nearest'];

test('every dark colour belongs to a layer that exists, and every dark pattern to an image', () => {
  const ids = [...BASE, ...OURS.map((l) => l.id)];
  expect(Object.keys(DARK).filter((id) => !ids.includes(id))).toEqual([]);
  const images = MAP_IMAGES.map(([id]) => id);
  for (const paint of Object.values(DARK)) if (paint['fill-pattern']) expect(images).toContain(paint['fill-pattern']);
});

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('highways, BLM routes, forest roads and dotted roads stand out 3 to 1 from open land, forest, bare ground and the rest', () => {
  const ground = [22, 22, 22]; // the topo map's white, turned inside out
  const over = (fill: string, opacity: number) => rgb(fill).map((v, i) => v * opacity + ground[i] * (1 - opacity));
  const find = (value: unknown): string[] => (typeof value === 'string' && value.startsWith('#') ? [value.slice(0, 7)] : Array.isArray(value) ? value.flatMap(find) : []);
  const lands = [ground, ...['open', 'zones'].flatMap((id) => find(DARK[id]['fill-color'])).map((c) => over(c, LAND_OPACITY.topo)), over(DARK.parks['fill-color'] as string, DARK.parks['fill-opacity'] as number), over(DARK['military-fill']['fill-color'] as string, 0.4), over('#3a86c8', 0.45)]; // the last is other public land
  const highway = find(DARK['saved-roads']['line-color'])[0];
  const [r, g, b] = rgb(highway);
  expect(r).toBeGreaterThan(2 * Math.max(g, b)); // red, not pink
  for (const line of [highway, ...['blm-roads', 'forest-roads', 'forest-roads-far'].flatMap((id) => find(DARK[id]['line-color']))]) for (const land of lands) expect(contrast(rgb(line), land), `${line} on ${land}`).toBeGreaterThanOrEqual(3);
});

// A map that only remembers what it was told.
const layers = new Map<string, Layer>();
const order: string[] = []; // bottom to top
const filters = new Map<string, unknown>();
const zooms = new Map<string, number>();
const sources = new Map<string, unknown>();
vi.mock('maplibre-gl', () => {
  class Fake {
    handlers: Record<string, ((e: unknown) => void)[]> = {};
    constructor({ style }: { style: { layers: Layer[]; sources: object } }) { for (const l of style.layers) this.addLayer(l); for (const [id, s] of Object.entries(style.sources)) sources.set(id, s); }
    addLayer(l: Layer, before?: string) { order.splice(before ? order.indexOf(before) : order.length, 0, l.id); layers.set(l.id, { id: l.id, paint: { ...l.paint }, layout: { ...l.layout } }); }
    getLayer(id: string) { return layers.get(id); }
    getPaintProperty(id: string, key: string) { return layers.get(id)!.paint![key]; }
    setPaintProperty(id: string, key: string, value: unknown) { layers.get(id)!.paint![key] = value; }
    setLayoutProperty(id: string, key: string, value: unknown) { layers.get(id)!.layout![key] = value; }
    setFilter(id: string, filter: unknown) { filters.set(id, filter); }
    setLayerZoomRange(id: string, min: number) { zooms.set(id, min); }
    async once() { return {}; }
    on(type: string, tell: (e: unknown) => void) { (this.handlers[type] ??= []).push(tell); }
    addSource() {} addControl() {} addImage() {} getCanvas() { return document.createElement('canvas'); }
  }
  class Control {}
  return { MapLibreMap: Fake, addProtocol() {}, setWorkerUrl() {}, GeolocateControl: Control, Marker: Control, NavigationControl: Control, ScaleControl: Control };
});
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }));
vi.mock('../src/tiles.ts', () => ({ createTileReader: () => async () => ({ data: null }) }));

beforeEach(() => {
  vi.resetModules();
  layers.clear();
  order.length = 0;
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  HTMLImageElement.prototype.decode = async () => {};
});

test('the map follows the theme switch and comes back as it was; photographs stay light; highways are ours on the dark map only', async () => {
  const { createMap, showLand, setBaseMap } = await import('../src/map.ts');
  const { setTheme } = await import('../src/theme.ts');
  setTheme('light');
  const map = createMap(document.createElement('div')) as unknown as { handlers: Record<string, ((e: unknown) => void)[]> };
  await showLand();
  const was = structuredClone([...layers.values()]);
  const shown = (id: string) => layers.get(id)!.layout!.visibility !== 'none';
  expect(shown('saved-roads')).toBe(false);

  setTheme('dark');
  expect(layers.get('background')!.paint!['background-color']).toBe(DARK.background['background-color']);
  for (const [id, paint] of Object.entries(DARK)) expect(layers.get(id)!.paint, id).toMatchObject(paint);
  expect(shown('saved-roads') && shown('highways')).toBe(true);
  expect(['road-names', 'forest-road-names', 'blm-route-names'].every(shown)).toBe(true);
  expect(filters.get('saved-roads')).toBeTruthy();

  // Every road lies over the land colours and is drawn bright.
  const top = Math.max(...['zones', 'check', 'no', 'nca', 'military', 'parks', 'land-outline'].map((id) => order.indexOf(id)));
  for (const id of ['roads-far', 'roads', 'roads-near', 'saved-roads', 'highways', 'forest-roads', 'blm-roads']) expect(order.indexOf(id), id).toBeGreaterThan(top);
  for (const id of ['roads-far', 'roads', 'roads-near']) expect([shown(id), layers.get(id)!.paint]).toMatchObject([true, { 'raster-brightness-min': 1, 'raster-brightness-max': 0.8 }]);

  setBaseMap('imagery');
  expect(layers.get('roads')!.paint!['raster-brightness-min']).toBe(1); // over photographs too
  expect(layers.get('blm-roads')!.paint!['line-color']).toBe(was.find((l) => l.id === 'blm-roads')!.paint!['line-color']);
  expect(shown('saved-roads')).toBe(false);
  expect(document.documentElement.dataset.map).toBe('light'); // so the key matches the photographs' colours
  setBaseMap('topo');
  expect(document.documentElement.dataset.map).toBe('dark');
  expect(shown('saved-roads')).toBe(true);

  setTheme('light');
  expect([...layers.values()].map((l) => l.paint)).toEqual(was.map((l) => l.paint));
  expect(shown('saved-roads')).toBe(false);
  expect(map).toBeTruthy();
});

test('Camp and climb shows crags from the farthest zoom, without those far from open land, and gives the usual view back', async () => {
  const { createMap, showLand, setCampAndClimb } = await import('../src/map.ts');
  createMap(document.createElement('div'));
  setCampAndClimb(true); // before the layers are in: nothing to do, and no error
  await showLand();
  const usual = Object.fromEntries((CRAG_LAYERS as unknown as { id: string; minzoom: number; filter: unknown }[]).map((l) => [l.id, l]));
  expect([usual['crags-small'].minzoom, usual['crags-big'].minzoom]).toEqual([10, 7]);
  expect(usual['crags-big'].filter).toEqual(['all', ['!', ['>', ['get', 'n'], 1]], ['>', ['get', 'routes'], 15]]);
  // Several crags on one point: one mark with their number, under the same rules of zoom.
  expect([usual['crag-stacks-small'].minzoom, usual['crag-stacks-big'].minzoom]).toEqual([10, 7]);
  expect(usual['crag-stacks-big'].filter).toEqual(['all', ['>', ['get', 'n'], 1], ['>', ['get', 'routes'], 15]]);
  setCampAndClimb(true);
  for (const id of ['crags-small', 'crags-big', 'crag-stacks-small', 'crag-stacks-big']) {
    expect(zooms.get(id)).toBe(0);
    expect(filters.get(id)).toEqual(['all', usual[id].filter, ['!=', ['get', 'camp'], 'far']]);
  }
  setCampAndClimb(false);
  for (const id of Object.keys(usual)) expect([zooms.get(id), filters.get(id)]).toEqual([usual[id].minzoom, usual[id].filter]);
});

test('other public land leaves private land clear, and asks for none of the land the map colours itself, nor tribal land', async () => {
  const { createMap } = await import('../src/map.ts');
  createMap(document.createElement('div'));
  const [url] = (sources.get('other') as { tiles: string[] }).tiles;
  expect(url).toContain('without_PriUnk');
  const asked = JSON.parse(new URL(url.replace('retry://', '')).searchParams.get('dynamicLayers')!) as { id: number }[];
  expect(asked.map((l) => l.id)).toEqual([24, 25, 27, 28, 29]);
});

test('no road is drawn over a campground, a trailhead or its name', async () => {
  const map = await import('../src/map.ts');
  map.createMap(document.createElement('div'));
  await map.showLand();
  const lines = order.filter((id) => /road|highway/.test(id) && !/names/.test(id));
  expect(lines.length).toBeGreaterThan(8);
  for (const mark of ['recsites', 'campgrounds', 'recsite-names']) for (const line of lines) expect(order.indexOf(mark), `${mark} over ${line}`).toBeGreaterThan(order.indexOf(line));
});
