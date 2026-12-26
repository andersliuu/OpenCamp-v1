import { featureCollection, point } from '@turf/turf';
import type { Point } from 'geojson';
import { addProtocol, GeolocateControl, MapLibreMap, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type RasterTileSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { FilterSpecification, LngLatBoundsLike, PointLike } from 'maplibre-gl';
import { placeAt, scale, type CellCoverage, type RampName } from './geo/cell.ts';
import { cragMarks, type CragsFile } from './geo/crags.ts';
import type { ServicesFile } from './geo/services.ts';
import { fetchRetrying } from './retry.ts';
import { ABOVE_ROADS, CRAG_LAYERS, DARK, HIGHWAYS_ONLY, LAND_LAYERS, LAND_OPACITY, MAP_IMAGES, NEAR_CAMPING, NOT_OPEN, SAVED_LAYERS, SIGN_LAYERS, SPOT_LAYERS, type Sign } from './style.ts';
import { onTheme, shownTheme } from './theme.ts';
import { createTileReader } from './tiles.ts';
import type { LngLat, PlacedSpot } from './types.ts';
import { el } from './ui/el.ts';

setWorkerUrl(workerUrl);
addProtocol('retry', async ({ url }, { signal }) => ({ data: await fetchRetrying(url.replace('retry://', ''), signal) }));

export type BaseMap = 'topo' | 'imagery' | 'none';
const CALIFORNIA: LngLatBoundsLike = [[-124.48, 32.53], [-114.13, 42.01]];
const usgs = (service: string) => ({ type: 'raster' as const, tileSize: 256, maxzoom: 16, tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`] });
// Twice the pixels, for sharp lines on a Retina screen.
const drawn = (service: string, params: Record<string, string>) => ({ type: 'raster' as const, tileSize: 512, tiles: [`retry://${service}/export?bbox={bbox-epsg-3857}&${new URLSearchParams({ bboxSR: '3857', imageSR: '3857', size: '1024,1024', dpi: '192', format: 'png32', transparent: 'true', f: 'image', ...params })}`] });
const ROADS = 'show:8,9,29,30,31,32,33,35';
// Wildlife refuges, Reclamation, other federal, state and local land: what the map does not colour itself. All in one blue, as BLM's own colour for refuges looks like open BLM land.
const OTHER_LAND = JSON.stringify([24, 25, 27, 28, 29].map((id) => ({ id, source: { type: 'mapLayer', mapLayerId: id }, drawingInfo: { showLabels: false, renderer: { type: 'simple', symbol: { type: 'esriSFS', style: 'esriSFSSolid', color: [58, 134, 200, 255], outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [58, 134, 200, 255], width: 0.4 } } } } })));
/** The tiles that come from this site itself, and work offline. topo-saved and roads-saved stand in for the live map and roads when their servers do not answer. highways is roads-saved zoomed out, with far fewer points; it is not refreshed. */
const PACKED = ['land', 'forest-roads', 'blm-routes', 'topo-saved', 'roads-saved', 'highways'] as const;
/** The layers other servers draw. */
const LIVE = ['topo', 'imagery', 'other', 'roads', 'roads-far'] as const;
export type LiveLayer = (typeof LIVE)[number];
export type OnlineLayer = LiveLayer | (typeof PACKED)[number];
const packedUrl = (name: string) => `pmtiles://${new URL(`data/${name}.pmtiles`, location.href)}`;
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
// The USGS map's own strong greens compete with the land colours, so it is drawn at half its colour strength. Compared at zoom 6, 9, 12 and 14: names, contours and road numbers read the same.
const SATURATION = -0.5;

let map: MapLibreMap;
let styleReady: Promise<unknown>;
let pin: Marker | null = null;

export function createMap(box: HTMLElement): MapLibreMap {
  map = new MapLibreMap({
    container: box,
    bounds: CALIFORNIA,
    // iPhones have three pixels to the point. Two look the same here, and take a third less time to paint while the map moves.
    pixelRatio: Math.min(devicePixelRatio, 2),
    attributionControl: { customAttribution: 'Map: USGS The National Map. Land: BLM, USFS. Weather: NOAA HRRR, NWS. Cell coverage: FCC. Climbing: <a href="https://openbeta.io" target="_blank" rel="noopener">OpenBeta</a>. <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Elevation: USGS, NOAA</a>. <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>' },
    style: {
      version: 8,
      sources: {
        topo: usgs('USGSTopo'),
        imagery: usgs('USGSImageryOnly'),
        other: drawn('https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_without_PriUnk/MapServer', { dynamicLayers: OTHER_LAND }),
        // Road lines only: the topo map already has their names.
        roads: drawn('https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer', { layers: ROADS }),
        // At 96 dpi the lines are half as thick.
        'roads-far': drawn('https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer', { layers: ROADS, dpi: '96' }),
        nearest: { type: 'geojson', data: EMPTY },
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#eef0ec' } },
        { id: 'topo', type: 'raster', source: 'topo', paint: { 'raster-saturation': SATURATION } },
        { id: 'imagery', type: 'raster', source: 'imagery', layout: { visibility: 'none' } },
        { id: 'other', type: 'raster', source: 'other', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.45 } },
        // Zoomed out, the topo map's own roads are enough; the other base maps have none.
        { id: 'roads-far', type: 'raster', source: 'roads-far', maxzoom: 9, layout: { visibility: 'none' } },
        { id: 'roads', type: 'raster', source: 'roads', minzoom: 9 },
        { id: 'nearest', type: 'line', source: 'nearest', paint: { 'line-color': '#111', 'line-width': 3, 'line-dasharray': [2, 1.5] } },
      ],
    },
  });
  styleReady = map.once('style.load').then(showBase);
  // Bottom right, each new one on top of the last: the credits, the scale beside them, north, zoom. My location is apart, as phones have it higher up.
  map.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-right');
  map.addControl(new NavigationControl({ visualizePitch: false, showZoom: false }), 'bottom-right');
  map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
  map.addControl(new GeolocateControl({ trackUserLocation: true }), 'top-right');
  // On a phone the credits open over the map. They fold away after five seconds or the first touch; their button brings them back.
  const fold = () => box.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  setTimeout(fold, 5000);
  box.addEventListener('pointerdown', fold, { once: true });
  return map;
}

/** Draws the land and, empty for now, the saved spots. Throws if the land cannot be read. */
export async function showLand(): Promise<void> {
  await styleReady; // not 'load', which waits for every tile of the slowest server
  const readTile = createTileReader();
  addProtocol('pmtiles', readTile);
  for (const name of PACKED) map.addSource(name, name === 'topo-saved' ? { type: 'raster', tileSize: 256, url: packedUrl('topo') } : { type: 'vector', url: packedUrl(name.replace('-saved', '')) });
  // Under the live map, so it shows through wherever a live tile is missing. Past its last zoom level it is stretched.
  map.addLayer({ id: 'topo-saved', type: 'raster', source: 'topo-saved', paint: { 'raster-saturation': SATURATION } }, 'topo');
  const land = readTile({ url: packedUrl('land'), type: 'json' }, new AbortController());
  await Promise.all([land, addImages()]);
  for (const layer of LAND_LAYERS) map.addLayer(layer, 'roads-far'); // roads stay on top
  for (const layer of ABOVE_ROADS) map.addLayer(layer, 'nearest');
  // Town names go in last, on top: where names collide, the topmost layer wins, and a town matters more than the gas station in it.
  for (const layer of SAVED_LAYERS) if (layer.id !== 'saved-places') map.addLayer(layer, 'blm-roads-case');
  // Under the signs: where they would overlap, water and gas matter more than a crag.
  map.addSource('crags', { type: 'geojson', data: EMPTY });
  for (const layer of CRAG_LAYERS) map.addLayer(layer);
  map.addSource('services', { type: 'geojson', data: EMPTY });
  for (const layer of SIGN_LAYERS) map.addLayer(layer);
  map.addSource('spots', { type: 'geojson', cluster: true, clusterMaxZoom: 7, clusterRadius: 36, data: EMPTY });
  for (const layer of SPOT_LAYERS) map.addLayer(layer);
  map.addLayer(SAVED_LAYERS.find((layer) => layer.id === 'saved-places')!);
  map.on('mouseenter', ['spots', 'spot-clusters', ...CRAGS], () => (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', ['spots', 'spot-clusters', ...CRAGS], () => (map.getCanvas().style.cursor = ''));
  showBase();
  onTheme(showBase);
}

async function addImages(): Promise<void> {
  await Promise.all(MAP_IMAGES.map(async ([id, src]) => {
    const image = Object.assign(new Image(), { src });
    await image.decode();
    map.addImage(id, image, { pixelRatio: 2 });
  }));
}

/** Draws water and services. A tap and a water point get the same sign. */
export function showServices(services: ServicesFile): void {
  map.getSource<GeoJSONSource>('services')!.setData(featureCollection(Object.entries(services).flatMap(([kind, places]) =>
    places.map(([lng, lat, name]) => point([lng, lat], { sign: kind === 'water-point' ? 'water' : kind, name: name ?? '' })))));
}

const CRAGS = CRAG_LAYERS.map(({ id }) => id);
/** Draws the climbing crags, one mark for each place: see cragMarks(). i is the place of its first crag in the file. */
export function showCrags({ crags }: CragsFile): void {
  map.getSource<GeoJSONSource>('crags')!.setData(featureCollection(cragMarks(crags).map(({ at, ...mark }) => point(at, mark))));
}

export const setCragsVisible = (visible: boolean) => { for (const id of CRAGS) setVisible(id, visible); };

/** Camp and climb: the crags with open land within reach, at every zoom and larger; the others are left out. */
export function setCampAndClimb(on: boolean): void {
  for (const { id, minzoom, filter } of CRAG_LAYERS as { id: string; minzoom: number; filter: unknown }[]) {
    if (!map.getLayer(id)) continue;
    map.setLayerZoomRange(id, on ? 0 : minzoom, 24);
    map.setLayoutProperty(id, 'icon-size', on ? 1.25 : 1);
    map.setFilter(id, (on ? ['all', filter, NEAR_CAMPING] : filter) as FilterSpecification);
  }
}

/** Makes one kind of thing stand out: at every zoom, and larger. Where they crowd, the map leaves some out until there is room. */
export function setFeatured(kind: 'water' | 'gas' | 'campgrounds', on: boolean): void {
  const id = kind === 'campgrounds' ? 'campgrounds' : `sign-${kind}`, layer = [...LAND_LAYERS, ...SIGN_LAYERS].find((l) => l.id === id)!;
  if (!map.getLayer(id)) return;
  map.setLayerZoomRange(id, on ? 0 : layer.minzoom!, 24);
  map.setLayoutProperty(id, 'icon-size', on ? 1.25 : 1);
  if (kind === 'campgrounds') map.setLayoutProperty(id, 'icon-allow-overlap', !on);
}

/** What steps aside for the cell coverage. The base map, roads, town names, the pin and the line to the nearest open land stay. */
const REPLACED = new Set(['other', ...[...LAND_LAYERS, ...ABOVE_ROADS, ...CRAG_LAYERS, ...SIGN_LAYERS, ...SPOT_LAYERS].map(({ id }) => id)].filter((id) => id !== 'outside'));
const wanted = new Map<string, boolean>([['other', false]]); // what was last asked of each layer, to go back to; shown unless it says otherwise
let shownCell: { cell: CellCoverage; carrier: string } | null = null, cellTiles = '';
/** The heat map's tiles are made here as the map asks for them, out of the one file. */
addProtocol('cell', async ({ url }) => {
  const [, ramp, z, x, y] = new URL(url).pathname.split('/');
  const pixels = shownCell ? shownCell.cell.tile(shownCell.carrier, ramp as RampName, +z, +x, +y) : new Uint8ClampedArray(256 * 256 * 4);
  return { data: await createImageBitmap(new ImageData(pixels, 256, 256)) };
});
/** One carrier's reported signal instead of everything else on the map; null brings the rest back as it was. */
export function showCell(cell: CellCoverage, carrier: string | null): void {
  shownCell = carrier ? { cell, carrier } : null;
  for (const id of REPLACED) setVisible(id, wanted.get(id) ?? true);
  drawCell();
}

/** Also called when the ground under it changes: it has colours for dark ground and photographs, and others for the light map. */
function drawCell(): void {
  if (!shownCell) return setVisible('cell', false);
  const { cell, carrier } = shownCell, ramp: RampName = document.documentElement.dataset.map === 'light' && base !== 'imagery' ? 'light' : 'dark';
  document.documentElement.style.setProperty('--signal', scale(ramp)); // the key shows the same colours
  const tiles = `cell://${cell.header.carriers.indexOf(carrier)}/${ramp}/{z}/{x}/{y}`, source = map.getSource<RasterTileSource>('cell');
  if (!source) {
    const { x, y, w, h } = cell.header, [west, north] = placeAt(x, y), [east, south] = placeAt(x + w, y + h);
    map.addSource('cell', { type: 'raster', tileSize: 256, tiles: [tiles], maxzoom: 12, bounds: [west, south, east, north] });
    map.addLayer({ id: 'cell', type: 'raster', source: 'cell', paint: { 'raster-fade-duration': 0 } }, 'roads-far');
  } else if (tiles !== cellTiles) source.setTiles([tiles]);
  cellTiles = tiles;
  setVisible('cell', true);
}

let openOnly = false;
/** Everything that is not open to camping steps back. */
export function setOpenOnly(on: boolean): void {
  openOnly = on;
  showBase();
}

export const setSignVisible = (sign: Sign, visible: boolean) => setVisible(`sign-${sign}`, visible);

export function showSpots(spots: PlacedSpot[]): void {
  map.getSource<GeoJSONSource>('spots')!.setData(featureCollection(spots.map(({ lngLat, pin }, i) => point(lngLat, { i, pin }))));
}

export function setSpotsVisible(visible: boolean): void {
  for (const { id } of SPOT_LAYERS) setVisible(id, visible);
}

let base: BaseMap = 'topo';
const down = new Set<LiveLayer>();

export function setBaseMap(next: BaseMap): void {
  base = next;
  showBase();
  setVisible('roads-far', base !== 'topo');
}

/** The chosen base map, and the saved copies in place of whatever is not answering: topo under failing imagery, main roads and town names for the USGS ones. */
function showBase(): void {
  const topo = base === 'topo' || (base === 'imagery' && down.has('imagery'));
  // Photographs stay as they are, and so do the colours made for them.
  const dark = shownTheme() === 'dark' && (base !== 'imagery' || topo);
  document.documentElement.dataset.map = dark ? 'dark' : 'light'; // the key and the panel show the land in the map's colours
  setVisible('imagery', base === 'imagery');
  for (const id of ['topo', 'topo-saved']) setVisible(id, topo);
  const noRoads = down.has('roads') || down.has('roads-far');
  for (const { id } of SAVED_LAYERS) setVisible(id, id === 'saved-places' ? topo && down.has('topo') : noRoads || (dark && id !== 'saved-road-numbers'));
  for (const id of ['saved-roads-case', 'saved-roads']) if (map.getLayer(id)) map.setFilter(id, noRoads ? null : (HIGHWAYS_ONLY as FilterSpecification));
  paint(dark);
  fade(dark);
  if (shownCell) drawCell();
}

const lightPaint: Record<string, Record<string, unknown>> = {}; // what DARK has replaced
let painted = false; // whether the map is dark now
/** Turns the map dark or light again, layer by layer, so that the pin, the hearts and the signs keep their colours. */
function paint(dark: boolean): void {
  if (dark === painted && Object.keys(lightPaint).length === Object.keys(DARK).length) return;
  for (const [id, colours] of Object.entries(DARK)) {
    if (!map.getLayer(id)) continue; // still loading: showLand() comes back here
    const before = (lightPaint[id] ??= Object.fromEntries(Object.keys(colours).map((key) => [key, map.getPaintProperty(id, key as never)])));
    for (const [key, value] of Object.entries(dark ? colours : before)) map.setPaintProperty(id, key as never, value as never);
  }
  painted = dark;
}

/** Land shows more over photographs than over the topo map; and with the Open land chip pressed, what is not open is a quarter as strong. */
function fade(dark: boolean): void {
  if (!map.getLayer('open')) return;
  map.setPaintProperty('open', 'fill-opacity', LAND_OPACITY[base]);
  for (const { id, type, paint } of LAND_LAYERS) {
    if (!NOT_OPEN.includes(id)) continue;
    const key = type === 'line' ? 'line-opacity' : 'fill-opacity';
    const usual = id === 'zones' ? LAND_OPACITY[base] : ((dark && DARK[id]?.[key]) || (paint as Record<string, unknown>)?.[key] || 1) as number;
    map.setPaintProperty(id, key, openOnly ? usual / 4 : usual);
  }
}

export const setRoutesVisible = (visible: boolean) => { for (const id of ['blm-roads-case', 'blm-roads']) setVisible(id, visible); };

export function setVisible(layer: string, visible: boolean): void {
  if (REPLACED.has(layer)) wanted.set(layer, visible);
  // A server can fail before the land layers are in; showLand() calls showBase() again once they are.
  if (map.getLayer(layer)) map.setLayoutProperty(layer, 'visibility', visible && !(shownCell && REPLACED.has(layer)) ? 'visible' : 'none');
}

/**
 * Reports what is not loading. The site's own tiles: which failed since the map last moved.
 * Live layers: which are down, until a tile of theirs arrives again, with the saved copies shown meanwhile.
 */
export function onTrouble(callback: (failed: ReadonlySet<OnlineLayer>) => void): void {
  const failed = new Set<OnlineLayer>(), sinceMove = new Set<string>();
  const report = () => { showBase(); callback(new Set([...failed, ...down])); };
  map.on('error', (e) => {
    const id = 'sourceId' in e && [...PACKED, ...LIVE].find((layer) => layer === e.sourceId);
    console.warn('Map:', id, e.error);
    if (!id) return;
    sinceMove.add(id);
    if ((LIVE as readonly string[]).includes(id)) down.add(id as LiveLayer); else failed.add(id);
    report();
  });
  map.on('sourcedata', (e) => {
    // One tile from the browser's own cache proves nothing while others of this view are failing.
    if (!e.tile || e.tile.state !== 'loaded' || sinceMove.has(e.sourceId) || !down.delete(e.sourceId as LiveLayer)) return;
    report();
  });
  map.on('movestart', () => {
    sinceMove.clear();
    if (!failed.size) return;
    for (const id of PACKED) if (failed.has(id)) map.refreshTiles(id); // MapLibre leaves a failed tile blank as long as it is in view
    failed.clear();
    report();
  });
}

const pinDot = el('span'), pinFlag = el('span', { className: 'flag' });
/** Survey cross hairs on the chosen point. The dot is the land there (its class, as in the panel), and the flag says what it is and how high. */
export function setPin(lngLat: LngLat | null, swatch = 'land none', flag = ''): void {
  pin ??= new Marker({ element: el('div', { className: 'pin' }, el('span', { className: 'ring' }), pinDot, pinFlag) });
  if (!lngLat) { pin.remove(); return; }
  pinDot.className = swatch;
  pinFlag.textContent = flag;
  pinFlag.hidden = !flag;
  pin.setLngLat(lngLat).addTo(map);
}

/** spot is the index of the saved spot that was clicked, if any, and crag that of the crag; a spot on a crag wins. Clicking a cluster zooms in on it instead. */
export function onMapClick(callback: (lngLat: LngLat, spot?: number, crag?: number) => void): void {
  map.on('click', async ({ lngLat, point: { x, y } }) => {
    const around: [PointLike, PointLike] = [[x - 6, y - 6], [x + 6, y + 6]]; // easier to hit with a finger
    const [hit] = map.queryRenderedFeatures(around, { layers: ['spots', 'spot-clusters'] });
    if (hit?.properties.cluster) {
      const zoom = await map.getSource<GeoJSONSource>('spots')!.getClusterExpansionZoom(hit.properties.cluster_id);
      map.easeTo({ center: (hit.geometry as Point).coordinates as LngLat, zoom });
      return;
    }
    const { lng, lat } = lngLat.wrap();
    callback([lng, lat], hit?.properties.i, hit ? undefined : cragHit(x, y));
  });
}

/** The bare map without its controls, the saved spot under a pixel of it, and its movements: for the hover card. */
export const surface = () => map.getCanvasContainer();
export const lngLatAt = (x: number, y: number): LngLat => map.unproject([x, y]).wrap().toArray();
export const spotAt = (x: number, y: number): number | undefined => map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: ['spots'] })[0]?.properties.i;
/** The crag under a pixel, as its place in the file; where several stand on one point, the first of them. */
export const cragHit = (x: number, y: number): number | undefined => (map.getLayer(CRAGS[0]) ? map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: CRAGS })[0]?.properties.i : undefined);
export const onMove = (callback: () => void) => map.on('movestart', callback);

