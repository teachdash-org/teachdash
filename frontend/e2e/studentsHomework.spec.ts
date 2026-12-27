import { expect, test, type Locator, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { ACCEPT } from '../src/api/headers'
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  loginInUi,
  pageOf,
  tabKey,
} from './accounts'
import { holdAnswers } from './hold'
import { headerBox, stableBox } from './layout'
import {
  colours,
  expectNoSideScroll,
  putAnswer,
  seedStudent,
  type SeedItem,
} from './studentSetup'

// The homework counts on the teacher's Students page (web-homework R17).

const animal: SeedItem = {
  type: 'gap-fill',
  title: 'Animal',
  payload: { segments: [{ type: 'gap', answers: ['cat'] }] },
}

const fill = (text: string, name: string) => text.replace('{{name}}', name)

test('[web-homework/R17-S1] One course: the whole count links to the homework list', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given a student with two homework on review, against the real backend
  await page.setViewportSize({ width: 1280, height: 800 })
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [
      {
        title: 'Restart',
        open: true,
        parts: [{ title: 'Practice', items: [colours, animal] }],
      },
    ],
    { studentName: 'Anna Smith' },
  )
  const [first, second] = seed.lessons[0].itemIds
  await putAnswer(page, seed, 0, first, ['kitty', 'dog', 'mat'])
  await putAnswer(page, seed, 0, second, ['cat'])
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  for (const itemId of [first, second]) {
    const created = await teacher.post(
      `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`,
      {
        headers: await csrfHeaders(teacher),
        data: { itemIds: [itemId] },
      },
    )
    expect(created.status(), 'creating the homework').toBe(201)
    const { id } = (await created.json()) as { id: string }
    const sent = await page.request.post(`/api/student/homework/${id}/send`, {
      headers: await csrfHeaders(page.request),
    })
    expect(sent.status(), 'sending the homework').toBe(204)
  }
  await teacher.dispose()
  await page.context().clearCookies()
  await loginInUi(page, seed.teacher, /\/teacher$/)
  const me = await page.request.get('/api/me', { headers: { Accept: ACCEPT } })
  const { id: userId } = (await me.json()) as { id: string }

  // when
  await page.goto('/teacher/students')
  const row = page.getByRole('row').filter({ hasText: 'Anna Smith' })
  const link = row.getByRole('link', {
    name: 'Homework waiting: 2, Anna Smith',
    exact: true,
  })

  // then one link with the clock icon, under the email in the name cell
  await expect(link).toHaveText('Homework waiting: 2')
  // the row's other link is "Dictionary": the count link is the only one in the name cell
  await expect(row.getByRole('link')).toHaveCount(2)
  await expect(
    row.getByRole('link', {
      name: fill(en.students.dictionary.aria, 'Anna Smith'),
    }),
  ).toBeVisible()
  await expect(link.locator('svg path')).toHaveAttribute('d', 'M10 6v4l2.5 2')
  await expect(link.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  const nameCell = row.getByRole('cell').first()
  await expect(nameCell.getByRole('link')).toHaveCount(1)
  // the email is a text node beside the marker: its own line box, not its parent's
  const emailBottom = await nameCell
    .getByText(seed.student.email)
    .evaluate((node) => {
      const range = document.createRange()
      range.selectNodeContents(node.firstChild!)
      return range.getBoundingClientRect().bottom
    })
  expect((await stableBox(link)).y).toBeGreaterThanOrEqual(emailBottom)
  const address = `/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`
  await expect(link).toHaveAttribute('href', address)

  // and the homework page has its heading at once, from the link's state
  const courseStudents: string[] = []
  page.on('request', (request) => {
    if (
      /\/api\/teacher\/courses\/[^/]+\/students$/.test(
        new URL(request.url()).pathname,
      )
    ) {
      courseStudents.push(request.url())
    }
  })
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${address}$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Homework for Anna Smith',
  )
  expect(
    await page.evaluate(() => (window.history.state as { usr: unknown }).usr),
  ).toEqual({ studentName: 'Anna Smith', userId })
  await expect(page.getByRole('row')).not.toHaveCount(0)
  expect(courseStudents).toEqual([])
  await page
    .getByRole('link', { name: 'Back: Anna Smith', exact: true })
    .click()
  await expect(page).toHaveURL(
    new RegExp(`/teacher/courses/${seed.courseId}/students/${seed.studentId}$`),
  )
})

const student = (id: string, name: string, email: string) => ({
  id,
  name,
  email,
  timeZone: 'Europe/Moscow',
  active: true,
  nativeLanguage: 'ru',
})

