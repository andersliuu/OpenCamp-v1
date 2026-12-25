import { Hrrr } from './hrrr.ts';

// Keeps the newest forecast file on the device. It lives in a cache of its own: sw.js deletes every other cache whose name starts with
// "opencamp-" at each update, and this one changes four times a day, so it cannot be in the worker's list of files either.
// Not named .gz: Vite would then label it as compressed, and the browser would unpack it before the app does. This edition is local, so the file is the one `npm run forecast` made. Without it the National Weather Service answers alone.
export const FORECAST_URL = './data/hrrr.bin';
const CACHE = 'forecast', KEY = './hrrr.bin.gz', CHECKED = 'forecast-checked';
const HOUR = 3_600_000;
const NEXT = 7.5 * HOUR; // a new run starts every 6 hours and is published some 2 hours later, so asking sooner is pointless

export interface Forecasts {
  /** Settles once the saved copy has been read or, without one, once the first download has worked or failed. Never rejects. */
  ready: Promise<void>;
  current: () => Hrrr | null;
  /** Called with each newer forecast. The signal ends it. */
  onNew: (tell: (forecast: Hrrr) => void, signal?: AbortSignal) => void;
}

const bytes = async (response: Response) => new Uint8Array(await response.arrayBuffer());

/** Reads the saved forecast, then looks for a newer one: now, when the connection comes back, and at most once an hour. */
export function keepForecast(start: Promise<unknown>): Forecasts {
  let current: Hrrr | null = null;
  let busy = false, tried = 0; // tried: when this page last got a whole answer, for as long as there is nothing saved
  const listeners = new Set<(forecast: Hrrr) => void>();
  const open = async () => ('caches' in globalThis ? caches.open(CACHE) : null); // no caches on a plain http address
  const lastAsked = () => { try { return Number(localStorage.getItem(CHECKED)) || 0; } catch { return 0; } };

  function use(forecast: Hrrr) {
    current = forecast;
    for (const tell of listeners) tell(forecast);
  }

  async function look() {
    const now = Date.now();
    // A run from the future would never be replaced: the clock was wrong, or the file is.
    const waiting = current && current.run <= now && now - current.run < NEXT;
    if (busy || waiting || Math.abs(now - (current ? lastAsked() : tried)) < HOUR) return;
    busy = true;
    try {
      // No headers of our own: GitHub refuses the question a browser would then have to ask first.
      const response = await fetch(FORECAST_URL, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`forecast: HTTP ${response.status}`);
      const body = await bytes(response);
      tried = now;
      try { localStorage.setItem(CHECKED, String(now)); } catch { /* asked again on the next visit */ }
      const forecast = await Hrrr.read(body); // throws unless it is whole and readable, and then the old one stays
      if (current && forecast.run <= current.run && current.run <= now) return;
      use(forecast);
      await (await open())?.put(KEY, new Response(body, { headers: { 'Content-Type': 'application/octet-stream' } }));
    } catch (error) {
      console.warn('Forecast:', error); // offline, or a bad file: what is saved stays, and the next chance is soon enough
    } finally {
      busy = false;
    }
  }

  const ready = (async () => {
    await start.catch(() => {});
    try {
      const saved = await (await open())?.match(KEY);
      if (saved) use(await Hrrr.read(await bytes(saved)));
    } catch (error) {
      console.warn('Saved forecast:', error); // the next download replaces it
    }
    const first = look();
    if (!current) await first;
    addEventListener('online', look);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); // back to the app after some hours
    setInterval(look, 10 * 60_000); // look() itself keeps to once an hour
  })().catch((error) => console.warn('Forecast:', error));

  return { ready, current: () => current, onNew(tell, signal) { listeners.add(tell); signal?.addEventListener('abort', () => listeners.delete(tell)); } };
}
