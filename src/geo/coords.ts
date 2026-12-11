import { CA_BBOX } from '../../pipeline/sources.ts';
import type { LngLat } from '../types.ts';

const [W, S, E, N] = CA_BBOX;
const inCalifornia = ([lng, lat]: LngLat) => lng >= W && lng <= E && lat >= S && lat <= N;

/** null means the input is not coordinates at all. */
export function parseCoords(input: string): { lngLat: LngLat } | { error: string } | null {
  const text = input.toUpperCase().replace(/[°º'′’"″”,]/g, ' ').replace(/\s+/g, ' ').trim();
  const lngLat = parseDecimal(text) ?? parseHemispheres(text);
  if (!lngLat) return null;
  const swapped: LngLat = [lngLat[1], lngLat[0]];
  if (inCalifornia(lngLat)) return { lngLat };
  if (inCalifornia(swapped)) return { lngLat: swapped };
  return { error: 'Those coordinates are outside California. Western longitudes need a minus sign, as in 36.6066, -118.1090.' };
}

/** "36.6066 -118.1090" */
function parseDecimal(text: string): LngLat | null {
  const m = /^([-+]?\d+(?:\.\d+)?) ([-+]?\d+(?:\.\d+)?)$/.exec(text);
  return m && [Number(m[2]), Number(m[1])];
}

/** "36 36 23.8 N 118 06 32.4 W" or "N36 36.397 W118 06.540": degrees, then optional minutes and seconds */
function parseHemispheres(text: string): LngLat | null {
  if (!/^[\d. NSEW]+$/.test(text)) return null;
  const parts = /^[NSEW]/.test(text)
    ? [...text.matchAll(/([NSEW]) ?([\d. ]+)/g)].map((m) => [m[1], m[2]])
    : [...text.matchAll(/([\d. ]+?) ?([NSEW])/g)].map((m) => [m[2], m[1]]);
  const value = (letters: string) => {
    const part = parts.find(([letter]) => letters.includes(letter));
    if (!part) return NaN;
    const [deg, min = 0, sec = 0] = part[1].trim().split(' ').map(Number);
    return (deg + min / 60 + sec / 3600) * ('SW'.includes(part[0]) ? -1 : 1);
  };
  const lngLat: LngLat = [value('EW'), value('NS')];
  return parts.length === 2 && lngLat.every(Number.isFinite) ? lngLat : null;
}