const counts = {
  total: 5,
  students: [
    {
      studentId: '1',
      count: 2,
      courses: [{ courseId: 'c1', courseTitle: 'English B1', count: 2 }],
    },
    {
      studentId: '2',
      count: 3,
      courses: [
        { courseId: 'c1', courseTitle: 'English B1', count: 2 },
        { courseId: 'c2', courseTitle: 'Speaking club', count: 1 },
      ],
    },
  ],
}

const annaAndBoris = [
  student('1', 'Anna Smith', 'anna@example.com'),
  student('2', 'Boris Ivanov', 'boris@example.com'),
]

async function mockList(page: Page, students: unknown[] = annaAndBoris) {
  await page.route('**/api/teacher/students?*', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: pageOf(students) })
      : route.fallback(),
  )
}

type Course = [title: string, count: number]

// The list and the counts, mocked: each student's courses get the ids c1, c2 and so on.
async function mockWaiting(page: Page, students: [string, Course[]][]) {
  await mockList(
    page,
    students.map(([name], index) =>
      student(String(index + 1), name, `s${index + 1}@example.com`),
    ),
  )
  const entries = students.map(([, courses], index) => ({
    studentId: String(index + 1),
    count: courses.reduce((sum, [, count]) => sum + count, 0),
    courses: courses.map(([courseTitle, count], course) => ({
      courseId: `c${course + 1}`,
      courseTitle,
      count,
    })),
  }))
  await page.route('**/api/teacher/homework/waiting', (route) =>
    route.fulfill({
      json: {
        total: entries.reduce((sum, entry) => sum + entry.count, 0),
        students: entries,
      },
    }),
  )
}

// The rows of the students table, without the header row.
const bodyRows = (page: Page) => page.locator('tbody > tr')

// The count links stand in the name cells; the actions hold the "Dictionary" links.
const countLinks = (scope: Locator | Page) =>
  scope.locator('td:first-child').getByRole('link')

// The element's box beside its name cell's box, and whether it cuts any of its own text.
function fit(link: Locator) {
  return link.evaluate((node) => {
    const cell = node.closest('td')!.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(node)
    const text = range.getBoundingClientRect()
    const clipping: string[] = []
    for (let el: Element | null = node; el; el = el.parentElement) {
      if (el === document.body || el === document.documentElement) break
      const style = getComputedStyle(el)
      if (style.overflow !== 'visible' || style.textOverflow !== 'clip') {
        clipping.push(el.tagName)
      }
    }
    return {
      inCell: box.left >= cell.left && box.right <= cell.right + 0.5,
      textInside: text.left >= box.left - 0.5 && text.right <= box.right + 0.5,
      clipping,
      lines: Math.round(
        box.height / parseFloat(getComputedStyle(node).lineHeight),
      ),
    }
  })
}

test('[web-homework/R17-S5] The list does not wait for the counts, and their arrival moves nothing in the header', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  await mockList(page)
  const answer = await holdAnswers(page, '**/api/teacher/homework/waiting')

  for (const code of ['en', 'ru'] as const) {
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 780 })
    if (code === 'ru') await chooseLanguage(page, 'ru')
    for (const width of [360, 320]) {
      // given the list answered and the count request held
      await page.setViewportSize({ width, height: 780 })
      await page.goto('/teacher/students')
      const main = page.getByRole('main')
      const table = page.getByRole('table', { name: copy.students.table })
      await expect(table).toBeVisible()
      const reset = table.getByRole('button', {
        name: fill(copy.students.resetLink.aria, 'Anna Smith'),
      })
      const join = main.getByRole('button', {
        name: copy.students.joinLink.open,
        exact: true,
      })
      const add = main.getByRole('button', {
        name: copy.students.add,
        exact: true,
      })

      // then the page works as it does without counts
      for (const button of [
        join,
        add,
        reset,
        table.getByRole('button', {
          name: fill(copy.students.remove.actionFor, 'Boris Ivanov'),
        }),
      ]) {
        await expect(button).toBeEnabled()
      }
      await add.click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toBeHidden()
      await expect(main.getByText(copy.ui.loading)).toHaveCount(0)
      await expect(countLinks(table)).toHaveCount(0)
      // the only links are the two "Dictionary" ones
      await expect(table.getByRole('link')).toHaveCount(2)
      const waiting = copy.students.waiting.label.split(':')[0]
      await expect(main.getByText(waiting)).toHaveCount(0)

      // and the header buttons stand on their own line, below the students count
      const count = await stableBox(main.getByText('2', { exact: true }))
      const joinBefore = await stableBox(join)
      const addBefore = await stableBox(add)
      expect(joinBefore.y).toBeGreaterThanOrEqual(count.y + count.height)
      const headerBefore = await headerBox(page)
      await reset.focus()
      const tableBefore = await stableBox(table)

      // when the counts arrive
      await answer(200, counts)
      await expect(
        table.getByRole('link', {
          name: fill(
            copy.students.waiting.labelFor.replace('{{number}}', '2'),
            'Anna Smith',
          ),
        }),
      ).toBeVisible()
      await expect(
        main.getByText(copy.students.waiting.label.replace('{{number}}', '5'), {
          exact: true,
        }),
      ).toBeVisible()

      // then nothing above the rows moved
      expect((await headerBox(page)).height).toBe(headerBefore.height)
      expect(await stableBox(join)).toEqual(joinBefore)
      expect(await stableBox(add)).toEqual(addBefore)
      expect((await stableBox(table)).y).toBe(tableBefore.y)
      await expect(reset).toBeFocused()
      await expect(page.getByRole('alert')).toHaveCount(0)
      for (const status of await page.getByRole('status').allTextContents()) {
        expect(status).toBe('')
      }
    }
  }
})

