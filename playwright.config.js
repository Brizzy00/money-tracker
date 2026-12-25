import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 4,
  use: {
    baseURL: 'http://localhost:4317',
    timezoneId: 'Africa/Lagos',
    locale: 'en-GB',
    trace: 'retain-on-failure',
  },
  webServer: { command: 'npx vite --port 4317 --strictPort', url: 'http://localhost:4317' },
})
