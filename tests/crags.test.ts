import { expect, test } from 'vitest';
import { cragName, fetchAreas, fit, gradeRange, toCrags, type Area, type Post } from '../pipeline/crags.ts';
import { campOf, cragMarks, cragsAt, cragUrl, type Crag } from '../src/geo/crags.ts';

const area = (over: Partial<Area> & { lat?: number | null; lng?: number | null } = {}): Area => ({
  uuid: 'id-1', area_name: 'Test Wall', totalClimbs: 20, pathTokens: ['USA', 'California', 'Test Valley', 'Test Wall'],
  metadata: { lat: over.lat === undefined ? 36.123456 : over.lat, lng: over.lng === undefined ? -118.123456 : over.lng, leaf: true },
  aggregate: { byGrade: [{ label: '5.8', count: 12 }, { label: '5.10b', count: 8 }], byDiscipline: { sport: { total: 12 }, trad: { total: 8 }, tr: { total: 3 } } },
  ...Object.fromEntries(Object.entries(over).filter(([key]) => key !== 'lat' && key !== 'lng')),
});

test.each([[0, 'camp'], [2, 'camp'], [2.1, 'near'], [15, 'near'], [15.1, 'far'], [null, 'far']] as const)('open land %s miles away is "%s"', (miles, camp) => expect(campOf(miles)).toBe(camp));

test.each([
  [['5.10a', '5.6', '5.11c', '5.9+'], '5.6 to 5.11c'],
  [['V3', 'V0', 'V7', 'V-easy'], 'V-easy to V7'],
  [['5.10b', 'V4', '5.8', 'V1'], '5.8 to 5.10b, V1 to V4'],
  [['5.9'], '5.9'],
  [['5.10', '5.10a', '5.10d'], '5.10 to 5.10d'],
  [['5.9+', '5.9-', '5.9'], '5.9- to 5.9+'],
  [['V1-2', 'V1', 'V2', 'V0-1'], 'V0-1 to V2'], // a grade between two is between them
  [['Vb', 'V3'], 'Vb to V3'],
  [['A2', 'WI4', '5.?', '', 'Unknown', '4th', 'Easy 5th'], ''], // none it knows: no line, no crash
])('grades %j read "%s"', (labels, range) => expect(gradeRange(labels)).toBe(range));

test('a crag keeps its name, the area it is in, its counts, grades and distance to open land', () => {
  expect(toCrags([area()], () => 3.14159)).toEqual([[-118.12346, 36.12346, 'Test Wall', 'Test Valley', 20, 3.1, 12, 8, 0, '5.8 to 5.10b', 'id-1']]);
});

test('boulder problems are counted, and a crag with no grades or counts on record still shows', () => {
  const [boulder] = toCrags([area({ aggregate: { byGrade: [{ label: 'V2', count: 3 }], byDiscipline: { bouldering: { total: 3 }, sport: null } }, totalClimbs: 3 })], () => 0);
  expect(boulder.slice(4)).toEqual([3, 0, 0, 0, 3, 'V2', 'id-1']);
  expect(toCrags([area({ aggregate: null })], () => null)[0].slice(4)).toEqual([20, null, 0, 0, 0, '', 'id-1']);
  expect(toCrags([area({ aggregate: { byGrade: null, byDiscipline: null } })], () => null)).toHaveLength(1);
});

test('what is not a California crag with routes is dropped', () => {
  const asked: number[][] = [];
  const kept = toCrags([
    area({ uuid: 'parent', metadata: { lat: 36, lng: -118, leaf: false } }),
    area({ uuid: 'empty', totalClimbs: 0 }),
    area({ uuid: 'nowhere', lat: 0, lng: 0 }),
    area({ uuid: 'unplaced', lat: null }),
    area({ uuid: 'nevada', lat: 36.1, lng: -113.9 }),
    area({ uuid: 'pennsylvania', pathTokens: ['USA', 'Pennsylvania', 'California', 'Town Crag'] }),
    area({ uuid: 'kept' }),
  ], (p) => { asked.push(p); return 1; });
  expect(kept.map((crag) => crag[10])).toEqual(['kept']);
  expect(asked).toHaveLength(1); // the search for open land is slow: only for the ones kept
});

test('the crags with the most routes come first, and one right under California is in no smaller area', () => {
  const crags = toCrags([area({ uuid: 'small', totalClimbs: 2 }), area({ uuid: 'big', totalClimbs: 90, pathTokens: ['USA', 'California', 'Lone Rock'] })], () => 1);
  expect(crags.map((crag) => [crag[10], crag[3]])).toEqual([['big', ''], ['small', 'Test Valley']]);
});

test.each([
  ['6. Middle Cathedral Rock', 'Middle Cathedral Rock'], ['B. El Capitan', 'El Capitan'], ['Aj. Reed\'s Pinnacle', 'Reed\'s Pinnacle'], ['j. Hawk Dome', 'Hawk Dome'],
  ['(t) Eagle Pinnacle', 'Eagle Pinnacle'], ['* Castle Rock Area Bouldering', 'Castle Rock Area Bouldering'], ['**West Boulders', 'West Boulders'], ['. Outside the Park', 'Outside the Park'],
  ['K.  Public Sanitation Wall', 'Public Sanitation Wall'], ['Cookie Cliff, The', 'The Cookie Cliff'], ['Pit (West Side), The', 'The Pit (West Side)'], ['R. The Widow\'s Tears Area', 'The Widow\'s Tears Area'],
  // Not an order in a guidebook: a title, or somebody's initials.
  ['Mt. Gorgeous', 'Mt. Gorgeous'], ['St. Helena Wall', 'St. Helena Wall'], ['Dr. Seuss Boulder', 'Dr. Seuss Boulder'], ['P.T. Barnum Wall', 'P.T. Barnum Wall'], ['E.Z. Wall', 'E.Z. Wall'],
  ['L. Ron Hubbard\'s Boulder', 'L. Ron Hubbard\'s Boulder'], ['8-Dostie', '8-Dostie'], ['5.10 Wall', '5.10 Wall'], ['Main Wall', 'Main Wall'], ['*', '*'],
])('"%s" is shown as "%s"', (stored, shown) => expect(cragName(stored)).toBe(shown));

