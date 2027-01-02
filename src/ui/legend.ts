import type { Camp } from '../geo/crags.ts';
import { CAMP, CRAG, cragMarkUrl, cragStackUrl, MILITARY, NCA, PARK, PINS, pinUrl, STATUS, UNSURE } from '../style.ts';
import type { PinKind } from '../types.ts';
import { el } from './el.ts';

/** One line of swatches, which opens to say what they mean. short: the name under a swatch on a phone, where eight must fit in a row. */
export function createLegend(hasSpots: boolean, hasCrags = false): HTMLDetailsElement {
  const { open, ...limited } = STATUS;
  const statuses = [
    ['open', { label: 'BLM', short: 'BLM', meaning: `Open BLM land. ${open.meaning}` }] as const,
    ['usfs open', { label: 'Forest', short: 'Forest', meaning: `Open National Forest land. ${open.meaning}` }] as const,
    ['unsure', UNSURE] as const, ...Object.entries(limited), ['military', MILITARY] as const, ['park', PARK] as const,
  ];
  const press = matchMedia('(hover: hover)').matches ? 'Click' : 'Tap';
  const row = (swatch: string, label: string, meaning: string) =>
    el('li', {}, el('span', { className: swatch }), el('span', {}, el('b', { textContent: label }), ` ${meaning}`));
  return el('details', { id: 'legend' },
    // Closed: the swatches with their names. Open: the full key says the same and more, so the row gives way to a title.
    el('summary', {}, el('span', { className: 'keys' }, ...statuses.map(([key, { label, short }]) => el('span', {}, el('span', { className: `land ${key}` }), el('span', { className: 'long', textContent: label }), el('span', { className: 'short', textContent: short })))),
      el('span', { className: 'title', textContent: 'Map key' })),
    el('ul', {},
      ...statuses.map(([key, { label, meaning }]) => row(`land ${key}`, label, meaning)),
      row('land nca', NCA.label, NCA.meaning),
      row('land camp', CAMP.label, CAMP.meaning),
      row('land dotted', 'Dotted edge', `Zoomed in: local rules may apply. ${press} to see them.`),
      row('route unmapped', 'Amber dashes', `Some closures here are not on this map. ${press} for the source.`),
      row('route highway', 'Highway', 'And other main roads.'),
      row('route', 'BLM route', 'Open to the public. Other roads may be closed.'),
      row('route forest', 'Forest road', 'Open to vehicles. Paler: part of the year only.'),
      row('route far', 'Dotted road', 'You may drive or park up to 30 feet off this road.')),
    ...(hasCrags ? [el('p', {}, el('b', { textContent: 'Climbing crags' }), ' by how near open land is, in a straight line'), el('p', { className: 'pins' }, ...(Object.keys(CRAG) as Camp[]).map((camp) =>
      el('span', {}, el('img', { src: cragMarkUrl(camp), alt: '' }), CRAG[camp].label)), el('span', {}, el('img', { src: cragStackUrl(), alt: '' }), 'Several on one point'))] : []),
    ...(hasSpots ? [el('p', {}, el('b', { textContent: 'My spots' })), el('p', { className: 'pins' }, ...(Object.keys(PINS) as PinKind[]).map((kind) =>
      el('span', {}, el('img', { src: pinUrl(kind), alt: '' }), PINS[kind].label)))] : []),
  );
}
