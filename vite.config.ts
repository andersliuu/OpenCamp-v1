import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // GitHub Pages serves the app from /OpenCamp-v1/
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
