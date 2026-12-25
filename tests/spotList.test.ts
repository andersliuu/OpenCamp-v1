// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { PlacedSpot } from '../src/types.ts';
import { createSpotList } from '../src/ui/spotList.ts';

const spot = (name: string, lists: string[], pin: PlacedSpot['pin'], answer: string): PlacedSpot => ({ name, lists, pin, answer, note: '', lngLat: [-117, 35], url: 'https://www.google.com/maps/search/35,-117', found: 'pin' });
const spots = [spot('B', ['One', 'Two'], 'open', 'Open to camping'), spot('A', ['One'], 'open', 'Closures not mapped'), spot('C', ['Two'], 'campground', 'Campground')];

test('filters by list and status together, and reports the chosen spot', () => {
  HTMLDialogElement.prototype.close ??= () => {}; // jsdom may not have it
  const onChoose = vi.fn();
  const box = document.createElement('div');
  box.append(...createSpotList(spots, onChoose));
  const names = () => [...box.querySelectorAll('li b')].map((b) => b.textContent);
  const [byList, byStatus] = box.querySelectorAll('select');
  const pick = (select: HTMLSelectElement, value: string) => { select.value = value; select.dispatchEvent(new Event('change')); };
  expect(names()).toEqual(['A', 'B', 'C']);
  pick(byList, 'Two');
  expect(names()).toEqual(['B', 'C']);
  pick(byStatus, 'Campground');
  expect(names()).toEqual(['C']);
  box.querySelector<HTMLButtonElement>('li button')!.click();
  expect(onChoose).toHaveBeenCalledWith(spots[2]);
});

test('each spot says what the panel answers there, and "open" never finds land nobody can vouch for', () => {
  const box = document.createElement('div');
  box.append(...createSpotList(spots, () => {}));
  const lines = () => [...box.querySelectorAll('li span span')].map((line) => line.textContent);
  expect(lines()).toEqual(['Closures not mapped · One', 'Open to camping · One, Two', 'Campground · Two']);
  const byStatus = box.querySelectorAll('select')[1];
  expect([...byStatus.options].map((o) => o.textContent)).toEqual(['Any status', 'Campground', 'Closures not mapped', 'Open to camping']);
  byStatus.value = 'Open to camping';
  byStatus.dispatchEvent(new Event('change'));
  expect(lines()).toEqual(['Open to camping · One, Two']);
});
