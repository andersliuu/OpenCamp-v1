import type { LayerSpecification } from 'maplibre-gl';
import { BIG, type Camp } from './geo/crags.ts';
import type { Agency, PinKind, Status } from './types.ts';

export const AGENCY: Record<Agency, string> = { BLM: 'BLM', USFS: 'National Forest' };

/** label: in the map key. answer: the reply to "can I camp here?". short: under a swatch on a phone. */
export const STATUS: Record<Status, { label: string; short: string; answer: string; meaning: string }> = {
  open: { label: 'Open', short: 'Open', answer: 'Open to camping', meaning: 'The usual rules apply.' },
  'walk-in': { label: 'Walk-in', short: 'Walk-in', answer: 'Walk-in only', meaning: 'Wilderness or study area. No motor vehicles.' },
  check: { label: 'Check first', short: 'Check', answer: 'Check first', meaning: 'Camping is limited: to set places, by permit, or where posted.' },
  no: { label: 'No camping', short: 'No', answer: 'No camping', meaning: 'A closed area, a day-use site, or too close to a campground.' },
};

/** Closed land of a conservation area, in a red of its own: the answer is "No camping" there too. */
export const NCA = { label: 'No camping, Red Rock Canyon', meaning: 'Closed by its own rules, except the campground and places with a sign that allows camping.' };

/** Not a status either: the ground of an established campground, whatever keeps dispersed camping away from it. See geo/camp.ts. */
export const CAMP = { label: 'Campground', answer: 'Established campground', meaning: 'Camp in its sites. It may charge a fee or take reservations.', rule: 'Camp only in its own sites. It may charge a fee, take reservations or close for the season, so check before you go.' };

/** Land that no rule closes, but where the rules are not confirmed or some closures are not drawn. Not a status: see geo/doubt.ts. */
export const UNSURE = { label: 'Not checked', short: 'Unsure', meaning: 'Rules not confirmed, or closures missing from this map. Look them up before you camp.' };

export const UNMAPPED = 'Some closures here are not on this map. Check before you go.';

export const MILITARY = { label: 'Military', short: 'Military', answer: 'Closed: military land', meaning: 'Closed to the public.' };

export const PARK = { label: 'Park', short: 'Park', answer: 'Park rules apply', band: 'National Park Service or wildlife refuge land', meaning: 'A national park or wildlife refuge, with camping rules of its own.' };

// Drawn at LAND_OPACITY, so terrain shading shows through. style.css has the same colours as they look on white.
const GREEN = '#007a2e';
// National Forest land: the yellow-green of Forest Service maps, so it is neither BLM's green nor the topo map's woodland.
const FOREST = '#8aa81c';
const YELLOW = '#f6c945'; // like red, drawn a little fainter than the green
export const LAND_OPACITY = { topo: 0.42, imagery: 0.37, none: 0.47 };
const OCHRE = '#a8690f';
const VIOLET = '#4b3fb0';
const RED = '#cf1f2e';
const BRICK = '#8f2413'; // conservation areas: broad bands over a darker, browner red

const svg = (w: number, h: number, body: string, scale = 1) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;

const TILES: Record<Exclude<Status, 'open'> | 'nca' | 'military' | 'unsure', [size: number, body: string]> = {
  // Broken lines, level: the only pattern that does not lean, over a green that is hardly there.
  unsure: [16, '<path d="M1.5 4h6M9.5 12h6" stroke="#26352b" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>'],
  check: [12, `<path d="M-3 3 3-3M0 12 12 0M9 15 15 9" stroke="${OCHRE}" stroke-width="1.3" opacity=".7"/>`],
  'walk-in': [8, `<g fill="${VIOLET}"><circle cx="2" cy="2" r="1.15"/><circle cx="6" cy="6" r="1.15"/></g>`],
  no: [10, `<path d="M-2 2 2-2M0 10 10 0M8 12 12 8M-2 8 2 12M0 0 10 10M8-2 12 2" stroke="${RED}" stroke-width="1.5"/>`],
  nca: [20, `<path d="M-5 5 5-5M0 20 20 0M15 25 25 15" stroke="${BRICK}" stroke-width="5" opacity=".75"/>`],
  // Bold, grey, and leaning the other way from "check first".
  military: [14, '<path d="M-4 10 4 18M-3-3 17 17M10-4 18 4" stroke="#3f4247" stroke-width="3.4" opacity=".62"/>'],
};

