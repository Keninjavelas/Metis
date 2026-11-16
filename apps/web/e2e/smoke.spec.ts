import { expect, test } from '@playwright/test';

import { loginAsDemo, openSeededProject } from './helpers';

const PAGES = [
  '/',
  '/projects',
  '/reviews',
  '/reviews/dashboard',
  '/organizations',
  '/organizations/knowledge',
  '/settings',
  '/settings/account',
  '/settings/providers',
  '/settings/team',
  '/settings/users',
  '/settings/billing',
  '/settings/guardian',
  '/plugins',
  '/pricing',
  '/privacy',
  '/terms',
  '/docs',
  '/faq',
  '/cost-analysis',
  '/decisions',
  '/threat-models',
  '/benchmarks',
  '/admin/analytics',
];

const BROKEN_BODY = /application error|unhandled runtime|something went wrong|internal server error|this page could not be found/i;

test.describe('Authenticated smoke', () => {
  test('every top-level route renders without an error screen', async ({ page }) => {
    test.setTimeout(240_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await loginAsDemo(page);

    const failures: string[] = [];
    for (const path of PAGES) {
      const response = await page.goto(path, { waitUntil: 'networkidle', timeout: 45_000 });
      if (!response || response.status() >= 400) {
        failures.push(`${path}: HTTP ${response?.status() ?? 'no response'}`);
        continue;
      }
      const body = await page.locator('body').innerText();
      if (BROKEN_BODY.test(body)) failures.push(`${path}: error screen rendered`);
    }

    expect(failures).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('all project tabs render for a seeded run', async ({ page }) => {
    test.setTimeout(180_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await loginAsDemo(page);
    const projectPath = await openSeededProject(page);

    const failures: string[] = [];
    for (const tab of [
      'overview',
      'requirements',
      'patterns',
      'architecture',
      'risks',
      'compliance',
      'cost',
      'decisions',
      'artifacts',
    ]) {
      const response = await page.goto(`${projectPath}?tab=${tab}`, {
        waitUntil: 'networkidle',
        timeout: 45_000,
      });
      if (!response || response.status() >= 400) {
        failures.push(`${tab}: HTTP ${response?.status() ?? 'no response'}`);
        continue;
      }
      const body = await page.locator('body').innerText();
      if (BROKEN_BODY.test(body)) failures.push(`${tab}: error screen rendered`);
    }

    expect(failures).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
