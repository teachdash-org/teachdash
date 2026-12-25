import { defineConfig, devices } from '@playwright/test'
import { readPort } from './stack-env.ts'

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // A test that passes on the retry is flaky, not a break; scripts/flow/main-flaky records it.
  retries: process.env.CI ? 1 : 0,
  globalSetup: './e2e/global-setup.ts',
  outputDir: 'test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    // scripts/flow/main-red names the failed tests of a CI run from this file.
    ...(process.env.CI
      ? [['json', { outputFile: 'test-results/test-report.json' }] as const]
      : []),
  ],
  use: {
    baseURL: `http://localhost:${readPort('TEACHDASH_WEB_PORT', 8081)}`,
    locale: 'en-US',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'phone-chrome',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'phone-safari',
      use: { ...devices['iPhone 14'] },
    },
  ],
})
