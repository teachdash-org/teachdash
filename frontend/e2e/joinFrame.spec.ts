import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { settle } from './layout'

const STORAGE_KEY = 'teachdash.lang'
const unauthenticated = {
  status: 401,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
}

async function stubSession(page: Page, role?: string) {
  await page.route('**/api/me', (route) =>
    route.fulfill(
      role
        ? {
            json: {
              id: '1',
              name: 'Anna Smith',
              email: 'anna@example.com',
              role,
              timeZone: 'UTC',
              nativeLanguage: role === 'ADMIN' ? undefined : 'en',
            },
          }
        : unauthenticated,
    ),
  )
}

// The preview answers with `teacherName`, with 410, or only when `gate` opens.
async function stubPreview(
  page: Page,
  answer: 'ok' | 'invalid' | { gate: Promise<void> } = 'ok',
  teacherName = 'Мария',
) {
  await page.route('**/api/join-links/preview', async (route) => {
    if (typeof answer === 'object') {
      await answer.gate
    }
    await (answer === 'invalid'
      ? route.fulfill({
          status: 410,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 410, code: 'LINK_INVALID' }),
        })
      : route.fulfill({ json: { teacherName } }))
  })
}

async function setLanguage(page: Page, code: 'en' | 'ru') {
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [STORAGE_KEY, code],
  )
}

// A fragment-only change is not a reload, so leave the page first.
async function openJoin(page: Page) {
  await page.goto('about:blank')
  await page.goto('/join#token=abc')
}

const band = (page: Page) => page.getByRole('banner')

async function boxOf(locator: ReturnType<Page['locator']>) {
  const box = await locator.boundingBox()
  expect(box, 'the element has a box').not.toBeNull()
  return box!
}

async function tokenPx(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement('div')
    probe.style.width = `var(${name})`
    document.body.append(probe)
    const value = probe.getBoundingClientRect().width
    probe.remove()
    return value
  }, token)
}

// The title's top measured from the bottom edge of the band; the page has one heading.
async function titleOffset(page: Page) {
  const bandBox = await boxOf(band(page))
  const heading = page.getByRole('heading')
  await expect(heading).toHaveCount(1)
  const titleBox = await boxOf(heading)
  return titleBox.y - (bandBox.y + bandBox.height)
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow, 'no horizontal scrolling').toBeLessThanOrEqual(0)
}

async function expectSelectFirstTabStop(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  await page.keyboard.press('Tab')
  const focused = page.locator(':focus')
  expect(
    await focused.evaluate((element) => element.tagName),
    'the first tab stop is the language select',
  ).toBe('SELECT')
  expect(
    await focused.evaluate((element) => element.closest('header') !== null),
  ).toBe(true)
}

