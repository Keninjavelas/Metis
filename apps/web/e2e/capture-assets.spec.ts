import { test, expect, type Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';

// Helper to save screenshot
const saveAsset = async (page: Page, name: string) => {
  const dir = path.resolve(__dirname, '../../../assets');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
};

test.skip(!process.env.CAPTURE_ASSETS, 'Set CAPTURE_ASSETS=1 to regenerate documentation screenshots.');

test.describe('Documentation Assets Capture', () => {
  // Use a longer timeout for asset generation as things might need to load
  test.setTimeout(120000);

  test('capture the 20 key screenshots', async ({ page }) => {
    // 1. Landing Page
    await page.goto('http://localhost:3000/');
    await saveAsset(page, '01_Landing_Page');

    // Assuming there's a login button that goes to /login
    await page.goto('http://localhost:3000/login');
    await saveAsset(page, '02_Login_Page');

    // Simulate clicking "Login as Guest Enterprise" if it exists, or just setting local storage
    // Assuming we can mock authentication by injecting the auth cookie or local storage if needed.
    // For now, let's navigate to the dashboard assuming we are authenticated or we mock it.
    await page.fill('input[type="email"]', 'guest-enterprise@metis.local');
    await page.fill('input[type="password"]', 'metis-guest');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/', { timeout: 10000 });

    // 3. Demo Selection (Dashboard)
    await page.goto('http://localhost:3000/');
    // Wait for the demos to load
    await page.waitForTimeout(2000);
    await saveAsset(page, '03_Demo_Selection');

    // Navigate to projects
    await page.goto('http://localhost:3000/projects');
    await page.waitForTimeout(2000);
    await saveAsset(page, '04_Project_Dashboard');

    // Click the first project in the sidebar or project list to go to the project workspace
    const firstProject = page.locator('a[href^="/projects/"]').first();
    if (await firstProject.isVisible()) {
      await firstProject.click();
      await page.waitForTimeout(2000);
      
      // We are now in the Project Workspace.
      // 5. Requirements
      await page.goto(page.url().split('?')[0] + '?tab=requirements');
      await page.waitForTimeout(1000);
      await saveAsset(page, '05_Requirements');

      // 6. Pattern Selection
      await page.goto(page.url().split('?')[0] + '?tab=patterns');
      await page.waitForTimeout(1000);
      await saveAsset(page, '06_Pattern_Selection');

      // 7. Architecture Output
      await page.goto(page.url().split('?')[0] + '?tab=architecture');
      await page.waitForTimeout(1000);
      await saveAsset(page, '07_Architecture_Output');

      // 8. Architecture Diagram (Assuming it's inside Architecture tab, maybe scroll down)
      // We will just capture the same page or scroll to it if possible.
      await page.evaluate(() => window.scrollBy(0, 500));
      await page.waitForTimeout(1000);
      await saveAsset(page, '08_Architecture_Diagram');

      // 9. Alternatives Analysis
      // Usually rendered within the architecture tab or its own view
      await page.evaluate(() => window.scrollBy(0, 800));
      await page.waitForTimeout(1000);
      await saveAsset(page, '09_Alternatives_Analysis');

      // 10. Risk Analysis & 11. Threat Modeling
      await page.goto(page.url().split('?')[0] + '?tab=risks');
      await page.waitForTimeout(1000);
      await saveAsset(page, '10_Risk_Analysis');
      await page.evaluate(() => window.scrollBy(0, 500));
      await page.waitForTimeout(1000);
      await saveAsset(page, '11_Threat_Modeling');

      // 12. Compliance Mapping
      await page.goto(page.url().split('?')[0] + '?tab=compliance');
      await page.waitForTimeout(1000);
      await saveAsset(page, '12_Compliance_Mapping');

      // 13. Cost Modeling
      await page.goto(page.url().split('?')[0] + '?tab=cost');
      await page.waitForTimeout(1000);
      await saveAsset(page, '13_Cost_Modeling');

      // 14. ADR Generation
      await page.goto(page.url().split('?')[0] + '?tab=decisions');
      await page.waitForTimeout(1000);
      await saveAsset(page, '14_ADR_Generation');

      // 15. Delivery Plan
      await page.goto(page.url().split('?')[0] + '?tab=delivery');
      await page.waitForTimeout(1000);
      await saveAsset(page, '15_Delivery_Plan');

      // 16. Traceability View (Go back to overview)
      await page.goto(page.url().split('?')[0] + '?tab=overview');
      await page.waitForTimeout(1000);
      await saveAsset(page, '16_Traceability_View');
    }

    // 17. Architecture Review Mode
    await page.goto('http://localhost:3000/reviews');
    await page.waitForTimeout(2000);
    await saveAsset(page, '17_Architecture_Review_Mode');

    // 18. Knowledge Base
    await page.goto('http://localhost:3000/organizations/knowledge');
    await page.waitForTimeout(2000);
    await saveAsset(page, '18_Knowledge_Base');

    // 19. AI Provider Configuration
    await page.goto('http://localhost:3000/organizations');
    await page.waitForTimeout(2000);
    await saveAsset(page, '19_AI_Provider_Configuration');

    // 20. Full End-to-End Workflow View
    // This could just be the project overview page again, completely loaded
    if (await firstProject.isVisible()) {
      await firstProject.click();
      await page.waitForTimeout(2000);
      await saveAsset(page, '20_Full_Workflow_View');
    }
  });
});
