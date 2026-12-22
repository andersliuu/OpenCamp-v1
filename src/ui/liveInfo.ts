import type { Forecasts } from '../forecast.ts';
import type { PointForecast, Spell } from '../hrrr.ts';
import { elevation, forecast, type Forecast } from '../online.ts';
import { typical, type NormalsFile } from '../normals.ts';
import type { LngLat, Spot } from '../types.ts';
import { columns, comingSteps, dayName, heightNote, hourName, hrrrAge, pacificHour, skyWords, smokeWords, span, valleyNote, warnings, wet, ZONE, type Column } from '../weather.ts';
import { el, row } from './el.ts';
import { icon, POINTS, skyIcon, windTurn } from './icons.ts';

export const formatFeet = (feet: number) => `${feet.toLocaleString('en-US')} ft`;

/** "NWS forecast, updated 3:12 PM", or how old it is when it could not be refreshed. */
export function forecastAge({ updated, fetched }: Forecast, now: number): string {
  const hours = (now - fetched) / 3_600_000;
  if (hours < 2) return `NWS forecast, updated ${new Date(updated).toLocaleTimeString('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' })}`;
  const days = Math.round(hours / 24);
  return `NWS forecast from ${days ? `${days} day${days > 1 ? 's' : ''}` : `${Math.round(hours)} hours`} ago`;
}

const noForecast = () => (navigator.onLine ? 'Forecast unavailable' : 'Forecast unavailable offline');

/** What the month is usually like, for when there is no forecast to show: labelled so that nobody takes it for one. */
function usual(normals: NormalsFile, lngLat: LngLat, now: number): HTMLElement[] {
  const found = typical(normals, lngLat, new Date(now));
  if (!found) return [el('p', { className: 'small', textContent: noForecast() })];
  const column = (when: string, what: string, degrees: number) => el('div', {}, el('b', { textContent: when }), temperature(degrees, what));
  return [
    el('div', {}, el('p', { className: 'typical', textContent: `Typical for ${found.month}, not a forecast` }),
      el('div', { className: 'days usual' }, column('Nights', 'low', found.low), column('Days', 'high', found.high))),
    el('p', { className: 'small', textContent: `${noForecast()}. ${station(found)}` }),
  ];
}

const station = ({ station: name, miles, feet }: NonNullable<ReturnType<typeof typical>>) =>
  `Averages for 1991–2020 at ${name}, ${miles < 1 ? 'under a mile' : `${Math.round(miles)} mi`} away, at ${formatFeet(feet)}. Higher ground is colder.`;

const temperature = (degrees: number, what: string, sky = '', day = true) => {
  const picture = skyIcon(sky, day);
  return el('p', { className: 'temperature' }, ...(picture ? [icon(picture, sky), ' '] : []), el('span', { textContent: `${degrees}°F` }), ' ', el('small', { textContent: what }));
};

/** An arrow that flies with a wind from that direction, such as "SW", or the wind sign when there is none. */
function windIcon(from: string): SVGSVGElement {
  const turn = windTurn(from);
  if (turn === null) return icon('wind');
  const arrow = icon('arrow');
  arrow.style.transform = `rotate(${turn}deg)`;
  return arrow;
}
const compass = (degrees: number) => POINTS[Math.round(degrees / 22.5) % 16];
const gusts = ({ wind, gust }: Spell) => (gust > wind ? `, gusts ${gust}` : '');

