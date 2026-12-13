import { elevation, forecast, nextNightAndDay, type Forecast, type Period } from '../online.ts';
import type { LngLat, Spot } from '../types.ts';
import { el, row } from './el.ts';
import { icon, skyIcon, windTurn } from './icons.ts';

export const formatFeet = (feet: number) => `${feet.toLocaleString('en-US')} ft`;

/** "NWS forecast, updated 3:12 PM", or how old it is when it could not be refreshed. */
export function forecastAge({ updated, fetched }: Forecast, now: number): string {
  const hours = (now - fetched) / 3_600_000;
  if (hours < 2) return `NWS forecast, updated ${new Date(updated).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  const days = Math.round(hours / 24);
  return `NWS forecast from ${days ? `${days} day${days > 1 ? 's' : ''}` : `${Math.round(hours)} hours`} ago`;
}

const noForecast = () => (navigator.onLine ? 'Forecast unavailable' : 'Forecast unavailable offline');

/** Tonight and tomorrow side by side, then how old the forecast is. */
export function weather(found: Forecast | null, now = Date.now()): HTMLElement[] {
  const next = found && nextNightAndDay(found, now);
  if (!next) return [el('p', { className: 'small', textContent: noForecast() })];
  const column = (when: string, what: string, { day, temperature, wind, rain, sky = '' }: Period) => {
    const picture = skyIcon(sky, day);
    const turn = windTurn(wind.split(' ').at(-1)!);
    const arrow = turn === null ? null : icon('arrow');
    if (arrow) arrow.style.transform = `rotate(${turn}deg)`;
    return el('div', { title: sky },
      el('b', { textContent: when }),
      el('p', { className: 'temperature' }, ...(picture ? [icon(picture, sky), ' '] : []), el('span', { textContent: `${temperature}°F` }), ' ', el('small', { textContent: what })),
      el('p', {}, arrow ?? icon('wind'), ` ${wind.replace(' to ', '–')}`),
      ...(rain === null ? [] : [el('p', {}, icon('drop', 'Chance of rain or snow:'), ` ${rain}%`)]));
  };
  const [night, day] = next;
  const isToday = new Date(day.start).toDateString() === new Date(now).toDateString(); // after midnight
  return [el('div', { className: 'days' }, column('Tonight', 'low', night), column(isToday ? 'Today' : 'Tomorrow', 'high', day)), el('p', { className: 'small', textContent: forecastAge(found, now) })];
}

/** Weather and elevation, which fill themselves in as the answers arrive. A saved spot brings its own elevation, so it works offline. */
export function createLiveInfo(lngLat: LngLat, signal: AbortSignal, spot?: Spot): HTMLElement {
  const height = el('div', {}, row('peak', 'Elevation', '', '…'));
  const showHeight = (feet: number | null) => height.replaceChildren(...(feet === null ? [] : [row('peak', 'Elevation', '', formatFeet(feet))]));
  if (spot?.elevation !== undefined) showHeight(spot.elevation); else elevation(lngLat, signal).then(showHeight);
  const live = el('section', { className: 'live' });
  const show = (sky: HTMLElement, age: HTMLElement | '' = '') => live.replaceChildren(el('h3', { textContent: 'Weather' }), sky, height, age);
  show(el('p', { className: 'days small', textContent: 'Loading the forecast…' }));
  forecast(lngLat, signal).then((found) => {
    const [sky, age] = weather(found);
    if (!signal.aborted) show(sky, age);
  });
  return live;
}
