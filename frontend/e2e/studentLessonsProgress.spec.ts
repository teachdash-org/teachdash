import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  loginInUi,
} from './accounts'
import { settle } from './layout'
import { seedProgress } from './progressSeed'

// The counts of the teacher's lessons page (web-course-students R11, web-student-content R13).
// R11-S1 and R11-S5 run against the real backend; the phone, keyboard and zoom tests mock the
// page's requests, because they need counts of three digits and held or failing requests.
test.use({ timezoneId: 'UTC' })

const LONG_TITLE = 'Ю'.repeat(60)

type Counts = {
  answerable: number
  correct: number
  wrong: number
  unchecked: number
  unanswered: number
}

const counts = (
  correct: number,
  wrong: number,
  unchecked: number,
  unanswered: number,
): Counts => ({
  answerable: correct + wrong + unchecked + unanswered,
  correct,
  wrong,
  unchecked,
  unanswered,
})

type Lesson = { id: string; title: string; position: number; open: boolean }

type Backend = {
  lessons: Lesson[]
  progress: Record<string, Counts>
  total: Counts
  progressStatus: number
  // the progress GET waits for this promise when set
  gate?: Promise<void>
}

function backend(init: Partial<Backend> = {}): Backend {
  return {
    lessons: [
      { id: '1', title: 'Greetings', position: 1, open: true },
      { id: '2', title: 'Numbers', position: 2, open: false },
      { id: '3', title: 'Theory', position: 3, open: false },
    ],
    progress: {
      '1': counts(2, 1, 1, 1),
      '2': counts(2, 0, 0, 0),
      '3': counts(0, 0, 0, 0),
    },
    total: counts(4, 1, 1, 1),
    progressStatus: 200,
    ...init,
  }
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
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/teacher/courses/c1/students', (route) =>
    route.fulfill({
      json: [{ id: 's1', name: 'Anna', assignedAt: '2026-12-01T10:00:00Z' }],
    }),
  )
  await page.route('**/api/teacher/students?*', (route) =>
    route.fulfill({ json: { items: [], total: 0 } }),
  )
  await page.route('**/api/teacher/courses/c1/students/s1/lessons', (route) =>
    route.fulfill({
      json: state.lessons.map((lesson) => ({
        ...lesson,
        openedAt: lesson.open ? '2026-12-02T10:00:00Z' : null,
      })),
    }),
  )
  await page.route(
    '**/api/teacher/courses/c1/students/s1/progress',
    async (route) => {
      await state.gate
      if (state.progressStatus !== 200) {
        await route.fulfill({
          status: state.progressStatus,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: state.progressStatus, code: 'X' }),
        })
        return
      }
      await route.fulfill({
        json: {
          lessons: state.lessons.map((lesson) => ({
            lessonId: Number(lesson.id),
            title: lesson.title,
            position: lesson.position,
            open: lesson.open,
            ...state.progress[lesson.id],
          })),
          total: state.total,
        },
      })
    },
  )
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

async function openPage(page: Page, lang: 'en' | 'ru') {
  await page.goto('/teacher/courses/c1')
  await page
    .getByRole('table', {
      name: (lang === 'ru' ? ru : en).courseStudents.tableLabel,
    })
    .getByRole('link', { name: 'Anna' })
    .click()
  await expect(page).toHaveURL(/\/students\/s1$/)
}

async function noScroll(page: Page, where: string) {
  await settle(page)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
    `${where}: page scroll`,
  ).toBeLessThanOrEqual(0)
}

// Every count item of the page is inside the viewport and not cut by its own box.
async function itemsWhole(page: Page, where: string) {
  const width = page.viewportSize()!.width
  for (const item of await page.getByRole('listitem').all()) {
    const box = await item.boundingBox()
    if (!box) continue
    expect(box.x, `${where}: left`).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width, `${where}: right`).toBeLessThanOrEqual(width)
    expect(
      await item.evaluate((node) => node.scrollWidth <= node.clientWidth),
      `${where}: not cut`,
    ).toBe(true)
  }
}

async function focusedName(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return '(none)'
    return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName
  })
}

