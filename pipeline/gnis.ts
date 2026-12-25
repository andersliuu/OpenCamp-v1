import { pointOnFeature, area } from '@turf/turf';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { unpack } from '../src/geo/packed.ts';
import type { GazetteerFile } from '../src/search/gazetteer.ts';
import { setDate } from './dates.ts';
import { STATE_BBOX } from './sources.ts';

const URL = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_NV_Text.zip';
// Waterworks, administrative areas, and census areas that repeat a town's name.
const DROP = ['Canal', 'Channel', 'Civil', 'Census', 'Gut', 'Levee'];
// Areas the app itself draws, by restriction kind, so "Trona Pinnacles" is found offline.
const AREA_KINDS: Record<string, string> = { wilderness: 'Wilderness', wsa: 'Wilderness Study Area', acec: 'ACEC', srma: 'Recreation Area', nlcs: 'National Monument or Conservation Area', recsite: 'Recreation Site' };

const res = await fetch(URL);
if (!res.ok) throw new Error(`HTTP ${res.status} from ${URL}`);
mkdirSync('data/raw', { recursive: true });
writeFileSync('data/raw/gnis.zip', Buffer.from(await res.arrayBuffer()));
const text = execFileSync('unzip', ['-p', 'data/raw/gnis.zip', 'Text/DomesticNames_NV.txt'], { encoding: 'utf8', maxBuffer: 1e8 });

const [header, ...lines] = text.replace(/^﻿/, '').trim().split(/\r?\n/).map((line) => line.split('|'));
const column = (name: string) => {
  const i = header.indexOf(name);
  if (i < 0) throw new Error(`GNIS file has no column "${name}"`);
  return i;
};
const [NAME, CLASS, COUNTY, LAT, LNG] = ['feature_name', 'feature_class', 'county_name', 'prim_lat_dec', 'prim_long_dec'].map(column);

const out: GazetteerFile = { kinds: [], counties: [], places: [] };
const indexIn = (list: string[], value: string) => (list.includes(value) ? list.indexOf(value) : list.push(value) - 1);
const add = (name: string, kind: string, county: string, lng: number, lat: number) =>
  out.places.push([name, indexIn(out.kinds, kind), county ? indexIn(out.counties, county) : -1, Number(lng.toFixed(5)), Number(lat.toFixed(5))]);

const [w, s, e, n] = STATE_BBOX;
for (const row of lines) {
  const [lng, lat] = [Number(row[LNG]), Number(row[LAT])];
  if (DROP.includes(row[CLASS]) || row[NAME].endsWith('(historical)') || !(lng >= w && lng <= e && lat >= s && lat <= n)) continue;
  add(row[NAME], row[CLASS], row[COUNTY], lng, lat);
}

const index = unpack(JSON.parse(readFileSync('public/data/index.json', 'utf8')));
const largest = new Map<string, (typeof index.restrictions.features)[number]>();
const sites = new Set(index.recsites.features.map((f) => f.properties.name)); // already added as points below
for (const f of index.restrictions.features) {
  if (f.properties.agency === 'USFS' && sites.has(f.properties.name)) continue;
  const key = f.properties.kind + f.properties.name;
  if (AREA_KINDS[f.properties.kind] && area(f) > area(largest.get(key) ?? { type: 'FeatureCollection', features: [] })) largest.set(key, f);
}
for (const f of largest.values()) {
  const [lng, lat] = pointOnFeature(f).geometry.coordinates;
  add(f.properties.name, AREA_KINDS[f.properties.kind], '', lng, lat);
}
for (const { properties: { name, type }, geometry } of index.recsites.features) {
  if (name && type !== 'Toilet') add(name, type.split(' - ')[0], '', geometry.coordinates[0], geometry.coordinates[1]);
}

writeFileSync('data/raw/gazetteer.json', JSON.stringify(out));
renameSync('data/raw/gazetteer.json', 'public/data/gazetteer.json');
setDate('places', new Date().toISOString());
console.log(`gazetteer.json: ${out.places.length} places, ${(statSync('public/data/gazetteer.json').size / 1e6).toFixed(1)} MB`);
