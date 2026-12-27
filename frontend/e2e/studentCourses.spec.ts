import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { createTeacherAndLoginInUi, tabKey } from './accounts'
import { settle, stableBox } from './layout'

// The signed-in teacher's session is shown as a student; the courses request is answered
// with `courses`.
async function actAsStudent(
  target: Page | BrowserContext,
  courses: unknown[],
  lessons: unknown[] = [],
) {
  await target.route('**/api/me', (route) =>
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
  await target.route('**/api/student/courses', (route) =>
    route.fulfill({ json: courses }),
  )
  await target.route('**/api/student/courses/*/lessons', (route) =>
    route.fulfill({ json: lessons }),
  )
}

const course = (id: string, title: string) => ({
  id,
  title,
  instructionLanguage: 'en',
  // with a target language the navigation shows "Dictionary" (web-client R36)
  targetLanguage: 'en',
})

const ordinary = [
  course('11', 'Basic English'),
  course('12', 'Russian for beginners'),
]

function tokenOf(page: Page, property: string, token: string) {
  return page.evaluate(
    ([prop, name]) => {
      const probe = document.createElement('div')
      probe.style.setProperty(prop, `var(${name})`)
      document.body.append(probe)
      const value = getComputedStyle(probe).getPropertyValue(prop)
      probe.remove()
      return value
    },
    [property, token],
  )
}

test('[web-student-content/R1-S1] The course links have the accent colour, weight 600 and a list capped at the home width', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page, ordinary)
  await page.goto('/student')
  const list = page.getByRole('list', { name: en.studentCourses.listLabel })
  await expect(list.getByRole('link')).toHaveText([
    'Basic English',
    'Russian for beginners',
  ])
  await settle(page)

  const link = list.getByRole('link').first()
  const accent = await tokenOf(page, 'color', '--color-accent')
  await expect(link).toHaveCSS('font-weight', '600')
  await expect(link).toHaveCSS('color', accent)
  const name = link.locator('span')
  await expect(name).toHaveCSS('text-decoration-line', 'underline')
  // the offset is the token's 0.15em of the text size
  const size = parseFloat(
    await name.evaluate((node) => getComputedStyle(node).fontSize),
  )
  const underline = await name.evaluate(
    (node) => getComputedStyle(node).textUnderlineOffset,
  )
  expect(parseFloat(underline)).toBeCloseTo(size * 0.15, 1)

  // the list is no wider than the home width plus one group gutter on each side
  const home = parseFloat(await tokenOf(page, 'width', '--home-width'))
  const group = parseFloat(await tokenOf(page, 'width', '--space-group'))
  const box = await stableBox(list)
  expect(box.width).toBeLessThanOrEqual(home + 2 * group + 1)

  // Home is the one current rail item
  const nav = page.getByRole('navigation', { name: en.rail.label })
  await expect(nav.locator('[aria-current="page"]')).toHaveText(en.rail.home)
})

