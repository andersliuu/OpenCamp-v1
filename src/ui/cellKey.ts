import type { CellCoverage } from '../geo/cell.ts';
import { el } from './el.ts';
import { chipPressed, chooseCarrier, chosenCarrier, onShown, useCell } from './shown.ts';

/** The map key while the cell signal is on: which carrier, and what the two shades mean. Brings the chip out too. */
export function createCellKey(cell: CellCoverage): HTMLElement {
  const choices = cell.header.carriers.map((carrier) => el('label', {}, el('input', { type: 'radio', name: 'carrier', value: carrier, onchange: () => chooseCarrier(carrier) }), el('span', { textContent: carrier })));
  const group = el('div', { className: 'carriers' }, ...choices);
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Carrier');
  const month = new Date(`${cell.header.asOf}T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const key = el('div', { id: 'cell-key', hidden: true }, group,
    el('p', { className: 'shades' }, el('span', {}, el('span', { className: 'cell car' }), 'In a car too'), el('span', {}, el('span', { className: 'cell' }), 'Outdoors only')),
    el('p', { className: 'small', textContent: `Reported to the FCC, ${month}. Real signal is often worse.` }));
  const show = () => {
    key.hidden = !chipPressed('cell');
    document.body.classList.toggle('cell-only', !key.hidden); // the key to the land steps aside
    for (const input of key.querySelectorAll('input')) input.checked = input.value === chosenCarrier();
  };
  onShown(show);
  useCell(cell);
  const chip = document.getElementById('chip-cell');
  if (chip) chip.hidden = false;
  return key;
}
