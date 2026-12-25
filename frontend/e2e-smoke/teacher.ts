import { randomUUID } from 'node:crypto'
import { expect, type Page, type PlaywrightWorkerArgs } from '@playwright/test'
import { csrfHeaders, fillChecked, loginAsAdmin } from '../e2e/accounts'
import en from '../src/i18n/en.json' with { type: 'json' }
import { linkIn, waitForMail } from './mailpit'

/** An address no earlier run used. */
export const newAddress = () => `smoke-${randomUUID()}@example.com`

/** Sets the password on the set-password page of `link` and lands in the teacher cabinet. */
export async function setPasswordAt(
  page: Page,
  link: string,
  password: string,
) {
  await page.goto(link)
  await fillChecked(
    page.getByLabel(en.setPassword.password, { exact: true }),
    password,
  )
  await fillChecked(
    page.getByLabel(en.setPassword.confirm, { exact: true }),
    password,
  )
  await page.getByRole('button', { name: en.setPassword.submit }).click()
  await expect(page).toHaveURL(/\/teacher$/)
}

/**
 * The admin creates a teacher, who sets a password with the mailed link. Leaves the page
 * signed in as that teacher.
 */
export async function inviteTeacher(
  page: Page,
  playwright: PlaywrightWorkerArgs['playwright'],
  baseURL: string | undefined,
) {
  const name = 'Smoke Teacher'
  const email = newAddress()
  const password = 'teacher-pass-1'

  const admin = await playwright.request.newContext({ baseURL })
  await loginAsAdmin(admin)
  // The session id changes at login, so the CSRF token may too.
  const created = await admin.post('/api/admin/teachers', {
    headers: await csrfHeaders(admin),
    data: { name, email, timeZone: 'UTC', nativeLanguage: 'en' },
  })
  expect(created.status(), 'creating a teacher').toBe(201)
  // No setPasswordLink: the link is only in the mail.
  expect(await created.json()).toEqual({
    id: expect.any(String),
    mailedTo: email,
  })
  await admin.dispose()

  const text = await waitForMail(page.request, {
    to: email,
    subject: 'Set your TeachDash password',
  })
  await setPasswordAt(page, linkIn(text, baseURL, '/set-password'), password)
  return { name, email, password }
}
