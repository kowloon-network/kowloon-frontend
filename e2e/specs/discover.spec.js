import { test, expect } from '@playwright/test'
import { fixture, register, uniqueName, watchErrors, SERVER } from '../helpers.js'

// The Discover feed: the first option in the feed selector, the default for a
// brand-new user, a shuffled mix of post cards and group / person / circle
// cards (GET /discover/feed). Also open to signed-out visitors, public only.

const feed = (page) => page.getByRole('feed', { name: 'Discover' })

test.describe('discover feed', () => {
  test('a new user lands on Discover and sees a mix of cards', async ({ page }) => {
    const errors = watchErrors(page)
    const { inviteCode } = fixture()
    await register(page, { inviteCode, username: uniqueName('e2edisc'), displayName: 'E2E Discoverer' })
    await page.goto('/')

    // The selector says Discover, and the feed is the Discover mix.
    await expect(feed(page)).toBeVisible({ timeout: 15_000 })
    // (The toolbar renders twice -- an invisible spacer copy, then the real one.)
    await expect(page.locator('button[aria-haspopup="listbox"]').filter({ hasText: 'Discover' }).last()).toBeVisible()
    await expect(feed(page).locator('[data-discover-kind="post"]').first()).toBeVisible()
    // At least one non-post card (group, person or circle) on the first page.
    await expect(
      feed(page).locator('[data-discover-kind="group"], [data-discover-kind="person"], [data-discover-kind="circle"]').first()
    ).toBeVisible()
    // Shuffle replaces the post-type filter on this view.
    await expect(page.getByRole('button', { name: 'Shuffle Discover' }).last()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('Join from a group card works', async ({ page }) => {
    const errors = watchErrors(page)
    const { inviteCode } = fixture()
    await register(page, { inviteCode, username: uniqueName('e2ejoin'), displayName: 'E2E Joiner' })
    await page.goto('/?view=discover')
    await expect(feed(page)).toBeVisible({ timeout: 15_000 })

    // Groups show one per page; scroll pages in until an open one appears.
    const joinBtn = feed(page).getByRole('button', { name: /^Join / })
    for (let i = 0; i < 5 && (await joinBtn.count()) === 0; i++) {
      await page.getByRole('button', { name: /load more/i }).click().catch(() => {})
      await page.waitForTimeout(800)
    }
    const btn = joinBtn.first()
    const label = await btn.getAttribute('aria-label')
    const groupName = label.replace(/^Join /, '')
    const card = feed(page).locator('[data-discover-kind="group"]').filter({ hasText: groupName }).first()
    await btn.click()
    // The card now offers to open the group (its page, not its feed).
    const open = card.getByRole('link', { name: 'Open group', exact: true })
    await expect(open).toBeVisible()
    await open.click()
    await expect(page).toHaveURL(/\/groups\/group/)
    await expect(page.getByRole('heading', { name: groupName })).toBeVisible()
    await expect(page.getByRole('button', { name: /leave|joined/i }).first()).toBeVisible()
    expect(errors).toEqual([])
  })

  test('signed out, Discover shows public items and no member actions', async ({ page, request }) => {
    const errors = watchErrors(page)
    // The server's own answer for an anonymous visitor: public items only.
    const api = await (await request.get(`${SERVER}/discover/feed`)).json()
    expect(api.items.length).toBeGreaterThan(0)
    for (const it of api.items.filter((i) => i.kind === 'post')) expect(it.post.to).toBe('@public')

    await page.goto('/discover') // old link -> the home feed's Discover view
    await expect(page).toHaveURL(/\/$|\/\?/)
    await expect(feed(page)).toBeVisible({ timeout: 15_000 })
    await expect(feed(page).locator('[data-discover-kind="post"]').first()).toBeVisible()
    // No Join / Add to Circle / Heart for visitors -- a sign-in link instead.
    await expect(feed(page).getByRole('button', { name: /^Join |^Ask to join |to a circle$/ })).toHaveCount(0)
    const signIn = feed(page).getByRole('link', { name: /sign in to/i })
    if (await signIn.count()) await expect(signIn.first()).toHaveAttribute('href', '/login')
    // Switching to Community Posts and back works.
    await page.getByRole('button', { name: 'Community Posts' }).click()
    await expect(feed(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Discover', exact: true }).click()
    await expect(feed(page)).toBeVisible()
    expect(errors).toEqual([])
  })
})
