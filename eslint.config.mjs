// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import importX from 'eslint-plugin-import-x';
import svelte from 'eslint-plugin-svelte';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.astro/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/.wrangler/**',
      '**/worker-configuration.d.ts',
      'playwright-report/**',
      'test-results/**',
      '.superpowers/**',
      'docs/design/mockups/**',
      'packages/engine-wasm/pkg/**',
      'packages/engine-wasm/target/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...svelte.configs['flat/recommended'],
  ...astro.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.svelte'] } },
  },
  {
    // Architecture boundaries (Global Constraints).
    plugins: { 'import-x': importX },
    rules: {
      'import-x/no-restricted-paths': [
        'error',
        {
          basePath: import.meta.dirname,
          zones: [
            { target: './packages/engine', from: './apps', message: 'The engine never imports app code.' },
            { target: './packages/shared', from: './apps', message: 'Shared code never imports app code.' },
            {
              target: './apps/web',
              from: './apps/api',
              message: 'web and api share types through packages/shared only.',
            },
            {
              target: './apps/api',
              from: './apps/web',
              message: 'web and api share types through packages/shared only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/engine/**', 'packages/shared/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['svelte', 'svelte/*', 'astro', 'astro/*', 'react', 'react-dom'],
              message: 'no-restricted-paths: the engine and shared packages are framework-free.',
            },
          ],
        },
      ],
    },
  },
);
