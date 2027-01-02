import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Browsers that saved a California map from before January 2027 open that map at this address too, and it then asks this folder for its own script,
 * by one of these names. So each name holds a few lines that put the old map's worker away and load the page again, this time from the site.
 * The next visit to California saves it afresh. Saved spots are kept.
 */
const CALIFORNIA = [
  'index-0FoEd8hI.js', 'index-4b6JhPwP.js', 'index-9-GtIykY.js', 'index-B0B4sCBH.js', 'index-B17osIj7.js', 'index-B35q7eau.js',
  'index-BJwuqP5H.js', 'index-C8TshDD0.js', 'index-CNsnYUAL.js', 'index-C_kouVVD.js', 'index-CbsgFgQ0.js', 'index-D-4jNRLW.js',
  'index-D005PTlx.js', 'index-D6eiAotB.js', 'index-D8Cg7DuM.js', 'index-D9yzj2Vk.js', 'index-DB4eUJ2e.js', 'index-DHSck-3A.js',
  'index-D_JwY95W.js', 'index-DeUPCJBz.js', 'index-DfZNFNxs.js', 'index-DxFZrW3j.js', 'index-kiOGpPZC.js', 'index-nVQ1tmFL.js',
  'index-tLoE9CXl.js',
];
const LEAVE = `const old = (await navigator.serviceWorker.getRegistrations()).filter(({ scope }) => location.href.startsWith(scope) && !scope.includes('/nevada/'));
await Promise.all(old.map((registration) => registration.unregister()));
if (old.length) location.reload();
`;

/** Keeps my saved places out of the build, and writes sw.js with the hash of every built file and a version made from them. */
function offline(): Plugin {
  let dir = '';
  return {
    name: 'offline',
    apply: 'build',
    configResolved(config) { dir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      rmSync(join(dir, 'data/my-spots.json'), { force: true }); // personal, and a build may be published; npm run dev still shows them
      const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
        // Browsers take woff2.
        .filter((f) => statSync(join(dir, f)).isFile() && !/^(sw\.js|\..*|index\.html|.*\.woff)$/.test(f)).sort();
      const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
      const hashes = JSON.stringify(Object.fromEntries([['./', 'index.html'], ...files.map((f) => [`./${f}`, f])].map(([url, f]) => [url, sha(readFileSync(join(dir, f)))])));
      const worker = readFileSync('src/sw.js', 'utf8');
      writeFileSync(join(dir, 'sw.js'), worker.replace('__VERSION__', sha(hashes + worker).slice(0, 12)).replace('__FILES__', hashes));
      for (const name of CALIFORNIA) writeFileSync(join(dir, 'assets', name), LEAVE); // not in the worker's list: this map never asks for them
    },
  };
}

export default defineConfig({
  base: './',
  // A port of its own, so that saved spots and the offline copy never mix with the California edition's on 5173.
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  plugins: [offline()],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
