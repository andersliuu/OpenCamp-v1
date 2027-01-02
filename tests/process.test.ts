import { area, bbox as bboxOf } from '@turf/turf';
import { describe, expect, test } from 'vitest';
import { applyOverrides, campAreas, checkStatuses, countMismatches, developedSites, doubtfulAreas, expiredRules, forestOverrides, militaryAreas, missingAreas, officeFor, openLand, restrictionFor, smallParcels, splitOpen, zones, type RestrictionFeature } from '../pipeline/process.ts';

describe('restrictionFor', () => {
  test.each([
    ['wilderness', { NLCS_NAME: 'Owens Peak' }, { kind: 'wilderness', name: 'Owens Peak', status: 'walk-in' }],
    ['wsa', { NLCS_NAME: 'Cady' }, { kind: 'wsa', name: 'Cady', status: 'walk-in' }],
    ['acec', { ACEC_NAME: 'Fish Slough ' }, { kind: 'acec', name: 'Fish Slough', status: 'open' }],
    ['rma', { FET_NAME: 'Olancha', FET_SUBTYPE: 'SRMA' }, { kind: 'srma', name: 'Olancha', status: 'open' }],
    ['nlcs', { NCA_NAME: 'Carrizo Plain' }, { kind: 'nlcs', name: 'Carrizo Plain', status: 'open' }],
    ['recs', { FET_NAME: 'Owl Canyon ', FET_SUBTYPE: 'Campground' }, { kind: 'recsite', name: 'Owl Canyon', status: 'no' }],
    ['recs', { FET_NAME: 'Tamarack', FET_SUBTYPE: 'Day Use Area' }, { kind: 'recsite', name: 'Tamarack', status: 'no' }],
    ['recs', { FET_NAME: 'El Mirage', FET_SUBTYPE: 'OHV Designated Area' }, { kind: 'recsite', name: 'El Mirage', status: 'check' }],
  ])('%s %o', (key, props, expected) => {
    expect(restrictionFor(key, props)).toMatchObject(expected);
  });

  test.each([
    ['rma', { FET_NAME: 'Ward Valley', FET_SUBTYPE: 'ERMA' }],
    ['recs', { FET_NAME: 'Ward Valley', FET_SUBTYPE: 'ERMA' }],
    ['recs', { FET_NAME: 'Jawbone', FET_SUBTYPE: 'SRMA' }],
  ])('%s %o is not a restriction', (key, props) => {
    expect(restrictionFor(key, props)).toBeNull();
  });

  test.each([['acec', { ACEC_NAME: 'A' }], ['rma', { FET_NAME: 'A', FET_SUBTYPE: 'SRMA' }], ['nlcs', { NCA_NAME: 'A' }]])('%s says its rules are not confirmed until an override says otherwise', (key, props) => {
    expect(restrictionFor(key, props)!.note).toMatch(/special rules may apply.*rules not confirmed, call the field office/i);
  });

  test('an off-road area notes the likely permit or fee and links the office that manages it', () => {
    const r = restrictionFor('recs', { FET_NAME: 'Fort Sage', FET_SUBTYPE: 'OHV Designated Area', ADM_UNIT_CD: 'CAN05000' })!;
    expect(r.note).toMatch(/usually allowed.*permit or fee/i);
    expect(r.sourceUrl).toBe('https://www.blm.gov/office/eagle-lake-field-office');
  });

  test('an unknown source is an error, not silently unrestricted', () => {
    expect(() => restrictionFor('typo', {})).toThrow(/typo/);
  });
});

