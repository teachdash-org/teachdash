import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { chooseLanguage, tabKey } from './accounts'
import { settle } from './layout'
import { seedProgress } from './progressSeed'

// The counts of the student's lesson list (web-student-content R12 and R13). R12-S1 and R12-S5
// run against the real backend; the phone, keyboard and zoom tests take the real lessons and
// change only the progress answer, because they need counts of three digits and held or
// failing requests.

const LONG_TITLE = 'Ю'.repeat(60)

type Big = {
  answerable: number
  correct: number
  wrong: number
  unchecked: number
  unanswered: number
}
const BIG: Big = {
  answerable: 1330,
  correct: 120,
  wrong: 100,
  unchecked: 111,
  unanswered: 999,
}

type Control = {
  status: number
  // the progress GET waits for this promise when set
  gate?: Promise<void>
}

function gate(state: Control) {
  let release: () => void = () => undefined
  state.gate = new Promise<void>((resolve) => {
    release = resolve
  })
  return () => {
    state.gate = undefined
    release()
  }
}

// The real progress answer, with big counts on the first lesson and in the total, a held or
// failing one on demand.
async function shapeProgress(page: Page, courseId: string, state: Control) {
  await page.route(
    `**/api/student/courses/${courseId}/progress`,
    async (route) => {
      await state.gate
      if (state.status !== 200) {
        await route.fulfill({
          status: state.status,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: state.status, code: 'X' }),
        })
        return
      }
      const response = await route.fetch()
      const body = (await response.json()) as {
        lessons: ({ position: number } & Partial<Big>)[]
        total: Big
      }
      body.lessons = body.lessons.map((lesson) =>
        lesson.position === 1 ? { ...lesson, ...BIG } : lesson,
      )
      body.total = BIG
      await route.fulfill({ response, json: body })
    },
  )
}

const listOf = (page: Page, c: typeof en | typeof ru = en) =>
  page.getByRole('list', { name: c.studentLessons.listLabel })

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

test('[web-student-content/R12-S1] An open row shows the four counts under its link, and [R12-S5] a closed lesson with answers shows none (real backend)', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given answers made through the real backend, "Numbers" answered and then closed
  const seeded = await seedProgress(page, playwright, baseURL)
  await page.setViewportSize({ width: 1280, height: 900 })

  // when the student opens the course
  await page.goto(`/student/courses/${seeded.courseId}`)
  const rows = listOf(page).getByRole('listitem')
  await expect(rows).toHaveCount(3 + 4)

  // then "Greetings" lists its four counts under the link, at the title's left edge
  const greetings = rows.filter({ hasText: 'Greetings' })
  const link = greetings.getByRole('link', {
    name: `Greetings ${en.lessonAccess.state.open}`,
  })
  const counts = greetings.getByRole('list')
  await expect(counts.getByRole('listitem')).toHaveText([
    /^Correct\s*1$/,
    /^Not correct\s*1$/,
    /^Waiting for the teacher\s*1$/,
    /^Not answered\s*1$/,
  ])
  const linkBox = (await link.boundingBox())!
  const countsBox = (await counts.boundingBox())!
  expect(countsBox.y).toBeGreaterThanOrEqual(linkBox.y + linkBox.height - 1)
  const title = (await link
    .getByText('Greetings', { exact: true })
    .boundingBox())!
  expect(Math.abs(countsBox.x - title.x)).toBeLessThanOrEqual(1)

  // and the closed "Numbers", answered before it was closed, shows no counts
  const numbers = rows.filter({ hasText: 'Numbers' })
  await expect(numbers).toContainText(en.lessonAccess.state.closed)
  await expect(numbers.getByRole('list')).toHaveCount(0)
  await expect(numbers.getByRole('link')).toHaveCount(0)
  // and the lesson with nothing to answer shows none
  await expect(
    rows.filter({ hasText: 'Theory' }).getByRole('list'),
  ).toHaveCount(0)

  // and the total counts the open lessons only and stands before the list
  const total = page.getByRole('list', {
    name: en.courseProgress.total.student,
  })
  await expect(total.getByRole('listitem')).toHaveText([
    /^Correct\s*1$/,
    /^Not correct\s*1$/,
    /^Waiting for the teacher\s*1$/,
    /^Not answered\s*1$/,
  ])
  expect((await total.boundingBox())!.y).toBeLessThan(
    (await listOf(page).boundingBox())!.y,
  )
})

