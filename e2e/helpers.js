import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { expect } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))

export const fixture = () => JSON.parse(readFileSync(path.join(here, '.fixture.json'), 'utf8'))
export const SERVER = process.env.E2E_SERVER || 'http://kwln1.local:8080'

// A username no earlier run used. Kowloon usernames: lowercase letters/digits.
export const uniqueName = (prefix) =>
  `${prefix}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`

// Collect uncaught page errors so a spec can assert the page never crashed.
export function watchErrors(page) {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

export async function login(page, username, password) {
  await page.goto('/login')
  await page.locator('input[type=text]').first().fill(username)
  await page.locator('input[type=password]').fill(password)
  await page.locator('button[type=submit]').click()
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15_000 })
}

// Fill and submit the registration form. Returns the username used.
export async function register(page, { inviteCode, username, password = 'e2e-Pass-12345', displayName }) {
  await page.goto(`/register?invite=${encodeURIComponent(inviteCode)}`)
  const text = page.locator('input[type=text]')
  // [0] invite code (pre-filled), [1] username, [2] display name
  await expect(text.nth(0)).toHaveValue(inviteCode)
  await text.nth(1).fill(username)
  if (displayName) await text.nth(2).fill(displayName)
  await page.locator('input[type=email]').fill(`${username}@example.com`)
  const pw = page.locator('input[type=password]')
  await pw.nth(0).fill(password)
  await pw.nth(1).fill(password)
  for (const box of await page.locator('input[type=checkbox]').all()) await box.check()
  await page.locator('button[type=submit]').click()
  await expect(page).not.toHaveURL(/\/register/, { timeout: 15_000 })
  return username
}

// Ask the server directly whether something exists, independent of the UI.
export async function apiGet(request, urlPath, token) {
  return request.get(SERVER + urlPath, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

export async function apiLogin(request, username, password) {
  const res = await request.post(SERVER + '/auth/login', { data: { username, password } })
  return { ok: res.ok(), status: res.status(), body: res.ok() ? await res.json() : null }
}
