import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
  type PlaywrightWorkerArgs,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  chooseLanguage,
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginAsAdminInUi,
  loginContext,
  loginInUi,
} from './accounts'
import { settle } from './layout'
import {
  closeLessonForStudent,
  expectNoSideScroll,
  gapSegment,
  notHidden,
  putAnswer,
  putTextAnswer,
  seedStudent,
  textSegment,
  type Seeded,
  type SeedItem,
  type SeedLesson,
} from './studentSetup'

// The teacher's results page of one student's lesson (web-course-students R5 and R6), on the
// real backend: the student answers through the API, the teacher reads the result.

type Fixtures = {
  page: Page
  playwright: PlaywrightWorkerArgs['playwright']
  baseURL: string | undefined
}

const gapFill = (title: string, ...gaps: string[][]): SeedItem => ({
  type: 'gap-fill',
  title,
  payload: {
    segments: [
      textSegment('Sentence with '),
      ...gaps.flatMap((answers, index) => [
        gapSegment(...answers),
        textSegment(index === gaps.length - 1 ? ' inside.' : ' and '),
      ]),
    ],
  },
})

// "Cats": two gaps, ("cat", "kitty") and ("mat", "rug"); "Dogs": one gap ("dog").
const cats = gapFill('Cats', ['cat', 'kitty'], ['mat', 'rug'])
const dogs = gapFill('Dogs', ['dog'])
const freeText = (title: string, prompt: string): SeedItem => ({
  type: 'free-text',
  title,
  payload: { prompt },
})

const lessonOf = (
  title: string,
  items: SeedItem[],
  open = true,
): SeedLesson => ({ title, open, parts: [{ title: 'Warm-up', items }] })

const GREETINGS = lessonOf('Greetings', [cats, dogs])
const ANNA = { studentName: 'Anna Smith' }

// The student's answers, as the page is logged in as the student after the seed.
async function answerGreetings(page: Page, seed: Seeded, lessonIndex = 0) {
  const ids = seed.lessons[lessonIndex].itemIds
  await putAnswer(page, seed, lessonIndex, ids[0], ['kitty', 'dog'])
  await putAnswer(page, seed, lessonIndex, ids[1], ['dog'])
}

async function asTeacher(page: Page, seed: Seeded) {
  await page.context().clearCookies()
  // The start page also reads the running live lesson (web-live-lesson R15), at each mount.
  const liveRead = page.waitForResponse('**/api/teacher/live-sessions/current')
  await loginInUi(page, seed.teacher, /\/teacher$/)
  // A `goto` while the course list or that read is in flight cancels the request, and WebKit
  // reports that as an error.
  await liveRead
  await expect(
    page.getByRole('link', { name: seed.courseTitle, exact: true }),
  ).toBeVisible()
}

const studentUrl = (seed: Seeded) =>
  `/teacher/courses/${seed.courseId}/students/${seed.studentId}`
const resultsUrl = (seed: Seeded, index = 0) =>
  `${studentUrl(seed)}/lessons/${seed.lessons[index].id}`

// The teacher's route to the page: the student's lessons page, then the link of the lesson.
async function openResults(
  page: Page,
  seed: Seeded,
  index = 0,
  copy: typeof en | typeof ru = en,
) {
  await page.goto(studentUrl(seed))
  await page
    .getByRole('link', {
      name: copy.lessonResults.actionFor.replace(
        '{{title}}',
        seed.lessons[index].title,
      ),
    })
    .click()
  await expect(page).toHaveURL(resultsUrl(seed, index))
}

// The requests to `/api/teacher` from now on, as 'METHOD path'.
function teacherCalls(page: Page) {
  const calls: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/teacher')) {
      calls.push(`${request.method()} ${path}`)
    }
  })
  return calls
}

const answersPath = (seed: Seeded, index = 0) =>
  `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/lessons/${seed.lessons[index].id}/answers`
const coursePath = (seed: Seeded) => `/api/teacher/courses/${seed.courseId}`
const uncheckedPath = (seed: Seeded) =>
  `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/answers/unchecked`

const h1 = (page: Page) => page.getByRole('heading', { level: 1 })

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

// The block of one answered item: its `h2` and what follows it.
const itemOf = (page: Page, title: string) =>
  page.locator('main section', {
    has: page.getByRole('heading', { level: 2, name: title, exact: true }),
  })

// An item of the first gap-fill kind of R6-S1: "Cats" answered ["kitty", "dog"].
async function expectCats(section: Locator, copy: typeof en = en) {
  await expect(section.getByRole('heading', { level: 2 })).toHaveText('Cats')
  // exact: the button "Mark not correct" of a checked item holds the word too
  await expect(
    section.getByText(copy.studentLesson.result.wrong, { exact: true }),
  ).toHaveCount(
    // the result line and the hidden word of the wrong row
    2,
  )
  const line = section.locator('p', {
    has: section.page().locator('svg'),
  })
  await expect(line.first()).toHaveText(copy.studentLesson.result.wrong)
  const list = section.getByRole('list', {
    name: copy.items.gapFill.result.perGap,
  })
  const rows = list.getByRole('listitem')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Gap 1')
  await expect(rows.nth(0)).toContainText('kitty')
  await expect(rows.nth(0)).toContainText(copy.studentLesson.result.correct)
  await expect(rows.nth(0)).not.toContainText('Right answer')
  await expect(rows.nth(1)).toContainText('Gap 2')
  await expect(rows.nth(1)).toContainText('dog')
  await expect(rows.nth(1)).toContainText(copy.studentLesson.result.wrong)
  await expect(rows.nth(1)).toContainText(/Right answer: mat or rug/)
}

// Nothing of the page's text is clipped or outside the window, and nothing scrolls sideways.
async function expectFits(page: Page, where: string) {
  await expectNoSideScroll(page, where)
  const bad = await page.evaluate(() => {
    const found: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>(
      'h1, h2, p, span, a, button, li',
    )) {
      const style = getComputedStyle(el)
      if (style.display === 'inline' || style.display === 'contents') continue
      const box = el.getBoundingClientRect()
      if (box.width <= 1 || box.height <= 1 || !el.textContent?.trim()) continue
      if (box.left < 0 || box.right > window.innerWidth + 0.5) {
        found.push(`outside: ${el.tagName} ${el.textContent?.slice(0, 20)}`)
      }
      if (el.scrollWidth > el.clientWidth + 1) {
        found.push(`clipped: ${el.tagName} ${el.textContent?.slice(0, 20)}`)
      }
    }
    return found
  })
  expect(bad, where).toEqual([])
}

