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
/** The crags that stand exactly at p, as in a shared link: one, or several where OpenBeta gave a whole area's walls the area's own place. */
export const cragsAt = (crags: Crag[], [lng, lat]: LngLat): Crag[] => crags.filter((crag) => same(crag[0], lng) && same(crag[1], lat));

/** What is drawn for a place: i is its first crag's place in the file, n how many crags stand on the point, routes all of theirs together. */
export interface CragMark { at: LngLat; i: number; n: number; routes: number; name: string; camp: Camp }
/**
 * One mark for each place. Crags on exactly the same point become one, named for the area most of them are in, or for the largest of them
 * when no area is on record. A mark keeps the place in the list of its first crag.
 */
export function cragMarks(crags: Crag[]): CragMark[] {
  const places = new Map<string, number[]>();
  crags.forEach(([lng, lat], i) => {
    const key = `${lng},${lat}`, found = places.get(key);
    if (found) found.push(i); else places.set(key, [i]);
  });
  return [...places.values()].map((at) => {
    const here = at.map((i) => crags[i]), [first] = here;
    const areas = new Map<string, number>();
    for (const crag of here) if (crag[3]) areas.set(crag[3], (areas.get(crag[3]) ?? 0) + 1);
    const area = [...areas].sort((a, b) => b[1] - a[1])[0]?.[0];
    return { at: [first[0], first[1]], i: at[0], n: here.length, routes: here.reduce((sum, crag) => sum + crag[4], 0), name: here.length > 1 ? area ?? first[2] : first[2], camp: campOf(first[5]) };
  });
}

export const cragUrl = (id: string) => `https://openbeta.io/area/${encodeURIComponent(id)}`;
