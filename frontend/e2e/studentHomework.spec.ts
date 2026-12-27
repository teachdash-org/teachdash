import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { createTeacherAndLoginInUi, tabKey } from './accounts'
import { settle, stableBox } from './layout'

type Entry = {
  id: string
  courseTitle: string
  title: string | null
  dueDate: string | null
  status: string
  createdAt: string
}

function entry(id: string, fields: Partial<Entry> = {}): Entry {
  return {
    id,
    courseTitle: 'Basic English',
    title: `Week ${id}`,
    dueDate: null,
    status: 'new',
    createdAt: '2026-03-09T12:00:00Z',
    ...fields,
  }
}

// The signed-in teacher's session is shown as a student; the homework request is answered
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
  await page.route('**/api/student/teachers', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/student/homework', answer)
}

const failure = {
  status: 500,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status: 500, code: 'INTERNAL_ERROR' }),
}

const languageInStorage = (page: Page, language: string) =>
  page.evaluate(
    (value) => localStorage.setItem('teachdash.lang', value),
    language,
  )

test.describe('west of UTC', () => {
  test.use({ timezoneId: 'America/New_York' })

  test('[web-homework/R11-S7] A browser west of UTC sees the same calendar day', async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given it is still March 20 in New York
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    await actAsStudent(page, (route) =>
      route.fulfill({ json: [entry('1', { dueDate: '2026-03-20' })] }),
    )
    await page.clock.setFixedTime(new Date('2026-03-21T02:00:00Z'))

    // when
    await page.goto('/student/homework')

    // then
    const row = page
      .getByRole('list', { name: en.studentHomework.listLabel })
      .getByRole('listitem')
    await expect(row.getByText('Due March 20, 2026')).toBeVisible()
    await expect(row).not.toContainText('March 19')
    await expect(row).not.toContainText('Overdue')
  })

  test("[web-homework/R11-S16] The created date is the browser's local day", async ({
    page,
    playwright,
    baseURL,
  }) => {
    // given a homework created at a time that is still March 9 in New York
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    await actAsStudent(page, (route) =>
      route.fulfill({
        json: [entry('1', { title: null, createdAt: '2026-03-10T02:00:00Z' })],
      }),
    )

    // when
    await page.goto('/student/homework')

    // then
    await expect(
      page
        .getByRole('list', { name: en.studentHomework.listLabel })
        .getByRole('link'),
    ).toHaveText('Homework of March 9, 2026')
  })
})

// The homework page of the entry `id`, for the tests that open one.
const answerHomework = (page: Page, id: string) =>
  page.route(`**/api/student/homework/${id}`, (route) =>
    route.fulfill({
      json: {
        ...entry(id),
        courseId: '7',
        teacherName: 'Anna',
        instruction: null,
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: [],
      },
    }),
  )

// The scenario R11-S8 is in Vitest; a press outside the title needs layout.
test('a press anywhere on a homework row opens it', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 1280, height: 800 })
  await actAsStudent(page, (route) =>
    route.fulfill({ json: [entry('1'), entry('2', { status: 'completed' })] }),
  )
  await answerHomework(page, '2')
  const row = page
    .getByRole('list', { name: en.studentHomework.listLabel })
    .getByRole('listitem')
    .nth(1)
  const opened = page.getByRole('heading', { level: 1, name: 'Week 2' })

  for (const target of ['course', 'title', 'badge', 'corner']) {
    await page.goto('/student/homework')
    const box = await stableBox(row)
    const spot = {
      course: row.getByText('Basic English'),
      title: row.getByRole('link', { name: 'Week 2' }),
      badge: row.getByText(en.homework.status.completed),
    }[target]
    const point = spot
      ? await stableBox(spot).then((it) => ({
          x: it.x + it.width / 2,
          y: it.y + it.height / 2,
        }))
      : { x: box.x + box.width - 8, y: box.y + box.height - 8 }
    await page.mouse.click(point.x, point.y)
    await expect(page, target).toHaveURL(/\/student\/homework\/2$/)
    await expect(opened, target).toBeVisible()
  }
})

