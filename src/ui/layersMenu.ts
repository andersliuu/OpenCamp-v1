import { setBaseMap, setRoutesVisible, setVisible, type BaseMap } from '../map.ts';
import { BIG } from '../geo/crags.ts';
import { cragMarkUrl, SIGNS, signLabel, signUrl } from '../style.ts';
import { onTheme, savedTheme, setTheme, type Theme } from '../theme.ts';
import { el } from './el.ts';
import { icon } from './icons.ts';
import { chipPressed, cragsShown, onShown, pressChip, showCragLayer, showSign, signShown } from './shown.ts';
import { savedDates } from './sources.ts';

/** The crags have loaded: their switch and the Camp and climb chip appear. all: false when there were too many to map, and only the larger ones are. */
export function showClimbing(all: boolean): void {
  const row = document.getElementById('crags-toggle'), chip = document.getElementById('chip-climb');
  if (!row || !chip) return;
  row.hidden = chip.hidden = false;
  if (!all) row.append(el('span', { className: 'small', textContent: `Only those with more than ${BIG} routes: there are too many to show all.` }));
}

/** dates: when each saved copy was taken, as ISO dates. onOpen: brings what changes while the app is open up to date. */
export function createLayersMenu(dates: Record<string, string>, setPreviews: (on: boolean) => void, onOpen: () => void = () => {}): HTMLElement[] {
  let previews = true;
  try { previews = localStorage.getItem('hover-previews') !== 'off'; } catch { /* storage is blocked: keep the default */ }
  setPreviews(previews);
  const toggle = (label: string, checked: boolean, onToggle: (on: boolean) => void) => {
    const input = el('input', { type: 'checkbox', checked, onchange: () => onToggle(input.checked) });
    return el('label', {}, input, label);
  };
  const spots = Object.assign(toggle('My spots', true, (on) => pressChip('spots', on)), { id: 'spots-toggle', hidden: true }); // shown once there are any
  const crags = Object.assign(toggle('Climbing crags (zoom in)', true, showCragLayer), { id: 'crags-toggle', hidden: true }); // shown once they have loaded
  crags.append(el('img', { src: cragMarkUrl('camp'), alt: '' }));
  const other = toggle('Other public land', false, (on) => setVisible('other', on));
  other.append(el('span', { className: 'land other', title: 'State, local and other federal land, such as wildlife refuges' }));
  const baseMaps: [BaseMap, string][] = [['topo', 'Topo'], ['imagery', 'Imagery'], ['none', 'None']];
  const themes: [Theme, string][] = [['dark', 'Dark'], ['light', 'Light'], ['system', 'Same as this device']];
  const menu = el('div', { id: 'layers', popover: 'auto' },
    el('fieldset', {}, el('legend', { textContent: 'Base map' }), ...baseMaps.map(([value, label]) =>
      el('label', {}, el('input', { type: 'radio', name: 'base', checked: value === 'topo', onchange: () => setBaseMap(value) }), label))),
    el('p', { className: 'small', id: 'replaced', hidden: true, textContent: 'Cell signal has the map to itself. Switch it off to change what else is shown.' }),
    el('fieldset', { id: 'show' }, el('legend', { textContent: 'Show' }),
      spots,
      toggle('BLM routes (zoom in)', true, setRoutesVisible),
      crags,
      other,
      toggle('Hover previews', previews, (on) => {
        setPreviews(on);
        try { localStorage.setItem('hover-previews', on ? 'on' : 'off'); } catch { /* not remembered */ }
      })),
    el('fieldset', { id: 'signs' }, el('legend', { textContent: 'Water and services (zoom in)' }), ...SIGNS.map((sign) => {
      const row = toggle(signLabel(sign), true, (on) => showSign(sign, on));
      row.append(el('img', { src: signUrl(sign), alt: '' }));
      return row;
    })),
    el('fieldset', {}, el('legend', { textContent: 'Appearance' }), ...themes.map(([value, label]) =>
      el('label', {}, el('input', { type: 'radio', name: 'theme', value, checked: value === savedTheme(), onchange: () => setTheme(value) }), label))),
    savedDates(dates),
    el('p', { className: 'small', id: 'offline' }),
  );
  // The switch in the bar changes the theme too.
  onTheme(() => { for (const input of menu.querySelectorAll<HTMLInputElement>('[name=theme]')) input.checked = input.value === savedTheme(); });
  // The chips over the map switch some of the same things.
  onShown(() => {
    const alone = chipPressed('cell');
    menu.querySelector<HTMLElement>('#replaced')!.hidden = !alone;
    for (const part of menu.querySelectorAll<HTMLFieldSetElement>('#show, #signs')) part.disabled = alone;
    spots.querySelector('input')!.checked = chipPressed('spots');
    crags.querySelector('input')!.checked = cragsShown();
    menu.querySelectorAll<HTMLInputElement>('#signs input').forEach((input, i) => { input.checked = signShown(SIGNS[i]); });
  });
  const button = el('button', { type: 'button', id: 'layers-button', className: 'tile', popoverTargetElement: menu }, icon('layers'), el('span', { textContent: 'Layers' }));
  // Opens over its tile where that sits at the bottom, and beside it at the right edge of a phone.
  menu.addEventListener('beforetoggle', () => {
    onOpen();
    const { left, top, right } = button.getBoundingClientRect(), low = top > innerHeight / 2;
    Object.assign(menu.style, low
      ? { left: `${left}px`, right: 'auto', top: 'auto', bottom: `${innerHeight - top + 8}px`, maxHeight: `${top - 20}px` }
      : { left: 'auto', right: `${innerWidth - left + 8}px`, top: `${top}px`, bottom: 'auto', maxHeight: `calc(100dvh - ${top + 12}px)`, maxWidth: `${right - 80}px` });
  });
  return [button, menu];
}
