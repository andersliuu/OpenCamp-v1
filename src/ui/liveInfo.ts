import type { Forecasts } from '../forecast.ts';
import type { PointForecast, Spell } from '../hrrr.ts';
import { elevation, forecast, savedForecast, usgs, withHours, type Forecast } from '../online.ts';
import { typical, type NormalsFile } from '../normals.ts';
import { terrain } from '../terrain.ts';
import type { LngLat, Spot } from '../types.ts';
import { answers, columns, comingSteps, dayName, heightNote, hourName, hrrrAge, pacificHour, skyWords, smokeWords, span, valleyNote, warnings, WARN, wet, ZONE, type Column } from '../weather.ts';
import { el, row } from './el.ts';
import type { LiveState } from './glance.ts';
import { icon, POINTS, skyIcon, windTurn } from './icons.ts';

export const formatFeet = (feet: number) => `${feet.toLocaleString('en-US')} ft`;
/** The height of a place, to the nearest 10 ft: the terrain tiles are no more exact than that. */
export const formatHeight = (feet: number) => formatFeet(Math.round(feet / 10) * 10 || 0); // never "-0"

/** "NWS forecast, updated 3:12 PM", or how old it is when it could not be refreshed. */
export function forecastAge({ updated, fetched }: Forecast, now: number): string {
  const hours = (now - fetched) / 3_600_000;
  if (hours < 2) return `NWS forecast, updated ${new Date(updated).toLocaleTimeString('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' })}`;
  const days = Math.round(hours / 24);
  return `NWS forecast from ${days ? `${days} day${days > 1 ? 's' : ''}` : `${Math.round(hours)} hours`} ago`;
}

const LOADING = 'The forecast is still loading';
const noForecast = (loading = false) => (loading ? LOADING : navigator.onLine ? 'Forecast unavailable' : 'Forecast unavailable offline');