test('[web-client/R43-S8] The join page uses the same frame and offset', async ({
  page,
}) => {
  for (const code of ['en', 'ru'] as const) {
    const text = code === 'ru' ? ru : en
    await setLanguage(page, code)
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 })

      // the offset of the login title is the reference
      await stubSession(page)
      await page.goto('/login')
      await expect(
        page.getByRole('heading', { name: text.login.title }),
      ).toBeVisible()
      const login = Math.round(await titleOffset(page))

      // checking: the preview is held
      let open: () => void = () => undefined
      const gate = new Promise<void>((resolve) => (open = resolve))
      await page.unroute('**/api/join-links/preview')
      await stubPreview(page, { gate })
      await openJoin(page)
      await expect(page.getByText(text.ui.loading)).toBeVisible()
      await expect(band(page)).toBeVisible()
      expect(Math.round(await titleOffset(page)), 'checking').toBe(login)
      open()

      // the visitor form
      await expect(page.getByLabel(text.join.name)).toBeVisible()
      expect(Math.round(await titleOffset(page)), 'form').toBe(login)
      expect(await band(page).locator('h1, h2, h3').count()).toBe(0)
      await expectSelectFirstTabStop(page)
      const formWidth = await tokenPx(page, '--form-width')
      const gutter = await tokenPx(page, '--space-group')
      const expected = Math.min(formWidth, width - 2 * gutter)
      const column = await boxOf(page.locator('form'))
      expect(column.width, 'form width').toBeCloseTo(expected, 0)
      expect(column.x + column.width / 2, 'form is centred').toBeCloseTo(
        width / 2,
        0,
      )
      for (const label of [text.join.name, text.join.email]) {
        const input = await boxOf(page.getByLabel(label))
        expect(input.width, label).toBeCloseTo(expected, 0)
      }
      await expectNoHorizontalScroll(page)

      // the submit stays reachable, also in a short window
      await page.setViewportSize({ width, height: 400 })
      const submit = page.getByRole('button', { name: text.join.submit })
      await submit.scrollIntoViewIfNeeded()
      await expect(submit).toBeInViewport()
      await page.setViewportSize({ width, height: 800 })

      // a banner grows the form downward only
      await page.route('**/api/join-links/join', (route) =>
        route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 409, code: 'EMAIL_TAKEN' }),
        }),
      )
      await page.getByLabel(text.join.name).fill('Anna')
      await page.getByLabel(text.join.email).fill('anna@example.com')
      await page.getByLabel(text.join.nativeLanguage).selectOption({ index: 1 })
      await page
        .getByLabel(text.join.password, { exact: true })
        .fill('student-pass-1')
      await page
        .getByLabel(text.join.confirm, { exact: true })
        .fill('student-pass-1')
      await submit.click()
      await expect(page.getByRole('alert')).toBeVisible()
      expect(Math.round(await titleOffset(page)), 'after a banner').toBe(login)
      await page.unroute('**/api/join-links/join')

      // the invalid-link banner
      await page.unroute('**/api/join-links/preview')
      await stubPreview(page, 'invalid')
      await openJoin(page)
      await expect(page.getByRole('alert')).toBeVisible()
      expect(Math.round(await titleOffset(page)), 'invalid').toBe(login)
      await expect(page.locator('form')).toHaveCount(0)
      await expectNoHorizontalScroll(page)

      // a signed-in student, teacher and admin: the same band and first tab stop
      for (const role of ['STUDENT', 'TEACHER', 'ADMIN']) {
        await page.unroute('**/api/me')
        await stubSession(page, role)
        await openJoin(page)
        await expect(
          page.getByRole('heading', { name: text.join.title }),
        ).toBeVisible()
        await expect(band(page)).toBeVisible()
        await expect(
          band(page).getByRole('combobox', { name: /^(Language|Язык)$/ }),
        ).toBeVisible()
        expect(Math.round(await titleOffset(page)), role).toBe(login)
        await expectSelectFirstTabStop(page)
        await expectNoHorizontalScroll(page)
      }
      await page.unroute('**/api/me')
      await page.unroute('**/api/join-links/preview')
    }
  }
})

// Fills the visitor form with values the browser accepts.
async function fillForm(page: Page) {
  await page.getByLabel(en.join.name).fill('Anna')
  await page.getByLabel(en.join.email).fill('anna@example.com')
  await page.getByLabel(en.join.nativeLanguage).selectOption({ index: 1 })
  await page
    .getByLabel(en.join.password, { exact: true })
    .fill('student-pass-1')
  await page.getByLabel(en.join.confirm, { exact: true }).fill('student-pass-1')
}

test('[web-auth/R7-S5] The submit is in the full-width variant', async ({
  page,
}) => {
  // given a visitor and a working link
  await stubSession(page)
  await stubPreview(page)
  for (const width of [360, 1280]) {
    // when the form is shown
    await page.setViewportSize({ width, height: 800 })
    await openJoin(page)
    const submit = page.getByRole('button', { name: en.join.submit })
    await expect(submit).toBeVisible()

    // then full width below 64rem and its natural width from 64rem (web-client R27-S9,
    // decision 29)
    const column = await boxOf(page.locator('form'))
    const button = await boxOf(submit)
    if (width === 360) {
      expect(button.width, 'full width at 360').toBeCloseTo(column.width, 0)
    } else {
      expect(button.width, 'natural width at 1280').toBeLessThan(
        column.width - 1,
      )
    }
  }
})

