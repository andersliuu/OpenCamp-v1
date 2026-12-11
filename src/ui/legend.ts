import { onBaseMapError, setBaseMap, setOtherLand, type BaseMap } from '../map.ts';
import { STATUS } from '../style.ts';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** builtAt is the ISO date the BLM data was downloaded. */
export function createLegend(builtAt: string): HTMLElement {
  const statuses = Object.entries(STATUS).map(([key, { label, meaning }]) =>
    el('li', {}, el('span', { className: `swatch ${key}` }), el('span', {}, el('b', { textContent: label }), `: ${meaning}`)));

  const baseMaps: [BaseMap, string][] = [['topo', 'USGS Topo'], ['imagery', 'USGS Imagery'], ['none', 'None']];
  const choices = baseMaps.map(([value, label]) =>
    el('label', {}, el('input', { type: 'radio', name: 'base', checked: value === 'topo', onchange: () => setBaseMap(value) }), label));
  const other = el('input', { type: 'checkbox', onchange: () => setOtherLand(other.checked) });

  const offline = el('p', { className: 'offline', hidden: true, textContent: 'Base map unavailable (offline?)' });
  offline.setAttribute('role', 'status');
  onBaseMapError(() => (offline.hidden = false));

  const date = new Date(builtAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return el('details', { id: 'legend', open: innerWidth >= 700 },
    el('summary', { textContent: 'Legend and layers' }),
    el('ul', {}, ...statuses),
    el('p', { className: 'small', textContent: 'A planning aid: boundaries are approximate, most local closures and fire restrictions are not shown, and the BLM field office has the final word.' }),
    el('fieldset', {}, el('legend', { textContent: 'Base map' }), ...choices),
    el('label', {}, other, 'Other public land (online)'),
    offline,
    el('p', { className: 'small', textContent: `BLM data downloaded ${date}` }),
  );
}
