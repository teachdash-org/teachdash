import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, createTeacherAndLoginInUi } from './accounts'
import { settle } from './layout'

// The mocks hold no date, but the zone is fixed as for every page that may show one.
test.use({ timezoneId: 'UTC' })

type Lesson = { id: string; title: string; position: number; open: boolean }

type Backend = {
  students: { id: string; name: string; assignedAt: string }[]
  lessons: Lesson[]
  lessonsStatus: number
  putStatus: number
  // a PUT / DELETE waits for this promise when set
  gate?: Promise<void>
}

const LONG_NAME = 'Щ'.repeat(60)
const LONG_TITLE = 'Ю'.repeat(60)

function backend(init: Partial<Backend> = {}): Backend {
  return {
    students: [{ id: 's1', name: 'Anna', assignedAt: '2026-12-01T10:00:00Z' }],
    lessons: [],
    lessonsStatus: 200,
    putStatus: 204,
    ...init,
  }
}

const problem = (status: number) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code: status === 404 ? 'NOT_FOUND' : 'X' }),
})

async function mockBackend(page: Page, state: Backend) {
  await page.route('**/api/teacher/courses/c1', (route) =>
    route.fulfill({
      json: {
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
    }),
  )
  await page.route('**/api/teacher/courses/c1/lessons', (route) =>
    route.fulfill({
      json: state.lessons.map(({ id, title, position }) => ({
        id,
        title,
        position,
      })),
    }),
  )
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({ json: state.students }),
  )
  await page.route('**/api/teacher/students?*', (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  )
  await page.route('**/api/teacher/courses/c1/students/s1/lessons', (route) =>
    state.lessonsStatus !== 200
      ? route.fulfill(problem(state.lessonsStatus))
      : route.fulfill({
          json: state.lessons.map((lesson) => ({
            ...lesson,
            openedAt: lesson.open ? '2026-12-02T10:00:00Z' : null,
          })),
        }),
  )
  await page.route(
    '**/api/teacher/courses/c1/students/s1/lessons/*/access',
    async (route) => {
      const method = route.request().method()
      const id = new URL(route.request().url()).pathname.split('/').slice(-2)[0]
      await state.gate
      if (state.putStatus !== 204) {
        await route.fulfill(problem(state.putStatus))
        return
      }
      const lesson = state.lessons.find((item) => item.id === id)
      if (lesson) lesson.open = method === 'PUT'
      await route.fulfill({ status: 204 })
    },
  )
}

const copyOf = (lang: 'en' | 'ru') => (lang === 'ru' ? ru : en)

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
}

// A text shown whole: inside the viewport and not cut by its own box.
async function expectWhole(page: Page, locator: Locator, where: string) {
  const box = (await locator.boundingBox())!
  expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
  expect(
    await locator.evaluate((node) => node.scrollWidth <= node.clientWidth),
    `${where}: not cut`,
  ).toBe(true)
}

async function expectNoScroll(page: Page, where: string) {
  await settle(page)
  expect(
    await horizontalOverflow(page),
    `${where}: page scroll`,
  ).toBeLessThanOrEqual(0)
}

async function start(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  state: Backend,
  lang: 'en' | 'ru',
  size: { width: number; height: number },
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  await mockBackend(page, state)
  await page.setViewportSize(size)
  if (lang === 'ru') await chooseLanguage(page, 'ru')
}

// From the course page through the student's name link, so the name and course title come in
// the link state.
async function followLink(page: Page, lang: 'en' | 'ru', name: string) {
  await page.goto('/teacher/courses/c1')
  await page
    .getByRole('table', { name: copyOf(lang).courseStudents.tableLabel })
    .getByRole('link', { name })
    .click()
  await expect(page).toHaveURL(/\/students\/s1$/)
}

function gate(state: Backend) {
  let release: () => void = () => undefined
  state.gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return () => {
    state.gate = undefined
    release()
  }
}