test('[web-student-content/R1-S2] A course link opens its page without a reload and the h1 is focused', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page, ordinary)
  await page.goto('/student')
  const link = page.getByRole('link', { name: 'Russian for beginners' })
  await expect(link).toBeVisible()
  await page.evaluate(() => {
    ;(window as unknown as { marker: string }).marker = 'same page'
  })

  // a plain click and Enter stay in the app and focus the new h1
  await link.click()
  await expect(page).toHaveURL(/\/student\/courses\/12$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect(
    await page.evaluate(
      () => (window as unknown as { marker?: string }).marker,
    ),
  ).toBe('same page')
  await page.goBack()
  await expect(page).toHaveURL(/\/student$/)
  // the h1 focus effect of the Back navigation runs after the URL changes
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(link).toBeVisible()
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/student\/courses\/12$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.goBack()
  await expect(page).toHaveURL(/\/student$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(link).toBeVisible()

  // Cmd or Ctrl click is left to the browser: a new tab opens and this page stays
  // page.route does not reach the new tab: unmocked, it asks as the teacher and leaves
  await actAsStudent(page.context(), ordinary)
  const opened = page.context().waitForEvent('page')
  await link.click({ modifiers: ['ControlOrMeta'] })
  const tab = await opened
  await expect(tab).toHaveURL(/\/student\/courses\/12$/)
  await expect(tab.getByRole('heading', { level: 1 })).toHaveText(
    'Russian for beginners',
  )
  await tab.close()
  await expect(page).toHaveURL(/\/student$/)
})

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-student-content/R1-S8] A 200-character title wraps in a full-width band at 360 and 320 px (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    const long = 'Н'.repeat(100) + 'N'.repeat(100)
    await actAsStudent(page, [
      course('11', 'Basic English'),
      course('12', long),
      course('13', 'Advanced Chess'),
    ])
    await page.evaluate(
      (language) => localStorage.setItem('teachdash.lang', language),
      code,
    )
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/student')
      const title = page.getByRole('link', { name: long })
      await expect(title).toBeVisible()
      await settle(page)

      // no horizontal scroll
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }))
      expect(widths.scroll, `${width} ${code}`).toBeLessThanOrEqual(
        widths.viewport,
      )

      // the long title wraps inside its row, the rows are a band as wide as the screen
      const rows = page
        .getByRole('list', { name: texts.studentCourses.listLabel })
        .getByRole('link')
      const titleBox = await stableBox(title)
      expect(titleBox.x).toBeGreaterThanOrEqual(0)
      expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(width)
      expect(titleBox.height).toBeGreaterThan(40)
      for (const row of await rows.all()) {
        const box = await stableBox(row)
        expect(box.x, `${width} ${code}: band left`).toBeLessThanOrEqual(1)
        expect(
          box.x + box.width,
          `${width} ${code}: band right`,
        ).toBeGreaterThanOrEqual(width - 1)
      }
      await expect(rows.first()).toHaveCSS('border-top-left-radius', '0px')

      // the tab bar has four items on one row, Home current
      const nav = page.getByRole('navigation', { name: texts.rail.label })
      await expect(nav).toHaveAttribute('data-columns', '4')
      await expect(nav.locator('[aria-current="page"]')).toHaveText(
        texts.rail.home,
      )
      await expect(nav.getByRole('link')).toHaveText([
        texts.rail.home,
        texts.rail.homework,
      ])
      const items = [
        nav.getByRole('link').first(),
        nav.getByRole('link', { name: texts.rail.homework }),
        nav.getByRole('button', { name: texts.rail.more }),
        nav.getByRole('button', { name: texts.header.profile }),
      ]
      const ys = new Set<number>()
      for (const item of items) {
        await expect(item).toBeInViewport({ ratio: 1 })
        ys.add(Math.round((await stableBox(item)).y))
      }
      expect(ys.size).toBe(1)
    }
  })
}

const lessonRows = [
  { id: '1', title: 'Greetings', open: true },
  { id: '2', title: 'Numbers', open: false },
  { id: '3', title: 'Colours', open: true },
]

test('[web-student-content/R2-S2] An open row is one tab stop, a closed row is none, and a closed row has the default cursor', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page, ordinary, lessonRows)
  await page.goto('/student/courses/11')
  const list = page.getByRole('list', { name: en.studentLessons.listLabel })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await settle(page)

  // when Tab walks the page, focus enters each open row once, in the list order, never a closed row
  await page.getByRole('heading', { level: 1 }).focus()
  const entered: string[] = []
  let left = false
  for (let step = 0; step < 40 && !left; step += 1) {
    // plain Tab moves no focus in WebKit on macOS (links included)
    await page.keyboard.press(tabKey(browserName))
    const inside = await page.evaluate(() => {
      const active = document.activeElement
      return active?.closest('ul[aria-label]')
        ? (active.textContent ?? '')
        : null
    })
    if (inside !== null) entered.push(inside)
    else left = entered.length > 0
  }
  expect(left, 'focus entered the list and left it').toBe(true)
  expect(entered).toEqual([
    `Greetings ${en.lessonAccess.state.open}`,
    `Colours ${en.lessonAccess.state.open}`,
  ])

  // a click on a closed row does nothing, its cursor is not a pointer, it reads as title then word
  const closed = list.getByRole('listitem').nth(1)
  await expect(closed).not.toHaveCSS('cursor', 'pointer')
  await closed.click()
  await expect(page).toHaveURL(/\/student\/courses\/11$/)
  await expect(closed).toHaveText(`Numbers${en.lessonAccess.state.closed}`)
  await expect(
    list.getByRole('link', {
      name: `Greetings ${en.lessonAccess.state.open}`,
    }),
  ).toBeVisible()
  await expect(list.getByRole('link', { name: /Numbers/ })).toHaveCount(0)
})