/** What the month is usually like, for when there is no forecast to show: labelled so that nobody takes it for one. */
function usual(normals: NormalsFile, lngLat: LngLat, now: number, loading: boolean): HTMLElement[] {
  const found = typical(normals, lngLat, new Date(now));
  if (!found) return [el('p', { className: 'small', textContent: noForecast(loading) })];
  const column = (when: string, what: string, degrees: number) => el('div', {}, el('b', { textContent: when }), temperature(degrees, what));
  return [
    el('div', {}, el('p', { className: 'typical', textContent: `Typical for ${found.month}, not a forecast` }),
      el('div', { className: 'days usual' }, column('Nights', 'low', found.low), column('Days', 'high', found.high))),
    el('p', { className: 'small', textContent: `${noForecast(loading)}. ${station(found)}` }),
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

function dayColumn(c: Column, normals: NormalsFile, lngLat: LngLat, now: number, loading: boolean): HTMLElement {
  const what = c.night ? 'low' : 'high', title = el('b', { textContent: c.when });
  if (c.source === 'typical') {
    const found = typical(normals, lngLat, new Date(now));
    if (!found) return el('div', {}, title, el('p', { className: 'small', textContent: noForecast(loading) }));
    return el('div', {}, title, temperature(c.night ? found.low : found.high, what), el('p', { className: 'small', textContent: `Typical for ${found.month}, not a forecast` }));
  }
  if (c.source === 'nws') {
    const { day, temperature: degrees, wind, rain, sky = '' } = c.period;
    return el('div', { title: sky }, title, temperature(degrees, what, sky, day),
      el('p', {}, windIcon(wind.split(' ').at(-1)!), ` ${wind.replace(' to ', '–')}`),
      ...(rain === null ? [] : [el('p', {}, icon('drop', 'Chance of rain or snow:'), ` ${rain}%`)]));
  }
  const { half } = c, sky = skyWords(half, !c.night), from = compass(half.from), falls = wet(half), smoke = smokeWords(half.smoke);
  return el('div', { title: sky }, title, temperature(c.night ? half.low : half.high, what, sky, !c.night),
    el('p', {}, windIcon(from), ' ', el('span', { textContent: `${half.wind}${gusts(half)} mph ${from}` })),
    ...(falls ? [el('p', {}, icon('drop', 'Rain or snow:'), ' ', el('span', { textContent: falls }))] : []),
    ...(smoke ? [el('p', {}, icon('smoke'), ' ', el('span', { textContent: `${smoke[0].toUpperCase()}${smoke.slice(1)}` }))] : []));
}

/** Tonight and tomorrow side by side, under anything that would change where you camp, then where it comes from and how old it is. loading: a better answer can still come. */
export function weather(nws: Forecast | null, now = Date.now(), normals: NormalsFile = [], lngLat: LngLat = [0, 0], hrrr: PointForecast | null = null, loading = false): HTMLElement[] {
  const cols = columns(hrrr, nws, now);
  if (cols.every((c) => c.source === 'typical')) return usual(normals, lngLat, now, loading);
  const alerts = warnings(cols, hrrr, now);
  const [night, day] = cols, mixed = night.source !== day.source;
  // A warning that the columns' own source doesn't have needs a name and an age too.
  const added = hrrr && cols.every((c) => c.source !== 'hrrr') && alerts.join() !== warnings(cols, null, now).join() ? hrrrAge(hrrr, now) : null;
  const age = (c: Column) => {
    const lead = mixed ? `${c.when}: ` : '';
    if (c.source === 'hrrr') {
      const { text, old } = hrrrAge(hrrr!, now);
      return [el('span', { className: old ? 'ended' : '', textContent: `${lead}${text}` })];
    }
    if (c.source === 'nws') return [`${lead}${forecastAge(nws!, now)}`];
    const found = typical(normals, lngLat, new Date(now));
    return [`${lead}${found ? station(found) : noForecast(loading)}`];
  };
  return [
    el('div', {}, ...(alerts.length ? [el('p', { className: 'alert', textContent: `${alerts.join('. ')}.` })] : []), el('div', { className: 'days' }, ...cols.map((c) => dayColumn(c, normals, lngLat, now, loading)))),
    el('div', { className: 'small' }, ...(mixed ? cols : [night]).flatMap((c) => [el('p', {}, ...age(c)), ' ']),
      ...(added ? [el('p', { className: added.old ? 'ended' : '', textContent: `Warnings also use the ${added.text}` })] : [])),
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
const PATIENCE = 4000; // ms for the Weather Service to answer before HRRR is shown or, until that file is there, what the month is usually like

/** Weather and elevation, which fill themselves in as the answers arrive. A saved spot brings its own elevation, so it works offline. tell hears the same, for the overview and the pin. */
export function createLiveInfo(lngLat: LngLat, signal: AbortSignal, spot?: Spot, normals: NormalsFile = [], forecasts?: Forecasts, tell: (state: LiveState) => void = () => {}): HTMLElement {
  const height = el('div', {}, row('peak', 'Elevation', '', '…'));
  const sky = el('div', { className: 'sky' }), age = el('div'), higher = el('p', { className: 'small', hidden: true }), under = el('div', { className: 'under' }, higher, age), more = el('div');
  const live = el('section', { className: 'live' }, el('h3', { textContent: 'Weather and elevation' }), sky, height, under, more);

  // One saved in the last 12 hours shows at once, and a newer one replaces it. An older one waits for the others.
  let nws: Forecast | null = savedForecast(lngLat);
  let answered = false, loaded = !forecasts, late = false, settled = false; // the Weather Service, the forecast file, our patience, and all of it
  let hoursComing = true; // the Weather Service's hours, for the curve
  let feet: number | null = null, measured = false; // measured: the height has arrived, or never will
  const about = el('p', { className: 'small' }); // over the next 48 hours, which can differ from the Weather Service's tonight
  const near = typical(normals, lngLat);
  const place = () => forecasts?.current()?.at(lngLat) ?? null;
  const show = () => {
    if (signal.aborted) return;
    const hrrr = place(), now = Date.now(), first = answers(nws, now);
    if (hrrr) {
      const { text, old } = hrrrAge(hrrr, now);
      about.className = old ? 'small ended' : 'small';
      about.textContent = [`${text}.`, ...(first ? [heightNote(feet, hrrr.ground), valleyNote(feet ?? hrrr.ground, 'hrrr')] : [])].filter(Boolean).join(' '); // else they stand above
    }
    const note = (text: string, held = false) => {
      higher.textContent = text;
      higher.hidden = !text;
      higher.classList.toggle('held', held);
    };
    // Until all is there, nothing gets shorter, so that what is below stays where it is.
    const loading = !answered || !loaded;
    if (!settled) for (const part of [sky, under]) if (part.offsetHeight) part.style.minHeight = `${part.offsetHeight}px`; // 0 before it is on the page
    settled = !loading;
    // Wait a moment rather than show one source and swap it for the other: first for the Weather Service, then for the file.
    if (!first && !late && (!answered || (!hrrr && !loaded))) {
      // What will probably be said is there unseen, so that nothing below moves when it is. Without the file, the nearest
      // station gives an idea; towns are milder than where you camp. An empty line does less harm than a jump.
      const alerts = hrrr ? warnings(columns(hrrr, null, now), hrrr, now) : near && near.low < WARN.freezing + 8 ? [`Below freezing tonight (${near.low}°F)`] : [];
      sky.replaceChildren(...(alerts.length ? [el('p', { className: 'alert held', textContent: `${alerts.join('. ')}.` })] : []), el('p', { className: 'days small', textContent: 'Loading the forecast…' }));
      note(valleyNote(feet ?? hrrr?.ground ?? near?.feet ?? 0, 'nws'), true);
      age.replaceChildren(el('p', { className: 'small held', textContent: 'NWS forecast' }));
      tell({ nws, hrrr, feet, measured, loading, now, hoursComing, expected: alerts, notes: higher.textContent!, age: [] });
      return;
    }
    const cols = columns(hrrr, nws, now), [{ source }] = cols;
    const [top, small] = weather(nws, now, normals, lngLat, hrrr, loading);
    sky.replaceChildren(top);
    age.replaceChildren(small ?? '');
    if (source !== 'typical' && !measured && !hrrr) note(valleyNote(near?.feet ?? 0, source), true); // the height is still to come, and may bring this
    else note([cols.some((c) => c.source === 'hrrr') ? heightNote(feet, hrrr!.ground) : '', source === 'typical' ? '' : valleyNote(feet ?? hrrr?.ground ?? 0, source)].filter(Boolean).join(' '));
    tell({ nws, hrrr, feet, measured, loading, now, hoursComing, notes: higher.classList.contains('held') ? '' : higher.textContent!, age: [...age.firstElementChild?.cloneNode(true).childNodes ?? []] });
  };
  const showSteps = () => {
    const hrrr = place(), old = more.querySelector('details');
    const list = hrrr && coming(hrrr);
    const same = (['summary', 'table'] as const).every((part) => old?.querySelector(part)?.textContent === list?.querySelector(part)?.textContent);
    if (same) return; // someone may be reading it
    if (list) { list.open = old?.open ?? true; list.querySelector('summary')!.after(about); }
    more.replaceChildren(list ?? '');
  };
  const showHeight = (found: number | null) => {
    feet = found;
    measured = true;
    height.replaceChildren(row('peak', 'Elevation', '', found === null ? 'unavailable' : formatHeight(found)));
    show();
  };

  show();
  showSteps(); // apart from the rest, so that a late answer from the Weather Service does not disturb someone reading it
  if (spot?.elevation !== undefined) showHeight(spot.elevation); else elevation(lngLat, signal, [terrain, usgs]).then(showHeight);
  forecast(lngLat, signal).then(async (found) => {
    nws = found;
    answered = true;
    show();
    const full = found && !signal.aborted ? await withHours(lngLat, found, signal) : null;
    if (full) nws = full;
    hoursComing = false;
    show();
  });
  const timer = setTimeout(() => { late = true; show(); }, PATIENCE);
  signal.addEventListener('abort', () => clearTimeout(timer));
  if (forecasts) {
    forecasts.ready.then(() => { loaded = true; show(); });
    forecasts.onNew(() => { show(); showSteps(); }, signal);
  }
  // A phone sleeps with the page open: tonight must not still be last night when it wakes.
  const later = () => { if (document.visibilityState === 'visible') { show(); showSteps(); } };
  document.addEventListener('visibilitychange', later, { signal });
  const clock = setInterval(later, REDRAW);
  signal.addEventListener('abort', () => clearInterval(clock));
  return live;
}
