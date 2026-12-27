import { booleanPointInPolygon } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { applyOverrides, restrictionFor, type Override, type RestrictionFeature } from '../pipeline/process.ts';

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

test('Big Morongo Canyon is day use only, not open to camping', () => {
  // BLM's page for the preserve gives its stay limit as "Day Use" (read 2026-12-24). Without a rule it took the green of an unchecked ACEC.
  expect(ruleFor('acec', { ACEC_NAME: 'Big Morongo Canyon' })).toMatchObject({ status: 'no', note: expect.stringMatching(/day use/i), sourceUrl: 'https://www.blm.gov/visit/big-morongo-canyon-preserve' });
});

test('Cosumnes River Preserve is day use only, not open to camping', () => {
  // BLM's page: "No camping at the Preserve. Day-Use area only." (read 2026-12-25).
  expect(ruleFor('acec', { ACEC_NAME: 'Cosumnes River' })).toMatchObject({ status: 'no', note: expect.stringMatching(/no camping/i), sourceUrl: 'https://www.blm.gov/visit/cosumnes-river-preserve' });
});

test("Dos Palmas Preserve is day use only, not open to camping", () => {
  expect(ruleFor("acec", { ACEC_NAME: "Dos Palmas" })).toMatchObject({ status: "no", note: expect.stringMatching(/day use/i), sourceUrl: "https://www.blm.gov/visit/dos-palmas-preserve" });
});

