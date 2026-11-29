// Visit every page a person can reach and check none of them crashes,
// shows the error screen, or comes up blank. Cheap, broad, and the first
// line of defence against "this page is just broken".

import { test, expect } from '@playwright/test'
import { fixture, login, watchErrors } from '../helpers.js'

const enc = encodeURIComponent

function memberPages({ user, other }) {
  return [
    '/', '/posts', '/users', `/users/${enc(user.id)}`, `/users/${enc(user.id)}/posts`,
    `/users/${enc(user.id)}/circles`, `/users/${enc(user.id)}/bookmarks`, `/users/${enc(other.id)}`,
    '/groups', '/circles', '/pages', '/pages/terms', '/pages/privacy', '/pages/rules',
    '/search', '/discover', '/servers', '/notifications', '/profile',
    '/posts/new', '/groups/new', '/circles/new',
  ]
}

const ADMIN_PAGES = [
  '/admin', '/admin/users', '/admin/posts', '/admin/groups', '/admin/circles', '/admin/invites',
  '/admin/moderation', '/admin/themes', '/admin/settings', '/admin/pages', '/admin/bookmarks',
  '/admin/discovery', '/admin/logs', '/admin/pages/new', '/admin/invites/new', '/admin/users/new',
]

const PUBLIC_PAGES = ['/', '/login', '/register', '/forgot-password', '/pages/terms', '/pages/privacy', '/users', '/groups']

async function checkPage(page, path, errors) {
  errors.length = 0
  const res = await page.goto(path)
  expect(res?.status() ?? 200, `${path} HTTP status`).toBeLessThan(400)
  // Pages load lazily; wait until something real is on screen.
  await expect
    .poll(async () => (await page.locator('body').innerText()).trim().length, { message: `${path} is blank`, timeout: 15_000 })
    .toBeGreaterThan(40)
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
  expect(await page.getByText(/something went wrong/i).count(), `${path} shows the error screen`).toBe(0)
  expect(errors, `${path} threw in the browser`).toEqual([])
}

test.describe('every page loads', () => {
  test('signed out', async ({ page }) => {
    const errors = watchErrors(page)
    for (const path of PUBLIC_PAGES) await test.step(path, () => checkPage(page, path, errors))
  })

  test('signed in as a member', async ({ page }) => {
    const f = fixture()
    await login(page, f.user.username, f.user.password)
    const errors = watchErrors(page)
    for (const path of memberPages(f)) await test.step(path, () => checkPage(page, path, errors))
  })

  test('signed in as an admin', async ({ page }) => {
    const { admin } = fixture()
    await login(page, admin.username, admin.password)
    const errors = watchErrors(page)
    for (const path of ADMIN_PAGES) await test.step(path, () => checkPage(page, path, errors))
  })
})
