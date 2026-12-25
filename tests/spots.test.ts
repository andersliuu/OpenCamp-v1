import { distance } from '@turf/turf';
import { expect, test } from 'vitest';
import { bestMatch, campgroundRules, googleHint, mergeSaved, parseCsv, parseList, parseStarred, parseUnresolved, pinCoords, toCsv } from '../pipeline/spots.ts';
import type { LngLat } from '../src/types.ts';

// Invented places: real saved ones do not belong in the repository.
const place = (id: string) => `https://www.google.com/maps/place/X/data=!4m2!3m1!1s0x80c2c75ddc27da13:${id}`;
const PIN = 'https://www.google.com/maps/search/35.5,-117.25';

test('CSV: quotes, commas, line breaks in cells, BOM, CRLF and blank rows', () => {
  const text = '﻿Title,Note,URL\r\n,,\r\n"1°2\'3.4""N","a, b\nc",u\r\nPlain,,v';
  expect(parseCsv(text)).toEqual([{ Title: '1°2\'3.4"N', Note: 'a, b\nc', URL: 'u' }, { Title: 'Plain', Note: '', URL: 'v' }]);
  expect(parseCsv('')).toEqual([]);
});

test('CSV: what is written reads back the same', () => {
  const rows = [['Title', 'URL'], ['a "b", c', 'x\ny'], ['', 'z']];
  expect(parseCsv(toCsv(rows))).toEqual([{ Title: 'a "b", c', URL: 'x\ny' }, { Title: '', URL: 'z' }]);
});

test.each<[string, LngLat | null]>([
  [PIN, [-117.25, 35.5]],
  ['https://www.google.com/maps/search/35.5,+-117.25?hl=en', [-117.25, 35.5]],
  ['https://www.google.com/maps/search/cafe', null],
  ['https://www.google.com/maps/search/95,-117', null],
  [place('0x1'), null],
])('pin coordinates in %s', (url, expected) => expect(pinCoords(url)).toEqual(expected));

test('a Google place ID says roughly where the place is', () => {
  const hint = (id: string) => googleHint(`https://www.google.com/maps/place/X/data=!4m2!3m1!1s${id}`)!;
  // Two landmarks on different faces of the S2 cube. Google's own position can be a few km off.
  expect(distance(hint('0x47e66e2964e34e2d:0x8ddca9ee380ef7e0'), [2.2945, 48.8584])).toBeLessThan(4); // Eiffel Tower
  expect(distance(hint('0x80c2c75ddc27da13:0xe22fdf6f254608f4'), [-118.2437, 34.0522])).toBeLessThan(8); // Los Angeles
  expect(googleHint('https://www.google.com/maps/place//data=!4m2!3m1!1s0x0:0x2c')).toBeNull();
  expect(googleHint(PIN)).toBeNull();
});

test('a list: name, note, comment, and coordinates only for pins', () => {
  expect(parseList(`Title,Note,URL,Tags,Comment\n,,,,\nA,n,"${PIN}",,c\nB,,${place('0x1')},,\n`, 'Mine')).toEqual([
    { name: 'A', lists: ['Mine'], note: 'n\nc', url: PIN, lngLat: [-117.25, 35.5] },
    { name: 'B', lists: ['Mine'], note: '', url: place('0x1'), lngLat: null },
  ]);
});

test('starred places; 0,0 means unknown', () => {
  const feature = (coordinates: number[]) => ({ geometry: { coordinates }, properties: { google_maps_url: 'http://maps.google.com/?cid=26', location: { name: 'S' } } });
  const found = parseStarred(JSON.stringify({ features: [feature([-120, 40]), feature([0, 0])] }));
  expect(found[0]).toEqual({ name: 'S', lists: ['Starred places'], note: '', url: 'http://maps.google.com/?cid=26', lngLat: [-120, 40] });
  expect(found[1].lngLat).toBeNull();
});

test('a place in several lists becomes one spot, starred coordinates included; web links are dropped', () => {
  const saved = (list: string, url: string, lngLat: LngLat | null = null) => ({ name: 'A', lists: [list], note: '', url, lngLat });
  const merged = [...mergeSaved([saved('One', place('0x1a')), saved('Two', place('0x1a')), saved('Star', 'http://maps.google.com/?cid=26', [-120, 40]), saved('One', 'https://example.com/a.jpg')]).values()];
  expect(merged).toEqual([{ name: 'A', lists: ['One', 'Two', 'Star'], note: '', url: place('0x1a'), lngLat: [-120, 40] }]);
});

test.each<[string, string, string, number, boolean]>([
  ['Mt. Test Campground', 'Mount Test', 'Campground', 0.01, true],
  ['Test (Ghost Town)', 'Test', 'hamlet', 0.01, true],
  ['Test Creek Campground', 'Test Creek', 'Stream', 0.001, false],
  ['Test Trailhead', 'Test', 'Summit', 0.001, false],
  ['Test Peak', 'Test Peak', 'Summit', 0.5, false], // the same name, 55 km away
])('"%s" against "%s" (%s), %f degrees off: %s', (name, candidate, kind, off, accepted) => {
  const lngLat: LngLat = [-118, 35 + off];
  expect(bestMatch(name, [-118, 35], [{ name: candidate, kind, lngLat }])?.lngLat).toEqual(accepted ? lngLat : undefined);
});

test('of two good matches, the closer one wins', () => {
  const at = (lat: number) => ({ name: 'Test', kind: '', lngLat: [-118, lat] as LngLat });
  expect(bestMatch('Test', [-118, 35], [at(35.01), at(35.001)])!.lngLat).toEqual([-118, 35.001]);
});

test('unresolved.csv: filled rows are read, empty ones skipped, half-filled or impossible ones refused', () => {
  const file = (lat: string, lon: string) => `Title,List,URL,lat,lon\nA,L,${place('0x1a')},${lat},${lon}\n`;
  expect(parseUnresolved(file('35.5', '-117.25')).coords).toEqual(new Map([['26', [-117.25, 35.5]]]));
  expect(parseUnresolved(file('', '')).filled).toEqual([]);
  for (const [lat, lon] of [['35.5', ''], ['', '-117'], ['-117', '35.5'], ['x', '1']]) expect(() => parseUnresolved(file(lat, lon))).toThrow(/"A" needs/);
});

test.each<[string, string | undefined, boolean, string[]]>([
  ['Test Flat', undefined, true, ['blm-point']],
  ['Test Flat', 'camp_site', false, ['geocoder']],
  ['Test Flat', 'caravan_site', false, ['geocoder']],
  ['Test Flat', 'peak', false, []],
  ['Test Campground', undefined, false, ['title']],
  ['Test Campgrounds Area', undefined, false, ['title']],
  ['Test RV Park', undefined, false, ['title']],
  ['TEST RV RESORT', undefined, false, ['title']],
  ['Lower Test Camp', undefined, false, ['title']],
  ['Test Campus', undefined, false, []], // not a whole word
  ['Campbell Peak', undefined, false, []],
  ['Test Campground', 'camp_site', true, ['blm-point', 'geocoder', 'title']],
  ['Test Dispersed Campground', 'camp_site', true, []], // dispersed beats every rule
])('campground rules for "%s" (%s, near a BLM campground: %s): %j', (title, kind, near, rules) => {
  expect(campgroundRules(title, kind, near)).toEqual(rules);
});
