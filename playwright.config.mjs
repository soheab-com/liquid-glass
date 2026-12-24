import { defineConfig } from '@playwright/test';

// PW_WEBKIT_PATH picks a WebKit, for a computer that misses the libraries of Playwright's own.
const webkit = process.env.PW_WEBKIT_PATH;
export default defineConfig({
  testDir: 'e2e',
  workers: 2,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:4176/liquid-glass/', viewport: { width: 390, height: 664 }, hasTouch: true, trace: 'off' },
  webServer: { command: 'node scripts/serve.mjs 4176 ' + (process.env.SITE ?? 'dist') + '', url: 'http://127.0.0.1:4176/liquid-glass/', reuseExistingServer: false },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', timeout: 180000, use: { browserName: 'webkit', ...(webkit && { launchOptions: { executablePath: webkit } }) } },
  ],
});
