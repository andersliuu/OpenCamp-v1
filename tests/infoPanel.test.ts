// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { Agency, PointReport } from '../src/types.ts';
import { formatMiles, renderInfo } from '../src/ui/infoPanel.ts';

const office = { name: 'Test Field Office', url: 'https://www.blm.gov/office/test' };
const base: PointReport = { agency: 'BLM', status: 'open', military: null, park: null, forest: null, fieldOffice: office, restrictions: [], campground: null, nearestBlm: null, nearestOpen: null };
const near = (miles: number, bearing: string, crossesMilitary = false, agency: Agency = 'BLM') => ({ point: [-117, 36] as [number, number], miles, bearing, crossesMilitary, agency });
const render = (report: Partial<PointReport>, onShowBoth = () => {}) => renderInfo({ ...base, ...report }, [-118.109, 36.6066], { onShowBoth });
const text = (report: Partial<PointReport>) => render(report).textContent!;

test('open land: says so, with the office, and no distances', () => {
  const t = text({});
  expect(t).toContain('BLM: open to dispersed camping');
  expect(t).toContain('Test Field Office');
  expect(t).toContain('No local rules on record');
  expect(t).not.toContain('Nearest');
  expect(t).not.toContain('Nearby');
});

test('off BLM land: distance and direction, and the nearest open land when that is farther', () => {
  const t = text({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(12.4, 'S') });
  expect(t).toContain('Not BLM or National Forest land');
  expect(t).toContain('Nearest BLM land: 3.2 mi NE');
  expect(t).toContain('Open land BLM 12 mi S');
});

test('outside every office, so outside California: does not claim to know', () => {
  const t = text({ agency: null, status: null, fieldOffice: null, nearestBlm: near(30, 'W'), nearestOpen: near(30, 'W') });
  expect(t).toContain('Outside California');
  expect(t).not.toContain('Not BLM or National Forest land');
  expect(t).toContain('30 mi W');
});

test('off BLM land, when the nearest land is open: the band says so, and the list has it too', () => {
  const t = text({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(3.24, 'NE') });
  expect(t).toContain('Nearest BLM land: 3.2 mi NE (open)');
  expect(t).toContain('Open land BLM 3.2 mi NE');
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
  for (const s of ['Test ACEC', 'Designated sites only.', 'Test Wilderness', 'Open land BLM 0.6 mi E']) expect(panel.textContent).toContain(s);
  expect(panel.querySelector('li a')!.getAttribute('href')).toBe('https://www.blm.gov/x');
});

test('a campground area: no', () => {
  expect(text({ status: 'no', nearestOpen: near(0.02, 'N') })).toMatch(/no dispersed camping.*Open land BLM less than 0.1 mi N/s);
});

test('a rule without a page of its own links to the field office', () => {
  const panel = render({ restrictions: [{ kind: 'srma', name: 'A', status: 'open', note: 'Rules not confirmed, call the field office.' }] });
  expect(panel.querySelector('li a')!.getAttribute('href')).toBe(office.url);
  expect(panel.querySelector('li a')!.textContent).toBe('Test Field Office');
});

test('names the campground when one is close', () => {
  expect(text({ campground: 'Point Camp' })).toContain('Point Camp campground within 200 m');
});

test('names from the data are text, never HTML', () => {
  const panel = render({ restrictions: [{ kind: 'acec', name: '<img src=x>', status: 'open', note: '<b>x</b>' }], campground: '<i>c</i>', fieldOffice: { name: '<u>o</u>', url: 'https://x' } });
  expect(panel.querySelector('img, b, i, u')).toBeNull();
  expect(panel.textContent).toContain('<img src=x>');
});

test('always carries the reminder, the coordinates and a map link', () => {
  const panel = render({});
  expect(panel.textContent).toMatch(/approximate.*fire restrictions are not shown.*local office has the final word/);
  expect(panel.textContent).toContain('36.60660, -118.10900');
  expect([...panel.querySelectorAll('a')].map((a) => a.href)).toContain('https://www.google.com/maps?q=36.60660,-118.10900');
});

