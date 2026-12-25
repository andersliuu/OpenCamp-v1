import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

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