/** The same patterns for the dark map: lighter lines, as they lie on dark ground. */
const DARK_TILES: typeof TILES = {
  unsure: [16, '<path d="M1.5 4h6M9.5 12h6" stroke="#dfe6e1" stroke-width="1.3" stroke-linecap="round" opacity=".5"/>'],
  check: [12, '<path d="M-3 3 3-3M0 12 12 0M9 15 15 9" stroke="#e0a63c" stroke-width="1.3" opacity=".75"/>'],
  'walk-in': [8, '<g fill="#beb6ff"><circle cx="2" cy="2" r="1"/><circle cx="6" cy="6" r="1"/></g>'],
  no: [10, '<path d="M-2 2 2-2M0 10 10 0M8 12 12 8M-2 8 2 12M0 0 10 10M8-2 12 2" stroke="#e58a93" stroke-width="1.2"/>'],
  nca: [20, '<path d="M-5 5 5-5M0 20 20 0M15 25 25 15" stroke="#e0553a" stroke-width="5" opacity=".6"/>'],
  military: [14, '<path d="M-4 10 4 18M-3-3 17 17M10-4 18 4" stroke="#a7adb4" stroke-width="3" opacity=".5"/>'],
};

const HEART = 'M14 33C5 25 2 19.5 2 13A6.6 6.6 0 0 1 14 9.2 6.6 6.6 0 0 1 26 13C26 19.5 23 25 14 33Z';
const heart = (inside = '') => `<path d="${HEART}" fill="#fff" stroke="#2b2622" stroke-width="3.6" stroke-linejoin="round"/><path d="${HEART}" fill="#d81b74" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>${inside}`;
const mark = (d: string) => heart(`<path d="${d}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`);

/** Every saved spot is a pink heart. The mark inside says what applies there; none means neither BLM nor National Forest land. */
export const PINS: Record<PinKind, { label: string; svg: string }> = {
  open: { label: STATUS.open.label, svg: mark('M9 17l3.6 3.6 6.6-7.4') },
  unsure: { label: UNSURE.label, svg: mark('M10.6 13.6a3.4 3.4 0 1 1 4.9 3c-1 .5-1.5 1.1-1.5 2.2M14 23.4v.01') },
  'walk-in': { label: STATUS['walk-in'].label, svg: mark('M8.5 17h.01M14 17h.01M19.5 17h.01') },
  check: { label: STATUS.check.label, svg: mark('M14 12.5v6.5M14 23.6v.01') },
  no: { label: STATUS.no.label, svg: mark('M10.2 13.4l7.6 7.6M17.8 13.4l-7.6 7.6') },
  campground: { label: 'Campground', svg: heart('<path d="M14 11.5 21 23H16.4L14 18.6 11.6 23H7Z" fill="#fff"/>') },
  other: { label: 'Other land', svg: heart() },
};
const pinSvg = (kind: PinKind, scale: number) => svg(28, 35, PINS[kind].svg, scale);
export const pinUrl = (kind: PinKind) => pinSvg(kind, 1);

/** Water and services: white marks on small square signs, unlike anything else on the map. All in ink except drinking water, which is the one worth spotting from afar. Springs are only an outline, as they may be dry. */
const INK = '#1b2420';
const SIGN: Record<'water' | 'dump' | 'gas' | 'propane' | 'trash' | 'spring', { label: string; colour: string; mark: string }> = {
  water: { label: 'Drinking water', colour: '#1667b7', mark: '<path d="M10 4.2c2.6 3.3 3.9 5.4 3.9 7.4a3.9 3.9 0 0 1-7.8 0c0-2 1.3-4.1 3.9-7.4Z" fill="#fff"/>' },
  dump: { label: 'RV dump stations', colour: INK, mark: '<path d="M4 6h8v6H4ZM12 8h2.6l1.4 2v2h-4" fill="#fff"/><circle cx="7" cy="13" r="1.5" fill="#fff"/><circle cx="13.5" cy="13" r="1.5" fill="#fff"/>' },
  gas: { label: 'Gas', colour: INK, mark: '<path d="M5.5 15V5.5h6V15M4.5 15h8M11.5 9h1.6v3.6a1.1 1.1 0 0 0 2.2 0V8L13.6 6.2M7.2 7.4h2.6" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>' },
  propane: { label: 'Propane', colour: INK, mark: '<path d="M10.4 4c.5 2.6 3.6 4 3.6 7.4A4 4 0 0 1 6 11.6c0-1.9 1-2.7 1.6-4 .6.7 1 1.2 1.2 2 .9-1.5 1.5-3.2 1.6-5.6Z" fill="#fff"/>' },
  trash: { label: 'Trash', colour: INK, mark: '<path d="M5.5 6.5h9M8.5 6.3V5h3v1.3M6.5 6.5l.6 8.5h5.8l.6-8.5M8.8 9v3.6M11.2 9v3.6" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>' },
  spring: { label: 'Springs', colour: '#fff', mark: '<path d="M10 4.6c2.4 3.1 3.6 5 3.6 6.9a3.6 3.6 0 0 1-7.2 0c0-1.9 1.2-3.8 3.6-6.9Z" fill="none" stroke="#1667b7" stroke-width="1.5"/>' },
};
export type Sign = keyof typeof SIGN;
export const SIGNS = Object.keys(SIGN) as Sign[];
export const signLabel = (sign: Sign) => SIGN[sign].label;
const signSvg = (sign: Sign, scale: number) => svg(20, 20, `<rect x="1" y="1" width="18" height="18" rx="4" fill="${SIGN[sign].colour}" stroke="${sign === 'spring' ? '#1667b7' : '#fff'}" stroke-width="1.5"/>${SIGN[sign].mark}`, scale);
export const signUrl = (sign: Sign) => signSvg(sign, 1);

