import { expect, test } from '@playwright/test';

import { DEMO_EMAIL, DEMO_PASSWORD, trackPageErrors } from './helpers';

test.describe('Authentication', () => {
  test('login page exposes credentials, recovery, and demo entry points', async ({ page }) => {
    const pageErrors = trackPageErrors(page);

    await page.goto('/login');

    await expect(page.locator('#email')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Demo workspace' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hackathon demo' })).toBeVisible();
    await expect(page.getByText('Forgot password?')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('demo workspace button signs into the seeded organization', async ({ page }) => {
    const pageErrors = trackPageErrors(page);

    await page.goto('/login');
    await page.getByRole('button', { name: 'Demo workspace' }).click();

    await page.waitForURL((url) => url.pathname === '/');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('body')).toContainText(/workspace|projects|dashboard/i);
    expect(pageErrors).toEqual([]);
  });

  test('seeded guest credentials sign in', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', DEMO_EMAIL);
    await page.fill('#password', DEMO_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await page.waitForURL((url) => url.pathname === '/');
    await expect(page.locator('body')).toContainText(/workspace|projects|dashboard/i);
  });

  test('wrong credentials surface an error instead of a broken session', async ({ page }) => {
    await page.goto('/login');
    await page.fill('#email', 'nobody@metis.local');
    await page.fill('#password', 'definitely-wrong');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });
});
