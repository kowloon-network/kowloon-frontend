// Browser end-to-end tests: drive the real web app against a real (TEST)
// Kowloon server, the way a person would. Catches breakage the server's own
// tests can't see -- e.g. the 2026-11 sign-up bug, where the form dropped the
// terms checkbox and every web registration failed.
//
// Needs:
//   E2E_SERVER   the test server's URL     (default http://kwln1.local:8080)
//   E2E_MONGO    its MongoDB URI           (default mongodb://localhost:27018/kowloon1)
//   E2E_DOMAIN   its domain                (default kwln1.local)
//   E2E_BASE     where the web app runs    (default http://localhost:3000)
//
// Run:  npm run e2e        (starts the web app itself unless E2E_BASE is up)
//
// NEVER point this at a live server: it creates accounts, posts and invites.
// The fixture script refuses live domains.

import { defineConfig, devices } from '@playwright/test'

const BASE = process.env.E2E_BASE || 'http://localhost:3000'
const SERVER = process.env.E2E_SERVER || 'http://kwln1.local:8080'
const port = new URL(BASE).port || '3000'

export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.js',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  // A production build, served by `vite preview` -- what visitors actually
  // get. (The dev server intermittently failed to render after a dozen
  // navigations, which made the suite flaky.)
  webServer: {
    command: `npx vite build --outDir e2e/.dist --emptyOutDir && npx vite preview --outDir e2e/.dist --port ${port} --strictPort`,
    url: BASE,
    reuseExistingServer: true,
    cwd: '..',
    env: { VITE_SERVER_URL: SERVER },
    timeout: 120_000,
  },
})
