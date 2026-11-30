import { test, expect } from '@playwright/test'
import { fixture, login, watchErrors, uniqueName } from '../helpers.js'

test.describe('groups', () => {
  test('make a group (with a location), someone joins, and they show as a member', async ({ browser }) => {
    const { user, other } = fixture()
    const name = uniqueName('E2E Group ')

    // Alice makes an open group.
    const alice = await browser.newPage()
    const aliceErrors = watchErrors(alice)
    await login(alice, user.username, user.password)
    await alice.goto('/groups/new')
    await alice.getByPlaceholder('Group name').fill(name)
    await alice.getByPlaceholder(/city, region/i).fill('Las Vegas')
    await alice.getByRole('button', { name: /create group/i }).click()
    await expect(alice).toHaveURL(/\/groups\/group/, { timeout: 15_000 })
    await expect(alice.getByRole('heading', { name })).toBeVisible()
    const groupUrl = alice.url()
    expect(aliceErrors).toEqual([])

    // Bob joins.
    const bob = await browser.newPage()
    const bobErrors = watchErrors(bob)
    await login(bob, other.username, other.password)
    await bob.goto(groupUrl)
    await bob.getByRole('button', { name: /^join$/i }).click()
    await expect(bob.getByRole('button', { name: /leave|joined/i }).first()).toBeVisible()

    // After a reload Bob is still a member, and listed as one.
    await bob.reload()
    await expect(bob.getByRole('button', { name: /leave|joined/i }).first()).toBeVisible()
    await expect(bob.getByText('E2E Bob').first()).toBeVisible()
    expect(bobErrors).toEqual([])
  })
})

test.describe('group moderation', () => {
  test('the owner removes a member from the member list', async ({ browser }) => {
    const { user, other } = fixture()
    const name = uniqueName('E2E Mod Group ')

    const alice = await browser.newPage()
    const aliceErrors = watchErrors(alice)
    await login(alice, user.username, user.password)
    await alice.goto('/groups/new')
    await alice.getByPlaceholder('Group name').fill(name)
    await alice.getByRole('button', { name: /create group/i }).click()
    await expect(alice).toHaveURL(/\/groups\/group/, { timeout: 15_000 })
    const groupUrl = alice.url()

    const bob = await browser.newPage()
    await login(bob, other.username, other.password)
    await bob.goto(groupUrl)
    await bob.getByRole('button', { name: /^join$/i }).click()
    await expect(bob.getByRole('button', { name: /leave|joined/i }).first()).toBeVisible()
    // A plain member gets no moderation menus.
    await bob.reload()
    await expect(bob.getByRole('button', { name: /^manage /i })).toHaveCount(0)

    // The owner sees Bob, badged as nothing special, with a Manage menu.
    await alice.reload()
    const manage = alice.getByRole('button', { name: /^manage e2e bob/i })
    await expect(manage).toBeVisible()
    await expect(alice.getByRole('link', { name: /owner/i }).first()).toBeVisible()
    await manage.click()
    const menu = alice.getByRole('menu')
    await expect(menu.getByRole('menuitem', { name: /make moderator/i })).toBeVisible()
    alice.once('dialog', (d) => d.accept())
    await menu.getByRole('menuitem', { name: /remove from group/i }).click()
    await expect(alice.getByText(/was removed from the group/i)).toBeVisible()
    await expect(alice.getByRole('button', { name: /^manage e2e bob/i })).toHaveCount(0)

    // Bob is out: back to Join.
    await bob.reload()
    await expect(bob.getByRole('button', { name: /^join$/i })).toBeVisible()
    expect(aliceErrors).toEqual([])
  })
})
