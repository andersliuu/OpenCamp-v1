// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import type { Agency, PointReport, Restriction } from '../src/types.ts';
import type { Crag } from '../src/geo/crags.ts';
import { answerFor, cragLines, flagFor, formatMiles, joined, renderInfo, spoken } from '../src/ui/infoPanel.ts';

const office = { name: 'Test Field Office', url: 'https://www.blm.gov/office/test' };
const base: PointReport = { agency: 'BLM', status: 'open', military: null, park: null, forest: null, fieldOffice: office, restrictions: [], campground: null, nearestBlm: null, nearestOpen: null };
const near = (miles: number, bearing: string, crossesMilitary = false, agency: Agency = 'BLM') => ({ point: [-117, 36] as [number, number], miles, bearing, crossesMilitary, agency });
const render = (report: Partial<PointReport>, onShowNearest = () => {}) => renderInfo({ ...base, ...report }, [-118.109, 36.6066], { onShowNearest });
const overview = (report: Partial<PointReport>, onShowNearest?: () => void) => render(report, onShowNearest).querySelector('#view-overview')!;
const answer = (report: Partial<PointReport>) => answerFor({ ...base, ...report });
const head = (report: Partial<PointReport>) => overview(report).querySelector('.lead')!.textContent!;
const forest = { forest: 'Inyo National Forest', district: 'Mt. Whitney Ranger District', unmapped: false };
const acec: Restriction = { kind: 'acec', name: 'Test ACEC', status: 'check', note: 'Designated sites only.', sourceUrl: 'https://www.blm.gov/x' };

test.each<[Partial<PointReport>, string, string, string]>([
  [{}, 'Open to camping', 'BLM land, Test Field Office', 'land blm open'],
  [{ status: 'check', restrictions: [acec] }, 'Check first', 'BLM land, Test ACEC', 'land blm check'],
  [{ agency: 'USFS', status: 'walk-in', forest }, 'Walk-in only', 'Inyo National Forest, Mt. Whitney Ranger District', 'land usfs walk-in'],
  [{ agency: 'USFS', status: 'no', forest }, 'No camping', 'Inyo National Forest, Mt. Whitney Ranger District', 'land usfs no'],
  [{ agency: null, status: null, military: { name: 'Fort Test' } }, 'Closed: military land', 'Fort Test', 'land military'],
  [{ agency: null, status: null, park: { name: 'Test Park' } }, 'Park rules apply', 'Test Park', 'land park'],
  [{ agency: null, status: null }, 'Not covered by this map', 'Not BLM or National Forest land', 'land none'],
  [{ agency: null, status: null, fieldOffice: null }, 'Outside Nevada', 'This map only covers Nevada', 'land none'],
])('%j answers "%s", on "%s", with the swatch of what is under the pin', (report, title, where, swatch) => {
  expect(answer(report)).toMatchObject({ title, where, swatch });
  const header = render(report).querySelector('.answer')!;
  expect(header.querySelector('h2')!.textContent).toBe(title);
  expect(header.querySelector('.swatch')!.className).toBe(`${swatch} swatch`);
});

test('the line under the answer is the strictest real rule here, never a general sentence when a rule exists', () => {
  const stay: Restriction = { kind: 'override', name: 'Test Field Office', status: 'open', note: 'Dispersed camping is limited to 14 days per year in this field office.' };
  expect(answer({}).rule).toBe('Stay up to 14 days in any 28, unless posted otherwise.'); // the statewide rule
  expect(answer({ restrictions: [stay] }).rule).toBe(stay.note);
  expect(answer({ status: 'check', restrictions: [stay, acec] }).rule).toBe('Designated sites only.');
  expect(answer({ agency: 'USFS', forest }).rule).toMatch(/^Camp at least 150 feet from water/);
  expect(head({ restrictions: [{ kind: 'acec', name: 'A', status: 'open' }] })).not.toContain('see below');
});

