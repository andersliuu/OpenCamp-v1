// Snapshots of the data, kept as assets of GitHub releases tagged data-YYYY-MM-DD, so that git history does not grow with every refresh.
//   node scripts/snapshot.ts list
//   node scripts/snapshot.ts save                    pack what is here, upload it, and drop all but the newest 6
//   node scripts/snapshot.ts restore <date|latest> [folder]   put a snapshot back into this folder (default: here)
// Needs the gh command, signed in.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCES } from '../pipeline/sources.ts';

export const KEEP = 6;
/** Named one by one, so that nothing personal (my-spots.json) can ever ride along. The raw downloads are each source's last good copy. */
export const FILES = [
  ...['index.json', 'manifest.json', 'land.pmtiles', 'forest-roads.pmtiles', 'blm-routes.pmtiles', 'gazetteer.json', 'services.json', 'roads.pmtiles', 'topo.pmtiles', 'normals.json'].map((f) => `public/data/${f}`),
  ...SOURCES.map(({ key }) => `data/raw/${key}.geojson`), 'data/raw/manifest.json',
];
/** Saved when they are there, and never needed: the climbing crags came later than the first snapshots, and their download may not have worked yet. */
export const OPTIONAL = ['public/data/crags.json', 'data/raw/crags.json'];
/** The files a snapshot really holds, out of those one may hold: tar stops at a name it cannot find. listing is what `tar -tzf` prints. */
export function inArchive(files: string[], listing: string): string[] {
  const held = new Set(listing.split('\n').map((line) => line.trim().replace(/^\.\//, '')));
  return files.filter((file) => held.has(file));
}
/** The date kept in manifest.json for each file a snapshot may lack. */
const DATED: Record<string, string> = { 'public/data/crags.json': 'crags' };
type Manifest = { dates?: Record<string, string> } & Record<string, unknown>;
/** A file the snapshot lacks stays as it was before the restore, so its date must stay too: the snapshot's own manifest does not know the file. */
export function withKeptDates(restored: Manifest, before: Manifest | null, held: string[]): Manifest {
  const kept = Object.entries(DATED).filter(([file, key]) => !held.includes(file) && before?.dates?.[key]).map(([, key]) => [key, before!.dates![key]]);
  return kept.length ? { ...restored, dates: { ...restored.dates, ...Object.fromEntries(kept) } } : restored;
}
const gh = (...args: string[]) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

/** The data-YYYY-MM-DD tags among the repository's tags, newest first. */
export const snapshots = (tags: string[]) => tags.filter((tag) => /^data-\d{4}-\d\d-\d\d$/.test(tag)).sort().reverse();
export const toDrop = (tags: string[], keep = KEEP) => snapshots(tags).slice(keep);
const tags = () => gh('release', 'list', '--limit', '100', '--json', 'tagName', '--jq', '.[].tagName').trim().split('\n').filter(Boolean);
/** The tags whose release still holds its file: an upload that fails halfway leaves the release empty. */
const filled = () => gh('api', 'repos/{owner}/{repo}/releases?per_page=100', '--jq', '.[] | select(any(.assets[]; .state == "uploaded")) | .tag_name').trim().split('\n').filter(Boolean);

if (import.meta.main) {
  const [command, which = 'latest', folder = '.'] = process.argv.slice(2);
  if (command === 'list') console.log(snapshots(tags()).join('\n') || 'No snapshots yet.');
  else if (command === 'save') {
    const missing = FILES.filter((f) => !existsSync(f));
    if (missing.length) throw new Error(`Not saved, these are missing: ${missing.join(', ')}`);
    const { builtAt } = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'));
    const tag = `data-${new Date().toISOString().slice(0, 10)}`, file = `data/build/${tag}.tar.gz`;
    mkdirSync('data/build', { recursive: true });
    execFileSync('tar', ['-czf', file, ...FILES, ...OPTIONAL.filter((f) => existsSync(f))]);
    const notes = `The data behind the map as of this day, with each source's last good download. Land data from ${builtAt.slice(0, 10)}. Put it back with \`npm run publish:site -- --snapshot ${tag.slice(5)}\`.`;
    if (tags().includes(tag)) gh('release', 'upload', tag, file, '--clobber');
    else gh('release', 'create', tag, file, '--title', `Data snapshot ${tag.slice(5)}`, '--notes', notes, '--latest=false');
    for (const old of toDrop(tags())) gh('release', 'delete', old, '--yes', '--cleanup-tag');
    console.log(`Saved ${tag}. Kept: ${snapshots(tags()).join(', ')}`);
  } else if (command === 'restore') {
    const tag = which === 'latest' ? snapshots(filled())[0] : `data-${which}`;
    if (!tag) throw new Error('There is no snapshot to restore yet.');
    mkdirSync(join(folder, 'data/build'), { recursive: true });
    gh('release', 'download', tag, '--pattern', `${tag}.tar.gz`, '--dir', join(folder, 'data/build'), '--clobber');
    // Only the files a snapshot is made of are taken out, whatever the archive holds. What an older snapshot lacks stays as the commit has it.
    const archive = join(folder, 'data/build', `${tag}.tar.gz`), manifest = join(folder, 'public/data/manifest.json');
    const before = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : null;
    const held = inArchive([...FILES, ...OPTIONAL], execFileSync('tar', ['-tzf', archive], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    execFileSync('tar', ['-xzf', archive, '-C', folder, ...held]);
    writeFileSync(manifest, JSON.stringify(withKeptDates(JSON.parse(readFileSync(manifest, 'utf8')), before, held), null, 2));
    console.log(`Restored ${tag} into ${folder}`);
  } else throw new Error('Usage: node scripts/snapshot.ts list | save | restore <date|latest> [folder]');
}
