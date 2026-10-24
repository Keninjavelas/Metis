import { expect, type Page } from '@playwright/test';

export const DEMO_EMAIL = process.env.E2E_DEMO_EMAIL ?? 'guest@metis.local';
export const DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD ?? 'metis-guest';

export function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

export async function loginAsDemo(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Demo workspace' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('body')).toContainText(/workspace|projects|dashboard/i);
}

export async function openSeededProject(page: Page): Promise<string> {
  await page.goto('/projects');
  const projectLink = page.locator('a[href^="/projects/"]').first();
  await expect(projectLink).toBeVisible();
  await projectLink.click();
  await page.waitForURL(/\/projects\/[^/]+/);
  return new URL(page.url()).pathname;
}
