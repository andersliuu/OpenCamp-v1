import { bearing, distance } from '@turf/turf';
import type { LngLat, Nearby } from '../types.ts';
import { COMPASS } from './landIndex.ts';

export type ServiceKind = 'water' | 'water-point' | 'dump' | 'gas' | 'propane' | 'trash' | 'spring';
/** Longitude, latitude and, if it has one, a name. */
export type Place = [number, number, string?];
export type ServicesFile = Record<ServiceKind, Place[]>;

/** The closest tap or water point, dump station, gas and spring to p. Springs are never counted as water: they are untreated and may be dry. */
export function nearbyServices(services: ServicesFile, p: LngLat): Nearby[] {
  // Flat-earth distances are good enough to pick the closest; the result is measured properly.
  const k = Math.cos((p[1] * Math.PI) / 180);
  const closest = (label: Nearby['label'], candidates: [places: Place[], what: string][]): Nearby[] => {
    let best = Infinity, found: Place | null = null, what = '';
    for (const [places, text] of candidates) {
      for (const place of places) {
        const d = ((place[0] - p[0]) * k) ** 2 + (place[1] - p[1]) ** 2;
        if (d < best) [best, found, what] = [d, place, text || (place[2] ?? '')];
      }
    }
    if (!found) return [];
    const at: LngLat = [found[0], found[1]];
    return [{ label, what, miles: distance(p, at, { units: 'miles' }), bearing: COMPASS[Math.round((bearing(p, at) + 360) / 45) % 8] }];
  };
  return [
    ...closest('water', [[services.water, 'drinking water tap'], [services['water-point'], 'water point']]),
    ...closest('dump station', [[services.dump, '']]),
    ...closest('gas', [[services.gas, '']]),
    ...closest('spring', [[services.spring, 'untreated, may be dry']]),
  ];
}
