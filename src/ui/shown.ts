import type { CellCoverage } from '../geo/cell.ts';
import { setCampAndClimb, setCragsVisible, setFeatured, setOpenOnly, setSignVisible, setSpotsVisible, showCell } from '../map.ts';
import type { Sign } from '../style.ts';

// What is switched on, for the chips over the map and the Layers menu, which show some of the same things and must agree.
export type Chip = 'open' | 'water' | 'gas' | 'campgrounds' | 'climb' | 'spots' | 'cell';
const signs = new Map<Sign, boolean>(), pressed = new Map<Chip, boolean>([['spots', true]]);
let crags = true;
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

export const cragsShown = () => crags;
/** From the Layers menu. Crags that are switched off cannot also stand out. */
export function showCragLayer(on: boolean): void {
  crags = on;
  setCragsVisible(on);
  if (!on && chipPressed('climb')) return pressChip('climb', false);
  changed();
}

let cell: CellCoverage | null = null, carrier = '';
export const chosenCarrier = () => carrier;
/** Once the file has loaded. The carrier chosen last time, or else the first. */
export function useCell(loaded: CellCoverage): void {
  cell = loaded;
  try { carrier = localStorage.getItem('carrier') ?? ''; } catch { /* storage is blocked */ }
  if (!cell.header.carriers.includes(carrier)) carrier = cell.header.carriers[0];
  changed();
}
export function chooseCarrier(name: string): void {
  carrier = name;
  try { localStorage.setItem('carrier', name); } catch { /* not remembered */ }
  if (cell && chipPressed('cell')) void showCell(cell, carrier);
  changed();
}

/** From a chip. Cell signal: instead of everything else on the map. Water, gas and campgrounds: at every zoom, and larger; that brings back a kind switched off in Layers. Open land: the rest steps back. Camp and climb: the crags near open land, and only those. */
export function pressChip(chip: Chip, on: boolean): void {
  pressed.set(chip, on);
  if (chip === 'cell') { if (cell) void showCell(cell, on ? carrier : null); }
  else if (chip === 'open') setOpenOnly(on);
  else if (chip === 'spots') setSpotsVisible(on);
  else if (chip === 'climb') {
    setCampAndClimb(on);
    if (on && !crags) return showCragLayer(true);
  } else {
    setFeatured(chip, on);
    if (on && chip !== 'campgrounds' && !signShown(chip)) return showSign(chip, true);
  }
  changed();
}
