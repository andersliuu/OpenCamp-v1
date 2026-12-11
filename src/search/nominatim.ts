import type { SearchResult } from '../types.ts';

const URL_PREFIX = 'https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=us&viewbox=-124.48,42.01,-114.13,32.53&bounded=1&q=';

let nextCallAt = 0;

/** Nominatim's usage policy allows one request a second. Any failure counts as "no results". */
export async function searchNominatim(query: string): Promise<SearchResult[]> {
  const callAt = Math.max(Date.now(), nextCallAt);
  nextCallAt = callAt + 1000;
  await new Promise((resolve) => setTimeout(resolve, callAt - Date.now()));
  try {
    const res = await fetch(URL_PREFIX + encodeURIComponent(query));
    if (!res.ok) return [];
    const places: { name: string; display_name: string; lat: string; lon: string }[] = await res.json();
    return places.map((p) => ({ label: p.name || p.display_name.split(',')[0], detail: p.display_name, lngLat: [Number(p.lon), Number(p.lat)], source: 'nominatim' }));
  } catch {
    return [];
  }
}
