// Snapshots of the data, kept as assets of GitHub releases tagged data-YYYY-MM-DD, so that git history does not grow with every refresh.
//   node scripts/snapshot.ts list
//   node scripts/snapshot.ts save                    pack what is here, upload it, and drop all but the newest 6
//   node scripts/snapshot.ts restore <date|latest> [folder]   put a snapshot back into this folder (default: here)
// Needs the gh command, signed in.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCES } from '../pipeline/sources.ts';

export const KEEP = 6;
/** Named one by one, so that nothing personal (my-spots.json) can ever ride along. The raw downloads are each source's last good copy. */
export const FILES = [
  ...['index.json', 'manifest.json', 'land.pmtiles', 'forest-roads.pmtiles', 'blm-routes.pmtiles', 'gazetteer.json', 'services.json', 'roads.pmtiles', 'topo.pmtiles', 'normals.json'].map((f) => `public/data/${f}`),
  ...SOURCES.map(({ key }) => `data/raw/${key}.geojson`), 'data/raw/manifest.json',
];
const gh = (...args: string[]) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

/** The data-YYYY-MM-DD tags among the repository's tags, newest first. */
export const snapshots = (tags: string[]) => tags.filter((tag) => /^data-\d{4}-\d\d-\d\d$/.test(tag)).sort().reverse();
export const toDrop = (tags: string[], keep = KEEP) => snapshots(tags).slice(keep);
const tags = () => gh('release', 'list', '--limit', '100', '--json', 'tagName', '--jq', '.[].tagName').trim().split('\n').filter(Boolean);

if (import.meta.main) {
  const [command, which = 'latest', folder = '.'] = process.argv.slice(2);
  if (command === 'list') console.log(snapshots(tags()).join('\n') || 'No snapshots yet.');
  else if (command === 'save') {
    const missing = FILES.filter((f) => !existsSync(f));
    if (missing.length) throw new Error(`Not saved, these are missing: ${missing.join(', ')}`);
    const { builtAt } = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'));
    const tag = `data-${new Date().toISOString().slice(0, 10)}`, file = `data/build/${tag}.tar.gz`;
    mkdirSync('data/build', { recursive: true });
    execFileSync('tar', ['-czf', file, ...FILES]);
    const notes = `The data behind the map as of this day, with each source's last good download. Land data from ${builtAt.slice(0, 10)}. Put it back with \`npm run publish:site -- --snapshot ${tag.slice(5)}\`.`;
    if (tags().includes(tag)) gh('release', 'upload', tag, file, '--clobber');
    else gh('release', 'create', tag, file, '--title', `Data snapshot ${tag.slice(5)}`, '--notes', notes, '--latest=false');
    for (const old of toDrop(tags())) gh('release', 'delete', old, '--yes', '--cleanup-tag');
    console.log(`Saved ${tag}. Kept: ${snapshots(tags()).join(', ')}`);
  } else if (command === 'restore') {
    const tag = which === 'latest' ? snapshots(tags())[0] : `data-${which}`;
    if (!tag) throw new Error('There is no snapshot to restore yet.');
    mkdirSync(join(folder, 'data/build'), { recursive: true });
    gh('release', 'download', tag, '--pattern', `${tag}.tar.gz`, '--dir', join(folder, 'data/build'), '--clobber');
    // Only the files a snapshot is made of are taken out, whatever the archive holds.
    execFileSync('tar', ['-xzf', join(folder, 'data/build', `${tag}.tar.gz`), '-C', folder, ...FILES]);
    console.log(`Restored ${tag} into ${folder}`);
  } else throw new Error('Usage: node scripts/snapshot.ts list | save | restore <date|latest> [folder]');
}
