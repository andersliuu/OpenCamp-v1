// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { PointReport } from '../src/types.ts';
import { formatMiles, renderInfo } from '../src/ui/infoPanel.ts';

const office = { name: 'Test Field Office', url: 'https://www.blm.gov/office/test' };
const base: PointReport = { onBlm: true, status: 'open', military: null, park: null, fieldOffice: office, restrictions: [], campground: null, nearestBlm: null, nearestOpen: null };
const near = (miles: number, bearing: string, crossesMilitary = false) => ({ point: [-117, 36] as [number, number], miles, bearing, crossesMilitary });
const render = (report: Partial<PointReport>, onShowBoth = () => {}) => renderInfo({ ...base, ...report }, [-118.109, 36.6066], { onShowBoth });
const text = (report: Partial<PointReport>) => render(report).textContent!;

test('open land: says so, with the office, and no distances', () => {
  const t = text({});
  expect(t).toContain('Open to dispersed camping');
  expect(t).toContain('Test Field Office');
  expect(t).toContain('No local rules on record');
  expect(t).not.toContain('Nearest');
});

test('off BLM land: distance and direction, and the nearest open land when that is farther', () => {
  const t = text({ onBlm: false, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(12.4, 'S') });
  expect(t).toContain('Not BLM land');
  expect(t).toContain('Nearest BLM land: 3.2 mi NE');
  expect(t).toContain('Nearest open land: 12 mi S');
});

test('outside every office, so outside California: does not claim to know', () => {
  const t = text({ onBlm: false, status: null, fieldOffice: null, nearestBlm: near(30, 'W'), nearestOpen: near(30, 'W') });
  expect(t).toContain('Outside California');
  expect(t).not.toContain('Not BLM land');
  expect(t).toContain('30 mi W');
});

test('off BLM land, when the nearest land is open: one distance, not two', () => {
  const t = text({ onBlm: false, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(3.24, 'NE') });
  expect(t).toContain('Nearest BLM land: 3.2 mi NE (open)');
  expect(t).not.toContain('Nearest open land');
});

test('restricted land: the status, every rule, and the nearest open land', () => {
  const panel = render({
    status: 'check', nearestOpen: near(0.6, 'E'),
    restrictions: [
      { kind: 'acec', name: 'Test ACEC', status: 'check', note: 'Designated sites only.', sourceUrl: 'https://www.blm.gov/x' },
      { kind: 'wilderness', name: 'Test Wilderness', status: 'walk-in' },
    ],
  });
  expect(panel.querySelector('.chip')!.textContent).toBe('Check first');
  for (const s of ['Test ACEC', 'Designated sites only.', 'Test Wilderness', 'Nearest open land: 0.6 mi E']) expect(panel.textContent).toContain(s);
  expect(panel.querySelector('li a')!.getAttribute('href')).toBe('https://www.blm.gov/x');
});

test('a campground area: no', () => {
  expect(text({ status: 'no', nearestOpen: near(0.02, 'N') })).toMatch(/No.*Nearest open land: less than 0.1 mi N/s);
});

test('a rule without a page of its own links to the field office', () => {
  const panel = render({ restrictions: [{ kind: 'srma', name: 'A', status: 'open', note: 'Rules not confirmed, call the field office.' }] });
  expect(panel.querySelector('li a')!.getAttribute('href')).toBe(office.url);
  expect(panel.querySelector('li a')!.textContent).toBe('Test Field Office');
});

test('names the campground when one is close', () => {
  expect(text({ campground: 'Point Camp' })).toMatch(/200 m: Point Camp/);
});

test('names from the data are text, never HTML', () => {
  const panel = render({ restrictions: [{ kind: 'acec', name: '<img src=x>', status: 'open', note: '<b>x</b>' }], campground: '<i>c</i>', fieldOffice: { name: '<u>o</u>', url: 'https://x' } });
  expect(panel.querySelector('img, b, i, u')).toBeNull();
  expect(panel.textContent).toContain('<img src=x>');
});

