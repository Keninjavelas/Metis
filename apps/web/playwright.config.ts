import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const apiURL = process.env.E2E_API_URL ?? 'http://127.0.0.1:8000';
const python = process.platform === 'win32' ? 'python' : 'python3';
// Managed machines may already ship a Chromium build that cannot be downloaded
// again through the local TLS proxy; point the suite at it when provided.
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions: chromiumPath ? { executablePath: chromiumPath } : {},
      },
    },
  ],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : [
        {
          command: isCI ? 'npm run build && npm run start' : 'npm run dev',
          url: baseURL,
          reuseExistingServer: !isCI,
          timeout: 180_000,
        },
        {
          command: `${python} -m scripts.e2e_server`,
          cwd: '../api',
          url: `${apiURL}/ready`,
          reuseExistingServer: !isCI,
          timeout: 120_000,
        },
      ],
});