test('[web-homework/R18-S2] Long titles and many courses fit a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  // given 20 courses, one title of 200 characters without spaces, and a long name
  const long = 'Literature'.repeat(20)
  const titles = [
    long,
    ...Array.from({ length: 19 }, (_, index) => `Speaking club ${index + 2}`),
  ]
  const name = 'Anna-Maria Konstantinovskaya-Vishnevetskaya of Saint Petersburg'
  await mockWaiting(page, [
    [name, titles.map((title): Course => [title, 1])],
    ['Boris Ivanov', [['English B1', 2]]],
  ])

  for (const code of ['en', 'ru'] as const) {
    const copy = code === 'ru' ? ru : en
    await page.setViewportSize({ width: 360, height: 780 })
    if (code === 'ru') await chooseLanguage(page, 'ru')
    for (const width of [360, 320]) {
      // when
      await page.setViewportSize({ width, height: 780 })
      await page.goto('/teacher/students')
      const row = bodyRows(page).first()
      const links = countLinks(row)

      // then every course link is shown, whole and inside the name cell
      await expect(links).toHaveText(titles.map((title) => `${title}: 1`))
      await expectNoSideScroll(page, `${code} at ${width}`)
      for (let index = 0; index < titles.length; index += 1) {
        const link = links.nth(index)
        await expect(link).toBeVisible()
        expect(await fit(link), `${code} ${width} link ${index}`).toMatchObject(
          {
            inCell: true,
            textInside: true,
            clipping: [],
          },
        )
      }
      expect((await fit(links.first())).lines).toBeGreaterThan(1)

      // and the row's buttons and the last row scroll clear of the tab bar
      const bar = page.getByRole('navigation', { name: copy.rail.label })
      for (const button of await row.getByRole('button').all()) {
        await button.evaluate((node) => node.scrollIntoView({ block: 'end' }))
        const box = await stableBox(button)
        // half a pixel: the scroll position is rounded to device pixels
        expect(box.y + box.height).toBeLessThanOrEqual(
          (await stableBox(bar)).y + 0.5,
        )
      }
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      )
      const last = await stableBox(bodyRows(page).last())
      expect(last.y + last.height).toBeLessThanOrEqual((await stableBox(bar)).y)
    }
  }
})

const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    // The search field is named by its label.
    return (
      el.getAttribute('aria-label') ??
      (el as HTMLInputElement).labels?.[0]?.textContent ??
      el.textContent ??
      el.tagName
    )
  })

test("[web-homework/R18-S3] The count links come before the row's buttons by keyboard", async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  // given one student with two courses and one with one
  await mockWaiting(page, [
    [
      'Anna Smith',
      [
        ['Speaking club', 1],
        ['English B1', 2],
      ],
    ],
    ['Boris Ivanov', [['English B1', 1]]],
  ])
  const buttons = (name: string) => [
    fill(en.students.dictionary.aria, name),
    fill(en.students.resetLink.aria, name),
    fill(en.students.remove.actionFor, name),
  ]
  const opened = 'English B1: 2, homework waiting, Anna Smith'
  const stops = [
    en.students.joinLink.open,
    en.students.bulk.open,
    en.students.add,
    en.students.search.label,
    'Speaking club: 1, homework waiting, Anna Smith',
    opened,
    ...buttons('Anna Smith'),
    'Homework waiting: 1, Boris Ivanov',
    ...buttons('Boris Ivanov'),
  ]

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/teacher/students')
    const table = page.getByRole('table', { name: en.students.table })
    await expect(countLinks(table)).toHaveCount(3)
    await expect(table.getByRole('link')).toHaveCount(5)

    // when the teacher tabs from the header through the table
    // the h1 stands before the total, so the walk passes it
    await page.getByRole('main').getByRole('heading', { level: 1 }).focus()
    const seen: string[] = []
    for (let step = 0; step < stops.length; step += 1) {
      await page.keyboard.press(tabKey(browserName))
      seen.push(await focusedName(page))
    }

    // then each row's stops are its count links, "Dictionary", then its two buttons
    expect(seen, `at ${width}`).toEqual(stops)
  }

  // and Enter opens the homework page of the focused link's course and student
  const link = page.getByRole('link', { name: opened, exact: true })
  await link.focus()
  const homework = page.waitForRequest((request) =>
    request.url().includes('/api/teacher/courses/c2/students/1/homework'),
  )
  await page.keyboard.press('Enter')
  await homework
  await expect(page).toHaveURL(/\/teacher\/courses\/c2\/students\/1\/homework$/)
})

