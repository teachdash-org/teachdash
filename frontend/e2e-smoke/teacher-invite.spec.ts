import { expect, test } from '@playwright/test'
import { loginInUi, logOut } from '../e2e/accounts'
import { inviteTeacher } from './teacher'

test('A new teacher sets a password with the mailed link and signs in', async ({
  page,
  playwright,
  baseURL,
}) => {
  const teacher = await inviteTeacher(page, playwright, baseURL)

  await logOut(page)
  await expect(page).toHaveURL(/\/login$/)
  await loginInUi(page, teacher, /\/teacher$/)
})
