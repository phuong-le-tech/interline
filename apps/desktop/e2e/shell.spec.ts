import type { Page } from '@playwright/test';
import { expect, test, type NotesStack } from './support/notes-stack';

/** WP1 shell, motion primitives and the reduced-motion rule (docs/DESIGN-SYSTEM.md section 5). */

async function open(page: Page, stacks: (options?: { model?: boolean }) => Promise<NotesStack>) {
  const stack = await stacks({ model: false });
  expect(stack.viteReady, stack.diagnostics()).toBe(true);
  expect(stack.coreReady, stack.diagnostics()).toBe(true);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Interline' })).toBeVisible();
}

test('the rail is 184, 152 then 64 px and the platform and language are on <html>', async ({ page, stacks }) => {
  await open(page, stacks);
  const rail = page.locator('.rail');
  for (const [width, expected] of [[1280, 184], [1000, 152], [700, 64]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(async () => (await rail.boundingBox())?.width).toBe(expected);
  }
  await expect(page.locator('html')).toHaveAttribute('data-platform', /macos|windows|linux/);
  await expect(page.locator('html')).toHaveAttribute('lang', /en|fr/);
});

test('the rail indicator slides with transform only after a pointer click, not after the keyboard', async ({ page, stacks }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, stacks);
  const indicator = page.locator('.rail-indicator');
  await expect(indicator).not.toHaveClass(/sliding/);
  const settings = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings', exact: true });
  await expect(settings).toBeEnabled();
  await settings.click();
  await expect(indicator).toHaveClass(/sliding/);
  expect(await indicator.evaluate((el) => getComputedStyle(el).transitionProperty + '/' + getComputedStyle(el).transitionDuration)).toBe('transform/0.22s');
  await expect(settings).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Home', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(indicator).not.toHaveClass(/sliding/);
});

test('reduced motion collapses every motion primitive to one 120 ms opacity fade', async ({ page, stacks }) => {
  await open(page, stacks);
  const motion = () => page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'));
    probe.className = 'motion-enter';
    probe.style.setProperty('--enter-delay', '90ms');
    const style = getComputedStyle(probe);
    const result = { name: style.animationName, duration: style.animationDuration, delay: style.animationDelay };
    probe.remove();
    return result;
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await motion()).toEqual({ name: 'enter', duration: '0.22s', delay: '0.09s' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await motion()).toEqual({ name: 'reduced-fade', duration: '0.12s', delay: '0s' });
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Settings', exact: true }).click();
  expect(await page.locator('.rail-indicator').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
});
