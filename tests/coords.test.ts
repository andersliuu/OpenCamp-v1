import { expect, test } from 'vitest';
import { parseCoords } from '../src/geo/coords.ts';

test.each([
  ['36.6066, -118.1090'],
  ['36.6066 -118.1090'],
  ['  36.6066,-118.1090 '],
  ['-118.1090, 36.6066'],
  ['36°36\'23.8"N 118°06\'32.4"W'],
  ['36°36′23.8″N, 118°06′32.4″W'],
  ['118°06\'32.4"W 36°36\'23.8"N'],
  ['N36 36.397 W118 06.540'],
  ['36.6066 N 118.1090 W'],
])('%s is near Lone Pine', (input) => {
  const { lngLat } = parseCoords(input) as { lngLat: [number, number] };
  expect(lngLat[0]).toBeCloseTo(-118.109, 3);
  expect(lngLat[1]).toBeCloseTo(36.6066, 3);
});

test.each([['40.7, -74.0'], ['36.6066, 118.1090'], ['0, 0'], ['N40 42 W74 0']])('%s is an error that mentions California', (input) => {
  expect(parseCoords(input)).toEqual({ error: expect.stringContaining('California') });
});

test.each([['Lone Pine'], ['395'], ['Highway 395'], [''], ['29 Palms'], ['100 N']])('%j is not coordinates', (input) => {
  expect(parseCoords(input)).toBeNull();
});
