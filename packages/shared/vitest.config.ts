import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { name: '@iterra/shared', environment: 'node', include: ['src/**/*.test.ts'] } });
