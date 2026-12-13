import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // GitHub Pages serves the app from /blm-camp-map/
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