describe('applyOverrides', () => {
  const square = { type: 'Polygon' as const, coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] };
  const acec = (): RestrictionFeature => ({ type: 'Feature', geometry: square, properties: { source: 'acec', kind: 'acec', name: 'Afton Canyon', status: 'open', note: 'generic' } });
  const offices = [{ type: 'Feature' as const, geometry: square, properties: { name: 'Bishop Field Office', url: 'u' } }];
  const base = { note: 'Designated sites only', sourceUrl: 'https://www.blm.gov/x', checkedOn: '2026-12-10' };

  test('matches one area by source and name and replaces its status, note and source', () => {
    const [f] = applyOverrides([acec()], offices, [{ ...base, match: { source: 'acec', name: 'Afton Canyon' }, status: 'no' }]);
    expect(f.properties).toMatchObject({ kind: 'acec', name: 'Afton Canyon', status: 'no', note: 'Designated sites only', sourceUrl: 'https://www.blm.gov/x' });
  });

  test('keeps the status when the override only adds a note', () => {
    const [f] = applyOverrides([acec()], offices, [{ ...base, match: { source: 'acec', name: 'Afton Canyon' } }]);
    expect(f.properties).toMatchObject({ status: 'open', note: 'Designated sites only' });
  });

  test('a field office override covers the whole office area without recolouring it', () => {
    const out = applyOverrides([], offices, [{ ...base, match: { fieldOffice: 'Bishop Field Office' } }]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ geometry: square, properties: { kind: 'override', name: 'Bishop Field Office', status: 'open', note: 'Designated sites only' } });
  });

  test('a closure that cannot be drawn stays marked, on an area and on an office', () => {
    const rules = [{ ...base, match: { source: 'acec', name: 'Afton Canyon' }, unmapped: true as const }, { ...base, match: { fieldOffice: 'Bishop Field Office' }, unmapped: true as const }];
    expect(applyOverrides([acec()], offices, rules).map((f) => f.properties.unmapped)).toEqual([true, true]);
    expect(applyOverrides([acec()], offices, [{ ...base, match: { source: 'acec', name: 'Afton Canyon' } }])[0].properties).not.toHaveProperty('unmapped');
  });

  test.each([[{ source: 'acec', name: 'Renamed' }], [{ source: 'rma', name: 'Afton Canyon' }], [{ fieldOffice: 'Nowhere' }]])('an override matching nothing (%o) is an error', (match) => {
    expect(() => applyOverrides([acec()], offices, [{ ...base, match }])).toThrow(/override/i);
  });
});

test('an override with a misspelled status is an error, not an uncoloured area', () => {
  const area = { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: { source: 'acec', kind: 'acec', name: 'A', status: 'open' } } as RestrictionFeature;
  const override = { match: { source: 'acec', name: 'A' }, status: 'closed' as any, note: 'n', sourceUrl: 'u', checkedOn: 'd' };
  expect(() => applyOverrides([area], [], [override])).toThrow(/closed/);
});

describe('missingAreas', () => {
  const area = (name: string, status: string) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: { source: 'recs', name, status } }) as unknown as RestrictionFeature;

  test('names every red or amber area that is gone from the output', () => {
    expect(missingAreas([area('Camp', 'no'), area('Dunes', 'check'), area('Kept', 'no')], [area('Kept', 'no')])).toEqual(['recs: Camp', 'recs: Dunes']);
  });

  test('ignores green areas, which may lie wholly outside Nevada', () => {
    expect(missingAreas([area('Elsewhere', 'open'), area('Far', 'walk-in')], [])).toEqual([]);
  });
});

describe('officeFor', () => {
  test('gives the name and page of a known office', () => {
    expect(officeFor({ ADM_UNIT_CD: 'CAN05000', ADMU_NAME: 'EAGLE LAKE FIELD OFFICE', ADMIN_ST: 'CA' })).toEqual({ name: 'Eagle Lake Field Office (California)', url: 'https://www.blm.gov/office/eagle-lake-field-office' });
  });

  test('skips an out-of-state office that only touches the border', () => {
    expect(officeFor({ ADM_UNIT_CD: 'ORL05000', ADMU_NAME: 'LAKEVIEW', ADMIN_ST: 'OR' })).toBeNull();
  });

  test('an unknown Nevada office is an error', () => {
    expect(() => officeFor({ ADM_UNIT_CD: 'NVS99999', ADMU_NAME: 'New Office', ADMIN_ST: 'NV' })).toThrow(/New Office/);
  });
});

describe('countMismatches', () => {
  const sq = (x: number) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] } });

  test('is zero when the output covers exactly the input inside the mask', () => {
    expect(countMismatches([sq(0), sq(5)], [sq(0)], [sq(0)], [[0.5, 0.5], [5.5, 0.5], [3, 3]])).toBe(0);
  });

  test('counts points whose land went missing from the output', () => {
    expect(countMismatches([sq(0), sq(5)], [sq(0), sq(5)], [sq(0)], [[0.5, 0.5], [5.5, 0.5]])).toBe(1);
  });
});

test('openLand is BLM land minus everything that is not green', () => {
  const poly = (status: string, ring: number[][]) => ({ type: 'Feature', properties: { status }, geometry: { type: 'Polygon', coordinates: [ring] } }) as any;
  const sq = (x0: number, x1: number) => [[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]];
  const open = openLand([poly('', sq(0, 2)), poly('', sq(5, 6))], [poly('check', sq(1, 2)), poly('open', sq(0, 1)), poly('no', sq(5, 6))]);
  expect(countMismatches(open, open, [poly('', sq(0, 1))], [[0.5, 0.5], [1.5, 0.5], [5.5, 0.5]])).toBe(0);
});

