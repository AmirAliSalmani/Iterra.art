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
    __pixelsWhole?: Uint8ClampedArray;
    __pixelsPartial?: Uint8ClampedArray;
  }
}

type Frame = '__pixels' | '__cpuPixels' | '__pixelsWhole' | '__pixelsPartial';

async function frames(
  page: Page,
  backend: string,
  preset: string,
  extra = '',
  keys: [Frame, Frame] = ['__pixels', '__cpuPixels'],
): Promise<[Buffer, Buffer]> {
  await page.goto(`/dev/render-check?backend=${backend}&preset=${preset}&w=${SIZE}&h=${SIZE}${extra}`);
  const body = page.locator('body');
  await expect(body).toHaveAttribute('data-status', /^(done|error.*)$/, { timeout: 90_000 });
  expect(await body.getAttribute('data-status')).toBe('done');
  const [a, b] = await page.evaluate((names) => {
    const b64 = (x: Uint8ClampedArray) => {
      let s = '';
      for (let i = 0; i < x.length; i += 0x8000) s += String.fromCharCode(...x.subarray(i, i + 0x8000));
      return btoa(s);
    };
    return [b64(window[names[0]]!), b64(window[names[1]]!)];
  }, keys);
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

  for (const [backend, label] of [
    ['webgl2', 'WebGL2'],
    ['webgpu', 'WebGPU'],
  ] as const) {
    for (const res of ['0.25', '2'])
      test(`${label} at resolution ${res} matches the CPU`, async ({ page }) => {
        const [gpu, cpu] = await frames(page, backend, 'trap-de', `&res=${res}`);
        const share = mismatch(gpu, cpu);
        console.log(`${label} res ${res}: ${(share * 100).toFixed(2)} % of pixels differ`);
        expect(share).toBeLessThanOrEqual(0.02);
      });

    test(`${label} row tiles repaint every row and stitch exactly`, async ({ page }) => {
      const [tiled, whole] = await frames(page, backend, 'banded-rotated', '&tiles=3', ['__pixels', '__pixelsWhole']);
      expect(mismatch(tiled, whole)).toBe(0);
      const [partial] = await frames(page, backend, 'banded-rotated', '&tiles=3', ['__pixelsPartial', '__pixelsWhole']);
      const third = Math.floor(SIZE / 3) * SIZE * 4;
      expect(mismatch(partial.subarray(third), whole.subarray(third))).toBe(0);
      expect(mismatch(partial.subarray(0, third), whole.subarray(0, third))).toBeGreaterThan(0.5);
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
