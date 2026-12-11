import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { downloadSource } from '../pipeline/download.ts';
import type { Source } from '../pipeline/sources.ts';

const src: Source = { key: 'blm', url: 'https://example.test/MapServer/2', where: '1=1', outFields: ['OBJECTID'], nameField: 'OBJECTID' };
const json = (body: unknown) => new Response(JSON.stringify(body));
const good = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (!url.includes('/query')) return json({ advancedQueryCapabilities: { supportsPagination: true } });
  if (url.includes('returnCountOnly')) return json({ count: 1 });
  return json({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { OBJECTID: 1 }, geometry: null }] });
}) as unknown as typeof fetch;
const broken = (async () => json({ error: { code: 500 } })) as unknown as typeof fetch;

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'blm-'))));
afterEach(() => rmSync(dir, { recursive: true }));

test('a good download writes the file and one manifest entry, even when run twice', async () => {
  await downloadSource(src, dir, good);
  await downloadSource(src, dir, good);
  expect(readdirSync(dir).sort()).toEqual(['blm.geojson', 'manifest.json']);
  expect(JSON.parse(readFileSync(join(dir, 'blm.geojson'), 'utf8')).features).toHaveLength(1);
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  expect(manifest).toEqual([{ key: 'blm', url: src.url, featureCount: 1, downloadedAt: expect.any(String) }]);
});

test('a failed download leaves the existing file untouched', async () => {
  writeFileSync(join(dir, 'blm.geojson'), 'GOOD');
  await expect(downloadSource(src, dir, broken)).rejects.toThrow(src.url);
  expect(readFileSync(join(dir, 'blm.geojson'), 'utf8')).toBe('GOOD');
  expect(readdirSync(dir)).toEqual(['blm.geojson']);
});