/**
 * Climbing crags: a small rock. White with a tent in it where open land is close enough to camp at the crag, only an outline where it is a drive away,
 * small and grey where it is neither. White and ink together, like the signs, so each reads the same on the light map and the dark one.
 */
const ROCK = 'M4.4 14.6 3.4 9.4 7 4.4 13.2 3.4 16.8 8 15.6 14.6 10 16.8Z';
const rock = (width: number, colour: string, fill = 'none') => `<path d="${ROCK}" fill="${fill}" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round"/>`;
export const CRAG: Record<Camp, { label: string; svg: string }> = {
  camp: { label: 'Open land within 2 mi', svg: `${rock(3.6, '#fff', '#fff')}${rock(1.5, INK, '#fff')}<path d="M10 6.4 13.3 12.6H6.7Z" fill="${INK}"/>` },
  near: { label: 'Within 15 mi', svg: `${rock(4, '#fff')}${rock(1.7, INK)}` },
  far: { label: 'Farther', svg: `<g transform="translate(3.5 3.5) scale(.65)">${rock(2, '#fff', '#7b827e')}</g>` },
};
const cragSvg = (camp: Camp, scale: number) => svg(20, 20, CRAG[camp].svg, scale);
export const cragMarkUrl = (camp: Camp) => cragSvg(camp, 1);
/** Several crags on one point: a larger rock with their number on it, as Mountain Project's map has its numbered rings. White still means open land is close; ink, a drive away; grey, neither. */
const STACK: Record<Camp, { fill: string; size: number }> = { camp: { fill: '#fff', size: 1.4 }, near: { fill: INK, size: 1.4 }, far: { fill: '#7b827e', size: 1.2 } };
const stackSvg = (camp: Camp, scale: number, number = '') => svg(28, 28, `<g transform="translate(14 14) scale(${STACK[camp].size}) translate(-10.1 -10.1)">${rock(3.4, '#fff', '#fff')}${rock(1.3, camp === 'far' ? '#fff' : INK, STACK[camp].fill)}</g>${number}`, scale);
/** For the map key, where nothing writes the number on it. */
export const cragStackUrl = () => stackSvg('camp', 1, `<text x="14" y="18.2" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="${INK}">3</text>`);

/** Drawn at twice the size, for Retina screens. BLM's own campgrounds are small plain triangles. */
export const MAP_IMAGES: [id: string, url: string][] = [
  ...Object.entries(TILES).map(([status, [size, tile]]): [string, string] => [status, svg(size, size, tile, 2)]),
  ...Object.entries(DARK_TILES).map(([status, [size, tile]]): [string, string] => [`${status}-dark`, svg(size, size, tile, 2)]),
  ...(Object.keys(PINS) as PinKind[]).map((kind): [string, string] => [`pin-${kind}`, pinSvg(kind, 2)]),
  ...SIGNS.map((sign): [string, string] => [`sign-${sign}`, signSvg(sign, 2)]),
  ...(Object.keys(CRAG) as Camp[]).flatMap((camp): [string, string][] => [[`crag-${camp}`, cragSvg(camp, 2)], [`crag-${camp}-stack`, stackSvg(camp, 2)]]),
  ['recsite-camp', svg(16, 15, '<path d="M8 2 14.5 13.5H1.5Z" fill="#0b5a26" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>', 2)],
];

/** The same colours and patterns for the legend and the panel: see .land in style.css. */
export function setCssPatterns(): void {
  const { style } = document.documentElement;
  for (const [name, tiles] of [['light', TILES], ['dark', DARK_TILES]] as const) for (const [status, [size, tile]] of Object.entries(tiles)) style.setProperty(`--${status}-${name}`, `url("${svg(size, size, tile)}")`);
}

