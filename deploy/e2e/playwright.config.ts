import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  globalSetup: './wait-for-buzzui.ts',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {timeout: 8_000},
  outputDir: '/artifacts/test-results',
  reporter: [
    ['list'],
    ['html', {outputFolder: '/artifacts/playwright-report', open: 'never'}],
  ],
  use: {
    baseURL: 'http://client',
    browserName: 'chromium',
    locale: 'de-DE',
    trace: 'retain-on-failure',
  },
});
