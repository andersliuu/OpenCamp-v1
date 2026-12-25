import { expect, test } from 'vitest';
import { kindsOf, toServices } from '../pipeline/services.ts';
import { nearbyServices, type ServicesFile } from '../src/geo/services.ts';

const none: ServicesFile = { water: [], 'water-point': [], dump: [], gas: [], propane: [], trash: [], spring: [] };

test.each([
  [{ amenity: 'drinking_water' }, ['water']], [{ amenity: 'water_point' }, ['water-point']], [{ amenity: 'sanitary_dump_station' }, ['dump']],
  [{ amenity: 'fuel', 'fuel:lpg': 'yes' }, ['gas', 'propane']], [{ shop: 'gas' }, ['propane']], [{ amenity: 'waste_disposal' }, ['trash']], [{ natural: 'spring' }, ['spring']],
  [{ amenity: 'fuel', access: 'private' }, []], [{ amenity: 'water_point', drinking_water: 'no' }, []], [{ amenity: 'drinking_water', operational_status: 'broken' }, []], [{ amenity: 'drinking_water', disused: 'yes' }, []], [{ amenity: 'cafe' }, []],
])('%j offers %j', (tags, kinds) => expect(kindsOf(tags as unknown as Record<string, string>)).toEqual(kinds));

test('a building becomes its middle, and is named by its name or brand', () => {
  const ring = [[-118, 36], [-117.998, 36], [-117.998, 36.002], [-118, 36.002], [-118, 36]];
  const out = toServices([
    { type: 'Feature', properties: { amenity: 'fuel', brand: 'Testco' }, geometry: { type: 'Polygon', coordinates: [ring] } },
    { type: 'Feature', properties: { amenity: 'fuel', brand: 'Testco' }, geometry: { type: 'LineString', coordinates: ring } }, // the same outline again
    { type: 'Feature', properties: { natural: 'spring' }, geometry: { type: 'Point', coordinates: [-117.1234567, 35] } },
  ]);
  expect(out).toEqual({ ...none, gas: [[-117.999, 36.001, 'Testco']], spring: [[-117.12346, 35]] });
});

test('finds the closest of each, with distance and bearing; a spring is not water, and always says so', () => {
  const found = nearbyServices({ ...none, water: [[-118, 37]], 'water-point': [[-118, 36.1, 'Tank 4']], spring: [[-118, 36.001, 'Cold Spring']], gas: [[-118.2, 36], [-117.9, 36, 'Testco']] }, [-118, 36]);
  expect(found.map(({ label, what, bearing }) => [label, what, bearing])).toEqual([['water', 'water point', 'N'], ['gas', 'Testco', 'E'], ['spring', 'untreated, may be dry', 'N']]);
  expect(found[0].miles).toBeCloseTo(6.9, 1);
});

test('east-west distances shrink with latitude when choosing', () => {
  // 0.11 degrees east is nearer than 0.1 north here.
  expect(nearbyServices({ ...none, gas: [[-118, 36.1, 'north'], [-117.89, 36, 'east']] }, [-118, 36])[0].what).toBe('east');
});
