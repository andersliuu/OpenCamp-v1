import { booleanPointInPolygon } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { applyOverrides, restrictionFor, type Override, type RestrictionFeature } from '../pipeline/process.ts';
import { answerFor } from '../src/ui/infoPanel.ts';

// The rules as they are in rules/overrides.json, applied to an area named as BLM's own layer names it.
const overrides: Override[] = JSON.parse(readFileSync('rules/overrides.json', 'utf8'));
const square = { type: 'Polygon' as const, coordinates: [[[-116.6, 34], [-116.5, 34], [-116.5, 34.1], [-116.6, 34.1], [-116.6, 34]]] };

function ruleFor(source: string, props: Record<string, unknown>) {
  const area: RestrictionFeature = { type: 'Feature', geometry: square, properties: { source, ...restrictionFor(source, props)! } };
  const mine = overrides.filter(({ match }) => match.source === source && match.name === area.properties.name);
  return applyOverrides([area], [], mine)[0].properties;
}

const drawn: Feature<Polygon | MultiPolygon, { name: string; status: string; note: string; sourceUrl: string }>[] = JSON.parse(readFileSync('rules/areas.geojson', 'utf8')).features;
const drawnAt = (p: [number, number]) => drawn.filter((f) => booleanPointInPolygon(p, f)).map((f) => f.properties);

test('the Las Vegas Valley is closed to camping, and Mount Charleston to its west is not in that block', () => {
  // 63 FR 9851 (February 26, 1998), traced from BLM's own map of it (2024).
  expect(drawnAt([-115.14, 36.17])).toMatchObject([{ status: 'no', name: 'Las Vegas Valley camping closure' }]);
  expect(drawnAt([-115.72, 36.27])).toEqual([]);
  expect(drawnAt([-115.08, 35.9])).toMatchObject([{ status: 'no' }]); // Sloan Canyon
  expect(drawnAt([-115.2, 35.93])).toMatchObject([{ status: 'no' }]); // the corner by Interstate 15
  // Road signs, mile markers and park borders are printed over the closure on BLM's map. It goes on under them.
  for (const under of [[-115.40826, 36.30153], [-115.413, 36.2987], [-115.33729, 36.35024], [-115.34221, 36.38091], [-115.06988, 35.94301]] as [number, number][]) expect(drawnAt(under)).toMatchObject([{ status: 'no' }]);
  // The notice itself: west to the edge of Red Rock Canyon, north to Lee Canyon Road. So the strip beside US 95 is closed up to there, and no farther.
  for (const strip of [[-115.42446, 36.42568], [-115.445, 36.455], [-115.468, 36.4745]] as [number, number][]) expect(drawnAt(strip)).toMatchObject([{ status: 'no', name: 'Las Vegas Valley camping closure' }]);
  expect(drawnAt([-115.5, 36.497])).toEqual([]);
  for (const open of [[-115.28, 35.95], [-115.27, 35.8], [-114.75, 36.3], [-114.85, 35.7]] as [number, number][]) expect(drawnAt(open)).toEqual([]);
});

test('Red Rock Canyon is closed in every part, in a red of its own', () => {
  for (const p of [[-115.4483, 36.1508], [-115.5, 36.4], [-115.39, 35.99]] as [number, number][]) expect(drawnAt(p)).toMatchObject([{ status: 'no', nca: true }]);
});

test('the Mahogany Fire burn area allows no dispersed camping; the forest around Mountain Springs is not in it', () => {
  expect(drawnAt([-115.585, 36.34])).toMatchObject([{ status: 'no', agency: 'USFS', name: 'Mahogany Fire burn area' }]);
  for (const p of [[-115.49377, 36.00829], [-115.50512, 36.02511], [-115.57, 36.05]] as [number, number][]) expect(drawnAt(p)).toEqual([]);
});

