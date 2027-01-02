import { area, bbox, bboxClip, booleanPointInPolygon, circle, difference, featureCollection, flatten, intersect, point, pointOnFeature, polygon, union } from '@turf/turf';
import type { Feature, FeatureCollection, MultiPolygon, Point, Polygon } from 'geojson';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { blocksCamp, CAMP_RADIUS, isCampRule } from '../src/geo/camp.ts';
import { doubtAt } from '../src/geo/doubt.ts';
import { LandIndex, type IndexFile } from '../src/geo/landIndex.ts';
import { pack } from '../src/geo/packed.ts';
import { contains, isSliver, toPieces } from '../src/geo/pieces.ts';
import { FORESTS } from '../src/forests.ts';
import type { Agency, LngLat, Restriction, Status } from '../src/types.ts';
import type { ManifestEntry } from './download.ts';
import { INSTALLATIONS, PUBLIC_LAKES } from './installations.ts';
import { displayName, roadName } from './names.ts';
import { OFFICES } from './offices.ts';
import { roadLabels } from './roadLabels.ts';
import { CA_BBOX, SOURCES } from './sources.ts';

type Poly = Polygon | MultiPolygon;
type PolyFeature = Feature<Poly, any>;
export type RestrictionFeature = Feature<Poly, Restriction & { source: string }>;
type OfficeFeature = Feature<Poly, { name: string; url: string }>;
type DistrictFeature = Feature<Poly, { forest: string; district: string; rules?: Restriction[]; unmapped?: true }>;
export interface Override {
  match: { source?: string; name?: string; fieldOffice?: string; forest?: string; district?: string };
  status?: Status;
  note: string;
  sourceUrl: string;
  checkedOn: string;
  expires?: string; // the last day of the order, if it has one
  unmapped?: true; // a closure the map cannot draw: open land there does not answer "Open to camping", and a district gets an outline
}

const STATUSES: Status[] = ['open', 'walk-in', 'check', 'no'];
const SPECIAL_RULES = 'Special rules may apply here. Rules not confirmed, call the field office.';

export function restrictionFor(key: string, props: Record<string, unknown>): Restriction | null {
  const name = (field: string) => String(props[field] ?? '').trim();
  switch (key) {
    case 'wilderness':
      return { kind: 'wilderness', name: name('NLCS_NAME'), status: 'walk-in', note: 'Wilderness: no motor vehicles.' };
    case 'wsa':
      return { kind: 'wsa', name: name('NLCS_NAME'), status: 'walk-in', note: 'Wilderness study area: treat as no motor vehicles.' };
    case 'acec':
      return { kind: 'acec', name: name('ACEC_NAME'), status: 'open', note: SPECIAL_RULES };
    case 'nlcs':
      return { kind: 'nlcs', name: name('NCA_NAME'), status: 'open', note: SPECIAL_RULES };
    case 'rma':
      return props.RMA_DSG === 'SRMA' ? { kind: 'srma', name: name('RMA_Name'), status: 'open', note: SPECIAL_RULES } : null;
    case 'closure':
      return {
        kind: 'closure', name: 'West Mojave court-ordered route closure', status: 'check',
        note: 'BLM routes here are closed to recreational driving by court order (since March 24, 2026). County roads and highways remain open. Check the BLM page before driving in. '
          + 'The boundary is federal tortoise habitat and is approximate at its east end near Twentynine Palms, where it was read off a BLM map. Checked December 10, 2026.',
        sourceUrl: 'https://www.blm.gov/california/wmrnp',
      };
    case 'fswild':
      return { kind: 'wilderness', name: name('wildernessname'), status: 'walk-in', note: 'Wilderness: no motor vehicles. Many need an overnight permit; ask the ranger district.' };
    case 'inyo': {
      const what = name('OwnerDescr');
      return { kind: 'override', name: what === 'USFS Restricted Recreation Area' ? 'Inyo recreation restriction area' : what, status: 'no', note: 'No dispersed camping here. Camp only in a developed campground or a posted overflow area.', sourceUrl: 'https://www.fs.usda.gov/r05/inyo/alerts/stay-limits-parking-and-developed-recreation-site-use' };
    }
    case 'recs':
      if (props.FET_SUBTYPE === 'Campground') return { kind: 'recsite', name: name('FET_NAME'), status: 'no', note: 'Developed campground, not dispersed camping.' };
      if (props.FET_SUBTYPE === 'OHV Designated Area') {
        return {
          kind: 'recsite', name: name('FET_NAME'), status: 'check',
          note: 'Off-road area: camping is usually allowed, but it may need a permit or fee. Check with the field office.',
          sourceUrl: OFFICES[String(props.ADM_UNIT_CD)]?.url,
        };
      }
      return null; // SRMA and ERMA copies; the rma source covers them
    default:
      throw new Error(`No restriction rule for source "${key}"`);
  }
}

