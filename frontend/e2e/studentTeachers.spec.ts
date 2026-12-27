import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { createTeacherAndLoginInUi } from './accounts'
import { settle, stableBox } from './layout'

// The signed-in teacher's session is shown as a student; the teachers request is answered
// by `answer`.
async function actAsStudent(page: Page, answer: Parameters<Page['route']>[1]) {
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            id: '1',
            name: 'Anna Smith',
            email: 'anna@example.com',
            role: 'STUDENT',
            timeZone: 'UTC',
          },
        })
      : route.fallback(),
  )
  // one course with a target language: the navigation shows "Dictionary" (web-client R36)
  await page.route('**/api/student/courses', (route) =>
    route.fulfill({
      json: [
        {
          id: '7',
          title: 'Basic English',
          instructionLanguage: 'en',
          targetLanguage: 'en',
        },
      ],
    }),
  )
  await page.route('**/api/student/teachers', answer)
}

const failure = {
  status: 500,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
}

test('[web-student-teachers/R1-S4] Focus stays on Try again while the retry is held', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a failed first load and a retry request that is held
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  let requests = 0
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await actAsStudent(page, async (route) => {
    requests += 1
    if (requests > 1) await gate
    await route.fulfill(failure)
  })
  await page.goto('/student/teachers')
  const button = page.getByRole('button', { name: en.ui.tryAgain })
  await expect(button).toBeVisible()
  expect(requests).toBe(1)

  // when the button is pressed with the keyboard
  await button.focus()
  await page.keyboard.press('Enter')

  // then it keeps its label, is aria-disabled (not native), and keeps the focus
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).not.toHaveAttribute('disabled', /.*/)
  await expect(button).toBeFocused()
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(false)

  // and a second press sends no second request
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  // and a second mouse click keeps the focus on it (not <body>) and sends nothing
  if (test.info().project.name === 'desktop-chromium') {
    // a real mouse press at the button's centre (Playwright's click waits for "enabled")
    const box = (await button.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(false)
  }
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('cursor', 'not-allowed')
  // a request that would still arrive has a short window to do so
  await page.waitForTimeout(300)
  expect(requests).toBe(2)

  // when the held retry fails, the button is back to normal and still focused
  release()
  await expect(button).not.toHaveAttribute('aria-disabled', 'true')
  await expect(button).toBeFocused()
})

test('[web-student-teachers/R1-S4] A mouse press on the pending Try again keeps focus on it in WebKit', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(
    test.info().project.name !== 'phone-safari',
    'only WebKit takes focus off a button the mouse presses',
  )
  // given a failed first load and a held retry started from the keyboard
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  let requests = 0
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await actAsStudent(page, async (route) => {
    requests += 1
    if (requests > 1) await gate
    await route.fulfill(failure)
  })
  await page.goto('/student/teachers')
  const button = page.getByRole('button', { name: en.ui.tryAgain })
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).toBeFocused()

  // when the pending button is pressed with the mouse (forced: it is aria-disabled)
  await button.click({ force: true })

  // then focus is still on it and nothing was sent
  await expect(button).toBeFocused()
  expect(requests).toBe(2)
  release()
})

test('[web-student-teachers/R1-S4] The first mouse press on Try again leaves focus on it in WebKit', async ({
  page,
  playwright,
  baseURL,
}) => {
  test.skip(
    test.info().project.name !== 'phone-safari',
    'only WebKit does not focus a button the mouse presses',
  )
  // given a failed first load, focus nowhere and a retry that is held
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  let requests = 0
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await actAsStudent(page, async (route) => {
    requests += 1
    if (requests > 1) await gate
    await route.fulfill(failure)
  })
  await page.goto('/student/teachers')
  const button = page.getByRole('button', { name: en.ui.tryAgain })
  await expect(button).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true)

  // when
  await button.click()

  // then the pending button has focus
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).toBeFocused()
  expect(requests).toBe(2)
  release()
})

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-student-teachers/R1-S6] A 200-character name wraps at 360 and 320 px (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    const long = 'Н'.repeat(100) + 'N'.repeat(100)
    await actAsStudent(page, (route) =>
      route.fulfill({ json: [{ id: '7', name: long }] }),
    )
    await page.evaluate(
      (language) => localStorage.setItem('teachdash.lang', language),
      code,
    )
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/student/teachers')
      const name = page.getByText(long, { exact: true })
      await expect(name).toBeVisible()
      await settle(page)

      // no horizontal scroll, the name stays inside the main area and wraps
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }))
      expect(widths.scroll, `${width} ${code}`).toBeLessThanOrEqual(
        widths.viewport,
      )
      const nameBox = await stableBox(name)
      const mainBox = await stableBox(page.getByRole('main'))
      expect(nameBox.x).toBeGreaterThanOrEqual(mainBox.x)
      expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(
        mainBox.x + mainBox.width + 1,
      )
      expect(nameBox.height).toBeGreaterThan(40)

      // the four tab-bar items are complete
      const nav = page.getByRole('navigation', { name: texts.rail.label })
      await expect(nav).toHaveAttribute('data-columns', '4')
      for (const item of [
        nav.getByRole('link').first(),
        nav.getByRole('link', { name: texts.rail.homework }),
        nav.getByRole('button', { name: texts.rail.more }),
        nav.getByRole('button', { name: texts.header.profile }),
      ]) {
        await expect(item).toBeInViewport({ ratio: 1 })
      }
    }
  })
}