test.describe('R5 the page opens', () => {
  for (const how of ['click', 'Enter'] as const) {
    test(`[web-course-students/R5-S2] Activating the link by ${how} opens the results page with the names from the state`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
        ...ANNA,
        targetLanguage: null,
      })
      await answerGreetings(page, seed)
      await asTeacher(page, seed)
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(studentUrl(seed))
      const link = page.getByRole('link', { name: 'Results: Greetings' })
      await expect(link).toBeVisible()

      const calls = teacherCalls(page)
      if (how === 'click') {
        await link.click()
      } else {
        await link.focus()
        await page.keyboard.press('Enter')
      }
      await expect(page).toHaveURL(resultsUrl(seed))
      await expect(h1(page)).toHaveText('Results: Greetings')
      await expect(h1(page)).toBeFocused()
      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'To check',
        'Cats',
        'Dogs',
      ])
      await settle(page)

      // the answers, the course and the list to check once each, nothing else (no lessons,
      // no students)
      expect([...calls].sort()).toEqual(
        [
          `GET ${answersPath(seed)}`,
          `GET ${coursePath(seed)}`,
          `GET ${uncheckedPath(seed)}`,
        ].sort(),
      )
      // the rail item "Courses" is the current one
      await expect(
        page
          .getByRole('navigation', { name: en.rail.label })
          .getByRole('link', { name: en.rail.courses }),
      ).toHaveAttribute('aria-current', 'page')
      // the back link above the h1, to the student's lessons
      const back = page.getByRole('link', { name: 'Back: Anna Smith' })
      await expect(back).toHaveAttribute('href', studentUrl(seed))
      const backBox = (await back.boundingBox())!
      const titleBox = (await h1(page).boundingBox())!
      expect(backBox.y + backBox.height).toBeLessThanOrEqual(titleBox.y)
      // the reading layout: a white area with a --reading-width column, no table
      const main = page.locator('main')
      await expect(main).toHaveCSS(
        'background-color',
        await tokenOf(page, 'background-color', '--color-surface'),
      )
      const reading = parseFloat(
        await tokenOf(page, 'width', '--reading-width'),
      )
      const sides = await main.evaluate((node) => {
        const style = getComputedStyle(node)
        return {
          left: parseFloat(style.paddingLeft),
          right: parseFloat(style.paddingRight),
          inner: node.getBoundingClientRect().width,
        }
      })
      expect(sides.inner - sides.left - sides.right).toBeCloseTo(reading, 0)
      expect(sides.left).toBeCloseTo(sides.right, 0)
      await expect(page.getByRole('table')).toHaveCount(0)
    })
  }

  for (const way of ['Ctrl or Cmd held', 'the middle button'] as const) {
    test(`[web-course-students/R5-S3] A modified click (${way}) opens the page in a new tab`, async ({
      page,
      playwright,
      baseURL,
      browserName,
    }: Fixtures & { browserName: string }) => {
      test.skip(
        browserName === 'webkit',
        'WebKit opens no tab on a modified click',
      )
      const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
        ...ANNA,
      })
      await answerGreetings(page, seed)
      await asTeacher(page, seed)
      await page.goto(studentUrl(seed))
      const table = page.getByRole('table', {
        name: en.lessonAccess.tableLabel,
      })
      const link = table.getByRole('link', { name: 'Results: Greetings' })
      await expect(link).toBeVisible()
      // the counts of the progress answer arrive after the rows: read the rows once they have
      await expect(table.getByRole('list').first()).toBeVisible()
      const rowsBefore = await table.innerText()

      const opened = page.context().waitForEvent('page')
      if (way === 'the middle button') {
        await link.click({ button: 'middle' })
      } else {
        await link.click({ modifiers: ['ControlOrMeta'] })
      }
      const tab = await opened
      await expect(tab).toHaveURL(resultsUrl(seed))
      // the page of R5-S4: a pasted address has no names
      await expect(h1(tab)).toHaveText('Results')
      await expect(tab.getByRole('heading', { level: 2 })).toHaveText([
        'To check',
        'Cats',
        'Dogs',
      ])
      // the link of a wide window, the title bar's button of a narrow one (a phone)
      await expect(
        tab
          .getByRole('link', { name: 'Back: Lessons' })
          .or(tab.getByRole('button', { name: 'Back: Lessons' })),
      ).toBeVisible()

      // the first tab stays where it was, with its rows unchanged
      await expect(page).toHaveURL(studentUrl(seed))
      await expect(table).toBeVisible()
      expect(await table.innerText()).toBe(rowsBefore)
    })
  }

  test('[web-course-students/R5-S4] A pasted address has no names; a reload keeps the names of the link', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
      ...ANNA,
    })
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })

    // the courses page has loaded (its own list request is done) before the listeners go on
    await expect(h1(page)).toBeVisible()
    await expect(
      page.getByRole('table').or(page.getByText(en.courses.empty)),
    ).toBeVisible()
    await settle(page)

    // first run: the address, with the answers held to see the title before they arrive
    const events: string[] = []
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (path.startsWith('/api/teacher')) events.push(`request ${path}`)
    })
    page.on('response', (response) => {
      const path = new URL(response.url()).pathname
      if (path.startsWith('/api/teacher')) events.push(`response ${path}`)
    })
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(`**${answersPath(seed)}`, async (route) => {
      await held
      await route.continue()
    })
    await page.goto(resultsUrl(seed))
    await expect(page.getByText(en.ui.loading)).toBeVisible()
    await expect(h1(page)).toHaveText(/^Results$/)
    await expect(
      page.getByRole('link', { name: 'Back: Lessons' }),
    ).toHaveAttribute('href', studentUrl(seed))
    release()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Dogs',
    ])
    await page.unroute(`**${answersPath(seed)}`)
    await expect(h1(page)).toHaveText(/^Results$/)
    await expect(h1(page)).not.toBeFocused()
    // never a student's name or a lesson title on the page
    await expect(page.locator('main')).not.toContainText('Anna Smith')
    await expect(page.locator('main')).not.toContainText('Greetings')
    // the three requests go out together (before any answer), once each, and nothing else
    expect(
      events.filter((event) => event.startsWith('request')).sort(),
    ).toEqual(
      [
        `request ${answersPath(seed)}`,
        `request ${coursePath(seed)}`,
        `request ${uncheckedPath(seed)}`,
      ].sort(),
    )
    expect(
      events.slice(0, 3).every((event) => event.startsWith('request')),
    ).toBe(true)

    // below 64rem: the title bar has the back button and the parent line
    await page.setViewportSize({ width: 800, height: 900 })
    await page.goto(resultsUrl(seed))
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Dogs',
    ])
    await expect(h1(page)).toHaveText(/^Results$/)
    await expect(
      page.getByRole('button', { name: 'Back: Lessons' }),
    ).toBeVisible()
    await expect(
      page.getByText(en.lessonAccess.titleFallback, { exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: /^Back/ })).toHaveCount(0)

    // second run: from the link, then a reload keeps the names (the history state)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openResults(page, seed)
    await expect(h1(page)).toHaveText('Results: Greetings')
    await page.reload()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Dogs',
    ])
    await expect(h1(page)).toHaveText('Results: Greetings')
    await expect(
      page.getByRole('link', { name: 'Back: Anna Smith' }),
    ).toHaveAttribute('href', studentUrl(seed))
  })

  test('[web-course-students/R5-S8] A lesson without answers shows the plain text, and a closed lesson shows its answers', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lessons = [
      lessonOf('Greetings', [cats]),
      lessonOf('At the market', [cats], false),
      lessonOf('Past simple', [cats, dogs]),
    ]
    const seed = await seedStudent(page, playwright, baseURL, lessons, ANNA)
    // the third lesson is answered while it is open, then the teacher closes it
    await answerGreetings(page, seed, 2)
    await closeLessonForStudent(playwright, baseURL, seed, 2)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })

    for (const index of [0, 1]) {
      await openResults(page, seed, index)
      const empty = page.getByText(en.lessonResults.empty, { exact: true })
      await expect(empty).toBeVisible()
      await expect(h1(page)).toHaveText(`Results: ${seed.lessons[index].title}`)
      await expect(
        page.getByRole('link', { name: 'Back: Anna Smith' }),
      ).toBeVisible()
      // inside the reading column, a plain element: no role, icon, control, table or image
      const plain = await empty.evaluate((node) => ({
        role: node.getAttribute('role'),
        inside: node.closest('main') !== null,
        announced: node.closest('[aria-live], [role=status], [role=alert]'),
        children: node.children.length,
        content: node.querySelectorAll(
          'svg, img, button, input, a, table, [role]',
        ).length,
      }))
      expect(plain.role, `lesson ${index}: role`).toBeNull()
      expect(plain.inside).toBe(true)
      expect(plain.announced, 'not announced').toBeNull()
      expect(plain.children).toBe(0)
      expect(plain.content).toBe(0)
      await expect(page.getByRole('table')).toHaveCount(0)
      // the section "To check" above the text, and no other heading
      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'To check',
      ])
      const nothing = page.getByText(en.lessonResults.review.toCheck.empty)
      const above = (await nothing.boundingBox())!
      const below = (await empty.boundingBox())!
      expect(above.y + above.height).toBeLessThanOrEqual(below.y)
    }

    // the third run: the closed lesson shows its items as an open one does
    await openResults(page, seed, 2)
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Dogs',
    ])
    await expect(page.getByText(en.lessonResults.empty)).toHaveCount(0)
  })

  test('[web-course-students/R5-S9] The way back from the page: the back link, and below 64rem the back button', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
      ...ANNA,
    })
    await answerGreetings(page, seed)
    await asTeacher(page, seed)

    for (const wide of [true, false]) {
      await page.setViewportSize({ width: wide ? 1280 : 800, height: 900 })
      await openResults(page, seed)
      await expect(page.getByRole('heading', { level: 2 })).toHaveCount(3)
      let back: Locator
      if (wide) {
        back = page.getByRole('link', { name: 'Back: Anna Smith' })
      } else {
        // the title bar: the back button, the parent line and the h1; no link in the body
        back = page.getByRole('button', { name: 'Back: Anna Smith' })
        await expect(
          page.getByText('Anna Smith', { exact: true }),
        ).toBeVisible()
        await expect(h1(page)).toHaveText('Results: Greetings')
        await expect(page.getByRole('link', { name: /^Back/ })).toHaveCount(0)
      }
      // the students request is held, so the lookup of R3-S3 can be seen at its two stages
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      const studentsGlob = `**/api/teacher/courses/${seed.courseId}/students`
      await page.route(studentsGlob, async (route) => {
        await held
        await route.continue()
      })
      await back.click()
      await expect(page).toHaveURL(studentUrl(seed))
      await expect(h1(page)).toHaveText(en.lessonAccess.titleFallback)
      if (!wide) {
        // no state: the parent line and the back button read "Course", not the title
        await expect(
          page.getByRole('button', { name: 'Back: Course' }),
        ).toBeVisible()
        await expect(page.getByText('Course', { exact: true })).toBeVisible()
        await expect(page.getByText(seed.courseTitle)).toHaveCount(0)
      }
      release()
      await expect(h1(page)).toHaveText('Lessons for Anna Smith')
      await expect(h1(page)).toBeFocused()
      await expect(
        page.getByRole('table', { name: en.lessonAccess.tableLabel }),
      ).toBeVisible()
      await page.unroute(studentsGlob)
    }
  })

  test('[web-course-students/R5-S11] Only a teacher gets the page', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    const address = '/teacher/courses/c1/students/s1/lessons/l1'
    const calls: string[] = []
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname
      if (path.startsWith('/api/teacher/courses/')) calls.push(path)
    })

    // a signed-in student (the seeded page is logged in as the student)
    expect(seed.studentId).toBeTruthy()
    await page.goto(address)
    await expect(page).toHaveURL(/\/student$/)

    // a signed-in admin
    await page.context().clearCookies()
    await loginAsAdminInUi(page)
    await page.goto(address)
    await expect(page).toHaveURL(/\/admin$/)

    // a signed-out visitor
    await page.context().clearCookies()
    await page.goto(address)
    await expect(page).toHaveURL(/\/login/)
    await expect(h1(page)).toHaveText(en.login.title)

    expect(calls, 'no answers, course or list request in any run').toEqual([])
  })

  for (const wide of [true, false]) {
    test(`[web-course-students/R5-S14] The results page order by keyboard at ${wide ? '64rem and wider' : 'below 64rem'}, Try again, and 200% zoom`, async ({
      page,
      playwright,
      baseURL,
      browserName,
      isMobile,
    }: Fixtures & { browserName: string; isMobile: boolean }) => {
      // the row order and Enter on the link are asserted in studentResultsRow.spec.ts
      test.skip(
        browserName === 'webkit' && isMobile,
        'Mobile WebKit emulation moves no focus with the Tab key',
      )
      // one answer waits for a check, so the list to check has a link
      const lesson = lessonOf('Greetings', [
        cats,
        dogs,
        freeText('Describe your room', 'Write about your room.'),
      ])
      const seed = await seedStudent(page, playwright, baseURL, [lesson], {
        ...ANNA,
      })
      await answerGreetings(page, seed)
      await putTextAnswer(page, seed, seed.lessons[0].itemIds[2], 'A bed.')
      await asTeacher(page, seed)
      await page.setViewportSize({ width: wide ? 1280 : 800, height: 900 })
      await openResults(page, seed)
      await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4)
      // a fresh load, so the Tab starts at the top of the page, not after the focused h1
      await page.goto(resultsUrl(seed))
      await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4)
      await settle(page)

      // Tab from the top of the page, noting where each stop is
      const stops: { region: string; name: string }[] = []
      for (let step = 0; step < 40; step++) {
        await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
        const stop = await page.evaluate((barLabel) => {
          const el = document.activeElement as HTMLElement | null
          if (!el || el === document.body) return null
          const bar = el.closest(`nav[aria-label="${barLabel}"]`)
          return {
            region: el.closest('main') ? 'main' : bar ? 'nav' : 'frame',
            name: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '',
          }
        }, en.rail.label)
        if (stop === null) break
        stops.push(stop)
      }
      const where = JSON.stringify(stops)
      const regions = stops.map((stop) => stop.region)
      const firstMain = regions.indexOf('main')
      const lastMain = regions.lastIndexOf('main')
      // the page's own controls: the back link, or the back button, then the link of the
      // list to check, then the controls of each item, and nothing more
      expect(
        stops.filter((stop) => stop.region === 'main').map((s) => s.name),
        where,
      ).toEqual([
        'Back: Anna Smith',
        'Describe your room: Greetings',
        'Add comment: Cats',
        'Add comment: Dogs',
        'Mark correct: Describe your room',
        'Mark not correct: Describe your room',
        'Add comment: Describe your room',
      ])
      expect(firstMain, where).toBeGreaterThan(0)
      // the frame's controls first; the rail (wide) too; the tab bar (narrow) last
      expect(
        regions.slice(0, firstMain).every((r) => r !== 'main'),
        where,
      ).toBe(true)
      const after = regions.slice(lastMain + 1)
      if (wide) {
        expect(after, where).toEqual([])
      } else {
        expect(after.length, where).toBeGreaterThan(0)
        expect(
          after.every((r) => r === 'nav'),
          where,
        ).toBe(true)
        expect(regions.slice(0, firstMain).includes('nav'), where).toBe(false)
      }

      // 200% zoom halves the window: 640 x 450 CSS px from 1280 x 900, 400 x 450 from 800
      // (both below 64rem, so the back control is the title bar's button); nothing scrolls
      // sideways
      const zoomed = wide ? 640 : 400
      await page.setViewportSize({ width: zoomed, height: 450 })
      await settle(page)
      await expectFits(page, 'results page at 200%')
      await page.goto(studentUrl(seed))
      await expect(
        page.getByRole('table', { name: en.lessonAccess.tableLabel }),
      ).toBeVisible()
      await expectFits(page, 'lessons page at 200%')
    })
  }

  test('[web-course-students/R5-S14] "Try again" of the results page is reached and pressed by keyboard', async ({
    page,
    playwright,
    baseURL,
    browserName,
    isMobile,
  }: Fixtures & { browserName: string; isMobile: boolean }) => {
    test.skip(
      browserName === 'webkit' && isMobile,
      'Mobile WebKit emulation moves no focus with the Tab key',
    )
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
      ...ANNA,
    })
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    // the first read of the answers fails; the retry reaches the real backend
    let failures = 1
    await page.route(`**${answersPath(seed)}`, async (route) => {
      if (failures-- > 0) {
        await route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR' } })
      } else {
        await route.continue()
      }
    })
    await page.goto(resultsUrl(seed))
    const retry = page.getByRole('button', { name: en.ui.tryAgain })
    await expect(retry).toBeVisible()
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    for (let step = 0; step < 30; step++) {
      if (await retry.evaluate((node) => node === document.activeElement)) break
      await page.keyboard.press(tab)
    }
    await expect(retry).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Dogs',
    ])
    await expect(h1(page)).toBeFocused()
  })
})