test('Sand Mountain: only the designated area, and nothing within 3 miles of the recreation area', () => {
  // 68 FR 6749, sections 2a, 2b and 3d. The designated area is the southwest quarter of section 28, T. 17 N., R. 32 E.
  expect(drawnAt([-118.3975, 39.3035])).toMatchObject([{ status: 'check', name: 'Sand Mountain designated camping area' }]);
  expect(drawnAt([-118.385, 39.32])).toMatchObject([{ status: 'no' }]);
  expect(drawnAt([-118.45, 39.3])).toMatchObject([{ status: 'no' }]);
  expect(drawnAt([-118.2, 39.3])).toEqual([]);
});

test.each([
  ['nlcs', { NCA_NAME: 'Red Rock Canyon' }, 'no'],
  ['nlcs', { NCA_NAME: 'Sloan Canyon' }, 'no'],
  ['nlcs', { NCA_NAME: 'Black Rock Desert / High Rock Canyon' }, 'open'],
  ['acec', { ACEC_NAME: 'High Rock Canyon' }, 'check'],
  ['acec', { ACEC_NAME: 'Soldier Meadows' }, 'check'],
  ['rma', { FET_NAME: 'Water Canyon - Zone 1 Rmz', FET_SUBTYPE: 'SRMA' }, 'open'],
])('%s %j is %s', (source, props, status) => {
  expect(ruleFor(source, props)).toMatchObject({ status, sourceUrl: expect.stringMatching(/^https:/) });
});

test('an ACEC nobody has checked stays open, and says its rules are not confirmed', () => {
  expect(ruleFor('acec', { ACEC_NAME: 'No Such ACEC' })).toMatchObject({ status: 'open', note: expect.stringMatching(/not confirmed/i) });
});

/**
 * The app finds a doubt by its words, so a doubt in other words would answer "Open to camping", as the King Range did. Every note on open land
 * is therefore listed here by hand, after reading it. A new one fails until it is: does it give the rule for this place, or only say that nobody knows?
 */
const GIVES_THE_RULE = ['Basin and Range', 'Black Rock Desert / High Rock Canyon', 'Black Rock OHV Open Area', 'Water Canyon - Zone 1 Rmz', 'Humboldt-Toiyabe National Forest', 'Inyo National Forest',
  'Jean - Roach Dry Lake', 'Gold Butte', 'Gold Butte Part A', 'Gold Butte Part B', 'Gold Butte Part C', 'Whitney Pocket', 'Avi Kwa Ame', 'Piute/Eldorado', 'Las Vegas Valley', 'Muddy Mountains', 'Nelson - Eldorado', 'Spring Mountains National Recreation Area'];
const NOBODY_KNOWS = ['Walker Lake SRMA'];
const CLOSURE_NOT_DRAWN = ['Sierra Front Field Office', 'Carson Ranger District'];

test('every note on open land has been read, and answers what it knows', () => {
  const title = (note: string, unmapped?: true) => answerFor({ agency: 'BLM', status: 'open', military: null, park: null, forest: null, fieldOffice: null, campground: null, nearestBlm: null, nearestOpen: null,
    restrictions: [{ kind: 'override', name: 'A', status: 'open', note, ...(unmapped && { unmapped }) }] }).title;
  const open = [
    ...overrides.filter((o) => (o.status ?? 'open') === 'open').map(({ match, note, unmapped }) => ({ name: (match.name ?? match.fieldOffice ?? match.forest ?? match.district)!, note, unmapped })),
    ...drawn.filter((f) => f.properties.status === 'open').map((f) => f.properties as { name: string; note: string; unmapped?: true }),
  ];
  const answering = (wanted: string) => open.filter(({ note, unmapped }) => title(note, unmapped) === wanted).map(({ name }) => name).sort();
  expect(answering('Rules not checked')).toEqual([...NOBODY_KNOWS].sort());
  expect(answering('Closures not mapped')).toEqual([...CLOSURE_NOT_DRAWN].sort());
  expect(answering('Open to camping')).toEqual([...GIVES_THE_RULE].sort());
});
