import { defineConfig, devices } from '@playwright/test';

// Throwaway capture config for the before worktree. Starts only the dev UI (no PWA build).
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4303);
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './ui/e2e',
  fullyParallel: false,
  timeout: 120_000,
  retries: 0,
  reporter: [['line']],
  outputDir: 'test-results/playwright-before',
  use: {
    baseURL: BASE_URL,
    timezoneId: 'Asia/Manila',
    locale: 'en-PH',
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 960 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `bun run dev:ui -- --host 127.0.0.1 --port ${PORT}`,
      url: BASE_URL,
      reuseExistingServer: true,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 120_000,
      env: {
        VITE_POSTHOG_KEY: '',
        VITE_SENTRY_DSN: '',
        VITE_NODE_ENV: 'production',
        VITE_SUPABASE_URL: 'http://127.0.0.1:54321/functions/v1',
        VITE_SUPABASE_ANON_KEY: 'placeholder-anon-key',
        VITE_API_URL: 'http://127.0.0.1:54321/functions/v1',
      },
    },
  ],
});
