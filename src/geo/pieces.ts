import { booleanPointInPolygon } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import type { LngLat } from '../types.ts';

/** One polygon with its bounding box and the properties of the feature it came from. */
export interface Piece<P> { w: number; s: number; e: number; n: number; polygon: Polygon; properties: P }

export function toPieces<P>(features: Feature<Polygon | MultiPolygon, P>[]): Piece<P>[] {
  return features.flatMap(({ geometry: g, properties }) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((coordinates) => {
    let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of coordinates[0]) { w = Math.min(w, x); s = Math.min(s, y); e = Math.max(e, x); n = Math.max(n, y); }
    return { w, s, e, n, polygon: { type: 'Polygon' as const, coordinates }, properties };
  }));
}

export function contains({ w, s, e, n, polygon }: Piece<unknown>, p: LngLat): boolean {
  return p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n && booleanPointInPolygon(p, polygon);
}