const ncaOnly = ['to-boolean', ['get', 'nca']] as const;
const byStatus = (status: Status) => (status === 'no' ? ['all', ['==', ['get', 'status'], 'no'], ['!', ncaOnly]] : ['==', ['get', 'status'], status]);
const isCampground = ['in', 'Camp', ['slice', ['get', 'type'], 0, 4]] as const;
const FONT = { 'text-font': ['Geist'] };
const halo = { 'text-color': '#2b2622', 'text-halo-color': '#fff', 'text-halo-width': 1.5 };
// From zoom 7: at state scale the edges of small parcels would bury their patterns.
const edge = (status: Status, colour: string) => ({ id: `${status}-edge`, source: 'land', 'source-layer': 'zones', type: 'line', minzoom: 7, filter: byStatus(status), paint: { 'line-color': colour, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 9, 0.8, 11, 1.8], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.45, 10, 0.9] } });
const byAgency = ['match', ['get', 'agency'], 'USFS', FOREST, GREEN];
const pattern = (status: Status, opacity: number) => ({ id: status, source: 'land', 'source-layer': 'zones', type: 'fill', filter: byStatus(status), paint: { 'fill-pattern': status, 'fill-opacity': opacity } });

/** Bottom to top. The source layers are those of land.pmtiles; the images are MAP_IMAGES. */
export const LAND_LAYERS = [
  // The neighbouring states stay readable, but step back.
  { id: 'outside', source: 'land', 'source-layer': 'outside', type: 'fill', paint: { 'fill-color': '#fff', 'fill-opacity': 0.4 } },
  { id: 'parks', source: 'land', 'source-layer': 'parks', type: 'fill', paint: { 'fill-color': '#e0559f', 'fill-opacity': 0.3 } },
  { id: 'parks-edge', source: 'land', 'source-layer': 'parks', type: 'line', paint: { 'line-color': '#b0307a', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 10, 1.5] } },
  { id: 'open', source: 'land', 'source-layer': 'open', type: 'fill', filter: ['!', ['has', 'unsure']], paint: { 'fill-color': byAgency, 'fill-opacity': LAND_OPACITY.topo } },
  { id: 'unsure-fill', source: 'land', 'source-layer': 'open', type: 'fill', filter: ['has', 'unsure'], paint: { 'fill-color': byAgency, 'fill-opacity': 0.16 } },
  { id: 'unsure', source: 'land', 'source-layer': 'open', type: 'fill', filter: ['has', 'unsure'], paint: { 'fill-pattern': 'unsure', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.3, 11, 0.8] } },
  { id: 'zones', source: 'land', 'source-layer': 'zones', type: 'fill', paint: { 'fill-color': ['case', ncaOnly, `${BRICK}e0`, ['match', ['get', 'status'], 'check', `${YELLOW}e0`, 'no', `${RED}e0`, byAgency]], 'fill-opacity': LAND_OPACITY.topo } },
  // One green for both agencies, stronger than open land's, so that a campground stands out from the forest around it.
  { id: 'camps', source: 'land', 'source-layer': 'camps', type: 'fill', paint: { 'fill-color': GREEN, 'fill-opacity': 0.6 } },
  { id: 'camps-edge', source: 'land', 'source-layer': 'camps', type: 'line', minzoom: 9, paint: { 'line-color': '#0b5a26', 'line-width': 1.5 } },
  pattern('walk-in', 0.75),
  pattern('check', 1),
  pattern('no', 0.9),
  { ...pattern('no', 0.9), id: 'nca', filter: ncaOnly, paint: { 'fill-pattern': 'nca', 'fill-opacity': 0.9 } },
  { id: 'military-fill', source: 'land', 'source-layer': 'military', type: 'fill', paint: { 'fill-color': '#7d8087', 'fill-opacity': 0.4 } },
  { id: 'military', source: 'land', 'source-layer': 'military', type: 'fill', paint: { 'fill-pattern': 'military', 'fill-opacity': 0.6 } },
  { id: 'military-edge', source: 'land', 'source-layer': 'military', type: 'line', paint: { 'line-color': '#3f4247', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 10, 2] } },
  { id: 'land-outline', source: 'land', 'source-layer': 'land', type: 'line', minzoom: 9, paint: { 'line-color': ['match', ['get', 'agency'], 'USFS', '#4d5f0c', '#0f3f20'], 'line-width': 0.8 } },
  edge('walk-in', VIOLET),
  edge('check', OCHRE),
  edge('no', RED),
  { ...edge('no', BRICK), id: 'nca-edge', filter: ncaOnly },
  // Only up close: in the desert's checkerboard it goes around every square, and from afar that buried the land itself.
  { id: 'special-rules', source: 'land', 'source-layer': 'special', type: 'line', minzoom: 11, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#143d1c', 'line-width': 1.5, 'line-dasharray': [0.1, 2.5], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.4, 12.5, 0.9] } },
  { id: 'unmapped', source: 'land', 'source-layer': 'unmapped', type: 'line', minzoom: 6, paint: { 'line-color': '#d97706', 'line-width': 1.8, 'line-dasharray': [5, 3] } },
  { id: 'offices', source: 'land', 'source-layer': 'offices', type: 'line', paint: { 'line-color': '#6f6a62', 'line-width': 1, 'line-dasharray': [4, 2], 'line-opacity': 0.6 } },
  { id: 'office-names', source: 'land', 'source-layer': 'labels', filter: ['==', ['get', 'kind'], 'office'], type: 'symbol', minzoom: 7, maxzoom: 10, layout: { ...FONT, 'text-field': ['get', 'text'], 'text-size': 12, 'text-max-width': 8 }, paint: { ...halo, 'text-color': '#6f6a62', 'text-opacity': 0.85 } },
] as unknown as LayerSpecification[];

