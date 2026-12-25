import type { LngLat } from '../types.ts';

/** Longitude, latitude, name, the area it is in, routes, miles to the nearest open land (0 on it; null when unknown), sport routes, trad routes, boulder problems, grades, OpenBeta's id. */
export type Crag = [number, number, string, string, number, number | null, number, number, number, string, string];
/** all: false when there were too many to map, and only crags with more than BIG routes were kept. */
export interface CragsFile { all: boolean; crags: Crag[] }

/** A crag with more routes than this shows zoomed out. */
export const BIG = 15;
/** How near open land is, in a straight line: close enough to camp at the crag, a drive away, or neither. */
export type Camp = 'camp' | 'near' | 'far';
export const CAMP_MILES = 2, NEAR_MILES = 15;
export const campOf = (miles: number | null): Camp => (miles === null || miles > NEAR_MILES ? 'far' : miles <= CAMP_MILES ? 'camp' : 'near');

const same = (a: number, b: number) => Math.abs(a - b) < 0.000006;
/** Which crag stands exactly at p, as in a shared link. -1 if none does. */
export const cragAt = (crags: Crag[], [lng, lat]: LngLat): number => crags.findIndex((crag) => same(crag[0], lng) && same(crag[1], lat));

export const cragUrl = (id: string) => `https://openbeta.io/area/${encodeURIComponent(id)}`;
