import { test } from '@playwright/test'
import fs from 'fs'
import { fixture, login } from '../helpers.js'

const OUT = process.env.SHOTS_OUT || 'e2e/.shots'
const MODE = process.env.SHOTS_DIR_MODE || 'ltr'
// Fixed clock so "5m ago" style times don't differ between runs.
test.setTimeout(300_000)
const NOW = new Date('2026-12-01T12:00:00Z')

async function prep(page) {
  await page.clock.setFixedTime(NOW)
  if (MODE === 'rtl') {
    await page.addInitScript(() => { try { localStorage.setItem('kowloon_dir', 'rtl') } catch {} })
  }
}

async function shot(page, project, name, url) {
  await page.goto(url)
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(800)
  fs.mkdirSync(`${OUT}/${project}`, { recursive: true })
  await page.screenshot({ path: `${OUT}/${project}/${name}.png`, fullPage: false })
}

test('signed out', async ({ page }, info) => {
  await prep(page)
  for (const [name, url] of [['home-out', '/'], ['login', '/login'], ['register', '/register']]) {
    await shot(page, info.project.name, name, url)
  }
})

test('signed in', async ({ page }, info) => {
  await prep(page)
  const { admin } = fixture()
  await login(page, admin.username, admin.password)
  // A post to open: the newest one on the server's posts page.
  await page.goto('/posts')
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
  const links = page.locator('a[href^="/posts/post"]')
  const href = (await links.count()) ? await links.first().getAttribute('href', { timeout: 2000 }) : null
  const pages = [
    ['home', '/'],
    ['post', href || '/posts'],
    ['new-post', '/posts/new'],
    ['user', `/users/${encodeURIComponent(admin.id)}`],
    ['groups', '/groups'],
    ['circles', '/circles'],
    ['notifications', '/notifications'],
    ['search', '/search?q=e2e'],
    ['profile', '/profile'],
    ['admin', '/admin'],
    ['admin-posts', '/admin/posts'],
    ['admin-settings', '/admin/settings'],
  ]
  for (const [name, url] of pages) await shot(page, info.project.name, name, url)
  // Open menus: the user menu / drawer on whichever layout this is.
  await page.goto('/')
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
})
