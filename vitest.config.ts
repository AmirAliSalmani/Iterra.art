import { defineConfig } from 'vitest/config';

// Root runner: engine, shared and web unit tests run in Node. The API runs in
// workerd through its own config (apps/api/vitest.config.ts).
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/web', 'apps/api'],
    coverage: {
      provider: 'v8',
      // Patterns must match from the root and from a single project's folder (paths are relative to whichever runs).
      include: ['**/src/**/*.ts'],
      // The GPU renderers need a real browser: tests/e2e/render-parity and render-fallback cover them.
      exclude: [
        '**/node_modules/**',
        '**/*.test.ts',
        '**/*.d.ts',
        '**/*.worker.ts',
        '**/apps/api/**',
        '**/render/webgl2/escape-renderer.ts',
        '**/render/webgpu/escape-renderer.ts',
      ],
      reporter: ['text-summary', 'html', 'json-summary'],
      thresholds: {
        lines: 80,
        '**/engine/src/core/**': { lines: 90 },
      },
    },
  },
});
