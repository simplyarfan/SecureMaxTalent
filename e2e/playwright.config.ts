import { defineConfig, devices } from '@playwright/test';

/**
 * SecureMax Talent ATS - Playwright E2E Configuration
 *
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    // Base URL for tests
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',

    // Collect trace when retrying the failed test
    trace: 'on-first-retry',

    // Capture screenshot on failure
    screenshot: 'only-on-failure',

    // Video recording
    video: 'on-first-retry',

    // Browser viewport
    viewport: { width: 1280, height: 720 },
  },

  // Configure projects for major browsers
  projects: [
    // Desktop browsers
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },

    // Mobile browsers
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 12'] },
    },
  ],

  // Web server configuration
  // Skip webServer in CI as it requires running full dev servers
  // Commands run from root directory via --prefix
  webServer: process.env.CI
    ? undefined
    : [
        {
          command: 'npm run dev:web --prefix ..',
          url: 'http://localhost:3000',
          reuseExistingServer: true,
          timeout: 120000,
        },
        {
          command: 'npm run dev:careers --prefix ..',
          url: 'http://localhost:3001',
          reuseExistingServer: true,
          timeout: 120000,
        },
        {
          command: 'npm run dev:api --prefix ..',
          url: 'http://localhost:8001/health',
          reuseExistingServer: true,
          timeout: 120000,
        },
      ],

  // Output folders
  outputDir: 'test-results',
});
