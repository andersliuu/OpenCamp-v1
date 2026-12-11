import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAllFeatures } from './esri.ts';
import { CA_BBOX, SOURCES, type Source } from './sources.ts';

export interface ManifestEntry { key: string; url: string; featureCount: number; downloadedAt: string }

function writeAtomic(path: string, text: string) {
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
}

export async function downloadSource(src: Source, dir: string, fetchFn: typeof fetch = fetch): Promise<ManifestEntry> {
  const fc = await fetchAllFeatures(src, CA_BBOX, fetchFn);
  writeAtomic(join(dir, `${src.key}.geojson`), JSON.stringify(fc));

  const manifestPath = join(dir, 'manifest.json');
  const old: ManifestEntry[] = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
  const entry = { key: src.key, url: src.url, featureCount: fc.features.length, downloadedAt: new Date().toISOString() };
  writeAtomic(manifestPath, JSON.stringify([...old.filter((e) => e.key !== src.key), entry], null, 2));
  return entry;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync('data/raw', { recursive: true });
  for (const src of SOURCES) {
    const { featureCount } = await downloadSource(src, 'data/raw');
    console.log(`${src.key}: ${featureCount} features`);
  }
}