// No Latin letter is left in the page body (the course title "English B1" may show).
async function expectNoEnglish(page: Page, where: string) {
  const text = (await page.locator('main').innerText()).replace(
    'English B1',
    '',
  )
  expect(text, `${where}: no English`).not.toMatch(/[A-Za-z]/)
}

test('[web-course-students/R4-S1] The page reads in Russian', async ({
  page,
  playwright,
  baseURL,
}) => {
  const c = ru.lessonAccess
  const state = backend({
    students: [
      { id: 's1', name: 'Анна Иванова', assignedAt: '2026-12-01T10:00:00Z' },
    ],
    lessons: [
      { id: 'l1', title: 'Приветствия', position: 1, open: false },
      { id: 'l2', title: 'На рынке', position: 2, open: true },
      { id: 'l3', title: 'Прошедшее время', position: 3, open: false },
    ],
  })
  await start(page, playwright, baseURL, state, 'ru', {
    width: 1280,
    height: 900,
  })
  await followLink(page, 'ru', 'Анна Иванова')

  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Уроки ученика: Анна Иванова',
    }),
  ).toBeVisible()
  const table = page.getByRole('table', { name: c.tableLabel })
  await expect(table).toBeVisible()
  await expectNoEnglish(page, 'loaded')
  await expect(
    page.getByRole('link', { name: ru.teacherHomework.link, exact: true }),
  ).toBeVisible()
  await expect(
    table.getByRole('columnheader', { name: c.columns.title }),
  ).toHaveCount(1)
  await expect(
    table.getByRole('columnheader', { name: c.columns.actions }),
  ).toHaveCount(1)
  const rows = table.getByRole('row')
  await expect(
    rows.nth(1).getByText(c.state.closed, { exact: true }),
  ).toHaveCount(1)
  // the hidden word of the open row is in the page for a screen reader
  await expect(
    rows.nth(2).getByText(c.state.open, { exact: true }),
  ).toHaveCount(1)
  await expect(
    table.getByRole('button', {
      name: `${c.open.actionFor.replace('{{title}}', 'Приветствия')}`,
    }),
  ).toHaveText(c.open.action)
  await expect(
    table.getByRole('button', {
      name: c.close.actionFor.replace('{{title}}', 'На рынке'),
    }),
  ).toHaveText(c.close.action)

  let release = gate(state)
  await table
    .getByRole('button', {
      name: c.open.actionFor.replace('{{title}}', 'Приветствия'),
    })
    .click()
  await expect(
    page.getByText('Открытие урока: Приветствия…', { exact: true }),
  ).toBeVisible()
  release()
  await expect(
    page.getByText('Урок открыт: Приветствия.', { exact: true }),
  ).toBeVisible()
  await expectNoEnglish(page, 'opened')
  release = gate(state)
  await table
    .getByRole('button', {
      name: c.close.actionFor.replace('{{title}}', 'На рынке'),
    })
    .click()
  await expect(
    page.getByText('Закрытие урока: На рынке…', { exact: true }),
  ).toBeVisible()
  release()
  await expect(
    page.getByText('Урок закрыт: На рынке.', { exact: true }),
  ).toBeVisible()
  await expectNoEnglish(page, 'closed')

  // a failed press, then the gone alert
  state.putStatus = 500
  await table
    .getByRole('button', {
      name: c.open.actionFor.replace('{{title}}', 'Прошедшее время'),
    })
    .click()
  await expect(page.getByRole('alert').first()).toBeVisible()
  await expectNoEnglish(page, 'failed press')
  state.putStatus = 404
  state.lessons = state.lessons.filter((lesson) => lesson.id !== 'l3')
  await table
    .getByRole('button', {
      name: c.open.actionFor.replace('{{title}}', 'Прошедшее время'),
    })
    .click()
  await expect(page.getByText(ru.lessons.errors.gone)).toBeVisible()
  await expectNoEnglish(page, 'gone')
  state.putStatus = 204

  // the load error, the empty course and the not-assigned state
  state.lessonsStatus = 500
  await page.reload()
  await expect(page.getByText(c.loadFailed)).toBeVisible()
  await expect(page.getByRole('button', { name: ru.ui.tryAgain })).toBeVisible()
  await expectNoEnglish(page, 'load error')
  state.lessonsStatus = 200
  state.lessons = []
  await page.reload()
  await expect(page.getByText(c.empty)).toBeVisible()
  await expect(page.getByRole('link', { name: c.toCourse })).toBeVisible()
  await expectNoEnglish(page, 'empty')
  // a direct visit from another address keeps no link state (a same-address visit would keep
  // history.state), so the h1 has no name
  state.students = []
  state.lessonsStatus = 404
  await page.goto('/teacher')
  await page.goto('/teacher/courses/c1/students/s1')
  await expect(page.getByText(c.notAssigned)).toBeVisible()
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: c.titleFallback,
      exact: true,
    }),
  ).toBeVisible()
  await expectNoEnglish(page, 'not assigned')
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-course-students/R4-S2] The page fits a phone in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const c = copyOf(lang).lessonAccess
    const state = backend({
      students: [
        { id: 's1', name: LONG_NAME, assignedAt: '2026-12-01T10:00:00Z' },
      ],
      lessons: [
        { id: 'l1', title: LONG_TITLE, position: 1, open: false },
        { id: 'l2', title: 'Short', position: 2, open: true },
      ],
    })
    await start(page, playwright, baseURL, state, lang, {
      width: 360,
      height: 640,
    })
    // a total to show, for the place of the link "Homework"
    const counts = {
      answerable: 4,
      correct: 1,
      wrong: 1,
      unchecked: 1,
      unanswered: 1,
    }
    await page.route(
      '**/api/teacher/courses/c1/students/s1/progress',
      (route) => route.fulfill({ json: { lessons: [], total: counts } }),
    )

    // the Students table of the course page holds the long name as a link
    await page.goto('/teacher/courses/c1')
    const link = page
      .getByRole('table', { name: copyOf(lang).courseStudents.tableLabel })
      .getByRole('link', { name: LONG_NAME })
    await expect(link).toBeVisible()
    await expectWhole(page, link, 'name link')
    await expectNoScroll(page, 'course page')
    await link.click()
    await expect(page).toHaveURL(/\/students\/s1$/)

    const heading = page.getByRole('heading', { level: 1 })
    await expect(heading).toContainText(LONG_NAME)
    await expectWhole(page, heading, 'h1')
    const table = page.getByRole('table', { name: c.tableLabel })
    await expect(table).toBeVisible()
    await expectNoScroll(page, 'loaded')

    // the link "Homework" stands whole on its own line above the table
    const homework = page.getByRole('link', {
      name: copyOf(lang).teacherHomework.link,
      exact: true,
    })
    await expectWhole(page, homework, 'homework link')
    const homeworkBox = (await homework.boundingBox())!
    const lineBox = (await homework.locator('..').boundingBox())!
    expect(await homework.locator('..').innerText()).toBe(
      copyOf(lang).teacherHomework.link,
    )
    expect(lineBox.height, 'one line').toBeLessThan(homeworkBox.height * 2)
    const total = page.getByText(copyOf(lang).courseProgress.total.teacher)
    await expect(total).toBeVisible()
    const totalBox = (await total.boundingBox())!
    expect(
      homeworkBox.y + homeworkBox.height,
      'above the total',
    ).toBeLessThanOrEqual(totalBox.y)
    expect(totalBox.y).toBeLessThan((await table.boundingBox())!.y)

    // a row is a block: the number and title, the badge under a long title, the button on its own line
    const row = table.getByRole('row').nth(1)
    const title = row.getByText(LONG_TITLE, { exact: true })
    await expectWhole(page, title, 'long title')
    const badge = row.getByText(c.state.closed, { exact: true })
    await expectWhole(page, badge, 'badge')
    const titleBox = (await title.boundingBox())!
    const badgeBox = (await badge.boundingBox())!
    expect(badgeBox.y, 'badge under the title').toBeGreaterThanOrEqual(
      titleBox.y + titleBox.height - 1,
    )
    const open = row.getByRole('button', {
      name: c.open.actionFor.replace('{{title}}', LONG_TITLE),
    })
    const openBox = (await open.boundingBox())!
    expect(openBox.y, 'button under the title').toBeGreaterThanOrEqual(
      titleBox.y + titleBox.height - 1,
    )
    expect(openBox.x + openBox.width).toBeLessThanOrEqual(360)
    // the link "Results" shares that line, before the button, whole and named after the
    // long title
    const results = row.getByRole('link', {
      name: copyOf(lang).lessonResults.actionFor.replace(
        '{{title}}',
        LONG_TITLE,
      ),
    })
    await expect(results).toHaveText(copyOf(lang).lessonResults.action)
    await expectWhole(page, results, 'results link')
    const resultsBox = (await results.boundingBox())!
    expect(resultsBox.y, 'link under the title').toBeGreaterThanOrEqual(
      titleBox.y + titleBox.height - 1,
    )
    expect(resultsBox.x + resultsBox.width).toBeLessThanOrEqual(360)
    // before the button: on the same line to its left, or above it when the line is too narrow
    expect(
      resultsBox.y + resultsBox.height <= openBox.y + 1 ||
        resultsBox.x + resultsBox.width <= openBox.x + 1,
      'link before the button',
    ).toBe(true)
    // "All students" comes last: after the button on its line, or below it
    const all = row.getByRole('button', {
      name: c.allStudents.actionFor.replace('{{title}}', LONG_TITLE),
    })
    await expect(all).toHaveText(c.allStudents.action)
    await expectWhole(page, all, 'All students')
    const allBox = (await all.boundingBox())!
    expect(allBox.x + allBox.width).toBeLessThanOrEqual(360)
    expect(
      openBox.y + openBox.height <= allBox.y + 1 ||
        openBox.x + openBox.width <= allBox.x + 1,
      'the button before "All students"',
    ).toBe(true)

    // open it: the pending status, then the answer, both whole
    const release = gate(state)
    await open.click()
    const pending = page.getByText(c.opening.replace('{{title}}', LONG_TITLE))
    await expect(pending).toBeVisible()
    await expectWhole(page, pending, 'pending status')
    await expectNoScroll(page, 'pending')
    release()
    const opened = page.getByText(c.opened.replace('{{title}}', LONG_TITLE))
    await expect(opened).toBeVisible()
    await expectWhole(page, opened, 'opened status')
    await expectNoScroll(page, 'opened')

    // and close it again
    const close = row.getByRole('button', {
      name: c.close.actionFor.replace('{{title}}', LONG_TITLE),
    })
    await close.click()
    const closed = page.getByText(c.closed.replace('{{title}}', LONG_TITLE))
    await expect(closed).toBeVisible()
    await expectWhole(page, closed, 'closed status')
    await expectNoScroll(page, 'closed')

    // the last row is not hidden by the fixed tab bar
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await settle(page)
    const tabBar = (await page
      .getByRole('navigation', { name: copyOf(lang).rail.label })
      .boundingBox())!
    // "All students" is the lowest control of the row
    const last = (await table
      .getByRole('button', {
        name: c.allStudents.actionFor.replace('{{title}}', 'Short'),
      })
      .boundingBox())!
    expect(last.y + last.height).toBeLessThanOrEqual(tabBar.y)

    // the load error, the empty state and the not-assigned state
    state.lessonsStatus = 500
    await page.reload()
    await expect(page.getByText(c.loadFailed)).toBeVisible()
    await expectNoScroll(page, 'load error')
    state.lessonsStatus = 200
    state.lessons = []
    await page.reload()
    await expect(page.getByText(c.empty)).toBeVisible()
    await expectNoScroll(page, 'empty')
    state.students = []
    state.lessonsStatus = 404
    await page.reload()
    await expect(page.getByText(c.notAssigned)).toBeVisible()
    await expectNoScroll(page, 'not assigned')
  })
}