test('a district with closures missing from the map warns right under the answer', () => {
  expect(head({ agency: 'USFS', forest: { ...forest, unmapped: true } })).toMatch(/^Some closed areas here are not on this map\. Check the forest's orders before camping\./);
  expect(head({ agency: 'USFS', forest })).not.toContain('Some closed areas');
});

test('where camping is not open, the answer says how far the nearest open land is, and whose', () => {
  expect(head({ status: 'no', nearestOpen: near(0.02, 'N') })).toContain('Nearest land that may be open: less than 0.1 mi N (BLM)');
  expect(head({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(12.4, 'S', false, 'USFS') })).toContain('Nearest land that may be open: 12 mi S (National Forest)');
  expect(head({})).not.toContain('Nearest');
});

test('nearby: open land, and BLM land too when it is closer than the open land', () => {
  const rows = (report: Partial<PointReport>) => [...overview(report).querySelectorAll('.row')].map((r) => r.textContent);
  expect(rows({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(12.4, 'S') })).toEqual(['May be open BLM 12 mi S', 'BLM land not all open 3.2 mi NE']);
  expect(rows({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(3.24, 'NE') })).toEqual(['May be open BLM 3.2 mi NE']);
  expect(overview({}).textContent).not.toContain('Nearby');
});

test('Directions is the main button where camping is possible, and a plain one where it is not; it leads to the point', () => {
  const directions = (report: Partial<PointReport>) => render(report).querySelector<HTMLAnchorElement>('.actions a')!;
  expect(directions({}).className).toBe('button primary');
  expect(directions({ status: 'check' }).className).toBe('button primary');
  expect(directions({ status: 'no' }).className).toBe('button');
  expect(directions({ agency: null, status: null }).className).toBe('button');
  expect(directions({}).href).toBe('https://www.google.com/maps/dir/?api=1&destination=36.60660,-118.10900');
  expect(directions({}).textContent).toBe('Directions');
});

test('Copy location copies the coordinates and says so', async () => {
  const writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const button = render({}).querySelector<HTMLButtonElement>('.actions [title="Copy location"]')!;
  button.click();
  await vi.waitFor(() => expect(button.textContent).toBe('Copied'));
  expect(writeText).toHaveBeenCalledWith('36.60660, -118.10900');
  vi.unstubAllGlobals();
});

test('Share opens the device\'s own window with the link to the point; without one, or when it fails, the link is copied; closing it does neither', async () => {
  const link = `${location.origin}${location.pathname}#36.60660,-118.10900`;
  const writeText = vi.fn(async () => {}), share = vi.fn(async () => {});
  const press = () => { const button = render({}).querySelector<HTMLButtonElement>('.actions [title=Share]')!; button.click(); return button; };
  vi.stubGlobal('navigator', { clipboard: { writeText }, share });
  press();
  await vi.waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'OpenCamp: Open to camping', url: link }));
  share.mockRejectedValueOnce(Object.assign(new Error('closed'), { name: 'AbortError' }));
  press();
  await new Promise((r) => setTimeout(r));
  expect(writeText).not.toHaveBeenCalled();
  for (const navigator of [{ clipboard: { writeText } }, { clipboard: { writeText }, share: async () => { throw new Error('no'); } }]) {
    writeText.mockClear();
    vi.stubGlobal('navigator', navigator);
    const button = press();
    await vi.waitFor(() => expect(button.textContent).toBe('Link copied'));
    expect(writeText).toHaveBeenCalledWith(link);
  }
  vi.unstubAllGlobals();
});

test('Save says whether the point is saved, and is not there for a place from Google Maps', () => {
  let saved = false;
  const panel = renderInfo(base, [-118, 36], { onShowNearest: () => {}, save: { saved, toggle: () => (saved = !saved) } });
  const button = panel.querySelector('.save')!;
  expect([button.textContent, button.getAttribute('aria-pressed')]).toEqual(['Save', 'false']);
  (button as HTMLElement).click();
  expect([button.textContent, button.getAttribute('aria-pressed')]).toEqual(['Saved on this device', 'true']);
  (button as HTMLElement).click();
  expect([button.textContent, button.getAttribute('aria-pressed')]).toEqual(['Removed', 'false']);
  expect(render({}).querySelector('.save')).toBeNull();
});

