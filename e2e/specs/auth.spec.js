import { test, expect } from '@playwright/test'
import { fixture, login, register, uniqueName, apiLogin, watchErrors, SERVER } from '../helpers.js'

test.describe('signing up and signing in', () => {
  test('sign up with an invite creates a working account', async ({ page, request }) => {
    const errors = watchErrors(page)
    const { inviteCode } = fixture()
    const username = await register(page, { inviteCode, username: uniqueName('e2ereg'), displayName: 'E2E Newcomer' })

    // Signed in: the header shows the account.
    await expect(page.getByRole('button', { name: 'User menu' })).toBeVisible()
    // And the server agrees the account exists and accepts its password.
    const res = await apiLogin(request, username, 'e2e-Pass-12345')
    expect(res.status, 'new account can log in via the API').toBe(200)
    expect(errors).toEqual([])
  })

  test('sign up is refused without accepting the terms', async ({ page }) => {
    const { inviteCode } = fixture()
    await page.goto(`/register?invite=${encodeURIComponent(inviteCode)}`)
    const submit = page.locator('button[type=submit]')
    await page.locator('input[type=text]').nth(1).fill(uniqueName('e2enoterms'))
    // With no boxes ticked the button stays disabled.
    await expect(submit).toBeDisabled()
  })

  test('log in, then log out', async ({ page }) => {
    const errors = watchErrors(page)
    const { user } = fixture()
    await login(page, user.username, user.password)
    await expect(page.getByRole('button', { name: 'User menu' })).toBeVisible()

    await page.getByRole('button', { name: 'User menu' }).click()
    await page.getByRole('menuitem', { name: /log ?out|sign ?out/i })
      .or(page.getByRole('button', { name: /log ?out|sign ?out/i }))
      .first()
      .click()
    await expect(page.getByRole('button', { name: 'User menu' })).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('a wrong password shows an error and stays on the login page', async ({ page }) => {
    const { user } = fixture()
    await page.goto('/login')
    await page.locator('input[type=text]').first().fill(user.username)
    await page.locator('input[type=password]').fill('definitely-wrong-password')
    await page.locator('button[type=submit]').click()
    await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test('forgot password form submits', async ({ page }) => {
    const errors = watchErrors(page)
    const { user } = fixture()
    await page.goto('/forgot-password')
    const fields = page.locator('input:not([type=hidden])')
    await fields.first().fill(user.username)
    const email = page.locator('input[type=email]')
    if (await email.count()) await email.fill(`${user.username}@example.com`)
    await page.locator('button[type=submit]').click()
    // Whatever the wording, it must say something and not crash.
    await expect(page.getByText(/sent|check your email|if .* exists|reset/i).first()).toBeVisible()
    expect(errors).toEqual([])
  })
})

test.describe('servers that require email verification', () => {
  // Flip the setting through the admin API (the server caches settings in
  // memory), and always flip it back.
  async function setVerification(request, on) {
    const { admin } = fixture()
    const { body } = await apiLogin(request, admin.username, admin.password)
    const res = await request.patch(`${SERVER}/admin/settings/requireEmailVerification`, {
      headers: { Authorization: `Bearer ${body.token}` },
      data: { value: on },
    })
    expect(res.ok(), 'admin can change the setting').toBe(true)
  }

  test('sign up shows "check your email", not an error', async ({ page, request }) => {
    await setVerification(request, true)
    try {
      const { inviteCode } = fixture()
      await page.goto(`/register?invite=${encodeURIComponent(inviteCode)}`)
      const text = page.locator('input[type=text]')
      await text.nth(1).fill(uniqueName('e2everify'))
      await page.locator('input[type=email]').fill(`${uniqueName('verify')}@example.com`)
      const pw = page.locator('input[type=password]')
      await pw.nth(0).fill('e2e-Pass-12345')
      await pw.nth(1).fill('e2e-Pass-12345')
      for (const box of await page.locator('input[type=checkbox]').all()) await box.check()
      await page.locator('button[type=submit]').click()
      await expect(page.getByRole('heading', { name: /check your email/i })).toBeVisible()
      await expect(page.getByText(/registration failed/i)).toHaveCount(0)
    } finally {
      await setVerification(request, false)
    }
  })
})