function dayColumn(c: Column, normals: NormalsFile, lngLat: LngLat, now: number): HTMLElement {
  const what = c.night ? 'low' : 'high', title = el('b', { textContent: c.when });
  if (c.source === 'typical') {
    const found = typical(normals, lngLat, new Date(now));
    if (!found) return el('div', {}, title, el('p', { className: 'small', textContent: noForecast() }));
    return el('div', {}, title, temperature(c.night ? found.low : found.high, what), el('p', { className: 'small', textContent: `Typical for ${found.month}, not a forecast` }));
  }
  if (c.source === 'nws') {
    const { day, temperature: degrees, wind, rain, sky = '' } = c.period;
    return el('div', { title: sky }, title, temperature(degrees, what, sky, day),
      el('p', {}, windIcon(wind.split(' ').at(-1)!), ` ${wind.replace(' to ', '–')}`),
      ...(rain === null ? [] : [el('p', {}, icon('drop', 'Chance of rain or snow:'), ` ${rain}%`)]));
  }
  const { half, chance } = c, sky = skyWords(half, !c.night), from = compass(half.from), falls = wet(half), smoke = smokeWords(half.smoke);
  return el('div', { title: sky }, title, temperature(c.night ? half.low : half.high, what, sky, !c.night),
    el('p', {}, windIcon(from), ' ', el('span', { textContent: `${half.wind}${gusts(half)} mph ${from}` })),
    // HRRR has the amount, the Weather Service the chance. Neither is made from the other.
    ...(falls || chance !== null ? [el('p', {}, icon('drop', falls ? 'Rain or snow:' : 'Chance of rain or snow:'), ' ', el('span', { textContent: [falls, ...(chance === null ? [] : [falls ? `${chance}% chance` : `${chance}%`])].filter(Boolean).join(', ') }))] : []),
    ...(smoke ? [el('p', {}, icon('smoke'), ' ', el('span', { textContent: `${smoke[0].toUpperCase()}${smoke.slice(1)}` }))] : []));
}

/** Tonight and tomorrow side by side, under anything that would change where you camp, then where it comes from and how old it is. */
export function weather(nws: Forecast | null, now = Date.now(), normals: NormalsFile = [], lngLat: LngLat = [0, 0], hrrr: PointForecast | null = null): HTMLElement[] {
  const cols = columns(hrrr, nws, now);
  if (cols.every((c) => c.source === 'typical')) return usual(normals, lngLat, now);
  const alerts = warnings(cols, hrrr, now);
  const [night, day] = cols, mixed = night.source !== day.source;
  const age = (c: Column) => {
    const lead = mixed ? `${c.when}: ` : '';
    if (c.source === 'hrrr') {
      const { text, old } = hrrrAge(hrrr!, now);
      const chance = cols.some((other) => other.source === 'hrrr' && other.chance !== null) ? ' Chance of rain: NWS.' : '';
      return [el('span', { className: old ? 'ended' : '', textContent: `${lead}${text}` }), chance && `.${chance}`];
    }
    if (c.source === 'nws') return [`${lead}${forecastAge(nws!, now)}`];
    const found = typical(normals, lngLat, new Date(now));
    return [`${lead}${found ? station(found) : noForecast()}`];
  };
  return [
    el('div', {}, ...(alerts.length ? [el('p', { className: 'alert', textContent: `${alerts.join('. ')}.` })] : []), el('div', { className: 'days' }, ...cols.map((c) => dayColumn(c, normals, lngLat, now)))),
    el('div', { className: 'small' }, ...(mixed ? cols : [night]).flatMap((c) => [el('p', {}, ...age(c)), ' '])),
  ];
}

/** The rest of the forecast, a row for each 3 hours. Null once all of it has passed. */
export function coming(hrrr: PointForecast, now = Date.now()): HTMLDetailsElement | null {
  const days = comingSteps(hrrr, now);
  if (!days.length) return null;
  const head = (text: string, hidden = false) => Object.assign(el('th', {}, hidden ? el('span', { className: 'sr-only', textContent: text }) : text), { scope: 'col' });
  const line = (step: Spell) => {
    const middle = pacificHour((step.start + step.end) / 2);
    const day = middle >= 6 && middle < 18, sky = skyWords(step, day), from = compass(step.from), falls = wet(step), smoke = smokeWords(step.smoke);
    return el('tr', {},
      Object.assign(el('th', { textContent: span(step.start, step.end) }), { scope: 'row' }),
      el('td', { title: sky }, icon(skyIcon(sky, day)!, sky)),
      el('td', { textContent: step.low === step.high ? `${step.high}°` : `${step.low}–${step.high}°` }),
      el('td', { title: `From the ${from}` }, windIcon(from), el('span', { className: 'sr-only', textContent: `From the ${from}, ` }), `${step.wind}${step.gust > step.wind ? `, gust ${step.gust}` : ''}`),
      el('td', {}, ...[falls, smoke].filter(Boolean).map((text) => el('div', { textContent: text }))));
  };
  const last = days.at(-1)!.steps.at(-1)!.end;
  return el('details', { className: 'coming' },
    el('summary', {}, 'Next 48 hours', el('span', { className: 'small', textContent: ` to ${hourName(last)} ${dayName(last, now).replace(/^To/, 'to')}` })),
    el('table', {},
      el('thead', {}, el('tr', {}, head('Time'), head('Sky', true), head('°F'), head('Wind, mph'), head('Rain, snow, smoke'))),
      ...days.map(({ day, steps }) => el('tbody', {}, el('tr', {}, Object.assign(el('th', { textContent: day, colSpan: 5, className: 'day' }), { scope: 'rowgroup' })), ...steps.map(line)))));
}

