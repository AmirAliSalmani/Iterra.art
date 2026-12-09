import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __pixels?: Uint8ClampedArray;
    __cpuPixels?: Uint8ClampedArray;
    __renderer?: { canvas: HTMLCanvasElement; backend: string };
    __refresh?: () => Promise<void>;
  }
}

async function open(page: Page, force: string, preset = 'mandelbrot-p2') {
  await page.goto(`/dev/render-check?backend=auto&forceBackend=${force}&preset=${preset}&w=192&h=192`);
  await expect(page.locator('body')).toHaveAttribute('data-status', /^(done|error.*)$/, { timeout: 60_000 });
  expect(await page.locator('body').getAttribute('data-status')).toBe('done');
}

/** Share of pixels where any channel differs by more than 8/255 between the live frame and the CPU reference. */
const mismatch = (page: Page) =>
  page.evaluate(() => {
    const a = window.__pixels!;
    const b = window.__cpuPixels!;
    let bad = 0;
    for (let i = 0; i < a.length; i += 4)
      if (Math.abs(a[i]! - b[i]!) > 8 || Math.abs(a[i + 1]! - b[i + 1]!) > 8 || Math.abs(a[i + 2]! - b[i + 2]!) > 8)
        bad++;
    return a.length === b.length ? bad / (a.length / 4) : 1;
  });

test.describe('renderer fallback and recovery', () => {
  test('uses WebGPU when the device has it', async ({ page }) => {
    await open(page, '');
    await expect(page.getByTestId('hud-backend')).toHaveText('webgpu');
  });

  test('?forceBackend=no-webgpu falls back to WebGL2', async ({ page }) => {
    await open(page, 'no-webgpu');
    await expect(page.getByTestId('hud-backend')).toHaveText('webgl2');
    expect(await mismatch(page)).toBeLessThanOrEqual(0.02);
  });

  test('?forceBackend=no-webgpu,no-webgl2 falls back to the CPU', async ({ page }) => {
    await open(page, 'no-webgpu,no-webgl2');
    await expect(page.getByTestId('hud-backend')).toHaveText('cpu');
    expect(await mismatch(page)).toBe(0);
  });

  test('recovers from context loss and repaints within 2 s', async ({ page }) => {
    await open(page, 'no-webgpu');
    await page.evaluate(() => {
      const gl = window.__renderer!.canvas.getContext('webgl2')!;
      const ext = gl.getExtension('WEBGL_lose_context')!;
      ext.loseContext();
      setTimeout(() => ext.restoreContext(), 200);
    });
    await expect(page.locator('body')).toHaveAttribute('data-recovered', 'webgl2', { timeout: 2000 });
    await page.evaluate(() => window.__refresh!());
    expect(await mismatch(page)).toBeLessThanOrEqual(0.02);
  });
});