test.describe('R6 the result of each item', () => {
  test('[web-course-students/R6-S1] A wrong and a correct gap-fill item', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
      ...ANNA,
      targetLanguage: null,
    })
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openResults(page, seed)

    const catsSection = itemOf(page, 'Cats')
    await expect(catsSection).toBeVisible()
    await expectCats(catsSection)
    // the result line follows the h2, with its icon and word in the tone's text colour
    const line = catsSection.locator('p').first()
    await expect(line).toHaveText('Not correct')
    await expect(line.locator('svg')).toHaveCount(1)
    await expect(line).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-danger-text'),
    )
    const rows = catsSection
      .getByRole('list', { name: 'Result per gap' })
      .getByRole('listitem')
    // the hidden word and the sent answer of each row; the right-answer line has the answers
    await expect(rows.nth(0).locator('span').first()).toBeVisible()
    await expect(rows.nth(1).locator('p')).toHaveText(
      /^Right answer: mat or rug$/,
    )
    // the sentence around the gaps is not shown
    await expect(page.locator('main')).not.toContainText('Sentence with')

    const dogsSection = itemOf(page, 'Dogs')
    await expect(dogsSection.getByRole('heading', { level: 2 })).toHaveText(
      'Dogs',
    )
    const dogsLine = dogsSection.locator('p').first()
    await expect(dogsLine).toHaveText('Correct')
    await expect(dogsLine.locator('svg')).toHaveCount(1)
    await expect(dogsLine).toHaveCSS(
      'color',
      await tokenOf(page, 'color', '--color-success-text'),
    )
    const dogRows = dogsSection
      .getByRole('list', { name: 'Result per gap' })
      .getByRole('listitem')
    await expect(dogRows).toHaveCount(1)
    await expect(dogRows.first()).toContainText('Gap 1')
    await expect(dogRows.first()).toContainText('dog')
    await expect(dogsSection).not.toContainText('Right answer')

    // no form and no input; neither item has a verdict button, and the only button under
    // each is "Add comment"
    await expect(
      page.locator('main form, main input, main textarea'),
    ).toHaveCount(0)
    await expect(catsSection.getByRole('button')).toHaveText(['Add comment'])
    await expect(dogsSection.getByRole('button')).toHaveText(['Add comment'])
    await expect(page.locator('main button')).toHaveCount(2)
  })

  test('[web-course-students/R6-S2] A type with no AnswerResult shows the heading and the result line only', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lesson = lessonOf('Greetings', [cats])
    const seed = await seedStudent(page, playwright, baseURL, [lesson], ANNA)
    await putAnswer(page, seed, 0, seed.lessons[0].itemIds[0], ['kitty', 'dog'])
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    // the `video` item is registered with no AnswerResult; the answers request is served by
    // `page.route` with the real gap-fill entry kept next to it
    await answersRoute(page, seed, async (route) => {
      const real = (await (await route.fetch()).json()) as unknown[]
      await route.fulfill(
        entries(
          unchecked('v1', 'video', 'Describe your room', {
            answer: 'A small room with a green door.',
          }),
          ...real,
        ),
      )
    })
    await openResults(page, seed)

    const free = itemOf(page, 'Describe your room')
    await expect(free).toBeVisible()
    await expect(free.getByRole('heading', { level: 2 })).toHaveText(
      'Describe your room',
    )
    await expect(free.locator('p')).toHaveText(['Waiting for the teacher'])
    // nothing else but the controls of R7 and R8: no answer text, no "cannot be shown"
    // line, no other control, no list
    await expect(free.getByRole('button')).toHaveText([
      'Mark correct',
      'Mark not correct',
      'Add comment',
    ])
    await expect(free).toHaveText(
      /^Describe your room\s*Waiting for the teacher\s*Mark correct\s*Mark not correct\s*Add comment$/,
    )
    await expect(
      free.locator('input, textarea, a, ul, ol, li, form'),
    ).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText('green door')
    // the neighbouring gap-fill item is as in R6-S1
    await expectCats(itemOf(page, 'Cats'))
  })

  test('[web-course-students/R6-S3] The list is flat, in the backend order, with answered items only', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lesson: SeedLesson = {
      title: 'Greetings',
      open: true,
      parts: [
        {
          title: 'Warm-up',
          items: [gapFill('A', ['a']), gapFill('B', ['b'])],
        },
        {
          title: 'Practice',
          items: [gapFill('C', ['c']), gapFill('D', ['d'])],
        },
      ],
    }
    const seed = await seedStudent(page, playwright, baseURL, [lesson], ANNA)
    const ids = seed.lessons[0].itemIds
    // answered: A, C and D (not B), in an order of their own
    await putAnswer(page, seed, 0, ids[3], ['d'])
    await putAnswer(page, seed, 0, ids[0], ['x'])
    await putAnswer(page, seed, 0, ids[2], ['c'])
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openResults(page, seed)

    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'A',
      'C',
      'D',
    ])
    await expect(page.locator('body')).not.toContainText('Warm-up')
    await expect(page.locator('body')).not.toContainText('Practice')
    // the headings of the page are the h1 and these h2 only, no level skipped
    const levels = await page
      .getByRole('heading')
      .evaluateAll((nodes) =>
        nodes.map((node) => `${node.tagName} ${node.textContent}`),
      )
    expect(levels).toEqual([
      'H1 Results: Greetings',
      'H2 To check',
      'H2 A',
      'H2 C',
      'H2 D',
    ])
  })

  test('[web-course-students/R6-S5] The item is shown as it was answered, not as it is now', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lesson = lessonOf('Greetings', [gapFill('Cats', ['cat', 'kitty'])])
    const seed = await seedStudent(page, playwright, baseURL, [lesson], ANNA)
    // a wrong answer, which would be right for the edited item
    await putAnswer(page, seed, 0, seed.lessons[0].itemIds[0], ['dog'])

    // the teacher edits the item: the title "Dogs" and the gap ("dog")
    const teacher = await loginContext(
      playwright,
      baseURL,
      seed.teacher.email,
      seed.teacher.password,
    )
    const partsPath = `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/parts`
    const parts = (await (await teacher.get(partsPath)).json()) as {
      id: string
    }[]
    const itemPath = `${partsPath}/${parts[0].id}/items/${seed.lessons[0].itemIds[0]}`
    const listed = (await (
      await teacher.get(`${partsPath}/${parts[0].id}/items`)
    ).json()) as { id: string; version: number }[]
    const current = listed.find(
      (item) => item.id === seed.lessons[0].itemIds[0],
    )!
    const edited = await teacher.patch(itemPath, {
      headers: await csrfHeaders(teacher),
      data: {
        version: current.version,
        title: 'Dogs',
        payload: gapFill('Dogs', ['dog']).payload,
      },
    })
    expect(edited.status(), await edited.text()).toBe(200)
    await teacher.dispose()

    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openResults(page, seed)

    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
    ])
    const section = itemOf(page, 'Cats')
    const rows = section.getByRole('list', { name: 'Result per gap' })
    await expect(rows.getByRole('listitem')).toHaveCount(1)
    await expect(rows).toContainText('dog')
    await expect(rows).toContainText(/Right answer: cat or kitty/)
    // the result is the one it was marked with, and nothing tells that the item changed
    await expect(section.locator('p').first()).toHaveText('Not correct')
    await expect(page.locator('main')).not.toContainText('Dogs')
    await expect(page.locator('main')).not.toContainText(/changed|edited/i)
  })

  test('[web-course-students/R6-S9] The results read in Russian', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lesson = lessonOf('Лес и поле', [
      gapFill('Лес', ['ёлка'], ['ёж']),
      freeText('Опишите комнату', 'Опишите свою комнату.'),
    ])
    const seed = await seedStudent(page, playwright, baseURL, [lesson], {
      studentName: 'Анна Иванова',
      courseTitle: 'Литература 9 класс',
      instructionLanguage: 'ru',
    })
    const ids = seed.lessons[0].itemIds
    await putAnswer(page, seed, 0, ids[0], ['ёлка', 'уж'])
    const sent = await page.request.put(
      `/api/student/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/items/${ids[1]}/answer`,
      {
        headers: await csrfHeaders(page.request),
        data: { answer: 'Зелёная дверь' },
      },
    )
    expect(sent.status(), 'answering the free-text item').toBe(200)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await chooseLanguage(page, 'ru')
    await openResults(page, seed, 0, ru)

    await expect(h1(page)).toHaveText('Результаты: Лес и поле')
    await expect(
      page.getByRole('link', { name: 'Назад: Анна Иванова' }),
    ).toBeVisible()
    const forest = itemOf(page, 'Лес')
    await expect(forest.locator('p').first()).toHaveText('Неверно')
    const rows = forest
      .getByRole('list', { name: 'Результат по пропускам' })
      .getByRole('listitem')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('Пропуск 1')
    await expect(rows.nth(0)).toContainText('ёлка')
    await expect(rows.nth(1)).toContainText('Пропуск 2')
    await expect(rows.nth(1)).toContainText('Неверно')
    await expect(rows.nth(1).locator('p')).toHaveText('Правильный ответ: ёж')
    const room = itemOf(page, 'Опишите комнату')
    await expect(room.locator('p')).toHaveText(['Ждёт проверки учителем'])
    const sentText = room.getByRole('group', { name: 'Отправленный ответ' })
    await expect(sentText).toHaveText('Отправленный ответЗелёная дверь')
    // no English word on the page
    expect(await page.locator('main').innerText()).not.toMatch(/[A-Za-z]/)
  })

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-course-students/R6-S10] Many gaps and long answers fit a phone in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      const copy = lang === 'ru' ? ru : en
      const [titleLetter, sentLetter, rightLetter] =
        lang === 'ru' ? ['Ж', 'Ш', 'Щ'] : ['W', 'S', 'R']
      const gaps = Array.from({ length: 25 }, () => [rightLetter.repeat(40)])
      const title = titleLetter.repeat(60)
      const lesson = lessonOf('Greetings', [gapFill(title, ...gaps)])
      const seed = await seedStudent(page, playwright, baseURL, [lesson], ANNA)
      await putAnswer(
        page,
        seed,
        0,
        seed.lessons[0].itemIds[0],
        gaps.map(() => sentLetter.repeat(40)),
      )
      await asTeacher(page, seed)
      await page.setViewportSize({ width: 360, height: 640 })
      if (lang === 'ru') {
        await page.goto(studentUrl(seed))
        await chooseLanguage(page, 'ru')
      }
      await openResults(page, seed, 0, copy)

      const heading = page.getByRole('heading', { level: 2, name: title })
      await expect(heading).toBeVisible()
      const rows = page
        .getByRole('list', { name: copy.items.gapFill.result.perGap })
        .getByRole('listitem')
      await expect(rows).toHaveCount(25)
      await expectNoSideScroll(page, `results page in ${lang}`)

      // every long text wraps whole inside the window
      const texts = [
        heading,
        ...(await rows.locator('[lang]').all()),
      ] as Locator[]
      expect(texts.length).toBeGreaterThan(25)
      for (const [index, text] of texts.entries()) {
        const fits = await text.evaluate((node) => {
          const box = node.getBoundingClientRect()
          return {
            inside: box.left >= 0 && box.right <= window.innerWidth,
            whole: node.scrollWidth <= node.clientWidth,
            letters: node.textContent?.length ?? 0,
          }
        })
        expect(fits.inside, `text ${index} inside 360`).toBe(true)
        expect(fits.whole, `text ${index} not clipped`).toBe(true)
        expect(fits.letters, `text ${index} not truncated`).toBeGreaterThan(0)
      }
      await expect(rows.first().locator('[lang]').first()).toHaveText(
        sentLetter.repeat(40),
      )
      await expect(rows.first().locator('p [lang]')).toHaveText(
        rightLetter.repeat(40),
      )

      // the last row is not hidden by the fixed tab bar
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await page
        .locator('main')
        .evaluate((node) => node.scrollTo(0, node.scrollHeight))
      await settle(page)
      const last = rows.last()
      await expect.poll(() => notHidden(last)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: copy.rail.label })
        .boundingBox())!
      const lastBox = (await last.boundingBox())!
      expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(bar.y + 1)
    })
  }
})

