import { elevation, forecast, nextNightAndDay, type Forecast, type Period } from '../online.ts';
import type { LngLat, Spot } from '../types.ts';
import { el } from './el.ts';

export const formatFeet = (feet: number) => `${feet.toLocaleString('en-US')} ft`;

/** "NWS forecast, updated 3:12 PM", or how old it is when it could not be refreshed. */
export function forecastAge({ updated, fetched }: Forecast, now: number): string {
  const hours = (now - fetched) / 3_600_000;
  if (hours < 2) return `NWS forecast, updated ${new Date(updated).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  const days = Math.round(hours / 24);
  return `NWS forecast from ${days ? `${days} day${days > 1 ? 's' : ''}` : `${Math.round(hours)} hours`} ago`;
}

export function weather(found: Forecast | null, now = Date.now()): HTMLElement[] {
  const next = found && nextNightAndDay(found, now);
  if (!next) return [el('p', { className: 'small', textContent: 'Forecast unavailable' })];
  const line = (when: string, what: string, p: Period) => el('p', {}, el('b', { textContent: when }), ` ${what} ${p.temperature}°F, wind ${p.wind}${p.rain === null ? '' : `, ${p.rain}% chance of rain or snow`}`);
  const [night, day] = next;
  const isToday = new Date(day.start).toDateString() === new Date(now).toDateString(); // after midnight
  return [line('Tonight:', 'low', night), line(isToday ? 'Today:' : 'Tomorrow:', 'high', day), el('p', { className: 'small', textContent: forecastAge(found, now) })];
}

/** Elevation and weather, which fill themselves in as the answers arrive. A saved spot brings its own elevation, so it works offline. */
export function createLiveInfo(lngLat: LngLat, signal: AbortSignal, spot?: Spot): HTMLElement {
  const height = el('p', { hidden: true });
  const showHeight = (feet: number | null) => {
    if (feet === null) return;
    height.textContent = `Elevation: ${formatFeet(feet)}`;
    height.hidden = false;
  };
  if (spot?.elevation !== undefined) showHeight(spot.elevation); else elevation(lngLat, signal).then(showHeight);
  const sky = el('div', {}, el('p', { className: 'small', textContent: 'Loading the forecast…' }));
  forecast(lngLat, signal).then((found) => { if (!signal.aborted) sky.replaceChildren(...weather(found)); });
  return el('div', { className: 'live' }, height, el('h3', { textContent: 'Weather' }), sky);
}
