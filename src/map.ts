import { area, featureCollection, flatten, point, pointOnFeature } from '@turf/turf';
import { GeolocateControl, MapLibreMap, Marker, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LngLatBoundsLike } from 'maplibre-gl';
import type { IndexFile } from './geo/landIndex.ts';
import { hatch, LAND_LAYERS, SPOTS_LAYER, STATUS } from './style.ts';
import type { LngLat, PlacedSpot } from './types.ts';

setWorkerUrl(workerUrl);

export type BaseMap = 'topo' | 'imagery' | 'none';
const CALIFORNIA: LngLatBoundsLike = [[-124.48, 32.53], [-114.13, 42.01]];
const usgs = (service: string) => ({ type: 'raster' as const, tileSize: 256, maxzoom: 16, attribution: 'Map: USGS The National Map', tiles: [`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`] });
// Twice the pixels, for sharp lines on a Retina screen.
const drawn = (service: string, params: Record<string, string>) => ({ type: 'raster' as const, tileSize: 512, tiles: [`${service}/export?bbox={bbox-epsg-3857}&${new URLSearchParams({ bboxSR: '3857', imageSR: '3857', size: '1024,1024', dpi: '192', format: 'png32', transparent: 'true', f: 'image', ...params })}`] });
// BLM's layer also holds routes closed by the West Mojave court order and ones only staff or permit holders may drive.
const DRIVABLE = "(OHV_DSGNTN_LIM_EXPLAIN IS NULL OR (OHV_DSGNTN_LIM_EXPLAIN NOT LIKE 'Closed%' AND OHV_DSGNTN_LIM_EXPLAIN NOT LIKE 'Limited to BLM%' AND OHV_DSGNTN_LIM_EXPLAIN <> 'Authorized/Permitted')) AND (PLAN_ACCESS_RSTRCT IS NULL OR PLAN_ACCESS_RSTRCT NOT IN ('ADMIN ONLY', 'AUTHORIZED/PERMITTED USER ONLY'))";
const ONLINE = ['topo', 'imagery', 'other', 'roads', 'blm-roads'];
const EMPTY = { type: 'FeatureCollection' as const, features: [] };

let map: MapLibreMap;
let pin: Marker | null = null;

export function createMap(el: HTMLElement): MapLibreMap {
  map = new MapLibreMap({
    container: el,
    bounds: CALIFORNIA,
    attributionControl: { customAttribution: 'Land: BLM' },
    style: {
      version: 8,
      sources: {
        topo: usgs('USGSTopo'),
        imagery: usgs('USGSImageryOnly'),
        other: { type: 'raster', tileSize: 256, attribution: 'Other public land: BLM', tiles: ['https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer/tile/{z}/{y}/{x}'] },
        // Road lines only: the topo map already has their names.
        roads: drawn('https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer', { layers: 'show:8,9,29,30,31,32,33,35' }),
        'blm-roads': drawn('https://gis.blm.gov/natl/rest/services/transportation/BLM_Natl_GTLF_Public_Display/MapServer', { layers: 'show:0,1', layerDefs: JSON.stringify({ 0: DRIVABLE, 1: DRIVABLE }) }),
        nearest: { type: 'geojson', data: EMPTY },
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#f1efe8' } },
        { id: 'topo', type: 'raster', source: 'topo' },
        { id: 'imagery', type: 'raster', source: 'imagery', layout: { visibility: 'none' } },
        { id: 'other', type: 'raster', source: 'other', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.5 } },
        { id: 'blm-roads', type: 'raster', source: 'blm-roads', minzoom: 9 },
        { id: 'roads', type: 'raster', source: 'roads' },
        { id: 'nearest', type: 'line', source: 'nearest', paint: { 'line-color': '#111', 'line-width': 3, 'line-dasharray': [2, 1.5] } },
      ],
    },
  });
  map.addControl(new NavigationControl({ visualizePitch: false }), 'top-right');
  map.addControl(new GeolocateControl({ trackUserLocation: true }), 'top-right');
  map.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-right');
  return map;
}

