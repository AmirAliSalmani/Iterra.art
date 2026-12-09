// @ts-check
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://iterra.art',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [svelte(), mdx()],
  vite: { plugins: [tailwindcss()] },
});
