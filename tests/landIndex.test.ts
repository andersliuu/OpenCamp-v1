import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { LandIndex } from '../src/geo/landIndex.ts';

const index = new LandIndex(JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8')));
// 100 m is 0.0011 degrees of longitude and 0.0009 of latitude here.

describe('on BLM land', () => {
  test('100 m inside, clear of restrictions: open, nothing nearer to point at', () => {
    expect(index.report([-116.9831, 36.004])).toEqual({
      camp: null, agency: 'BLM', status: 'open', restrictions: [], military: null, park: null, forest: null, campground: null, nearestBlm: null, nearestOpen: null,
      fieldOffice: { name: 'Test Field Office', url: 'https://www.blm.gov/office/test' },
    });
  });

  test('an area that only carries a note is listed once and stays open', () => {
    const r = index.report([-116.986, 36.01]);
    expect(r.status).toBe('open');
    expect(r.restrictions).toEqual([{ kind: 'srma', name: 'Test SRMA', status: 'open', note: 'Special rules may apply here.' }]);
  });

  test('overlapping areas: the most restrictive wins and all are listed', () => {
    const r = index.report([-116.9945, 36.002]);
    expect(r.status).toBe('check');
    expect(r.restrictions.map((x) => x.name).sort()).toEqual(['Test ACEC', 'Test Wilderness']);
  });

  test('miles to open land, for a whole layer of points: none on it, and as the report says off it', () => {
    expect(index.milesToOpen([-116.9831, 36.004])).toBe(0);
    expect(index.milesToOpen([-116.9965, 36.01])).toBeCloseTo(index.report([-116.9965, 36.01]).nearestOpen!.miles, 6);
    expect(new LandIndex({ ...JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8')), open: { type: 'FeatureCollection', features: [] } }).milesToOpen([-116.9965, 36.01])).toBeNull();
  });

  test('in a wilderness: walk-in, with the nearest open land to the east', () => {
    const r = index.report([-116.9965, 36.01]);
    expect(r.status).toBe('walk-in');
    expect(r.nearestBlm).toBeNull();
    expect(r.nearestOpen!.point[0]).toBeCloseTo(-116.991, 4);
    expect(r.nearestOpen!.bearing).toBe('E');
    expect(r.nearestOpen!.miles).toBeCloseTo(0.307, 2);
  });

  test('in a campground polygon: no, with open land in the same square', () => {
    const r = index.report([-116.884, 36.0085]);
    expect(r.status).toBe('no');
    expect(r.nearestOpen!.point[1]).toBeCloseTo(36.009, 4);
    expect(r.nearestOpen!.miles).toBeLessThan(0.05);
  });
});

describe('open land that is in doubt', () => {
  const load = () => JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
  const p: [number, number] = [-116.986, 36.01]; // in Test SRMA, which only carries a note
  const elsewhere = { type: 'Feature', properties: { agency: 'BLM' }, geometry: { type: 'Polygon', coordinates: [[[-116.88, 36], [-116.87, 36], [-116.87, 36.02], [-116.88, 36.02], [-116.88, 36]]] } };

  test('it keeps its status, but is no open land to camp on: the nearest is somewhere else', () => {
    const data = load();
    for (const f of data.restrictions.features) if (f.properties.name === 'Test SRMA') f.properties.note = 'Rules not confirmed, call the field office.';
    data.open.features = [elsewhere]; // as the build leaves it: land in doubt is not in there
    const unsure = new LandIndex(data), r = unsure.report(p);
    expect(r.status).toBe('open');
    expect(r.nearestOpen).toMatchObject({ bearing: 'E' });
    expect(unsure.milesToOpen(p)).toBeCloseTo(r.nearestOpen!.miles, 6);
    expect(r.nearestOpen!.miles).toBeGreaterThan(5);
  });

  test('a rule that is known puts nothing in doubt', () => {
    expect(index.report(p).nearestOpen).toBeNull();
    expect(index.milesToOpen(p)).toBe(0);
  });
});

describe('off BLM land', () => {
  test('100 m outside the edge: distance and direction back to it', () => {
    const r = index.report([-117.0011, 36.004]);
    expect(r).toMatchObject({ agency: null, status: null, restrictions: [] });
    expect(r.nearestBlm!.miles).toBeCloseTo(0.06, 2);
    expect(r.nearestBlm!.bearing).toBe('E');
    expect(r.nearestOpen!.miles).toBeGreaterThan(r.nearestBlm!.miles);
    expect(r.fieldOffice!.name).toBe('Test Field Office');
  });

  test('a point hundreds of miles away still gets an answer', () => {
    const r = index.report([-122, 41]);
    expect(r.nearestBlm!.miles).toBeGreaterThan(400);
    expect(r.nearestBlm!.bearing).toBe('SE');
    expect(r.fieldOffice).toBeNull();
  });
});

test('a strip a few metres wide counts as BLM land, but is never offered as the nearest', () => {
  const data = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
  const strip = [[-117.0015, 36], [-117.00146, 36], [-117.00146, 36.0145], [-117.0015, 36.0145], [-117.0015, 36]];
  data.land.features.push({ type: 'Feature', properties: { agency: 'BLM' }, geometry: { type: 'Polygon', coordinates: [strip] } });
  const withStrip = new LandIndex(data);
  expect(withStrip.report([-117.00148, 36.004]).agency).toBe('BLM');
  expect(withStrip.report([-117.0013, 36.004]).nearestBlm!.bearing).toBe('E');
});

describe('military land, a strip between the two BLM squares', () => {
  test('a point on it is named, and the way out crosses it', () => {
    const r = index.report([-116.94, 36.004]);
    expect(r).toMatchObject({ agency: null, status: null, military: { name: 'Test Range' } });
    expect(r.nearestBlm).toMatchObject({ bearing: 'W', crossesMilitary: true });
  });

  test('a point beside it: only a line through it counts as crossing', () => {
    expect(index.report([-116.97, 36.004])).toMatchObject({ military: null, nearestBlm: { bearing: 'W', crossesMilitary: false } });
    const narrow = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
    narrow.land.features.shift(); // now the nearest BLM land is on the far side
    expect(new LandIndex(narrow).report([-116.97, 36.004]).nearestBlm).toMatchObject({ bearing: 'E', crossesMilitary: true });
  });

  test('BLM land that shares an edge with it is not across it', () => {
    const data = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
    data.military.features[0].geometry.coordinates = [[[-117, 35.9], [-116.982, 35.9], [-116.982, 36], [-117, 36], [-117, 35.9]]]; // directly south of the first square
    expect(new LandIndex(data).report([-116.99, 36.02]).nearestBlm).toMatchObject({ bearing: 'S', crossesMilitary: false });
    expect(new LandIndex(data).report([-116.99, 35.89]).nearestBlm).toMatchObject({ bearing: 'N', crossesMilitary: true });
  });
});

test('an area with a closure that is not drawn says so in the report, and is not open land to be led to', () => {
  const data = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
  const [x, y] = [-116.985, 36.005], at = (unmapped?: true) => {
    const river = { type: 'Feature', properties: { agency: 'BLM', kind: 'srma', name: 'Test River', status: 'open', ...(unmapped && { unmapped }) }, geometry: { type: 'Polygon', coordinates: [[[x - 0.001, y - 0.001], [x + 0.001, y - 0.001], [x + 0.001, y + 0.001], [x - 0.001, y + 0.001], [x - 0.001, y - 0.001]]] } };
    return new LandIndex({ ...data, restrictions: { ...data.restrictions, features: [...data.restrictions.features, river] } });
  };
  expect(at(true).report([x, y]).restrictions).toContainEqual({ kind: 'srma', name: 'Test River', status: 'open', unmapped: true });
  expect(at().milesToOpen([x, y])).toBe(0);
  expect(at(true).milesToOpen([x, y])).not.toBe(0);
});

describe('campgrounds that exist only as points', () => {
  test('one within 200 m is named', () => {
    expect(index.report([-116.9865, 36.003]).campground).toBe('Point Camp');
  });

  test('one farther away is not', () => {
    expect(index.report([-116.9885, 36.003]).campground).toBeNull();
  });

  test('other recreation sites are not campgrounds', () => {
    expect(index.report([-116.877, 36.002]).campground).toBeNull();
  });
});

describe('an established campground is the answer on its own ground', () => {
  const load = (change: (data: any) => void) => {
    const data = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
    for (const f of data.recsites.features) if (f.properties.name === 'Point Camp') f.properties.type = 'Campground';
    data.restrictions.features = [];
    change(data);
    return new LandIndex(data);
  };
  const everywhere = (properties: object) => ({ type: 'Feature', properties: { agency: 'BLM', ...properties }, geometry: { type: 'Polygon', coordinates: [[[-117, 35.9], [-116.98, 35.9], [-116.98, 36.1], [-117, 36.1], [-117, 35.9]]] } });
  const [on, off]: [number, number][] = [[-116.9865, 36.003], [-116.9885, 36.003]];

  test('within 200 m of its point, though the rules there keep dispersed camping away; not beyond', () => {
    const index = load((d) => d.restrictions.features.push(everywhere({ kind: 'recsite', name: 'Day Use', status: 'no', note: 'Developed recreation site, not dispersed camping.' })));
    expect(index.report(on)).toMatchObject({ camp: 'Point Camp', status: 'no' });
    expect(index.report(off)).toMatchObject({ camp: null, status: 'no' });
  });

  test("anywhere on BLM's own outline of one", () => {
    expect(load((d) => d.restrictions.features.push(everywhere({ kind: 'recsite', name: 'Outlined', status: 'no', note: 'Developed campground, not dispersed camping.' }))).report(off).camp).toBe('Outlined');
  });

  test('not on day-use or closed land, in wilderness, or for a lone campsite', () => {
    expect(load((d) => d.restrictions.features.push(everywhere({ kind: 'acec', name: 'A', status: 'no', note: 'Day use only. No camping.' }))).report(on).camp).toBeNull();
    expect(load((d) => d.restrictions.features.push(everywhere({ kind: 'wilderness', name: 'W', status: 'walk-in' }))).report(on).camp).toBeNull();
    expect(load((d) => { for (const f of d.recsites.features) f.properties.type = 'Campsite - Primitive'; }).report(on)).toMatchObject({ camp: null, campground: 'Point Camp' });
  });
});

describe('National Forest land, a square north of the first BLM square', () => {
  const data = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
  const square = (properties: object, w = -117, e = -116.982) => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [[[w, 36.02], [e, 36.02], [e, 36.03], [w, 36.03], [w, 36.02]]] } });
  data.land.features.push(square({ agency: 'USFS' }));
  data.open.features.push(square({ agency: 'USFS' }, -116.991));
  data.districts.features.push(square({ forest: 'Test Forest', district: 'North', rules: [{ kind: 'override', name: 'Test Forest', status: 'open', note: 'Stay limit: 14 days.' }] }));
  data.restrictions.features.push(square({ agency: 'USFS', kind: 'wilderness', name: 'Forest Wilderness', status: 'walk-in' }, -117, -116.991));
  const forest = new LandIndex(data);

  test('reports the agency, forest, district and its rules, and no distance to BLM land', () => {
    expect(forest.report([-116.985, 36.025])).toMatchObject({ agency: 'USFS', status: 'open', forest: { forest: 'Test Forest', district: 'North', unmapped: false }, nearestBlm: null, nearestOpen: null, restrictions: [{ note: 'Stay limit: 14 days.' }] });
  });
  test('forest wilderness is walk-in, with the open forest next to it as the nearest open land', () => {
    expect(forest.report([-116.995, 36.025])).toMatchObject({ agency: 'USFS', status: 'walk-in', nearestOpen: { agency: 'USFS', bearing: 'E' } });
  });
  test('off both, the nearest open land can be the forest while the nearest BLM land is farther', () => {
    const r = forest.report([-116.985, 36.0185]);
    expect(r).toMatchObject({ agency: null, forest: null, nearestBlm: { agency: 'BLM', bearing: 'S' }, nearestOpen: { agency: 'USFS', bearing: 'N' } });
  });
  test('BLM areas do not apply on forest land, or the other way round', () => {
    data.restrictions.features.push(square({ agency: 'BLM', kind: 'acec', name: 'Stray ACEC', status: 'no' }));
    expect(new LandIndex(data).report([-116.985, 36.025]).status).toBe('open');
  });
  test('where military land overlaps, the closed one wins', () => {
    data.military.features.push(square({ name: 'Overlap Range' }, -116.99, -116.984));
    expect(new LandIndex(data).report([-116.985, 36.025])).toMatchObject({ agency: null, status: null, military: { name: 'Overlap Range' } });
  });
});
