import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { cragMarks, type Crag } from '../src/geo/crags.ts';
import { LandIndex } from '../src/geo/landIndex.ts';
import { unpack } from '../src/geo/packed.ts';
import { answerFor } from '../src/ui/infoPanel.ts';

// Every point was checked against BLM's live service on 2026-12-10.
const FILE = 'public/data/index.json';
const index = existsSync(FILE) ? new LandIndex(unpack(JSON.parse(readFileSync(FILE, 'utf8')))) : null;

test.skipIf(!index).each<[string, [number, number], string | null, RegExp]>([
  ['Trona Pinnacles', [-117.373, 35.612], 'open', /Ridgecrest/],
  ['Alabama Hills', [-118.125, 36.606], 'check', /Bishop/],
  ['Imperial Dam, run from Arizona', [-114.495, 32.905], 'check', /Yuma/],
  ['Yosemite Valley', [-119.59, 37.74], null, /Mother Lode/],
  ['downtown Los Angeles', [-118.2437, 34.0522], null, /Palm Springs/],
])('%s', (_, point, status, office) => {
  const r = index!.report(point);
  expect(r.agency).toBe(status === null ? null : 'BLM');
  expect(r.status).toBe(status);
  expect(r.fieldOffice!.name).toMatch(office);
});

test.skipIf(!index).each<[[number, number], [number, number]]>([
  [[-116.48445, 35.01432], [-116.48225, 35.01432]],
  [[-117.7033, 35.28025], [-117.7011, 35.28025]],
  [[-117.4903, 34.65315], [-117.4881, 34.65315]],
])('checkerboard square edge: %j is 100 m inside, %j is 100 m outside', (inside, outside) => {
  expect(index!.report(inside).agency).toBe('BLM');
  expect(index!.report(outside).agency).toBeNull();
});

test.skipIf(!index)('inside China Lake: closed military land, with the way to BLM land crossing it', () => {
  const r = index!.report([-117.65, 35.85]);
  expect(r).toMatchObject({ agency: null, status: null, restrictions: [], military: { name: 'Naval Air Weapons Station China Lake' } });
  expect(r.nearestBlm).toMatchObject({ crossesMilitary: true });
  expect(r.nearestBlm!.miles).toBeGreaterThan(1);
  expect(r.nearestOpen).toMatchObject({ crossesMilitary: true });
  expect(index!.report([-117.4, 35.45]).military!.name).toBe('Naval Air Weapons Station China Lake'); // the south range
});

test.skipIf(!index).each<[string, [number, number]]>([
  ['Lake Success', [-118.911, 36.08]], ['Lake Kaweah', [-118.978, 36.405]], ['New Hogan Lake', [-120.81, 38.16]], ['Ridgecrest', [-117.67, 35.622]],
])('%s is not military land', (_, point) => expect(index!.report(point).military).toBeNull());

test.skipIf(!index).each<[string | undefined, [number, number]]>([
  ['Yosemite National Park', [-119.59, 37.74]], ['Death Valley National Park', [-116.87, 36.46]], ['Mojave National Preserve', [-115.65, 35.02]],
  ['Sequoia National Park', [-118.75, 36.56]], ['Kings Canyon National Park', [-118.58, 36.8]], ['Muir Woods National Monument', [-122.577, 37.895]], [undefined, [-117.373, 35.612]],
])('park: %s at %j', (name, point) => expect(index!.report(point).park?.name).toBe(name));

test.skipIf(!index).each<[string, [number, number], string, RegExp]>([
  ['Quaking Aspen Campground', [-118.5475, 36.1208], 'no', /Sequoia/],
  ['Golden Trout Wilderness', [-118.35, 36.3], 'walk-in', /Inyo|Sequoia/],
  ['Lake Tahoe Basin', [-119.97, 38.83], 'no', /Tahoe Basin/],
  ['the ranger station lot in Lone Pine', [-118.061, 36.6041], 'check', /Inyo/],
  ['Mammoth Lakes basin, an Inyo restriction area', [-119.0, 37.6], 'no', /Inyo/],
])('forest: %s', (_, point, status, forest) => {
  expect(index!.report(point)).toMatchObject({ agency: 'USFS', status, forest: { forest: expect.stringMatching(forest) } });
});

test.skipIf(!index)('Forest Service campgrounds answer as campgrounds; the trailheads and picnic areas away from them do not', () => {
  expect(index!.report([-118.5475, 36.1208]).camp).toMatch(/^Quaking Aspen/);
  expect(index!.report([-119.0, 37.6]).camp ?? null).toBeNull(); // Mammoth Lakes basin, between them
});

