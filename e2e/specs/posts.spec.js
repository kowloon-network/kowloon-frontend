import { test, expect } from '@playwright/test'
import { fixture, login, watchErrors } from '../helpers.js'

// Open a post from a list: the timestamp ("now") is the link to its page.
async function openPost(page, text) {
  const card = page.locator('div')
    .filter({ hasText: text })
    .filter({ has: page.locator('a[href^="/posts/post"]') })
    .last()
  await card.locator('a[href^="/posts/post"]').first().click()
  await expect(page).toHaveURL(/\/posts\/post/)
}

// Write a Note through the real composer and return the text used.
async function writeNote(page, text) {
  await page.goto('/posts/new')
  const editor = page.locator('[contenteditable=true]').first()
  await editor.click()
  await editor.pressSequentially(text)
  await page.getByRole('button', { name: /^post$/i }).click()
  await expect(page).not.toHaveURL(/\/posts\/new/, { timeout: 15_000 })
}

test.describe('posting', () => {
  test.beforeEach(async ({ page }) => {
    const { user } = fixture()
    await login(page, user.username, user.password)
  })

  test('write a note and see it on its page', async ({ page }) => {
    const errors = watchErrors(page)
    const text = `e2e note ${Date.now()}`
    await writeNote(page, text)
    // Wherever the composer lands, the post must be reachable: open the
    // author's own posts and click through to it.
    const { user } = fixture()
    await page.goto(`/users/${encodeURIComponent(user.id)}/posts`)
    await expect(page.getByText(text).first()).toBeVisible()
    await openPost(page, text)
    await expect(page.getByText(text).first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('reply to a post', async ({ page }) => {
    const errors = watchErrors(page)
    const text = `e2e reply target ${Date.now()}`
    await writeNote(page, text)
    const { user } = fixture()
    await page.goto(`/users/${encodeURIComponent(user.id)}/posts`)
    await openPost(page, text)

    const reply = `e2e reply ${Date.now()}`
    const box = page.getByPlaceholder(/write a reply/i)
    await box.fill(reply)
    // The submit button belongs to the reply box (other posts on the page
    // have their own "Reply" buttons).
    await box.locator('xpath=ancestor::*[.//button[normalize-space()="Reply" or normalize-space()="REPLY"]][1]')
      .getByRole('button', { name: /^reply$/i }).click()
    await expect(page.getByText(reply).first()).toBeVisible()
    // Still there after a reload, so it really saved.
    await page.reload()
    await expect(page.getByText(reply).first()).toBeVisible()
    expect(errors).toEqual([])
  })
})