for (const [code, texts] of [
  ['en', en],
  ['ru', ru],
] as const) {
  test(`[web-homework/R12-S3] Long text fits a phone screen (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    const title = 'Т'.repeat(100) + 'T'.repeat(100)
    const course = 'К'.repeat(100) + 'K'.repeat(100)
    await actAsStudent(page, (route) =>
      route.fulfill({
        json: [
          entry('1', {
            title,
            courseTitle: course,
            dueDate: '2000-01-02',
            status: 'on review',
          }),
          entry('2', { dueDate: '2000-01-02', status: 'returned' }),
          entry('3', { status: 'completed' }),
        ],
      }),
    )
    await languageInStorage(page, code)
    for (const width of [360, 320]) {
      const where = `${width} ${code}`
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/student/homework')
      const list = page.getByRole('list', {
        name: texts.studentHomework.listLabel,
      })
      const rows = list.getByRole('listitem')
      await expect(rows).toHaveCount(3)
      await settle(page)

      // no horizontal scroll, and the band runs from edge to edge
      const widths = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }))
      expect(widths.scroll, where).toBeLessThanOrEqual(widths.client)
      const band = await stableBox(list)
      expect(band.x, where).toBeCloseTo(0, 0)
      expect(band.width, where).toBeCloseTo(widths.client, 0)

      // the long texts wrap inside the row and nothing is cut off
      const row = await stableBox(rows.first())
      const badges = [
        texts.homework.status.onReview,
        texts.homework.status.returned,
        texts.homework.status.completed,
      ]
      for (const [index, word] of badges.entries()) {
        const item = rows.nth(index)
        const itemBox = await stableBox(item)
        const badge = await stableBox(item.getByText(word, { exact: true }))
        // the badge is whole, on one line, at the right of the row
        expect(badge.x + badge.width, where).toBeLessThanOrEqual(width)
        expect(
          itemBox.x + itemBox.width - (badge.x + badge.width),
          where,
        ).toBeLessThanOrEqual(16)
        expect(badge.height, where).toBeLessThan(32)
        const clipped = await item.evaluate((node) =>
          [...node.querySelectorAll('span')].filter(
            (span) =>
              getComputedStyle(span).textOverflow === 'ellipsis' ||
              span.scrollWidth > span.clientWidth + 1,
          ),
        )
        expect(clipped, where).toHaveLength(0)
      }
      for (const long of [title, course]) {
        const box = await stableBox(rows.first().getByText(long))
        const badge = await stableBox(
          rows.first().getByText(badges[0], { exact: true }),
        )
        expect(box.height, where).toBeGreaterThan(60)
        expect(box.x, where).toBeGreaterThanOrEqual(row.x)
        expect(box.x + box.width, where).toBeLessThanOrEqual(badge.x)
      }
      await expect(rows.nth(1)).toHaveCSS('border-top-width', '1px')
      await expect(rows.nth(1)).toHaveCSS('border-top-style', 'solid')
    }
  })

  test(`[web-homework/R12-S4] The student's tab bar has four columns with More (${code})`, async ({
    page,
    playwright,
    baseURL,
  }) => {
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
    await actAsStudent(page, (route) => route.fulfill({ json: [] }))
    await languageInStorage(page, code)
    for (const width of [360, 320]) {
      const where = `${width} ${code}`
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/student/homework')
      const nav = page.getByRole('navigation', { name: texts.rail.label })
      await expect(nav).toHaveAttribute('data-columns', '4')
      const items = [
        nav.getByRole('link', { name: texts.rail.home, exact: true }),
        nav.getByRole('link', { name: texts.rail.homework }),
        nav.getByRole('button', { name: texts.rail.more }),
        nav.getByRole('button', { name: texts.header.profile }),
      ]
      await settle(page)
      const boxes = []
      for (const item of items) {
        await expect(item).toBeInViewport({ ratio: 1 })
        // the label is whole: the item and what holds its text do not overflow (the icon
        // row of the rail item is wider than its icon box by design)
        const fits = await item.evaluate((node) =>
          [node, ...node.querySelectorAll('*')]
            .filter(
              (el) =>
                el === node ||
                [...el.childNodes].some(
                  (child) =>
                    child.nodeType === Node.TEXT_NODE &&
                    child.textContent?.trim(),
                ),
            )
            .every((el) => el.scrollWidth <= el.clientWidth + 1),
        )
        expect(fits, where).toBe(true)
        boxes.push(await stableBox(item))
      }
      for (const [index, box] of boxes.entries()) {
        expect(box.y, where).toBeCloseTo(boxes[0].y, 0)
        expect(box.width, where).toBeCloseTo(boxes[0].width, 0)
        if (index > 0) expect(box.x, where).toBeGreaterThan(boxes[index - 1].x)
      }
      await expect(nav.locator('[aria-current="page"]')).toHaveText(
        texts.rail.homework,
      )
      await expect(
        nav.getByRole('button', { name: texts.rail.more }),
      ).not.toHaveAttribute('aria-current', 'page')
    }
  })
}

