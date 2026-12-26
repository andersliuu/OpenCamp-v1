import { el } from './el.ts';
import { icon } from './icons.ts';
import { chipPressed, onShown, pressChip, type Chip } from './shown.ts';

const CHIPS: [chip: Chip, name: string][] = [['open', 'Only open land'], ['water', 'Water'], ['gas', 'Gas'], ['spots', 'My spots'], ['campgrounds', 'Campgrounds'], ['climb', 'Camp and climb'], ['cell', 'Cell signal']];

/** While the cell signal has the map to itself, the others show as off. Pressing one gives the map back to the land, with that one on. */
function press(chip: Chip): void {
  if (chip === 'cell' || !chipPressed('cell')) return pressChip(chip, !chipPressed(chip));
  pressChip('cell', false);
  pressChip(chip, true);
}

/** Switches over the map for the things people look for most. "My spots" is hidden until there are any, and "Camp and climb" and "Cell signal" until their files have loaded. rules: the button that opens the camping rules, last in the row and sliding with it. */
export function createChips(rules: HTMLElement): HTMLElement {
  const buttons = CHIPS.map(([chip, name]) => {
    const picture = chip === 'open' ? el('span', { className: 'dot' }) : icon(chip === 'water' ? 'drop' : chip === 'gas' ? 'gas' : chip === 'spots' ? 'heart' : chip === 'climb' ? 'crag' : chip === 'cell' ? 'signal' : 'campground');
    return el('button', { type: 'button', id: `chip-${chip}`, hidden: chip === 'spots' || chip === 'climb' || chip === 'cell', onclick: () => press(chip) }, picture, name);
  });
  const show = () => buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(chipPressed(CHIPS[i][0]) && (CHIPS[i][0] === 'cell' || !chipPressed('cell')))));
  onShown(show);
  show();
  const group = el('div', { className: 'chips' }, ...buttons, rules);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Show on the map, and the camping rules');
  return group;
}
