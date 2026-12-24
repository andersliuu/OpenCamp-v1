// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest';

const map = { setBaseMap: vi.fn(), setRoutesVisible: vi.fn(), setVisible: vi.fn(), setFeatured: vi.fn(), setOpenOnly: vi.fn(), setSignVisible: vi.fn(), setSpotsVisible: vi.fn() };
vi.mock('../src/map.ts', () => map);
let chip: (id: string) => HTMLButtonElement, box: (label: string) => HTMLInputElement;
const pressed = (id: string) => chip(id).getAttribute('aria-pressed');

beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  const { createChips } = await import('../src/ui/chips.ts');
  const { createLayersMenu } = await import('../src/ui/layersMenu.ts');
  document.body.replaceChildren(createChips(), ...createLayersMenu({ land: '2026-12-01' }, () => {}));
  chip = (id) => document.querySelector(`#chip-${id}`)!;
  box = (label) => [...document.querySelectorAll('label')].find((l) => l.textContent === label)!.querySelector('input')!;
});

test('all start unpressed except My spots, which waits until there are any', () => {
  expect(['open', 'water', 'gas', 'campgrounds', 'spots'].map(pressed)).toEqual(['false', 'false', 'false', 'false', 'true']);
  expect(chip('spots').hidden).toBe(true);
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