test('[web-student-content/R2-S11] The wide page has no back button and Home is current', async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await actAsStudent(page, ordinary, lessonRows)
  await page.goto('/student/courses/11')
  const list = page.getByRole('list', { name: en.studentLessons.listLabel })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await settle(page)

  const nav = page.getByRole('navigation', { name: en.rail.label })
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
  await expect(nav.locator('[aria-current="page"]')).toHaveText(en.rail.home)
  await expect(page.locator('[data-frame-back]')).toHaveCount(0)
  const home = parseFloat(await tokenOf(page, 'width', '--home-width'))
  const group = parseFloat(await tokenOf(page, 'width', '--space-group'))
  const box = await stableBox(list)
  expect(box.width).toBeLessThanOrEqual(home + 2 * group + 1)
})

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-student-content/R2-S10] A long title wraps beside a back button at 360 and 320 px (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    const long = 'Н'.repeat(100) + 'N'.repeat(100)
    const longLesson = 'Н'.repeat(50) + 'N'.repeat(50)
    await actAsStudent(
      page,
      [course('11', long)],
      [
        { id: '1', title: longLesson, open: true },
        { id: '2', title: longLesson + 'x', open: false },
        { id: '3', title: 'Colours', open: true },
      ],
    )
    await page.evaluate(
      (language) => localStorage.setItem('teachdash.lang', language),
      code,
    )
    for (const width of [360, 320]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/student/courses/11')
      const h1 = page.getByRole('heading', { level: 1 })
      await expect(h1).toHaveText(long)
      const list = page.getByRole('list', {
        name: texts.studentLessons.listLabel,
      })
      await expect(list.getByRole('listitem')).toHaveCount(3)
      await settle(page)
      const label = `${width} ${code}`

      // no horizontal scroll
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }))
      expect(widths.scroll, label).toBeLessThanOrEqual(widths.viewport)

      // back button, parent line "Home", the wrapping title without an ellipsis
      const back = page.locator('[data-frame-back]')
      await expect(back).toBeVisible()
      await expect(
        page.locator('main p').filter({ hasText: texts.rail.home }),
      ).toHaveText(texts.rail.home)
      await expect(h1).toHaveCSS('text-overflow', 'clip')
      const h1Box = await stableBox(h1)
      expect(h1Box.x, label).toBeGreaterThanOrEqual(0)
      expect(h1Box.x + h1Box.width, label).toBeLessThanOrEqual(width)
      expect(h1Box.height, label).toBeGreaterThan(40)

      // a lesson title wraps first and the state word stays whole beside it
      for (const row of await list.getByRole('listitem').all()) {
        const name = await stableBox(row.locator('span').nth(1))
        const state = await stableBox(row.locator('span').last())
        expect(name.x + name.width, label).toBeLessThanOrEqual(state.x + 1)
        expect(state.x + state.width, label).toBeLessThanOrEqual(width)
        expect(state.height, label).toBeLessThan(40)
      }

      // the tab bar has Home current
      const nav = page.getByRole('navigation', { name: texts.rail.label })
      await expect(nav.locator('[aria-current="page"]')).toHaveText(
        texts.rail.home,
      )

      // the back button goes to /student
      await back.click()
      await expect(page).toHaveURL(/\/student$/)
    }
  })
}
