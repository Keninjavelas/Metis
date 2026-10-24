import { expect, test } from '@playwright/test';

import { trackPageErrors } from './helpers';

const DELIVERY_SUMMARY = 'Converted the architecture into 3 delivery epic(s) for execution.';

test.describe('Hackathon and presentation replay', () => {
  test('hackathon demo replays the seeded run to completion', async ({ page }) => {
    const pageErrors = trackPageErrors(page);
    let streamRequests = 0;
    page.on('response', (response) => {
      if (response.url().includes('/stream/run/')) streamRequests += 1;
    });

    await page.goto('/login');
    await page.getByRole('button', { name: 'Hackathon demo' }).click();
    await page.waitForURL(/\/projects\/[^/]+\?run=/, { timeout: 90_000 });

    const console = page.getByTestId('streaming-console');
    await expect(console).toBeVisible();
    await expect(console.getByText(DELIVERY_SUMMARY)).toBeVisible({ timeout: 90_000 });
    expect(streamRequests).toBeGreaterThan(0);
    expect(pageErrors).toEqual([]);
  });

  test('presentation replay opens exactly one fresh stream for the same run', async ({ page }) => {
    let streamRequests = 0;
    page.on('response', (response) => {
      if (response.url().includes('/stream/run/')) streamRequests += 1;
    });

    await page.goto('/login');
    await page.getByRole('button', { name: 'Hackathon demo' }).click();
    await page.waitForURL(/\/projects\/[^/]+\?run=/, { timeout: 90_000 });

    const console = page.getByTestId('streaming-console');
    await expect(console.getByText(DELIVERY_SUMMARY)).toBeVisible({ timeout: 90_000 });

    await page.getByRole('button', { name: 'Present' }).click();
    await expect(page.getByRole('button', { name: 'Replay' })).toBeVisible();
    // Presentation mode remounts the console, so wait for that stream to finish
    // before measuring how many connections Replay opens.
    await expect(page.getByTestId('streaming-console').getByText(DELIVERY_SUMMARY)).toBeVisible({
      timeout: 90_000,
    });

    const streamsBeforeReplay = streamRequests;
    await page.getByRole('button', { name: 'Replay' }).click();
    await expect
      .poll(() => streamRequests, { timeout: 15_000 })
      .toBe(streamsBeforeReplay + 1);

    await expect(page.getByTestId('streaming-console').getByText(DELIVERY_SUMMARY)).toBeVisible({
      timeout: 90_000,
    });
    await expect.poll(() => streamRequests, { timeout: 5_000 }).toBe(streamsBeforeReplay + 1);

    await page.getByRole('button', { name: 'Exit presentation' }).click();
  });
});
