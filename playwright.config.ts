import { defineConfig, devices } from '@playwright/test';

const viewport = { width: 1280, height: 720 };

export default defineConfig({
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  fullyParallel: true,
  snapshotDir: 'test-snapshots',
  projects: [
    {
      name: 'chromium',
      testDir: 'test/lib',
      use: { ...devices['Desktop Chrome'], viewport },
    },
  ],
});
