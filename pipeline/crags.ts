import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { BIG, type Crag, type CragsFile } from '../src/geo/crags.ts';
import { LandIndex, type IndexFile } from '../src/geo/landIndex.ts';
import { unpack } from '../src/geo/packed.ts';
import type { LngLat } from '../src/types.ts';
import { setDate } from './dates.ts';
import { CA_BBOX } from './sources.ts';

// OpenBeta's route data is CC0. Its photos are not, and none of them are used.
export const API = 'https://api.openbeta.io';
const RAW = 'data/raw/crags.json';
const OUT = 'public/data/crags.json';
/** More crags than this is too much to map: then only those with more than BIG routes are. */
export const MAX = 30_000;
const PAGE = 500; // the most the server gives at once

/** What is asked of OpenBeta for each area. A leaf is a wall, formation or boulder with the routes themselves on it. */
export interface Area {
  uuid: string; area_name: string; totalClimbs: number; pathTokens: string[];
  metadata: { lat: number | null; lng: number | null; leaf: boolean };
  aggregate: { byGrade: { label: string; count: number }[] | null; byDiscipline: Partial<Record<'sport' | 'trad' | 'bouldering' | 'boulder' | 'tr', { total: number } | null>> | null } | null;
}
const QUERY = `query Crags($offset: Int!) {
  areas(filter: {path_tokens: {tokens: ["USA", "California"]}, leaf_status: {isLeaf: true}}, sort: {area_name: 1}, limit: ${PAGE}, offset: $offset) {
    uuid area_name totalClimbs pathTokens
    metadata { lat lng leaf }
    aggregate { byGrade { label count } byDiscipline { sport { total } trad { total } bouldering { total } tr { total } } }
  }
}`;
export type Post = (query: string, variables: { offset: number }) => Promise<{ data?: { areas?: Area[] | null } | null; errors?: unknown }>;

/**
 * Every page, until one comes back short. Any error stops it: part of California must never pass for all of it.
 * The server sorts by name, and many crags share one ("Main Wall"). If the list shifts between two pages, one area comes twice and another
 * not at all, so a repeat means it is all asked once more, and what either round saw is kept.
 */
export async function fetchAreas(post: Post, pageSize = PAGE): Promise<Area[]> {
  const found = new Map<string, Area>();
  for (let round = 0; round < 2; round++) {
    let seen = 0;
    const before = found.size;
    for (let offset = 0, full = true; full; offset += pageSize) {
      const { data, errors } = await post(QUERY, { offset });
      if (errors) throw new Error(`OpenBeta answered with an error at ${offset}: ${JSON.stringify(errors).slice(0, 300)}`);
      if (!data?.areas) throw new Error(`OpenBeta sent no areas at ${offset}`);
      for (const area of data.areas) found.set(area.uuid, area);
      seen += data.areas.length;
      full = data.areas.length >= pageSize;
      if (offset > 400 * pageSize) throw new Error('OpenBeta keeps sending full pages: stopped at 200,000 areas');
    }
    if (seen === found.size - before) break; // none came twice
  }
  return [...found.values()];
}

/** A page, tried three times: the server is run by volunteers and now and then answers 502. */
const post: Post = async (query, variables) => {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'OpenCamp (github.com/andersliuu/OpenCamp-v1)' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (i >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 5000 * (i + 1)));
    }
  }
};

/** Where a grade stands among the others of its scale: Yosemite grades (5.6, 5.10a, 5.11c/d, 5.9+) and boulder grades (V-easy, V0, V7+). Null for anything else. */
function rank(label: string): { scale: 'yds' | 'v'; at: number } | null {
  const yds = /^5\.(\d{1,2})([a-d])?(?:\/[a-d])?([+-])?/.exec(label);
  if (yds) {
    const letter = yds[2] ? ' abcd'.indexOf(yds[2]) + (label.includes('/') ? 0.5 : 0) : 1;
    // Without a letter, 5.10+ is about 5.10c/d and 5.10- about 5.10a/b.
    const lettered = !!yds[2] || +yds[1] < 10;
    const sign = !yds[3] ? 0 : lettered ? (yds[3] === '+' ? 0.3 : -0.3) : yds[3] === '+' ? 2.6 : 0.4;
    return { scale: 'yds', at: +yds[1] * 10 + letter + sign };
  }
  const v = /^V(\d{1,2})(?:-(\d{1,2})|([+-]))?/.exec(label);
  // V1-2 lies between V1 and V2.
  if (v) return { scale: 'v', at: +v[1] + (v[2] ? 0.5 : v[3] === '+' ? 0.3 : v[3] === '-' ? -0.3 : 0) };
  return /^V-?(easy|b)/i.test(label) ? { scale: 'v', at: -1 } : null;
}

