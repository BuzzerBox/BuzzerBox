import {defineConfig, type ReporterDescription} from '@playwright/test';

const reporters: ReporterDescription[] = [
  ['list'],
  ['html', {outputFolder: '/artifacts/playwright-report', open: 'never'}],
];
if (process.env.E2E_JSON_REPORT) {
  reporters.push(['json', {outputFile: process.env.E2E_JSON_REPORT}]);
}

export default defineConfig({
  testDir: './tests',
  globalSetup: './wait-for-buzzui.ts',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {timeout: 8_000},
  outputDir: '/artifacts/test-results',
  reporter: reporters,
  use: {
    baseURL: 'http://client',
    browserName: 'chromium',
    locale: 'de-DE',
    trace: 'retain-on-failure',
  },
});
