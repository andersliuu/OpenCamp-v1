import type { OnlineLayer } from '../map.ts';
import { hrrrAge } from '../weather.ts';
import { el, longDate } from './el.ts';

const shortDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(iso).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }) : 'earlier');

/** One line for each source that is not answering, with what is on screen in its place. */
export function sourceNotes(failed: ReadonlySet<OnlineLayer>, dates: Record<string, string>): string[] {
  const has = (...ids: OnlineLayer[]) => ids.some((id) => failed.has(id));
  return [
    ...(has('imagery') ? [`USGS imagery isn't answering. Showing the topo map${has('topo') ? `, from the copy saved ${shortDate(dates.topo)}` : ''}.`]
      : has('topo') ? [`USGS map isn't answering. Showing the copy from ${shortDate(dates.topo)}.`] : []),
    ...(has('roads', 'roads-far', 'roads-near') ? [`USGS roads aren't answering. Showing main roads from ${shortDate(dates.roads)}.`] : []),
    ...(has('other') ? ["Other public land isn't answering, so it isn't shown."] : []),
    ...(has('land', 'forest-roads', 'blm-routes', 'topo-saved', 'roads-saved', 'highways') ? ['Some land colours or roads did not load. Check your connection, then move the map or reload.'] : []),
  ];
}

const DAY = 86_400_000;
const SAVED: [key: string, label: string][] = [['land', 'Land, forests and BLM routes'], ['places', 'Place names'], ['services', 'Water and services'], ['crags', 'Climbing crags'], ['roads', 'Main roads'], ['topo', 'Topo map copy']];

/** When each saved copy was taken, and a plain warning once the land is over 60 days old: the monthly refresh has then stopped. */
export function savedDates(dates: Record<string, string>, now = Date.now()): HTMLElement {
  const age = Math.floor((now - Date.parse(dates.land)) / DAY);
  return el('div', { className: 'small', id: 'dates' },
    ...(age > 60 ? [el('p', { className: 'ended', textContent: `The land data is ${age} days old. It should refresh every month, so that has stopped. Check with the field office before relying on it.` })] : []),
    el('p', { textContent: 'Saved on this device, for when a map server is down or there is no signal:' }),
    el('ul', {}, ...SAVED.filter(([key]) => dates[key]).map(([key, label]) => el('li', { textContent: `${label}: ${longDate(dates[key])}` })),
      el('li', { id: 'forecast-date', hidden: true }))); // filled in once there is one: see showForecastDate()
}

/** The line for the forecast in the Layers menu. */
export function showForecastDate(line: HTMLElement, forecast: { model: string; run: number }, now = Date.now()): void {
  const { text, old } = hrrrAge(forecast, now);
  line.textContent = `Weather: ${text}`;
  line.classList.toggle('ended', old);
  line.hidden = false;
}
