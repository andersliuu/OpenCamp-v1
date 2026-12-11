import { expect, test } from 'vitest';
import { Gazetteer } from '../src/search/gazetteer.ts';

const rows: [string, string, string][] = [
  ['Lone Pine Creek', 'Stream', 'Inyo'], ['Lone Pine', 'Flat', 'Modoc'], ['Lone Pine', 'Populated Place', 'Inyo'], ['Lone Pine Peak', 'Summit', 'Inyo'], ['Lone Pine Station', 'Populated Place', 'Inyo'],
  ['Pine Mountain', 'Summit', 'Kern'], ['Pinecrest', 'Populated Place', 'Tuolumne'], ['Trona', 'Populated Place', 'San Bernardino'], ['Mammoth Lakes', 'Populated Place', 'Mono'], ['Mammoth Mountain', 'Summit', 'Mono'],
  ['Barstow', 'Populated Place', 'San Bernardino'], ['Bishop', 'Populated Place', 'Inyo'], ['Bishop Creek', 'Stream', 'Inyo'], ['Independence', 'Populated Place', 'Inyo'], ['Big Pine', 'Populated Place', 'Inyo'],
  ['Amboy', 'Populated Place', 'San Bernardino'], ['Amboy Crater', 'Crater', 'San Bernardino'], ['Mono Lake', 'Lake', 'Mono'], ['Owens Lake', 'Lake', 'Inyo'], ['Needles', 'Populated Place', 'San Bernardino'],
];
const kinds = [...new Set(rows.map((r) => r[1]))], counties = [...new Set(rows.map((r) => r[2]))];
const gazetteer = new Gazetteer({ kinds, counties, places: rows.map(([n, k, c], i) => [n, kinds.indexOf(k), counties.indexOf(c), -118 - i / 100, 36]) });
const labels = (q: string) => gazetteer.search(q).map((r) => r.label);

test('an exact match ranks first, and the town outranks a minor feature of the same name', () => {
  expect(gazetteer.search('lone pine')[0]).toEqual({ label: 'Lone Pine', detail: 'Populated Place, Inyo County', lngLat: [-118.02, 36], source: 'gazetteer' });
});

test('a prefix matches', () => {
  expect(labels('lone p')[0]).toBe('Lone Pine');
});

test.each([['Barstw'], ['Barstew'], ['Barsotw'], ['lone pnie'], ['Needels']])('%s still matches despite the typo', (q) => {
  expect(labels(q)[0]).toMatch(/Barstow|Lone Pine|Needles/);
});

test('two-letter typos are only tried when nothing closer matches', () => {
  expect(labels('trona')).toEqual(['Trona']);
  const near = new Gazetteer({ kinds: ['Populated Place'], counties: ['Inyo'], places: [['Barsug', 0, 0, -118, 36], ['Barstow', 0, 0, -117, 35]] });
  expect(near.search('barstw').map((r) => r.label)).toEqual(['Barstow']);
});

test('every word must match', () => {
  expect(labels('mammoth mountain')).toEqual(['Mammoth Mountain']);
});

test('nonsense finds nothing', () => {
  expect(labels('zzzzqqq')).toEqual([]);
});
