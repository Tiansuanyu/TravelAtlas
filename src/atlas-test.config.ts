import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './atlas-tests',
  timeout: 30000,
  workers: 3,
  use: { baseURL: 'http://127.0.0.1:4174/TravelAtlas/', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], channel: 'chromium', viewport: { width: 1365, height: 850 } },
    },
    { name: 'android', use: { ...devices['Pixel 7'], channel: 'chromium', defaultBrowserType: 'chromium' } },
    { name: 'iphone', use: { ...devices['iPhone 13'], defaultBrowserType: 'webkit' } },
  ],
  webServer: {
    command: 'python3 ../scripts/preview.py --port 4174',
    url: 'http://127.0.0.1:4174/TravelAtlas/',
    reuseExistingServer: !process.env['CI'],
  },
});