/** Lots in towns, such as ranger stations, and scraps between roads: owned by the Forest Service, but not somewhere to camp. */
export function smallParcels(forest: PolyFeature[]): RestrictionFeature[] {
  return toPieces(forest).map((piece) => polygon(piece.polygon.coordinates, {
    source: 'small', kind: 'override' as const, name: 'Small National Forest parcel', status: 'check' as const,
    note: 'Under 5 acres. It may be an office, a work yard or a scrap between roads, not somewhere to camp.',
  })).filter((f) => area(f) < 20_000);
}

const CAMP = /CAMP/, SITES = /CAMPGROUND|CAMPING AREA|HORSE CAMP|PICNIC|DAY USE|TRAILHEAD|BOATING|SWIMMING|FISHING|INTERPRETIVE|OBSERVATION/;
const title = (s: string) => s.toLowerCase().replace(/(^|[\s(/-])[a-z]/g, (c) => c.toUpperCase());
export const siteName = (p: Record<string, any>): string => String(p.public_site_name || title(p.site_name)).trim();

/**
 * Developed Forest Service sites. They are published as points, so each becomes a circle:
 * as wide as the forest's own rule where it has one, otherwise 200 m to stand for the site itself.
 */
export function developedSites(sites: Feature<Point, any>[], districts: DistrictFeature[]): RestrictionFeature[] {
  const pieces = toPieces(districts);
  return sites.filter((f) => SITES.test(f.properties.site_subtype)).flatMap((f) => {
    const forest = pieces.find((d) => contains(d, f.geometry.coordinates as LngLat))?.properties.forest;
    if (!forest) return [];
    const { clear } = FORESTS[forest];
    const camp = CAMP.test(f.properties.site_subtype);
    const note = `${camp ? 'Developed campground' : 'Developed recreation site'}, not dispersed camping.${clear ? ` This forest allows no camping within ${clear > 1000 ? 'a mile' : 'a quarter mile'} of one.` : ' The area shown is approximate.'}`;
    return [{ ...circle(f, (clear ?? 200) / 1000, { steps: clear ? 24 : 12 }), properties: { source: 'fssites', kind: 'recsite', name: siteName(f.properties), status: 'no', note } } as RestrictionFeature];
  });
}

/**
 * Rules for whole forests and ranger districts. Notes go into the district's own record, so its outline is not stored twice.
 * Closures come back as areas, and leave the forest's wilderness walk-in.
 */
export function forestOverrides(districts: DistrictFeature[], wilderness: PolyFeature[], overrides: Override[]): RestrictionFeature[] {
  return overrides.filter(({ match }) => match.forest || match.district).flatMap(({ match, status = 'open', note, sourceUrl, unmapped, expires }) => {
    const found = districts.filter(({ properties: p }) => (match.forest ? p.forest === match.forest : p.district === match.district));
    if (!found.length) throw new Error(`Override matches nothing: ${JSON.stringify(match)}`);
    const rule: Restriction = { kind: 'override', name: match.district ?? FORESTS[match.forest!].name, status, note, sourceUrl, ...(expires && { expires }) };
    if (status === 'open') {
      for (const { properties: p } of found) {
        (p.rules ??= []).push(rule);
        if (unmapped) p.unmapped = true;
      }
      return [];
    }
    return found.flatMap((d) => {
      const area = wilderness.length ? difference(featureCollection([d, ...wilderness] as PolyFeature[])) : d; // turf needs two to compare
      return area ? [{ ...area, properties: { source: 'override', ...rule } } as RestrictionFeature] : [];
    });
  });
}

/** An unknown status would be drawn as nothing and answered as open. */
export function checkStatuses(features: RestrictionFeature[]): void {
  for (const { properties: p } of features) if (!STATUSES.includes(p.status)) throw new Error(`Unknown status "${p.status}" for ${p.name}`);
}

export function applyOverrides(features: RestrictionFeature[], offices: OfficeFeature[], overrides: Override[]): RestrictionFeature[] {
  const out = features.map((f) => ({ ...f, properties: { ...f.properties } }));
  for (const { match, status, note, sourceUrl, expires, unmapped } of overrides) {
    const areas = match.fieldOffice ? [] : out.filter((f) => f.properties.source === match.source && f.properties.name === match.name);
    for (const f of areas) Object.assign(f.properties, { note, sourceUrl }, status && { status }, expires && { expires }, unmapped && { unmapped });

    const matchedOffices = match.fieldOffice ? offices.filter((o) => o.properties.name === match.fieldOffice) : [];
    for (const o of matchedOffices) {
      out.push({ ...o, properties: { source: 'override', kind: 'override', name: o.properties.name, status: status ?? 'open', note, sourceUrl, ...(expires && { expires }), ...(unmapped && { unmapped }) } });
    }
    // A renamed area would otherwise lose its rule without anyone noticing.
    if (!areas.length && !matchedOffices.length) throw new Error(`Override matches nothing: ${JSON.stringify(match)}`);
  }
  checkStatuses(out);
  return out;
}

/** Red and amber areas with nothing left in the output. The point check below is too coarse to notice a lost campground. */
export function missingAreas(input: RestrictionFeature[], output: RestrictionFeature[]): string[] {
  const label = (f: RestrictionFeature) => `${f.properties.source}: ${f.properties.name}`;
  const kept = new Set(output.map(label));
  return [...new Set(input.filter((f) => ['no', 'check'].includes(f.properties.status)).map(label))].filter((l) => !kept.has(l));
}

/** The office's name and page, or null for an out-of-state office that only touches the border. */
export function officeFor(props: Record<string, unknown>): { name: string; url: string } | null {
  const office = OFFICES[String(props.ADM_UNIT_CD)];
  if (!office && props.ADMIN_ST === 'CA') throw new Error(`Add ${props.ADMU_NAME} (${props.ADM_UNIT_CD}) to pipeline/offices.ts`);
  return office ?? null;
}

/**
 * Desert tortoise critical habitat inside the West Mojave planning area, where a court closed BLM's routes.
 * shortcut: the planning boundary is the line read off BLM's map; use BLM_CA_WEMO_Final on eplanning.blm.gov once it responds.
 */
export function closureAreas(habitat: PolyFeature[]): PolyFeature[] {
  const pieces = habitat.flatMap(({ geometry: g }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)).map((c) => polygon(c));
  // The service sends each hole as a polygon of its own, nested inside the real one.
  const inside = (a: Feature<Polygon>, b: Feature<Polygon>) => a !== b && booleanPointInPolygon(a.geometry.coordinates[0][0], b);
  return pieces
    .filter((a) => !pieces.some((b) => inside(a, b)))
    .map((b) => polygon([...b.geometry.coordinates, ...pieces.filter((a) => inside(a, b)).map((a) => a.geometry.coordinates[0])]))
    // Units starting east of -116 or south of 33.91 are in other planning areas.
    .filter((f) => { const [w, s] = bbox(f); return w < -116 && w > -118.5 && s > 33.91; })
    // Only the Pinto Mountains unit crosses the boundary.
    .map((f) => bboxClip(f, [-118.5, 33.9, -115.563, 35.5]) as PolyFeature);
}

/** Military land as single polygons, named where an installation's point falls inside, without the public lakes. */
export function militaryAreas(raw: PolyFeature[]): Feature<Polygon, { name: string | null }>[] {
  return toPieces(raw)
    .filter(({ w, s, e, n }) => !Object.values(PUBLIC_LAKES).some((p) => Math.hypot((w + e) / 2 - p[0], (s + n) / 2 - p[1]) < 0.002))
    .map((piece) => polygon(piece.polygon.coordinates, { name: INSTALLATIONS.find(([, lng, lat]) => contains(piece, [lng, lat]))?.[0] ?? null }));
}

const pieces = (features: PolyFeature[]) => toPieces(features).filter((piece) => !isSliver(piece.polygon)).map((piece) => polygon(piece.polygon.coordinates));

/** Cuts each polygon of land with the areas that reach it; land that none of them reaches stays, or not, as clear says. */
function cutLand(land: PolyFeature[], areas: PolyFeature[], cut: (land: PolyFeature, over: PolyFeature[]) => PolyFeature | null, clear: boolean): PolyFeature[] {
  const boxed = areas.map((f) => ({ f, box: bbox(f) }));
  return pieces(land.flatMap((f) => {
    const [w, s, e, n] = bbox(f);
    const over = boxed.filter(({ box: b }) => b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s).map(({ f }) => f);
    return over.length ? cut(f, over) ?? [] : clear ? f : [];
  }));
}
const without = (land: PolyFeature, over: PolyFeature[]) => difference(featureCollection([land, ...over]));

/** Open land: the part of each polygon that no walk-in, amber or red area covers. */
export const openLand = (blm: PolyFeature[], restrictions: RestrictionFeature[]): PolyFeature[] =>
  cutLand(blm, restrictions.filter((r) => r.properties.status !== 'open'), without, true);

/**
 * Open land in two: what is surely open, and what lies in an area in doubt.
 * Not with mapshaper: its -erase fills the holes that private lots leave in the desert's checkerboard, and so opens them.
 */
export const splitOpen = (open: PolyFeature[], doubtful: PolyFeature[]): [sure: PolyFeature[], unsure: PolyFeature[]] => [
  cutLand(open, doubtful, without, true),
  cutLand(open, doubtful, (land, over) => intersect(featureCollection([land, over.length > 1 ? union(featureCollection(over as Feature<Polygon>[]))! : over[0]])), false),
];

/** Areas whose open land is in doubt: rules that are not confirmed, and forest districts with closures the map cannot draw. The same test as at a point: doubt.ts. */
export function doubtfulAreas(restrictions: RestrictionFeature[], districts: DistrictFeature[] = []): PolyFeature[] {
  return [
    ...restrictions.filter(({ properties: p }) => doubtAt({ status: p.status, restrictions: [p], forest: null })),
    ...districts.filter(({ properties: p }) => doubtAt({ status: 'open', restrictions: (p.rules ?? []).filter((r) => r.status === 'open'), forest: p })),
  ];
}

/** Walk-in, amber and red land as shapes that do not overlap within a kind, for drawing: overlapping areas would otherwise show as darker patches. */
export function zones(restrictions: RestrictionFeature[], agency: Agency): PolyFeature[] {
  const closed = restrictions.filter((r) => r.properties.status === 'no');
  return STATUSES.slice(1).flatMap((status) => {
    const areas: PolyFeature[] = restrictions.filter((r) => r.properties.status === status);
    const merged = areas.length > 1 ? [union(featureCollection(areas))!] : areas;
    // Closed land is red and nothing else: no amber or dots under the red.
    const shown = status === 'no' || !closed.length ? merged : cutLand(pieces(merged), closed, without, true);
    return shown.map((f) => ({ ...f, properties: { status, agency } }));
  });
}

/** The ground of established campgrounds on an agency's land, for drawing: a circle for each point, and BLM's own outlines. The same reach as LandIndex.report gives. */
export function campAreas(land: PolyFeature[], points: Feature<Point>[], restrictions: RestrictionFeature[], agency: Agency): PolyFeature[] {
  const shapes = [...points.map((f) => circle(f, CAMP_RADIUS / 1000, { steps: 24 })), ...(agency === 'BLM' ? restrictions.filter((r) => isCampRule(r.properties)) : [])] as PolyFeature[];
  if (!shapes.length) return [];
  const on = cutLand(land, shapes, (f, over) => intersect(featureCollection([f, over.length > 1 ? union(featureCollection(over as Feature<Polygon>[]))! : over[0]])), false);
  return cutLand(on, restrictions.filter(({ properties: p }) => blocksCamp(p, agency)), without, true);
}

/** Rules whose order has run out: they may have been renewed, changed or dropped. */
export function expiredRules(rules: { name: string; expires?: string }[], today: string): string[] {
  return rules.filter((r) => r.expires && r.expires < today).map((r) => `${r.name} (${r.expires})`);
}

function containment(features: PolyFeature[]): (p: LngLat) => boolean {
  const pieces = toPieces(features);
  return (p) => pieces.some((piece) => contains(piece, p));
}

/** How many points disagree between "inside input and inside mask" and "inside output". */
export function countMismatches(input: PolyFeature[], mask: PolyFeature[], output: PolyFeature[], points: LngLat[]): number {
  const [inInput, inMask, inOutput] = [containment(input), containment(mask), containment(output)];
  return points.filter((p) => (inInput(p) && inMask(p)) !== inOutput(p)).length;
}

function samplePoints(n: number): LngLat[] {
  const [w, s, e, nth] = CA_BBOX;
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, () => [w + rand() * (e - w), s + rand() * (nth - s)]);
}