// ---- the page.route group and the mixed scenarios (slice 3.4) ----

const problemBody = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ status, code }),
})

// An answered entry of the answers endpoint, as the backend sends it (gap-fill "Cats" by
// default); `extra` replaces fields of the entry.
const catsPayload = cats.payload
function entryOf(
  itemId: string,
  type: string,
  title: string | null,
  extra: Record<string, unknown> = {},
) {
  return {
    itemId,
    result: 'wrong',
    answer: ['kitty', 'dog'],
    marks: ['correct', 'wrong'],
    acceptedAnswers: [
      ['cat', 'kitty'],
      ['mat', 'rug'],
    ],
    item: { type, title, payload: catsPayload },
    ...extra,
  }
}
const catsEntry = (extra: Record<string, unknown> = {}) =>
  entryOf('i1', 'gap-fill', 'Cats', extra)
const dogsEntry = () =>
  entryOf('i2', 'gap-fill', 'Dogs', {
    result: 'correct',
    answer: ['dog'],
    marks: ['correct'],
    acceptedAnswers: [['dog']],
    item: { type: 'gap-fill', title: 'Dogs', payload: dogs.payload },
  })
const unchecked = (
  itemId: string,
  type: string,
  title: string | null,
  extra: Record<string, unknown> = {},
) =>
  entryOf(itemId, type, title, {
    result: 'unchecked',
    answer: 'A text',
    marks: null,
    acceptedAnswers: null,
    item: { type, title, payload: {} },
    ...extra,
  })

