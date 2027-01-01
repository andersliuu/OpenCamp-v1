import { expect, test } from 'vitest';
import { tilesOver } from '../pipeline/basemap.ts';
import { toNormals } from '../pipeline/normals.ts';
import { WORK } from '../pipeline/process.ts';
import { KEPT, runSteps } from '../scripts/refresh.ts';
import { FILES, inArchive, OPTIONAL, snapshots, toDrop, withKeptDates } from '../scripts/snapshot.ts';
import { deadPages, ending } from '../scripts/watch-rules.ts';
import { typical } from '../src/normals.ts';

test('a source that fails keeps its last good copy, and the others are still refreshed', () => {
  const ran: string[] = [];
  const { lines, failed } = runSteps([
    ['Place names', () => { ran.push('names'); }],
    ['Topo map copy', () => { throw new Error('Tile 9/88/197: HTTP 503\nmore detail'); }],
    ['Main roads', () => { ran.push('roads'); }],
  ]);
  expect(ran).toEqual(['names', 'roads']);
  expect(failed).toEqual(['Topo map copy']);
  expect(lines).toEqual(['- Place names: refreshed', '- Topo map copy: **failed, the last good copy stays**. Tile 9/88/197: HTTP 503', '- Main roads: refreshed']);
});

test('only the six newest snapshots are kept, and nothing that is not a snapshot is ever dropped', () => {
  const tags = ['v1.3.1', 'data-2026-07-03', 'data-2026-12-03', 'data-2026-08-03', 'data-2026-09-03', 'v1.4.0', 'data-2026-10-03', 'data-2026-11-03', 'data-2026-06-03', 'data-old'];
  expect(snapshots(tags)[0]).toBe('data-2026-12-03');
  expect(toDrop(tags)).toEqual(['data-2026-06-03']);
  expect(toDrop(tags.slice(0, 5))).toEqual([]);
});

test('a snapshot can never carry saved places', () => {
  expect(FILES.filter((f) => /spot|place/i.test(f))).toEqual([]);
  expect(FILES).toContain('public/data/index.json');
  expect(FILES).toContain('data/raw/blm.geojson');
});

test('a snapshot from before the crags existed still restores, and one is still saved when OpenBeta never answered', () => {
  // tar stops at a name the archive lacks, and both publishing and the monthly refresh start from a snapshot.
  const listing = 'public/data/index.json\npublic/data/manifest.json\ndata/raw/blm.geojson\nsomething/else.txt\n';
  expect(inArchive([...FILES, ...OPTIONAL], listing)).toEqual(['public/data/index.json', 'public/data/manifest.json', 'data/raw/blm.geojson']);
  expect(OPTIONAL).toEqual(['public/data/crags.json', 'data/raw/crags.json']);
  expect(FILES.filter((f) => /crags/.test(f))).toEqual([]); // never required
  expect(OPTIONAL.filter((f) => /spot|place/i.test(f))).toEqual([]);
});

test('the crags an older snapshot lacks keep their date as well; a snapshot that has them brings its own', () => {
  const restored = { builtAt: '2026-12-11', dates: { land: '2026-12-11', topo: '2026-12-22' } }, before = { builtAt: 'x', dates: { land: '2026-12-01', crags: '2026-12-25' } };
  expect(withKeptDates(restored, before, ['public/data/index.json'])).toEqual({ builtAt: '2026-12-11', dates: { land: '2026-12-11', topo: '2026-12-22', crags: '2026-12-25' } });
  expect(withKeptDates({ ...restored, dates: { ...restored.dates, crags: '2027-01-03' } }, before, ['public/data/crags.json']).dates!.crags).toBe('2027-01-03');
  expect(withKeptDates(restored, null, [])).toBe(restored);
  expect(withKeptDates(restored, { dates: {} }, [])).toBe(restored);
});

test('rules to recheck: ended, or ending within 45 days, soonest first', () => {
  const rules = [{ name: 'far', sourceUrl: 'a', expires: '2028-01-01' }, { name: 'soon', sourceUrl: 'b', expires: '2027-01-31' }, { name: 'ended', sourceUrl: 'c', expires: '2023-03-17' }, { name: 'no end', sourceUrl: 'd' }, { name: 'day 46', sourceUrl: 'e', expires: '2027-02-05' }];
  expect(ending(rules, '2026-12-21').map((r) => r.name)).toEqual(['ended', 'soon']);
});

test('a rule page that stops answering is reported, after a second try', async () => {
  let calls = 0;
  const get = (async (url: string) => { calls++; return new Response('', { status: url.includes('gone') ? 404 : 200 }); }) as unknown as typeof fetch;
  expect(await deadPages(['https://x.test/ok', 'https://x.test/gone'], get, 0)).toEqual(['https://x.test/gone (HTTP 404)']);
  expect(calls).toBe(3);
});

test('the saved base map covers every tile that touches the area, at each zoom', () => {
  const everywhere = tilesOver(() => true, [-124.48, 32.53, -114.13, 42.01], 5, 6);
  expect(everywhere.filter(([z]) => z === 5)).toEqual([[5, 4, 11], [5, 4, 12], [5, 5, 11], [5, 5, 12]]);
  expect(tilesOver(([w]) => w < -125, [-124.48, 32.53, -114.13, 42.01], 5, 5)).toEqual([[5, 4, 11], [5, 4, 12]]);
});

test('climate normals: only stations in the area with all twelve months, in whole °F and feet', () => {
  const months = (id: string, skip = 0) => Array.from({ length: 12 }, (_, m) => (m + 1 === skip ? '' : `${id},${String(m + 1).padStart(2, '0')},99,99,    50.0, ,S,30,    ${60 + m}.6, ,S,30,    ${30 + m}.4, ,S,30,    30.0, ,S,30`)).filter(Boolean);
  const table = ['GHCN_ID,month,day,hour,MLY-TAVG-NORMAL,meas_flag_MLY-TAVG-NORMAL,comp_flag_MLY-TAVG-NORMAL,years_MLY-TAVG-NORMAL,MLY-TMAX-NORMAL,meas_flag_MLY-TMAX-NORMAL,comp_flag_MLY-TMAX-NORMAL,years_MLY-TMAX-NORMAL,MLY-TMIN-NORMAL,meas_flag_MLY-TMIN-NORMAL,comp_flag_MLY-TMIN-NORMAL,years_MLY-TMIN-NORMAL,MLY-DUTR-NORMAL',
    ...months('USW00023157'), ...months('USC00040000', 7), ...months('USC00999999')].join('\n');
  const inventory = ['USW00023157  37.3711 -118.3581 1250.3 CA BISHOP AP                      GSN     72480', 'USC00040000  36.0000 -118.0000  100.0 CA ELEVEN MONTHS                         ', 'USC00999999  44.2325  -79.7811  246.0 ON FAR AWAY                              '].join('\n');
  const stations = toNormals(inventory, table, [-125, 32, -114, 42.5]);
  expect(stations).toEqual([[-118.358, 37.371, 4102, 'Bishop Airport', [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41], [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]]]);
  expect(typical(stations, [-118.4, 37.4], new Date(2026, 11, 21))).toMatchObject({ low: 41, high: 72, month: 'December', station: 'Bishop Airport', feet: 4102 });
  expect(typical([], [-118.4, 37.4])).toBeNull();
});

test('the copy the refresh compares with is not in the folder the land step empties', () => {
  expect(`${KEPT}/`.startsWith(`${WORK}/`)).toBe(false);
});
