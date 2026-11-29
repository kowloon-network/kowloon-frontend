import { test, expect } from '@playwright/test'
import { fixture, login, register, uniqueName, apiLogin, watchErrors } from '../helpers.js'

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