export async function showLand(index: IndexFile): Promise<void> {
  if (!map.isStyleLoaded()) await map.once('load');
  map.addImage('walk-in', hatch(STATUS['walk-in'].colour, false), { pixelRatio: 2 });
  map.addImage('no', hatch(STATUS.no.colour, true), { pixelRatio: 2 });
  map.addImage('campground', tent(), { pixelRatio: 2 });
  for (const key of ['open', 'zones', 'blm', 'restrictions', 'offices', 'recsites'] as const) map.addSource(key, { type: 'geojson', data: index[key] });
  // One label per office, on its largest piece, or islands and map tiles would each repeat the name. None for mere border slivers.
  const labels = index.offices.features.flatMap((f) => {
    const main = flatten(f).features.reduce((a, b) => (area(b) > area(a) ? b : a));
    return area(main) > 4e7 ? [point(pointOnFeature(main).geometry.coordinates, f.properties)] : [];
  });
  map.addSource('office-names', { type: 'geojson', data: featureCollection(labels) });
  for (const layer of LAND_LAYERS) map.addLayer(layer, 'blm-roads'); // roads stay on top
}

export function showSpots(spots: PlacedSpot[]): void {
  map.addSource('spots', { type: 'geojson', data: featureCollection(spots.map(({ lngLat, status }, i) => point(lngLat, { i, status }))) });
  map.addLayer(SPOTS_LAYER);
  map.on('mouseenter', 'spots', () => (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', 'spots', () => (map.getCanvas().style.cursor = ''));
}

export function setSpotsVisible(visible: boolean): void {
  map.setLayoutProperty('spots', 'visibility', visible ? 'visible' : 'none');
}

function tent(): ImageData {
  const ctx = new OffscreenCanvas(36, 36).getContext('2d')!;
  ctx.beginPath();
  ctx.moveTo(18, 5); ctx.lineTo(33, 31); ctx.lineTo(3, 31); ctx.closePath();
  ctx.fillStyle = '#7a3e00'; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
  return ctx.getImageData(0, 0, 36, 36);
}

export function setBaseMap(base: BaseMap): void {
  for (const id of ['topo', 'imagery']) map.setLayoutProperty(id, 'visibility', id === base ? 'visible' : 'none');
}

export function setOtherLand(visible: boolean): void {
  map.setLayoutProperty('other', 'visibility', visible ? 'visible' : 'none');
}

/** Calls back once, the first time an online layer fails to load. */
export function onBaseMapError(callback: () => void): void {
  const handler = (e: object) => {
    if (!('sourceId' in e && ONLINE.includes(String(e.sourceId)))) return;
    map.off('error', handler);
    callback();
  };
  map.on('error', handler);
}

export function setPin(lngLat: LngLat | null): void {
  pin ??= new Marker({ color: '#b3261e' });
  if (lngLat) pin.setLngLat(lngLat).addTo(map);
  else pin.remove();
}

/** spot is the index of the saved spot that was clicked, if any. */
export function onMapClick(callback: (lngLat: LngLat, spot?: number) => void): void {
  map.on('click', ({ lngLat, point }) => {
    const { lng, lat } = lngLat.wrap();
    const [hit] = map.getLayer('spots') ? map.queryRenderedFeatures(point, { layers: ['spots'] }) : [];
    callback([lng, lat], hit?.properties.i);
  });
}

/** Flies to the point, or just pans if it is hidden. Resizes first, since the panel may have just opened. */
export function showPoint(lngLat: LngLat, fly: boolean): void {
  map.resize();
  if (fly) map.flyTo({ center: lngLat, zoom: Math.max(map.getZoom(), 12) });
  else if (!map.getBounds().contains(lngLat)) map.easeTo({ center: lngLat });
}

export function setNearestLine(from: LngLat, to: LngLat | null): void {
  map.getSource<GeoJSONSource>('nearest')!.setData(to ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [from, to] } } : EMPTY);
}

export function fitTo(points: LngLat[]): void {
  const [lngs, lats] = [points.map((p) => p[0]), points.map((p) => p[1])];
  map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 80, right: 80, bottom: 80, left: innerWidth >= 700 ? 300 : 80 }, maxZoom: 13 }); // the legend covers the left side
}