test('rules that say the same thing from the same page are joined, keeping both names', () => {
  const twice: Restriction[] = [
    { kind: 'nlcs', name: 'Alabama Hills National Scenic Area', status: 'check', note: 'Permit first.', sourceUrl: 'https://www.blm.gov/a' },
    { kind: 'srma', name: 'Alabama Hills', status: 'check', note: 'Permit first.', sourceUrl: 'https://www.blm.gov/a' },
    { kind: 'override', name: 'Test Field Office', status: 'open', note: 'Permit first.', sourceUrl: 'https://www.blm.gov/a' }, // another status: its own entry
  ];
  expect(joined(twice).map((r) => [r.name, r.kinds.join(', ')])).toEqual([
    ['Alabama Hills National Scenic Area · Alabama Hills', 'National monument or conservation area, Special recreation area'], ['Test Field Office', 'Local rule']]);
  const items = overview({ status: 'check', restrictions: twice }).querySelectorAll('section li');
  expect(items).toHaveLength(2);
  expect(items[0].querySelector('a')!.textContent).toBe('BLM page for Alabama Hills National Scenic Area');
});

test('restricted land lists every rule, the strictest first, each with its page or the office', () => {
  const panel = overview({ status: 'check', nearestOpen: near(0.6, 'E'), restrictions: [{ kind: 'wilderness', name: 'Test Wilderness', status: 'walk-in' }, acec] });
  expect([...panel.querySelectorAll('section li strong')].map((s) => s.textContent)).toEqual(['Test ACEC', 'Test Wilderness']);
  expect(panel.querySelector('.chip')!.textContent).toBe('Check first');
  expect([...panel.querySelectorAll('section li a')].map((a) => a.getAttribute('href'))).toEqual(['https://www.blm.gov/x', office.url]);
  expect(render({}).textContent).toContain('No local rules on record');
});

test('a rule whose order has ended stays, as strict as before, and says so', () => {
  const old: Restriction = { kind: 'override', name: 'Modoc National Forest', status: 'open', note: 'Stay limit: 14 days in a row.', expires: '2023-03-17' };
  const panel = overview({ agency: 'USFS', forest, restrictions: [old, { ...old, name: 'Other', note: 'Other limit.', expires: '2999-01-01' }] });
  expect([...panel.querySelectorAll('.ended')].map((n) => n.textContent)).toEqual(['This order ended on March 17, 2023 and may have been renewed. Check with the forest.']);
  expect(panel.textContent).toContain('Stay limit: 14 days in a row.');
});

test('the line under the answer, printed or read aloud, says when the order behind it has ended', () => {
  const old: Restriction = { kind: 'override', name: 'Modoc National Forest', status: 'open', note: 'Stay limit: 14 days in a row.', expires: '2023-03-17' };
  const report = { agency: 'USFS' as const, forest, restrictions: [old] };
  expect(head(report)).toBe('Stay limit: 14 days in a row. This order ended on March 17, 2023.');
  expect(spoken(answer(report))).toMatch(/Stay limit: 14 days in a row\. This order ended on March 17, 2023\.$/);
  expect(overview(report).textContent!.split('Stay limit: 14 days in a row.')).toHaveLength(2); // still printed once
  for (const expires of [undefined, '2999-01-01']) expect(head({ ...report, restrictions: [{ ...old, expires }] })).toBe('Stay limit: 14 days in a row.');
});