for (const lang of ['en', 'ru'] as const) {
  for (const width of [360, 320]) {
    test(`[web-student-content/R13-S2] The student page fits ${width} px in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }) => {
      const c = lang === 'ru' ? ru : en
      const seeded = await seedProgress(page, playwright, baseURL, {
        greetingsTitle: LONG_TITLE,
      })
      const state: Control = { status: 200 }
      await shapeProgress(page, seeded.courseId, state)
      await page.setViewportSize({ width, height: 640 })
      if (lang === 'ru') await chooseLanguage(page, 'ru')

      // the progress held: the loading line fits
      const release = gate(state)
      await page.goto(`/student/courses/${seeded.courseId}`)
      await expect(listOf(page, c)).toBeVisible()
      await expect(page.getByText(c.courseProgress.loading)).toBeVisible()
      await noScroll(page, 'loading')
      release()

      // the counts and the total wrap, whole, under the title
      const total = page.getByRole('list', {
        name: c.courseProgress.total.student,
      })
      await expect(total).toBeVisible()
      await noScroll(page, 'loaded')
      await itemsWhole(page, 'loaded')
      const row = listOf(page, c).getByRole('listitem').first()
      const link = row.getByRole('link')
      const counts = row.getByRole('list')
      await expect(counts).toBeVisible()
      expect(
        (await counts.boundingBox())!.y,
        'counts under the link',
      ).toBeGreaterThanOrEqual(
        (await link.boundingBox())!.y + (await link.boundingBox())!.height - 1,
      )
      // the label stands above the items
      const label = page.getByText(c.courseProgress.total.student, {
        exact: true,
      })
      expect(
        (await total.boundingBox())!.y,
        'label above items',
      ).toBeGreaterThan((await label.boundingBox())!.y)
      // the last row is not hidden by the fixed tab bar
      const last = listOf(page, c).getByRole('listitem').last()
      await last.scrollIntoViewIfNeeded()
      const bar = page.getByRole('navigation', { name: c.rail.label })
      if (await bar.isVisible()) {
        const barTop = (await bar.boundingBox())!.y
        const box = (await last.boundingBox())!
        expect(box.y + box.height).toBeLessThanOrEqual(barTop + 1)
      }

      // the error fits too
      state.status = 500
      await page.reload()
      await expect(page.getByText(c.courseProgress.loadFailed)).toBeVisible()
      await expect(
        page.getByRole('button', { name: c.ui.tryAgain }),
      ).toBeVisible()
      await noScroll(page, 'error')
    })
  }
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
  const seeded = await seedProgress(page, playwright, baseURL)
  const state: Control = { status: 200 }
  await shapeProgress(page, seeded.courseId, state)
  const open = `/student/courses/${seeded.courseId}`
  const names = [
    `Greetings ${en.lessonAccess.state.open}`,
    `Theory ${en.lessonAccess.state.open}`,
  ]
  const tab = tabKey(browserName)

  for (const width of [1280, 800]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(open)
    await expect(
      page.getByRole('list', { name: en.courseProgress.total.student }),
    ).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    const seen: string[] = []
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press(tab)
      seen.push(await focusedName(page))
      if (seen.includes(names[1])) break
    }
    const first = seen.indexOf(names[0])
    expect(seen.slice(first, first + 2), seen.join(' | ')).toEqual(names)
    // no count or total is a stop
    for (const entry of seen) {
      expect(entry).not.toMatch(/^(Correct|Not correct|Not answered|Waiting)/)
    }
  }

  // the error's button comes once, before the list, with its outline, and works by key
  state.status = 500
  await page.goto(open)
  await expect(page.getByText(en.courseProgress.loadFailed)).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  const seen: string[] = []
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press(tab)
    seen.push(await focusedName(page))
    if (seen.includes(names[0])) break
  }
  expect(
    seen.filter((entry) => entry === en.ui.tryAgain),
    seen.join(' | '),
  ).toHaveLength(1)
  expect(seen.indexOf(en.ui.tryAgain)).toBeLessThan(seen.indexOf(names[0]))
  const retry = page.getByRole('button', { name: en.ui.tryAgain })
  await retry.focus()
  await expect(retry).toHaveCSS('outline-style', 'solid')
  await expect(retry).toHaveCSS('outline-width', '2px')
  state.status = 200
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('list', { name: en.courseProgress.total.student }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  // and Space presses it too
  state.status = 500
  await page.reload()
  await retry.focus()
  state.status = 200
  await page.keyboard.press('Space')
  await expect(
    page.getByRole('list', { name: en.courseProgress.total.student }),
  ).toBeVisible()
})

for (const lang of ['en', 'ru'] as const) {
  test(`[web-student-content/R13-S4] The student page works at 200% zoom in ${lang}`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    const c = lang === 'ru' ? ru : en
    const seeded = await seedProgress(page, playwright, baseURL, {
      greetingsTitle: LONG_TITLE,
    })
    const state: Control = { status: 200 }
    await shapeProgress(page, seeded.courseId, state)
    // 200% zoom of a 1280 px window leaves 640 CSS px
    await page.setViewportSize({ width: 640, height: 400 })
    if (lang === 'ru') await chooseLanguage(page, 'ru')
    await page.goto(`/student/courses/${seeded.courseId}`)
    await expect(
      page.getByRole('list', { name: c.courseProgress.total.student }),
    ).toBeVisible()
    await noScroll(page, 'loaded')
    await itemsWhole(page, 'loaded')

    state.status = 500
    await page.reload()
    const retry = page.getByRole('button', { name: c.ui.tryAgain })
    await expect(retry).toBeVisible()
    await expect(page.getByText(c.courseProgress.loadFailed)).toBeVisible()
    await noScroll(page, 'error')
    const box = (await retry.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(640)
  })
}