test('splitOpen: what lies in an area in doubt, and the rest; a private lot inside stays a hole in both', () => {
  const ring = (x0: number, x1: number, y0 = 0, y1 = 1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
  const poly = (...coordinates: number[][][]) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } }) as any;
  const land = [poly(ring(0, 4), ring(0.4, 0.6, 0.4, 0.6), ring(2.4, 2.6, 0.4, 0.6)), poly(ring(8, 9))];
  const [sure, unsure] = splitOpen(land, [poly(ring(2, 3)), poly(ring(2.5, 4))]);
  const points: [number, number][] = [[0.5, 0.5], [1, 0.5], [2.1, 0.5], [2.5, 0.5], [2.8, 0.5], [3.5, 0.5], [8.5, 0.5], [6, 0.5]];
  const inside = (part: any[]) => points.filter((p) => countMismatches(part, part, [], [p]));
  expect(inside(sure)).toEqual([[1, 0.5], [8.5, 0.5]]);
  expect(inside(unsure)).toEqual([[2.1, 0.5], [2.8, 0.5], [3.5, 0.5]]);
});

test('in doubt: areas and districts whose rules are not confirmed, or with closures that are not drawn; not what is closed anyway', () => {
  const area = (name: string, status: string, note: string) => ({ type: 'Feature', properties: { name, status, note }, geometry: null }) as any;
  const vague = 'Special rules may apply here. Rules not confirmed, call the field office.';
  const district = (name: string, rest: object) => ({ type: 'Feature', properties: { name, ...rest }, geometry: null }) as any;
  const river = { type: 'Feature', properties: { name: 'river', status: 'open', note: 'No camping on the south bank.', unmapped: true }, geometry: null } as any;
  expect(doubtfulAreas(
    [area('unread', 'open', vague), area('read', 'open', 'Stay up to 14 days.'), area('closed', 'no', vague), river],
    [district('undrawn', { unmapped: true }), district('unread', { rules: [{ status: 'open', note: vague }] }), district('fine', { rules: [{ status: 'open', note: 'Stay up to 14 days.' }] }), district('bare', {})],
  ).map((f) => f.properties.name)).toEqual(['unread', 'river', 'undrawn', 'unread']);
});

test('campgrounds are drawn as circles and outlines, on the land itself and never on closed land', () => {
  const box = (properties: object, w: number, e: number) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [[[w, 0], [e, 0], [e, 0.01], [w, 0.01], [w, 0]]] } }) as any;
  const at = (x: number) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [x, 0.005] } }) as any;
  const land = [box({}, 0, 0.1)], own = box({ kind: 'recsite', status: 'no', note: 'Developed campground, not dispersed camping.' }, 0.05, 0.06), closed = box({ kind: 'acec', status: 'no', note: 'Day use only.' }, 0.02, 0.03);
  expect(campAreas(land, [at(0.01), at(0.025), at(0.5)], [own, closed], 'BLM').map((f) => Math.round(bboxOf(f)[0] * 100)).sort()).toEqual([1, 5]);
  expect(campAreas(land, [], [own], 'USFS')).toEqual([]);
});

test('zones merges areas of one status, and lets nothing else show under closed land', () => {
  const area = (status: string, x0: number, x1: number, more = {}) => ({ type: 'Feature', properties: { status, ...more }, geometry: { type: 'Polygon', coordinates: [[[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]]] } }) as any;
  const out = zones([area('check', 0, 2), area('check', 1, 3), area('no', 1, 2), area('open', 5, 6), area('no', 7, 8, { nca: true })], 'BLM');
  expect(out.map((f) => [f.properties.status, !!f.properties.nca, bboxOf(f)])).toEqual([['check', false, [0, 0, 1, 1]], ['check', false, [2, 0, 3, 1]], ['no', false, [1, 0, 2, 1]], ['no', true, [7, 0, 8, 1]]]);
});

test('openLand leaves out slivers a few metres wide, left where boundaries do not quite match', () => {
  const box = (status: string, x1: number) => ({ type: 'Feature', properties: { status }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [x1, 0], [x1, 0.01], [0, 0.01], [0, 0]]] } }) as any;
  expect(openLand([box('', 0.01)], [box('check', 0.00996)])).toEqual([]);
});