async function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return '(none)'
    return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
  })
}

test('[web-course-students/R4-S3] Keyboard order and focus', async ({
  page,
  playwright,
  baseURL,
  browserName,
  isMobile,
}) => {
  test.skip(
    browserName === 'webkit' && isMobile,
    'Mobile WebKit emulation moves no focus with the Tab key',
  )
  const c = en.lessonAccess
  const names = ['One', 'Two', 'Three']
  const state = backend({
    lessons: names.map((title, index) => ({
      id: `l${index + 1}`,
      title,
      position: index + 1,
      open: false,
    })),
  })
  await start(page, playwright, baseURL, state, 'en', {
    width: 1280,
    height: 900,
  })
  const buttonNames = names.map((title) =>
    c.open.actionFor.replace('{{title}}', title),
  )
  const linkNames = names.map((title) =>
    en.lessonResults.actionFor.replace('{{title}}', title),
  )
  const allNames = names.map((title) =>
    c.allStudents.actionFor.replace('{{title}}', title),
  )
  // for each row from the first to the last, the link, the button and "All students"
  const rowOrder = names.flatMap((_, index) => [
    linkNames[index],
    buttonNames[index],
    allNames[index],
  ])
  for (const wide of [true, false]) {
    await page.setViewportSize({ width: wide ? 1280 : 800, height: 900 })
    await followLink(page, 'en', 'Anna')
    // focus is on the h1 after the link was activated
    await page.goto('/teacher/courses/c1')
    const link = page
      .getByRole('table', { name: en.courseStudents.tableLabel })
      .getByRole('link', { name: 'Anna' })
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()

    const table = page.getByRole('table', { name: c.tableLabel })
    await expect(table).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())

    // the app frame, then the rows from the first to the last, then the tab bar below 64rem
    const order: string[] = []
    // until the last "All students", and one more step for what follows it
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press('Tab')
      order.push(await focusedName(page))
      if (order.includes(allNames[2])) break
    }
    await page.keyboard.press('Tab')
    order.push(await focusedName(page))
    const trail = order.join(' | ')
    const first = order.indexOf(linkNames[0])
    // the header pair of R12 comes before the rows (the progress is not mocked here, so
    // its "Try again" may stand between them)
    expect(
      order
        .slice(0, first)
        .filter((entry) => entry !== en.ui.tryAgain)
        .slice(-3),
      trail,
    ).toEqual([c.openAll.action, c.closeAll.action, en.teacherHomework.link])
    expect(order.slice(first, first + 9), trail).toEqual(rowOrder)
    expect(
      order.filter((entry) => rowOrder.includes(entry)).length,
      'each row link and button once',
    ).toBe(9)
    expect(
      order.filter((entry) => entry === en.teacherHomework.link),
      'the link "Homework" once',
    ).toHaveLength(1)
    if (!wide) {
      expect(
        order.findIndex(
          (entry, index) =>
            index > first + 8 && entry.includes(en.rail.courses),
        ),
        trail,
      ).toBe(first + 9)
    }

    // the ring of the focused row button, and of the focused row link
    const one = table.getByRole('button', { name: buttonNames[0] })
    const oneLink = table.getByRole('link', { name: linkNames[0] })
    await one.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(oneLink).toBeFocused()
    await expect(oneLink).toHaveCSS('outline-style', 'solid')
    await expect(oneLink).toHaveCSS('outline-width', '2px')
    await page.keyboard.press('Tab')
    await expect(one).toBeFocused()
    await expect(one).toHaveCSS('outline-style', 'solid')
    await expect(one).toHaveCSS('outline-width', '2px')
    await page.keyboard.press('Tab')
    const oneAll = table.getByRole('button', { name: allNames[0] })
    await expect(oneAll).toBeFocused()
    await expect(oneAll).toHaveCSS('outline-style', 'solid')
    await expect(oneAll).toHaveCSS('outline-width', '2px')
    await page.keyboard.press('Shift+Tab')

    // the ring of the link "Homework", reached from the first row by keyboard
    const homework = page.getByRole('link', {
      name: en.teacherHomework.link,
      exact: true,
    })
    await oneLink.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(homework).toBeFocused()
    await expect(homework).toHaveCSS('outline-style', 'solid')
    await expect(homework).toHaveCSS('outline-width', '2px')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(one).toBeFocused()

    // Enter starts one request and focus is on the same button after the answer
    let requests = 0
    await page.route(
      '**/api/teacher/courses/c1/students/s1/lessons/*/access',
      async (route) => {
        requests += 1
        await route.fallback()
      },
    )
    const release = gate(state)
    await page.keyboard.press('Enter')
    await expect(
      page.getByText(c.opening.replace('{{title}}', 'One')),
    ).toBeVisible()
    // aria-disabled, not natively disabled: Tab still reaches the other row buttons once, and
    // the links (never aria-disabled) before them
    await page.keyboard.press('Tab')
    expect(await focusedName(page)).toBe(allNames[0])
    await page.keyboard.press('Tab')
    expect(await focusedName(page)).toBe(linkNames[1])
    await expect(
      table.getByRole('link', { name: linkNames[1] }),
    ).not.toHaveAttribute('aria-disabled')
    await page.keyboard.press('Tab')
    expect(await focusedName(page)).toBe(buttonNames[1])
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Enter')
    release()
    await expect(
      page.getByText(c.opened.replace('{{title}}', 'One')),
    ).toBeVisible()
    expect(requests).toBe(1)
    const close = table.getByRole('button', {
      name: c.close.actionFor.replace('{{title}}', 'One'),
    })
    await expect(close).toBeFocused()
    // and Space presses it again
    await page.keyboard.press('Space')
    await expect(
      page.getByText(c.closed.replace('{{title}}', 'One')),
    ).toBeVisible()
    await expect(
      table.getByRole('button', { name: buttonNames[0] }),
    ).toBeFocused()
    await page.unroute('**/api/teacher/courses/c1/students/s1/lessons/*/access')
    await mockBackend(page, state)
  }
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-course-students/R4-S4] The page works at 200% zoom in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const c = copyOf(lang).lessonAccess
    const state = backend({
      students: [
        { id: 's1', name: LONG_NAME, assignedAt: '2026-12-01T10:00:00Z' },
      ],
      lessons: [
        { id: 'l1', title: LONG_TITLE, position: 1, open: false },
        { id: 'l2', title: 'Short', position: 2, open: true },
      ],
    })
    // 200% zoom of a 1280 px window leaves 640 CSS px; a 1280 px high one leaves 400
    await start(page, playwright, baseURL, state, lang, {
      width: 640,
      height: 400,
    })
    await page.goto('/teacher/courses/c1')
    const link = page
      .getByRole('table', { name: copyOf(lang).courseStudents.tableLabel })
      .getByRole('link', { name: LONG_NAME })
    await expect(link).toBeVisible()
    await expectWhole(page, link, 'name link')
    await expectNoScroll(page, 'course page')
    await link.click()
    const table = page.getByRole('table', { name: c.tableLabel })
    await expect(table).toBeVisible()
    await expectNoScroll(page, 'loaded')
    const open = table.getByRole('button', {
      name: c.open.actionFor.replace('{{title}}', LONG_TITLE),
    })
    const release = gate(state)
    await open.click()
    const pending = page.getByText(c.opening.replace('{{title}}', LONG_TITLE))
    await expect(pending).toBeVisible()
    await expectWhole(page, pending, 'pending status')
    release()
    await expect(
      page.getByText(c.opened.replace('{{title}}', LONG_TITLE)),
    ).toBeVisible()
    state.putStatus = 500
    await table
      .getByRole('button', {
        name: c.close.actionFor.replace('{{title}}', 'Short'),
      })
      .click()
    await expect(page.getByRole('alert').first()).toBeVisible()
    await expectNoScroll(page, 'error banner')
    for (const button of await table.getByRole('button').all()) {
      const box = (await button.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(640)
    }
    await expectWhole(page, page.getByRole('heading', { level: 1 }), 'h1')
  })
}