/** Names along the lines of roads. The number too once there is room, as the signs on dirt roads often have only that. */
const ALONG = { ...FONT, 'symbol-placement': 'line', 'symbol-spacing': 280, 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 14, 13], 'text-max-angle': 55, 'text-padding': 4 };
/** Dirt roads wind too much for that: their names lie straight on their straightest stretch, each from the zoom where it has room. See pipeline/roadLabels.ts. */
const roomFor = (zoom: number, text: unknown) => ['case', ['<=', ['get', 'from'], zoom], text, ''];
const named = ['get', 'name'], numbered = ['case', ['has', 'num'], ['concat', ['get', 'name'], '  ', ['get', 'num']], ['get', 'name']];
const dirtName = { ...FONT, 'text-field': ['step', ['zoom'], roomFor(11, named), 12, roomFor(12, named), 13, roomFor(13, named), 14, numbered], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10.5, 15, 13], 'text-rotate': ['get', 'angle'], 'text-rotation-alignment': 'map', 'text-padding': 3, 'text-max-width': 40, 'symbol-sort-key': ['get', 'from'] };
const onLine = (colour: string) => ({ 'text-color': colour, 'text-halo-color': '#fff', 'text-halo-width': 2 });
const firstRef = ['let', 'end', ['index-of', ';', ['get', 'ref']], ['case', ['<', ['var', 'end'], 0], ['get', 'ref'], ['slice', ['get', 'ref'], 0, ['var', 'end']]]];
/** Highways and other main roads: the number from afar, the name as well up close. */
export const ROAD_NAMES = {
  id: 'road-names', source: 'roads-saved', 'source-layer': 'roads', type: 'symbol', minzoom: 7,
  layout: { ...ALONG, 'text-field': ['step', ['zoom'], ['case', ['has', 'ref'], firstRef, ''], 11, ['case', ['all', ['has', 'ref'], ['has', 'name']], ['concat', firstRef, '  ', ['get', 'name']], ['has', 'ref'], firstRef, ['coalesce', ['get', 'name'], '']]] },
  paint: onLine('#7a1d12'),
} as unknown as LayerSpecification;

// Dark brown dashes on a white casing, as BLM's own server drew them: unlike the red no-camping pattern and the topo map's red roads, and visible on imagery.
const ROUTES = [
  { id: 'blm-roads-case', source: 'blm-routes', 'source-layer': 'routes', type: 'line', minzoom: 9, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2.2, 12, 4.2], 'line-opacity': 0.84 } },
  { id: 'blm-roads', source: 'blm-routes', 'source-layer': 'routes', type: 'line', minzoom: 9, paint: { 'line-color': '#4a2410', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.1, 12, 2.1], 'line-dasharray': [2.6, 1.6] } },
];

