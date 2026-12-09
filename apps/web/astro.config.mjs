// @ts-check
import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';

/** Test-only pages under /dev, built only when ITERRA_DEV_PAGES=1 (the Playwright server sets it). */
/** @type {import('astro').AstroIntegration} */
const devPages = {
  name: 'iterra-dev-pages',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (process.env.ITERRA_DEV_PAGES !== '1') return;
      injectRoute({ pattern: '/dev/render-check', entrypoint: './src/dev/render-check.astro' });
      injectRoute({ pattern: '/dev/geometric-check', entrypoint: './src/dev/geometric-check.astro' });
      injectRoute({ pattern: '/dev/canvas-check', entrypoint: './src/dev/canvas-check.astro' });
    },
  },
};

export default defineConfig({
  site: 'https://iterra.art',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file' },
  integrations: [svelte(), mdx(), devPages],
  vite: { plugins: [tailwindcss()] },
});
