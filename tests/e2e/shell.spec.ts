import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

test.describe('site shell', () => {
  test('skip link moves focus to #main', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });

  test('main navigation names Learn, Sandbox, Pro and Support', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const name of ['Learn', 'Sandbox', 'Pro', 'Support']) {
      await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
    }
  });

  test('theme switch toggles html.dark and persists across reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: /light theme/i }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem('iterra.theme'))).toBe('light');
    await page.reload();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.getByRole('button', { name: /dark theme/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('dark is the default even on a light-mode device (owner decision)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('motion setting is stored and offers none, calm and full', async ({ page }) => {
    await page.goto('/');
    const group = page.getByRole('radiogroup', { name: 'Motion' });
    await group.getByRole('radio', { name: 'Calm' }).check({ force: true });
    expect(await page.evaluate(() => localStorage.getItem('iterra.motion'))).toBe('calm');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'calm');
  });

  test('with reduced motion, navigation runs no animations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'none');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Learn', exact: true }).click();
    await page.waitForURL(/\/learn/);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('unknown pages return 404 with a link home', async ({ page }) => {
    const res = await page.goto('/nope');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /back to the start|home/i }).first()).toHaveAttribute('href', '/');
  });

  test('no built page has inline onclick pop-ups or autoplaying sound', () => {
    const dist = join(process.cwd(), 'apps/web/dist');
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.html')) files.push(p);
      }
    };
    walk(dist);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const html = readFileSync(f, 'utf8');
      expect(html, f).not.toMatch(/\sonclick=/i);
      expect(html, f).not.toMatch(/<audio\b/i);
      expect(html, f).not.toMatch(/<video\b[^>]*\bautoplay\b(?![^>]*\bmuted\b)/i);
      expect(html, f).not.toMatch(/window\.open\(|alert\(/);
    }
  });
});
