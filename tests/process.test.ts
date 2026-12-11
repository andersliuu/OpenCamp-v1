import { describe, expect, test } from 'vitest';
import { applyOverrides, countMismatches, missingAreas, officeFor, restrictionFor, type RestrictionFeature } from '../pipeline/process.ts';

describe('restrictionFor', () => {
  test.each([
    ['wilderness', { NLCS_NAME: 'Owens Peak' }, { kind: 'wilderness', name: 'Owens Peak', status: 'walk-in' }],
    ['wsa', { NLCS_NAME: 'Cady' }, { kind: 'wsa', name: 'Cady', status: 'walk-in' }],
    ['acec', { ACEC_NAME: 'Fish Slough ' }, { kind: 'acec', name: 'Fish Slough', status: 'open' }],
    ['rma', { RMA_Name: 'Olancha', RMA_DSG: 'SRMA' }, { kind: 'srma', name: 'Olancha', status: 'open' }],
    ['nlcs', { NCA_NAME: 'Carrizo Plain' }, { kind: 'nlcs', name: 'Carrizo Plain', status: 'open' }],
    ['recs', { FET_NAME: 'Owl Canyon ', FET_SUBTYPE: 'Campground' }, { kind: 'recsite', name: 'Owl Canyon', status: 'no' }],
    ['recs', { FET_NAME: 'El Mirage', FET_SUBTYPE: 'OHV Designated Area' }, { kind: 'recsite', name: 'El Mirage', status: 'check' }],
  ])('%s %o', (key, props, expected) => {
    expect(restrictionFor(key, props)).toMatchObject(expected);
  });

  test.each([
    ['rma', { RMA_Name: 'Ward Valley', RMA_DSG: 'ERMA' }],
    ['recs', { FET_NAME: 'Ward Valley', FET_SUBTYPE: 'ERMA' }],
    ['recs', { FET_NAME: 'Jawbone', FET_SUBTYPE: 'SRMA' }],
  ])('%s %o is not a restriction', (key, props) => {
    expect(restrictionFor(key, props)).toBeNull();
  });

  test.each([['acec', { ACEC_NAME: 'A' }], ['rma', { RMA_Name: 'A', RMA_DSG: 'SRMA' }], ['nlcs', { NCA_NAME: 'A' }]])('%s notes that special rules may apply', (key, props) => {
    expect(restrictionFor(key, props)!.note).toMatch(/special rules may apply/i);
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

  test('ignores green areas, which may lie wholly outside California', () => {
    expect(missingAreas([area('Elsewhere', 'open'), area('Far', 'walk-in')], [])).toEqual([]);
  });
});

describe('officeFor', () => {
  test('gives the name and page of a known office', () => {
    expect(officeFor({ ADM_UNIT_CD: 'AZC02000', ADMU_NAME: 'YUMA FIELD OFFICE', ADMIN_ST: 'AZ' })).toEqual({ name: 'Yuma Field Office (Arizona)', url: 'https://www.blm.gov/office/yuma-field-office' });
  });

  test('skips an out-of-state office that only touches the border', () => {
    expect(officeFor({ ADM_UNIT_CD: 'ORL05000', ADMU_NAME: 'LAKEVIEW', ADMIN_ST: 'OR' })).toBeNull();
  });

  test('an unknown California office is an error', () => {
    expect(() => officeFor({ ADM_UNIT_CD: 'CAD99999', ADMU_NAME: 'New Office', ADMIN_ST: 'CA' })).toThrow(/New Office/);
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