test('[web-course-students/R11-S1] Each row shows the four counts, and [R11-S5] a closed lesson its counts too (real backend)', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given answers made through the real backend and the teacher on the student's page
  const seeded = await seedProgress(page, playwright, baseURL)
  await page.context().clearCookies()
  await loginInUi(page, seeded.teacher, /\/teacher$/)
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(
    `/teacher/courses/${seeded.courseId}/students/${seeded.studentId}`,
  )

  const table = page.getByRole('table', { name: en.lessonAccess.tableLabel })
  const first = table.getByRole('row').nth(1)
  await expect(first.getByRole('listitem')).toHaveText([
    /^Correct\s*1$/,
    /^Not correct\s*1$/,
    /^Waiting for the teacher\s*1$/,
    /^Not answered\s*1$/,
  ])
  // the counts line stands under the title line, at the title's left edge, in one line
  const title = first.getByText('Greetings', { exact: true })
  const list = first.getByRole('list')
  const titleBox = (await title.boundingBox())!
  const listBox = (await list.boundingBox())!
  expect(listBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height - 1)
  expect(Math.abs(listBox.x - titleBox.x)).toBeLessThanOrEqual(1)
  // R11-S5: the lesson the teacher closed shows the badge and its counts
  const second = table.getByRole('row').nth(2)
  await expect(second.getByText(en.lessonAccess.state.closed)).toBeVisible()
  await expect(second.getByRole('listitem')).toHaveText([
    /^Correct\s*1$/,
    /^Not correct\s*0$/,
    /^Waiting for the teacher\s*0$/,
    /^Not answered\s*0$/,
  ])
  // the lesson with nothing to answer shows none
  await expect(table.getByRole('row').nth(3).getByRole('list')).toHaveCount(0)
  // the total counts both lessons and stands before the table
  const total = page.getByRole('list', {
    name: en.courseProgress.total.teacher,
  })
  await expect(total.getByRole('listitem')).toHaveText([
    /^Correct\s*2$/,
    /^Not correct\s*1$/,
    /^Waiting for the teacher\s*1$/,
    /^Not answered\s*1$/,
  ])
  const totalBox = (await total.boundingBox())!
  expect(totalBox.y).toBeLessThan((await table.boundingBox())!.y)
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-student-content/R13-S2] The teacher page fits a phone in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const c = lang === 'ru' ? ru : en
    const state = backend({
      lessons: [
        { id: '1', title: LONG_TITLE, position: 1, open: false },
        { id: '2', title: 'Short', position: 2, open: true },
      ],
      progress: { '1': counts(120, 100, 111, 999), '2': counts(2, 0, 0, 0) },
      total: counts(122, 100, 111, 999),
    })
    await start(page, playwright, baseURL, state, lang, {
      width: 360,
      height: 640,
    })
    // the progress held: the loading line fits
    const release = gate(state)
    await openPage(page, lang)
    const table = page.getByRole('table', { name: c.lessonAccess.tableLabel })
    await expect(table).toBeVisible()
    await expect(page.getByText(c.courseProgress.loading)).toBeVisible()
    await noScroll(page, 'loading')
    release()

    // the counts and the total wrap, whole, and the row stays a block
    const total = page.getByRole('list', {
      name: c.courseProgress.total.teacher,
    })
    await expect(total).toBeVisible()
    await noScroll(page, 'loaded')
    await itemsWhole(page, 'loaded')
    const row = table.getByRole('row').nth(1)
    const title = row.getByText(LONG_TITLE, { exact: true })
    const rowList = row.getByRole('list')
    const results = row.getByRole('link', {
      name: c.lessonResults.actionFor.replace('{{title}}', LONG_TITLE),
    })
    const titleBox = (await title.boundingBox())!
    const listBox = (await rowList.boundingBox())!
    const resultsBox = (await results.boundingBox())!
    expect(listBox.y, 'counts under the title').toBeGreaterThanOrEqual(
      titleBox.y + titleBox.height - 1,
    )
    expect(resultsBox.y, 'actions under the counts').toBeGreaterThanOrEqual(
      listBox.y + listBox.height - 1,
    )
    // the label stands above the items at 360
    const label = page.getByText(c.courseProgress.total.teacher, {
      exact: true,
    })
    expect(
      (await total.boundingBox())!.y,
      'label above items',
    ).toBeGreaterThanOrEqual((await label.boundingBox())!.y)
    // the last row is not hidden by the fixed tab bar
    const last = table.getByRole('row').last()
    await last.scrollIntoViewIfNeeded()
    const bar = page.getByRole('navigation').last()
    if (await bar.isVisible()) {
      const barTop = (await bar.boundingBox())!.y
      const lastBox = (await last.boundingBox())!
      expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barTop + 1)
    }

    // the error fits too
    state.progressStatus = 500
    await page.reload()
    await expect(page.getByText(c.courseProgress.loadFailed)).toBeVisible()
    await expect(
      page.getByRole('button', { name: c.ui.tryAgain }),
    ).toBeVisible()
    await noScroll(page, 'error')
  })
}

