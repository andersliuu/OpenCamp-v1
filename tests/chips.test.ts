// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';

const map = { setBaseMap: vi.fn(), setRoutesVisible: vi.fn(), setVisible: vi.fn(), setFeatured: vi.fn(), setOpenOnly: vi.fn(), setSignVisible: vi.fn(), setSpotsVisible: vi.fn(), setCragsVisible: vi.fn(), setCampAndClimb: vi.fn(), showCell: vi.fn() };
vi.mock('../src/map.ts', () => map);
let chip: (id: string) => HTMLButtonElement, box: (label: string) => HTMLInputElement;
const pressed = (id: string) => chip(id).getAttribute('aria-pressed');

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  const { createChips } = await import('../src/ui/chips.ts');
  const { createLayersMenu } = await import('../src/ui/layersMenu.ts');
  document.body.replaceChildren(createChips(Object.assign(document.createElement('button'), { id: 'rules-button' })), ...createLayersMenu({ land: '2026-12-01' }, () => {}));
  chip = (id) => document.querySelector(`#chip-${id}`)!;
  box = (label) => [...document.querySelectorAll('label')].find((l) => l.textContent === label)!.querySelector('input')!;
});

test('the camping rules are the last in the row, and not a switch', () => {
  const last = document.querySelector('.chips')!.lastElementChild!;
  expect([last.id, last.hasAttribute('aria-pressed')]).toEqual(['rules-button', false]);
});

test('all start unpressed except My spots, which waits until there are any', () => {
  expect(['open', 'water', 'gas', 'campgrounds', 'climb', 'spots'].map(pressed)).toEqual(['false', 'false', 'false', 'false', 'false', 'true']);
  expect(chip('spots').hidden).toBe(true);
});

test('Camp and climb and the crags in Layers wait for the crags to load, and then never disagree', async () => {
  const row = document.querySelector<HTMLElement>('#crags-toggle')!;
  expect([chip('climb').hidden, row.hidden, chip('climb').textContent]).toEqual([true, true, 'Camp and climb']);
  const { showClimbing } = await import('../src/ui/layersMenu.ts');
  showClimbing(true);
  expect([chip('climb').hidden, row.hidden, row.textContent]).toEqual([false, false, 'Climbing crags (zoom in)']);

  chip('climb').click();
  expect(map.setCampAndClimb).toHaveBeenLastCalledWith(true);
  expect(map.setCragsVisible).not.toHaveBeenCalled(); // they were showing already
  row.querySelector('input')!.click(); // switched off: they cannot stand out
  expect(map.setCragsVisible).toHaveBeenLastCalledWith(false);
  expect(pressed('climb')).toBe('false');
  expect(map.setCampAndClimb).toHaveBeenLastCalledWith(false);
  chip('climb').click(); // brings them back
  expect(map.setCragsVisible).toHaveBeenLastCalledWith(true);
  expect(row.querySelector('input')!.checked).toBe(true);
  expect(pressed('climb')).toBe('true');
  chip('climb').click(); // unpressed: they stay as Layers has them
  expect(row.querySelector('input')!.checked).toBe(true);
  expect(map.setCragsVisible).toHaveBeenCalledTimes(2);
});

test('when there were too many crags to map, Layers says which ones are shown', async () => {
  const { showClimbing } = await import('../src/ui/layersMenu.ts');
  showClimbing(false);
  expect(document.querySelector('#crags-toggle')!.textContent).toBe('Climbing crags (zoom in)Only those with more than 15 routes: there are too many to show all.');
});

test('a chip and its box in Layers never disagree', () => {
  box('Drinking water').click();
  expect(map.setSignVisible).toHaveBeenLastCalledWith('water', false);
  chip('water').click(); // brings it back
  expect(pressed('water')).toBe('true');
  expect(box('Drinking water').checked).toBe(true);
  expect(map.setSignVisible).toHaveBeenLastCalledWith('water', true);
  expect(map.setFeatured).toHaveBeenLastCalledWith('water', true);
  box('Drinking water').click(); // switched off: it cannot stand out
  expect(pressed('water')).toBe('false');
  expect(map.setFeatured).toHaveBeenLastCalledWith('water', false);
  expect(box('Drinking water').checked).toBe(false);

  chip('spots').click();
  expect(box('My spots').checked).toBe(false);
  expect(map.setSpotsVisible).toHaveBeenLastCalledWith(false);
  box('My spots').click();
  expect(pressed('spots')).toBe('true');
});

test('unpressing a chip leaves its kind as Layers has it; open land and campgrounds have no box', () => {
  chip('gas').click();
  chip('gas').click();
  expect(box('Gas').checked).toBe(true);
  expect(map.setSignVisible).not.toHaveBeenCalled();
  chip('open').click();
  expect(map.setOpenOnly).toHaveBeenLastCalledWith(true);
  chip('campgrounds').click();
  expect(map.setFeatured).toHaveBeenLastCalledWith('campgrounds', true);
});

test('the theme switch in the bar and the choice in Layers agree, both ways', async () => {
  localStorage.clear();
  const { createThemeSwitch } = await import('../src/ui/themeSwitch.ts');
  const button = createThemeSwitch(), chosen = () => document.querySelector<HTMLInputElement>('[name=theme]:checked')!.parentElement!.textContent;
  expect([button.title, chosen()]).toEqual(['Switch to light', 'Dark']);
  button.click();
  expect([button.title, chosen(), document.documentElement.dataset.theme]).toEqual(['Switch to dark', 'Light', 'light']);
  box('Same as this device').click(); // matchMedia says dark here
  expect([button.title, chosen()]).toEqual(['Switch to light', 'Same as this device']);
});

test('Cell signal has the map to itself, and gives it back as it was', async () => {
  localStorage.clear();
  const { createCellKey } = await import('../src/ui/cellKey.ts');
  expect(chip('cell').hidden).toBe(true);
  const cell = { header: { carriers: ['Verizon', 'AT&T'], asOf: '2026-06-30' } } as any, key = createCellKey(cell);
  document.body.append(key);
  const signs = document.querySelector<HTMLFieldSetElement>('#signs')!;
  expect([chip('cell').hidden, key.hidden, pressed('cell')]).toEqual([false, true, 'false']);
  chip('water').click();

  chip('cell').click();
  expect(map.showCell).toHaveBeenLastCalledWith(cell, 'Verizon');
  expect([key.hidden, pressed('cell'), pressed('water'), signs.disabled, document.body.className]).toEqual([false, 'true', 'false', true, 'cell-only']);
  box('AT&T').click();
  expect(map.showCell).toHaveBeenLastCalledWith(cell, 'AT&T');
  expect(localStorage.getItem('carrier')).toBe('AT&T');

  chip('cell').click();
  expect(map.showCell).toHaveBeenLastCalledWith(cell, null);
  expect([key.hidden, pressed('water'), signs.disabled, document.body.className]).toEqual([true, 'true', false, '']); // water was on before

  chip('cell').click(); // the carrier is remembered
  expect(map.showCell).toHaveBeenLastCalledWith(cell, 'AT&T');
  chip('water').click(); // on already underneath: it stays on, and the land comes back
  expect(map.showCell).toHaveBeenLastCalledWith(cell, null);
  expect([pressed('cell'), pressed('water')]).toEqual(['false', 'true']);
});