test('always carries the reminder, the coordinates and a map link', () => {
  const panel = render({});
  expect(panel.textContent).toMatch(/approximate.*fire restrictions are not shown.*field office has the final word/);
  expect(panel.textContent).toContain('36.60660, -118.10900');
  expect([...panel.querySelectorAll('a')].map((a) => a.href)).toContain('https://www.google.com/maps?q=36.60660,-118.10900');
});

test('"Show both" appears only with somewhere to show', () => {
  const onShowBoth = vi.fn();
  const find = (panel: HTMLElement) => [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show both');
  expect(find(render({}))).toBeUndefined();
  find(render({ onBlm: false, status: null, nearestBlm: near(3, 'N'), nearestOpen: near(3, 'N') }, onShowBoth))!.click();
  expect(onShowBoth).toHaveBeenCalledOnce();
});

test.each([[0.02, 'less than 0.1'], [0.06, '0.1'], [3.24, '3.2'], [9.94, '9.9'], [9.96, '10'], [25.7, '26']])('%f miles reads "%s"', (miles, expected) => {
  expect(formatMiles(miles)).toBe(expected);
});

test('a saved spot adds its name, lists and note, and links to the place itself', () => {
  const spot = { name: '<b>Spot</b>', lists: ['One', 'Two'], note: 'bring water', lngLat: [-118.109, 36.6066] as [number, number], url: 'https://www.google.com/maps/place/x', found: 'pin' as const };
  const panel = renderInfo(base, spot.lngLat, { onShowBoth: () => {} }, spot);
  for (const s of ['<b>Spot</b>', 'One, Two', 'bring water', 'Open to dispersed camping']) expect(panel.textContent).toContain(s);
  expect([...panel.querySelectorAll('a')].find((a) => a.textContent === 'Open in Google Maps')!.href).toBe(spot.url);
});

test('a campground spot keeps the real land status, and is named: by BLM if it can be, else by its title', () => {
  const spot = { name: 'My Camp', lists: ['One'], note: '', lngLat: [-118, 36] as [number, number], url: 'https://x', found: 'pin' as const, category: 'campground' as const };
  const show = (campground: string | null) => renderInfo({ ...base, onBlm: false, status: null, campground }, spot.lngLat, { onShowBoth: () => {} }, spot).textContent;
  expect(show('BLM Camp')).toMatch(/Not BLM land.*Developed campground: BLM Camp/);
  expect(show(null)).toContain('Developed campground: My Camp');
});

test('military land: closed, named if known, with the distances and a warning about the direct line', () => {
  const report = { onBlm: false, status: null, military: { name: 'Test Range' }, nearestBlm: near(9, 'E', true), nearestOpen: near(12, 'S', true) };
  const t = text(report);
  expect(t).toMatch(/^Military land: closed to the public.*Test Range.*Nearest BLM land: 9.0 mi E.*Nearest open land: 12 mi S/s);
  expect(t).toContain('The direct line to the nearest BLM land crosses a closed military range. The real route may be much longer.');
  expect(t).not.toContain('Not BLM land');
  expect(text({ ...report, military: { name: null } })).toMatch(/^Military land: closed to the public/);
});

test('off military land, the warning names the line that crosses it, and is absent when none does', () => {
  const off = { onBlm: false, status: null, nearestBlm: near(1, 'W'), nearestOpen: near(12, 'E', true) };
  expect(text(off)).toContain('The direct line to the nearest open land crosses a closed military range.');
  expect(text({ ...off, nearestOpen: near(12, 'E') })).not.toContain('military');
});

test('park land: says which park, or only whose land it is', () => {
  const report = { onBlm: false, status: null, park: { name: 'Test National Park' }, nearestBlm: near(9, 'E') };
  expect(text(report)).toMatch(/^Test National Park.*its own camping rules.*Nearest BLM land: 9.0 mi E/s);
  expect(text(report)).not.toContain('Not BLM land');
  expect(text({ ...report, park: { name: null } })).toMatch(/^National Park Service land/);
});
