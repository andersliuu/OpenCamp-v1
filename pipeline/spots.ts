import { distance } from '@turf/turf';
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { LandIndex } from '../src/geo/landIndex.ts';
import { unpack } from '../src/geo/packed.ts';
import type { GazetteerFile } from '../src/search/gazetteer.ts';
import { elevation } from '../src/online.ts';
import { withTitle } from '../src/spots.ts';
import type { CampgroundRule, LngLat, Spot } from '../src/types.ts';

/** lngLat is null until the place is found. */
export type Saved = Omit<Spot, 'lngLat' | 'found'> & { lngLat: LngLat | null };
export interface Candidate { name: string; kind: string; lngLat: LngLat }

const DIR = 'my-places';
const OUT = 'public/data/my-spots.json';
const UNRESOLVED = join(DIR, 'unresolved.csv');
const CACHE = join(DIR, 'geocode-cache.json');
const HEIGHTS = join(DIR, 'elevation-cache.json');
// A match farther than this from where Google has the place may be a different place, so it is left for you to check.
const MAX_KM = 2;

/** Rows as objects keyed by the header. Blank rows are dropped. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain, end] of text.replace(/^﻿/, '').matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    rows.at(-1)!.push(quoted?.replaceAll('""', '"') ?? plain);
    if (end !== ',') rows.push([]);
  }
  const [header, ...body] = rows.filter((row) => row.some((cell) => cell.trim()));
  return body.map((row) => Object.fromEntries(header.map((name, i) => [name.trim(), (row[i] ?? '').trim()])));
}

export function toCsv(rows: string[][]): string {
  return rows.map((row) => row.map((cell) => (/[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)).join(',') + '\n').join('');
}

/** The coordinates of a dropped pin: google.com/maps/search/LAT,LON */
export function pinCoords(url: string): LngLat | null {
  const m = /\/maps\/search\/([-+]?\d+(?:\.\d+)?),(?:\+|%20)*([-+]?\d+(?:\.\d+)?)/.exec(url);
  return m && validCoords(m[1], m[2]);
}

function validCoords(lat: string, lng: string): LngLat | null {
  const p: LngLat = [Number(lng), Number(lat)];
  return lat && lng && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90 ? p : null;
}