test('more than two rules are folded away, the strictest staying in view', () => {
  const rule = (name: string, status: 'open' | 'check' | 'no'): Restriction => ({ kind: 'acec', name, status, note: name });
  const panel = overview({ status: 'no', restrictions: [rule('A', 'open'), rule('B', 'check'), rule('C', 'no')] });
  const shown = () => [...panel.querySelectorAll<HTMLElement>('section li')].filter((li) => !li.hidden).map((li) => li.querySelector('strong')!.textContent);
  expect(shown()).toEqual(['C', 'B']);
  const more = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show all 3 rules')!;
  more.click();
  expect(shown()).toEqual(['C', 'B', 'A']);
  expect(more.textContent).toBe('Show fewer rules');
});

test('National Forest land adds the off-road rule with a link that names its map', () => {
  const panel = render({ agency: 'USFS', forest });
  expect(panel.textContent).toContain('Driving off the road');
  expect([...panel.querySelectorAll('a')].map((a) => a.textContent)).toContain('Motor Vehicle Use Maps, Inyo National Forest');
  expect(panel.querySelector('#view-overview footer')!.textContent).toMatch(/The local office has the final word: Inyo National Forest, Mt\. Whitney Ranger District\.$/);
});

test('"Show nearest land that may be open" appears only with somewhere to show, and explains the dashed line', () => {
  const onShowNearest = vi.fn();
  const panel = overview({ status: 'no', nearestOpen: near(2, 'E') }, onShowNearest);
  const button = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show nearest land that may be open')!;
  button.click();
  expect(onShowNearest).toHaveBeenCalledOnce();
  expect(button.parentElement!.textContent).toContain('The dashed line on the map runs straight to it.');
  expect(render({}).textContent).not.toContain('Show nearest');
});

test('military land warns when the direct line to open land crosses a range', () => {
  const t = render({ agency: null, status: null, military: { name: 'Fort Test' }, nearestBlm: near(4, 'W', true), nearestOpen: near(4, 'W', true) }).textContent!;
  expect(t).toContain('The direct line to the nearest BLM land crosses a closed military range.');
  expect(t).not.toContain('No local rules');
});

test('a saved spot adds its name, lists and note, and a link to the saved place', () => {
  const spot = { name: 'My place', lists: ['Want to go'], note: 'Shady', lngLat: [-118, 36] as [number, number], url: 'https://maps.example/place', found: 'pin' as const };
  const panel = renderInfo(base, spot.lngLat, { onShowNearest: () => {} }, spot);
  expect(panel.querySelector('.spot')!.textContent).toBe('My placeWant to goShadyOpen the saved place in Google Maps');
  expect(panel.querySelector('.spot a')!.getAttribute('href')).toBe(spot.url);
});

test('lists the nearest water, dump station and gas', () => {
  const panel = renderInfo(base, [-118, 36], { onShowNearest: () => {} }, undefined, [{ label: 'water', what: 'drinking water tap', miles: 4.2, bearing: 'NE' }, { label: 'dump station', what: '', miles: 21, bearing: 'S' }]);
  expect([...panel.querySelectorAll('#view-overview .row')].map((p) => p.textContent)).toEqual(['Water drinking water tap 4.2 mi NE', 'Dump station 21 mi S']);
});

const heading = (node: Element) => node.querySelector('h3')?.textContent ?? node.className ?? node.tagName;
const live = () => { const [glance, full] = ['Tonight and tomorrow', 'Weather and elevation'].map((text) => { const s = document.createElement('section'); s.innerHTML = `<h3>${text}</h3>`; return s; }); return { glance, full }; };

test('the blocks come in order: the answer with its buttons, my spot, the tabs; then the rule, the rules, weather, nearby, small print with the office', () => {
  const spot = { name: 'My place', lists: [], note: '', lngLat: [-118, 36] as [number, number], url: 'https://x', found: 'pin' as const };
  const panel = renderInfo(base, spot.lngLat, { onShowNearest: () => {} }, spot, [{ label: 'gas', what: '', miles: 1, bearing: 'N' }], live());
  expect([...panel.children].slice(0, 4).map(heading)).toEqual(['answer blm open', 'My place', 'tabs', 'Rules here']);
  expect([...panel.querySelector('.answer')!.children].map((c) => c.className || c.tagName)).toEqual(['label', 'H2', 'land blm open swatch', 'where', 'actions']);
  expect(panel.querySelector('.label')!.textContent).toBe('Can I camp here? 36.00000, -118.00000');
  expect([...panel.querySelector('#view-overview')!.children].map((c) => c.querySelector('h3')?.textContent ?? (c.className || c.tagName))).toEqual(['lead', 'Rules here', 'Tonight and tomorrow', 'Nearby', 'FOOTER']);
});