/** The room the interface leaves free, as padding: beside the panel on a wide screen, and on a phone between the search box and the sheet or the map key. */
function free(covered: number) {
  const box = map.getContainer().getBoundingClientRect(), wide = box.width >= 700;
  // On a phone the side and the bar have no box of their own, only what is in them.
  const [side, panel, bar, dock] = [wide ? '#side' : '#tools', '#panel', wide ? '#bar' : '.chips button', '#cell-key:not([hidden]), #legend'].map((what) => document.querySelector(what)?.getBoundingClientRect());
  const open = wide && !!panel?.height;
  const top = Math.max(!open && side ? side.bottom : 0, bar?.bottom ?? 0) - box.top;
  return { top: Math.max(top, 0) + 12, left: open ? panel.right - box.left + 16 : 16, right: wide ? 72 : 16, bottom: Math.max(covered, dock ? box.bottom - dock.top : 0) + 12 };
}

/** land.pmtiles starts at zoom 4 (pipeline/process.ts). Farther out no land is drawn at all, and "Loading land colours" never goes away. */
const LAND_FROM = 4;

/** The whole of California in the free part of the screen. On a short screen that would need a zoom with no land colours, so it stops where they start and lets the interface cover the state's ends. */
export function showHome(covered: number, animate = true): void {
  const padding = free(covered);
  const fitted = map.cameraForBounds(CALIFORNIA, { padding });
  if (fitted?.zoom !== undefined && fitted.zoom < LAND_FROM) map[animate ? 'easeTo' : 'jumpTo']({ ...fitted, zoom: LAND_FROM });
  else map.fitBounds(CALIFORNIA, { padding, animate });
}