/** Above the USGS roads, which often trace the same lines: the roads on the Motor Vehicle Use Maps, campgrounds and other sites, and the warning about missing closures. */
export const ABOVE_ROADS = [
  // Dots along the road, as on the printed maps: here a vehicle may leave it by more than its own length.
  { id: 'forest-roads-far', source: 'forest-roads', 'source-layer': 'roads', type: 'line', minzoom: 10, filter: ['get', 'far'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#c2410c', 'line-width': 7, 'line-dasharray': [0.1, 2.2] } },
  { id: 'forest-roads-case', source: 'forest-roads', 'source-layer': 'roads', type: 'line', minzoom: 9, paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2.2, 12, 4.6], 'line-opacity': 0.8 } },
  { id: 'forest-roads', source: 'forest-roads', 'source-layer': 'roads', type: 'line', minzoom: 9, paint: { 'line-color': ['case', ['get', 'seasonal'], '#a0775a', '#4a2410'], 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.1, 12, 2.4] } },
  ...ROUTES,
  { id: 'blm-route-names', source: 'blm-routes', 'source-layer': 'names', type: 'symbol', minzoom: 11, layout: dirtName, paint: onLine('#4a2410') },
  { id: 'forest-road-names', source: 'forest-roads', 'source-layer': 'names', type: 'symbol', minzoom: 11, layout: dirtName, paint: onLine('#4a2410') },
  // Over every road: a campground lies on one, and its line would cross out the sign.
  { id: 'recsites', source: 'land', 'source-layer': 'sites', type: 'circle', minzoom: 11, filter: ['!', isCampground], paint: { 'circle-radius': 3, 'circle-color': '#6f6a62', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } },
  { id: 'campgrounds', source: 'land', 'source-layer': 'sites', type: 'symbol', minzoom: 9, filter: isCampground, layout: { 'icon-image': 'recsite-camp', 'icon-allow-overlap': true } },
  { id: 'recsite-names', source: 'land', 'source-layer': 'sites', type: 'symbol', minzoom: 12, layout: { ...FONT, 'text-field': ['get', 'name'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, 0.7], 'text-optional': true }, paint: halo },
  { id: 'unmapped-names', source: 'land', 'source-layer': 'labels', type: 'symbol', minzoom: 8, filter: ['==', ['get', 'kind'], 'unmapped'], layout: { ...FONT, 'text-field': ['get', 'text'], 'text-size': 13, 'text-max-width': 11 }, paint: { ...halo, 'text-color': '#8a3d06', 'text-halo-width': 2 } },
] as unknown as LayerSpecification[];

/** Main roads and town names from OpenStreetMap. On the light map they show only while the USGS servers do not answer; on the dark one the highways always do: see DARK. */
const ROAD_WIDTH = ['match', ['get', 'highway'], ['motorway', 'trunk'], 2.4, 'primary', 1.9, 'secondary', 1.4, 1];
const hidden = { visibility: 'none' };
/** The same lines out of two files: up to zoom 9 the highways, joined and simplified; from there every main road. */
const roadLines = (suffix: string, paint: object) => [
  { id: `highways${suffix}`, source: 'highways', 'source-layer': 'roads', type: 'line', maxzoom: 9, layout: { ...hidden, 'line-cap': 'round', 'line-join': 'round' }, paint },
  { id: `saved-roads${suffix}`, source: 'roads-saved', 'source-layer': 'roads', type: 'line', minzoom: 9, layout: { ...hidden, 'line-cap': 'round', 'line-join': 'round' }, paint },
];
export const SAVED_LAYERS = [
  ...roadLines('-case', { 'line-color': '#fff', 'line-width': ['+', ROAD_WIDTH, 2], 'line-opacity': 0.8 }),
  ...roadLines('', { 'line-color': ['match', ['get', 'highway'], ['motorway', 'trunk'], '#8a2a1c', '#55504a'], 'line-width': ROAD_WIDTH }),
  { id: 'saved-places', source: 'roads-saved', 'source-layer': 'places', type: 'symbol', minzoom: 11, layout: { ...hidden, ...FONT, 'text-field': ['get', 'name'], 'text-size': ['match', ['get', 'place'], 'city', 16, 'town', 14, 13], 'text-max-width': 8 }, paint: { ...halo, 'text-halo-width': 2 } },
] as unknown as LayerSpecification[];

/** One layer per kind, so that each can be switched off. Where signs would overlap, the more important ones win. */
export const SIGN_LAYERS = [...SIGNS].reverse().map((sign) => ({
  // Springs crowd the map, so they wait for zoom 13, and being first in the list they give way to everything else.
  id: `sign-${sign}`, source: 'services', type: 'symbol', minzoom: sign === 'spring' ? 13 : 10, filter: ['==', ['get', 'sign'], sign],
  layout: { ...FONT, 'icon-image': `sign-${sign}`, 'text-field': ['step', ['zoom'], '', 13, sign === 'spring' ? 'Spring (untreated, may be dry)' : ['get', 'name']], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 1], 'text-optional': true, 'text-max-width': 8 },
  paint: halo,
})) as unknown as LayerSpecification[];

