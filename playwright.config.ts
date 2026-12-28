import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:4189',
    channel: process.env.BROWSER_CHANNEL || undefined
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    env: { PORT: '4189' },
    url: 'http://127.0.0.1:4189',
    reuseExistingServer: false
  },
  expect: { timeout: 5000 },
  timeout: 15000
})
