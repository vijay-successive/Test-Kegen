import { defineConfig, devices } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

// Read app_url from test-cases/index.json
const testIndexPath = path.resolve(__dirname, 'test-cases/index.json');
const testIndex = JSON.parse(fs.readFileSync(testIndexPath, 'utf-8'));

export default defineConfig({
  testDir: 'tests/',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html']],

  use: {
    baseURL: testIndex.suite_metadata.app_url,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'setup',
      testMatch: '**/auth.setup.ts',
      use: { ...devices['chromium'] },
    },

    {
      name: 'chromium',
      use: { ...devices['chromium'] },
      dependencies: ['setup'],
      storageState: '.auth/user.json',
    },

    {
      name: 'auth-specs',
      testMatch: 'tests/generated/authentication.spec.ts',
      use: { ...devices['chromium'] },
    },
  ],

  webServer: undefined,
});
