import type { LayerSpecification } from 'maplibre-gl';
import type { Status } from './types.ts';

export const STATUS: Record<Status, { label: string; meaning: string; colour: string }> = {
  open: { label: 'Open', meaning: 'generally open; dotted outline means special rules may apply, click to see', colour: '#2f9e57' },
  'walk-in': { label: 'Walk-in', meaning: 'camping generally allowed, but no motor vehicles', colour: '#1f5fbf' },
  check: { label: 'Check first', meaning: 'allowed in places, with permits, designated sites or other special rules', colour: '#f0a000' },
  no: { label: 'No', meaning: 'not dispersed camping: campgrounds and areas closed to camping', colour: '#b3261e' },
};

export const NOT_BLM = { label: 'Not BLM', colour: '#555' };

/** Repeating diagonal lines, so walk-in and no-camping areas do not depend on colour alone. */
export function hatch(colour: string, crossed: boolean): ImageData {
  const size = 16;
  const ctx = new OffscreenCanvas(size, size).getContext('2d')!;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  for (const x of [-size, 0, size]) {
    ctx.moveTo(x, size); ctx.lineTo(x + size, 0);
    if (crossed) { ctx.moveTo(x, 0); ctx.lineTo(x + size, size); }
  }
  ctx.stroke();
  return ctx.getImageData(0, 0, size, size);
}

const byStatus = (status: Status) => ['==', ['get', 'status'], status] as const;
const isCampground = ['in', 'Camp', ['slice', ['get', 'type'], 0, 4]] as const;
const spotColour = ['match', ['get', 'status'], ...Object.entries(STATUS).flatMap(([status, { colour }]) => [status, colour]), NOT_BLM.colour];
const halo = { 'text-color': '#222', 'text-halo-color': '#fff', 'text-halo-width': 1.5 };

/** Bottom to top. Sources are the parts of index.json; the images come from hatch(). */
export const LAND_LAYERS = [
  { id: 'open', source: 'open', type: 'fill', paint: { 'fill-color': STATUS.open.colour, 'fill-opacity': 0.45 } },
  { id: 'walk-in', source: 'zones', type: 'fill', filter: byStatus('walk-in'), paint: { 'fill-color': STATUS.open.colour, 'fill-opacity': 0.3 } },
  { id: 'walk-in-hatch', source: 'zones', type: 'fill', filter: byStatus('walk-in'), paint: { 'fill-pattern': 'walk-in', 'fill-opacity': 0.6 } },
  { id: 'check', source: 'zones', type: 'fill', filter: byStatus('check'), paint: { 'fill-color': STATUS.check.colour, 'fill-opacity': 0.55 } },
  { id: 'no', source: 'zones', type: 'fill', filter: byStatus('no'), paint: { 'fill-color': STATUS.no.colour, 'fill-opacity': 0.45 } },
  { id: 'no-hatch', source: 'zones', type: 'fill', filter: byStatus('no'), paint: { 'fill-pattern': 'no', 'fill-opacity': 0.8 } },
  { id: 'blm-outline', source: 'blm', type: 'line', minzoom: 9, paint: { 'line-color': '#1c5c33', 'line-width': 1 } },
  // Office-wide notes are restrictions too, but outlining a whole office would mean nothing.
  { id: 'special-rules', source: 'restrictions', type: 'line', minzoom: 7, filter: ['all', byStatus('open'), ['!=', ['get', 'kind'], 'override']], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#143d1c', 'line-width': 2, 'line-dasharray': [0.1, 2] } },
  { id: 'offices', source: 'offices', type: 'line', paint: { 'line-color': '#5b3f8c', 'line-width': 1.2, 'line-dasharray': [4, 2], 'line-opacity': 0.7 } },
  { id: 'office-names', source: 'office-names', type: 'symbol', maxzoom: 9, layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-max-width': 8 }, paint: { ...halo, 'text-color': '#5b3f8c' } },
  { id: 'recsites', source: 'recsites', type: 'circle', minzoom: 11, filter: ['!', isCampground], paint: { 'circle-radius': 3, 'circle-color': '#666', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
  { id: 'campgrounds', source: 'recsites', type: 'symbol', minzoom: 9, filter: isCampground, layout: { 'icon-image': 'campground', 'icon-allow-overlap': true } },
  { id: 'recsite-names', source: 'recsites', type: 'symbol', minzoom: 12, layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-optional': true }, paint: halo },
] as unknown as LayerSpecification[];

export const SPOTS_LAYER = { id: 'spots', source: 'spots', type: 'circle', paint: { 'circle-radius': 8, 'circle-color': spotColour, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } } as unknown as LayerSpecification;
