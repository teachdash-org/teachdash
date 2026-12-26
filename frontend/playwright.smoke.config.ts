import { defineConfig, devices } from '@playwright/test'
import { readPort } from './stack-env.ts'

// The mail smoke specs: the stack in smtp mode with Mailpit (infra/docker-compose.mail-smoke.yml).
export default defineConfig({
  testDir: 'e2e-smoke',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  // A spec may wait up to 30 s for each of two mails.
  timeout: 90_000,
  // Below the 8 minutes of the CI step, so that Playwright stops first and still writes its report.
  globalTimeout: 7 * 60_000,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    // scripts/flow/main-red and main-flaky name the tests of a CI run from this file.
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
  ],
})
