import { pinUrl } from '../style.ts';
import type { PlacedSpot } from '../types.ts';
import { closeButton, el } from './el.ts';
import { icon } from './icons.ts';

export function createSpotList(spots: PlacedSpot[], onChoose: (spot: PlacedSpot) => void): HTMLElement[] {
  const sorted = [...spots].sort((a, b) => a.name.localeCompare(b.name));
  const filter = (all: string, options: [value: string, label: string][]) =>
    el('select', { onchange: show }, el('option', { value: '', textContent: all }), ...options.map(([value, label]) => el('option', { value, textContent: label })));
  const byList = filter('All lists', [...new Set(spots.flatMap((s) => s.lists))].sort().map((name) => [name, name]));
  const byStatus = filter('Any status', [...new Set(spots.map((s) => s.answer))].sort().map((answer) => [answer, answer]));
  const count = el('p', { className: 'small' });
  count.setAttribute('role', 'status');
  const list = el('ul');

  function show() {
    const shown = sorted.filter((s) => (!byList.value || s.lists.includes(byList.value)) && (!byStatus.value || s.answer === byStatus.value));
    count.textContent = `${shown.length} of ${spots.length} spots in Nevada`;
    list.replaceChildren(...shown.map((s) => el('li', {}, el('button', { type: 'button', onclick: () => { dialog.close(); onChoose(s); } },
      el('img', { src: pinUrl(s.pin), alt: '' }),
      el('span', {}, el('b', { textContent: s.name }), el('span', { textContent: [s.answer, s.lists.join(', '), s.note].filter(Boolean).join(' · ') }))))));
  }

  const dialog: HTMLDialogElement = el('dialog', { id: 'spots' },
    closeButton(() => dialog.close()),
    el('h2', { textContent: 'My spots' }),
    el('label', {}, 'List: ', byList),
    el('label', {}, 'Status: ', byStatus),
    count, list,
    el('button', { type: 'button', textContent: 'Close', className: 'primary', onclick: () => dialog.close() }),
  );
  // A click on the backdrop lands on the dialog itself.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  show();
  return [el('button', { type: 'button', id: 'spots-button', className: 'tile', onclick: () => dialog.showModal() }, icon('list'), el('span', {}, el('span', { className: 'long', textContent: 'Spot list' }), el('span', { className: 'short', textContent: 'Spots' }))), dialog];
}
