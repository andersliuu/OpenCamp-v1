import { setBaseMap, setRoutesVisible, setSignVisible, setSpotsVisible, setVisible, type BaseMap } from '../map.ts';
import { SIGNS, signLabel, signUrl } from '../style.ts';
import { savedTheme, setTheme, type Theme } from '../theme.ts';
import { el } from './el.ts';
import { icon } from './icons.ts';
import { savedDates } from './sources.ts';

/** dates: when each saved copy was taken, as ISO dates. onOpen: brings what changes while the app is open up to date. */
export function createLayersMenu(dates: Record<string, string>, setPreviews: (on: boolean) => void, onOpen: () => void = () => {}): HTMLElement[] {
  let previews = true;
  try { previews = localStorage.getItem('hover-previews') !== 'off'; } catch { /* storage is blocked: keep the default */ }
  setPreviews(previews);
  const toggle = (label: string, checked: boolean, onToggle: (on: boolean) => void) => {
    const input = el('input', { type: 'checkbox', checked, onchange: () => onToggle(input.checked) });
    return el('label', {}, input, label);
  };
  const spots = Object.assign(toggle('My spots', true, setSpotsVisible), { id: 'spots-toggle', hidden: true }); // shown once there are any
  const baseMaps: [BaseMap, string][] = [['topo', 'Topo'], ['imagery', 'Imagery'], ['none', 'None']];
  const themes: [Theme, string][] = [['dark', 'Dark'], ['light', 'Light'], ['system', 'Same as this device']];
  const menu = el('div', { id: 'layers', popover: 'auto' },
    el('fieldset', {}, el('legend', { textContent: 'Base map' }), ...baseMaps.map(([value, label]) =>
      el('label', {}, el('input', { type: 'radio', name: 'base', checked: value === 'topo', onchange: () => setBaseMap(value) }), label))),
    el('fieldset', {}, el('legend', { textContent: 'Show' }),
      spots,
      toggle('BLM routes (zoom in)', true, setRoutesVisible),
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
    el('fieldset', {}, el('legend', { textContent: 'Appearance' }), ...themes.map(([value, label]) =>
      el('label', {}, el('input', { type: 'radio', name: 'theme', checked: value === savedTheme(), onchange: () => setTheme(value) }), label))),
    savedDates(dates),
    el('p', { className: 'small', id: 'offline' }),
  );
  const button = el('button', { type: 'button', popoverTargetElement: menu }, icon('layers'), 'Layers');
  // Opens right under its button, wherever the toolbar sits.
  menu.addEventListener('beforetoggle', () => {
    onOpen();
    const { left, bottom } = button.getBoundingClientRect();
    Object.assign(menu.style, { left: `${left}px`, top: `${bottom + 8}px`, maxHeight: `calc(100dvh - ${bottom + 20}px)` });
  });
  return [button, menu];
}