function answersRoute(
  page: Page,
  seed: Seeded,
  respond: (route: Route, call: number) => Promise<void> | void,
  index = 0,
) {
  let call = 0
  return page.route(`**${answersPath(seed, index)}`, (route) =>
    respond(route, call++),
  )
}

const entries = (...list: unknown[]) => ({ json: list })

// Where the focus is: its tag and text, to compare before and after something moves it.
const focusOf = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement
    return `${el?.tagName}:${el?.textContent?.slice(0, 40)}`
  })

const main = (page: Page) => page.locator('main')

test.describe('R5 the page.route and mixed scenarios', () => {
  for (const how of ['link', 'pasted', 'list held'] as const) {
    test(`[web-course-students/R5-S5] The answers are loading: the title and back link show, and the items arrive without moving focus (${how})`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      const seed = await seedStudent(
        page,
        playwright,
        baseURL,
        [GREETINGS],
        ANNA,
      )
      await answerGreetings(page, seed)
      await asTeacher(page, seed)
      await page.setViewportSize({ width: 1280, height: 800 })
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      // the third run holds the list to check alone, from the link
      const holdRequest = async (route: Route) => {
        await held
        await route.continue()
      }
      if (how === 'list held') {
        await page.route(`**${uncheckedPath(seed)}`, holdRequest)
      } else {
        await answersRoute(page, seed, holdRequest)
      }
      const fromLink = how !== 'pasted'
      if (fromLink) await page.goto(studentUrl(seed))
      // with the list alone held, the other two have answered before the page is checked
      const answered =
        how === 'list held'
          ? [answersPath(seed), coursePath(seed)].map((path) =>
              page.waitForResponse(
                (response) => new URL(response.url()).pathname === path,
              ),
            )
          : []
      if (fromLink) {
        await page.getByRole('link', { name: 'Results: Greetings' }).click()
      } else {
        await page.goto(resultsUrl(seed))
      }
      await expect(page).toHaveURL(resultsUrl(seed))
      for (const response of await Promise.all(answered))
        await response.finished()
      await settle(page)
      await expect(h1(page)).toHaveText(
        fromLink ? 'Results: Greetings' : 'Results',
        { useInnerText: true },
      )
      await expect(
        page.getByRole('link', {
          name: fromLink ? 'Back: Anna Smith' : 'Back: Lessons',
        }),
      ).toBeVisible()
      await expect(main(page).getByText(en.ui.loading)).toBeVisible()
      await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
      await expect(main(page).getByText(en.lessonResults.empty)).toHaveCount(0)
      await expect(main(page).getByRole('alert')).toHaveCount(0)

      const focusBefore = await focusOf(page)
      const title = await h1(page).innerText()
      release()
      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        'To check',
        'Cats',
        'Dogs',
      ])
      await expect(h1(page)).toHaveText(title, { useInnerText: true })
      await expect(main(page).getByText(en.ui.loading)).toHaveCount(0)
      expect(await focusOf(page), 'no focus moves').toBe(focusBefore)
    })
  }

  test('[web-course-students/R5-S6] The load error and "Try again": a retry that works, one that fails again and one answered 404', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    const retry = page.getByRole('button', { name: en.ui.tryAgain })

    for (const run of ['works', 'fails', 'notFound'] as const) {
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      const calls: number[] = []
      await page.unroute(`**${answersPath(seed)}`)
      await answersRoute(page, seed, async (route, call) => {
        calls.push(call)
        if (call === 0) {
          await route.fulfill(problemBody(500, 'INTERNAL_ERROR'))
          return
        }
        await held
        if (run === 'works') await route.fulfill(entries(catsEntry()))
        else if (run === 'fails')
          await route.fulfill(problemBody(500, 'INTERNAL_ERROR'))
        else await route.fulfill(problemBody(404, 'NOT_FOUND'))
      })
      await openResults(page, seed)
      await expect(h1(page)).toHaveText('Results: Greetings')
      await expect(
        page.getByRole('link', { name: 'Back: Anna Smith' }),
      ).toBeVisible()
      await expect(main(page).getByRole('alert')).toHaveText(
        en.lessonResults.loadFailed,
      )
      await expect(retry).toBeVisible()
      await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
      // a secondary button of its own, not inside the alert
      await expect(
        main(page).getByRole('alert').getByRole('button'),
      ).toHaveCount(0)

      await retry.focus()
      await page.keyboard.press('Enter')
      await expect(retry).toHaveAttribute('aria-disabled', 'true')
      expect(
        await retry.evaluate((node) => (node as HTMLButtonElement).disabled),
      ).toBe(false)
      await expect(retry).toBeFocused()
      // a second press while the retry is pending sends nothing
      await page.keyboard.press('Enter')
      expect(calls).toEqual([0, 1])
      release()

      if (run === 'works') {
        await expect(page.getByRole('heading', { level: 2 })).toHaveText([
          'To check',
          'Cats',
        ])
        await expect(h1(page)).toBeFocused()
        await expect(main(page).getByRole('alert')).toHaveCount(0)
      } else if (run === 'fails') {
        await expect(retry).not.toHaveAttribute('aria-disabled', 'true')
        await expect(main(page).getByRole('alert')).toHaveText(
          en.lessonResults.loadFailed,
        )
        await expect(retry).toBeFocused()
        await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
      } else {
        await expect(main(page).getByRole('alert')).toHaveText(
          en.lessonResults.notFound,
        )
        await expect(
          page.getByRole('link', { name: en.lessonAccess.toCourse }),
        ).toHaveAttribute('href', `/teacher/courses/${seed.courseId}`)
        await expect(h1(page)).toHaveText('Results')
        await expect(h1(page)).toBeFocused()
        await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
      }
    }
  })

  test('[web-course-students/R5-S7] Unassigned after the page was opened: the not-found state, the h1 "Results", focus on the h1', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(studentUrl(seed))
    const link = page.getByRole('link', { name: 'Results: Greetings' })
    await expect(link).toBeVisible()
    const removed = await page.request.delete(
      `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}`,
      { headers: await csrfHeaders(page.request) },
    )
    expect(removed.status(), 'unassigning the student').toBe(204)
    await link.click()
    await expectNotFound(page, seed, true)
  })

  test('[web-course-students/R5-S7] A deleted lesson: the not-found state, the h1 "Results", focus on the h1', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(studentUrl(seed))
    const link = page.getByRole('link', { name: 'Results: Greetings' })
    await expect(link).toBeVisible()
    const removed = await page.request.delete(
      `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}`,
      { headers: await csrfHeaders(page.request) },
    )
    expect(removed.status(), 'deleting the lesson').toBe(204)
    await link.click()
    await expectNotFound(page, seed, true)
  })

  test('[web-course-students/R5-S7] Unassigned, at 360 CSS px from the link: the parent line "Lessons" and the back button "Back: Lessons"', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto(studentUrl(seed))
    const link = page.getByRole('link', { name: 'Results: Greetings' })
    await expect(link).toBeVisible()
    const removed = await page.request.delete(
      `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}`,
      { headers: await csrfHeaders(page.request) },
    )
    expect(removed.status(), 'unassigning the student').toBe(204)
    await link.click()
    await expect(main(page).getByRole('alert')).toHaveText(
      en.lessonResults.notFound,
    )
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
    await expect(main(page).getByText(en.lessonResults.empty)).toHaveCount(0)
    await expect(h1(page)).toHaveText(/^Results$/)
    await expect(h1(page)).toBeFocused()
    await expect(h1(page).locator('xpath=preceding-sibling::p')).toHaveText(
      en.lessonAccess.titleFallback,
    )
    await expect(
      page.getByRole('button', {
        name: en.lessonResults.backFallback,
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: en.lessonResults.backFallback }),
    ).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('Anna Smith')
  })

  test("[web-course-students/R5-S7] Another teacher's address, a malformed lesson id and a failing course read: the same not-found state", async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await answerGreetings(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })

    // teacher B owns neither the course nor the student
    await page.context().clearCookies()
    await createTeacherAndLoginInUi(page, playwright, baseURL, 'Bob')
    await page.goto(resultsUrl(seed))
    await expectNotFound(page, seed, false)
    for (const secret of ['Greetings', 'Anna Smith', 'English B1', 'Cats']) {
      await expect(page.locator('body')).not.toContainText(secret)
    }

    // the malformed lesson id, as teacher A
    await asTeacher(page, seed)
    await page.goto(`${studentUrl(seed)}/lessons/not-a-uuid`)
    await expectNotFound(page, seed, false)

    // the fifth run: the answers answer 200 with an item, the course read answers 404
    await page.route(`**${coursePath(seed)}`, (route) =>
      route.fulfill(problemBody(404, 'NOT_FOUND')),
    )
    await answersRoute(page, seed, (route) =>
      route.fulfill(entries(catsEntry())),
    )
    await page.goto(resultsUrl(seed))
    await expectNotFound(page, seed, false)
  })

  for (const second of [false, true]) {
    test(`[web-course-students/R5-S10] A 401 ${second ? 'on "Try again"' : 'on the first load'} ends the session: the login page`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      const seed = await seedStudent(
        page,
        playwright,
        baseURL,
        [GREETINGS],
        ANNA,
      )
      await asTeacher(page, seed)
      await page.setViewportSize({ width: 1280, height: 800 })
      // On the first load the 401 waits until openResults has checked the address: answered
      // earlier, it sends the app to /login first.
      let answer: () => void = () => undefined
      const addressChecked = new Promise<void>((resolve) => {
        answer = resolve
      })
      await answersRoute(page, seed, async (route, call) => {
        if (!second) await addressChecked
        await route.fulfill(
          second && call === 0
            ? problemBody(500, 'INTERNAL_ERROR')
            : problemBody(401, 'UNAUTHORIZED'),
        )
      })
      await openResults(page, seed).finally(answer)
      if (second) {
        await page.getByRole('button', { name: en.ui.tryAgain }).click()
      }
      await expect(page).toHaveURL(/\/login/)
      await expect(h1(page)).toHaveText(en.login.title)
      await expect(page.getByText(en.login.sessionEnded)).toBeVisible()
      await expect(page.getByText('Results: Greetings')).toHaveCount(0)
    })
  }
})

