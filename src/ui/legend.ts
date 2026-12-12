import { onBaseMapError, setBaseMap, setOtherLand, setSpotsVisible, type BaseMap } from '../map.ts';
import { NOT_BLM, STATUS } from '../style.ts';
import { el } from './el.ts';

/** builtAt is the ISO date the BLM data was downloaded. */
export function createLegend(builtAt: string, hasSpots: boolean): HTMLElement {
  const statuses = Object.entries(STATUS).map(([key, { label, meaning }]) =>
    el('li', {}, el('span', { className: `swatch ${key}` }), el('span', {}, el('b', { textContent: label }), `: ${meaning}`)));

  const baseMaps: [BaseMap, string][] = [['topo', 'USGS Topo'], ['imagery', 'USGS Imagery'], ['none', 'None']];
  const choices = baseMaps.map(([value, label]) =>
    el('label', {}, el('input', { type: 'radio', name: 'base', checked: value === 'topo', onchange: () => setBaseMap(value) }), label));
  const other = el('input', { type: 'checkbox', onchange: () => setOtherLand(other.checked) });

  const spots = el('input', { type: 'checkbox', checked: true, onchange: () => setSpotsVisible(spots.checked) });
  const spotKey = [...Object.entries(STATUS).map(([key, { label }]) => [key, label]), ['not-blm', NOT_BLM.label]].map(([key, label]) =>
    el('span', {}, el('span', { className: `dot ${key}` }), label));

  const offline = el('p', { className: 'offline', hidden: true, textContent: 'Base map unavailable (offline?)' });
  offline.setAttribute('role', 'status');
  onBaseMapError(() => (offline.hidden = false));

  const date = new Date(builtAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return el('details', { id: 'legend', open: innerWidth >= 700 },
    el('summary', { textContent: 'Legend and layers' }),
    el('ul', {}, ...statuses, el('li', {}, el('span', { className: 'dashes' }), el('span', {}, el('b', { textContent: 'BLM routes' }), ': roads BLM lists as open to the public. Other roads may be closed.'))),
    el('p', { className: 'small', textContent: 'A planning aid: boundaries are approximate, most local closures and fire restrictions are not shown, and the BLM field office has the final word.' }),
    el('fieldset', {}, el('legend', { textContent: 'Base map' }), ...choices),
    el('label', {}, other, 'Other public land (online)'),
    ...(hasSpots ? [el('label', {}, spots, 'My spots'), el('p', { className: 'small spot-key' }, ...spotKey)] : []),
    offline,
    el('p', { className: 'small', textContent: `BLM data downloaded ${date}` }),
  );
}
