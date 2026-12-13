import { distance } from '@turf/turf';
import { parseCoords } from '../geo/coords.ts';
import { loadData } from '../retry.ts';
import type { SearchResult } from '../types.ts';
import { Gazetteer, type GazetteerFile } from './gazetteer.ts';
import { searchNominatim } from './nominatim.ts';

let gazetteer: Promise<Gazetteer> | null = null;

function loadGazetteer(): Promise<Gazetteer> {
  gazetteer ??= loadData<GazetteerFile>('gazetteer.json').then((file) => new Gazetteer(file)).catch(() => {
    gazetteer = null; // so the next search tries again
    throw new Error('Could not load the place names. Is the map server still running?');
  });
  return gazetteer;
}

/** Rejects when the query is coordinates outside California; the message is meant for the user. */
export async function search(query: string, { online }: { online: boolean }): Promise<SearchResult[]> {
  if (!query.trim()) return [];
  const coords = parseCoords(query);
  if (coords && 'error' in coords) throw new Error(coords.error);
  if (coords) {
    const [lng, lat] = coords.lngLat;
    return [{ label: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, detail: 'Coordinates', lngLat: coords.lngLat, source: 'coords' }];
  }
  const [local, remote] = await Promise.all([loadGazetteer().then((g) => g.search(query)), online ? searchNominatim(query) : []]);
  return [...local, ...remote.filter((r) => !local.some((l) => samePlace(l, r)))];
}

function samePlace(a: SearchResult, b: SearchResult): boolean {
  const [x, y] = [a.label.toLowerCase(), b.label.toLowerCase()];
  return (x.includes(y) || y.includes(x)) && distance(a.lngLat, b.lngLat, { units: 'meters' }) < 200;
}
