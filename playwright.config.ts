import { defineConfig, devices } from '@playwright/test';

const PORT = 4390;
/** The owner's iPad Air, on its side. */
const viewport = { width: 1180, height: 820 };

/** Runs against the built site: run "npm run build" first. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  reporter: 'line',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Otherwise a test could be shown the build before this one.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport } },
    { name: 'webkit', use: { ...devices['iPad Pro 11 landscape'], viewport } },
  ],
  webServer: { command: `npm run preview -- --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false },
});
