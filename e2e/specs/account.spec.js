import { test, expect } from '@playwright/test'
import { fixture, register, uniqueName, apiLogin, apiGet, watchErrors, login } from '../helpers.js'

const PW = 'e2e-Pass-12345'

// Profile sections are <section>s headed by an <h2>.
const section = (page, title) =>
  page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) })

// Each account test works on a brand-new account, so nothing it changes
// leaks into the other specs.
async function freshAccount(page) {
  const { inviteCode } = fixture()
  return register(page, { inviteCode, username: uniqueName('e2eacct'), password: PW })
}

test.describe('your account', () => {
  test('change your display name and it sticks', async ({ page, request }) => {
    const errors = watchErrors(page)
    const username = await freshAccount(page)
    await page.goto('/profile')
    const name = `Renamed ${Date.now()}`
    await page.getByPlaceholder('Your name').fill(name)
    await page.getByRole('button', { name: /^save$/i }).click()
    await expect(page.getByText(/saved/i).first()).toBeVisible()

    await page.reload()
    await expect(page.getByPlaceholder('Your name')).toHaveValue(name)
    const { domain } = fixture()
    const res = await apiGet(request, `/users/${encodeURIComponent(`@${username}@${domain}`)}`)
    expect(JSON.stringify(await res.json())).toContain(name)
    expect(errors).toEqual([])
  })

  test('change your password', async ({ page, request }) => {
    const errors = watchErrors(page)
    const username = await freshAccount(page)
    await page.goto('/profile')
    const pw = section(page, 'Password').locator('input[type=password]')
    const next = 'e2e-New-Pass-67890'
    await pw.nth(0).fill(PW)
    await pw.nth(1).fill(next)
    await pw.nth(2).fill(next)
    await section(page, 'Password').getByRole('button', { name: /change password/i }).click()
    await expect(section(page, 'Password').getByText(/changed|updated|saved/i).first()).toBeVisible()

    expect((await apiLogin(request, username, next)).status, 'new password works').toBe(200)
    expect((await apiLogin(request, username, PW)).status, 'old password refused').not.toBe(200)
    expect(errors).toEqual([])
  })

  test('delete your account removes it and what you wrote', async ({ page, request }) => {
    const errors = watchErrors(page)
    const username = await freshAccount(page)
    const { domain } = fixture()

    // Write something first, so there is content to remove.
    const text = `e2e doomed note ${Date.now()}`
    await page.goto('/posts/new')
    const editor = page.locator('[contenteditable=true]').first()
    await editor.click()
    await editor.pressSequentially(text)
    await page.getByRole('button', { name: /^post$/i }).click()
    await expect(page).not.toHaveURL(/\/posts\/new/, { timeout: 15_000 })
    const before = await apiGet(request, `/users/${encodeURIComponent(`@${username}@${domain}`)}/posts`)
    expect(JSON.stringify(await before.json())).toContain(text)

    await page.goto('/profile')
    const del = section(page, 'Delete account')
    await del.getByRole('button', { name: /delete my account/i }).click()
    await del.locator('input[type=password]').fill(PW)
    await del.locator('input:not([type=password])').last().fill('DELETE')
    await del.getByRole('button', { name: /delete forever/i }).click()

    // Signed out and sent home.
    await expect(page.getByRole('button', { name: 'User menu' })).toHaveCount(0, { timeout: 15_000 })
    expect((await apiLogin(request, username, PW)).status, 'deleted account cannot log in').not.toBe(200)
    const after = await apiGet(request, `/users/${encodeURIComponent(`@${username}@${domain}`)}/posts`)
    expect(after.ok() ? JSON.stringify(await after.json()) : '', 'post text is gone').not.toContain(text)
    expect(errors).toEqual([])
  })

  test('the fixture account still works after the others', async ({ page }) => {
    // Guards against a spec above accidentally breaking shared state.
    const { user } = fixture()
    await login(page, user.username, user.password)
  })
})