// The not-found state of R5-S7: the alert, the link to the course, nothing else of the page.
async function expectNotFound(page: Page, seed: Seeded, fromLink: boolean) {
  await expect(main(page).getByRole('alert')).toHaveText(
    en.lessonResults.notFound,
  )
  await expect(
    page.getByRole('link', { name: en.lessonAccess.toCourse }),
  ).toHaveAttribute('href', `/teacher/courses/${seed.courseId}`)
  await expect(h1(page)).toHaveText(/^Results$/)
  // no student's name, also to the teacher who came from the link
  await expect(
    page.getByRole('link', {
      name: en.lessonResults.backFallback,
      exact: true,
    }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0)
  await expect(main(page).getByText(en.lessonResults.empty)).toHaveCount(0)
  if (fromLink) await expect(h1(page)).toBeFocused()
  else await expect(h1(page)).not.toBeFocused()
}

test.describe('R5 Russian and the phone', () => {
  // A pasted address: no history state of an earlier visit to the same address.
  const pasteResults = async (page: Page, seed: Seeded, index = 0) => {
    await page.goto(studentUrl(seed))
    await page.goto(resultsUrl(seed, index))
  }
  const ruGap = (title: string) => gapFill(title, ['кот', 'котёнок'])

  test('[web-course-students/R5-S12] The link and the page read in Russian: the link, the titles, the states, no English', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lessons = [
      lessonOf('Приветствия', [ruGap('Коты')]),
      lessonOf('Прощания', [ruGap('Псы')]),
    ]
    const seed = await seedStudent(page, playwright, baseURL, lessons, {
      studentName: 'Анна Иванова',
      courseTitle: 'Английский B1',
      instructionLanguage: 'ru',
    })
    await putAnswer(page, seed, 0, seed.lessons[0].itemIds[0], ['мышь'])
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(studentUrl(seed))
    await chooseLanguage(page, 'ru')

    const link = page.getByRole('link', { name: 'Результаты: Приветствия' })
    await expect(link).toHaveText('Результаты')
    await link.click()
    await expect(h1(page)).toHaveText('Результаты: Приветствия')
    await expect(
      page.getByRole('link', { name: 'Назад: Анна Иванова' }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'На проверку',
      'Коты',
    ])
    await expect(itemOf(page, 'Коты').locator('p').first()).toHaveText(
      'Неверно',
    )
    expect(await main(page).innerText()).not.toMatch(/[A-Za-z]/)

    // the same page by a pasted address
    await pasteResults(page, seed)
    await expect(h1(page)).toHaveText('Результаты', { useInnerText: true })
    await expect(page.getByRole('link', { name: 'Назад: Уроки' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'На проверку',
      'Коты',
    ])
    expect(await main(page).innerText()).not.toMatch(/[A-Za-z]/)

    // loading
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await answersRoute(page, seed, async (route) => {
      await held
      await route.continue()
    })
    await pasteResults(page, seed)
    await expect(main(page).getByText('Загрузка…')).toBeVisible()
    expect(await page.locator('body').innerText()).not.toMatch(/Loading/)
    release()
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(2)
    await page.unroute(`**${answersPath(seed)}`)

    // the load error
    await answersRoute(page, seed, (route) =>
      route.fulfill(problemBody(500, 'INTERNAL_ERROR')),
    )
    await pasteResults(page, seed)
    await expect(main(page).getByRole('alert')).toHaveText(
      'Не удалось загрузить результаты.',
    )
    await expect(
      page.getByRole('button', { name: 'Повторить попытку' }),
    ).toBeVisible()
    expect(await main(page).innerText()).not.toMatch(/[A-Za-z]/)
    await page.unroute(`**${answersPath(seed)}`)

    // not found
    await answersRoute(page, seed, (route) =>
      route.fulfill(problemBody(404, 'NOT_FOUND')),
    )
    await pasteResults(page, seed)
    await expect(main(page).getByRole('alert')).toHaveText(
      'Эти результаты недоступны. Возможно, ученик откреплён или урок удалён.',
    )
    await expect(page.getByRole('link', { name: 'К курсу' })).toHaveAttribute(
      'href',
      `/teacher/courses/${seed.courseId}`,
    )
    await expect(h1(page)).toHaveText('Результаты', { useInnerText: true })
    expect(await main(page).innerText()).not.toMatch(/[A-Za-z]/)
    await page.unroute(`**${answersPath(seed)}`)

    // a lesson without answers
    await pasteResults(page, seed, 1)
    await expect(main(page).getByText('Ответов пока нет.')).toBeVisible()
    expect(await main(page).innerText()).not.toMatch(/[A-Za-z]/)

    // the student's page too (the page with the link)
    await page.goto(studentUrl(seed))
    await expect(
      page.getByRole('link', { name: 'Результаты: Прощания' }),
    ).toBeVisible()
    expect(await main(page).innerText(), 'the student page').not.toMatch(
      /[A-Za-z]/,
    )
  })

  const LONG_NAME = 'Щ'.repeat(60)
  const LONG_TITLES = ['Ю'.repeat(60), 'Э'.repeat(60)]

  for (const lang of ['en', 'ru'] as const) {
    test(`[web-course-students/R5-S13] The results page fits a phone in ${lang}: the data, loading, empty, load-error and not-found states`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      const copy = lang === 'ru' ? ru : en
      const lessons = [
        lessonOf(LONG_TITLES[0], [gapFill('Cats', ['кошка'])]),
        lessonOf(LONG_TITLES[1], [gapFill('Dogs', ['пёс'])]),
      ]
      const seed = await seedStudent(page, playwright, baseURL, lessons, {
        studentName: LONG_NAME,
      })
      await putAnswer(page, seed, 0, seed.lessons[0].itemIds[0], [
        'Ш'.repeat(40),
      ])
      await asTeacher(page, seed)
      await page.setViewportSize({ width: 360, height: 640 })
      await page.goto(studentUrl(seed))
      if (lang === 'ru') await chooseLanguage(page, 'ru')
      await expectNoSideScroll(page, 'the lessons page')

      const open = async (index: number) => {
        await page.goto(studentUrl(seed))
        await page
          .getByRole('link', {
            name: copy.lessonResults.actionFor.replace(
              '{{title}}',
              LONG_TITLES[index],
            ),
          })
          .click()
        await expect(page).toHaveURL(resultsUrl(seed, index))
      }
      // the title bar and the title, whole, in their accessible names
      const expectTitles = async (index: number) => {
        const title = copy.lessonResults.title.replace(
          '{{lesson}}',
          LONG_TITLES[index],
        )
        await expect(h1(page)).toHaveText(title, { useInnerText: true })
        await expect(
          page.getByRole('heading', { level: 1, name: title, exact: true }),
        ).toBeVisible()
        await expect(
          page.getByRole('button', {
            name: copy.lessonResults.back.replace('{{name}}', LONG_NAME),
            exact: true,
          }),
        ).toBeVisible()
        await expect(page.getByText(LONG_NAME, { exact: true })).toBeVisible()
        await expect(
          page.getByRole('link', { name: /^(Back|Назад)/ }),
        ).toHaveCount(0)
      }

      // the data state, with the last block clear of the tab bar
      await open(0)
      await expectTitles(0)
      const rows = page
        .getByRole('list', { name: copy.items.gapFill.result.perGap })
        .getByRole('listitem')
      await expect(rows).toHaveCount(1)
      await expect(rows.first().locator('[lang]').first()).toHaveText(
        'Ш'.repeat(40),
      )
      await expectFits(page, 'the data state')
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await main(page).evaluate((node) => node.scrollTo(0, node.scrollHeight))
      await settle(page)
      const last = rows.last()
      await expect.poll(() => notHidden(last)).toBe(true)
      const bar = (await page
        .getByRole('navigation', { name: copy.rail.label })
        .boundingBox())!
      const lastBox = (await last.boundingBox())!
      expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(bar.y + 1)

      // loading, then the empty state (the second lesson has no answers)
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      await answersRoute(
        page,
        seed,
        async (route) => {
          await held
          await route.continue()
        },
        1,
      )
      await open(1)
      await expect(main(page).getByText(copy.ui.loading)).toBeVisible()
      await expectTitles(1)
      await expectFits(page, 'loading')
      release()
      await expect(main(page).getByText(copy.lessonResults.empty)).toBeVisible()
      await expectFits(page, 'empty')
      await page.unroute(`**${answersPath(seed, 1)}`)

      // the load error
      await answersRoute(
        page,
        seed,
        (route) => route.fulfill(problemBody(500, 'INTERNAL_ERROR')),
        1,
      )
      await open(1)
      await expect(main(page).getByRole('alert')).toHaveText(
        copy.lessonResults.loadFailed,
      )
      await expectTitles(1)
      await expectFits(page, 'load error')
      await page.unroute(`**${answersPath(seed, 1)}`)

      // not found: the h1 reads "Results" whatever the state holds
      await answersRoute(
        page,
        seed,
        (route) => route.fulfill(problemBody(404, 'NOT_FOUND')),
        1,
      )
      await open(1)
      await expect(main(page).getByRole('alert')).toHaveText(
        copy.lessonResults.notFound,
      )
      await expect(h1(page)).toHaveText(copy.lessonResults.titleFallback, {
        useInnerText: true,
      })
      await expectFits(page, 'not found')
    })
  }
})

