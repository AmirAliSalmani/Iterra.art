import { expect, test, type Page } from '@playwright/test';

/** The golden cases (packages/engine/src/render/golden-cases.ts). */
const CASES = [
  'mandelbrot-p2',
  'mandelbrot-p5',
  'burning-ship',
  'tricorn',
  'julia-dragon',
  'trap-de',
  'banded-rotated',
];
const SIZE = 256;

declare global {
  interface Window {
    __pixels?: Uint8ClampedArray;
    __cpuPixels?: Uint8ClampedArray;
  }
}

async function frames(page: Page, backend: string, preset: string): Promise<[Buffer, Buffer]> {
  await page.goto(`/dev/render-check?backend=${backend}&preset=${preset}&w=${SIZE}&h=${SIZE}`);
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-status', /^(done|error.*)$/, { timeout: 90_000 });
  expect(await body.getAttribute('data-status')).toBe('done');
  const [a, b] = await page.evaluate(() => {
    const b64 = (x: Uint8ClampedArray) => {
      let s = '';
      for (let i = 0; i < x.length; i += 0x8000) s += String.fromCharCode(...x.subarray(i, i + 0x8000));
      return btoa(s);
    };
    return [b64(window.__pixels!), b64(window.__cpuPixels!)];
  });
  return [Buffer.from(a, 'base64'), Buffer.from(b, 'base64')];
}

/** Share of pixels where any channel differs by more than 8/255. */
function mismatch(a: Buffer, b: Buffer): number {
  expect(a.length).toBe(b.length);
  let bad = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i]! - b[i]!) > 8 || Math.abs(a[i + 1]! - b[i + 1]!) > 8 || Math.abs(a[i + 2]! - b[i + 2]!) > 8)
      bad++;
  }
  return bad / (a.length / 4);
}

test.describe('render parity with the CPU reference', () => {
  for (const [backend, label] of [
    ['webgl2', 'WebGL2'],
    ['webgpu', 'WebGPU'],
  ] as const)
    for (const preset of CASES) {
      test(`${label} ${preset}: at most 2 % of pixels differ`, async ({ page }) => {
        const [gpu, cpu] = await frames(page, backend, preset);
        expect(gpu.length).toBe(SIZE * SIZE * 4);
        const share = mismatch(gpu, cpu);
        test.info().annotations.push({ type: 'mismatch', description: `${(share * 100).toFixed(2)} %` });
        console.log(`${label} ${preset}: ${(share * 100).toFixed(2)} % of pixels differ`);
        expect(share).toBeLessThanOrEqual(0.02);
      });
    }

  test('the CPU renderer in real workers matches the kernel exactly', async ({ page }) => {
    const [workers, kernel] = await frames(page, 'cpu', 'tricorn');
    expect(mismatch(workers, kernel)).toBe(0);
  });

  test('an unknown preset reports an error instead of hanging', async ({ page }) => {
    await page.goto(`/dev/render-check?backend=webgl2&preset=nope&w=64&h=64`);
    await expect(page.locator('body')).toHaveAttribute('data-status', /^error/);
  });
});
