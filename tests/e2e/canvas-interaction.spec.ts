import { expect, test, type Page } from '@playwright/test';

const live = (page: Page) => page.locator('#live .fractal-canvas');
const attr = async (page: Page, name: string) => (await live(page).getAttribute(`data-${name}`)) ?? '';

test.describe('FractalCanvas', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dev/canvas-check');
    await expect(page.locator('#live canvas')).toHaveAttribute('aria-label', /Mandelbrot set/, { timeout: 20_000 });
  });

  test('the wheel zooms about the cursor', async ({ page }) => {
    await page.mouse.move(480, 100);
    await page.mouse.wheel(0, -400);
    await expect.poll(() => attr(page, 'zoom').then(Number)).toBeGreaterThan(1.5);
    // zooming in about a point right of and above the centre moves the centre that way
    expect(Number(await attr(page, 'cx'))).toBeGreaterThan(-0.75);
    expect(Number(await attr(page, 'cy'))).toBeGreaterThan(0);
  });

  test('dragging pans the view with the pointer', async ({ page }) => {
    await page.mouse.move(320, 200);
    await page.mouse.down();
    await page.mouse.move(220, 200, { steps: 5 });
    await page.mouse.up();
    // 100 px left at ×1 on a 400 px short edge = 1 unit
    await expect.poll(() => attr(page, 'cx').then(Number)).toBeCloseTo(0.25, 6);
  });

  test('keyboard alone can zoom, pan, turn and reset, and the description follows', async ({ page }) => {
    await page.keyboard.press('Tab');
    await expect(page.locator('#live canvas')).toBeFocused();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    await expect.poll(() => attr(page, 'zoom').then(Number)).toBeCloseTo(1.5625, 6);
    await page.keyboard.press('ArrowRight');
    expect(Number(await attr(page, 'cx'))).toBeGreaterThan(-0.75);
    await page.keyboard.press('r');
    expect(await attr(page, 'rotation')).toBe('15');
    await expect(page.getByTestId('canvas-description').first()).toContainText('zoom ×1.6, turned 15°', {
      timeout: 5000,
    });
    await page.keyboard.press('0');
    expect(await attr(page, 'zoom')).toBe('1');
    expect(await attr(page, 'rotation')).toBe('0');
  });

  test('a background canvas draws at most 31 frames a second, none while hidden, and ignores input', async ({
    page,
  }) => {
    const bg = page.locator('#bg .fractal-canvas');
    await expect(page.locator('#bg canvas')).not.toHaveAttribute('tabindex', '0');
    const frames = async () => Number(await bg.getAttribute('data-frames'));
    await page.waitForTimeout(500);
    const a = await frames();
    await page.waitForTimeout(2000);
    const b = await frames();
    expect(b - a).toBeGreaterThan(5);
    expect(b - a).toBeLessThanOrEqual(62);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const c = await frames();
    await page.waitForTimeout(1000);
    expect(await frames()).toBe(c);

    const zoom = await bg.getAttribute('data-zoom');
    await bg.hover();
    await page.mouse.wheel(0, -400);
    expect(await bg.getAttribute('data-zoom')).toBe(zoom);
  });
});
