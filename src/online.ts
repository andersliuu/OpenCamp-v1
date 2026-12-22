import type { LngLat } from './types.ts';

/** A day or a night of the forecast. Times are ISO strings with the place's own UTC offset. sky is missing from forecasts saved before version 1.3. */
export interface Period { start: string; end: string; day: boolean; temperature: number; wind: string; rain: number | null; sky?: string }
export interface Forecast { updated: string; fetched: number; periods: Period[] }

const STORE = 'forecasts', KEEP = 100, FRESH = 60 * 60 * 1000;

async function json(url: string, signal: AbortSignal): Promise<any> {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

function saved<T>(store = STORE): Record<string, T> {
  try { return JSON.parse(localStorage.getItem(store) ?? '{}'); } catch { return {}; }
}

/** Feet above sea level from USGS, or the answer it gave for this spot before. Null if it has none, or cannot be reached and was never asked. */
export async function elevation([lng, lat]: LngLat, signal: AbortSignal): Promise<number | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`; // about 10 m
  const known = saved<number>('elevations');
  if (key in known) return known[key]; // the ground does not move
  try {
    const { value } = await json(`https://epqs.nationalmap.gov/v1/json?x=${lng}&y=${lat}&units=Feet&wkid=4326`, signal);
    const feet = Number(value ?? NaN);
    if (!(feet > -1000)) return null; // -1000000 means no data; NaN fails the comparison too
    try { localStorage.setItem('elevations', JSON.stringify(Object.fromEntries([...Object.entries(known).slice(-(KEEP * 2 - 1)), [key, Math.round(feet)]]))); } catch { /* full or blocked: it just will not be there offline */ }
    return Math.round(feet);
  } catch {
    return null;
  }
}

/** The National Weather Service forecast, or the last one saved for about the same place. Null if there is neither. */
export async function forecast([lng, lat]: LngLat, signal: AbortSignal, now = Date.now()): Promise<Forecast | null> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`; // the forecast grid is 2.5 km wide
  const last = saved<Forecast>()[key];
  if (last && now - last.fetched < FRESH) return last;
  try {
    const { properties: { forecast: url } } = await json(`https://api.weather.gov/points/${lat.toFixed(4)},${lng.toFixed(4)}`, signal);
    const { properties: p } = await json(url, signal);
    const fresh: Forecast = {
      updated: p.updateTime, fetched: now,
      periods: p.periods.map((x: any): Period => ({ start: x.startTime, end: x.endTime, day: x.isDaytime, temperature: x.temperature, wind: `${x.windSpeed} ${x.windDirection}`.trim(), rain: x.probabilityOfPrecipitation?.value ?? null, sky: x.shortForecast })),
    };
    const all = Object.entries({ ...saved<Forecast>(), [key]: fresh }).sort((a, b) => b[1].fetched - a[1].fetched).slice(0, KEEP);
    try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(all))); } catch { /* full or blocked: it just will not be there offline */ }
    return fresh;
  } catch {
    return last ?? null;
  }
}

/** The coming night and the day after it, picked by the clock, so that an old forecast still gives the right ones. */
export function nextNightAndDay({ periods }: Forecast, now = Date.now()): [night: Period, day: Period] | null {
  const night = periods.findIndex((p) => !p.day && Date.parse(p.end) > now);
  return night >= 0 && periods[night + 1]?.day ? [periods[night], periods[night + 1]] : null;
}
