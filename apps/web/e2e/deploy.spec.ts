import { expect, test } from '@playwright/test';

import { loginAsDemo, openSeededProject } from './helpers';

test.describe('Universal Launchpad', () => {
  test('simulation mode completes with an honest, labelled result', async ({ page }) => {
    await loginAsDemo(page);
    const projectPath = await openSeededProject(page);
    await page.goto(`${projectPath}?tab=artifacts`);

    const panel = page.getByTestId('deploy-panel');
    await expect(panel).toBeVisible();

    await panel.getByTestId('deploy-target').selectOption('simulation');
    await expect(panel).toContainText(/AWS, Azure, and GCP run real Terraform/i);
    await expect(panel).toContainText(/creates no cloud resources/i);
    await panel.getByTestId('deploy-button').click();

    await expect(panel.getByText('Simulation complete. No infrastructure was created.')).toBeVisible({
      timeout: 30_000,
    });
    await expect(panel.getByTestId('deploy-result-button')).toContainText(/View Simulation Result/i);
    await expect(panel).not.toContainText(/System is online/i);
  });
});