test('military land: each piece is named by the installation inside it', () => {
  const square = (lng: number, lat: number) => [[[lng - 0.01, lat - 0.01], [lng + 0.01, lat - 0.01], [lng + 0.01, lat + 0.01], [lng - 0.01, lat + 0.01], [lng - 0.01, lat - 0.01]]];
  const raw = [{ type: 'Feature' as const, properties: {}, geometry: { type: 'MultiPolygon' as const, coordinates: [square(-118.65, 38.55), square(-115, 40)] } }];
  expect(militaryAreas(raw).map((f) => f.properties.name)).toEqual(['Hawthorne Army Depot', null]);
});

describe('National Forests', () => {
  const square = (properties: object, x0 = 0, x1 = 1) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [[[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]]] } }) as any;
  const site = (site_subtype: string, x = 0.5) => ({ type: 'Feature', properties: { site_name: 'BIG PINE CAMP', public_site_name: null, site_subtype }, geometry: { type: 'Point', coordinates: [x, 0.5] } }) as any;
  const width = (f: any) => { const [w, , e] = bboxOf(f); return Math.round((e - w) * 111.3 * 1000 / 100) / 10; }; // km

  test('developed sites become circles as wide as the forest rule, with a readable name', () => {
    const [sierra] = developedSites([site('CAMPGROUND')], [square({ forest: 'Sierra National Forest', district: 'A' })]);
    const spring = { forest: 'Humboldt-Toiyabe National Forest', district: 'Spring Mountains National Recreation Area' };
    expect(area(developedSites([site('CAMPGROUND')], [square(spring)])[0]) / area(developedSites([site('TRAILHEAD')], [square(spring)])[0])).toBeGreaterThan(50); // a mile from campgrounds only
    const [mendocino] = developedSites([site('TRAILHEAD')], [square({ forest: 'Mendocino National Forest', district: 'A' })]);
    expect([width(sierra), width(mendocino)]).toEqual([0.4, 3.2]);
    expect(sierra.properties).toMatchObject({ name: 'Big Pine Camp', status: 'no', note: expect.stringMatching(/^Developed campground/) });
    expect(mendocino.properties.note).toContain('no camping within a mile');
  });

  test('sites off the forests, and kinds with nowhere to camp, are left out', () => {
    expect(developedSites([site('CAMPGROUND', 5), site('SKI AREA ALPINE')], [square({ forest: 'Sierra National Forest', district: 'A' })])).toEqual([]);
  });

  const rule = { note: 'N', sourceUrl: 'https://x', checkedOn: '2026-12-12' };
  test('a note goes into the district record; a closure becomes an area, except in wilderness', () => {
    const districts = [square({ forest: 'Sierra National Forest', district: 'A' }), square({ forest: 'Sierra National Forest', district: 'B' }, 1, 2)];
    const areas = forestOverrides(districts, [square({}, 0, 0.5)], [{ match: { district: 'A' }, unmapped: true, ...rule }, { match: { forest: 'Sierra National Forest' }, status: 'no', ...rule }]);
    expect(districts.map((d) => d.properties.rules?.length)).toEqual([1, undefined]);
    expect(districts.map((d) => d.properties.unmapped)).toEqual([true, undefined]);
    expect(areas.map((a) => [a.properties.status, bboxOf(a)[0]])).toEqual([['no', 0.5], ['no', 1]]);
  });

  test('a rule for an unknown forest or district is an error', () => {
    expect(() => forestOverrides([], [], [{ match: { district: 'Gone' }, ...rule }])).toThrow('matches nothing');
  });
});

test('a rule is expired from the day after its last day', () => {
  const rules = [{ name: 'A', expires: '2026-12-15' }, { name: 'B' }, { name: 'C', expires: '2027-01-01' }];
  expect(expiredRules(rules, '2026-12-15')).toEqual([]);
  expect(expiredRules(rules, '2026-12-16')).toEqual(['A (2026-12-15)']);
});

test('forest parcels under 5 acres are marked to check, and only those', () => {
  const lot = (size: number) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-118, 36], [-118 + size, 36], [-118 + size, 36 + size], [-118, 36 + size], [-118, 36]]] } }) as any;
  const found = smallParcels([lot(0.0005), lot(0.01)]); // 0.6 and 250 acres
  expect(found.map((f) => [f.properties.status, f.geometry.coordinates[0][1][0]])).toEqual([['check', -117.9995]]);
});

test('a misspelled status on a forest rule stops the run instead of reading as open', () => {
  const district = { type: 'Feature', properties: { forest: 'Sierra National Forest', district: 'A' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } } as any;
  const areas = forestOverrides([district], [], [{ match: { district: 'A' }, status: 'closed' as any, note: 'N', sourceUrl: 'https://x', checkedOn: '2026-12-13' }]);
  expect(() => checkStatuses(areas)).toThrow('Unknown status "closed" for A');
});
