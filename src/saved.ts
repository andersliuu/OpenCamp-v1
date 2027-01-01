import type { LngLat, Spot } from './types.ts';

// The spots saved with the panel's Save button. They live in this browser only and go nowhere else. Named apart from the California edition's, which is on the same site.
const STORE = 'nevada-saved-spots';
const keyOf = ([lng, lat]: LngLat) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`; // about 1 m

export function savedSpots(): Spot[] {
  try {
    const found = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(found) ? found.filter((s) => Array.isArray(s?.lngLat) && s.lngLat.every(Number.isFinite) && typeof s.where === 'string').map(spotFrom) : [];
  } catch { return []; }
}

/** Named after its coordinates, with whose land it is as the note, which withTitle() then makes the title. */
const spotFrom = ({ lngLat, where }: { lngLat: LngLat; where: string }): Spot =>
  ({ name: keyOf(lngLat), lists: ['Saved here'], note: where, lngLat, url: `https://www.google.com/maps/search/?api=1&query=${keyOf(lngLat).replace(' ', '')}`, found: 'pin', own: true });

export const isSaved = (p: LngLat) => savedSpots().some((s) => keyOf(s.lngLat) === keyOf(p));

/** Saves the point, or forgets it if it was saved. Returns whether it is saved now, or null when the browser keeps nothing. */
export function toggleSaved(lngLat: LngLat, where: string): boolean | null {
  const was = savedSpots(), rest = was.filter((s) => keyOf(s.lngLat) !== keyOf(lngLat)), adding = rest.length === was.length;
  const next = [...rest.map((s) => ({ lngLat: s.lngLat, where: s.note })), ...(adding ? [{ lngLat, where }] : [])];
  try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { return null; }
  return adding;
}