/**
 * Zoomed out, only the crags with more than BIG routes; the rest wait for zoom 10, like the signs. Where marks would overlap, the one with more routes wins.
 * A mark for several crags on one point carries their number and counts all their routes; it lies over the single ones.
 */
const several = ['>', ['get', 'n'], 1], sorted = { 'symbol-sort-key': ['-', ['get', 'routes']] };
const SIZES: [name: string, minzoom: number, filter: unknown][] = [['small', 10, ['<=', ['get', 'routes'], BIG]], ['big', 7, ['>', ['get', 'routes'], BIG]]];
const nameBelow = (offset: number) => ({ 'text-field': ['step', ['zoom'], '', 13, ['get', 'name']], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, offset], 'text-max-width': 8 });
export const CRAG_LAYERS = [
  ...SIZES.map(([size, minzoom, filter]) => ({
    id: `crags-${size}`, source: 'crags', type: 'symbol', minzoom, filter: ['all', ['!', several], filter],
    layout: { ...FONT, ...sorted, 'icon-image': ['concat', 'crag-', ['get', 'camp']], ...nameBelow(0.9), 'text-optional': true }, paint: halo,
  })),
  ...SIZES.map(([size, minzoom, filter]) => ({
    id: `crag-stacks-${size}`, source: 'crags', type: 'symbol', minzoom, filter: ['all', several, filter],
    layout: { ...FONT, ...sorted, 'icon-image': ['concat', 'crag-', ['get', 'camp'], '-stack'], 'text-field': ['to-string', ['get', 'n']], 'text-size': 11, 'text-offset': [0, 0.08] },
    paint: { 'text-color': ['match', ['get', 'camp'], 'camp', INK, '#fff'] },
  })),
  // The number is the mark's own text, so the name of the place is a layer of its own.
  { id: 'crag-stack-names', source: 'crags', type: 'symbol', minzoom: 13, filter: several, layout: { ...FONT, ...sorted, ...nameBelow(1.4) }, paint: halo },
] as unknown as LayerSpecification[];
/** With Camp and climb pressed: only the crags with open land within reach. */
export const NEAR_CAMPING = ['!=', ['get', 'camp'], 'far'];

