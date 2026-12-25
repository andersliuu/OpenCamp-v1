import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const FILE = 'public/data/manifest.json';
/** What the app can show a date for: when its copy was taken from the source. */
export type Dated = 'land' | 'places' | 'services' | 'roads' | 'topo' | 'crags';

/** Notes when a source's saved copy was taken. A source that fails to refresh keeps its old date. */
export function setDate(key: Dated, iso: string, file = FILE): void {
  const manifest = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  writeFileSync(`${file}.tmp`, JSON.stringify({ ...manifest, dates: { ...manifest.dates, [key]: iso } }, null, 2));
  renameSync(`${file}.tmp`, file);
}
