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
  expect(head({ agency: 'USFS', forest: { ...forest, unmapped: true } })).toContain('Some closures here are not on this map.');
  expect(head({ agency: 'USFS', forest })).not.toContain('Some closures');
});

test('where camping is not open, the answer says how far the nearest open land is, and whose', () => {
  expect(head({ status: 'no', nearestOpen: near(0.02, 'N') })).toContain('Nearest open land: less than 0.1 mi N (BLM)');
  expect(head({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(12.4, 'S', false, 'USFS') })).toContain('Nearest open land: 12 mi S (National Forest)');
  expect(head({})).not.toContain('Nearest');
});

test('nearby: open land, and BLM land too when it is closer than the open land', () => {
  const rows = (report: Partial<PointReport>) => [...overview(report).querySelectorAll('.row')].map((r) => r.textContent);
  expect(rows({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(12.4, 'S') })).toEqual(['Open land BLM 12 mi S', 'BLM land not all open 3.2 mi NE']);
  expect(rows({ agency: null, status: null, nearestBlm: near(3.24, 'NE'), nearestOpen: near(3.24, 'NE') })).toEqual(['Open land BLM 3.2 mi NE']);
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
  expect(head(report)).toBe('Stay limit: 14 days in a row. This order ended on March 17, 2023 and may have been renewed.');
  expect(spoken(answer(report))).toMatch(/Stay limit: 14 days in a row\. This order ended on March 17, 2023 and may have been renewed\.$/);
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

test('"Show nearest open land" appears only with somewhere to show, and explains the dashed line', () => {
  const onShowNearest = vi.fn();
  const panel = overview({ status: 'no', nearestOpen: near(2, 'E') }, onShowNearest);
  const button = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Show nearest open land')!;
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

test('land whose rules nobody has checked is never "Open to camping": not in the headline, on the pin, or by way of the statewide rule', () => {
  const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
  const unchecked = { restrictions: [vague] }, undrawn = { agency: 'USFS' as const, forest: { ...forest, unmapped: true } };
  expect(answer(unchecked)).toMatchObject({ title: 'Rules not checked', rule: '', swatch: 'land blm unsure', where: 'BLM land, Soda Mountains' });
  expect(flagFor({ ...base, ...unchecked })).toBe('Not checked');
  expect(answer(undrawn)).toMatchObject({ title: 'Closures not mapped', swatch: 'land usfs unsure' });
  expect(flagFor({ ...base, ...undrawn })).toBe('Closures not mapped');
  // Both at once: that nobody knows the rules weighs more, and both doubts are told.
  expect(answer({ ...undrawn, ...unchecked })).toMatchObject({ title: 'Rules not checked', cautions: [expect.stringContaining('Some closures here'), expect.stringContaining('Ask the ranger station')] });
  // A stricter answer is an answer: it stays, with the doubt under it.
  const strict = { status: 'check' as const, restrictions: [vague, acec] };
  expect(answer(strict)).toMatchObject({ title: 'Check first', rule: 'Designated sites only.', unconfirmed: true });
  expect(flagFor({ ...base, ...strict })).toBe('Check first');
  // And where nothing is in doubt, nothing changes.
  expect([answer({}).title, flagFor(base), answer({ agency: 'USFS', forest }).title]).toEqual(['Open to camping', 'Open', 'Open to camping']);
});

test('a note that is only unsure about the rest of its area puts nothing in doubt in the part it names, and only there', () => {
  const area: Restriction = { kind: 'nlcs', name: 'Test Range', status: 'open', note: 'A permit is required in the Test Wilderness part. Rules elsewhere not confirmed, call the field office.' };
  const part: Restriction = { kind: 'wilderness', name: 'Test Wilderness', status: 'check', note: 'Walk-in only, with a permit.' };
  const caution = [expect.stringMatching(/are not confirmed/)];
  expect(answer({ status: 'check', restrictions: [area, part] })).toMatchObject({ title: 'Check first', rule: part.note, cautions: [] });
  expect(answer({ restrictions: [area] })).toMatchObject({ title: 'Rules not checked', cautions: caution });
  expect(answer({ status: 'check', restrictions: [area, acec] })).toMatchObject({ rule: acec.note, cautions: caution });
  // Another area whose rules nobody knows still says so in the wilderness.
  expect(answer({ status: 'check', restrictions: [area, part, { ...acec, status: 'open', note: 'Rules not confirmed.' }] }).cautions).toEqual(caution);
});

test('a BLM area with a closure the map does not draw is not "Open to camping", and its rule comes before a stay limit', () => {
  const stay: Restriction = { kind: 'override', name: 'Test Field Office', status: 'open', note: 'Limited to 14 days per year in this field office.' };
  const river: Restriction = { kind: 'srma', name: 'Test River', status: 'open', note: 'No camping on the south bank. That strip is not drawn on this map.', unmapped: true };
  const report = { restrictions: [stay, river] }, caution = 'Some closures here are not on this map. Check before you go.';
  expect(answer(report)).toMatchObject({ title: 'Closures not mapped', swatch: 'land blm unsure', rule: river.note, cautions: [caution] });
  expect(flagFor({ ...base, ...report })).toBe('Closures not mapped');
  // Stricter land in it keeps its own answer, and a campground in it answers as one; both with the caution.
  expect(answer({ status: 'check', restrictions: [river, acec] })).toMatchObject({ title: 'Check first', rule: acec.note, cautions: [caution] });
  expect(answer({ ...report, camp: 'Test Camp' }).cautions).toEqual([caution]);
});

test('on unchecked land the panel leads on to land that is surely open', () => {
  const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Rules not confirmed, call the field office.' };
  expect(head({ restrictions: [vague], nearestOpen: near(3.24, 'NE') })).toContain('Nearest open land: 3.2 mi NE (BLM)');
});

test('on unchecked land the doubt comes before any rule that does hold there', () => {
  const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
  const stay: Restriction = { kind: 'override', name: 'Test Field Office', status: 'open', note: 'Limited to 14 days per year in this field office.' };
  const lines = [...render({ restrictions: [vague, stay] }).querySelectorAll('.lead .rule')].map((p) => p.textContent);
  expect(lines).toEqual(['The camping rules for this area are not confirmed. Ask the field office before you camp.', stay.note]);
});

test('"rules not confirmed" is not passed off as the rule: the doubt has its own line', () => {
  const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
  expect(answer({ restrictions: [vague] })).toMatchObject({ rule: '', unconfirmed: true });
  expect([...render({ restrictions: [vague] }).querySelectorAll('.lead .caution')].map((p) => p.textContent)).toEqual(['The camping rules for this area are not confirmed. Ask the field office before you camp.']);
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

test('what a screen reader hears carries the same doubts as the panel shows, not just "Open to camping"', () => {
  const vague: Restriction = { kind: 'acec', name: 'Soda Mountains', status: 'open', note: 'Special rules may apply here. Rules not confirmed, call the field office.' };
  expect(spoken(answer({}))).toBe('Open to camping. BLM land, Test Field Office. Stay up to 14 days in any 28, unless posted otherwise.');
  expect(spoken(answer({ restrictions: [vague] }))).toBe('Rules not checked. BLM land, Soda Mountains. The camping rules for this area are not confirmed. Ask the field office before you camp.');
  expect(spoken(answer({ agency: 'USFS', forest: { ...forest, unmapped: true } }))).toMatch(/^Closures not mapped\. .*Some closures here are not on this map\. Check before you go\.$/);
  expect(spoken(answer({ agency: null, status: null, fieldOffice: null }))).toBe('Outside Nevada. This map only covers Nevada.');
});

const reports = (...signals: ({ dbm: number; car: boolean } | null)[]) => ({ at: () => signals.map((signal, i) => ({ carrier: ['Verizon', 'AT&T', 'T-Mobile'][i], signal })) }) as any;

test('the first lines say how strong each carrier\'s signal is here, the Nearby tab has it in full, and without the file neither does', () => {
  const at = (...signals: Parameters<typeof reports>) => renderInfo(base, [-118, 36], { onShowNearest() {}, cell: reports(...signals) });
  const mixed = at({ dbm: -80, car: true }, { dbm: -110, car: false }, null);
  expect(mixed.querySelector('.lead .signal')!.textContent).toBe('Cell signal reported: Verizon strong, AT&T weak, T-Mobile none');
  expect([...mixed.querySelectorAll('#view-nearby .carrier')].map((p) => p.lastChild!.textContent)).toEqual(['Strong, in a car too (-80 dBm)', 'Weak, outdoors only (-110 dBm)', 'None reported']);
  expect(at(null, null, null).querySelector('.lead .signal')!.textContent).toBe('Cell signal reported: none from any carrier');
  expect(render({}).querySelector('.signal, .carrier')).toBeNull();
});

test('beyond the state line the panel says nothing about the signal, rather than "none"', () => {
  expect(renderInfo({ ...base, agency: null, status: null, fieldOffice: null }, [-119.81, 39.53], { onShowNearest() {}, cell: reports(null) }).querySelector('.signal, .carrier')).toBeNull();
});

test('in an established campground the answer is green and names it, with a way to look for reservations', () => {
  const own: Restriction = { kind: 'recsite', name: 'Lake Camp', status: 'no', note: 'Developed campground, not dispersed camping. The area shown is approximate.' };
  const inyo: Restriction = { kind: 'override', name: 'Inyo recreation restriction area', status: 'no', note: 'No dispersed camping here.' };
  const report = { agency: 'USFS' as const, status: 'no' as const, forest, camp: 'Lake Camp', campground: 'Lake Camp', restrictions: [own, inyo] };
  expect(answer(report)).toMatchObject({ swatch: 'land camp', title: 'Established campground', where: 'Lake Camp, Inyo National Forest' });
  expect(flagFor({ ...base, ...report })).toBe('Campground');
  const panel = render(report);
  expect(panel.textContent).not.toMatch(/No camping|not dispersed camping/);
  expect(panel.querySelector('.here')!.textContent).toContain('No dispersed camping'); // the rule about the land around it
  expect(panel.querySelector<HTMLAnchorElement>('.lead a')!.href).toBe('https://www.recreation.gov/search?q=Lake%20Camp');
  expect(panel.querySelector('.actions a')!.className).toContain('primary');
  expect(spoken(answer(report))).toMatch(/^Established campground\. Lake Camp/);
});

test("around a campground, the forest's own distance is what is said", () => {
  const ring: Restriction = { kind: 'recsite', name: 'Lake Camp', status: 'no', note: 'Developed campground, not dispersed camping. This forest allows no camping within a quarter mile of one.' };
  expect(answer({ agency: 'USFS', status: 'no', forest, restrictions: [ring] })).toMatchObject({ title: 'No camping', rule: 'Too close to this campground: the forest allows no camping within a quarter mile of one.' });
  expect(render({ agency: 'USFS', status: 'no', forest, camp: 'Lake Camp', restrictions: [ring] }).querySelector('.here')!.textContent).toContain('Outside the campground, this forest allows no camping within a quarter mile of it.');
});

test('while the map shows the cell signal, the panel has it right under the answer, and says where there is none to show', () => {
  const cell = { at: () => [{ carrier: 'Verizon', signal: { dbm: -80, car: true } }, { carrier: 'AT&T', signal: null }] } as any;
  const now = (report: Partial<PointReport>, on: object) => renderInfo({ ...base, ...report }, [-118.1, 36.6], { onShowNearest() {}, ...on }).querySelector('.answer + .cell-now')?.textContent;
  expect(now({}, { cell })).toBe('Cell signal hereVerizonStrong, in a car too (-80 dBm)AT&TNone reported');
  expect(now({ agency: null, status: null, fieldOffice: null }, { cell })).toContain('only has cell signal for Nevada');
  expect(now({}, {})).toBeUndefined();
});

test('the answer says how old its land data is, wherever it has an answer', () => {
  const footer = (report: Partial<PointReport>, landDate?: string) => renderInfo({ ...base, ...report }, [-118, 36], { onShowNearest: () => {}, landDate }).querySelector('#view-overview footer')!.textContent!;
  for (const report of [{}, { agency: 'USFS' as const, status: 'no' as const, forest }, { camp: 'Test Campground' }, { agency: null, status: null }]) {
    expect(footer(report, '2026-12-11T12:00:00.000Z')).toMatch(/^Land data from December 11, 2026\. A planning aid/);
  }
  expect(footer({}, undefined)).toMatch(/^A planning aid/); // no date on record: nothing made up
});

test('a park or refuge whose rules are known answers with them, and links to its own page', () => {
  const refuge: Partial<PointReport> = { agency: null, status: null, park: { name: 'Desert National Wildlife Refuge' }, restrictions: [{ kind: 'override', name: 'Desert National Wildlife Refuge', status: 'check', note: 'Only in turnouts.', sourceUrl: 'https://www.fws.gov/x' }] };
  expect(answer(refuge)).toMatchObject({ title: 'Check first', where: 'Desert National Wildlife Refuge', rule: 'Only in turnouts.', swatch: 'land check' });
  expect(render(refuge).querySelector('.here')!.textContent).toContain('Fish and Wildlife Service page');
});