test('"Show both" appears only with somewhere to show', () => {
  const onShowBoth = vi.fn();
  const find = (panel: HTMLElement) => [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show both');
  expect(find(render({}))).toBeUndefined();
  find(render({ agency: null, status: null, nearestBlm: near(3, 'N'), nearestOpen: near(3, 'N') }, onShowBoth))!.click();
  expect(onShowBoth).toHaveBeenCalledOnce();
});

test.each([[0.02, 'less than 0.1'], [0.06, '0.1'], [3.24, '3.2'], [9.94, '9.9'], [9.96, '10'], [25.7, '26']])('%f miles reads "%s"', (miles, expected) => {
  expect(formatMiles(miles)).toBe(expected);
});

test('a saved spot adds its name, lists and note, and links to the place itself', () => {
  const spot = { name: '<b>Spot</b>', lists: ['One', 'Two'], note: 'bring water', lngLat: [-118.109, 36.6066] as [number, number], url: 'https://www.google.com/maps/place/x', found: 'pin' as const };
  const panel = renderInfo(base, spot.lngLat, { onShowBoth: () => {} }, spot);
  for (const s of ['<b>Spot</b>', 'One, Two', 'bring water', 'open to dispersed camping']) expect(panel.textContent).toContain(s);
  expect([...panel.querySelectorAll('a')].find((a) => a.textContent === 'Open in Google Maps')!.href).toBe(spot.url);
});

test('a campground spot keeps the real land status, and is named: by BLM if it can be, else by its title', () => {
  const spot = { name: 'My Camp', lists: ['One'], note: '', lngLat: [-118, 36] as [number, number], url: 'https://x', found: 'pin' as const, category: 'campground' as const };
  const show = (campground: string | null) => renderInfo({ ...base, agency: null, status: null, campground }, spot.lngLat, { onShowBoth: () => {} }, spot).textContent;
  expect(show('BLM Camp')).toMatch(/Not BLM or National Forest land.*Developed campground: BLM Camp/);
  expect(show(null)).toContain('Developed campground: My Camp');
});

test('military land: closed, named if known, with the distances and a warning about the direct line', () => {
  const report = { agency: null, status: null, military: { name: 'Test Range' }, nearestBlm: near(9, 'E', true), nearestOpen: near(12, 'S', true) };
  const t = text(report);
  expect(t).toMatch(/^Military land: closed to the public.*Test Range.*Nearest BLM land: 9.0 mi E.*Open land BLM 12 mi S/s);
  expect(t).toContain('The direct line to the nearest BLM land crosses a closed military range. The real route may be much longer.');
  expect(t).not.toContain('Not BLM or National Forest land');
  expect(text({ ...report, military: { name: null } })).toMatch(/^Military land: closed to the public/);
});

test('off military land, the warning names the line that crosses it, and is absent when none does', () => {
  const off = { agency: null, status: null, nearestBlm: near(1, 'W'), nearestOpen: near(12, 'E', true) };
  expect(text(off)).toContain('The direct line to the nearest open land crosses a closed military range.');
  expect(text({ ...off, nearestOpen: near(12, 'E') })).not.toContain('military');
});

test('park land: says which park, or only whose land it is', () => {
  const report = { agency: null, status: null, park: { name: 'Test National Park' }, nearestBlm: near(9, 'E') };
  expect(text(report)).toMatch(/^Test National Park.*its own camping rules.*Nearest BLM land: 9.0 mi E/s);
  expect(text(report)).not.toContain('Not BLM or National Forest land');
  expect(text({ ...report, park: { name: null } })).toMatch(/^National Park Service land/);
});

test('National Forest land: names the agency, forest and district, with the off-road rule and its source', () => {
  const panel = render({ agency: 'USFS', forest: { forest: 'Modoc National Forest', district: 'Big Valley Ranger District', unmapped: false }, restrictions: [{ kind: 'override', name: 'Modoc National Forest', status: 'open', note: 'Stay limit: 14 days.', sourceUrl: 'https://www.fs.usda.gov/x' }] });
  const t = panel.textContent!;
  expect(t).toMatch(/^National Forest: open to dispersed camping/);
  for (const s of ['You may drive up to 30 feet', 'Stay limit: 14 days.', 'Forest Service page', 'Modoc National Forest, Big Valley Ranger District']) expect(t).toContain(s);
  expect(t).not.toContain('Test Field Office');
  expect([...panel.querySelectorAll('a')].map((a) => a.href)).toEqual(expect.arrayContaining(['https://www.fs.usda.gov/r05/modoc', 'https://www.fs.usda.gov/r05/modoc/maps-guides']));
});

test('a forest whose map gives no distance says to check it, and a closed area says nothing about parking', () => {
  const forest = { forest: 'Sequoia National Forest', district: 'Hume Lake Ranger District', unmapped: false };
  expect(text({ agency: 'USFS', forest })).toContain("check the forest's Motor Vehicle Use Map for off-road distance");
  expect(text({ agency: 'USFS', forest, status: 'no' })).not.toContain('off-road distance');
});

test('the nearest open land says whose it is, even when it is closer than BLM land', () => {
  const t = text({ agency: null, status: null, nearestBlm: near(30, 'E'), nearestOpen: near(2, 'N', false, 'USFS') });
  expect(t).toContain('Nearest BLM land: 30 mi E');
  expect(t).not.toContain('30 mi E (open)');
  expect(t).toContain('Open land National Forest 2.0 mi N');
});

test('lists the nearest water, dump station and gas', () => {
  const panel = renderInfo(base, [-118, 36], { onShowBoth: () => {} }, undefined, [{ label: 'water', what: 'drinking water tap', miles: 4.2, bearing: 'NE' }, { label: 'dump station', what: '', miles: 21, bearing: 'S' }]);
  expect([...panel.querySelectorAll('.row')].map((p) => p.textContent)).toEqual(['Water drinking water tap 4.2 mi NE', 'Dump station 21 mi S']);
});

test('open land with local rules says so at the top; a district with closures missing from the map warns there', () => {
  const restrictions = [{ kind: 'acec' as const, name: 'A', status: 'open' as const }];
  const band = (report: Partial<PointReport>) => render(report).querySelector('.band')!.textContent;
  expect(band({})).toContain('The usual rules apply.');
  expect(band({ restrictions })).toContain('Local rules apply, see below.');
  expect(band({ restrictions, agency: 'USFS', forest: { forest: 'Tahoe National Forest', district: 'Truckee Ranger District', unmapped: true } })).toContain('Some closures here are not on this map.');
});

test('the blocks come in order: the answer, my spot, weather, nearby, rules, office, small print', () => {
  const spot = { name: 'My place', lists: [], note: '', lngLat: [-118, 36] as [number, number], url: 'https://x', found: 'pin' as const };
  const live = document.createElement('section');
  live.innerHTML = '<h3>Weather</h3>';
  const panel = renderInfo(base, spot.lngLat, { onShowBoth: () => {} }, spot, [{ label: 'gas', what: '', miles: 1, bearing: 'N' }], live);
  expect([...panel.children].map((c) => c.querySelector('h3')?.textContent ?? c.className)).toEqual(['band land blm open', 'My place', 'Weather', 'Nearby', 'Rules here', 'Field office', '']);
  expect(panel.lastElementChild!.tagName).toBe('FOOTER');
});

test('more than two rules are folded away, the strictest staying in view', () => {
  const rule = (name: string, status: 'open' | 'check' | 'no') => ({ kind: 'acec' as const, name, status });
  const panel = render({ status: 'no', restrictions: [rule('A', 'open'), rule('B', 'check'), rule('C', 'no')] });
  const shown = () => [...panel.querySelectorAll('li')].filter((li) => !li.hidden).map((li) => li.querySelector('strong')!.textContent);
  const more = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show all 3 rules')!;
  expect(shown()).toEqual(['C', 'B']);
  more.click();
  expect(shown()).toEqual(['C', 'B', 'A']);
  expect([more.textContent, more.getAttribute('aria-expanded')]).toEqual(['Show fewer rules', 'true']);
  more.click();
  expect(shown()).toEqual(['C', 'B']);
  expect(render({ restrictions: [rule('A', 'open'), rule('B', 'open')] }).textContent).not.toContain('Show all');
});