/** Roughly where Google has the place: the first half of the ID in its URL is an S2 cell (s2geometry.io). */
export function googleHint(url: string): LngLat | null {
  const id = BigInt(/!1s(0x[\da-f]{1,16}):/i.exec(url)?.[1] ?? 0);
  const face = Number(id >> 61n);
  if (!id || face > 5) return null;
  // Walk down the Hilbert curve, two bits per level.
  let [i, j, turn] = [0, 0, face & 1];
  for (let shift = 59n; shift > 0n; shift -= 2n) {
    const step = Number((id >> shift) & 3n);
    const ij = [[0, 1, 3, 2], [0, 2, 3, 1], [3, 2, 0, 1], [3, 1, 0, 2]][turn][step];
    [i, j, turn] = [i * 2 + (ij >> 1), j * 2 + (ij & 1), turn ^ [1, 0, 0, 3][step]];
  }
  const [u, v] = [i, j].map((n) => (n + 0.5) / 2 ** 30).map((s) => (s >= 0.5 ? (4 * s * s - 1) / 3 : (1 - 4 * (1 - s) ** 2) / 3));
  const [x, y, z] = [[1, u, v], [-u, 1, v], [-u, -v, 1], [-1, -v, -u], [v, -1, -u], [v, u, -1]][face];
  return [(Math.atan2(y, x) * 180) / Math.PI, (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI];
}

/** The same place in two lists, or starred as well, has the same key. */
function keyOf(url: string): string {
  const cid = /[?&]cid=(\d+)/.exec(url)?.[1] ?? /!1s0x[\da-f]+:(0x[\da-f]+)/i.exec(url)?.[1];
  return cid ? String(BigInt(cid)) : url;
}

/** One entry per place, however many lists it is in. Links that are not Google Maps places are left out. */
export function mergeSaved(all: Saved[]): Map<string, Saved> {
  const places = new Map<string, Saved>();
  for (const s of all) {
    if (!/^https?:\/\/(www\.|maps\.)?google\.com\/(maps\/|\?)/.test(s.url)) continue;
    const seen = places.get(keyOf(s.url));
    if (!seen) { places.set(keyOf(s.url), { ...s }); continue; }
    seen.lists = [...new Set([...seen.lists, ...s.lists])];
    seen.note ||= s.note;
    seen.lngLat ??= s.lngLat;
  }
  return places;
}

export function parseList(csv: string, list: string): Saved[] {
  return parseCsv(csv).map((row) => ({ name: row.Title, lists: [list], note: [row.Note, row.Comment].filter(Boolean).join('\n'), url: row.URL, lngLat: pinCoords(row.URL) }));
}

export function parseStarred(json: string): Saved[] {
  return JSON.parse(json).features.map(({ geometry, properties: p }: any) => {
    const [lng, lat] = geometry.coordinates;
    // Google writes 0,0 when it does not know.
    return { name: p.location?.name ?? p.location?.address ?? 'Starred place', lists: ['Starred places'], note: '', url: p.google_maps_url, lngLat: lng || lat ? [lng, lat] : null };
  });
}

/** Words that tell one place from another. "Camp" stays, so a creek never stands in for the campground named after it. */
function words(name: string, kind = ''): string {
  const all: string[] = name.replace(/\(.*?\)/g, '').normalize('NFD').replace(/[̀-ͯ'’]/g, '').toLowerCase()
    .replace(/\bmt\b/g, 'mount').replace(/\b(campgrounds?|campsites?|camp ?(site|ground)s?)\b/g, 'camp')
    .match(/[a-z\d]+/g) ?? [];
  if (/^camp/i.test(kind)) all.push('camp');
  return [...new Set(all)].filter((w) => !['the', 'of', 'and', 'at', 'primitive', 'dispersed'].includes(w)).sort().join(' ');
}

/** The closest candidate with the same name, if it is also near where Google has the place. */
export function bestMatch(name: string, hint: LngLat, candidates: Candidate[]): Candidate | null {
  const near = candidates.filter((c) => words(c.name, c.kind) === words(name)).map((c) => ({ c, km: distance(hint, c.lngLat) })).sort((a, b) => a.km - b.km)[0];
  return near && near.km <= MAX_KM ? near.c : null;
}

/** Every rule that makes a place a developed campground, strongest first. kind is the geocoder's type for it. */
export function campgroundRules(title: string, kind: string | undefined, nearBlmCampground: boolean): CampgroundRule[] {
  if (/\bdispersed\b/i.test(title)) return [];
  return [
    ...(nearBlmCampground ? ['blm-point' as const] : []),
    ...(kind === 'camp_site' || kind === 'caravan_site' ? ['geocoder' as const] : []),
    ...(/\b(campgrounds?|rv park|rv resort|camp)\b/i.test(title) ? ['title' as const] : []),
  ];
}

export interface Unresolved { Title: string; List: string; URL: string; lat: string; lon: string }

/** Throws on a half-filled or impossible row, so that a typo is never thrown away. */
export function parseUnresolved(csv: string): { filled: Unresolved[]; coords: Map<string, LngLat> } {
  const rows = parseCsv(csv) as unknown as Unresolved[];
  const filled = rows.filter((row) => row.lat !== '' || row.lon !== '');
  const coords = new Map(filled.map((row) => {
    const p = validCoords(row.lat ?? '', row.lon ?? '');
    if (!row.URL || !p) throw new Error(`${UNRESOLVED}: "${row.Title}" needs a URL, a lat between -90 and 90 and a lon between -180 and 180 (got "${row.lat}", "${row.lon}").`);
    return [keyOf(row.URL), p];
  }));
  return { filled, coords };
}

function writeAtomic(path: string, text: string) {
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
}

/** Stops the import on any failure, so that an outage is never cached as "no such place". */
async function nominatim(name: string, [lng, lat]: LngLat, cache: Record<string, Candidate[]>): Promise<Candidate[]> {
  const viewbox = [lng - 0.07, lat + 0.05, lng + 0.07, lat - 0.05].map((n) => n.toFixed(3)).join();
  const query = new URLSearchParams({ format: 'jsonv2', limit: '20', bounded: '1', viewbox, q: name }).toString();
  if (!cache[query]) {
    await new Promise((resolve) => setTimeout(resolve, 1100)); // the usage policy allows one request a second
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${query}`, { headers: { 'User-Agent': 'personal-saved-places-import/1.0' } });
    if (!res.ok) throw new Error(`Nominatim answered HTTP ${res.status}. What it found so far is saved; run this again later.`);
    const found: { name: string; type: string; lat: string; lon: string }[] = await res.json();
    cache[query] = found.map((p) => ({ name: p.name, kind: p.type, lngLat: [Number(p.lon), Number(p.lat)] }));
    writeAtomic(CACHE, JSON.stringify(cache, null, 1));
  }
  return cache[query];
}

async function main() {
  const lists = join(DIR, 'Takeout/Saved');
  const starred = join(DIR, 'Takeout/Maps (your places)/Saved Places.json');
  if (!existsSync(lists)) throw new Error(`No ${lists}. Unzip your Google Takeout export into ${DIR}/ first (see README.md).`);
  const all = [
    ...(existsSync(starred) ? parseStarred(readFileSync(starred, 'utf8')) : []),
    ...readdirSync(lists).filter((f) => f.endsWith('.csv')).flatMap((f) => parseList(readFileSync(join(lists, f), 'utf8'), basename(f, '.csv'))),
  ];
  const places = mergeSaved(all);
  const { filled, coords: manual } = existsSync(UNRESOLVED) ? parseUnresolved(readFileSync(UNRESOLVED, 'utf8')) : { filled: [], coords: new Map<string, LngLat>() };
  const cache: Record<string, Candidate[]> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
  const gazetteer: GazetteerFile = JSON.parse(readFileSync('public/data/gazetteer.json', 'utf8'));
  const known = gazetteer.places.map(([name, kind, , lng, lat]): Candidate => ({ name, kind: gazetteer.kinds[kind], lngLat: [lng, lat] }));

  const land = new LandIndex(unpack(JSON.parse(readFileSync('public/data/index.json', 'utf8'))));
  const spots: Spot[] = [];
  const campgrounds: [string, CampgroundRule[]][] = [];
  const missing: Saved[] = [];
  for (const [key, place] of places) {
    const hint = googleHint(place.url);
    let found: Spot['found'] = 'manual';
    let lngLat = manual.get(key) ?? null;
    if (lngLat && hint && distance(hint, lngLat) > 50) console.warn(`Check "${place.name}" in ${UNRESOLVED}: ${lngLat[1]}, ${lngLat[0]} is over 50 km from where Google has it. Missing minus sign?`);
    if (!lngLat) [lngLat, found] = [place.lngLat, 'pin'];
    let match: Candidate | null = null;
    if (!lngLat && hint) {
      const online = await nominatim(place.name, hint, cache);
      match = bestMatch(place.name, hint, [...online, ...known]); // whichever source is closer to where Google has it
      found = match && online.includes(match) ? 'nominatim' : 'gazetteer';
    }
    lngLat ??= match?.lngLat ?? null;
    if (!lngLat) { missing.push(place); continue; }
    const { name } = withTitle(place);
    const rules = campgroundRules(name, match?.kind, land.report(lngLat).campground !== null);
    if (rules.length) campgrounds.push([name, rules]);
    spots.push({ ...place, lngLat, found, ...(rules.length && { category: 'campground', rule: rules[0] }) });
  }

  // USGS, one at a time; answers are kept, so only new spots are looked up. One without an answer is tried again next time.
  const heights: Record<string, number> = existsSync(HEIGHTS) ? JSON.parse(readFileSync(HEIGHTS, 'utf8')) : {};
  for (const spot of spots) {
    const key = spot.lngLat.join();
    const feet = heights[key] ?? await elevation(spot.lngLat, new AbortController().signal);
    if (feet !== null) spot.elevation = heights[key] = feet;
  }
  writeAtomic(HEIGHTS, JSON.stringify(heights, null, 1));

  writeAtomic(OUT, JSON.stringify(spots, null, 1));
  // Filled-in rows stay in the file: it is the only place they are kept.
  writeAtomic(UNRESOLVED, toCsv([['Title', 'List', 'URL', 'lat', 'lon'], ...missing.map((s) => [s.name, s.lists.join('; '), s.url, '', '']), ...filled.map((r) => [r.Title, r.List, r.URL, r.lat, r.lon])]));

  const count = (values: string[]) => [...new Set(values)].map((v) => `${v} ${values.filter((x) => x === v).length}`).join(', ');
  const reports = spots.map((s) => land.report(s.lngLat));
  console.log(`${all.length} saved rows, ${places.size} different places`);
  console.log(`Found ${spots.length}: ${count(spots.map((s) => s.found))}`);
  console.log(`Elevation found for ${spots.filter((s) => s.elevation !== undefined).length}`);
  console.log(`Land status: ${count(reports.map((r) => r.status ?? (r.fieldOffice ? 'other land' : 'outside California')))}`);
  console.log(`Campgrounds: ${campgrounds.length} (${count(campgrounds.map(([, rules]) => rules[0]))})`);
  for (const [name, rules] of campgrounds) console.log(`  ${name}: ${rules.join(', ')}`);
  console.log(`Not found: ${missing.length}, listed in ${UNRESOLVED}`);
}

if (import.meta.main) await main();
