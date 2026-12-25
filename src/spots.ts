import { parseCoords } from './geo/coords.ts';
import type { LandIndex } from './geo/landIndex.ts';
import { PINS } from './style.ts';
import type { PlacedSpot, Spot } from './types.ts';
import { answerFor } from './ui/infoPanel.ts';

/**
 * My spots are optional: without the file, or with a broken one, the map works as usual.
 * published: a build never holds the file (vite.config.ts takes it out), so asking for it there only logs a 404 on every visit.
 */
export async function loadSpots(published: boolean = import.meta.env.PROD): Promise<Spot[]> {
  if (published) return [];
  try {
    const res = await fetch('data/my-spots.json');
    // For a missing file Vite answers 200 with the app's own page.
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return [];
    return await res.json();
  } catch (error) {
    console.error('My spots:', error);
    return [];
  }
}

/** A dropped pin is named after its coordinates. If it has a note, that is the better title, and the coordinates move to the note. */
export function withTitle<S extends Pick<Spot, 'name' | 'note'>>(spot: S): S {
  const [title, ...rest] = spot.note.split('\n');
  return title && parseCoords(spot.name) ? { ...spot, name: title, note: [spot.name, ...rest].join('\n') } : spot;
}

/** Picks each spot's pin, answer and title, and leaves out spots outside Nevada. */
export function placeSpots(spots: Spot[], land: Pick<LandIndex, 'report'>): PlacedSpot[] {
  return spots.flatMap((spot) => {
    const report = land.report(spot.lngLat), { agency, fieldOffice, status } = report;
    // The offices cover all of Nevada.
    return agency || fieldOffice ? [{ ...withTitle(spot), pin: spot.category ?? status ?? 'other', answer: spot.category ? PINS[spot.category].label : answerFor(report).title }] : [];
  });
}