test('Pine Hill Preserve allows no camping', () => {
  // Supplementary rules for the Mother Lode Field Office, 75 FR 26981: "The following rules apply to the Pine Hill Preserve ACEC: Camping is not allowed." In effect until final rules are published; none found by 2026-12-25.
  expect(ruleFor('acec', { ACEC_NAME: 'Pine Hill' })).toMatchObject({ status: 'no', note: expect.stringMatching(/no camping/i), sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2010-05-13/pdf/2010-11464.pdf' });
});

test('Ione Manzanita is closed to the public, not open to camping', () => {
  // 75 FR 26981: "The Ione Manzanita ACEC is closed to all public entry, unless written permission from the BLM has been obtained".
  expect(ruleFor('acec', { ACEC_NAME: 'Ione Manzanita' })).toMatchObject({ status: 'no', note: expect.stringMatching(/closed to the public/i), sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2010-05-13/pdf/2010-11464.pdf' });
});

test('Mill Creek in the King Range is day use only, not open to camping', () => {
  // 71 FR 29974, "Mill Creek ACEC Only": "The area is open to day-use only ... Camping is not permitted." In effect until final rules are published; none found by 2026-12-25.
  expect(ruleFor('acec', { ACEC_NAME: 'Mill Creek' })).toMatchObject({ status: 'no', note: expect.stringMatching(/day use only/i), sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2006-05-24/pdf/E6-7404.pdf' });
});

test('Kanaka Valley allows no camping', () => {
  // 79 FR 65985: 695 acres of BLM land "known as Kanaka Valley", rule 3: "Camping is prohibited."
  expect(drawnAt([-121.032257, 38.740742])).toMatchObject([{ status: 'no', sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2014-11-06/pdf/2014-26410.pdf' }]);
  expect(drawnAt([-121.05, 38.74])).toEqual([]);
});

test('The East Mesa No Camping Zone allows no camping', () => {
  // 69 FR 19221: "No person may camp on the public lands within the 'No Camping Zone' of the East Mesa Flat-tailed Horned Lizard Management Area", with its sections. It gives no end date.
  expect(drawnAt([-114.985134, 32.728829])).toMatchObject([{ status: 'no', sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2004-04-12/pdf/04-8145.pdf' }]);
  expect(drawnAt([-115.1, 32.85])).toEqual([]);
});

test('The Tumco townsite is day use only, not open to camping', () => {
  // 60 FR 27775: "closed to camping and vehicular traffic", until revoked. BLM's Imperial Sand Dunes brochure of December 2020 still says so.
  expect(drawnAt([-114.82253, 32.888])).toMatchObject([{ status: 'no', sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-1995-05-25/pdf/95-12862.pdf' }]);
  expect(drawnAt([-114.8, 32.9])).toEqual([]);
});

test('BLM land on the Middle Fork Cosumnes River allows no camping', () => {
  // 60 FR 46856: "No person shall camp overnight", in two named sections, until rescinded or modified; no later rule found by 2026-12-25.
  expect(drawnAt([-120.697693, 38.618498])).toMatchObject([{ status: 'no', sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-1995-09-08/pdf/95-22323.pdf' }]);
  expect(drawnAt([-120.75, 38.62])).toEqual([]);
});

test('Truckee South, Tahoe National Forest, allows no camping, and its note has the trail exception', () => {
  // Order 17-25-05 (July 1, 2025 to June 30, 2028), Appendix A: Tahoe National Forest land south of Highway 80 and east of Highway 89. Camping only in campgrounds and designated sites, or within 300 feet of the two trails.
  expect(drawnAt([-120.19006, 39.18919])).toMatchObject([{ name: 'Truckee South', agency: 'USFS', status: 'no', expires: '2028-06-30', note: expect.stringMatching(/^No camping.*campgrounds and designated sites.*within 300 feet of the Pacific Crest and Tahoe Rim trails/) }]);
  expect(drawnAt([-120.162, 39.3795])).toEqual([]); // Prosser, north of Interstate 80
  expect(drawnAt([-120.23, 39.25])).toEqual([]); // west of Highway 89
  expect(drawnAt([-120.18832, 39.1892])).toEqual([]); // the Lake Tahoe Basin has an order of its own
  // The rest of the district's closed areas are still not drawn, so it keeps its warning.
  expect(overrides.find(({ match }) => match.district === 'Truckee Ranger District')).toMatchObject({ unmapped: true, note: expect.stringMatching(/only Truckee South is drawn/i) });
});

test('Eastern San Diego County: McCain Valley, where only designated campsites are allowed, is not drawn, so the area does not answer "Open to camping"', () => {
  // BLM's Cottonwood Campground page: "Except for backpacking, all camping in McCain Valley must be in a designated campsite." (read 2026-12-26). No boundary was found for the valley.
  expect(drawnAt([-116.265, 32.725])).toEqual([expect.objectContaining({ name: 'Eastern San Diego County', status: 'open', unmapped: true, note: expect.stringMatching(/In McCain Valley, camp only in designated campsites\./) })]);
});

test('Along the South Fork American River you need a designated site and a permit', () => {
  // BLM's page: "Dispersed camping of any type is not permitted along the South Fork of the American River" (read 2026-12-25); 75 FR 26981 says the same. Amber like Alabama Hills, the other area with designated sites and a permit.
  expect(ruleFor('rma', { RMA_Name: 'South Fork American River', RMA_DSG: 'SRMA' })).toMatchObject({ status: 'check', note: expect.stringMatching(/designated site.*permit/i), sourceUrl: 'https://www.blm.gov/visit/south-fork-american-river' });
});

test('Merced River: the note has the rule for the south side, and closures that are not drawn keep the area from answering "Open to camping"', () => {
  // 75 FR 26981: "Camping is not allowed on the south side of the Merced River (within one quarter mile of each side of the river), unless written permission from the BLM has been obtained." In effect until final rules are published; none found by 2026-12-26.
  // BLM's business plan for the river, February 2023, page 27: "Dispersed camping is not allowed anywhere throughout the Merced River Canyon from Yosemite, the USFS, and BLM."
  expect(ruleFor('rma', { RMA_Name: 'Merced River', RMA_DSG: 'SRMA' })).toMatchObject({ status: 'open', unmapped: true, note: expect.stringMatching(/^No camping on the south side of the Merced River within a quarter mile.*written permission.*not allowed anywhere in the river canyon.*drawn/), sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2010-05-13/pdf/2010-11464.pdf' });
});

test('Camping at Swasey Drive needs a permit', () => {
  // 71 FR 20725: "Camping is allowed by BLM special recreation permit issued only by the Redding Field Office Manager". Amber like the other areas that need a permit.
  expect(ruleFor('acec', { ACEC_NAME: 'Swasey Drive' })).toMatchObject({ status: 'check', note: expect.stringMatching(/permit/i), sourceUrl: 'https://www.govinfo.gov/content/pkg/FR-2006-04-21/pdf/E6-5991.pdf' });
});

test('an ACEC nobody has checked stays open, and says its rules are not confirmed', () => {
  expect(ruleFor('acec', { ACEC_NAME: 'No Such ACEC' })).toMatchObject({ status: 'open', note: expect.stringMatching(/not confirmed/i) });
});
