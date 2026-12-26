import { expect, test } from '@playwright/test'
import { fillChecked, loginInUi, logOut } from '../e2e/accounts'
import en from '../src/i18n/en.json' with { type: 'json' }
import { linkIn, waitForMail } from './mailpit'
import { inviteTeacher, setPasswordAt } from './teacher'

test('A teacher resets a forgotten password with the mailed link', async ({
  page,
  playwright,
  baseURL,
}) => {
  const teacher = await inviteTeacher(page, playwright, baseURL)
  // /forgot-password is for a signed-out visitor.
  await logOut(page)
  await expect(page).toHaveURL(/\/login$/)

  await page.goto('/forgot-password')
  await fillChecked(
    page.getByLabel(en.login.email, { exact: true }),
    teacher.email,
  )
  await page.getByRole('button', { name: en.forgotPassword.submit }).click()
  await expect(page.getByText(en.forgotPassword.sent)).toBeVisible()

  const text = await waitForMail(page.request, {
    to: teacher.email,
    subject: 'Reset your TeachDash password',
  })
  const password = 'teacher-pass-2'
  await setPasswordAt(page, linkIn(text, baseURL, '/set-password'), password)

  await logOut(page)
  await expect(page).toHaveURL(/\/login$/)
  await loginInUi(page, { email: teacher.email, password }, /\/teacher$/)
})
