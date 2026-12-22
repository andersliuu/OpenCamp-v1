import { distance } from '@turf/turf';
import type { LngLat } from './types.ts';

/** A weather station: where it is, feet above sea level, its name, and the typical low and high (°F) of each month, January first. From pipeline/normals.ts. */
export type NormalsFile = [lng: number, lat: number, feet: number, name: string, lows: number[], highs: number[]][];
export interface Typical { low: number; high: number; month: string; station: string; miles: number; feet: number }

/** What the month is usually like at the nearest station. Null without stations. */
export function typical(stations: NormalsFile, p: LngLat, now = new Date()): Typical | null {
  let best: NormalsFile[number] | undefined, miles = Infinity;
  for (const station of stations) {
    const d = distance(p, [station[0], station[1]], { units: 'miles' });
    if (d < miles) [best, miles] = [station, d];
  }
  if (!best) return null;
  const month = now.getMonth();
  return { low: best[4][month], high: best[5][month], month: now.toLocaleDateString('en-US', { month: 'long' }), station: best[3], miles, feet: best[2] };
}