test.describe('R6 the data cases and the content language', () => {
  for (const lang of ['en', 'ru'] as const) {
    test(`[web-course-students/R6-S4] An item with no title takes the type's catalogue name in ${lang}`, async ({
      page,
      playwright,
      baseURL,
    }: Fixtures) => {
      const copy = lang === 'ru' ? ru : en
      const seed = await seedStudent(
        page,
        playwright,
        baseURL,
        [GREETINGS],
        ANNA,
      )
      await asTeacher(page, seed)
      await page.setViewportSize({ width: 1280, height: 800 })
      await answersRoute(page, seed, (route) =>
        route.fulfill(
          entries(
            unchecked('a', 'video', null),
            unchecked('b', 'free-text', ''),
            unchecked('c', 'x-unknown', null),
            unchecked('d', 'free-text', 'Describe your room'),
          ),
        ),
      )
      if (lang === 'ru') {
        await page.goto(studentUrl(seed))
        await chooseLanguage(page, 'ru')
      }
      await openResults(page, seed, 0, copy)
      const names =
        lang === 'ru'
          ? ['Видео', 'Письменный ответ', 'Другой элемент']
          : ['Video', 'Written answer', 'Other item']
      const headings = page.getByRole('heading', { level: 2 })
      await expect(headings).toHaveText([
        copy.lessonResults.review.toCheck.title,
        ...names,
        'Describe your room',
      ])
      for (const text of await headings.allInnerTexts()) {
        expect(text.trim(), 'no heading is empty').not.toBe('')
      }
      for (const name of [...names, 'Describe your room']) {
        const section = itemOf(page, name)
        // the result line only: no rows, no list
        await expect(section.locator('p')).toHaveText([
          copy.studentLesson.result.unchecked,
        ])
        await expect(section.getByRole('list')).toHaveCount(0)
      }
      // a written answer shows the label and the box with its text; the others show none
      for (const name of [
        lang === 'ru' ? 'Письменный ответ' : 'Written answer',
        'Describe your room',
      ]) {
        const group = itemOf(page, name).getByRole('group', {
          name: copy.items.freeText.result.sent,
        })
        await expect(group).toHaveText(
          `${copy.items.freeText.result.sent}A text`,
        )
      }
      await expect(page.getByRole('group')).toHaveCount(2)
    })
  }

  test('[web-course-students/R6-S6] The comment and the other fields of the entry are not shown', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await answersRoute(page, seed, (route) =>
      route.fulfill(
        entries(
          catsEntry({
            comment: 'Check the spelling',
            commentedAt: '2026-12-01T10:00:00Z',
            checkedAt: '2026-12-02T11:30:00Z',
            itemChanged: true,
            previous: {
              result: 'correct',
              checkedAt: '2026-11-20T10:00:00Z',
              comment: 'Earlier note',
              commentedAt: '2026-11-21T10:00:00Z',
              answerSubmittedAt: '2026-11-19T10:00:00Z',
              // no part of `previous`: nothing else of it is drawn
              answer: ['oldanswerzz', 'prevgapzz'],
            },
          }),
        ),
      ),
    )
    await openResults(page, seed)
    await expectCats(itemOf(page, 'Cats'))
    // the comment is shown with its date (R8)
    const cats = itemOf(page, 'Cats')
    await expect(cats.getByText('Check the spelling')).toBeVisible()
    await expect(cats.getByText('Comment from December 1, 2026')).toBeVisible()
    // of `previous`, the earlier check (R14) and nothing else
    const earlier = cats.getByRole('group', {
      name: en.earlierCheck.title,
      exact: true,
    })
    await expect(earlier.locator('p')).toHaveText([
      'Earlier check',
      'For the answer sent November 19, 2026',
      'CorrectChecked on November 20, 2026',
      'Comment from November 21, 2026',
      'Earlier note',
    ])
    const text = await main(page).innerText()
    // outside the earlier check, no date but the comment's: the result line has no date
    // line, in any form
    const outside = text.replace(await earlier.innerText(), '')
    expect(outside).not.toContain('Earlier note')
    expect(outside.match(/2026|Dec/g)).toEqual(['Dec', '2026'])
    for (const hidden of [
      'oldanswerzz',
      'prevgapzz',
      'December 2',
      'Checked by your teacher',
      'Comment from your teacher',
    ]) {
      expect(text, hidden).not.toContain(hidden)
    }
    expect(text.toLowerCase()).not.toContain('changed')
    await expect(cats.locator('p').first()).toHaveText('Not correct')
    // `checkedAt` is set: the three verdict buttons (R7) and the comment's (R8), no more
    const items = page.locator('main section')
    await expect(items.getByRole('button')).toHaveText([
      'Mark correct',
      'Mark not correct',
      'Take back verdict',
      'Edit comment',
      'Remove comment',
    ])
    await expect(items.getByRole('textbox')).toHaveCount(0)
    await expect(items.getByRole('radio')).toHaveCount(0)
    await expect(items.locator('input, textarea, select')).toHaveCount(0)
  })

  test('[web-course-students/R6-S7] Malformed data keeps the heading and result line of an item and changes nothing else', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], ANNA)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await answersRoute(page, seed, (route) =>
      route.fulfill(
        entries(
          catsEntry(),
          entryOf('m1', 'gap-fill', 'Marks null', { marks: null }),
          entryOf('m2', 'gap-fill', 'Marks short', { marks: ['correct'] }),
          entryOf('m3', 'gap-fill', 'Answer odd', { answer: 'kitty' }),
          entryOf('m4', 'gap-fill', 'Answer numbers', { answer: [1, 2] }),
          dogsEntry(),
        ),
      ),
    )
    await openResults(page, seed)
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Marks null',
      'Marks short',
      'Answer odd',
      'Answer numbers',
      'Dogs',
    ])
    for (const title of [
      'Marks null',
      'Marks short',
      'Answer odd',
      'Answer numbers',
    ]) {
      const section = itemOf(page, title)
      await expect(section.locator('p')).toHaveText([
        en.studentLesson.result.wrong,
      ])
      await expect(section.getByRole('list')).toHaveCount(0)
      // and the comment's button (R8), nothing else
      await expect(section).toHaveText(
        new RegExp(
          `^${title}\\s*${en.studentLesson.result.wrong}\\s*Add comment$`,
        ),
      )
    }
    await expect(main(page).getByRole('alert')).toHaveCount(0)
    // the two normal items are shown as in R6-S1
    await expectCats(itemOf(page, 'Cats'))
    const dogsSection = itemOf(page, 'Dogs')
    await expect(dogsSection.locator('p').first()).toHaveText(
      en.studentLesson.result.correct,
    )
    await expect(
      dogsSection
        .getByRole('list', { name: en.items.gapFill.result.perGap })
        .getByRole('listitem'),
    ).toHaveCount(1)
    await expect(h1(page)).toHaveText('Results: Greetings')
    await expect(
      page.getByRole('link', { name: 'Back: Anna Smith' }),
    ).toBeVisible()
    expect(errors).toEqual([])
  })

  test('[web-course-students/R6-S8] The course language of the content: ru course in an en UI', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lesson = lessonOf('Лес и поле', [gapFill('Лес', ['ёлка'], ['ёж'])])
    const seed = await seedStudent(page, playwright, baseURL, [lesson], {
      ...ANNA,
      courseTitle: 'Литература 9 класс',
      instructionLanguage: 'ru',
      targetLanguage: null,
    })
    await putAnswer(page, seed, 0, seed.lessons[0].itemIds[0], ['ёлка', 'уж'])
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await openResults(page, seed)
    await expect(h1(page)).toHaveText('Results: Лес и поле')
    const rows = page
      .getByRole('list', { name: en.items.gapFill.result.perGap })
      .getByRole('listitem')
    await expect(rows).toHaveCount(2)
    // the sent answers and the right answers carry the course language
    await expect(rows.nth(0).locator('[lang]')).toHaveAttribute('lang', 'ru')
    await expect(rows.nth(1).locator('[lang]')).toHaveText(['уж', 'ёж'])
    for (const node of await rows.nth(1).locator('[lang]').all()) {
      await expect(node).toHaveAttribute('lang', 'ru')
    }
    await expect(main(page).locator('[lang="en"]')).toHaveCount(0)
    // the page's own text stays in the UI language
    await expect(rows.nth(1)).toContainText('Gap 2')
    await expect(rows.nth(1)).toContainText('Right answer:')
  })

  test('[web-course-students/R6-S8] The course language of the content: the target language of an en course in a ru UI', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const lesson = lessonOf('Greetings', [cats])
    const seed = await seedStudent(page, playwright, baseURL, [lesson], {
      ...ANNA,
      instructionLanguage: 'ru',
      targetLanguage: 'en',
    })
    await putAnswer(page, seed, 0, seed.lessons[0].itemIds[0], ['kitty', 'dog'])
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(studentUrl(seed))
    await chooseLanguage(page, 'ru')
    await openResults(page, seed, 0, ru)
    await expect(h1(page)).toHaveText('Результаты: Greetings')
    const rows = page
      .getByRole('list', { name: ru.items.gapFill.result.perGap })
      .getByRole('listitem')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1).locator('[lang]')).toHaveText([
      'dog',
      'mat or rug',
    ])
    for (const node of await rows.nth(1).locator('[lang]').all()) {
      await expect(node).toHaveAttribute('lang', 'en')
    }
    await expect(main(page).locator('[lang="ru"]')).toHaveCount(0)
    await expect(rows.nth(1)).toContainText('Пропуск 2')
    await expect(rows.nth(1)).toContainText('Правильный ответ:')
  })

  test('[web-course-students/R6-S8] A failing course read (500) shows the items in the UI language; a 404 shows the not-found state', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    const seed = await seedStudent(page, playwright, baseURL, [GREETINGS], {
      ...ANNA,
      instructionLanguage: 'ru',
    })
    await answerGreetings(page, seed)
    await asTeacher(page, seed)
    await page.setViewportSize({ width: 1280, height: 800 })

    // the third run: the course read answers 500
    await page.goto(studentUrl(seed))
    await page.route(`**${coursePath(seed)}`, (route) =>
      route.fulfill(problemBody(500, 'INTERNAL_ERROR')),
    )
    await page.getByRole('link', { name: 'Results: Greetings' }).click()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'To check',
      'Cats',
      'Dogs',
    ])
    await expectCats(itemOf(page, 'Cats'))
    await expect(main(page).getByRole('alert')).toHaveCount(0)
    // D25: the items carry no `lang` of their own; the page is in the UI language
    await expect(main(page).locator('[lang]')).toHaveCount(0)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await page.unroute(`**${coursePath(seed)}`)

    // the fourth run: the course read answers 404 while the answers answer 200
    await page.route(`**${coursePath(seed)}`, (route) =>
      route.fulfill(problemBody(404, 'NOT_FOUND')),
    )
    await page.goto(resultsUrl(seed))
    await expectNotFound(page, seed, false)
  })
})