test('names and areas are cleaned on the way in', () => {
  expect(toCrags([area({ area_name: '2. Southwest Face', pathTokens: ['USA', 'California', 'Yosemite', 'B. El Capitan', '2. Southwest Face'] })], () => 7)[0].slice(2, 4)).toEqual(['Southwest Face', 'El Capitan']);
});

const crag = (routes: number, id = `c${routes}`): Crag => [-118, 36, 'A', 'B', routes, 1, routes, 0, 0, '', id];

test('everything is kept up to the limit; past it, only crags with more than 15 routes', () => {
  const crags = [crag(40), crag(16), crag(15), crag(1)];
  expect(fit(crags, 4)).toEqual({ all: true, crags });
  expect(fit(crags, 3)).toEqual({ all: false, crags: [crag(40), crag(16)] });
});

test('the crags at a place are found again by it, to five decimals: all of them', () => {
  const crags: Crag[] = [crag(3), [-118.12346, 36.12346, 'Here', '', 5, 0, 5, 0, 0, '', 'here'], [-118.12346, 36.12346, 'Also here', '', 2, 0, 2, 0, 0, '', 'also']];
  expect(cragsAt(crags, [-118.123461, 36.123459]).map((c) => c[10])).toEqual(['here', 'also']);
  expect(cragsAt(crags, [-118.1235, 36.1235])).toEqual([]);
  expect(cragUrl('abc-123')).toBe('https://openbeta.io/area/abc-123');
});

test('crags on exactly the same point become one mark, with their number, their routes together and the name of the area most of them are in', () => {
  const at = (name: string, where: string, routes: number, lng = -118.5, miles: number | null = 1): Crag => [lng, 36.5, name, where, routes, miles, routes, 0, 0, '', name];
  const crags = [at('Big Wall', 'Williamson Rock', 10), at('Alone', 'Elsewhere', 9, -118.6, 20), at('Stream Wall', 'Williamson Rock', 4), at('Pyramid', 'The Pyramid', 3), at('Nearby', 'Williamson Rock', 2, -118.50002)];
  expect(cragMarks(crags)).toEqual([
    { at: [-118.5, 36.5], i: 0, n: 3, routes: 17, name: 'Williamson Rock', camp: 'camp' },
    { at: [-118.6, 36.5], i: 1, n: 1, routes: 9, name: 'Alone', camp: 'far' },
    { at: [-118.50002, 36.5], i: 4, n: 1, routes: 2, name: 'Nearby', camp: 'camp' }, // two metres off is another place
  ]);
  // No area on record: the largest crag names the place.
  expect(cragMarks([at('First', '', 5), at('Second', '', 1)])[0].name).toBe('First');
});

const pages = (all: Area[]): Post => async (_, { offset }) => ({ data: { areas: all.slice(offset, offset + 2) } });
const five = [1, 2, 3, 4, 5].map((n) => area({ uuid: `id-${n}` }));

test('the download asks page after page until one comes back short', async () => {
  const asked: number[] = [];
  const post: Post = (query, variables) => { asked.push(variables.offset); return pages(five)(query, variables); };
  expect((await fetchAreas(post, 2)).map((a) => a.uuid)).toEqual(['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);
  expect(asked).toEqual([0, 2, 4]);
});

test('a last page that is exactly full is followed by an empty one', async () => {
  expect(await fetchAreas(pages(five.slice(0, 4)), 2)).toHaveLength(4);
});

test('an area that shows up on two pages is kept once', async () => {
  expect((await fetchAreas(pages([five[0], five[1], five[1], five[2]]), 2)).map((a) => a.uuid)).toEqual(['id-1', 'id-2', 'id-3']);
});

test('a repeat means the list shifted between pages, so another may be missing: it is all asked again, and both rounds count', async () => {
  // The first round misses id-3 and sees id-2 twice; the second is in order.
  let round = 0;
  const shifted = [five[0], five[1], five[1], five[3], five[4]];
  const post: Post = (query, variables) => { if (variables.offset === 0) round++; return pages(round === 1 ? shifted : five)(query, variables); };
  expect((await fetchAreas(post, 2)).map((a) => a.uuid).sort()).toEqual(['id-1', 'id-2', 'id-3', 'id-4', 'id-5']);
  expect(round).toBe(2);
});

test('an error halfway stops the download: a third of California is never passed on', async () => {
  const post: Post = async (query, variables) => (variables.offset === 2 ? { errors: [{ message: 'Internal server error' }] } : pages(five)(query, variables));
  await expect(fetchAreas(post, 2)).rejects.toThrow(/Internal server error/);
  await expect(fetchAreas(async () => ({}), 2)).rejects.toThrow(/no areas/i);
});
