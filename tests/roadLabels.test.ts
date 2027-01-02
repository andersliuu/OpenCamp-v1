import { expect, test } from 'vitest';
import { roadLabels } from '../pipeline/roadLabels.ts';

const road = (coordinates: number[][], name: string | undefined = 'Coump Rd') => ({ type: 'Feature', geometry: { type: 'LineString', coordinates }, properties: { name, num: '45586' } }) as any;

test('a name lies on the middle of its road, at its angle, and is never upside down', () => {
  const [east] = roadLabels([road([[-115.5, 36], [-115.48, 36]])]);
  expect(east.properties).toMatchObject({ name: 'Coump Rd', num: '45586', angle: 0 });
  expect(east.geometry.coordinates[0]).toBeCloseTo(-115.49, 2);
  expect(roadLabels([road([[-115.48, 36], [-115.5, 36]])])[0].properties.angle).toBe(0); // drawn the other way
  expect(Math.abs(roadLabels([road([[-115.5, 36], [-115.5, 36.02]])])[0].properties.angle)).toBe(90);
  expect(roadLabels([road([[-115.5, 36], [-115.48, 36.0162]])])[0].properties.angle).toBeCloseTo(-45, -1); // climbs to the right
});

test('a road with a wiggly end has its name on the straight part', () => {
  const wiggles = Array.from({ length: 20 }, (_, i) => [-115.5 + i * 0.0006, 36 + (i % 2) * 0.001]);
  expect(roadLabels([road([...wiggles, [-115.488, 36], [-115.475, 36]])])[0].geometry.coordinates[0]).toBeGreaterThan(-115.489);
});

test('a short road waits for a closer zoom, a long one repeats its name, and two records of one road write it once', () => {
  const long = roadLabels([road([[-115.6, 36], [-115.4, 36]])]), short = roadLabels([road([[-115.5, 36], [-115.499, 36]])]);
  expect(long.length).toBeGreaterThan(3);
  expect(long[0].properties.from).toBe(11);
  expect(short.map((l) => l.properties.from)).toEqual([14]);
  expect(roadLabels([road([[-115.5, 36], [-115.49, 36]]), road([[-115.49, 36], [-115.48, 36]])])).toHaveLength(1);
  expect(roadLabels([road([[-115.5, 36], [-115.49, 36]], undefined)].map((r) => ({ ...r, properties: {} })))).toEqual([]);
});