test.describe('R5 the whole flow', () => {
  test('[web-course-students/R5-S15] The whole flow: build, assign, open, answer, result', async ({
    page,
    playwright,
    baseURL,
  }: Fixtures) => {
    // the teacher builds "English B1" with "Greetings" holding "Cats", assigns Anna Smith and
    // opens the lesson, all through the API
    const lesson = lessonOf('Greetings', [cats])
    const seed = await seedStudent(page, playwright, baseURL, [lesson], ANNA)

    // Anna Smith answers ["kitty", "dog"] in the student UI
    await page.goto(
      `/student/courses/${seed.courseId}/lessons/${seed.lessons[0].id}`,
    )
    await expect(h1(page)).toHaveText('Greetings')
    const first = page.getByRole('textbox', { name: 'Gap 1', exact: true })
    const second = page.getByRole('textbox', { name: 'Gap 2', exact: true })
    await first.fill('kitty')
    await expect(first).toHaveValue('kitty')
    await second.fill('dog')
    await expect(second).toHaveValue('dog')
    const send = page.getByRole('button', {
      name: en.studentLesson.check,
      exact: true,
    })
    // by the keyboard: a mouse press does not focus a button in Safari
    await send.focus()
    await page.keyboard.press('Enter')
    await expect(
      page.locator('form p > span').filter({ hasText: /^Not correct$/ }),
    ).toBeVisible()

    // the teacher logs in, opens the course, follows the student link, then the results link
    await page.context().clearCookies()
    await loginInUi(page, seed.teacher, /\/teacher$/)
    await page.getByRole('link', { name: seed.courseTitle }).click()
    await expect(page).toHaveURL(
      new RegExp(`/teacher/courses/${seed.courseId}`),
    )
    await page
      .getByRole('table', { name: en.courseStudents.tableLabel })
      .getByRole('link', { name: 'Anna Smith', exact: true })
      .click()
    await expect(page).toHaveURL(studentUrl(seed))
    await page
      .getByRole('link', { name: 'Results: Greetings', exact: true })
      .click()
    await expect(page).toHaveURL(resultsUrl(seed))

    await expect(h1(page)).toHaveText('Results: Greetings')
    const section = itemOf(page, 'Cats')
    await expect(section.getByRole('heading', { level: 2 })).toHaveText('Cats')
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(2)
    await expectCats(section)
    // the first gap marked right with "kitty", the second wrong with "dog" and its answers
    const rows = section
      .getByRole('list', { name: 'Result per gap' })
      .getByRole('listitem')
    await expect(rows.nth(0)).toContainText('kitty')
    await expect(rows.nth(0)).toContainText('Correct')
    await expect(rows.nth(0)).not.toContainText('Not correct')
    await expect(rows.nth(1)).toContainText('dog')
    await expect(rows.nth(1)).toContainText('Not correct')
    await expect(
      rows.nth(1).getByText('Right answer: mat or rug'),
    ).toBeVisible()
    // the teacher never sees the student's form or a Check button
    await expect(page.locator('form')).toHaveCount(0)
    await expect(send).toHaveCount(0)
    await expect(page.getByRole('textbox')).toHaveCount(0)
  })
})