// Places from my own saved spots, checked against the Forest Service's live ownership map. Kept out of git with the rest of my-places/.
const CHECKS = 'my-places/forest-checks.json';
const checks: [[number, number], string][] = existsSync(CHECKS) ? JSON.parse(readFileSync(CHECKS, 'utf8')) : [];
test.skipIf(!index || !checks.length)('three of my own spots are National Forest', () => {
  expect(checks).toHaveLength(3);
  for (const [point, forest] of checks) expect(index!.report(point)).toMatchObject({ agency: 'USFS', forest: { forest } });
});

// Climbing crags, from OpenBeta on 2026-12-24. Their distances are measured on the land above, so they are checked against it.
const CRAGS = 'public/data/crags.json';
const crags: [number, number, string, string, number, number | null, ...unknown[]][] | null = existsSync(CRAGS) ? JSON.parse(readFileSync(CRAGS, 'utf8')).crags : null;

test.skipIf(!crags || !index)('crags: thousands of them, all in California, the largest first, each as far from open land as the land says', () => {
  expect(crags!.length).toBeGreaterThan(1000);
  for (const [lng, lat, name, , routes] of crags!) expect(lng < -114 && lng > -124.5 && lat > 32.5 && lat < 42.1 && !!name && routes > 0, name).toBe(true);
  expect(crags!.map((crag) => crag[4])).toEqual(crags!.map((crag) => crag[4]).sort((a, b) => b - a));
  for (const crag of crags!.filter((_, i) => i % 97 === 0)) expect(crag[5], crag[2]).toBeCloseTo(index!.milesToOpen([crag[0], crag[1]])!, 1);
});

test.skipIf(!crags).each<[string, string, 'at' | 'drive']>([
  ['Birthday Boulders', 'Buttermilks Main', 'at'], // on open National Forest land
  ['Sports Challenge Rock - West Face', 'Sports Challenge Rock', 'drive'], // in Joshua Tree National Park: open BLM land is about 9 miles north
])('%s (%s): open land is %s the crag', (name, where, how) => {
  const crag = crags!.find((c) => c[2] === name && c[3] === where)!;
  expect(crag, 'not in the file').toBeTruthy();
  if (how === 'at') expect(crag[5]).toBeLessThanOrEqual(2);
  else { expect(crag[5]).toBeGreaterThan(2); expect(crag[5]).toBeLessThanOrEqual(15); }
});

test.skipIf(!crags)('crags on one point are one mark: Suicide Rock\'s walls, with all their routes', () => {
  const marks = cragMarks(crags as Crag[]);
  expect(marks.length).toBeLessThan(crags!.length);
  expect(marks.reduce((sum, mark) => sum + mark.n, 0)).toBe(crags!.length); // none lost, none twice
  const suicide = marks.find((mark) => mark.name === 'Suicide Rock' && mark.n > 1)!;
  expect(suicide.n).toBeGreaterThan(5);
  expect(suicide.routes).toBeGreaterThan(50);
});

// Places where nobody could confirm that camping is allowed, or where an order forbids it.
test.skipIf(!index).each<[string, [number, number], string]>([
  ['Truckee South', [-120.19006, 39.18919], 'No camping'],
  ["BLM's Merced River area", [-119.9945, 37.6005], 'Closures not mapped'],
  ['Eastern San Diego County', [-116.265, 32.725], 'Closures not mapped'],
  ['the King Range outside the wilderness', [-124.02258, 40.0583], 'Rules not checked'],
  ['Desert Tortoise Research Natural Area', [-117.8557, 35.29339], 'Check first'],
  ['Fish Slough', [-118.45168, 37.53351], 'Rules not checked'],
  ['Bodie Bowl', [-119.03219, 38.21724], 'Rules not checked'],
  ['Prosser Creek Reservoir', [-120.162, 39.3795], 'Closures not mapped'],
  ['Lake Almanor west shore', [-121.202, 40.233], 'Closures not mapped'],
  ['Hume Lake', [-118.908, 36.788], 'Closures not mapped'],
])('%s does not answer "Open to camping"', (_, point, title) => expect(answerFor(index!.report(point)).title).toBe(title));

test.skipIf(!index)('the King Range Wilderness has its permit rule, and nothing that says its rules are not confirmed', () => {
  expect(answerFor(index!.report([-123.998, 39.98]))).toMatchObject({ title: 'Check first', rule: expect.stringMatching(/an overnight permit is required/), cautions: [] });
});

test.skipIf(!index).each<[[number, number]]>([[[-120.0945, 39.2525]], [[-120.07254, 39.26129]]])(
  'the Lake Tahoe Basin keeps its border beside Truckee South: no camping at %j', (point) => expect(answerFor(index!.report(point)).title).toBe('No camping'));
