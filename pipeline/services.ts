import { bbox } from '@turf/turf';
import type { Feature } from 'geojson';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { ServiceKind, ServicesFile } from '../src/geo/services.ts';
import { setDate } from './dates.ts';

const EXTRACT = 'https://download.geofabrik.de/north-america/us/california/california-latest.osm.pbf';
const RAW = 'data/raw/california.osm.pbf';
const OUT = 'public/data/services.json';

/** What a place offers; a gas station can also sell propane. Private and closed ones offer nothing. */
export function kindsOf(tags: Record<string, string>): ServiceKind[] {
  if (/^(private|no)$/.test(tags.access ?? '') || tags.disused === 'yes' || tags.abandoned === 'yes' || /^(broken|closed|out_of_order|needs_maintenance|non-operational)$/.test(tags.operational_status ?? '')) return [];
  const undrinkable = tags.drinking_water === 'no';
  return [
    ...(tags.amenity === 'drinking_water' && !undrinkable ? ['water' as const] : []),
    ...(tags.amenity === 'water_point' && !undrinkable ? ['water-point' as const] : []),
    ...(tags.amenity === 'sanitary_dump_station' ? ['dump' as const] : []),
    ...(tags.amenity === 'fuel' ? ['gas' as const] : []),
    ...(tags.shop === 'gas' || tags['fuel:lpg'] === 'yes' ? ['propane' as const] : []),
    ...(tags.amenity === 'waste_disposal' ? ['trash' as const] : []),
    ...(tags.natural === 'spring' ? ['spring' as const] : []),
  ];
}

/** Buildings and areas become the middle of their bounding box. osmium gives each outline twice, as a line and as an area, so places are told apart by position. */
export function toServices(features: Feature[]): ServicesFile {
  const out: ServicesFile = { water: [], 'water-point': [], dump: [], gas: [], propane: [], trash: [], spring: [] };
  const seen = new Set<string>();
  for (const f of features) {
    const tags = f.properties as Record<string, string>;
    const [w, s, e, n] = bbox(f);
    const [lng, lat] = [+((w + e) / 2).toFixed(5), +((s + n) / 2).toFixed(5)];
    const name = tags.name ?? tags.brand ?? tags.operator;
    for (const kind of kindsOf(tags)) {
      const key = `${kind} ${lng} ${lat}`;
      if (!seen.has(key)) out[kind].push(name ? [lng, lat, name] : [lng, lat]);
      seen.add(key);
    }
  }
  return out;
}

/** OpenStreetMap's California, and the day it is from. 1.3 GB: a download that stopped halfway is picked up where it left off. Delete the file to get a newer one. */
export function osmExtract(): { path: string; date: string } {
  mkdirSync('data/raw', { recursive: true });
  if (!existsSync(RAW)) {
    execFileSync('curl', ['-L', '--fail', '-C', '-', '-o', `${RAW}.part`, EXTRACT], { stdio: 'inherit' });
    renameSync(`${RAW}.part`, RAW);
  }
  return { path: RAW, date: execFileSync('osmium', ['fileinfo', '-g', 'header.option.timestamp', RAW], { encoding: 'utf8' }).trim() };
}

function main() {
  const { date } = osmExtract();
  mkdirSync('data/build', { recursive: true });
  execFileSync('osmium', ['tags-filter', '--overwrite', '-o', 'data/build/services.osm.pbf', RAW,
    'nwr/amenity=drinking_water,water_point,sanitary_dump_station,fuel,waste_disposal', 'nwr/shop=gas', 'nwr/fuel:lpg=yes', 'nwr/natural=spring'], { stdio: 'inherit' });
  execFileSync('osmium', ['export', '--overwrite', '-f', 'geojson', '-o', 'data/build/services.geojson', 'data/build/services.osm.pbf'], { stdio: 'inherit' });
  const services = toServices(JSON.parse(readFileSync('data/build/services.geojson', 'utf8')).features);
  const counts = Object.entries(services).map(([kind, places]) => `${kind} ${places.length}`).join(', ');
  if (services.water.length < 1000 || services.gas.length < 4000) throw new Error(`Too few places, nothing was published: ${counts}`);
  writeFileSync(`${OUT}.tmp`, JSON.stringify(services));
  renameSync(`${OUT}.tmp`, OUT);
  setDate('services', date);
  console.log(`${OUT}: ${counts}; ${(statSync(OUT).size / 1e6).toFixed(1)} MB; OpenStreetMap as of ${date}`);
}

if (import.meta.main) main();