test('tabs: one is shown, the arrow keys, Home and End move, and each says whether it is chosen', () => {
  const panel = renderInfo(base, [-118, 36], { onShowNearest: () => {} }, undefined, [], live());
  document.body.replaceChildren(panel);
  const tabs = [...panel.querySelectorAll<HTMLElement>('[role=tab]')];
  const state = () => [tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent), [...panel.querySelectorAll<HTMLElement>('[role=tabpanel]')].filter((p) => !p.hidden).map((p) => p.id), tabs.filter((t) => t.tabIndex === 0).length];
  const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  expect(state()).toEqual([['Overview'], ['view-overview'], 1]);
  tabs[0].focus();
  press('ArrowRight');
  expect(state()).toEqual([['Rules'], ['view-rules'], 1]);
  expect(document.activeElement).toBe(tabs[1]);
  press('End'); expect(state()[0]).toEqual(['Nearby']);
  press('ArrowRight'); expect(state()[0]).toEqual(['Overview']);
  press('ArrowLeft'); expect(state()[0]).toEqual(['Nearby']);
  press('Home'); expect(state()[0]).toEqual(['Overview']);
  tabs[2].click(); expect(state()).toEqual([['Weather'], ['view-weather'], 1]);
  for (const [i, tab] of tabs.entries()) expect(panel.querySelector(`#${tab.getAttribute('aria-controls')}`)!.getAttribute('aria-labelledby')).toBe(tabs[i].id);
});

test('the Rules tab lists every rule unfolded, the office, and the way to the statewide rules', () => {
  const rule = (name: string, status: 'open' | 'check' | 'no'): Restriction => ({ kind: 'acec', name, status, note: `Rule ${name}` });
  const onAllRules = vi.fn();
  const view = renderInfo({ ...base, status: 'no', restrictions: [rule('A', 'open'), rule('B', 'check'), rule('C', 'no')] }, [-118, 36], { onShowNearest: () => {}, onAllRules }).querySelector('#view-rules')!;
  expect([...view.querySelectorAll<HTMLElement>('li')].filter((li) => !li.hidden)).toHaveLength(3);
  expect(view.textContent).toContain('Rule C'); // also the one already under the answer
  expect(view.querySelector(`a[href="${office.url}"]`)).toBeTruthy();
  [...view.querySelectorAll('button')].at(-1)!.click();
  expect(onAllRules).toHaveBeenCalledOnce();
});

test('miles: one decimal under ten, none above, and never zero', () => {
  expect([0.02, 0.6, 3.24, 9.96, 12.4].map(formatMiles)).toEqual(['less than 0.1', '0.6', '3.2', '10', '12']);
});

test('"rules not confirmed" is not passed off as the rule: the answer keeps a real one and adds the doubt on its own line', () => {
  const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
  expect(answer({ restrictions: [vague] })).toMatchObject({ rule: 'Stay up to 14 days in any 28, unless posted otherwise.', doubted: true });
  expect([...render({ restrictions: [vague] }).querySelectorAll('.lead .caution')].map((p) => p.textContent)).toEqual(['Nobody has confirmed the camping rules here. Look them up before camping: Test Field Office.']);
  expect(answer({ status: 'check', restrictions: [vague, acec] }).cautions).toEqual(['An area here has rules of its own that are not confirmed. Ask the field office before you rely on this.']);
  expect(render({}).querySelector('.caution')).toBeNull();
});

