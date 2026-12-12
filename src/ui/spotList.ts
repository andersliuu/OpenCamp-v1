import { NOT_BLM, STATUS } from '../style.ts';
import type { PlacedSpot } from '../types.ts';
import { el } from './el.ts';

const keyOf = (spot: PlacedSpot) => spot.status ?? 'not-blm';
const LABELS: Record<string, string> = { ...Object.fromEntries(Object.entries(STATUS).map(([key, { label }]) => [key, label])), 'not-blm': NOT_BLM.label };

export function createSpotList(spots: PlacedSpot[], onChoose: (spot: PlacedSpot) => void): HTMLElement {
  const sorted = [...spots].sort((a, b) => a.name.localeCompare(b.name));
  const filter = (all: string, options: [value: string, label: string][]) =>
    el('select', { onchange: show }, el('option', { value: '', textContent: all }), ...options.map(([value, label]) => el('option', { value, textContent: label })));
  const byList = filter('All lists', [...new Set(spots.flatMap((s) => s.lists))].sort().map((name) => [name, name]));
  const byStatus = filter('Any status', Object.entries(LABELS));
  const count = el('p', { className: 'small' });
  count.setAttribute('role', 'status');
  const list = el('ul');

  function show() {
    const shown = sorted.filter((s) => (!byList.value || s.lists.includes(byList.value)) && (!byStatus.value || keyOf(s) === byStatus.value));
    count.textContent = `${shown.length} of ${spots.length} spots in California`;
    list.replaceChildren(...shown.map((s) => el('li', {}, el('button', { type: 'button', onclick: () => { dialog.close(); onChoose(s); } },
      el('span', { className: `dot ${keyOf(s)}` }),
      el('span', {}, el('b', { textContent: s.name }), el('span', { textContent: [LABELS[keyOf(s)], s.lists.join(', '), s.note].filter(Boolean).join(' · ') }))))));
  }

  const dialog: HTMLDialogElement = el('dialog', { id: 'spots' },
    el('h2', { textContent: 'My spots' }),
    el('label', {}, 'List: ', byList),
    el('label', {}, 'Status: ', byStatus),
    count, list,
    el('button', { type: 'button', textContent: 'Close', onclick: () => dialog.close() }),
  );
  // A click on the backdrop lands on the dialog itself.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  show();
  return el('div', { id: 'spots-button' }, el('button', { type: 'button', textContent: 'My spots', onclick: () => dialog.showModal() }), dialog);
}
