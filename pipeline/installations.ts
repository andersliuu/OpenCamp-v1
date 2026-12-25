import type { LngLat } from '../src/types.ts';

/** BLM's military polygons carry no names. Each point names the polygon it falls in; one that falls in none names nothing. Approximate, and only ever a label. */
export const INSTALLATIONS: [name: string, lng: number, lat: number][] = [
  ['Nellis Air Force Base', -115.034, 36.236],
  ['Creech Air Force Base', -115.673, 36.587],
  ['Nevada Test and Training Range', -116.6, 37.6],
  ['Nevada Test and Training Range', -115.55, 36.85],
  ['Naval Air Station Fallon', -118.701, 39.417],
  ['Hawthorne Army Depot', -118.65, 38.55],
];

/** Army Corps of Engineers lakes that BLM's data counts as military. None is known in Nevada. */
export const PUBLIC_LAKES: Record<string, LngLat> = {};