/** Emptied at the start of every run. */
export const WORK = 'data/build';

function main() {
  const RAW = 'data/raw', OUT = 'public/data';
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
  const feats = (path: string): PolyFeature[] => (read(path) as FeatureCollection).features as PolyFeature[];
  const save = (path: string, features: Feature[]) => writeFileSync(path, JSON.stringify({ type: 'FeatureCollection', features }));
  const mapshaper = (...args: string[]) => execFileSync('node_modules/.bin/mapshaper', args, { stdio: ['ignore', 'ignore', 'inherit'] });
  // Without this repair, mapshaper's -clip silently loses about half of California's BLM land.
  const REPAIR = ['-clean', 'allow-overlaps', 'gap-fill-area=0', 'sliver-control=0'];
  const FC = 'geojson-type=FeatureCollection';

  /** Cuts areas to an agency's land. Each becomes its own layer (-split) because -clip drops pieces of areas that overlap within a layer. */
  const clipAreas = (name: string, areas: RestrictionFeature[], land: string) => {
    save(`${WORK}/${name}-raw.geojson`, areas);
    mapshaper(`${WORK}/${name}-raw.geojson`, ...REPAIR, '-each', 'fid=this.id', '-split', 'fid', '-clip', `${WORK}/${land}.geojson`, 'target=*',
      '-merge-layers', 'target=*', 'force', '-drop', 'fields=fid', '-explode', '-o', `${WORK}/${name}.geojson`, FC);
  };

  const downloaded: ManifestEntry[] = read(`${RAW}/manifest.json`);
  for (const src of SOURCES) {
    const entry = downloaded.find((d) => d.key === src.key);
    const n = entry && feats(`${RAW}/${src.key}.geojson`).length;
    if (!entry || n !== entry.featureCount) throw new Error(`${src.key}: file has ${n} features, manifest says ${entry?.featureCount}. Run npm run data:download.`);
  }
  const state = `${RAW}/state.geojson`;

  console.log('Clipping BLM land to California');
  mapshaper(`${RAW}/blm.geojson`, ...REPAIR, '-clip', state, '-explode', '-drop', 'fields=*', '-o', `${WORK}/blm.geojson`, FC);

  console.log('Field offices');
  mapshaper(`${RAW}/offices.geojson`, ...REPAIR, '-clip', state, '-o', `${WORK}/offices-raw.geojson`, FC);
  const offices: OfficeFeature[] = [];
  for (const f of feats(`${WORK}/offices-raw.geojson`)) {
    const office = officeFor(f.properties);
    if (office) offices.push({ ...f, properties: office });
  }
  save(`${WORK}/offices.geojson`, offices);

  console.log('Restrictions');
  let restrictions: RestrictionFeature[] = [];
  for (const source of ['wilderness', 'wsa', 'acec', 'nlcs', 'rma', 'recs', 'closure']) {
    const raw = feats(`${RAW}/${source}.geojson`);
    for (const f of source === 'closure' ? closureAreas(raw) : raw) {
      const r = restrictionFor(source, f.properties);
      if (r) restrictions.push({ type: 'Feature', geometry: f.geometry, properties: { source, ...r } });
    }
  }
  // Areas BLM publishes no polygon for.
  const drawnAreas = feats('rules/areas.geojson').map((f) => ({ ...f, properties: { source: 'override', kind: 'override', ...f.properties } }) as RestrictionFeature & { properties: { agency?: Agency; expires?: string } });
  restrictions.push(...drawnAreas.filter((f) => f.properties.agency !== 'USFS'));
  // Area overrides that match nothing inside the bounding box are an error, so apply before clipping.
  const overrides: Override[] = read('rules/overrides.json');
  const expired = expiredRules([
    ...overrides.map(({ match, expires }) => ({ name: Object.values(match).join(' '), expires })),
    ...drawnAreas.map((f) => ({ name: f.properties.name, expires: f.properties.expires })),
  ], new Date().toISOString().slice(0, 10));
  if (expired.length) console.warn(`\nWARNING: these rules have expired. Check their pages, then update rules/ and the Recheck list in docs/data-notes.md:\n  ${expired.join('\n  ')}\n`);
  restrictions = applyOverrides(restrictions, offices, overrides.filter(({ match }) => !match.forest && !match.district));
  clipAreas('restrictions', restrictions, 'blm');

  console.log('National Forests');
  mapshaper(`${RAW}/forests.geojson`, ...REPAIR, '-clip', state, '-explode', '-drop', 'fields=*', '-o', `${WORK}/usfs.geojson`, FC);
  // The Lake Tahoe Basin has no ranger districts, so its whole land stands in for one.
  const rawDistricts = feats(`${RAW}/districts.geojson`);
  const undivided = feats(`${RAW}/forests.geojson`).filter((f) => !rawDistricts.some((d) => d.properties.forestname === f.properties.forestname));
  save(`${WORK}/districts-raw.geojson`, [...rawDistricts, ...undivided.map((f) => ({ ...f, properties: { ...f.properties, districtname: '' } }))]);
  mapshaper(`${WORK}/districts-raw.geojson`, ...REPAIR, '-clip', state, '-each', 'forest=forestname, district=districtname', '-filter-fields', 'forest,district', '-o', `${WORK}/districts.geojson`, FC);
  const districts = feats(`${WORK}/districts.geojson`) as DistrictFeature[];
  for (const { properties: { forest } } of districts) if (!FORESTS[forest]) throw new Error(`Add ${forest} to src/forests.ts`);
  const sites = read(`${RAW}/fssites.geojson`).features as Feature<Point, any>[];
  const wild = feats(`${RAW}/fswild.geojson`);
  const fsRestrictions: RestrictionFeature[] = [
    ...['fswild', 'inyo'].flatMap((source) => feats(`${RAW}/${source}.geojson`).map((f) => ({ type: 'Feature' as const, geometry: f.geometry, properties: { source, ...restrictionFor(source, f.properties)! } }))),
    ...developedSites(sites, districts),
    ...drawnAreas.filter((f) => f.properties.agency === 'USFS'),
    ...forestOverrides(districts, wild, overrides),
    ...smallParcels(feats(`${WORK}/usfs.geojson`)),
  ];
  checkStatuses(fsRestrictions);
  save(`${WORK}/districts.geojson`, districts); // now with their rules
  clipAreas('fs-restrictions', fsRestrictions, 'usfs');

  /** The names of a file's roads, each in the tiles from the zoom where it has room. Not with a minzoom on the feature itself: tippecanoe 2.49, which the workflow has, then keeps one name per tile. */
  const FROM_ZOOM = ['-j', JSON.stringify({ names: ['any', ['>=', '$zoom', 12], ['all', ['==', 'from', 11], ['==', '$zoom', 11]]] })];
  const labelTiles = (path: string) => roadLabels(feats(path) as unknown as Parameters<typeof roadLabels>[0]);
  console.log('Forest roads open to cars or 4x4s');
  const lines = [...read(`${RAW}/mvum.geojson`).features, ...read(`${RAW}/mvumtrails.geojson`).features.filter((f: Feature<any, any>) => f.properties.fourwd_gt50inches === 'open')].filter((f) => f.geometry);
  // On roads, even symbols are the seasonal ones; on 4x4 trails too.
  save(`${WORK}/roads-raw.geojson`, lines.map(({ geometry, properties: p }) => ({ type: 'Feature', geometry, properties: { seasonal: +p.symbol % 2 === 0, far: !!FORESTS[p.forestname]?.far, ...roadName(p.name, p.id) } })));
  mapshaper(`${WORK}/roads-raw.geojson`, '-clip', state, '-o', `${WORK}/roads.geojson`, FC);
  save(`${WORK}/road-labels.geojson`, labelTiles(`${WORK}/roads.geojson`));
  execFileSync('tippecanoe', ['-q', '-f', '-o', `${WORK}/forest-roads.pmtiles`, '-Z8', '-z12', '--coalesce', '--reorder', '--drop-densest-as-needed', '-r1', ...FROM_ZOOM, '-L', `roads:${WORK}/roads.geojson`, '-L', `names:${WORK}/road-labels.geojson`], { stdio: ['ignore', 'ignore', 'inherit'] });

  console.log('BLM routes open to the public');
  save(`${WORK}/blm-routes-raw.geojson`, ['routes', 'routeslimited'].flatMap((key) => read(`${RAW}/${key}.geojson`).features).filter((f: Feature) => f.geometry).map(({ geometry, properties: p }: Feature<any, any>) => ({ type: 'Feature', geometry, properties: roadName(p.ROUTE_PRMRY_NM, p.ROUTE_SCNDRY_SPCL_DSGNTN_NM, p.ROUTE_PLAN_ID) })));
  mapshaper(`${WORK}/blm-routes-raw.geojson`, '-clip', state, '-o', `${WORK}/blm-routes.geojson`, FC);
  save(`${WORK}/route-labels.geojson`, labelTiles(`${WORK}/blm-routes.geojson`));
  execFileSync('tippecanoe', ['-q', '-f', '-o', `${WORK}/blm-routes.pmtiles`, '-Z8', '-z12', '--coalesce', '--reorder', '--drop-densest-as-needed', '-r1', ...FROM_ZOOM, '-L', `routes:${WORK}/blm-routes.geojson`, '-L', `names:${WORK}/route-labels.geojson`], { stdio: ['ignore', 'ignore', 'inherit'] });

  console.log('Military land');
  const military = militaryAreas(feats(`${RAW}/military.geojson`));
  save(`${WORK}/military-raw.geojson`, military);
  mapshaper(`${WORK}/military-raw.geojson`, ...REPAIR, '-clip', state, '-explode', '-o', `${WORK}/military.geojson`, FC);

  console.log('National Park Service land');
  mapshaper(`${RAW}/parks.geojson`, ...REPAIR, '-clip', state, '-drop', 'fields=*', '-o', `${WORK}/parks-raw.geojson`, FC);
  // Where boundaries overlap, the smaller unit wins: Fort Point lies inside Golden Gate.
  mapshaper(`${RAW}/parknames.geojson`, '-clean', 'overlap-rule=min-area', 'gap-fill-area=0', 'sliver-control=0', '-each', 'name=UNIT_NAME', '-filter-fields', 'name', '-o', `${WORK}/parknames.geojson`, FC);
  mapshaper(`${WORK}/parknames.geojson`, '-clip', `${WORK}/parks-raw.geojson`, '-explode', '-o', `${WORK}/parks-named.geojson`, FC);
  mapshaper(`${WORK}/parks-raw.geojson`, '-erase', `${WORK}/parknames.geojson`, '-explode', '-each', 'name=null', '-o', `${WORK}/parks-unnamed.geojson`, FC);
  save(`${WORK}/parks.geojson`, toPieces([...feats(`${WORK}/parks-named.geojson`), ...feats(`${WORK}/parks-unnamed.geojson`)])
    .filter((piece) => !isSliver(piece.polygon)).map((piece) => polygon(piece.polygon.coordinates, piece.properties)));

  console.log('Recreation site points');
  mapshaper(`${RAW}/recpts.geojson`, '-clip', state, '-each', 'name=FET_NAME, type=FET_SUBTYPE, agency="BLM"', '-filter-fields', 'name,type,agency', '-o', `${WORK}/blm-sites.geojson`, FC);
  const inForest = containment(districts);
  save(`${WORK}/recsites.geojson`, [...read(`${WORK}/blm-sites.geojson`).features, ...sites.filter((f) => CAMP.test(f.properties.site_subtype) && inForest(f.geometry.coordinates as LngLat))
    .map((f) => ({ ...f, properties: { name: siteName(f.properties), type: 'Campground', agency: 'USFS' } }))]);

  console.log('Index');
  for (const layer of ['blm', 'usfs', 'districts', 'fs-restrictions', 'restrictions', 'offices', 'recsites', 'military', 'parks']) {
    mapshaper(`${WORK}/${layer}.geojson`, '-simplify', 'dp', 'interval=10', 'keep-shapes', '-o', `${WORK}/${layer}-s.geojson`, FC, 'precision=0.00001');
    // Rounding to about 1 m collapses sub-metre slivers to nothing, or to a shape with no coordinates.
    save(`${WORK}/${layer}-s.geojson`, feats(`${WORK}/${layer}-s.geojson`).filter((f) => f.geometry?.coordinates.length));
  }
  const simplified = feats(`${WORK}/restrictions-s.geojson`) as RestrictionFeature[];
  const fsSimplified = feats(`${WORK}/fs-restrictions-s.geojson`) as RestrictionFeature[];
  const allDistricts = feats(`${WORK}/districts-s.geojson`) as DistrictFeature[];
  const doubt = doubtfulAreas(simplified), fsDoubt = doubtfulAreas(fsSimplified, allDistricts);
  const [open, unsure] = splitOpen(openLand(feats(`${WORK}/blm-s.geojson`), simplified), doubt);
  const [fsOpen, fsUnsure] = splitOpen(openLand(feats(`${WORK}/usfs-s.geojson`), fsSimplified), fsDoubt);
  const drawn = zones(simplified, 'BLM');
  const fsDrawn = zones(fsSimplified, 'USFS');
  const by = (agency: Agency, features: PolyFeature[]) => features.map((f) => ({ ...f, properties: { ...f.properties, agency } }));
  const both = (blm: PolyFeature[], usfs: PolyFeature[]) => featureCollection([...by('BLM', blm), ...by('USFS', usfs)]);
  const collection = (layer: string) => read(`${WORK}/${layer}-s.geojson`);
  // Readable names for what people see. Everything above matched its rules by the stored name, and the checks below still use that.
  const readable = <F extends Feature<any, any>>(features: F[]) => features.map((f) => ({ ...f, properties: { ...f.properties, name: f.properties.name && displayName(f.properties.name) } }));
  const recsites = readable(feats(`${WORK}/recsites-s.geojson`));
  const indexFile = {
    land: both(feats(`${WORK}/blm-s.geojson`), feats(`${WORK}/usfs-s.geojson`)), restrictions: both(readable(simplified), readable(fsSimplified)), open: both(open, fsOpen), recsites: featureCollection(recsites),
    ...Object.fromEntries(['offices', 'districts', 'military', 'parks'].map((layer) => [layer, collection(layer)])),
  };
  writeFileSync(`${WORK}/index.json`, JSON.stringify(pack(indexFile)));

  console.log('Map tiles');
  // Green on the map, whatever is drawn around them. The rules in index.json stay as they are: this is only about drawing.
  const index = new LandIndex(indexFile as unknown as IndexFile);
  const camping = (feats(`${WORK}/recsites-s.geojson`) as unknown as Feature<Point, any>[]).filter((f) => f.properties.type === 'Campground' && index.report(f.geometry.coordinates as LngLat).camp);
  const camps = campAreas(feats(`${WORK}/blm-s.geojson`), camping, simplified, 'BLM');
  const fsCamps = campAreas(feats(`${WORK}/usfs-s.geojson`), camping, fsSimplified, 'USFS');
  const around = (areas: PolyFeature[], camped: PolyFeature[]) => areas.flatMap((f) => cutLand([f], camped, without, true).map((g) => ({ ...g, properties: f.properties })));
  // Everything the map draws, so that it can appear before index.json has loaded.
  // One label per area, on its largest piece, or islands and tiles would each repeat the name. None for mere border slivers.
  const label = (f: PolyFeature, kind: string, text: string) => {
    const main = flatten(f).features.reduce((a, b) => (area(b) > area(a) ? b : a));
    return area(main) > 4e7 ? [point(pointOnFeature(main).geometry.coordinates, { kind, text })] : [];
  };
  const bare = (features: PolyFeature[]) => features.map(({ geometry }) => ({ type: 'Feature' as const, geometry, properties: {} }));
  const unmapped = allDistricts.filter((f) => f.properties.unmapped);
  const layers: Record<string, Feature[]> = {
    open: [...by('BLM', bare(around(open, camps))), ...by('USFS', bare(around(fsOpen, fsCamps))), ...[...by('BLM', bare(around(unsure, camps))), ...by('USFS', bare(around(fsUnsure, fsCamps)))].map((f) => ({ ...f, properties: { ...f.properties, unsure: true } }))],
    zones: [...around(drawn, camps), ...around(fsDrawn, fsCamps)],
    camps: bare([...camps, ...fsCamps]),
    land: [...by('BLM', bare(feats(`${WORK}/blm-s.geojson`))), ...by('USFS', bare(feats(`${WORK}/usfs-s.geojson`)))],
    // Office-wide notes are restrictions too, but outlining a whole office would mean nothing.
    special: bare([...simplified, ...fsSimplified].filter(({ properties: p }) => p.status === 'open' && p.kind !== 'override')),
    military: bare(feats(`${WORK}/military-s.geojson`)),
    parks: bare(feats(`${WORK}/parks-s.geojson`)),
    offices: bare(feats(`${WORK}/offices-s.geojson`)),
    unmapped: bare(unmapped),
    sites: recsites,
    labels: [...feats(`${WORK}/offices-s.geojson`).flatMap((f) => label(f, 'office', f.properties.name)), ...unmapped.flatMap((f) => label(f, 'unmapped', 'Closures not mapped, check before you go'))],
  };
  // Everything around California, to fade it on the map: the app is about this state.
  mapshaper('-rectangle', 'bbox=-140,20,-95,55', '-erase', state, '-o', `${WORK}/outside.geojson`, FC);
  layers.outside = bare(feats(`${WORK}/outside.geojson`));
  for (const [name, features] of Object.entries(layers)) save(`${WORK}/tiles-${name}.geojson`, features);
  execFileSync('tippecanoe', ['-q', '-f', '-o', `${WORK}/land.pmtiles`, '-Z4', '-z12', '-r1', '--no-feature-limit', '--no-tile-size-limit', '--no-simplification-of-shared-nodes',
    ...Object.keys(layers).flatMap((name) => ['-L', `${name}:${WORK}/tiles-${name}.geojson`])], { stdio: ['ignore', 'ignore', 'inherit'] });

  console.log('Checking output against the downloads at 100,000 points');
  const points = samplePoints(100_000);
  const blm = feats(`${WORK}/blm-s.geojson`);
  const check = (label: string, input: PolyFeature[], mask: PolyFeature[], output: PolyFeature[]) => {
    const bad = countMismatches(input, mask, output, points);
    console.log(`  ${label}: ${bad} mismatches`);
    // About 6% of the points fall on BLM land, so each stands for some 2,400 acres. A handful may sit within the 10 m simplification tolerance of an edge.
    if (bad > 8) throw new Error(`${label}: output disagrees with the download at ${bad} of ${points.length} points. Geometry was lost; nothing was published.`);
  };
  check('blm', feats(`${RAW}/blm.geojson`), feats(state), blm);
  check('military', military, feats(state), feats(`${WORK}/military-s.geojson`));
  check('parks', feats(`${RAW}/parks.geojson`), feats(state), feats(`${WORK}/parks-s.geojson`));
  const clipped = feats(`${WORK}/restrictions-s.geojson`) as RestrictionFeature[];
  const missing = missingAreas(restrictions, clipped);
  if (missing.length) throw new Error(`Areas missing from the output, nothing was published: ${missing.join('; ')}`);
  for (const source of new Set(restrictions.map((r) => r.properties.source))) {
    check(source, restrictions.filter((r) => r.properties.source === source), blm, clipped.filter((r) => r.properties.source === source));
  }
  const restricted = clipped.filter((r) => r.properties.status !== 'open');
  check('open land plus land in doubt plus restricted land', blm, blm, [...open, ...unsure, ...restricted]);
  check('open land inside areas in doubt', open, doubt, []);
  check('land in doubt outside those areas', unsure, doubt, unsure);
  check('zones', restricted, blm, drawn);
  check('open land inside restricted land', open, restricted, []);
  const usfs = feats(`${WORK}/usfs-s.geojson`);
  check('forests', feats(`${RAW}/forests.geojson`), feats(state), usfs);
  const fsMissing = missingAreas(fsRestrictions, fsSimplified).filter((l) => !l.startsWith('fssites'));
  if (fsMissing.length) throw new Error(`National Forest areas missing from the output, nothing was published: ${fsMissing.join('; ')}`);
  for (const source of new Set(fsRestrictions.map((r) => r.properties.source))) {
    check(`forest ${source}`, fsRestrictions.filter((r) => r.properties.source === source), usfs, fsSimplified.filter((r) => r.properties.source === source));
  }
  const fsRestricted = fsSimplified.filter((r) => r.properties.status !== 'open');
  check('open forest plus forest in doubt plus restricted forest', usfs, usfs, [...fsOpen, ...fsUnsure, ...fsRestricted]);
  check('open forest inside areas in doubt', fsOpen, fsDoubt, []);
  check('forest in doubt outside those areas', fsUnsure, fsDoubt, fsUnsure);
  check('forest zones', fsRestricted, usfs, fsDrawn);
  check('open forest inside restricted forest', fsOpen, fsRestricted, []);
  check('offices', offices, feats(state), feats(`${WORK}/offices-s.geojson`));

  // builtAt is shown as "BLM data downloaded ...", so it is the oldest download, not the time of this run.
  const builtAt = downloaded.map((d) => d.downloadedAt).sort()[0];
  const manifest = {
    builtAt,
    sources: downloaded.map(({ key, url, featureCount }) => ({ key, url, featureCount })),
    // The other steps keep their own dates here: see dates.ts.
    dates: { ...read(`${OUT}/manifest.json`).dates, land: builtAt },
  };
  writeFileSync(`${WORK}/manifest.json`, JSON.stringify(manifest, null, 2));

  // Publish only now that every step has succeeded.
  for (const file of ['index.json', 'manifest.json', 'land.pmtiles', 'forest-roads.pmtiles', 'blm-routes.pmtiles']) {
    renameSync(`${WORK}/${file}`, `${OUT}/${file}`);
    console.log(`  ${OUT}/${file}: ${(statSync(`${OUT}/${file}`).size / 1e6).toFixed(1)} MB`);
  }
}

if (import.meta.main) main();
