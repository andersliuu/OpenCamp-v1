import type { LayerSpecification } from 'maplibre-gl';
import type { PinKind, Status } from './types.ts';

export const STATUS: Record<Status, { label: string; band: string; meaning: string }> = {
  open: { label: 'Open', band: 'Open to dispersed camping', meaning: 'The usual BLM rules apply.' },
  'walk-in': { label: 'Walk-in', band: 'Walk-in only', meaning: 'Wilderness or study area. No motor vehicles.' },
  check: { label: 'Check first', band: 'Check the rules first', meaning: 'Permits, set campsites or a route closure.' },
  no: { label: 'No camping', band: 'No dispersed camping', meaning: 'A campground or a closed area.' },
};

export const MILITARY = { label: 'Military', band: 'Military land: closed to the public', meaning: 'Closed to the public.' };

export const PARK = { label: 'Park', band: 'National Park Service land', meaning: 'Run by the National Park Service, with its own camping rules.' };

// Drawn at LAND_OPACITY, so terrain shading shows through. style.css has the same colours as they look on white.
const GREEN = '#007a2e';
const YELLOW = '#f6c945'; // like red, drawn a little fainter than the green
export const LAND_OPACITY = { topo: 0.42, imagery: 0.37, none: 0.47 };
const OCHRE = '#a8690f';
const VIOLET = '#4b3fb0';
const RED = '#cf1f2e';

const svg = (w: number, h: number, body: string, scale = 1) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;

const TILES: Record<Exclude<Status, 'open'> | 'military', [size: number, body: string]> = {
  check: [12, `<path d="M-3 3 3-3M0 12 12 0M9 15 15 9" stroke="${OCHRE}" stroke-width="1.3" opacity=".7"/>`],
  'walk-in': [8, `<g fill="${VIOLET}"><circle cx="2" cy="2" r="1.15"/><circle cx="6" cy="6" r="1.15"/></g>`],
  no: [10, `<path d="M-2 2 2-2M0 10 10 0M8 12 12 8M-2 8 2 12M0 0 10 10M8-2 12 2" stroke="${RED}" stroke-width="1.5"/>`],
  // Bold, grey, and leaning the other way from "check first".
  military: [14, '<path d="M-4 10 4 18M-3-3 17 17M10-4 18 4" stroke="#3f4247" stroke-width="3.4" opacity=".62"/>'],
};

const DROP = 'M14 33C14 33 25 20.5 25 13A11 11 0 1 0 3 13C3 20.5 14 33 14 33Z';
const mark = (d: string, colour = '#fff') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
const body = (d: string, colour: string) => `<path d="${d}" fill="#fff" stroke="#2b2622" stroke-width="3.6" stroke-linejoin="round"/><path d="${d}" fill="${colour}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`;

/** Teardrops with a mark in them, so a pin never looks like a land swatch or depends on colour alone. Campgrounds are tents. */
export const PINS: Record<PinKind, { label: string; svg: string }> = {
  open: { label: STATUS.open.label, svg: body(DROP, '#23874a') + mark('M9 13.5l3.6 3.6 6.6-7.4') },
  'walk-in': { label: STATUS['walk-in'].label, svg: body(DROP, VIOLET) + mark('M9 13h.01M14 13h.01M19 13h.01') },
  check: { label: STATUS.check.label, svg: body(DROP, '#f2bd1d') + mark('M14 7.5v6.5M14 18.4v.01', '#2b2622') },
  no: { label: STATUS.no.label, svg: body(DROP, RED) + mark('M10 9l8 8M18 9l-8 8') },
  campground: { label: 'Campground', svg: body('M14 8 27 32H1Z', '#14532d') + '<path d="M14 18 20 31H8Z" fill="#fff"/>' },
  'not-blm': { label: 'Not BLM', svg: body(DROP, '#57534c') + mark('M9.5 13h9') },
};
const pinSvg = (kind: PinKind, scale: number) => svg(28, 35, PINS[kind].svg, scale);
export const pinUrl = (kind: PinKind) => pinSvg(kind, 1);

/** Drawn at twice the size, for Retina screens. BLM's own campgrounds are small plain triangles. */
export const MAP_IMAGES: [id: string, url: string][] = [
  ...Object.entries(TILES).map(([status, [size, tile]]): [string, string] => [status, svg(size, size, tile, 2)]),
  ...(Object.keys(PINS) as PinKind[]).map((kind): [string, string] => [`pin-${kind}`, pinSvg(kind, 2)]),
  ['recsite-camp', svg(16, 15, '<path d="M8 2 14.5 13.5H1.5Z" fill="#4a443c" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>', 2)],
];

/** The same colours and patterns for the legend and the panel: see .land in style.css. */
export function setCssPatterns(): void {
  const { style } = document.documentElement;
  for (const [status, [size, tile]] of Object.entries(TILES)) style.setProperty(`--${status}`, `url("${svg(size, size, tile)}")`);
}

