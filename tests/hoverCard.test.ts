// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { PointReport, Spot } from '../src/types.ts';
import { cardContent, createHoverCard } from '../src/ui/hoverCard.ts';

const base: PointReport = { agency: 'BLM', status: 'open', military: null, park: null, forest: null, fieldOffice: { name: 'Office', url: 'https://x' }, restrictions: [], campground: null, nearestBlm: null, nearestOpen: null };
const text = (report: Partial<PointReport>, spot?: Spot) => cardContent({ ...base, ...report }, spot).textContent!;

test('over a crag, the card leads with its name and what is on it', () => {
  const card = cardContent(base, undefined, [], [[-118, 36, 'Shark\'s Fin', 'Alabama Hills', 42, 0, 30, 12, 0, '5.6 to 5.11c', 'id']]);
  expect([...card.querySelectorAll('.spot > *')].map((line) => line.textContent)).toEqual(['Shark\'s Fin', '42 routes: 30 sport, 12 trad · 5.6 to 5.11c']);
  expect(card.querySelector('.answer strong')!.textContent).toBe('Open to camping');
  const several = cardContent(base, undefined, [], [[-118, 36, 'A', 'Williamson Rock', 10, 0, 10, 0, 0, '', 'a'], [-118, 36, 'B', 'Williamson Rock', 1, 0, 0, 1, 0, '', 'b']]);
  expect([...several.querySelectorAll('.spot > *')].map((line) => line.textContent)).toEqual(['Williamson Rock', '2 crags on this point · 11 routes']);
});
const open = { point: [-118, 36] as [number, number], miles: 4.2, bearing: 'NE', crossesMilitary: false, agency: 'USFS' as const };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('fetch', vi.fn());
  document.body.innerHTML = '<div id="map"><div id="surface"></div></div>';
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function setup() {
  const [box, surface] = [document.getElementById('map')!, document.getElementById('surface')!];
  const content = vi.fn(() => cardContent(base, undefined, [{ label: 'gas', what: '', miles: 1, bearing: 'N' }]));
  const hover = createHoverCard(surface, box, content, () => 0);
  const fire = (type: string, x = 0, y = 0, pointerType = 'mouse') =>
    surface.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerType, isPrimary: true }));
  return { hover, content, fire, surface, card: document.getElementById('hover')! };
}

test('shows once the pointer has rested 400 ms, with one lookup', () => {
  const { content, fire, card } = setup();
  for (let x = 10; x <= 100; x += 10) { fire('pointermove', x); vi.advanceTimersByTime(50); }
  expect(content).not.toHaveBeenCalled();
  vi.advanceTimersByTime(349);
  expect(card.hidden).toBe(true);
  vi.advanceTimersByTime(1);
  expect(card.hidden).toBe(false);
  fire('pointermove', 102); // within the slack
  vi.advanceTimersByTime(1000);
  expect(card.hidden).toBe(false);
  expect(content).toHaveBeenCalledTimes(1);
});

test.each(['pointerdown', 'pointerleave', 'wheel'])('%s hides it and cancels a pending lookup', (type) => {
  const { content, fire, card } = setup();
  fire('pointermove', 50);
  fire(type, 50);
  vi.advanceTimersByTime(1000);
  expect(content).not.toHaveBeenCalled();
  fire('pointermove', 80);
  vi.advanceTimersByTime(400);
  expect(card.hidden).toBe(false);
  fire(type, 80);
  expect(card.hidden).toBe(true);
});

test('moving away hides it at once; so does the map moving, or switching previews off', () => {
  const { hover, fire, card } = setup();
  const rest = (x: number) => { fire('pointermove', x); vi.advanceTimersByTime(400); };
  rest(50); expect(card.hidden).toBe(false);
  fire('pointermove', 60); expect(card.hidden).toBe(true);
  rest(90); hover.hide(); expect(card.hidden).toBe(true);
  hover.setEnabled(false); rest(150); expect(card.hidden).toBe(true);
  hover.setEnabled(true); rest(190); expect(card.hidden).toBe(false);
});

test.each(['<dialog open></dialog>', '<ul id="results"></ul>'])('stays away while %s is open', (html) => {
  const { fire, card } = setup();
  document.body.insertAdjacentHTML('beforeend', html);
  fire('pointermove', 50);
  vi.advanceTimersByTime(1000);
  expect(card.hidden).toBe(true);
});

test('touch: a long press shows it and swallows the click; a tap does neither', () => {
  const vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  const { fire, surface, card } = setup();
  const click = vi.fn();
  surface.addEventListener('click', click);
  fire('pointerdown', 50, 50, 'touch'); vi.advanceTimersByTime(200); fire('pointerup', 50, 50, 'touch'); fire('click', 50, 50);
  vi.advanceTimersByTime(1000);
  expect([card.hidden, click.mock.calls.length, vibrate.mock.calls.length]).toEqual([true, 1, 0]);
  fire('pointerdown', 50, 50, 'touch'); vi.advanceTimersByTime(500); fire('pointerup', 50, 50, 'touch'); fire('click', 50, 50);
  expect([card.hidden, click.mock.calls.length, vibrate.mock.calls.length]).toEqual([false, 1, 1]);
});

