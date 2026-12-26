import { expect, test } from '@playwright/test'
import { csrfHeaders, fillChecked, logOut } from '../e2e/accounts'
import en from '../src/i18n/en.json' with { type: 'json' }
import { linkIn, waitForMail } from './mailpit'
import { inviteTeacher, newAddress } from './teacher'

test('A visitor joins a teacher and verifies the address with the mailed link', async ({
  page,
  playwright,
  baseURL,
}) => {
  const teacher = await inviteTeacher(page, playwright, baseURL)
  const created = await page.request.post('/api/teacher/join-link', {
    headers: await csrfHeaders(page.request),
  })
  expect(created.status(), 'creating the join link').toBe(200)
  const { link } = (await created.json()) as { link: string }
  await logOut(page)
  await expect(page).toHaveURL(/\/login$/)

  const email = newAddress()
  await page.goto(link)
  await fillChecked(page.getByLabel(en.join.name), 'Smoke Student')
  await fillChecked(page.getByLabel(en.join.email), email)
  await page.getByLabel(en.join.nativeLanguage).selectOption('ru')
  await fillChecked(
    page.getByLabel(en.join.password, { exact: true }),
    'student-pass-1',
  )
  await fillChecked(
    page.getByLabel(en.join.confirm, { exact: true }),
    'student-pass-1',
  )
  const answer = page.waitForResponse((response) =>
    response.url().endsWith('/api/join-links/join'),
  )
  await page.getByRole('button', { name: en.join.submit }).click()

  const joined = await answer
  expect(joined.status()).toBe(202)
  // No verifyLink: the link is only in the mail.
  expect(await joined.json()).toEqual({ mailedTo: email })
  await expect(
    page.getByText(
      en.join.mailSent
        .replace('{{email}}', email)
        .replace('{{teacher}}', teacher.name),
    ),
  ).toBeVisible()

  const text = await waitForMail(page.request, {
    to: email,
    subject: 'Подтверждение регистрации в TeachDash',
  })
  expect(text).toContain('Здравствуйте!')
  await page.goto(linkIn(text, baseURL, '/verify-email'))

  // The page language follows the browser, not the student's native language.
  await expect(page).toHaveURL(/\/student$/)
  await expect(
    page.getByText(en.join.joined.replace('{{teacher}}', teacher.name)),
  ).toBeVisible()
})
