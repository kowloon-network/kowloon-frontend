// Regression tests for security holes found in the 2026-11-29 audit.

import { test, expect } from '@playwright/test'
import { fixture, login } from '../helpers.js'

test.describe('security', () => {
  test.beforeEach(async ({ page }) => {
    const { user } = fixture()
    await login(page, user.username, user.password)
  })

  test('cross-server sign-in: Deny never follows a javascript: redirect', async ({ page }) => {
    let ran = false
    page.on('dialog', async (d) => { ran = true; await d.dismiss() })
    await page.goto('/oauth/authorize?client_domain=evil.example&redirect_uri=' +
      encodeURIComponent('javascript:alert(document.domain)') + '&state=x')
    await page.getByRole('button', { name: /deny/i }).click()
    await page.waitForLoadState('load')
    await page.waitForTimeout(500)
    expect(ran, 'attacker script ran').toBe(false)
    // Sent home instead.
    await expect(page).toHaveURL((u) => u.pathname === '/')
  })

  test('cross-server sign-in: Deny refuses a redirect to another domain', async ({ page }) => {
    await page.goto('/oauth/authorize?client_domain=good.example&redirect_uri=' +
      encodeURIComponent('https://evil.example/steal') + '&state=x')
    await page.getByRole('button', { name: /deny/i }).click()
    await expect(page).toHaveURL((u) => u.pathname === '/')
    expect(new URL(page.url()).hostname).not.toBe('evil.example')
  })
})
