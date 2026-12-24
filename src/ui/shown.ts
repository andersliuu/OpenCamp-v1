import { setFeatured, setOpenOnly, setSignVisible, setSpotsVisible } from '../map.ts';
import type { Sign } from '../style.ts';

// What is switched on, for the chips over the map and the Layers menu, which show some of the same things and must agree.
export type Chip = 'open' | 'water' | 'gas' | 'campgrounds' | 'spots';
const signs = new Map<Sign, boolean>(), pressed = new Map<Chip, boolean>([['spots', true]]);
const listeners = new Set<() => void>();
const changed = () => { for (const tell of listeners) tell(); };

/** Called after every change, whoever made it. */
export const onShown = (tell: () => void) => { listeners.add(tell); };
export const signShown = (sign: Sign) => signs.get(sign) ?? true;
export const chipPressed = (chip: Chip) => pressed.get(chip) ?? false;

/** From the Layers menu. A kind that is switched off cannot also stand out. */
export function showSign(sign: Sign, on: boolean): void {
  signs.set(sign, on);
  setSignVisible(sign, on);
  if (!on && (sign === 'water' || sign === 'gas') && chipPressed(sign)) return pressChip(sign, false);
  changed();
}

/** From a chip. Water, gas and campgrounds: at every zoom, and larger; that brings back a kind switched off in Layers. Open land: the rest steps back. */
export function pressChip(chip: Chip, on: boolean): void {
  pressed.set(chip, on);
  if (chip === 'open') setOpenOnly(on);
  else if (chip === 'spots') setSpotsVisible(on);
  else {
    setFeatured(chip, on);
    if (on && chip !== 'campgrounds' && !signShown(chip)) return showSign(chip, true);
  }
  changed();
}