const REDRAW = 5 * 60_000; // ms
const PATIENCE = 4000; // ms for the forecast file to load before the Weather Service answers alone

/** Weather and elevation, which fill themselves in as the answers arrive. A saved spot brings its own elevation, so it works offline. */
export function createLiveInfo(lngLat: LngLat, signal: AbortSignal, spot?: Spot, normals: NormalsFile = [], forecasts?: Forecasts): HTMLElement {
  const height = el('div', {}, row('peak', 'Elevation', '', '…'));
  const sky = el('div', {}, el('p', { className: 'days small', textContent: 'Loading the forecast…' })), age = el('div'), higher = el('p', { className: 'small', hidden: true }), more = el('div');
  const live = el('section', { className: 'live' }, el('h3', { textContent: 'Weather and elevation' }), sky, height, higher, age, more);

  let nws: Forecast | null | undefined; // undefined until it has answered
  let feet: number | null = null, waited = !forecasts;
  const place = () => forecasts?.current()?.at(lngLat) ?? null;
  const show = () => {
    if (signal.aborted) return;
    const hrrr = place(), now = Date.now();
    // Wait for the file rather than show one source and swap it for the other a moment later.
    if (hrrr ? !hrrr.steps.some((s) => s.end > now) && nws === undefined : nws === undefined || !waited) return;
    const [top, small] = weather(nws ?? null, now, normals, lngLat, hrrr);
    sky.replaceChildren(top);
    age.replaceChildren(small ?? '');
    const uses = hrrr ? columns(hrrr, nws ?? null, now).filter((c) => c.source === 'hrrr') : [];
    higher.textContent = uses.length ? [heightNote(feet, hrrr!.ground), uses.some((c) => c.night) ? valleyNote(hrrr!.ground) : ''].filter(Boolean).join(' ') : '';
    higher.hidden = !higher.textContent;
  };
  const showSteps = () => {
    const hrrr = place(), open = more.querySelector('details')?.open ?? false;
    const list = hrrr && coming(hrrr);
    if (list) list.open = open;
    if ((list?.textContent ?? '') !== more.textContent) more.replaceChildren(list ?? ''); // someone may be reading it
  };
  const showHeight = (found: number | null) => {
    feet = found;
    height.replaceChildren(row('peak', 'Elevation', '', found === null ? 'unavailable' : formatFeet(found)));
    show();
  };

  show();
  showSteps(); // apart from the rest, so that a late answer from the Weather Service does not disturb someone reading it
  if (spot?.elevation !== undefined) showHeight(spot.elevation); else elevation(lngLat, signal).then(showHeight);
  forecast(lngLat, signal).then((found) => { nws = found; show(); });
  if (forecasts) {
    const settled = () => { waited = true; show(); };
    forecasts.ready.then(settled);
    const timer = setTimeout(settled, PATIENCE);
    signal.addEventListener('abort', () => clearTimeout(timer));
    forecasts.onNew(() => { show(); showSteps(); }, signal);
  }
  // A phone sleeps with the page open: tonight must not still be last night when it wakes.
  const later = () => { if (document.visibilityState === 'visible') { show(); showSteps(); } };
  document.addEventListener('visibilitychange', later, { signal });
  const clock = setInterval(later, REDRAW);
  signal.addEventListener('abort', () => clearInterval(clock));
  return live;
}
