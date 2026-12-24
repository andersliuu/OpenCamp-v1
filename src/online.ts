import type { LngLat } from './types.ts';

/** A day or a night of the forecast. Times are ISO strings with the place's own UTC offset. sky is missing from forecasts saved before version 1.3. */
export interface Period { start: string; end: string; day: boolean; temperature: number; wind: string; rain: number | null; sky?: string }
/** hourly: where its hours are asked for. hours: the first 48 of them, from hourly(). Both are missing from forecasts saved before version 1.6. */
export interface Forecast { updated: string; fetched: number; periods: Period[]; hourly?: string; hours?: Hours }
export interface Hours { start: number; degrees: number[]; chance: (number | null)[] }

const STORE = 'forecasts', KEEP = 100, FRESH = 60 * 60 * 1000, LIMIT = 15_000; // ms

const within = (signal: AbortSignal, ms: number) => AbortSignal.any([signal, AbortSignal.timeout(ms)]);

async function json(url: string, signal: AbortSignal): Promise<any> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

function saved<T>(store = STORE): Record<string, T> {
  try { return JSON.parse(localStorage.getItem(store) ?? '{}'); } catch { return {}; }
}

/** Feet above sea level at a place. Null or an error when it has no answer. */
export type HeightSource = (p: LngLat, signal: AbortSignal) => Promise<number | null>;

/** Exact, but takes 9 to 25 seconds. */
export const usgs: HeightSource = async ([lng, lat], signal) => {
  const { value } = await json(`https://epqs.nationalmap.gov/v1/json?x=${lng}&y=${lat}&units=Feet&wkid=4326`, within(signal, LIMIT));
  const feet = Number(value ?? NaN);
  return feet > -1000 ? feet : null; // -1000000 means no data; NaN fails the comparison too
};

/** Feet above sea level from the first source that knows, or the answer kept for this spot. Null if none does. The panel asks the terrain tiles first; pipeline/spots.ts, in Node, only USGS. */
export async function elevation([lng, lat]: LngLat, signal: AbortSignal, sources: HeightSource[] = [usgs]): Promise<number | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`; // about 10 m
  const known = saved<number>('elevations');
  if (key in known) return known[key]; // the ground does not move
  for (const source of sources) {
    const feet = await source([lng, lat], signal).catch(() => null);
    if (feet === null) continue;
    // Read again: another place may have been saved while this one was on its way.
    try { localStorage.setItem('elevations', JSON.stringify(Object.fromEntries([...Object.entries(saved<number>('elevations')).slice(-(KEEP * 2 - 1)), [key, Math.round(feet)]]))); } catch { /* full or blocked: it just will not be there offline */ }
    return Math.round(feet);
  }
  return null;
}

const forecastKey = ([lng, lat]: LngLat) => `${lat.toFixed(2)},${lng.toFixed(2)}`; // the forecast grid is 2.5 km wide

/** The last forecast received for about the same place, however old. */
export const savedForecast = (p: LngLat): Forecast | null => saved<Forecast>()[forecastKey(p)] ?? null;

/** The National Weather Service forecast, or the last one saved for about the same place. Null if there is neither. */
export async function forecast([lng, lat]: LngLat, signal: AbortSignal, now = Date.now()): Promise<Forecast | null> {
  const key = forecastKey([lng, lat]), last = savedForecast([lng, lat]);
  if (last && now - last.fetched < FRESH) return last;
  try {
    const limit = within(signal, LIMIT); // for the two questions together
    const { properties: { forecast: url, forecastHourly } } = await json(`https://api.weather.gov/points/${lat.toFixed(4)},${lng.toFixed(4)}`, limit);
    const { properties: p } = await json(url, limit);
    const fresh: Forecast = {
      updated: p.updateTime, fetched: now, hourly: forecastHourly,
      periods: p.periods.map((x: any): Period => ({ start: x.startTime, end: x.endTime, day: x.isDaytime, temperature: x.temperature, wind: `${x.windSpeed} ${x.windDirection}`.trim(), rain: x.probabilityOfPrecipitation?.value ?? null, sky: x.shortForecast })),
    };
    keep(key, fresh);
    return fresh;
  } catch {
    return last;
  }
}

function keep(key: string, forecast: Forecast): void {
  const all = Object.entries({ ...saved<Forecast>(), [key]: forecast }).sort((a, b) => b[1].fetched - a[1].fetched).slice(0, KEEP);
  try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(all))); } catch { /* full or blocked: it just will not be there offline */ }
}

/** The same forecast with its next 48 hours, which are kept with it. Null when they do not come. */
export async function withHours(p: LngLat, forecast: Forecast, signal: AbortSignal, now = Date.now()): Promise<Forecast | null> {
  if (forecast.hours) return forecast;
  if (!forecast.hourly) return null;
  try {
    const { properties: { periods } } = await json(forecast.hourly, within(signal, LIMIT));
    const next = (periods as any[]).filter((x) => Date.parse(x.endTime) > now).slice(0, 49); // 48 hours have 49 ends
    const start = Date.parse(next[0].startTime);
    // One value an hour, or the line would lie about when.
    if (next.some((x, i) => Date.parse(x.startTime) !== start + i * 3_600_000 || !Number.isFinite(x.temperature))) return null;
    const full = { ...forecast, hours: { start, degrees: next.map((x) => x.temperature), chance: next.map((x) => x.probabilityOfPrecipitation?.value ?? null) } };
    keep(forecastKey(p), full);
    return full;
  } catch {
    return null;
  }
}

/** The coming night and the day after it, picked by the clock, so that an old forecast still gives the right ones. */
export function nextNightAndDay({ periods }: Forecast, now = Date.now()): [night: Period, day: Period] | null {
  const night = periods.findIndex((p) => !p.day && Date.parse(p.end) > now);
  return night >= 0 && periods[night + 1]?.day ? [periods[night], periods[night + 1]] : null;
}
