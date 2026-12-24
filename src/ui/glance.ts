import type { PointForecast } from '../hrrr.ts';
import { typical, type NormalsFile } from '../normals.ts';
import type { Forecast } from '../online.ts';
import type { LngLat } from '../types.ts';
import { columns, skyWords, smokeWords, warnings, wet, type Column } from '../weather.ts';
import { el } from './el.ts';
import { icon, POINTS, skyIcon } from './icons.ts';

/** What the panel knows about the weather at this moment. notes and age are built by liveInfo.ts, so that both tabs say the same. expected: the forecast is still on its way, and these warnings may come with it. */
export interface LiveState { nws: Forecast | null; hrrr: PointForecast | null; feet: number | null; measured: boolean; loading: boolean; now: number; notes: string; age: Node[]; expected?: string[] }

// The first word of each warning in weather.ts, as a tag.
const TAGS: [RegExp, string][] = [[/^Below freezing/, 'Frost'], [/^Thunder/, 'Storm'], [/^(Gusts|Wind)/, 'Wind'], [/^Icy/, 'Ice'], [/^Snow/, 'Snow'], [/^Heavy rain/, 'Rain'], [/smoke/, 'Smoke']];
export const tagFor = (warning: string) => TAGS.find(([words]) => words.test(warning))?.[1] ?? 'Weather';
const warned = (text: string) => el('p', { className: 'alert' }, el('span', { className: 'tag', textContent: tagFor(text) }), ' ', el('span', { textContent: text.replace(/ \((.*)\)$/, ', $1') }));

const compass = (degrees: number) => POINTS[Math.round(degrees / 22.5) % 16];
const windOf = (c: Column): [amount: string, unit: string] | null => {
  if (c.source === 'typical') return null;
  if (c.source === 'hrrr') return [String(c.half.wind), `mph ${compass(c.half.from)}`];
  const [amount, unit] = c.period.wind.split(/ (?=mph)/);
  return [amount.replace(' to ', '–'), unit ?? ''];
};

/** "Tomorrow: sunny, wind 5–10 mph SW, 10% chance of rain or snow." Tonight's wind already stands in the figures. */
function inWords(c: Column): string {
  if (c.source === 'typical') return '';
  const wind = c.night ? '' : `wind ${windOf(c)!.join(' ')}`.trim();
  const said = c.source === 'nws'
    ? [(c.period.sky ?? '').toLowerCase(), wind, c.period.rain === null ? '' : `${c.period.rain}% chance of rain or snow`]
    : [skyWords(c.half, !c.night).toLowerCase(), wind, c.half.gust > c.half.wind ? `gusts ${c.half.gust} mph` : '', wet(c.half), smokeWords(c.half.smoke)];
  const text = said.filter(Boolean).join(', ');
  return text ? `${c.when}: ${text}.` : '';
}

function figure(name: string, amount: string, unit: string, sky?: SVGSVGElement): HTMLElement {
  return el('div', {}, el('dt', {}, name), ' ', el('dd', {}, el('b', { textContent: amount }), ' ', el('span', {}, ...(sky ? [sky, ' '] : []), unit)));
}

/** The weather in the overview: warnings, four figures, a line for each half day, and where it is from. It fills itself in as liveInfo.ts learns more. */
export function createGlance(lngLat: LngLat, normals: NormalsFile): { node: HTMLElement; update: (state: LiveState) => void } {
  const alerts = el('div'), figures = el('dl', { className: 'figures' }), words = el('div', { className: 'small' });
  const node = el('section', { className: 'glance' }, el('h3', { className: 'sr-only', textContent: 'Tonight and tomorrow' }), alerts, figures, words);
  let settled = false;

  function draw({ nws, hrrr, feet, measured, now, notes, age, expected }: LiveState) {
    const cols = columns(hrrr, nws, now), usual = typical(normals, lngLat, new Date(now));
    const height = figure('Elevation', !measured ? '…' : feet === null ? '–' : (Math.round(feet / 10) * 10 || 0).toLocaleString('en-US'), measured && feet === null ? 'unavailable' : 'ft');
    const temperature = (c: Column): HTMLElement => {
      if (c.source === 'typical') return figure(c.when, usual ? `${c.night ? usual.low : usual.high}°` : '–', usual ? `typical ${c.night ? 'low' : 'high'}` : 'no forecast');
      const sky = c.source === 'nws' ? c.period.sky ?? '' : skyWords(c.half, !c.night), picture = skyIcon(sky, !c.night);
      return figure(c.when, `${c.source === 'nws' ? c.period.temperature : c.night ? c.half.low : c.half.high}°`, c.night ? 'low' : 'high', picture ? icon(picture, sky) : undefined);
    };
    if (expected) {
      // What will probably be said is there unseen, so that nothing below moves when it is.
      const held = (node: HTMLElement) => { node.classList.add('held'); return node; };
      alerts.replaceChildren(...expected.map((text) => held(warned(text))));
      figures.replaceChildren(...cols.map((c) => figure(c.when, '…', c.night ? 'low' : 'high')), figure('Wind', '…', 'mph'), height);
      words.replaceChildren(el('p', { textContent: 'Loading the forecast…' }), ...['Tomorrow', notes, 'NWS forecast'].filter(Boolean).map((text) => held(el('p', { textContent: text }))));
      return;
    }
    alerts.replaceChildren(...warnings(cols, hrrr, now).map(warned));
    if (cols.every((c) => c.source === 'typical')) {
      figures.replaceChildren(...(usual ? [figure('Nights', `${usual.low}°`, 'low'), figure('Days', `${usual.high}°`, 'high')] : []), height);
      words.replaceChildren(...(usual ? [el('p', { className: 'typical', textContent: `Typical for ${usual.month}, not a forecast` })] : []), ...age);
      return;
    }
    const wind = windOf(cols[0]) ?? windOf(cols[1]);
    figures.replaceChildren(...cols.map(temperature), ...(wind ? [figure('Wind', ...wind)] : []), height);
    words.replaceChildren(...[...cols.map(inWords), notes].filter(Boolean).map((text) => el('p', { textContent: text })), ...age);
  }

  return {
    node,
    update(state) {
      // Until all is there, nothing gets shorter, so that what is below stays where it is.
      if (!settled) for (const part of [alerts, words]) if (part.offsetHeight) part.style.minHeight = `${part.offsetHeight}px`;
      settled = !state.loading;
      draw(state);
    },
  };
}
