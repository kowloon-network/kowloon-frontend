import { test, expect } from '@playwright/test'
import { fixture, login, watchErrors, apiGet, uniqueName } from '../helpers.js'

async function writeNote(page, text) {
  await page.goto('/posts/new')
  const editor = page.locator('[contenteditable=true]').first()
  await editor.click()
  await editor.pressSequentially(text)
  await page.getByRole('button', { name: /^post$/i }).click()
  await expect(page).not.toHaveURL(/\/posts\/new/, { timeout: 15_000 })
}

// Open the post's own page via its timestamp link and return its id.
async function openOwnPost(page, text) {
  const { user } = fixture()
  await page.goto(`/users/${encodeURIComponent(user.id)}/posts`)
  const card = page.locator('div').filter({ hasText: text }).filter({ has: page.locator('a[href^="/posts/post"]') }).last()
  await card.locator('a[href^="/posts/post"]').first().click()
  await expect(page).toHaveURL(/\/posts\/post/)
  return decodeURIComponent(new URL(page.url()).pathname.split('/')[2])
}

test.describe('interacting with posts', () => {
  test.beforeEach(async ({ page }) => {
    const { user } = fixture()
    await login(page, user.username, user.password)
  })

  test('react to a post, then take it back', async ({ page, request }) => {
    const errors = watchErrors(page)
    const text = `e2e react target ${Date.now()}`
    await writeNote(page, text)
    const id = await openOwnPost(page, text)
    const main = page.locator('#main-content')

    await main.getByRole('button', { name: 'React', exact: true }).first().click()
    await page.getByRole('menu', { name: /choose a reaction/i }).getByRole('menuitem').first().click()
    await expect(main.getByRole('button', { name: 'Remove reaction' }).first()).toBeVisible()
    // The count is updated just after the button flips; wait for it.
    await expect
      .poll(async () => JSON.stringify(await (await apiGet(request, `/posts/${encodeURIComponent(id)}`)).json()),
        { message: 'server recorded the reaction', timeout: 10_000 })
      .toMatch(/"reactCount":1/)

    await main.getByRole('button', { name: 'Remove reaction' }).first().click()
    await expect(main.getByRole('button', { name: 'React', exact: true }).first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('edit a post', async ({ page }) => {
    const errors = watchErrors(page)
    const text = `e2e edit me ${Date.now()}`
    await writeNote(page, text)
    await openOwnPost(page, text)
    await page.locator('#main-content').getByRole('button', { name: 'More options' }).first().click()
    await page.getByRole('button', { name: /^edit$/i }).or(page.getByRole('menuitem', { name: /^edit$/i })).first().click()
    await expect(page).toHaveURL(/\/edit$/)
    const editor = page.locator('[contenteditable=true]').first()
    await editor.click()
    await page.keyboard.press('End')
    await editor.pressSequentially(' (edited)')
    await page.getByRole('button', { name: /^(save|update|post)$/i }).last().click()
    await expect(page).not.toHaveURL(/\/edit$/, { timeout: 15_000 })
    await page.reload()
    await expect(page.getByText(`${text} (edited)`).first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('delete a post', async ({ page, request }) => {
    const errors = watchErrors(page)
    const text = `e2e delete me ${Date.now()}`
    await writeNote(page, text)
    const id = await openOwnPost(page, text)
    page.once('dialog', (d) => d.accept())
    await page.locator('#main-content').getByRole('button', { name: 'More options' }).first().click()
    await page.getByRole('button', { name: /^delete$/i }).or(page.getByRole('menuitem', { name: /^delete$/i })).first().click()
    // Some builds confirm in-page rather than with a browser dialog.
    const confirm = page.getByRole('button', { name: /^(delete|yes, delete|confirm)$/i })
    if (await confirm.count()) await confirm.last().click().catch(() => {})
    // Deleting takes you off the post's page; let that finish first.
    await expect(page).not.toHaveURL(/\/posts\/post/, { timeout: 15_000 })

    const { user } = fixture()
    await page.goto(`/users/${encodeURIComponent(user.id)}/posts`)
    await expect(page.getByText(text)).toHaveCount(0)
    const res = await apiGet(request, `/posts/${encodeURIComponent(id)}`)
    expect(res.ok() ? JSON.stringify(await res.json()) : '', 'server no longer serves it').not.toContain(text)
    expect(errors).toEqual([])
  })

  test('make a circle with someone in it', async ({ page }) => {
    const errors = watchErrors(page)
    const { other } = fixture()
    const name = uniqueName('E2E Circle ')
    await page.goto('/circles/new')
    await page.getByPlaceholder('e.g. Music Friends').fill(name)
    await page.getByPlaceholder(/name, @handle/i).fill(other.username)
    await page.getByText('E2E Bob').first().click()
    await page.getByRole('button', { name: /create circle/i }).click()
    await expect(page).toHaveURL(/\/circles\/circle/, { timeout: 15_000 })
    await expect(page.getByText(name).first()).toBeVisible()
    await expect(page.getByText('E2E Bob').first()).toBeVisible()
    expect(errors).toEqual([])
  })
})
