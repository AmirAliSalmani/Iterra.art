import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __geo?: { stats: { backend?: string; items?: number; error?: string }; colors: number };
  }
}

const KINDS = [
  ['sierpinskiTriangle', 3 ** 7, 'webgl2'],
  ['sierpinskiCarpet', 8 ** 5, 'webgl2'],
  ['koch', 3 * 4 ** 5, 'cpu'],
  ['dragon', 2 ** 14, 'cpu'],
  ['barnsleyFern', 5000 * 2 ** 6, 'cpu'],
] as const;

test.describe('geometric renderers in a real browser', () => {
  for (const [kind, items, backend] of KINDS) {
    test(`${kind} draws ${items} items with colour`, async ({ page }) => {
      await page.goto(`/dev/geometric-check?kind=${kind}&w=320&h=240`);
      await expect(page.locator('body')).toHaveAttribute('data-status', /^(done|error.*)$/, { timeout: 60_000 });
      expect(await page.locator('body').getAttribute('data-status')).toBe('done');
      const geo = await page.evaluate(() => window.__geo!);
      expect(geo.stats).toMatchObject({ items, backend });
      expect(geo.colors).toBeGreaterThan(8);
    });
  }

  test('a dragon past the limit reports too-large and draws nothing', async ({ page }) => {
    await page.goto(`/dev/geometric-check?kind=dragon&depth=19&w=160&h=120`);
    await expect(page.locator('body')).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
    const geo = await page.evaluate(() => window.__geo!);
    expect(geo.stats).toMatchObject({ error: 'too-large' });
  });
});
