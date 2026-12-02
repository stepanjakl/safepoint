import { defineConfig, devices } from '@playwright/test';

const E2E_PORT = Number(process.env.SAFEPOINT_E2E_PORT ?? 3001);
const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${E2E_PORT}`;
const TEST_DATABASE = 'data/pglite-e2e';
const TEST_WORKFLOWS = 'data/workflow-e2e';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/support/warm-routes.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    viewport: { width: 1440, height: 1000 },
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'light', use: { colorScheme: 'light' } },
    { name: 'dark', use: { colorScheme: 'dark' } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: `rm -rf ${TEST_DATABASE} ${TEST_WORKFLOWS} && pnpm dev -p ${E2E_PORT}`,
        env: {
          NEXT_DIST_DIR: '.next-e2e',
          SAFEPOINT_DEV_PAUSE: '0',
          GOOGLE_GENERATIVE_AI_API_KEY: 'playwright-synthetic-key',
          DATABASE_URL: '',
          COMPOSIO_API_KEY: '',
          COMPOSIO_USER_ID: '',
          COMPOSIO_GOOGLESHEETS_ACCOUNT_ID: '',
          GOOGLE_SHEETS_SPREADSHEET_ID: '',
          DATABASE_URL_UNPOOLED: '',
          SAFEPOINT_PGLITE_DIR: TEST_DATABASE,
          WORKFLOW_TARGET_WORLD: 'local',
          WORKFLOW_LOCAL_DATA_DIR: TEST_WORKFLOWS,
          AGENTATION: 'off',
          DEVTOOLS: 'off',
        },
        url: baseURL,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