test('the rule printed under the answer is not printed again in the list below', () => {
  const panel = overview({ status: 'check', restrictions: [acec, { kind: 'srma', name: 'Other', status: 'open', note: 'Another rule.' }] });
  expect(panel.textContent!.split('Designated sites only.')).toHaveLength(2);
  expect(panel.textContent).toContain('Another rule.');
  expect(panel.querySelector('section li')!.textContent).toBe('Test ACEC Check first Area of Critical Environmental Concern BLM page for Test ACEC');
});

test.each<[number[], string]>([
  [[42, 30, 12, 0], '42 routes: 30 sport, 12 trad'],
  [[1, 0, 0, 1], '1 boulder problem'],
  [[51, 0, 0, 51], '51 boulder problems'],
  [[20, 20, 0, 0], '20 sport routes'],
  [[1, 0, 1, 0], '1 trad route'],
  [[52, 0, 5, 47], '52 routes: 5 trad, 47 boulder problems'],
  [[20, 12, 8, 1], '20 routes: 12 sport, 8 trad, 1 boulder problem'],
  [[7, 0, 0, 0], '7 routes'], // OpenBeta has no kinds for them
  [[1, 0, 0, 0], '1 route'],
])('a crag with %j (routes, sport, trad, boulder problems) reads "%s"', ([routes, sport, trad, boulders], text) =>
  expect(cragLines([-118, 36, 'A', 'B', routes, 1, sport, trad, boulders, '', 'id']).routes).toBe(text));

