import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  createStudent,
  createTeacherWithJoinLink,
  fillLoginForm,
  goToProfile,
  linkPath,
  loginInUi,
} from './accounts'
import { settle } from './layout'

test('[web-auth/R12-S1] A visitor joins with a real link and lands in the student cabinet', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given
  const teacher = await createTeacherWithJoinLink(
    playwright,
    baseURL,
    'Maria Teacher',
  )
  await page.goto(teacher.joinLinkPath)
  await expect(
    page.getByText(en.join.intro.replace('{{teacher}}', teacher.name)),
  ).toBeVisible()

  // when
  await page.getByLabel(en.join.name).fill('Anna Student')
  await page
    .getByLabel(en.join.email)
    .fill(
      `anna-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    )
  await page.getByLabel(en.join.nativeLanguage).selectOption('en')
  await page
    .getByLabel(en.join.password, { exact: true })
    .fill('student-pass-1')
  await page.getByLabel(en.join.confirm, { exact: true }).fill('student-pass-1')
  await page.getByRole('button', { name: en.join.submit }).click()

  // then
  // no mail on the local stack: the notice shows the link the mail would hold
  const verifyLink = page.getByText(/\/verify-email#token=/)
  await expect(verifyLink, 'the notice shows the verifyLink').toBeVisible()
  await page.goto(linkPath(await verifyLink.innerText()))
  await expect(page).toHaveURL(/\/student$/)
  await expect(
    page.getByText(en.join.joined.replace('{{teacher}}', teacher.name)),
  ).toBeVisible()
  // the verification page hands over with focus on the cabinet title
  await expect(
    page.getByRole('heading', { level: 1, name: en.cabinet.student }),
  ).toBeFocused()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/You joined/)).toHaveCount(0)
})

test('[web-auth/R15-S2] A student with an account signs in by keyboard and returns to the join page', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student with no teacher, not signed in, on another teacher's join link
  const teacher = await createTeacherWithJoinLink(
    playwright,
    baseURL,
    'Maria Teacher',
  )
  const former = await createTeacherWithJoinLink(playwright, baseURL)
  const student = await createStudent(playwright, baseURL, former, {
    withTeacher: false,
  })
  await page.goto(teacher.joinLinkPath)
  await expect(page.getByLabel(en.join.name)).toBeVisible()

  // when Enter is pressed on "Sign in" and the student logs in
  await page
    .getByRole('main')
    .getByRole('link', { name: en.join.signIn })
    .press('Enter')
  await expect(page).toHaveURL(/\/login$/)
  await fillLoginForm(page, student.email, student.password)
  await page.getByRole('button', { name: en.login.submit }).click()

  // then the join page with the same link, focus on its title
  await expect(page).toHaveURL(teacher.joinLinkPath)
  await expect(
    page.getByRole('heading', { level: 1, name: en.join.title }),
  ).toBeFocused()

  // when the student joins
  await page
    .getByRole('button', {
      name: en.join.joinButton.replace('{{teacher}}', teacher.name),
    })
    .click()

  // then
  await expect(page).toHaveURL(/\/student$/)
  await expect(
    page.getByText(en.join.joined.replace('{{teacher}}', teacher.name)),
  ).toBeVisible()
})

test('[web-auth/R7-S2] The token stays in the address bar after a reload', async ({
  page,
}) => {
  // given
  const previews: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/join-links/preview')) {
      previews.push(request.postData() ?? '')
    }
  })

  // when
  await page.goto('/join#token=abc')
  await expect(page.getByText(en.errors.LINK_INVALID)).toBeVisible()
  await page.reload()
  await expect(page.getByText(en.errors.LINK_INVALID)).toBeVisible()

  // then
  expect(page.url()).toMatch(/\/join#token=abc$/)
  expect(previews).toEqual(['{"token":"abc"}', '{"token":"abc"}'])
})

test('[web-auth/R8-S7] The status shows once', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student with no teacher who has just joined with a real link
  const teacher = await createTeacherWithJoinLink(
    playwright,
    baseURL,
    'Maria Teacher',
  )
  const former = await createTeacherWithJoinLink(playwright, baseURL)
  const student = await createStudent(playwright, baseURL, former, {
    withTeacher: false,
  })
  await loginInUi(page, student, /\/student$/)
  await page.goto(teacher.joinLinkPath)
  await page
    .getByRole('button', {
      name: en.join.joinButton.replace('{{teacher}}', teacher.name),
    })
    .click()
  await expect(page).toHaveURL(/\/student$/)
  const status = page.getByText(
    en.join.joined.replace('{{teacher}}', teacher.name),
  )
  await expect(status).toBeVisible()
  const cabinet = page.getByRole('heading', { name: en.cabinet.student })
  // the pressed Join button is gone: focus is on the cabinet title (design.md A11y)
  await expect(cabinet).toBeFocused()

  // when the student goes to the profile page and back with the Back button
  await goToProfile(page)
  await page.goBack()

  // then the status is not shown again
  await expect(cabinet).toBeVisible()
  await expect(status).toHaveCount(0)

  // when the student goes to the profile page and back with the navigation
  await goToProfile(page)
  await page
    .getByRole('navigation', { name: en.rail.label })
    .getByRole('link', { name: en.rail.home, exact: true })
    .click()

  // then
  await expect(cabinet).toBeVisible()
  await expect(status).toHaveCount(0)

  // when the page is reloaded, then
  await page.reload()
  await expect(cabinet).toBeVisible()
  await expect(status).toHaveCount(0)
})

test('A long teacher name without spaces wraps inside the Join button at 360 CSS px', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a signed-in student with no teacher
  const name = 'Konstantinopolskaya'.repeat(5).slice(0, 80)
  const teacher = await createTeacherWithJoinLink(playwright, baseURL, name)
  const former = await createTeacherWithJoinLink(playwright, baseURL)
  const student = await createStudent(playwright, baseURL, former, {
    withTeacher: false,
  })
  await page.setViewportSize({ width: 360, height: 800 })
  await loginInUi(page, student, /\/student$/)

  // when
  await page.goto(teacher.joinLinkPath)
  const join = page.getByRole('button', {
    name: en.join.joinButton.replace('{{teacher}}', name),
  })
  await expect(join).toBeVisible()
  await settle(page)

  // then the label takes several lines inside the button, with no horizontal scroll
  const layout = await join.evaluate((node) => {
    const box = node.getBoundingClientRect()
    // text rectangles only: element boxes would count as extra lines
    const lines: DOMRect[] = []
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const range = document.createRange()
      range.selectNodeContents(walker.currentNode)
      lines.push(...range.getClientRects())
    }
    return {
      lines: new Set(lines.map((line) => Math.round(line.top))).size,
      textInside: lines.every(
        (line) => line.left >= box.left && line.right <= box.right,
      ),
      right: box.right,
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }
  })
  expect(layout.lines).toBeGreaterThan(1)
  expect(layout.textInside).toBe(true)
  expect(layout.right).toBeLessThanOrEqual(360)
  expect(layout.scroll).toBeLessThanOrEqual(layout.client)
})

// The join request waits until the returned function is called, then fails.
async function holdJoin(page: Page) {
  const sent: string[] = []
  let release: () => void = () => undefined
  await page.route('**/api/join-links/join', async (route) => {
    sent.push(route.request().url())
    await new Promise<void>((resolve) => (release = resolve))
    await route.fulfill({
      status: 429,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 429, code: 'RATE_LIMITED' }),
    })
  })
  return { sent, release: () => release() }
}

async function stubTeacher(page: Page) {
  await page.route('**/api/join-links/preview', (route) =>
    route.fulfill({
      json: {
        teacherName:
          route.request().postDataJSON().token === 'abc' ? 'Мария' : 'Ольга',
      },
    }),
  )
}

async function fillJoinForm(page: Page) {
  await page.getByLabel(en.join.name).fill('Anna')
  await page.getByLabel(en.join.email).fill('anna@example.com')
  await page.getByLabel(en.join.nativeLanguage).selectOption('en')
  await page
    .getByLabel(en.join.password, { exact: true })
    .fill('student-pass-1')
  await page.getByLabel(en.join.confirm, { exact: true }).fill('student-pass-1')
}

test('[web-auth/R7-S12] After a failed join focus returns to the control that had it', async ({
  page,
}) => {
  // given a filled form and a held join
  await stubTeacher(page)
  const join = await holdJoin(page)
  await page.goto('/join#token=abc')
  await fillJoinForm(page)
  const submit = page.getByRole('button', { name: en.join.submit })
  const password = page.getByLabel(en.join.password, { exact: true })
  const busy = page.getByRole('button', { name: en.join.submitting })
  const fail = async (requests: number) => {
    await expect(busy).toBeDisabled()
    await expect(password).toBeDisabled()
    await expect.poll(() => join.sent.length).toBe(requests)
    join.release()
    await expect(page.getByRole('alert')).toHaveText(en.errors.RATE_LIMITED)
  }

  // when the submit is clicked, then it has the focus again
  await submit.click()
  await fail(1)
  await expect(submit).toBeFocused()

  // when Enter is pressed in a field, then that field has it
  await password.press('Enter')
  await fail(2)
  await expect(password).toBeFocused()

  // when the person moves to the link while the request runs, then the link keeps it
  await submit.click()
  await expect(busy).toBeDisabled()
  const link = page
    .getByRole('main')
    .getByRole('link', { name: en.join.signIn })
  await link.focus()
  await fail(3)
  await expect(link).toBeFocused()
})

test('[web-auth/R8-S5] After a failed join focus returns to the Join button', async ({
  page,
}) => {
  // given a signed-in student and a held join
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: {
        id: '1',
        name: 'Anna',
        email: 'anna@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      },
    }),
  )
  await stubTeacher(page)
  const join = await holdJoin(page)
  await page.goto('/join#token=abc')
  const button = page.getByRole('button', {
    name: en.join.joinButton.replace('{{teacher}}', 'Мария'),
  })

  for (const requests of [1, 2]) {
    // when the button is pressed and the request fails
    await button.click()
    await expect(
      page.getByRole('button', { name: en.join.joining }),
    ).toBeDisabled()
    await expect.poll(() => join.sent.length).toBe(requests)
    join.release()

    // then
    await expect(page.getByRole('alert')).toHaveText(en.errors.RATE_LIMITED)
    await expect(button).toBeFocused()
  }
})

test('[web-auth/R7-S21] A link pasted into the same tab is checked, and the title takes focus', async ({
  page,
}) => {
  // given a partly filled form
  await stubTeacher(page)
  const urls: string[] = []
  const bodies: string[] = []
  page.on('request', (request) => {
    urls.push(request.url())
    if (request.url().endsWith('/api/join-links/preview')) {
      bodies.push(request.postData() ?? '')
    }
  })
  await page.goto('/join#token=abc')
  await page.getByLabel(en.join.name).fill('Anna')
  await page.evaluate(() => Object.assign(window, { sameDocument: true }))

  // when only the fragment changes
  await page.goto('/join#token=def')

  // then the new teacher's empty form, in the same document
  await expect(
    page.getByText(en.join.intro.replace('{{teacher}}', 'Ольга')),
  ).toBeVisible()
  await expect(page.getByLabel(en.join.name)).toHaveValue('')
  await expect(page.getByRole('heading', { name: en.join.title })).toBeFocused()
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true)
  expect(bodies).toEqual(['{"token":"abc"}', '{"token":"def"}'])
  expect(urls.filter((url) => url.includes('def'))).toEqual([])
})
