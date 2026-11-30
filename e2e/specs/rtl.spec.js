import { test, expect } from '@playwright/test'
import { fixture, login, watchErrors } from '../helpers.js'

// Right-to-left writing: a post in Arabic or Hebrew lines up on the right
// (with its punctuation in the right place) even though the interface around
// it is English, and English posts are unaffected. See index.css .user-content.

// Gap between the text and each edge of its paragraph.
async function gaps(locator) {
  return locator.evaluate((el) => {
    const r = document.createRange()
    r.selectNodeContents(el)
    const t = r.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    return { left: t.left - b.left, right: b.right - t.right }
  })
}

test.describe('right-to-left writing', () => {
  test.beforeEach(async ({ page }) => {
    const { user } = fixture()
    await login(page, user.username, user.password)
  })

  test('an Arabic post lines up on the right, an English one on the left', async ({ page }) => {
    const errors = watchErrors(page)
    const stamp = Date.now()
    const arabic = `مرحبا بالعالم ${stamp}`
    const english = `hello world ${stamp}`

    for (const text of [arabic, english]) {
      await page.goto('/posts/new')
      const editor = page.locator('[contenteditable=true]').first()
      await editor.click()
      await editor.pressSequentially(text)
      // While typing, the editor already follows the text's direction.
      if (text === arabic) {
        const g = await gaps(editor.locator('p').first())
        expect(g.left).toBeGreaterThan(g.right)
      }
      await page.getByRole('button', { name: /^post$/i }).click()
      await expect(page).not.toHaveURL(/\/posts\/new/, { timeout: 15_000 })
    }

    const { user } = fixture()
    await page.goto(`/users/${encodeURIComponent(user.id)}/posts`)
    const ar = page.locator('.user-content p', { hasText: arabic }).first()
    const en = page.locator('.user-content p', { hasText: english }).first()
    await expect(ar).toBeVisible()
    await expect(en).toBeVisible()

    const ga = await gaps(ar)
    const ge = await gaps(en)
    expect(ga.left).toBeGreaterThan(ga.right) // pushed to the right
    expect(ge.right).toBeGreaterThan(ge.left) // pushed to the left
    expect(errors).toEqual([])
  })
})
