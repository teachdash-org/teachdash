import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  fillChecked,
  fillLoginForm,
  createTeacher,
  csrfHeaders,
  expectUserName,
  goToProfile,
  linkPath,
  logOut,
} from './accounts'
import { settle } from './layout'

const TEACHER_PASSWORD = 'teacher-pass-1'

// Only a real browser keeps the history across a reload.
test('[web-auth/R17-S4] Back after a reload elsewhere focuses the title', async ({
  page,
}) => {
  const title = page.getByRole('heading', { name: en.login.title })
  const forgotTitle = page.getByRole('heading', {
    name: en.forgotPassword.title,
  })
  await page.goto('/login')
  await page.getByRole('link', { name: en.login.forgotPassword }).click()
  await expect(forgotTitle).toBeVisible()
  await page.reload()
  await expect(forgotTitle).toBeVisible()

  await page.goBack()

  await expect(page).toHaveURL(/\/login$/)
  await expect(title).toBeFocused()
})

async function setPasswordOnLinkPage(page: Page, link: string) {
  await page.goto(linkPath(link))
  await fillChecked(
    page.getByLabel(en.setPassword.password, { exact: true }),
    TEACHER_PASSWORD,
  )
  await fillChecked(
    page.getByLabel(en.setPassword.confirm, { exact: true }),
    TEACHER_PASSWORD,
  )
  await page.getByRole('button', { name: en.setPassword.submit }).click()
}

async function logIn(page: Page, email: string, password: string) {
  await page.goto('/login')
  await fillLoginForm(page, email, password)
  await page.getByRole('button', { name: en.login.submit }).click()
}

test.describe('with a teacher created by the admin', () => {
  test('[web-auth/R5-S1] Valid link sets the password and opens the cabinet', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const admin = await playwright.request.newContext({ baseURL })
    const teacher = await createTeacher(admin)
    await admin.dispose()

    await setPasswordOnLinkPage(page, teacher.setPasswordLink)

    await expect(page).toHaveURL(/\/teacher$/)
    await expect(
      page.getByRole('heading', { name: en.rail.courses }),
    ).toBeVisible()

    // The teacher can later log in with the new password. The list is loaded first, so no
    // request of the old session is still running when the cookies go.
    await expect(
      page.getByRole('table').or(page.getByText(en.courses.empty)),
    ).toBeVisible()
    await page.context().clearCookies()
    await logIn(page, teacher.email, TEACHER_PASSWORD)
    await expect(page).toHaveURL(/\/teacher$/)
    await expect(
      page.getByRole('heading', { name: en.rail.courses }),
    ).toBeVisible()
  })

  test('[web-auth/R1-S1] Valid credentials open the cabinet', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const admin = await playwright.request.newContext({ baseURL })
    const teacher = await createTeacher(admin, 'Login Teacher')
    // Set the password through the API, so this test does not depend on the page above.
    const link = new URL(teacher.setPasswordLink)
    const token = new URLSearchParams(link.hash.slice(1)).get('token')
    await admin.dispose()
    const anonymous = await playwright.request.newContext({ baseURL })
    const set = await anonymous.post('/api/password-links', {
      headers: await csrfHeaders(anonymous),
      data: { token, password: TEACHER_PASSWORD },
    })
    expect(set.status()).toBe(200)
    await anonymous.dispose()

    await logIn(page, teacher.email, TEACHER_PASSWORD)

    await expect(page).toHaveURL(/\/teacher$/)
    await expect(
      page.getByRole('heading', { name: en.rail.courses }),
    ).toBeVisible()
  })

  test('[web-auth/R4-S1] Logout ends the session', async ({
    page,
    playwright,
    baseURL,
  }) => {
    const admin = await playwright.request.newContext({ baseURL })
    const teacher = await createTeacher(admin, 'Logout Teacher')
    await admin.dispose()
    await setPasswordOnLinkPage(page, teacher.setPasswordLink)
    await expect(page).toHaveURL(/\/teacher$/)

    await logOut(page)

    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole('heading', { name: en.login.title }),
    ).toBeVisible()
    await page.goto('/teacher')
    await expect(page).toHaveURL(/\/login$/)
    await expect(
      page.getByRole('heading', { name: en.login.title }),
    ).toBeVisible()
  })

  test('[web-client/R36-S10] Below 64rem the header Log out focuses the login h1', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    const admin = await playwright.request.newContext({ baseURL })
    const teacher = await createTeacher(admin, 'Focus Teacher')
    await admin.dispose()
    await setPasswordOnLinkPage(page, teacher.setPasswordLink)
    await expect(page).toHaveURL(/\/teacher$/)

    await logOut(page)

    await expect(
      page.getByRole('heading', { name: en.login.title }),
    ).toBeFocused()
  })

  test('[web-client/R36-S9] Below 64rem the Profile menu link and Back focus the new h1', async ({
    page,
    playwright,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    const admin = await playwright.request.newContext({ baseURL })
    const teacher = await createTeacher(admin, 'Focus Teacher')
    await admin.dispose()
    await setPasswordOnLinkPage(page, teacher.setPasswordLink)
    await expect(page).toHaveURL(/\/teacher$/)

    await goToProfile(page)
    const expectFocusedTitle = async (name: string) => {
      const title = page.getByRole('heading', { name, level: 1 })
      await expect(title).toBeFocused()
      await settle(page)
      const widths = await title.evaluate((node) => {
        const text = document.createRange()
        text.selectNodeContents(node)
        return {
          heading: node.getBoundingClientRect().width,
          text: text.getBoundingClientRect().width,
        }
      })
      expect(widths.heading).toBeLessThanOrEqual(widths.text + 1)
    }
    await expectFocusedTitle(en.profile.title)

    await page
      .getByRole('button', {
        name: `${en.titleBar.back}: ${en.rail.courses}`,
      })
      .click()
    await expectFocusedTitle(en.rail.courses)
  })

  test('[web-auth/R5-S10] A logged-in admin uses a teacher link', async ({
    page,
  }) => {
    // page.request shares the page's cookies, so this logs the admin in the browser.
    const teacher = await createTeacher(page.request, 'Linked Teacher')
    await page.goto('/admin')
    await expect(
      page.getByRole('heading', { name: en.rail.teachers }),
    ).toBeVisible()

    await setPasswordOnLinkPage(page, teacher.setPasswordLink)

    await expect(page).toHaveURL(/\/teacher$/)
    await expect(
      page.getByRole('heading', { name: en.rail.courses }),
    ).toBeVisible()
    await expectUserName(page, teacher.name)
    // The admin's session has ended: the admin cabinet is not available.
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/teacher$/)
  })
})
