import { expect, test } from 'vitest';
import { fetchAreas, fit, gradeRange, toCrags, type Area, type Post } from '../pipeline/crags.ts';
import { campOf, cragAt, cragUrl, type Crag } from '../src/geo/crags.ts';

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
  [['A2', 'WI4', '5.?', ''], ''], // none it knows: no line, no crash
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

const crag = (routes: number, id = `c${routes}`): Crag => [-118, 36, 'A', 'B', routes, 1, routes, 0, 0, '', id];

test('everything is kept up to the limit; past it, only crags with more than 15 routes', () => {
  const crags = [crag(40), crag(16), crag(15), crag(1)];
  expect(fit(crags, 4)).toEqual({ all: true, crags });
  expect(fit(crags, 3)).toEqual({ all: false, crags: [crag(40), crag(16)] });
});

test('a crag is found again by its place, to five decimals', () => {
  const crags: Crag[] = [crag(3), [-118.12346, 36.12346, 'Here', '', 5, 0, 5, 0, 0, '', 'here']];
  expect(cragAt(crags, [-118.123461, 36.123459])).toBe(1);
  expect(cragAt(crags, [-118.1235, 36.1235])).toBe(-1);
  expect(cragUrl('abc-123')).toBe('https://openbeta.io/area/abc-123');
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

test('an error halfway stops the download: a third of California is never passed on', async () => {
  const post: Post = async (query, variables) => (variables.offset === 2 ? { errors: [{ message: 'Internal server error' }] } : pages(five)(query, variables));
  await expect(fetchAreas(post, 2)).rejects.toThrow(/Internal server error/);
  await expect(fetchAreas(async () => ({}), 2)).rejects.toThrow(/no areas/i);
});
