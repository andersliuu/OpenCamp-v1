import { MILITARY, PARK, PINS, pinUrl, STATUS } from '../style.ts';
import type { PinKind } from '../types.ts';
import { el } from './el.ts';

/** One line of swatches, which opens to say what they mean. */
export function createLegend(hasSpots: boolean): HTMLElement {
  const statuses = [...Object.entries(STATUS), ['military', MILITARY] as const, ['park', PARK] as const];
  const row = (swatch: string, label: string, meaning: string) =>
    el('li', {}, el('span', { className: swatch }), el('span', {}, el('b', { textContent: label }), ` ${meaning}`));
  return el('details', { id: 'legend' },
    el('summary', {}, ...statuses.map(([key, { label }]) => el('span', {}, el('span', { className: `land ${key}` }), label))),
    el('ul', {},
      ...statuses.map(([key, { label, meaning }]) => row(`land ${key}`, label, meaning)),
      row('land dotted', 'Dotted edge', 'Local rules may apply. Click to see them.'),
      row('route', 'BLM route', 'Open to the public. Other roads may be closed.')),
    ...(hasSpots ? [el('p', {}, el('b', { textContent: 'My spots' })), el('p', { className: 'pins' }, ...(Object.keys(PINS) as PinKind[]).map((kind) =>
      el('span', {}, el('img', { src: pinUrl(kind), alt: '' }), PINS[kind].label)))] : []),
  );
}