test('[web-student-content/R13-S3] Keyboard order and focus are those of the page', async ({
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
  const state = backend({
    lessons: [
      { id: '1', title: 'One', position: 1, open: false },
      { id: '2', title: 'Two', position: 2, open: false },
    ],
    progress: { '1': counts(1, 1, 1, 1), '2': counts(2, 0, 0, 0) },
    total: counts(3, 1, 1, 1),
  })
  await start(page, playwright, baseURL, state, 'en', {
    width: 1280,
    height: 900,
  })
  const names = ['One', 'Two']
  const order = names.flatMap((title) => [
    en.lessonResults.actionFor.replace('{{title}}', title),
    en.lessonAccess.open.actionFor.replace('{{title}}', title),
    en.lessonAccess.allStudents.actionFor.replace('{{title}}', title),
  ])
  for (const width of [1280, 800]) {
    await page.setViewportSize({ width, height: 900 })
    await openPage(page, 'en')
    await expect(
      page.getByRole('table', { name: en.lessonAccess.tableLabel }),
    ).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    const seen: string[] = []
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press('Tab')
      seen.push(await focusedName(page))
      if (seen.includes(order[5])) break
    }
    const first = seen.indexOf(order[0])
    expect(seen.slice(first, first + 6), seen.join(' | ')).toEqual(order)
    // no count or total is a stop
    for (const entry of seen) {
      expect(entry).not.toMatch(/^(Correct|Not correct|Not answered|Waiting)/)
    }
  }

  // the error's button comes once, before the table, with its outline, and works by key
  state.progressStatus = 500
  await openPage(page, 'en')
  await expect(page.getByText(en.courseProgress.loadFailed)).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  const seen: string[] = []
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press('Tab')
    seen.push(await focusedName(page))
    if (seen.includes(order[0])) break
  }
  expect(
    seen.filter((entry) => entry === en.ui.tryAgain),
    seen.join(' | '),
  ).toHaveLength(1)
  expect(seen.indexOf(en.ui.tryAgain)).toBeLessThan(seen.indexOf(order[0]))
  const retry = page.getByRole('button', { name: en.ui.tryAgain })
  await retry.focus()
  await expect(retry).toHaveCSS('outline-style', 'solid')
  await expect(retry).toHaveCSS('outline-width', '2px')
  state.progressStatus = 200
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('list', { name: en.courseProgress.total.teacher }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // and Space presses it too
  state.progressStatus = 500
  await page.reload()
  await retry.focus()
  state.progressStatus = 200
  await page.keyboard.press('Space')
  await expect(
    page.getByRole('list', { name: en.courseProgress.total.teacher }),
  ).toBeVisible()
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-student-content/R13-S4] The teacher page works at 200% zoom in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const c = lang === 'ru' ? ru : en
    const state = backend({
      lessons: [
        { id: '1', title: LONG_TITLE, position: 1, open: true },
        { id: '2', title: 'Short', position: 2, open: false },
      ],
      progress: { '1': counts(120, 100, 111, 999), '2': counts(2, 0, 0, 0) },
      total: counts(122, 100, 111, 999),
    })
    // 200% zoom of a 1280 px window leaves 640 CSS px
    await start(page, playwright, baseURL, state, lang, {
      width: 640,
      height: 400,
    })
    await openPage(page, lang)
    await expect(
      page.getByRole('list', { name: c.courseProgress.total.teacher }),
    ).toBeVisible()
    await noScroll(page, 'loaded')
    await itemsWhole(page, 'loaded')

    state.progressStatus = 500
    await page.reload()
    const retry = page.getByRole('button', { name: c.ui.tryAgain })
    await expect(retry).toBeVisible()
    await expect(page.getByText(c.courseProgress.loadFailed)).toBeVisible()
    await noScroll(page, 'error')
    const box = (await retry.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(640)
  })
}
