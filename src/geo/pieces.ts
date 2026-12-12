import { area, booleanPointInPolygon, length, lineString } from '@turf/turf';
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

/** Whether the straight line from a to b passes over the polygon. */
export function crosses(piece: Piece<unknown>, a: LngLat, b: LngLat): boolean {
  const { w, s, e, n, polygon } = piece;
  if (Math.max(a[0], b[0]) < w || Math.min(a[0], b[0]) > e || Math.max(a[1], b[1]) < s || Math.min(a[1], b[1]) > n) return false;
  if (contains(piece, a) || contains(piece, b)) return true;
  // Which side of the line p-q the point r is on.
  const side = (p: number[], q: number[], r: number[]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return polygon.coordinates.some((ring) => ring.some((q, i) => i > 0 && side(a, b, ring[i - 1]) !== side(a, b, q) && side(ring[i - 1], q, a) !== side(ring[i - 1], q, b)));
}

/** Narrower than 20 m on average: a mismatch between two boundaries, not somewhere to camp. */
export function isSliver(polygon: Polygon): boolean {
  return (2 * area(polygon)) / length(lineString(polygon.coordinates[0]), { units: 'meters' }) < 20;
}

export function contains({ w, s, e, n, polygon }: Piece<unknown>, p: LngLat): boolean {
  return p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n && booleanPointInPolygon(p, polygon);
}