/** "5.6 to 5.11c", "V0 to V7", or both. Empty when no grade is one it knows. */
export function gradeRange(labels: string[]): string {
  const ends = { yds: [] as [number, string][], v: [] as [number, string][] };
  for (const label of labels) {
    const found = rank(label);
    if (!found) continue;
    const [low, high] = ends[found.scale];
    if (!low || found.at < low[0]) ends[found.scale][0] = [found.at, label];
    if (!high || found.at > high[0]) ends[found.scale][1] = [found.at, label];
  }
  return [ends.yds, ends.v].filter(([low]) => low).map(([low, high]) => (low[1] === high[1] ? low[1] : `${low[1]} to ${high[1]}`)).join(', ');
}

const round = (n: number, places: number) => +n.toFixed(places);

/**
 * A crag's name without the marks that only keep a guidebook's pages in order ("6. Middle Cathedral Rock", "B. El Capitan", "(t) Eagle Pinnacle",
 * "* Tuolumne Bouldering"), and with "Cookie Cliff, The" the right way round. Titles (Mt., St., Dr.) and people's initials stay.
 */
export function cragName(stored: string): string {
  const name = stored.replace(/\s+/g, ' ').trim();
  const bare = /^(Mt|St|Ft|Dr|Mr|Ms|Jr|No)\. |^L\. Ron /.test(name) ? name : name.replace(/^(?:(?:\d{1,3}\.|[A-Za-z]{1,2}\.|\([a-z]{1,2}\)|\.) |\*+ ?)(?=\S)/, '');
  return bare.replace(/^(.+), (The|A|An)$/, '$2 $1') || name;
}

/** California's crags with routes on them, the largest first. milesToOpen is only asked for those: it is the slow part. */
export function toCrags(areas: Area[], milesToOpen: (p: LngLat) => number | null): Crag[] {
  const [w, s, e, n] = CA_BBOX;
  return areas
    .filter(({ metadata: { lat, lng, leaf }, totalClimbs, pathTokens }) =>
      // Another state can have a town called California; and a place nobody set is at 0, 0.
      leaf && totalClimbs > 0 && pathTokens[0] === 'USA' && pathTokens[1] === 'California' && lat != null && lng != null && lng >= w && lng <= e && lat >= s && lat <= n)
    .sort((a, b) => b.totalClimbs - a.totalClimbs)
    .map(({ uuid, area_name, totalClimbs, pathTokens, metadata, aggregate }): Crag => {
      const p: LngLat = [round(metadata.lng!, 5), round(metadata.lat!, 5)];
      const miles = milesToOpen(p), kinds = aggregate?.byDiscipline;
      return [...p, cragName(area_name), pathTokens.length > 3 ? cragName(pathTokens.at(-2)!) : '', totalClimbs, miles === null ? null : round(miles, 1),
        kinds?.sport?.total ?? 0, kinds?.trad?.total ?? 0, kinds?.bouldering?.total ?? kinds?.boulder?.total ?? 0, gradeRange((aggregate?.byGrade ?? []).map(({ label }) => label ?? '')), uuid];
    });
}

/** All of them, unless that is too much to map. */
export function fit(crags: Crag[], max = MAX): CragsFile {
  return crags.length <= max ? { all: true, crags } : { all: false, crags: crags.filter((crag) => crag[4] > BIG) };
}

async function main() {
  mkdirSync('data/raw', { recursive: true });
  let areas: Area[], fresh = true;
  try {
    areas = await fetchAreas(post);
    // A download this small is a broken one, and must not replace the last good one either.
    if (areas.length < 1000) throw new Error(`OpenBeta sent only ${areas.length} areas`);
    writeFileSync(`${RAW}.tmp`, JSON.stringify(areas));
    renameSync(`${RAW}.tmp`, RAW);
  } catch (error) {
    if (!existsSync(RAW)) throw error;
    // The land may have changed since, so the distances are worked out again from the last download.
    console.warn(`OpenBeta did not answer (${(error as Error).message}). Using the last download.`);
    areas = JSON.parse(readFileSync(RAW, 'utf8'));
    fresh = false;
  }
  const land = new LandIndex(unpack(JSON.parse(readFileSync('public/data/index.json', 'utf8'))) as IndexFile);
  const started = Date.now();
  const file = fit(toCrags(areas, (p) => land.milesToOpen(p)));
  const count = (test: (crag: Crag) => boolean) => file.crags.filter(test).length;
  const counts = `${file.crags.length} crags${file.all ? '' : ` (only those with more than ${BIG} routes: there were too many)`}, ${count((c) => c[4] > BIG)} with more than ${BIG} routes; open land within 2 miles of ${count((c) => c[5] !== null && c[5] <= 2)}, within 15 of ${count((c) => c[5] !== null && c[5] <= 15)}`;
  if (file.crags.length < 1000) throw new Error(`Too few crags, nothing was published: ${counts}`);
  writeFileSync(`${OUT}.tmp`, JSON.stringify(file));
  renameSync(`${OUT}.tmp`, OUT);
  if (fresh) setDate('crags', new Date().toISOString());
  console.log(`${OUT}: ${counts}; ${(statSync(OUT).size / 1e6).toFixed(1)} MB; distances took ${Math.round((Date.now() - started) / 1000)} s; OpenBeta ${fresh ? 'as of today' : 'from the last download'}`);
}

if (import.meta.main) await main();
