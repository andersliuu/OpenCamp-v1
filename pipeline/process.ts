import { bbox, bboxClip, booleanPointInPolygon, difference, featureCollection, polygon, union } from '@turf/turf';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { contains, isSliver, toPieces } from '../src/geo/pieces.ts';
import type { LngLat, Restriction, Status } from '../src/types.ts';
import type { ManifestEntry } from './download.ts';
import { INSTALLATIONS, PUBLIC_LAKES } from './installations.ts';
import { OFFICES } from './offices.ts';
import { CA_BBOX, SOURCES } from './sources.ts';

type Poly = Polygon | MultiPolygon;
type PolyFeature = Feature<Poly, any>;
export type RestrictionFeature = Feature<Poly, Restriction & { source: string }>;
type OfficeFeature = Feature<Poly, { name: string; url: string }>;
export interface Override {
  match: { source?: string; name?: string; fieldOffice?: string };
  status?: Status;
  note: string;
  sourceUrl: string;
  checkedOn: string;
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

export function applyOverrides(features: RestrictionFeature[], offices: OfficeFeature[], overrides: Override[]): RestrictionFeature[] {
  const out = features.map((f) => ({ ...f, properties: { ...f.properties } }));
  for (const { match, status, note, sourceUrl } of overrides) {
    const areas = match.fieldOffice ? [] : out.filter((f) => f.properties.source === match.source && f.properties.name === match.name);
    for (const f of areas) Object.assign(f.properties, { note, sourceUrl }, status && { status });

    const matchedOffices = match.fieldOffice ? offices.filter((o) => o.properties.name === match.fieldOffice) : [];
    for (const o of matchedOffices) {
      out.push({ ...o, properties: { source: 'override', kind: 'override', name: o.properties.name, status: status ?? 'open', note, sourceUrl } });
    }
    // A renamed area would otherwise lose its rule without anyone noticing.
    if (!areas.length && !matchedOffices.length) throw new Error(`Override matches nothing: ${JSON.stringify(match)}`);
  }
  for (const { properties: p } of out) if (!STATUSES.includes(p.status)) throw new Error(`Unknown status "${p.status}" for ${p.name}`);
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

/** Green land: the part of each BLM polygon that no walk-in, amber or red area covers. */
export function openLand(blm: PolyFeature[], restrictions: RestrictionFeature[]): PolyFeature[] {
  const restricted = restrictions.filter((r) => r.properties.status !== 'open').map((f) => ({ f, box: bbox(f) }));
  const open = blm.flatMap((land) => {
    const [w, s, e, n] = bbox(land);
    const over = restricted.filter(({ box: b }) => b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s).map(({ f }) => f);
    return over.length ? difference(featureCollection([land, ...over])) ?? [] : land;
  });
  return toPieces(open).filter((piece) => !isSliver(piece.polygon)).map((piece) => polygon(piece.polygon.coordinates));
}

/** Walk-in, amber and red land as one shape each, for drawing: overlapping areas would otherwise show as darker patches. */
export function zones(restrictions: RestrictionFeature[]): PolyFeature[] {
  return STATUSES.slice(1).flatMap((status) => {
    const areas = restrictions.filter((r) => r.properties.status === status);
    return areas.length > 1 ? union(featureCollection(areas), { properties: { status } })! : areas.map((f) => ({ ...f, properties: { status } }));
  });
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

function main() {
  const RAW = 'data/raw', WORK = 'data/build', OUT = 'public/data';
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
  for (const f of feats('rules/areas.geojson')) restrictions.push({ ...f, properties: { source: 'override', kind: 'override', ...f.properties } });
  // Area overrides that match nothing inside the bounding box are an error, so apply before clipping.
  restrictions = applyOverrides(restrictions, offices, read('rules/overrides.json'));
  save(`${WORK}/restrictions-raw.geojson`, restrictions);
  // Each area becomes its own layer (-split) because -clip drops pieces of areas that overlap within a layer.
  mapshaper(`${WORK}/restrictions-raw.geojson`, ...REPAIR, '-each', 'fid=this.id', '-split', 'fid', '-clip', `${WORK}/blm.geojson`, 'target=*',
    '-merge-layers', 'target=*', 'force', '-drop', 'fields=fid', '-explode', '-o', `${WORK}/restrictions.geojson`, FC);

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
  mapshaper(`${RAW}/recpts.geojson`, '-clip', state, '-each', 'name=FET_NAME, type=FET_SUBTYPE', '-filter-fields', 'name,type', '-o', `${WORK}/recsites.geojson`, FC);

  console.log('Index');
  for (const layer of ['blm', 'restrictions', 'offices', 'recsites', 'military', 'parks']) {
    mapshaper(`${WORK}/${layer}.geojson`, '-simplify', 'dp', 'interval=10', 'keep-shapes', '-o', `${WORK}/${layer}-s.geojson`, FC, 'precision=0.00001');
    // Rounding to about 1 m collapses sub-metre slivers to nothing, or to a shape with no coordinates.
    save(`${WORK}/${layer}-s.geojson`, feats(`${WORK}/${layer}-s.geojson`).filter((f) => f.geometry?.coordinates.length));
  }
  const simplified = feats(`${WORK}/restrictions-s.geojson`) as RestrictionFeature[];
  const open = openLand(feats(`${WORK}/blm-s.geojson`), simplified);
  const drawn = zones(simplified);
  const part = (layer: string) => readFileSync(`${WORK}/${layer}-s.geojson`, 'utf8');
  writeFileSync(`${WORK}/index.json`, `{"blm":${part('blm')},"restrictions":${part('restrictions')},"offices":${part('offices')},"recsites":${part('recsites')},"military":${part('military')},"parks":${part('parks')},"open":${JSON.stringify(featureCollection(open))},"zones":${JSON.stringify(featureCollection(drawn))}}`);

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
  check('open land plus restricted land', blm, blm, [...open, ...restricted]);
  check('zones', restricted, blm, drawn);
  check('open land inside restricted land', open, restricted, []);
  check('offices', offices, feats(state), feats(`${WORK}/offices-s.geojson`));

  // builtAt is shown as "BLM data downloaded ...", so it is the oldest download, not the time of this run.
  const manifest = {
    builtAt: downloaded.map((d) => d.downloadedAt).sort()[0],
    sources: downloaded.map(({ key, url, featureCount }) => ({ key, url, featureCount })),
  };
  writeFileSync(`${WORK}/manifest.json`, JSON.stringify(manifest, null, 2));

  // Publish only now that every step has succeeded.
  for (const file of ['index.json', 'manifest.json']) {
    renameSync(`${WORK}/${file}`, `${OUT}/${file}`);
    console.log(`  ${OUT}/${file}: ${(statSync(`${OUT}/${file}`).size / 1e6).toFixed(1)} MB`);
  }
}

if (import.meta.main) main();
