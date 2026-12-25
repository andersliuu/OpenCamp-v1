import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchAllFeatures } from './esri.ts';
import { STATE_BBOX, SOURCES, type Source } from './sources.ts';

const ACCEPT_ANY_COUNT = process.env.ACCEPT_COUNTS === '1';

export interface ManifestEntry { key: string; url: string; featureCount: number; downloadedAt: string }

function writeAtomic(path: string, text: string) {
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
}

export async function downloadSource(src: Source, dir: string, fetchFn: typeof fetch = fetch): Promise<ManifestEntry> {
  const fc = await fetchAllFeatures(src, STATE_BBOX, fetchFn);
  const manifestPath = join(dir, 'manifest.json');
  const old: ManifestEntry[] = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
  // A server that answers with half its records, or twice as many, is treated like one that does not answer.
  const before = old.find((e) => e.key === src.key)?.featureCount;
  if (before !== undefined && !ACCEPT_ANY_COUNT && Math.abs(fc.features.length - before) > Math.max(2, before * 0.2)) {
    throw new Error(`${src.key} went from ${before} features to ${fc.features.length}. If that is right, run again with ACCEPT_COUNTS=1.`);
  }
  writeAtomic(join(dir, `${src.key}.geojson`), JSON.stringify(fc));

  const entry = { key: src.key, url: src.url, featureCount: fc.features.length, downloadedAt: new Date().toISOString() };
  writeAtomic(manifestPath, JSON.stringify([...old.filter((e) => e.key !== src.key), entry], null, 2));
  return entry;
}

/** Downloads each source. One that fails keeps its last good copy and its old date, and the rest carry on. Returns what failed. */
export async function downloadAll(sources: Source[], dir: string, fetchFn: typeof fetch = fetch, log: (line: string) => void = console.log): Promise<string[]> {
  const failed: string[] = [];
  for (const src of sources) {
    try {
      const { featureCount } = await downloadSource(src, dir, fetchFn);
      log(`${src.key}: ${featureCount} features`);
    } catch (error) {
      // A source never downloaded before leaves nothing to fall back on.
      if (!existsSync(join(dir, `${src.key}.geojson`))) throw error;
      failed.push(src.key);
      log(`${src.key}: FAILED, keeping the last good copy. ${(error as Error).message}`);
    }
  }
  return failed;
}

// node pipeline/download.ts [key ...]: all sources, or only the ones named.
if (import.meta.main) {
  mkdirSync('data/raw', { recursive: true });
  const keys = process.argv.slice(2);
  const failed = await downloadAll(SOURCES.filter((src) => !keys.length || keys.includes(src.key)), 'data/raw');
  writeAtomic('data/raw/failed.json', JSON.stringify(failed));
}
