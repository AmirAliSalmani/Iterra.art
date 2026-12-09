import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            // Software GPU for both APIs: ANGLE (WebGL2) and Dawn (WebGPU) on SwiftShader's Vulkan.
            // ANGLE's own swiftshader backend breaks WebGPU canvas presentation in headless Chromium.
            '--enable-unsafe-webgpu',
            '--use-angle=vulkan',
            '--use-vulkan=swiftshader',
            '--enable-features=Vulkan',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
  webServer: {
    // ITERRA_DEV_PAGES adds /dev/* test pages to this build only; production builds never contain them.
    command: `ITERRA_DEV_PAGES=1 pnpm --filter web build && pnpm --filter web preview --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
