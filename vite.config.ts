import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Writes sw.js with the list of built files and a version made from their contents. */
function offline(): Plugin {
  let dir = '';
  return {
    name: 'offline',
    apply: 'build',
    configResolved(config) { dir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
        // my-spots.json only exists in a local build and must not be relied on; browsers take woff2.
        .filter((f) => statSync(join(dir, f)).isFile() && !/^(sw\.js|\..*|index\.html|data\/my-spots\.json|.*\.woff)$/.test(f)).sort();
      const hash = createHash('sha256');
      for (const f of ['index.html', ...files]) hash.update(f).update(readFileSync(join(dir, f)));
      const worker = readFileSync('src/sw.js', 'utf8');
      hash.update(worker);
      writeFileSync(join(dir, 'sw.js'), worker.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(Object.fromEntries([['./', 'index.html'], ...files.map((f) => [`./${f}`, f])].map(([url, f]) => [url, statSync(join(dir, f)).size])))));
    },
  };
}

export default defineConfig({
  base: './', // GitHub Pages serves the app from /OpenCamp-v1/
  plugins: [offline()],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
