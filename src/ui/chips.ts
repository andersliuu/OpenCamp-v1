import { el } from './el.ts';
import { icon } from './icons.ts';
import { chipPressed, onShown, pressChip, type Chip } from './shown.ts';

const CHIPS: [chip: Chip, name: string][] = [['open', 'Open land'], ['water', 'Water'], ['gas', 'Gas'], ['spots', 'My spots'], ['campgrounds', 'Campgrounds']];

/** Switches over the map for the things people look for most. "My spots" is hidden until there are any: see showSpotsChip(). */
export function createChips(): HTMLElement {
  const buttons = CHIPS.map(([chip, name]) => {
    const picture = chip === 'open' ? el('span', { className: 'dot' }) : icon(chip === 'water' ? 'drop' : chip === 'gas' ? 'gas' : chip === 'spots' ? 'heart' : 'campground');
    return el('button', { type: 'button', id: `chip-${chip}`, hidden: chip === 'spots', onclick: () => pressChip(chip, !chipPressed(chip)) }, picture, name);
  });
  const show = () => buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(chipPressed(CHIPS[i][0]))));
  onShown(show);
  show();
  const group = el('div', { className: 'chips' }, ...buttons);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Show on the map');
  return group;
}