const byStatus = (status: Status) => ['==', ['get', 'status'], status] as const;
const isCampground = ['in', 'Camp', ['slice', ['get', 'type'], 0, 4]] as const;
const FONT = { 'text-font': ['Public Sans'] };
const halo = { 'text-color': '#2b2622', 'text-halo-color': '#fff', 'text-halo-width': 1.5 };
// From zoom 7: at state scale the edges of small parcels would bury their patterns.
const edge = (status: Status, colour: string) => ({ id: `${status}-edge`, source: 'zones', type: 'line', minzoom: 7, filter: byStatus(status), paint: { 'line-color': colour, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 10, 1.8], 'line-opacity': 0.9 } });
const pattern = (status: Status, opacity: number) => ({ id: status, source: 'zones', type: 'fill', filter: byStatus(status), paint: { 'fill-pattern': status, 'fill-opacity': opacity } });

/** Bottom to top. Sources are the parts of index.json; the images are MAP_IMAGES. */
export const LAND_LAYERS = [
  { id: 'parks', source: 'parks', type: 'fill', paint: { 'fill-color': '#e0559f', 'fill-opacity': 0.3 } },
  { id: 'parks-edge', source: 'parks', type: 'line', paint: { 'line-color': '#b0307a', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 10, 1.5] } },
  { id: 'military-fill', source: 'military', type: 'fill', paint: { 'fill-color': '#7d8087', 'fill-opacity': 0.4 } },
  { id: 'military', source: 'military', type: 'fill', paint: { 'fill-pattern': 'military', 'fill-opacity': 0.6 } },
  { id: 'military-edge', source: 'military', type: 'line', paint: { 'line-color': '#3f4247', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 10, 2] } },
  { id: 'open', source: 'open', type: 'fill', paint: { 'fill-color': GREEN, 'fill-opacity': LAND_OPACITY.topo } },
  { id: 'zones', source: 'zones', type: 'fill', paint: { 'fill-color': ['match', ['get', 'status'], 'check', `${YELLOW}e0`, 'no', `${RED}e0`, GREEN], 'fill-opacity': LAND_OPACITY.topo } },
  pattern('walk-in', 0.75),
  pattern('check', 1),
  pattern('no', 0.9),
  { id: 'blm-outline', source: 'blm', type: 'line', minzoom: 9, paint: { 'line-color': '#0f3f20', 'line-width': 0.8 } },
  edge('walk-in', VIOLET),
  edge('check', OCHRE),
  edge('no', RED),
  // Office-wide notes are restrictions too, but outlining a whole office would mean nothing.
  { id: 'special-rules', source: 'restrictions', type: 'line', minzoom: 7, filter: ['all', byStatus('open'), ['!=', ['get', 'kind'], 'override']], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#143d1c', 'line-width': 2, 'line-dasharray': [0.1, 2] } },
  { id: 'offices', source: 'offices', type: 'line', paint: { 'line-color': '#6f6a62', 'line-width': 1, 'line-dasharray': [4, 2], 'line-opacity': 0.6 } },
  { id: 'office-names', source: 'office-names', type: 'symbol', minzoom: 7, maxzoom: 10, layout: { ...FONT, 'text-field': ['get', 'name'], 'text-size': 12, 'text-max-width': 8 }, paint: { ...halo, 'text-color': '#6f6a62', 'text-opacity': 0.85 } },
  { id: 'recsites', source: 'recsites', type: 'circle', minzoom: 11, filter: ['!', isCampground], paint: { 'circle-radius': 3, 'circle-color': '#6f6a62', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
  { id: 'campgrounds', source: 'recsites', type: 'symbol', minzoom: 9, filter: isCampground, layout: { 'icon-image': 'recsite-camp', 'icon-allow-overlap': true } },
  { id: 'recsite-names', source: 'recsites', type: 'symbol', minzoom: 12, layout: { ...FONT, 'text-field': ['get', 'name'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-optional': true }, paint: halo },
] as unknown as LayerSpecification[];

const isCluster = ['has', 'point_count'];
export const SPOT_LAYERS = [
  { id: 'spots', source: 'spots', type: 'symbol', filter: ['!', isCluster], layout: { 'icon-image': ['concat', 'pin-', ['get', 'pin']], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
  { id: 'spot-clusters', source: 'spots', type: 'circle', filter: isCluster, paint: { 'circle-radius': ['step', ['get', 'point_count'], 11, 10, 14, 30, 17], 'circle-color': '#fff', 'circle-stroke-color': '#2b2622', 'circle-stroke-width': 2 } },
  { id: 'spot-counts', source: 'spots', type: 'symbol', filter: isCluster, layout: { ...FONT, 'text-field': ['get', 'point_count'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#2b2622' } },
] as unknown as LayerSpecification[];