test('[web-homework/R18-S4] A focused count link has a visible ring', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  // given a one-course link and course links, one of them wrapped over several lines
  const long = 'Literature of the nineteenth century '.repeat(4).trim()
  await mockWaiting(page, [
    ['Anna Smith', [['English B1', 2]]],
    [
      'Boris Ivanov',
      [
        ['Speaking club', 1],
        [long, 2],
      ],
    ],
  ])

  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/teacher/students')
    const links = countLinks(page.getByRole('table'))
    await expect(links).toHaveCount(3)
    expect((await fit(links.nth(2))).lines).toBeGreaterThan(1)
    await page
      .getByRole('main')
      .getByRole('button', { name: en.students.add, exact: true })
      .focus()

    // when each takes focus by keyboard (the search field comes first, and the row's three
    // actions lie between the rows)
    let next = 0
    for (let step = 0; step < 7 && next < 3; step += 1) {
      await page.keyboard.press(tabKey(browserName))
      const link = links.nth(next)
      if (!(await link.evaluate((node) => node === document.activeElement))) {
        continue
      }
      next += 1

      // then it shows the ring around its own text, inside the row
      await expect(link).toHaveCSS('outline-style', 'solid')
      await expect(link).toHaveCSS('outline-width', '2px')
      await expect(link).toHaveCSS('outline-offset', '2px')
      expect(await fit(link)).toMatchObject({ textInside: true, clipping: [] })
      const ring = await link.evaluate((node) => {
        const box = node.getBoundingClientRect()
        const row = node.closest('tr')!.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(node)
        const content = range.getBoundingClientRect()
        const style = getComputedStyle(node)
        const grow =
          parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset)
        return {
          inRow:
            box.left - grow >= row.left &&
            box.right + grow <= row.right &&
            box.top - grow >= row.top &&
            box.bottom + grow <= row.bottom,
          // The box is as wide as what it holds, unless that wraps.
          spare: box.width - content.width,
          oneLine: box.height < 2 * parseFloat(style.lineHeight),
        }
      })
      expect(ring.inRow, `link ${next} at ${width}`).toBe(true)
      if (ring.oneLine) expect(ring.spare).toBeLessThanOrEqual(1)
    }
    expect(next, `links reached at ${width}`).toBe(3)
  }
})

test('[web-homework/R18-S5] Count links are spaced for touch', async ({
  page,
  playwright,
  baseURL,
}) => {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Tina')
  // given three courses with short titles
  await mockWaiting(page, [
    [
      'Anna Smith',
      [
        ['A1', 1],
        ['B1', 1],
        ['C1', 1],
      ],
    ],
    ['Boris Ivanov', [['A1', 1]]],
  ])
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/teacher/students')
  const links = countLinks(page.getByRole('table'))
  await expect(links).toHaveCount(4)

  // when the link boxes are measured
  const measured = await page.getByRole('main').evaluate((main) => {
    const targets = Array.from(main.querySelectorAll('a, button')).map(
      (node) => ({
        count: node.matches('tbody td:first-child a'),
        box: node.getBoundingClientRect(),
      }),
    )
    return targets
      .filter((target) => target.count)
      .map((target) => {
        const x = target.box.x + target.box.width / 2
        const y = target.box.y + target.box.height / 2
        const clear = targets
          .filter((other) => other !== target)
          .every(({ box, count }) => {
            const dx = Math.max(box.left - x, 0, x - box.right)
            const dy = Math.max(box.top - y, 0, y - box.bottom)
            const meetsTarget = Math.hypot(dx, dy) < 12
            const meetsCircle =
              count &&
              box.height < 24 &&
              Math.hypot(
                box.x + box.width / 2 - x,
                box.y + box.height / 2 - y,
              ) < 24
            return !meetsTarget && !meetsCircle
          })
        return { high: target.box.height >= 24, clear }
      })
  })

  // then each is 24px high or spaced
  expect(measured).toHaveLength(4)
  for (const [index, link] of measured.entries()) {
    expect(link.high || link.clear, `count link ${index}`).toBe(true)
  }
})
