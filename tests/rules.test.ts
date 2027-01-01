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
  // 63 FR 9851 (February 26, 1998): Townships 17 to 22 South, Ranges 59 to 63 East. The corners are BLM's own survey data (read 2026-12-25).
  expect(drawnAt([-115.14, 36.17])).toMatchObject([{ status: 'no', name: 'Las Vegas Valley camping closure' }]);
  expect(drawnAt([-115.69, 36.27])).toEqual([]);
  expect(drawnAt([-115.0, 35.9])).toEqual([]);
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
  ['nlcs', { NCA_NAME: 'Sloan Canyon' }, 'check'],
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
const GIVES_THE_RULE = ['Basin and Range', 'Black Rock Desert / High Rock Canyon', 'Black Rock OHV Open Area', 'Water Canyon - Zone 1 Rmz', 'Humboldt-Toiyabe National Forest', 'Inyo National Forest'];
const NOBODY_KNOWS = ['Gold Butte', 'Walker Lake SRMA'];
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