test.each<[Partial<PointReport>, string]>([
  [{}, 'Open to camping'],
  [{ agency: 'USFS', status: 'walk-in', forest: { forest: 'Inyo National Forest', district: 'Mt. Whitney Ranger District', unmapped: false } }, 'Walk-in onlyInyo National Forest, Mt. Whitney Ranger District'],
  [{ status: 'check' }, 'Check firstBLM land'],
  [{ agency: 'USFS', status: 'no', forest: { forest: 'Inyo National Forest', district: '', unmapped: false } }, 'No campingInyo National Forest'],
  [{ agency: null, status: null }, 'Not BLM or National Forest land'],
  [{ agency: null, status: null, military: { name: null } }, 'Closed: military land'],
  [{ agency: null, status: null, park: { name: 'Test Park' } }, 'Test Park'],
])('%j says "%s"', (report, title) => {
  expect(text(report)).toContain(title);
  expect(text(report)).toContain('Click for details');
});

test('the nearest open land and the most severe rule; forest-wide notes are left out', () => {
  const t = text({ agency: 'USFS', status: 'no', nearestOpen: open, restrictions: [
    { kind: 'override', name: 'Whole Forest', status: 'open' }, { kind: 'wilderness', name: 'Some Wilderness', status: 'walk-in' }, { kind: 'recsite', name: 'Some Campground', status: 'no' }] });
  expect(t).toContain('May be open: 4.2 mi NE (National Forest)');
  expect(t).not.toMatch(/open land/i);
  expect(t).toContain('Some Campground');
  expect(t).not.toMatch(/Whole Forest|Some Wilderness/);
});

test('a saved spot puts its name and lists first', () => {
  expect(text({}, { name: 'My Spot', lists: ['One', 'Two'], note: '', lngLat: [0, 0], url: '', found: 'pin' })).toMatch(/^My SpotOne, Two/);
});

test('never goes online', () => {
  const { fire } = setup();
  fire('pointermove', 50);
  vi.advanceTimersByTime(1000);
  expect(document.getElementById('hover')!.hidden).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  expect([...document.querySelectorAll('#hover [src], #hover [href]')].every((n) => n.getAttribute('src')?.startsWith('data:'))).toBe(true);
});

test('water, dump station, gas and a spot\'s elevation are small facts with their icons', () => {
  const nearby = [{ label: 'water', what: 'drinking water tap', miles: 4.2, bearing: 'NE' }, { label: 'dump station', what: '', miles: 21, bearing: 'S' }, { label: 'gas', what: 'Testco', miles: 12, bearing: 'W' }, { label: 'spring', what: 'untreated, may be dry', miles: 1, bearing: 'N' }] as const;
  const card = cardContent(base, { name: 'A', lists: [], note: '', lngLat: [0, 0], url: '', found: 'pin', elevation: 4321 }, [...nearby]);
  expect([...card.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['4.2 mi NE', '21 mi S', '12 mi W', '4,320 ft']);
  expect([...card.querySelectorAll('li svg')].map((i) => i.getAttribute('aria-label'))).toEqual(['Nearest water:', 'Nearest dump station:', 'Nearest gas:', 'Elevation:']);
});

test('warns where closures are missing from the map, and names an area rule that is not forest-wide', () => {
  const forest = { forest: 'Tahoe National Forest', district: 'Truckee Ranger District', unmapped: true };
  const rule = (name: string) => ({ kind: 'override' as const, name, status: 'open' as const });
  const t = text({ agency: 'USFS', forest, restrictions: [rule('Tahoe National Forest'), rule('Truckee Ranger District')] });
  expect(t).toMatch(/^Closures not mapped/);
  expect(t).toContain('Some closed areas here are not on this map.');
  expect(text({ restrictions: [rule('Office'), rule('Eastern Test County')] })).toContain('Eastern Test County');
  expect(text({ restrictions: [rule('Office')] })).toBe('Open to campingBLM land, OfficeClick for details'); // an office-wide rule is no news, so only whose land it is
});

test('warns where an area has rules nobody has confirmed, as the panel does', () => {
  const vague = { kind: 'acec' as const, name: 'Soda Mountains', status: 'open' as const, note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
  expect(text({ restrictions: [vague] })).toBe('Rules not checkedBLM land, Soda MountainsNobody has confirmed the camping rules here. Look them up before camping.Click for details');
  const elsewhere = { kind: 'nlcs' as const, name: 'King Range', status: 'open' as const, note: 'An overnight permit is required all year in the King Range Wilderness part. Special rules may apply elsewhere.' };
  expect(text({ restrictions: [elsewhere] })).toMatch(/^Rules not checkedBLM land, King Range/);
  expect(text({})).not.toContain('not confirmed');
});
