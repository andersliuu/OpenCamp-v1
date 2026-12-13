import { onTrouble, setBaseMap, setSignVisible, setSpotsVisible, setVisible, type BaseMap, type OnlineLayer } from '../map.ts';
import { SIGNS, signLabel, signUrl } from '../style.ts';
import { el } from './el.ts';

/** builtAt is the ISO date the land data was downloaded. */
export function createLayersMenu(builtAt: string, setPreviews: (on: boolean) => void): HTMLElement[] {
  let previews = true;
  try { previews = localStorage.getItem('hover-previews') !== 'off'; } catch { /* storage is blocked: keep the default */ }
  setPreviews(previews);
  const toggle = (label: string, checked: boolean, onToggle: (on: boolean) => void) => {
    const input = el('input', { type: 'checkbox', checked, onchange: () => onToggle(input.checked) });
    return el('label', {}, input, label);
  };
  const spots = Object.assign(toggle('My spots', true, setSpotsVisible), { id: 'spots-toggle', hidden: true }); // shown once there are any
  const baseMaps: [BaseMap, string][] = [['topo', 'Topo'], ['imagery', 'Imagery'], ['none', 'None']];
  const notes: [OnlineLayer[], string][] = [
    [['topo', 'imagery'], 'Parts of the base map did not load.'],
    [['other'], 'Other public land did not load.'],
    [['blm-roads'], 'Some BLM routes did not load.'],
    [['roads', 'roads-far'], 'Some USGS roads did not load.'],
  ];
  const trouble = el('div', { className: 'small' });
  trouble.setAttribute('role', 'status');
  onTrouble((failed) => trouble.replaceChildren(...notes.filter(([ids]) => ids.some((id) => failed.has(id))).map(([, text]) => el('p', { textContent: text }))));

  const date = new Date(builtAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const menu = el('div', { id: 'layers', popover: 'auto' },
    el('fieldset', {}, el('legend', { textContent: 'Base map' }), ...baseMaps.map(([value, label]) =>
      el('label', {}, el('input', { type: 'radio', name: 'base', checked: value === 'topo', onchange: () => setBaseMap(value) }), label))),
    el('fieldset', {}, el('legend', { textContent: 'Show' }),
      spots,
      toggle('BLM routes (zoom in)', true, (on) => setVisible('blm-roads', on)),
      toggle('Other public land', false, (on) => setVisible('other', on)),
      toggle('Hover previews', previews, (on) => {
        setPreviews(on);
        try { localStorage.setItem('hover-previews', on ? 'on' : 'off'); } catch { /* not remembered */ }
      })),
    el('fieldset', { id: 'signs' }, el('legend', { textContent: 'Water and services (zoom in)' }), ...SIGNS.map((sign) => {
      const row = toggle(signLabel(sign), true, (on) => setSignVisible(sign, on));
      row.append(el('img', { src: signUrl(sign), alt: '' }));
      return row;
    })),
    trouble,
    el('p', { className: 'small', textContent: `Land data from ${date}` }),
    el('p', { className: 'small', id: 'offline' }),
  );
  return [el('button', { type: 'button', textContent: 'Layers', popoverTargetElement: menu }), menu];
}
