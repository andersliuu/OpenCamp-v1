import { MILITARY, PARK, PINS, pinUrl, STATUS } from '../style.ts';
import type { PinKind } from '../types.ts';
import { el } from './el.ts';

/** One line of swatches, which opens to say what they mean. */
export function createLegend(hasSpots: boolean): HTMLElement {
  const { open, ...limited } = STATUS;
  const statuses = [
    ['open', { label: 'BLM', meaning: `Open BLM land. ${open.meaning}` }] as const,
    ['usfs open', { label: 'Forest', meaning: `Open National Forest land. ${open.meaning}` }] as const,
    ...Object.entries(limited), ['military', MILITARY] as const, ['park', PARK] as const,
  ];
  const row = (swatch: string, label: string, meaning: string) =>
    el('li', {}, el('span', { className: swatch }), el('span', {}, el('b', { textContent: label }), ` ${meaning}`));
  return el('details', { id: 'legend' },
    el('summary', {}, ...statuses.map(([key, { label }]) => el('span', {}, el('span', { className: `land ${key}` }), label))),
    el('ul', {},
      ...statuses.map(([key, { label, meaning }]) => row(`land ${key}`, label, meaning)),
      row('land dotted', 'Dotted edge', 'Local rules may apply. Click to see them.'),
      row('route unmapped', 'Amber dashes', 'Some closures here are not on this map. Click for the source.'),
      row('route', 'BLM route', 'Open to the public. Other roads may be closed.'),
      row('route forest', 'Forest road', 'Open to vehicles. Paler: part of the year only.'),
      row('route far', 'Dotted', 'You may drive or park up to 30 feet off this road.')),
    ...(hasSpots ? [el('p', {}, el('b', { textContent: 'My spots' })), el('p', { className: 'pins' }, ...(Object.keys(PINS) as PinKind[]).map((kind) =>
      el('span', {}, el('img', { src: pinUrl(kind), alt: '' }), PINS[kind].label)))] : []),
  );
}