test('a crag leads the panel: its name and area, routes, grades, OpenBeta, and that being on the map is no permission to climb', () => {
  const crag: Crag = [-118.109, 36.6066, 'Shark\'s Fin', 'Alabama Hills', 42, 0, 30, 12, 0, '5.6 to 5.11c', 'abc-123'];
  const panel = renderInfo(base, [-118.109, 36.6066], { onShowNearest() {} }, undefined, [], undefined, [crag]);
  const section = panel.querySelector('section.crag')!;
  expect(section.querySelector('h3')!.textContent).toBe('Shark\'s Fin');
  expect([...section.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Alabama Hills', '42 routes: 30 sport, 12 trad · 5.6 to 5.11c', 'About this crag on OpenBeta', 'Being on this map does not mean climbing is allowed. Closures and access rules are not shown.']);
  expect(section.querySelector('a')!.href).toBe('https://openbeta.io/area/abc-123');
  expect(panel.querySelector('.answer h2')!.textContent).toBe('Open to camping'); // the answer is still about camping
  expect(render({}).querySelector('section.crag')).toBeNull();
});

test('a crag with no area or grades on record leaves those out', () => {
  const section = renderInfo(base, [-118, 36], { onShowNearest() {} }, undefined, [], undefined, [[-118, 36, 'Lone Rock', '', 3, null, 0, 0, 3, '', 'x']]).querySelector('section.crag')!;
  expect([...section.querySelectorAll('p')].map((p) => p.textContent).slice(0, 2)).toEqual(['3 boulder problems', 'About this crag on OpenBeta']);
});

test('several crags on one point: the panel names the place and lists every one of them, the first six at once', () => {
  const here = (n: number, where = 'Williamson Rock'): Crag => [-117.9, 34.3, `Wall ${n}`, where, 10 - n, 0.4, 10 - n, 0, 0, '5.9 to 5.11a', `id-${n}`];
  const crags = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => here(n, n === 8 ? 'The Pyramid' : undefined));
  const section = renderInfo(base, [-117.9, 34.3], { onShowNearest() {} }, undefined, [], undefined, crags).querySelector('section.crag')!;
  expect(section.querySelector('h3')!.textContent).toBe('Williamson Rock');
  expect(section.querySelector('p')!.textContent).toBe('8 crags on this point · 44 routes');
  const items = [...section.querySelectorAll('li')];
  expect(items.map((li) => li.hidden)).toEqual([false, false, false, false, false, false, true, true]);
  expect(items[0].textContent).toBe('Wall 1 9 sport routes · 5.9 to 5.11a');
  expect(items[7].textContent).toBe('Wall 8 The Pyramid · 2 sport routes · 5.9 to 5.11a'); // in another area than the place is named for
  expect(items[0].querySelector('a')!.href).toBe('https://openbeta.io/area/id-1');
  const more = section.querySelector('button')!;
  expect([more.textContent, more.getAttribute('aria-expanded')]).toEqual(['Show all 8 crags', 'false']);
  more.click();
  expect(items.every((li) => !li.hidden)).toBe(true);
  expect([more.textContent, more.getAttribute('aria-expanded')]).toEqual(['Show fewer', 'true']);
  expect(section.textContent).toContain('Being on this map does not mean climbing is allowed.');
  // Six or fewer: all at once, and nothing to unfold.
  expect(renderInfo(base, [-117.9, 34.3], { onShowNearest() {} }, undefined, [], undefined, crags.slice(0, 2)).querySelector('section.crag button')).toBeNull();
});

test('land this map knows nothing about is never called "not public": a state park, a wildlife area or city land may well be', () => {
  const other = { agency: null, status: null };
  expect(answer(other).title).not.toMatch(/not public/i);
  expect(answer(other).rule).toBe('It may be state, local or other public land, tribal land or private land. This map cannot say whether you may camp here.');
  expect(flagFor({ ...base, ...other })).toBe('Not covered');
});

// Truckee South sent people to "Open land 0.3 mi W", which itself answers "Closures not mapped". The pointer has not looked at the rules there, so it promises nothing.
test.each<[string, Partial<PointReport>]>([
  ['forest land', { agency: 'USFS', forest, status: 'no', nearestOpen: near(0.3, 'W', false, 'USFS') }],
  ['BLM land', { status: 'walk-in', nearestOpen: near(2, 'E') }],
  ['land across a range', { agency: null, status: null, military: { name: 'Fort Test' }, nearestBlm: near(3, 'W'), nearestOpen: near(4, 'W', true) }],
])('the way to the nearest %s never calls it open', (_, report) => {
  const words = render(report).textContent!;
  expect(words).toContain('Nearest land that may be open: ');
  expect(words).not.toMatch(/open land/i);
});

const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
// King Range (audit point C03): the note has a rule for one part, and only a doubt for the rest.
const elsewhere: Restriction = { kind: 'nlcs', name: 'King Range National Conservation Area', status: 'open', note: 'An overnight permit is required all year in the King Range Wilderness part. Special rules may apply elsewhere.' };
const unasked: Restriction = { kind: 'override', name: 'Fremont-Winema National Forest', status: 'open', note: 'Stay limit and local rules not confirmed. Ask the ranger station.' };

// Audit A-4: green land that nobody can vouch for must not sound sure.
test.each<[string, Partial<PointReport>, string]>([
  ['a BLM area nobody has checked', { restrictions: [vague] }, 'Rules not checked'],
  ['the same beside a rule that was checked', { restrictions: [acec, vague].map((r) => ({ ...r, status: 'open' as const })) }, 'Rules not checked'],
  ['an area whose note only knows the rule of another part', { restrictions: [elsewhere] }, 'Rules not checked'],
  ['a forest nobody has checked', { agency: 'USFS', forest, restrictions: [unasked] }, 'Rules not checked'],
  ['a district with closures the map cannot draw', { agency: 'USFS', forest: { ...forest, unmapped: true } }, 'Closures not mapped'],
  ['both: a closure is known, so that comes first', { agency: 'USFS', forest: { ...forest, unmapped: true }, restrictions: [unasked] }, 'Closures not mapped'],
])('%s never answers "Open to camping", in the panel, on the pin or aloud', (_, report, title) => {
  expect(answer(report).title).toBe(title);
  expect(render(report).querySelector('.answer h2')!.textContent).toBe(title);
  expect(flagFor({ ...base, ...report })).toBe(title);
  expect(spoken(answer(report))).toMatch(new RegExp(`^${title}\\. `));
  expect(answer(report).swatch).toMatch(/ open$/); // the words change, not the colour
});

test('a BLM area with a closed strip the map does not draw says so, with the rule under it, and sends you to the field office', () => {
  const river: Restriction = { kind: 'srma', name: 'Test River', status: 'open', note: 'No camping on the south bank. That strip is not drawn on this map.', unmapped: true };
  const report = { restrictions: [vague, river] };
  expect(answer(report)).toMatchObject({ title: 'Closures not mapped', rule: river.note });
  expect(answer({ restrictions: [river] }).cautions).toEqual(['Some closed areas here are not on this map. Ask the field office before camping.']);
  expect(flagFor({ ...base, ...report })).toBe('Closures not mapped');
  expect(answer({ status: 'walk-in', restrictions: [{ ...river, status: 'walk-in' }] }).title).toBe('Walk-in only');
});

test('the answer says how old its land data is, wherever it has an answer', () => {
  const footer = (report: Partial<PointReport>, landDate?: string) => renderInfo({ ...base, ...report }, [-118, 36], { onShowNearest: () => {}, landDate }).querySelector('#view-overview footer')!.textContent!;
  for (const report of [{}, { restrictions: [vague] }, { agency: 'USFS' as const, status: 'no' as const, forest }, { agency: null, status: null }]) {
    expect(footer(report, '2026-12-11T12:00:00.000Z')).toMatch(/^Land data from December 11, 2026\. A planning aid/);
  }
  expect(footer({}, undefined)).toMatch(/^A planning aid/); // no date on record: nothing made up
});

test('land that was checked still answers "Open to camping", and stricter land keeps its own answer', () => {
  expect([answer({}).title, flagFor(base)]).toEqual(['Open to camping', 'Open']);
  for (const [status, title, flag] of [['walk-in', 'Walk-in only', 'Walk-in'], ['check', 'Check first', 'Check first'], ['no', 'No camping', 'No camping']] as const) {
    const report = { ...base, agency: 'USFS' as const, status, forest: { ...forest, unmapped: true }, restrictions: [unasked] };
    expect([answerFor(report).title, flagFor(report)]).toEqual([title, flag]);
  }
});

test('what a screen reader hears carries the same doubts as the panel shows, the doubt before any rule', () => {
  expect(spoken(answer({}))).toBe('Open to camping. BLM land, Test Field Office. Stay up to 14 days in any 28, unless posted otherwise.');
  expect(spoken(answer({ restrictions: [vague] }))).toBe('Rules not checked. BLM land, Soda Mountains. Nobody has confirmed the camping rules here. Look them up before camping. Stay up to 14 days in any 28, unless posted otherwise.');
  expect(spoken(answer({ agency: 'USFS', forest: { ...forest, unmapped: true } }))).toMatch(/^Closures not mapped\. .*Some closed areas here are not on this map\. Check the forest's orders before camping\. Camp at least 150 feet/);
  expect(spoken(answer({ agency: null, status: null, fieldOffice: null }))).toBe('Outside Nevada. This map only covers Nevada.');
});

test('the first lines say what each carrier reports here, the Nearby tab has it in full, and without the file neither does', () => {
  const at = (...reach: number[]) => renderInfo(base, [-118, 36], { onShowNearest() {}, cell: { at: () => reach.map((r, i) => ({ carrier: ['Verizon', 'AT&T', 'T-Mobile'][i], reach: r })) } as any });
  expect(at(2, 1, 0).querySelector('.lead .signal')!.textContent).toBe('Cell signal reported: Verizon yes, AT&T outdoors only, T-Mobile none');
  expect(at(0, 0, 0).querySelector('.lead .signal')!.textContent).toBe('Cell signal reported: none from any carrier');
  expect([...at(2, 1, 0).querySelectorAll('#view-nearby .carrier')].map((p) => p.lastChild!.textContent)).toEqual(['Outdoors and in a car', 'Outdoors only', 'None reported']);
  expect(render({}).querySelector('.signal, .carrier')).toBeNull();
});
