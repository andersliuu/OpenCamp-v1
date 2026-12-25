import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { NormalsFile } from '../src/normals.ts';
import { STATE_BBOX } from './sources.ts';

// NOAA's 1991-2020 U.S. Climate Normals: the typical low and high of each month at every weather station in and around Nevada.
// They are fixed until the 2001-2030 set comes out, so this runs once, not at every refresh. Public domain.
const URL = 'https://www.ncei.noaa.gov/data/normals-monthly/1991-2020/archive/us-climate-normals_1991-2020_v1.0.1_monthly_temperature_by-variable_c20230403.tar.gz';
const WORK = 'data/build/normals', OUT = 'public/data/normals.json';
const MARGIN = 0.5; // degrees past the border, so a spot near the border gets the nearest station on either side

const tidy = (name: string) => name.toLowerCase().replace(/(^|[\s(/-])[a-z]/g, (c) => c.toUpperCase()).replace(/\bAp\b/, 'Airport');

/** Stations with a low and a high for all twelve months. inventory: id, latitude, longitude, metres, state and name in fixed columns. table: one row per station and month. */
export function toNormals(inventory: string, table: string, [w, s, e, n]: [number, number, number, number]): NormalsFile {
  const [header, ...rows] = table.trim().split('\n').map((line) => line.split(',').map((cell) => cell.trim()));
  const [ID, MONTH, HIGH, LOW] = ['GHCN_ID', 'month', 'MLY-TMAX-NORMAL', 'MLY-TMIN-NORMAL'].map((name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`The normals table has no column "${name}"`);
    return i;
  });
  const months = new Map<string, { lows: number[]; highs: number[] }>();
  for (const row of rows) {
    const [low, high] = [Number(row[LOW]), Number(row[HIGH])];
    if (row[LOW] === '' || row[HIGH] === '' || low < -200 || high < -200) continue; // -9999 and the like mean no value
    const station = months.get(row[ID]) ?? { lows: [], highs: [] };
    station.lows[Number(row[MONTH]) - 1] = Math.round(low);
    station.highs[Number(row[MONTH]) - 1] = Math.round(high);
    months.set(row[ID], station);
  }
  const whole = (values: number[]) => values.length === 12 && !values.includes(undefined as never);
  return inventory.split('\n').flatMap((line): NormalsFile => {
    const [id, lat, lng, metres] = [line.slice(0, 11), Number(line.slice(12, 20)), Number(line.slice(21, 30)), Number(line.slice(31, 37))];
    const found = months.get(id);
    if (!found || !whole(found.lows) || !whole(found.highs) || !(lng >= w && lng <= e && lat >= s && lat <= n)) return [];
    return [[+lng.toFixed(3), +lat.toFixed(3), Math.round(metres * 3.28084), tidy(line.slice(41, 71).trim()), found.lows, found.highs]];
  });
}

async function main() {
  mkdirSync(WORK, { recursive: true });
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${URL}`);
  writeFileSync(`${WORK}/normals.tar.gz`, Buffer.from(await res.arrayBuffer()));
  execFileSync('tar', ['-xzf', `${WORK}/normals.tar.gz`, '-C', WORK, 'mly_inventory.txt', 'mly-normal-allall.csv']);
  const [w, s, e, n] = STATE_BBOX;
  const stations = toNormals(readFileSync(`${WORK}/mly_inventory.txt`, 'utf8'), readFileSync(`${WORK}/mly-normal-allall.csv`, 'utf8'), [w - MARGIN, s - MARGIN, e + MARGIN, n + MARGIN]);
  if (stations.length < 80) throw new Error(`Only ${stations.length} stations: nothing was published.`);
  writeFileSync(`${OUT}.tmp`, JSON.stringify(stations));
  renameSync(`${OUT}.tmp`, OUT);
  console.log(`${OUT}: ${stations.length} stations, ${(statSync(OUT).size / 1e3).toFixed(0)} kB`);
}

if (import.meta.main) await main();
