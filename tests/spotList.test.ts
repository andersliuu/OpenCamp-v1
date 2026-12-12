// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { PlacedSpot } from '../src/types.ts';
import { createSpotList } from '../src/ui/spotList.ts';

const spot = (name: string, lists: string[], status: PlacedSpot['status']): PlacedSpot => ({ name, lists, status, note: '', lngLat: [-117, 35], url: 'https://www.google.com/maps/search/35,-117', found: 'pin' });
const spots = [spot('B', ['One', 'Two'], 'open'), spot('A', ['One'], null), spot('C', ['Two'], null)];

test('filters by list and status together, and reports the chosen spot', () => {
  HTMLDialogElement.prototype.close ??= () => {}; // jsdom may not have it
  const onChoose = vi.fn();
  const box = createSpotList(spots, onChoose);
  const names = () => [...box.querySelectorAll('li b')].map((b) => b.textContent);
  const [byList, byStatus] = box.querySelectorAll('select');
  const pick = (select: HTMLSelectElement, value: string) => { select.value = value; select.dispatchEvent(new Event('change')); };
  expect(names()).toEqual(['A', 'B', 'C']);
  pick(byList, 'Two');
  expect(names()).toEqual(['B', 'C']);
  pick(byStatus, 'not-blm');
  expect(names()).toEqual(['C']);
  box.querySelector<HTMLButtonElement>('li button')!.click();
  expect(onChoose).toHaveBeenCalledWith(spots[2]);
});
