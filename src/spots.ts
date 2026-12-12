import type { LandIndex } from './geo/landIndex.ts';
import type { PlacedSpot, Spot } from './types.ts';

/** My spots are optional: without the file, or with a broken one, the map works as usual. */
export async function loadSpots(): Promise<Spot[]> {
  try {
    const res = await fetch('/data/my-spots.json');
    // For a missing file Vite answers 200 with the app's own page.
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return [];
    return await res.json();
  } catch (error) {
    console.error('My spots:', error);
    return [];
  }
}

/** Adds the BLM status, and leaves out spots outside California. */
export function placeSpots(spots: Spot[], land: Pick<LandIndex, 'report'>): PlacedSpot[] {
  return spots.flatMap((spot) => {
    const { onBlm, fieldOffice, status } = land.report(spot.lngLat);
    return onBlm || fieldOffice ? [{ ...spot, status }] : []; // the offices cover all of California
  });
}