/** Runs once the land colours are on screen. */
export function onLandDrawn(callback: () => void): void {
  const drawn = (e: { sourceId?: string; tile?: { state: string } }) => {
    if (e.sourceId !== 'land' || e.tile?.state !== 'loaded') return;
    map.off('sourcedata', drawn);
    callback();
  };
  map.on('sourcedata', drawn);
}

/** Flies to the point, or just pans if something hides it, to the middle of what the interface leaves free. covered is how many pixels of the map's bottom the phone sheet hides. */
export function showPoint(lngLat: LngLat, fly: boolean, covered: number): void {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const { top, left, right, bottom } = free(covered);
  const offset: [number, number] = [(left - right) / 2, (top - bottom) / 2];
  const { x, y } = map.project(lngLat);
  if (fly) map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), 12), offset });
  else if (x < left || x > width - 16 || y < top || y > height - Math.max(covered, 16)) map.easeTo({ center: lngLat, offset });
}

export function setNearestLine(from: LngLat, to: LngLat | null): void {
  map.getSource<GeoJSONSource>('nearest')!.setData(to ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [from, to] } } : EMPTY);
}

export function fitTo(points: LngLat[], covered: number): void {
  const [lngs, lats] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const { top, right, bottom, left } = free(covered);
  map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: top + 40, right: right + 40, bottom: bottom + 40, left: left + 40 }, maxZoom: 13 });
}
