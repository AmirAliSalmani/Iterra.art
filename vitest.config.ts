import { defineConfig } from 'vitest/config';

// Root runner: engine, shared and web unit tests run in Node. The API runs in
// workerd through its own config (apps/api/vitest.config.ts).
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/web', 'apps/api'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'apps/web/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/*.d.ts', '**/*.worker.ts'],
      reporter: ['text-summary', 'html', 'json-summary'],
      thresholds: {
        lines: 80,
        'packages/engine/src/core/**': { lines: 90 },
      },
    },
  },
});
