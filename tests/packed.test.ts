import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { pack, unpack } from '../src/geo/packed.ts';

test('what is packed comes back the same: holes, several polygons, points and properties', () => {
  const index = JSON.parse(readFileSync(new URL('./fixtures/mini-index.json', import.meta.url), 'utf8'));
  index.land.features.push({ type: 'Feature', properties: { agency: 'USFS' }, geometry: { type: 'MultiPolygon', coordinates: [[[[-120.12345, 39.98765], [-120.1, 39.9], [-120.2, 39.9], [-120.12345, 39.98765]]], [[[-119, 38], [-118.99999, 38], [-119, 38.00001], [-119, 38]]]] } });
  expect(unpack(JSON.parse(JSON.stringify(pack(index))))).toEqual(index);
});

test('finer coordinates are rounded to about a metre, without the error adding up along the ring', () => {
  const ring = Array.from({ length: 50 }, (_, i) => [-118 + i * 0.0000049, 36 + i * 0.0000149]);
  const back = unpack(pack({ land: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: null, geometry: { type: 'Polygon', coordinates: [ring] } }] } })).land.features[0].geometry.coordinates[0] as number[][];
  for (const [i, [x, y]] of back.entries()) {
    expect(Math.abs(x - ring[i][0])).toBeLessThan(0.0000051);
    expect(Math.abs(y - ring[i][1])).toBeLessThan(0.0000051);
  }
});