const isCluster = ['has', 'point_count'];
export const SPOT_LAYERS = [
  { id: 'spots', source: 'spots', type: 'symbol', filter: ['!', isCluster], layout: { 'icon-image': ['concat', 'pin-', ['get', 'pin']], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
  { id: 'spot-clusters', source: 'spots', type: 'circle', filter: isCluster, paint: { 'circle-radius': ['step', ['get', 'point_count'], 11, 10, 14, 30, 17], 'circle-color': '#fff', 'circle-stroke-color': '#2b2622', 'circle-stroke-width': 2 } },
  { id: 'spot-counts', source: 'spots', type: 'symbol', filter: isCluster, layout: { ...FONT, 'text-field': ['get', 'point_count'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': '#2b2622' } },
] as unknown as LayerSpecification[];

// The dark map. The topo map is a picture of black lines on white, so it is turned inside out: its darkest becomes light and its white the ground, while blue
// stays blue (half a turn of the colours undoes what turning inside out does to them). Compared at zoom 6, 9, 12 and 14: names and contours read the same.
const NIGHT = { 'raster-brightness-min': 0.82, 'raster-brightness-max': 0.125, 'raster-hue-rotate': 180, 'raster-saturation': -0.45, 'raster-contrast': 0.18 };
/** The USGS road lines, which lie over the land colours. Their own thin grey is lost on those, so they are drawn near white on dark ground and photographs, and darker on the light map. Zoomed out, a little fainter, or a city is one block of them. */
const ROAD_FADE = ['interpolate', ['linear'], ['zoom'], 9, 0.7, 12, 1];
export const ROADS_BRIGHT = { 'raster-saturation': -1, 'raster-contrast': 0, 'raster-brightness-min': 1, 'raster-brightness-max': 0.8, 'raster-opacity': ROAD_FADE };
export const ROADS_DEEP = { 'raster-saturation': 0, 'raster-contrast': 0.3, 'raster-brightness-min': 0, 'raster-brightness-max': 0.6, 'raster-opacity': ROAD_FADE };
const DARK_LINE = '#0c1410', LIGHT_LINE = '#e9eeea';
/** The red of highways on dark ground: at least 3:1 against every kind of land there, which the USGS map's own dull red is not. */
const HIGHWAY = '#ff675c';
const darkHalo = { 'text-color': '#dfe6e1', 'text-halo-color': DARK_LINE };
const darkAgency = ['match', ['get', 'agency'], 'USFS', '#6d791b', '#28835a'];
// OpenStreetMap's classes for what the USGS map draws red. A secondary road counts when it has a number; the others are mostly city streets.
const isHighway = ['any', ['match', ['get', 'highway'], ['motorway', 'trunk', 'primary'], true, false], ['all', ['==', ['get', 'highway'], 'secondary'], ['has', 'ref']]];
const byZoom = (low: number, high: number) => ['interpolate', ['linear'], ['zoom'], 5, ['*', ROAD_WIDTH, low], 9, ROAD_WIDTH, 14, ['*', ROAD_WIDTH, high]];
const DARK_CASE = { 'line-color': DARK_LINE, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, ['+', ['*', ROAD_WIDTH, 0.55], 0.8], 9, ['+', ROAD_WIDTH, 1.6], 14, ['+', ['*', ROAD_WIDTH, 1.6], 3]], 'line-opacity': 0.9 };
const DARK_ROADS = { 'line-color': ['case', isHighway, HIGHWAY, '#a9b4ad'], 'line-width': byZoom(0.55, 1.6) };

/** What each layer changes on the dark map; everything else about it stays. Taking a colour out of here gives the light map's back. */
export const DARK: Record<string, Record<string, unknown>> = {
  background: { 'background-color': '#111614' },
  topo: NIGHT, 'topo-saved': NIGHT,
  nearest: { 'line-color': LIGHT_LINE },
  outside: { 'fill-color': DARK_LINE, 'fill-opacity': 0.5 },
  parks: { 'fill-color': '#a8437e', 'fill-opacity': 0.24 }, 'parks-edge': { 'line-color': '#d983b2' },
  open: { 'fill-color': darkAgency }, 'unsure-fill': { 'fill-color': darkAgency }, unsure: { 'fill-pattern': 'unsure-dark' }, zones: { 'fill-color': ['case', ncaOnly, '#6e2014', ['match', ['get', 'status'], 'check', '#97700f', 'no', '#a82f3c', darkAgency]] },
  camps: { 'fill-color': '#2f9e63' }, 'camps-edge': { 'line-color': '#8fe0b4' },
  'walk-in': { 'fill-pattern': 'walk-in-dark' }, check: { 'fill-pattern': 'check-dark' }, no: { 'fill-pattern': 'no-dark' }, nca: { 'fill-pattern': 'nca-dark' }, military: { 'fill-pattern': 'military-dark' },
  'military-fill': { 'fill-color': '#4b5158' }, 'military-edge': { 'line-color': '#a7adb4' },
  'land-outline': { 'line-color': ['match', ['get', 'agency'], 'USFS', '#aebb52', '#6cc79c'] },
  'walk-in-edge': { 'line-color': '#a79df5' }, 'check-edge': { 'line-color': '#dca23a' }, 'no-edge': { 'line-color': '#ea7f8a' }, 'nca-edge': { 'line-color': '#ff8a66' },
  'special-rules': { 'line-color': '#a6e6c6' }, unmapped: { 'line-color': '#f2a33a' },
  offices: { 'line-color': '#8f9a94' }, 'office-names': { ...darkHalo, 'text-color': '#a9b4ad' },
  recsites: { 'circle-color': '#c5cec8', 'circle-stroke-color': DARK_LINE }, 'recsite-names': darkHalo,
  'forest-roads-far': { 'line-color': '#ff9f5a' }, 'forest-roads-case': { 'line-color': DARK_LINE }, 'forest-roads': { 'line-color': ['case', ['get', 'seasonal'], '#c0a184', '#f0cfa8'] },
  'blm-roads-case': { 'line-color': DARK_LINE }, 'blm-roads': { 'line-color': '#f0cfa8' }, 'unmapped-names': { 'text-color': '#f2b56a', 'text-halo-color': DARK_LINE },
  'highways-case': DARK_CASE, 'saved-roads-case': DARK_CASE, highways: DARK_ROADS, 'saved-roads': DARK_ROADS,
  'saved-places': darkHalo, 'road-names': { ...darkHalo, 'text-color': '#ffd3cc' }, 'forest-road-names': { ...darkHalo, 'text-color': '#ffe3bd' }, 'blm-route-names': { ...darkHalo, 'text-color': '#ffe3bd' },
  // Not the numbers on the marks for several crags: they are written on the mark, not on the map.
  ...Object.fromEntries([...SIGN_LAYERS, ...CRAG_LAYERS.filter(({ id }) => !id.startsWith('crag-stacks-'))].map(({ id }) => [id, darkHalo])),
};
/** Always on the dark map, the highways only; with the USGS roads down, the smaller main roads too. */
export const HIGHWAYS_ONLY = isHighway;