test('[web-homework/R12-S5] The page works by keyboard', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna Smith')
  await page.setViewportSize({ width: 360, height: 800 })
  let requests = 0
  let fail = false
  await actAsStudent(page, (route) => {
    requests += 1
    return fail
      ? route.fulfill(failure)
      : route.fulfill({ json: [entry('1'), entry('2')] })
  })
  await answerHomework(page, '2')
  const nav = page.getByRole('navigation', { name: en.rail.label })
  const bar = [
    nav.getByRole('link', { name: en.rail.home, exact: true }),
    nav.getByRole('link', { name: en.rail.homework }),
    nav.getByRole('button', { name: en.rail.more }),
    nav.getByRole('button', { name: en.header.profile }),
  ]
  const title = page.getByRole('heading', { name: en.rail.homework })

  // plain Tab moves no focus in WebKit on macOS (links included)
  const tab = () => page.keyboard.press(tabKey(browserName))

  // with the list shown, Tab from the h1 stops once on each row's link, then on the bar
  await page.goto('/student/homework')
  // the bar is as walked below only once the "Dictionary" entry has arrived
  await expect(bar[2]).toBeVisible()
  const links = page
    .getByRole('list', { name: en.studentHomework.listLabel })
    .getByRole('link')
  await expect(links).toHaveCount(2)
  await title.focus()
  for (const link of await links.all()) {
    await tab()
    await expect(link).toBeFocused()
    // the outline is drawn on the box that covers the row, inside its edges
    const ring = await link.evaluate((node) => {
      const style = getComputedStyle(node, '::after')
      const row = node.closest('li')!.firstElementChild!
      return {
        style: style.outlineStyle,
        width: style.outlineWidth,
        offset: style.outlineOffset,
        colour: style.outlineColor,
        position: style.position,
        box: [style.top, style.right, style.bottom, style.left],
        row: getComputedStyle(row).position,
      }
    })
    expect(ring).toMatchObject({
      style: 'solid',
      width: '2px',
      offset: '-2px',
      position: 'absolute',
      box: ['0px', '0px', '0px', '0px'],
      row: 'relative',
    })
    expect(ring.colour).not.toBe('rgba(0, 0, 0, 0)')
  }
  for (const item of bar) {
    await tab()
    await expect(item).toBeFocused()
  }

  // Enter on a row's link opens that homework
  await links.nth(1).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/student\/homework\/2$/)
  await expect(
    page.getByRole('heading', { level: 1, name: 'Week 2' }),
  ).toBeFocused()

  // with the load error, "Try again" comes first, outlined, and both keys retry
  fail = true
  await page.goto('/student/homework')
  const retry = page.getByRole('button', { name: en.ui.tryAgain })
  await expect(retry).toBeVisible()
  await expect(bar[2]).toBeVisible()
  await title.focus()
  await tab()
  await expect(retry).toBeFocused()
  await expect(retry).toHaveCSS('outline-style', 'solid')
  await expect(retry).toHaveCSS('outline-width', '2px')
  for (const item of bar) {
    await tab()
    await expect(item).toBeFocused()
  }
  for (const key of ['Enter', 'Space']) {
    const sent = requests
    await retry.focus()
    await page.keyboard.press(key)
    await expect.poll(() => requests).toBe(sent + 1)
    await expect(retry).not.toHaveAttribute('aria-disabled', 'true')
    await expect(retry).toBeFocused()
  }

  // and the "Homework" link opens the page from the home page by keyboard
  fail = false
  await page.goto('/student')
  await expect(
    page.getByRole('heading', { name: en.cabinet.student }),
  ).toBeVisible()
  await expect(async () => {
    await tab()
    await expect(bar[1]).toBeFocused({ timeout: 100 })
  }).toPass()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/student\/homework$/)
  await expect(title).toBeFocused()
})
