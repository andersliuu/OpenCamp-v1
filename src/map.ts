import { featureCollection, point } from '@turf/turf';
import type { Point } from 'geojson';
import { addProtocol, GeolocateControl, MapLibreMap, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LngLatBoundsLike, PointLike } from 'maplibre-gl';
import type { ServicesFile } from './geo/services.ts';
import { fetchRetrying } from './retry.ts';
import { ABOVE_ROADS, LAND_LAYERS, LAND_OPACITY, MAP_IMAGES, SIGN_LAYERS, SPOT_LAYERS, type Sign } from './style.ts';
import { createTileReader } from './tiles.ts';
import type { LngLat, PlacedSpot } from './types.ts';

setWorkerUrl(workerUrl);
addProtocol('retry', async ({ url }, { signal }) => ({ data: await fetchRetrying(url.replace('retry://', ''), signal) }));

export type BaseMap = 'topo' | 'imagery' | 'none';
const CALIFORNIA: LngLatBoundsLike = [[-124.48, 32.53], [-114.13, 42.01]];
const usgs = (service: string) => ({ type: 'raster' as const, tileSize: 256, maxzoom: 16, attribution: 'Map: USGS The National Map', tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`] });
// Twice the pixels, for sharp lines on a Retina screen.
const drawn = (service: string, params: Record<string, string>) => ({ type: 'raster' as const, tileSize: 512, tiles: [`retry://${service}/export?bbox={bbox-epsg-3857}&${new URLSearchParams({ bboxSR: '3857', imageSR: '3857', size: '1024,1024', dpi: '192', format: 'png32', transparent: 'true', f: 'image', ...params })}`] });
// BLM's layer also holds routes closed by the West Mojave court order and ones only staff or permit holders may drive.
const DRIVABLE = "(OHV_DSGNTN_LIM_EXPLAIN IS NULL OR (OHV_DSGNTN_LIM_EXPLAIN NOT LIKE 'Closed%' AND OHV_DSGNTN_LIM_EXPLAIN NOT LIKE 'Limited to BLM%' AND OHV_DSGNTN_LIM_EXPLAIN <> 'Authorized/Permitted')) AND (PLAN_ACCESS_RSTRCT IS NULL OR PLAN_ACCESS_RSTRCT NOT IN ('ADMIN ONLY', 'AUTHORIZED/PERMITTED USER ONLY'))";
// Dark brown dashes on a white casing: unlike the red no-camping pattern and the topo map's red roads, and visible on imagery.
const ROUTE_LINES = [{ type: 'esriSLS', style: 'esriSLSDash', color: [74, 36, 16, 255], width: 1.7 }, { type: 'esriSLS', style: 'esriSLSSolid', color: [255, 255, 255, 215], width: 3.4 }];
const ROUTES = ROUTE_LINES.flatMap((symbol, i) => [0, 1].map((mapLayerId) => ({ id: i * 2 + mapLayerId, source: { type: 'mapLayer', mapLayerId }, definitionExpression: DRIVABLE, drawingInfo: { renderer: { type: 'simple', symbol } } })));
const ROADS = 'show:8,9,29,30,31,32,33,35';
const ONLINE = ['land', 'forest-roads', 'topo', 'imagery', 'other', 'roads', 'roads-far', 'blm-roads'] as const;
export type OnlineLayer = (typeof ONLINE)[number];
/** The tiles that come from this site itself. */
const PACKED = ['land', 'forest-roads'] as const;
const packedUrl = (name: string) => `pmtiles://${new URL(`data/${name}.pmtiles`, location.href)}`;
const EMPTY = { type: 'FeatureCollection' as const, features: [] };

let map: MapLibreMap;
let styleReady: Promise<unknown>;
let pin: Marker | null = null;

export function createMap(el: HTMLElement): MapLibreMap {
  map = new MapLibreMap({
    container: el,
    bounds: CALIFORNIA,
    attributionControl: { customAttribution: ['Land: BLM', 'Forests: USFS', '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'] },
    style: {
      version: 8,
      sources: {
        topo: usgs('USGSTopo'),
        imagery: usgs('USGSImageryOnly'),
        other: { type: 'raster', tileSize: 256, attribution: 'Other public land: BLM', tiles: ['https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer/tile/{z}/{y}/{x}'] },
        // Road lines only: the topo map already has their names.
        roads: drawn('https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer', { layers: ROADS }),
        // At 96 dpi the lines are half as thick.
        'roads-far': drawn('https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer', { layers: ROADS, dpi: '96' }),
        'blm-roads': drawn('https://gis.blm.gov/natl/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer', { dynamicLayers: JSON.stringify(ROUTES) }),
        nearest: { type: 'geojson', data: EMPTY },
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#f1efe8' } },
        { id: 'topo', type: 'raster', source: 'topo' },
        { id: 'imagery', type: 'raster', source: 'imagery', layout: { visibility: 'none' } },
        { id: 'other', type: 'raster', source: 'other', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.5 } },
        // Zoomed out, the topo map's own roads are enough; the other base maps have none.
        { id: 'roads-far', type: 'raster', source: 'roads-far', maxzoom: 9, layout: { visibility: 'none' } },
        { id: 'roads', type: 'raster', source: 'roads', minzoom: 9 },
        { id: 'blm-roads', type: 'raster', source: 'blm-roads', minzoom: 9 },
        { id: 'nearest', type: 'line', source: 'nearest', paint: { 'line-color': '#111', 'line-width': 3, 'line-dasharray': [2, 1.5] } },
      ],
    },
  });
  styleReady = map.once('style.load');
  map.addControl(new NavigationControl({ visualizePitch: false }), 'top-right');
  map.addControl(new GeolocateControl({ trackUserLocation: true }), 'top-right');
  map.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-right');
  return map;
}

/** Draws the land and, empty for now, the saved spots. Throws if the land cannot be read. */
export async function showLand(): Promise<void> {
  await styleReady; // not 'load', which waits for every tile of the slowest server
  const readTile = createTileReader();
  addProtocol('pmtiles', readTile);
  for (const name of PACKED) map.addSource(name, { type: 'vector', url: packedUrl(name) });
  const land = readTile({ url: packedUrl('land'), type: 'json' }, new AbortController());
  await Promise.all([land, addImages()]);
  for (const layer of LAND_LAYERS) map.addLayer(layer, 'roads-far'); // roads stay on top
  for (const layer of ABOVE_ROADS) map.addLayer(layer, 'blm-roads');
  map.addSource('services', { type: 'geojson', data: EMPTY });
  for (const layer of SIGN_LAYERS) map.addLayer(layer);
  map.addSource('spots', { type: 'geojson', cluster: true, clusterMaxZoom: 7, clusterRadius: 36, data: EMPTY });
  for (const layer of SPOT_LAYERS) map.addLayer(layer);
  map.on('mouseenter', ['spots', 'spot-clusters'], () => (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', ['spots', 'spot-clusters'], () => (map.getCanvas().style.cursor = ''));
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

export const setSignVisible = (sign: Sign, visible: boolean) => setVisible(`sign-${sign}`, visible);

export function showSpots(spots: PlacedSpot[]): void {
  map.getSource<GeoJSONSource>('spots')!.setData(featureCollection(spots.map(({ lngLat, pin }, i) => point(lngLat, { i, pin }))));
}

export function setSpotsVisible(visible: boolean): void {
  for (const { id } of SPOT_LAYERS) setVisible(id, visible);
}

export function setBaseMap(base: BaseMap): void {
  for (const id of ['topo', 'imagery']) map.setLayoutProperty(id, 'visibility', id === base ? 'visible' : 'none');
  setVisible('roads-far', base !== 'topo');
  for (const id of ['open', 'zones']) map.setPaintProperty(id, 'fill-opacity', LAND_OPACITY[base]);
}

export function setVisible(layer: string, visible: boolean): void {
  map.setLayoutProperty(layer, 'visibility', visible ? 'visible' : 'none');
}

/** Reports which layers had tiles fail since the map last moved. */
export function onTrouble(callback: (failed: ReadonlySet<OnlineLayer>) => void): void {
  const failed = new Set<OnlineLayer>();
  map.on('error', (e) => {
    const id = 'sourceId' in e && ONLINE.find((layer) => layer === e.sourceId);
    console.warn('Map:', id, e.error);
    if (id) callback(failed.add(id));
  });
  map.on('movestart', () => {
    if (!failed.size) return;
    for (const id of PACKED) if (failed.has(id)) map.refreshTiles(id); // MapLibre leaves a failed tile blank as long as it is in view
    failed.clear();
    callback(failed);
  });
}

export function setPin(lngLat: LngLat | null): void {
  pin ??= new Marker({ color: '#2b2622' });
  if (lngLat) pin.setLngLat(lngLat).addTo(map);
  else pin.remove();
}

/** spot is the index of the saved spot that was clicked, if any. Clicking a cluster zooms in on it instead. */
export function onMapClick(callback: (lngLat: LngLat, spot?: number) => void): void {
  map.on('click', async ({ lngLat, point: { x, y } }) => {
    const around: [PointLike, PointLike] = [[x - 6, y - 6], [x + 6, y + 6]]; // easier to hit with a finger
    const [hit] = map.queryRenderedFeatures(around, { layers: ['spots', 'spot-clusters'] });
    if (hit?.properties.cluster) {
      const zoom = await map.getSource<GeoJSONSource>('spots')!.getClusterExpansionZoom(hit.properties.cluster_id);
      map.easeTo({ center: (hit.geometry as Point).coordinates as LngLat, zoom });
      return;
    }
    const { lng, lat } = lngLat.wrap();
    callback([lng, lat], hit?.properties.i);
  });
}

/** The bare map without its controls, the saved spot under a pixel of it, and its movements: for the hover card. */
export const surface = () => map.getCanvasContainer();
export const lngLatAt = (x: number, y: number): LngLat => map.unproject([x, y]).wrap().toArray();
export const spotAt = (x: number, y: number): number | undefined => map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]], { layers: ['spots'] })[0]?.properties.i;
export const onMove = (callback: () => void) => map.on('movestart', callback);

/** Back to the whole of California, as on the first visit. */
export const showHome = (covered: number) => map.fitBounds(CALIFORNIA, { padding: { bottom: covered } });

/** Flies to the point, or just pans if it is hidden. covered is how many pixels of the map's bottom the phone sheet hides. */
export function showPoint(lngLat: LngLat, fly: boolean, covered: number): void {
  map.resize(); // the panel may have just opened
  const { clientHeight } = map.getContainer();
  const offset: [number, number] = [0, -covered / 2];
  if (fly) map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), 12), offset });
  else if (!map.getBounds().contains(lngLat) || map.project(lngLat).y > clientHeight - covered) map.easeTo({ center: lngLat, offset });
}

export function setNearestLine(from: LngLat, to: LngLat | null): void {
  map.getSource<GeoJSONSource>('nearest')!.setData(to ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [from, to] } } : EMPTY);
}

export function fitTo(points: LngLat[], covered: number): void {
  const [lngs, lats] = [points.map((p) => p[0]), points.map((p) => p[1])];
  // Clear of the logo, search box and toolbar above, and the legend below.
  map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 190, right: 60, bottom: 70 + covered, left: 60 }, maxZoom: 13 });
}