test('[web-auth/R7-S13] The busy submit keeps its minimum width', async ({
  page,
}) => {
  // given a visitor, a working link and a held join, at a width where the button has
  // its natural width
  await page.setViewportSize({ width: 1280, height: 800 })
  await stubSession(page)
  await stubPreview(page)
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/join-links/join', async (route) => {
    await gate
    await route.fulfill({
      status: 429,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 429, code: 'RATE_LIMITED' }),
    })
  })
  await openJoin(page)
  await fillForm(page)
  const idle = await boxOf(page.getByRole('button', { name: en.join.submit }))

  // when the visitor submits
  await page.getByRole('button', { name: en.join.submit }).click()

  // then the busy button is no narrower than the idle one
  const busy = page.getByRole('button', { name: en.join.submitting })
  await expect(busy).toBeDisabled()
  const busyBox = await boxOf(busy)
  expect(busyBox.width).toBeGreaterThanOrEqual(idle.width - 0.5)
  release()
  await expect(page.getByRole('alert')).toBeVisible()
})

test('[web-auth/R11-S16] The notice fits a phone', async ({ page }) => {
  // given a long address, teacher name and development link
  const email = `${'a'.repeat(64)}@${'b'.repeat(31)}.com`
  const teacher = `Мария${'Константинопольская'.repeat(4)}`
  const verifyLink = `http://localhost:8081/verify-email#token=${'x'.repeat(120)}`
  expect(email).toHaveLength(100)
  await page.setViewportSize({ width: 360, height: 800 })
  await stubSession(page)
  await stubPreview(page, 'ok', teacher)

  for (const [code, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let sent = 0
    await page.route('**/api/join-links/join', async (route) => {
      sent += 1
      if (sent === 2) await gate
      await (sent === 3
        ? route.fulfill({
            status: 429,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: 429, code: 'RATE_LIMITED' }),
          })
        : route.fulfill({
            status: 202,
            json: { mailedTo: email, verifyLink },
          }))
    })
    await setLanguage(page, code)
    await openJoin(page)
    await page.getByLabel(text.join.name).fill('Anna Student')
    await page.getByLabel(text.join.email).fill(email)
    await page.getByLabel(text.join.nativeLanguage).selectOption('en')
    await page
      .getByLabel(text.join.password, { exact: true })
      .fill('student-pass-1')
    await page
      .getByLabel(text.join.confirm, { exact: true })
      .fill('student-pass-1')
    await page.getByRole('button', { name: text.join.submit }).click()

    // The notice's wrapping texts and banners stay whole, and the button fills the column.
    const column = page.locator('main')
    const button = page.locator('main button[type="submit"]')
    const sentence = text.join.mailSent
      .replace('{{email}}', email)
      .replace('{{teacher}}', teacher)
    const check = async (state: string) => {
      await settle(page)
      const fits = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      )
      expect(fits, `${code} ${state}: no horizontal scroll`).toBe(true)
      for (const element of await column.locator('p').all()) {
        const cut = await element.evaluate(
          (node) => node.scrollWidth - node.clientWidth,
        )
        expect(cut, `${code} ${state}: nothing cut`).toBeLessThanOrEqual(0)
      }
      const own = await boxOf(button)
      const frame = await boxOf(column)
      expect(own.width).toBeCloseTo(frame.width, 0)
      for (const banner of await column
        .locator('[role="alert"], [role="status"] > *')
        .all()) {
        const box = await boxOf(banner)
        const gap =
          box.y >= own.y
            ? box.y - (own.y + own.height)
            : own.y - (box.y + box.height)
        expect(gap, `${code} ${state}: apart`).toBeGreaterThan(0)
      }
    }

    // when and then, state by state
    await expect(page.getByText(sentence)).toBeVisible()
    await expect(page.getByText(verifyLink)).toBeVisible()
    await check('notice')
    const idle = await boxOf(button)

    await button.click()
    await expect(
      page.getByRole('button', { name: text.mailedLink.sending }),
    ).toBeDisabled()
    await check('busy')
    expect((await boxOf(button)).width).toBeCloseTo(idle.width, 0)

    release()
    await expect(page.getByText(text.mailedLink.sentAgain)).toBeVisible()
    await check('sent again')

    await button.click()
    await expect(page.getByText(text.errors.RATE_LIMITED)).toBeVisible()
    await check('rate limited')
    await page.unroute('**/api/join-links/join')
  }
})
