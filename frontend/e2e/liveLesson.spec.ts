import {
  expect,
  test as base,
  type APIRequestContext,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test'
import { ACCEPT } from '../src/api/headers'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import {
  createTeacherAndLoginInUi,
  csrfHeaders,
  fillChecked,
  loginContext,
  loginInUi,
} from './accounts'
import { post } from './itemSetup'
import {
  expectNoSideScroll,
  greetings,
  putTextAnswer,
  resultBlock,
  seedStudent,
  teacherReview,
  type Seeded,
  type SeedLesson,
} from './studentSetup'
import { stableBox } from './layout'

// The teacher's live page (web-live-lesson R2, R3, R7, R9), the start from the lesson page
// (R1), the student's live page (R5) and following (R10, R11) where the real application or
// a real layout is needed. The rest is in LiveTeacherPage.test.tsx,
// LiveTeacherAnswers.test.tsx, LiveTeacherFollow.test.tsx, StartLiveDialog.test.tsx,
// StudentLivePage.test.tsx and StudentLiveFollow.test.tsx.

const copy = {
  students: 'Students',
  connected: 'Connected',
  notConnected: 'Not connected',
  count: (connected: number, count: number) =>
    `Connected: ${connected} of ${count}`,
  localOnly: 'Students do not see what you enter here.',
  end: 'End live lesson',
  endTitle: 'End the live lesson?',
  keep: 'Keep it running',
  ended: 'The live lesson has ended.',
  join: 'Join',
  invite: (title: string) => `Your teacher started a lesson: ${title}`,
}

type LiveFixtures = {
  // Starts a live session with the seeded student and returns its id.
  startLive: (seed: Seeded) => Promise<string>
  // The page of the seeded teacher, in a context of its own.
  openTeacher: (seed: Seeded) => Promise<Page>
  // Ends the teacher's running session after the test, for a session the UI starts.
  endCurrentAfter: (seed: Seeded) => void
}

// Fixtures, so that a session is ended and a context closed also after a failure or a
// timeout. `provide` is Playwright's `use`, which the hooks lint rule would take for React's.
const test = base.extend<LiveFixtures>({
  startLive: async ({ playwright, baseURL }, provide) => {
    const started: { api: APIRequestContext; id?: string }[] = []
    await provide(async (seed) => {
      const api = await loginContext(
        playwright,
        baseURL,
        seed.teacher.email,
        seed.teacher.password,
      )
      const session: (typeof started)[number] = { api }
      started.push(session)
      const response = await api.post('/api/teacher/live-sessions', {
        headers: await csrfHeaders(api),
        data: {
          courseId: seed.courseId,
          lessonId: seed.lessons[0].id,
          studentIds: [seed.studentId],
        },
      })
      expect(response.status(), 'starting the live lesson').toBe(201)
      const { id } = (await response.json()) as { id: string }
      session.id = id
      return id
    })
    for (const { api, id } of started) {
      if (id !== undefined) {
        // Also 204 for a session the test has ended.
        const response = await api.post(
          `/api/teacher/live-sessions/${id}/end`,
          { headers: await csrfHeaders(api) },
        )
        expect.soft(response.status(), 'ending the live lesson').toBe(204)
      }
      await api.dispose()
    }
  },
  openTeacher: async ({ browser, baseURL }, provide) => {
    const contexts: BrowserContext[] = []
    await provide(async (seed) => {
      const context = await browser.newContext({ baseURL })
      contexts.push(context)
      const page = await context.newPage()
      await loginInUi(page, seed.teacher, /\/teacher$/)
      return page
    })
    for (const context of contexts) await context.close()
  },
  endCurrentAfter: async ({ playwright, baseURL }, provide) => {
    const teachers: Seeded['teacher'][] = []
    await provide((seed) => {
      teachers.push(seed.teacher)
    })
    for (const { email, password } of teachers) {
      // A context of its own: the test's pages may be closed or broken by now.
      const api = await loginContext(playwright, baseURL, email, password)
      const current = await api.get('/api/teacher/live-sessions/current', {
        headers: { Accept: ACCEPT },
      })
      // 204 when the test started nothing or failed before the start.
      if (current.status() !== 204) {
        expect.soft(current.status(), 'reading the live lesson').toBe(200)
        const { id } = (await current.json()) as { id: string }
        const response = await api.post(
          `/api/teacher/live-sessions/${id}/end`,
          { headers: await csrfHeaders(api) },
        )
        expect.soft(response.status(), 'ending the live lesson').toBe(204)
      }
      await api.dispose()
    }
  },
})

// The student's browser opens its event stream, waits for the `state` and keeps the stream
// open as long as the page is. With no live session the stream is refused for good.
async function holdStudentStream(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const source = new EventSource('/api/student/live-session/events')
        // Referenced from the window, so it is not garbage collected.
        Object.assign(window, { liveSource: source })
        source.addEventListener('state', () => resolve(), { once: true })
        source.addEventListener('error', () => {
          if (source.readyState === EventSource.CLOSED) {
            reject(new Error('the student stream was refused'))
          }
        })
      }),
  )
}

// The teacher's lesson page of the seeded lesson, from the start page the login ends on.
async function openLessonPage(page: Page, seed: Seeded, partTitle: string) {
  // A `goto` while the course list loads cancels the request, and WebKit reports that.
  await expect(
    page.getByRole('link', { name: seed.courseTitle, exact: true }),
  ).toBeVisible()
  await page.goto(
    `/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}`,
  )
  await expectLessonShown(page, partTitle)
}

// The box is inside the window, after its scroll containers have brought it into view.
async function expectInWindow(locator: Locator) {
  await locator.scrollIntoViewIfNeeded()
  await expect(locator).toBeVisible()
  const window = locator.page().viewportSize()!
  const box = (await locator.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(window.width)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(window.height)
}

const panelOf = (page: Page) =>
  page.getByRole('region', { name: copy.students, exact: true })

// The page has its lesson: the part's heading is there and nothing is loading.
async function expectLessonShown(page: Page, partTitle: string) {
  await expect(
    page.getByRole('heading', { name: partTitle, exact: true }),
  ).toBeVisible()
  await expect(page.getByText(en.ui.loading)).toHaveCount(0)
}

test("[web-live-lesson/R2-S17] a student's presence on the real application", async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  const sessionId = await startLive(seed)
  await holdStudentStream(page)

  const teacher = await openTeacher(seed)
  await teacher.goto(`/teacher/live/${sessionId}`)

  await expect(teacher.getByRole('heading', { level: 1 })).toHaveText(
    greetings.title,
  )
  await expect(
    teacher.getByText(copy.count(1, 1), { exact: true }),
  ).toBeVisible()
  const row = panelOf(teacher)
    .getByRole('listitem')
    .filter({ hasText: seed.studentName })
  // On a phone the list is under the lesson.
  await row.scrollIntoViewIfNeeded()
  await expect(row.getByText(copy.connected, { exact: true })).toBeVisible()
})

test('[web-live-lesson/R2-S16] long names on a phone do not scroll sideways', async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const title = 'Длинный'.repeat(28)
  const studentName = 'Константинопольская'.repeat(6)
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [{ ...greetings, title }],
    { studentName },
  )
  const sessionId = await startLive(seed)

  const teacher = await openTeacher(seed)
  await teacher.setViewportSize({ width: 360, height: 740 })
  await teacher.goto(`/teacher/live/${sessionId}`)

  const heading = teacher.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText(title)
  // No student stream: the count line shows that the `state` is applied.
  await expect(
    teacher.getByText(copy.count(0, 1), { exact: true }),
  ).toBeVisible()
  await expectLessonShown(teacher, greetings.parts[0].title)

  const end = teacher.getByRole('button', { name: copy.end, exact: true })
  const localOnly = teacher.getByText(copy.localOnly, { exact: true })
  await expect(end).toBeVisible()
  await expect(localOnly).toBeVisible()
  const headingBox = (await heading.boundingBox())!
  const endBox = (await end.boundingBox())!
  const localOnlyBox = (await localOnly.boundingBox())!
  expect(endBox.y).toBeGreaterThanOrEqual(headingBox.y + headingBox.height)
  expect(localOnlyBox.y - (endBox.y + endBox.height)).toBeGreaterThanOrEqual(8)

  const row = panelOf(teacher)
    .getByRole('listitem')
    .filter({ hasText: studentName })
  // The list is under the lesson; the head above is measured before the page scrolls.
  await row.scrollIntoViewIfNeeded()
  const name = row.getByText(studentName, { exact: true })
  const mark = row.getByText(copy.notConnected, { exact: true })
  for (const locator of [name, mark]) {
    await expect(locator).toBeVisible()
    const box = (await locator.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(360)
  }
  await expectNoSideScroll(teacher, 'the live page at 360')
})

test('[web-live-lesson/R2-S16] the arrow keys scroll thirty names on a desktop', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(
    isMobile,
    'mobile WebKit emulation moves no focus with Tab, and arrow scrolling there is unproven',
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  await post(page, `${lessons}/${lesson.id}/parts`, { title: 'Warm-up' })

  // The session and its stream are stubbed: thirty accounts are not needed for a layout.
  const sessionId = '00000000-0000-4000-8000-000000000001'
  const uuid = (index: number) =>
    `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
  const participants = Array.from({ length: 30 }, (_, index) => ({
    studentId: uuid(100 + index),
    name: `Ученик ${String(index + 1).padStart(2, '0')}`,
  }))
  const session = `**/api/teacher/live-sessions/${sessionId}`
  await page.route(session, (route) =>
    route.fulfill({
      json: {
        id: sessionId,
        courseId: String(course.id),
        lessonId: String(lesson.id),
        startedAt: '2026-03-02T09:00:00Z',
        endedAt: null,
        participants,
      },
    }),
  )
  const state = {
    sessionId,
    lessonId: String(lesson.id),
    endedAt: null,
    partId: null,
    itemId: null,
    presence: {
      teacherConnected: true,
      participants: participants.map(({ studentId }, index) => ({
        studentId,
        connected: index === 0,
      })),
    },
  }
  // A fulfilled body ends the stream; `retry` brings the same `state` again within the
  // time the page waits before it reports a lost connection.
  await page.route(`${session}/events`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `retry: 1000\nevent: state\ndata: ${JSON.stringify(state)}\n\n`,
    }),
  )

  await page.goto(`/teacher/live/${sessionId}`)
  await expect(page.getByText(copy.count(1, 30), { exact: true })).toBeVisible()
  await expectLessonShown(page, 'Warm-up')

  const panel = panelOf(page)
  await expect(panel.getByRole('listitem')).toHaveCount(30)
  const last = panel.getByText(participants[29].name, { exact: true })
  await expect(last).not.toBeInViewport()
  await expect(panel).toHaveAttribute('tabindex', '0')
  await panel.focus()
  await expect(panel).toBeFocused()
  await expect
    .poll(
      async () => {
        await page.keyboard.press('ArrowDown')
        return panel.evaluate(
          (el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1,
        )
      },
      { intervals: [100], timeout: 15_000 },
    )
    .toBe(true)
  await expect(last).toBeInViewport({ ratio: 1 })
  // The panel scrolled, not the page.
  expect(await panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

// A teacher's live page of a stubbed session over a real lesson with one part, for the layout
// cases: no student accounts are needed, and nothing is shown to students.
async function openStubbedLive(
  page: Page,
  playwright: Parameters<typeof createTeacherAndLoginInUi>[1],
  baseURL: string | undefined,
  endedAt: string | null,
) {
  await createTeacherAndLoginInUi(page, playwright, baseURL, 'Anna')
  const course = await post(page, 'teacher/courses', {
    title: 'English B1',
    instructionLanguage: 'en',
    targetLanguage: null,
  })
  const lessons = `teacher/courses/${course.id}/lessons`
  const lesson = await post(page, lessons, { title: 'Greetings' })
  await post(page, `${lessons}/${lesson.id}/parts`, { title: 'Warm-up' })

  const sessionId = '00000000-0000-4000-8000-000000000001'
  const studentId = '00000000-0000-4000-8000-000000000100'
  const session = `**/api/teacher/live-sessions/${sessionId}`
  await page.route(session, (route) =>
    route.fulfill({
      json: {
        id: sessionId,
        courseId: String(course.id),
        lessonId: String(lesson.id),
        startedAt: '2026-03-02T09:00:00Z',
        endedAt,
        participants: [{ studentId, name: 'Student Sam' }],
      },
    }),
  )
  if (endedAt === null) {
    const state = {
      sessionId,
      lessonId: String(lesson.id),
      endedAt,
      partId: null,
      itemId: null,
      presence: {
        teacherConnected: true,
        participants: [{ studentId, connected: true }],
      },
    }
    await page.route(`${session}/events`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: `retry: 1000\nevent: state\ndata: ${JSON.stringify(state)}\n\n`,
      }),
    )
  }
  await page.goto(`/teacher/live/${sessionId}`)
}

// Below 64rem the title bar is a box as wide as the main area.
async function expectBarAcrossMain(page: Page) {
  const bar = await stableBox(
    page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::div[2]'),
  )
  const main = await stableBox(page.getByRole('main'))
  expect(bar.x, 'title bar left').toBeCloseTo(main.x, 0)
  expect(bar.width, 'title bar width').toBeCloseTo(main.width, 0)
}

test('[web-client/R52-S1] The running live page with its panel', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'the case sets desktop window widths')
  // given
  await page.setViewportSize({ width: 1023, height: 800 })
  // when
  await openStubbedLive(page, playwright, baseURL, null)
  await expect(page.getByText(copy.count(1, 1), { exact: true })).toBeVisible()
  await expectLessonShown(page, 'Warm-up')
  await expect(panelOf(page)).toBeVisible()

  const started = page.getByText(/^Started: /)
  const connected = page.getByText(copy.count(1, 1), { exact: true })
  const end = page.getByRole('button', { name: copy.end, exact: true })
  const localOnly = page.getByText(copy.localOnly, { exact: true })
  const expectOneLeftEdge = async (width: number) => {
    const column = await stableBox(localOnly)
    expect((await stableBox(started)).x, `started at ${width}`).toBeCloseTo(
      column.x,
      0,
    )
    expect((await stableBox(end)).x, `end at ${width}`).toBeCloseTo(column.x, 0)
  }
  const expectPanelBeside = async (width: number) => {
    const column = await stableBox(localOnly)
    expect(
      (await stableBox(panelOf(page))).x,
      `panel beside at ${width}`,
    ).toBeGreaterThanOrEqual(column.x + column.width - 0.5)
  }

  // then
  await expectOneLeftEdge(1023)
  await expectPanelBeside(1023)
  const column = await stableBox(localOnly)
  for (const line of [started, connected]) {
    const box = await stableBox(line)
    expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width + 0.5)
  }
  await expectBarAcrossMain(page)
  for (const width of [943, 944, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await expectOneLeftEdge(width)
    if (width === 943) {
      const text = await stableBox(localOnly)
      expect(
        (await stableBox(panelOf(page))).y,
        'panel under the text at 943',
      ).toBeGreaterThanOrEqual(text.y + text.height - 0.5)
    }
    if (width === 944) await expectPanelBeside(width)
  }
})

test('[web-client/R52-S2] The ended live page with no panel', async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.skip(isMobile, 'the case sets desktop window widths')
  // given
  await page.setViewportSize({ width: 1023, height: 800 })
  // when
  await openStubbedLive(page, playwright, baseURL, '2026-03-02T10:00:00Z')
  const link = page.getByRole('link', { name: en.live.toLesson })
  await expect(link).toBeVisible()
  await expect(panelOf(page)).toHaveCount(0)

  // the banner's box, not its text, which stands after the icon
  const banner = page
    .getByRole('status')
    .locator('p')
    .filter({ hasText: copy.ended })
  const started = page.getByText(/^Started: /)
  const expectOneLeftEdge = async (width: number) => {
    const left = (await stableBox(link)).x
    expect((await stableBox(banner)).x, `banner at ${width}`).toBeCloseTo(
      left,
      0,
    )
    expect((await stableBox(started)).x, `started at ${width}`).toBeCloseTo(
      left,
      0,
    )
  }

  // then
  await expectOneLeftEdge(1023)
  // The paragraph of the link spans the text column.
  const column = await stableBox(link.locator('xpath=..'))
  expect(column.width).toBeCloseTo(640, 0)
  const notice = await stableBox(banner)
  expect(notice.x + notice.width).toBeLessThanOrEqual(
    column.x + column.width + 0.5,
  )
  await expectBarAcrossMain(page)
  for (const width of [943, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await expectOneLeftEdge(width)
  }
})

test('[web-live-lesson/R3-S14] ending by keyboard', async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  const sessionId = await startLive(seed)

  const teacher = await openTeacher(seed)
  await teacher.goto(`/teacher/live/${sessionId}`)
  const heading = teacher.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText(greetings.title)
  await expect(
    teacher.getByText(copy.count(0, 1), { exact: true }),
  ).toBeVisible()
  await expectLessonShown(teacher, greetings.parts[0].title)

  const end = teacher.getByRole('button', { name: copy.end, exact: true })
  const dialog = teacher.getByRole('dialog', { name: copy.endTitle })
  const keep = dialog.getByRole('button', { name: copy.keep, exact: true })

  await end.focus()
  await expect(end).toBeFocused()
  await teacher.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(keep).toBeFocused()
  await teacher.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(end).toBeFocused()

  await teacher.keyboard.press('Enter')
  await expect(keep).toBeFocused()
  const confirm = dialog.getByRole('button', { name: copy.end, exact: true })
  await confirm.focus()
  await expect(confirm).toBeFocused()
  await teacher.keyboard.press('Enter')

  await expect(teacher.getByText(copy.ended, { exact: true })).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await expect(end).toHaveCount(0)
  await expect(heading).toBeFocused()
})

test('[web-live-lesson/R1-S30] a long name on a phone', async ({
  page,
  playwright,
  baseURL,
  openTeacher,
}) => {
  test.slow()
  const studentName = 'Константинопольская'.repeat(4)
  const seed = await seedStudent(
    page,
    playwright,
    baseURL,
    [{ ...greetings, open: false }],
    { studentName },
  )
  const teacher = await openTeacher(seed)
  await teacher.setViewportSize({ width: 360, height: 740 })
  await openLessonPage(teacher, seed, greetings.parts[0].title)

  await teacher
    .getByRole('button', { name: en.live.start.action, exact: true })
    .click()
  const dialog = teacher.getByRole('dialog', { name: en.live.start.action })
  const list = dialog
    .getByRole('group', { name: en.courseStudents.title, exact: true })
    .getByRole('list')
  const row = list.getByRole('listitem').filter({ hasText: studentName })
  const open = row.getByRole('button', {
    name: en.live.start.openLessonFor.replace('{{name}}', studentName),
    exact: true,
  })
  // The list has arrived.
  await expect(open).toBeVisible()

  await expectNoSideScroll(teacher, 'the start dialog at 360')
  for (const [locator, what] of [
    [dialog, 'the dialog'],
    [list, 'the list of students'],
  ] as const) {
    const widths = await locator.evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
    }))
    expect(widths.scroll, `${what}: scrollWidth`).toBeLessThanOrEqual(
      widths.client,
    )
  }

  const name = row.getByText(studentName, { exact: true })
  await expectInWindow(name)
  // One rectangle for each line of the text.
  const lines = await name.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return new Set(
      [...range.getClientRects()].map((rect) => Math.round(rect.top)),
    ).size
  })
  expect(lines, 'the lines of the name').toBeGreaterThan(1)

  await expectInWindow(
    row.getByText(en.lessonAccess.state.closed, { exact: true }),
  )
  await expectInWindow(open)
  for (const label of [en.live.start.cancel, en.live.start.action]) {
    await expectInWindow(
      dialog.getByRole('button', { name: label, exact: true }),
    )
  }
})

test('[web-live-lesson/R1-S31] starting by keyboard on the real application', async ({
  page,
  playwright,
  baseURL,
  openTeacher,
  endCurrentAfter,
}) => {
  test.slow()
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  endCurrentAfter(seed)
  const teacher = await openTeacher(seed)
  await openLessonPage(teacher, seed, greetings.parts[0].title)

  const start = teacher.getByRole('button', {
    name: en.live.start.action,
    exact: true,
  })
  const dialog = teacher.getByRole('dialog', { name: en.live.start.action })
  const cancel = dialog.getByRole('button', {
    name: en.live.start.cancel,
    exact: true,
  })
  await start.focus()
  await expect(start).toBeFocused()
  await teacher.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(cancel).toBeFocused()
  await teacher.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(start).toBeFocused()

  await teacher.keyboard.press('Enter')
  await expect(cancel).toBeFocused()
  // The list has arrived, with the student ticked.
  await expect(
    dialog.getByRole('checkbox', { name: seed.studentName, exact: true }),
  ).toBeChecked()
  const submit = dialog.getByRole('button', {
    name: en.live.start.action,
    exact: true,
  })
  await submit.focus()
  await expect(submit).toBeFocused()
  await teacher.keyboard.press('Enter')

  // The lesson page has the same `h1`: the address and the count line tell the live page.
  await expect(teacher).toHaveURL(/\/teacher\/live\/[^/]+$/)
  const liveUrl = teacher.url()
  const heading = teacher.getByRole('heading', { level: 1 })
  const count = teacher.getByText(copy.count(0, 1), {
    exact: true,
  })
  await expect(count).toBeVisible()
  await expect(heading).toHaveText(greetings.title)

  await teacher.goto('/teacher')
  const banner = teacher
    .getByRole('main')
    .getByRole('status')
    .filter({ hasText: en.live.banner.split('{{time}}')[0] })
  await banner
    .getByRole('link', { name: en.live.toCurrent, exact: true })
    .click()
  await expect(teacher).toHaveURL(liveUrl)
  await expect(count).toBeVisible()
  await expect(heading).toHaveText(greetings.title)
})

test('[web-live-lesson/R5-S15] a live lesson on the real application', async ({
  page,
  playwright,
  baseURL,
  startLive,
}) => {
  test.slow()
  const day = {
    type: 'free-text',
    title: 'Your day',
    payload: { prompt: 'Describe your day.', minLength: 5, maxLength: 500 },
  }
  const seed = await seedStudent(page, playwright, baseURL, [
    {
      title: 'Past tense',
      open: true,
      parts: [{ title: 'Warm-up', items: [day] }],
    },
  ])
  const sessionId = await startLive(seed)
  // A `goto` while the course list loads cancels the request, and WebKit reports that.
  await expect(
    page.getByRole('link', { name: seed.courseTitle, exact: true }),
  ).toBeVisible()

  await page.goto('/student/live')

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seed.lessons[0].title,
  )
  await expect(
    page.getByText(en.live.teacherNotConnected, { exact: true }),
  ).toBeVisible()

  const answer = page.getByRole('textbox', {
    name: en.items.freeText.view.answerLabel,
    exact: true,
  })
  await fillChecked(answer, 'I walked in the park.')
  const send = page.getByRole('button', {
    name: en.studentLesson.send,
    exact: true,
  })
  await expect(send).toBeEnabled()
  await send.focus()
  await expect(send).toBeFocused()
  await page.keyboard.press('Enter')

  const result = resultBlock(page.locator('main form')).locator('p').first()
  await expect(result).toHaveText(en.studentLesson.result.unchecked)

  const comment = 'Good use of the past tense.'
  await teacherReview(playwright, baseURL, seed, seed.lessons[0].itemIds[0], {
    result: 'correct',
    comment,
  })

  await expect(result).toHaveText(en.studentLesson.result.correct)
  await expect(page.getByText(comment, { exact: true })).toBeVisible()

  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const ended = await teacher.post(
    `/api/teacher/live-sessions/${sessionId}/end`,
    { headers: await csrfHeaders(teacher) },
  )
  expect(ended.status(), 'ending the live lesson').toBe(204)
  await teacher.dispose()

  await expect(page.getByText(en.live.ended, { exact: true })).toBeVisible()
  await expect(answer).toBeDisabled()
  const toLesson = page.getByRole('link', {
    name: en.live.toLesson,
    exact: true,
  })
  await expect(toLesson).toBeVisible()

  await page.setViewportSize({ width: 360, height: 740 })
  await expect(toLesson).toBeVisible()
  await expectNoSideScroll(page, "the student's live page at 360")
})

test('[web-live-lesson/R4-S28] A student joins from Home on the real application', async ({
  page,
  playwright,
  baseURL,
  startLive,
}) => {
  test.slow()
  const seed = await seedStudent(page, playwright, baseURL, [greetings])
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  // A homework of the lesson's exercise, for the page with a bar of its own.
  const assigned = await teacher.post(
    `/api/teacher/courses/${seed.courseId}/students/${seed.studentId}/homework`,
    {
      headers: await csrfHeaders(teacher),
      data: { itemIds: [seed.lessons[0].itemIds[1]] },
    },
  )
  expect(assigned.status(), 'creating the homework').toBe(201)
  const homework = (await assigned.json()) as { id: string }

  const course = page.getByRole('link', {
    name: seed.courseTitle,
    exact: true,
  })
  const join = page.getByRole('link', { name: copy.join, exact: true })
  const bar = page.locator('[data-bottom-bar]').filter({ has: join })
  const tabBar = page.getByRole('navigation', { name: en.rail.label })
  // The bar's bottom is the window's, or the top of the tab bar below 64rem.
  const expectAtBottom = () =>
    expect(async () => {
      const window = page.viewportSize()!
      const floor =
        window.width < 1024
          ? (await tabBar.boundingBox())!.y
          : await page.evaluate(() => document.documentElement.clientHeight)
      const box = (await bar.boundingBox())!
      expect(box.y + box.height).toBeCloseTo(floor, 0)
    }).toPass()

  await expect(course).toBeVisible()
  const sessionId = await startLive(seed)

  // The next read is at most 15 s away.
  await expect(bar).toContainText(copy.invite(seed.lessons[0].title), {
    timeout: 30_000,
  })
  await expectAtBottom()

  await join.focus()
  await expect(join).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/student\/live$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    seed.lessons[0].title,
  )
  // Its lesson, course and answers are in: leaving cancels no read.
  await expectLessonShown(page, greetings.parts[0].title)

  // At 360 px the homework bar, the live bar and the tab bar stand one above another. The
  // bar is read at once when the page opens.
  const viewport = page.viewportSize()!
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(`/student/homework/${homework.id}`)
  const send = page.getByRole('button', { name: 'Send to Anna' })
  await expect(send).toBeVisible()
  await expect(bar).toBeVisible()
  await expectAtBottom()
  await expect(async () => {
    const homeworkBar = (await send.locator('xpath=../..').boundingBox())!
    const live = (await bar.boundingBox())!
    expect(homeworkBar.y + homeworkBar.height).toBeLessThanOrEqual(live.y + 0.5)
  }).toPass()

  await page.setViewportSize(viewport)
  await page.goto('/student')
  await expect(course).toBeVisible()
  await expect(bar).toContainText(copy.invite(seed.lessons[0].title))
  await expectAtBottom()

  const ended = await teacher.post(
    `/api/teacher/live-sessions/${sessionId}/end`,
    { headers: await csrfHeaders(teacher) },
  )
  expect(ended.status(), 'ending the live lesson').toBe(204)
  await teacher.dispose()

  await expect(join).toHaveCount(0, { timeout: 30_000 })
  await expect(bar).toHaveCount(0)
})

// A lesson of one free-text item, for the answers of the teacher's live page.
const diary = (title: string): SeedLesson => ({
  title: 'Past tense',
  open: true,
  parts: [
    {
      title: 'Warm-up',
      items: [
        {
          type: 'free-text',
          title,
          payload: {
            prompt: 'Describe your day.',
            minLength: 5,
            maxLength: 500,
          },
        },
      ],
    },
  ],
})

// A text of the app with its values, as the page words it.
const filled = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce(
    // `{{n, number}}` as well as `{{name}}`.
    (text, [key, value]) =>
      text.replace(new RegExp(`{{${key}(, number)?}}`), String(value)),
    template,
  )

test('[web-live-lesson/R7-S10] counters and answers on a phone', async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const studentName = 'Константинопольская'.repeat(4)
  const title = 'Мой день'
  const seed = await seedStudent(page, playwright, baseURL, [diary(title)], {
    studentName,
  })
  await putTextAnswer(
    page,
    seed,
    seed.lessons[0].itemIds[0],
    'Я гулял в парке и читал книгу.',
  )
  const sessionId = await startLive(seed)

  const teacher = await openTeacher(seed)
  await teacher.setViewportSize({ width: 360, height: 740 })
  await teacher.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await teacher.goto(`/teacher/live/${sessionId}`)
  await expect(teacher.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(
    teacher.getByRole('heading', { name: 'Warm-up', exact: true }),
  ).toBeVisible()

  const answered = filled(ru.live.answers.answered, { answered: 1, count: 1 })
  const row = teacher
    .getByRole('region', { name: ru.courseStudents.title, exact: true })
    .getByRole('listitem')
    .filter({ hasText: studentName })
  const counts = [
    row.getByText(answered, { exact: true }),
    row.getByText(ru.live.answers.correct, { exact: true }),
    row.getByText(ru.live.answers.wrong, { exact: true }),
    row.getByText(ru.live.answers.toCheck, { exact: true }),
  ]
  const open = row.getByRole('button', {
    name: filled(ru.live.answers.openFor, { name: studentName }),
    exact: true,
  })
  for (const locator of [...counts, open]) await expectInWindow(locator)
  await expectNoSideScroll(teacher, 'the list at 360')

  await open.click()
  const detail = teacher.getByRole('region', {
    name: studentName,
    exact: true,
  })
  await expect(detail.getByText(answered, { exact: true })).toBeVisible()
  const add = detail.getByRole('button', {
    name: filled(ru.lessonResults.review.addCommentFor, { title }),
    exact: true,
  })
  await expectInWindow(add)
  await expectNoSideScroll(teacher, "the student's answers at 360")

  await add.click()
  const field = detail.getByRole('textbox', {
    name: filled(ru.lessonResults.review.commentFor, { title }),
    exact: true,
  })
  await expectInWindow(field)
  for (const template of [
    ru.lessonResults.review.saveFor,
    ru.lessonResults.review.cancelFor,
  ]) {
    await expectInWindow(
      detail.getByRole('button', {
        name: filled(template, { title }),
        exact: true,
      }),
    )
  }
  await expectNoSideScroll(teacher, 'the comment editor at 360')
})

test('[web-live-lesson/R9-S16] an answer comes and is marked on the real application', async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const title = 'My day'
  const seed = await seedStudent(page, playwright, baseURL, [diary(title)])
  const sessionId = await startLive(seed)

  const teacher = await openTeacher(seed)
  await teacher.goto(`/teacher/live/${sessionId}`)

  // The item's counter and the student's row word their counts the same way.
  const counter = teacher
    .getByText(filled(en.live.answers.item, { n: 1 }), { exact: true })
    .locator('..')
  const row = panelOf(teacher)
    .getByRole('listitem')
    .filter({ hasText: seed.studentName })
  const answered = (count: number) =>
    filled(en.live.answers.answered, { answered: count, count: 1 })
  // The first reads follow the `state`, so the stream is open from here on.
  await expect(counter.getByText(answered(0), { exact: true })).toBeVisible()
  await expect(row.getByText(answered(0), { exact: true })).toBeVisible()

  await putTextAnswer(
    page,
    seed,
    seed.lessons[0].itemIds[0],
    'I walked in the park.',
  )

  await expect(counter.getByText(answered(1), { exact: true })).toBeVisible()
  await expect(
    row.getByRole('listitem').filter({ hasText: /^To check 1$/ }),
  ).toHaveCount(1)

  const open = row.getByRole('button', {
    name: filled(en.live.answers.openFor, { name: seed.studentName }),
    exact: true,
  })
  await open.focus()
  await expect(open).toBeFocused()
  await teacher.keyboard.press('Enter')

  const detail = teacher.getByRole('region', {
    name: seed.studentName,
    exact: true,
  })
  await expect(
    detail.getByRole('heading', { level: 2, name: seed.studentName }),
  ).toBeFocused()
  const mark = detail.getByRole('button', {
    name: filled(en.lessonResults.review.markCorrectFor, { title }),
    exact: true,
  })
  await mark.focus()
  await expect(mark).toBeFocused()
  await teacher.keyboard.press('Enter')
  // The read after the verdict is applied.
  await expect(
    detail.getByRole('listitem').filter({ hasText: /^Correct 1$/ }),
  ).toHaveCount(1)

  const back = detail.getByRole('button', {
    name: en.live.answers.back,
    exact: true,
  })
  await back.focus()
  await expect(back).toBeFocused()
  await teacher.keyboard.press('Enter')

  await expect(
    row.getByRole('listitem').filter({ hasText: /^Correct 1$/ }),
  ).toHaveCount(1)
  await expect(open).toBeFocused()
})

// Two free-text items, the second far below the first: the first prompt is many lines.
const twoAnswers = (partTitle: string, titles: [string, string]) => ({
  title: 'Past tense',
  open: true,
  parts: [
    {
      title: partTitle,
      items: titles.map((title, index) => ({
        type: 'free-text',
        title,
        payload: {
          prompt: index === 0 ? 'Describe your day.\n\n'.repeat(40) : 'Write.',
          minLength: 5,
          maxLength: 500,
        },
      })),
    },
  ],
})

test('[web-live-lesson/R11-S19] following on the real application', async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const seed = await seedStudent(page, playwright, baseURL, [
    twoAnswers('Warm-up', ['Your day', 'Your evening']),
  ])
  const sessionId = await startLive(seed)
  const teacher = await openTeacher(seed)
  await teacher.goto(`/teacher/live/${sessionId}`)
  await expectLessonShown(teacher, 'Warm-up')
  // A `goto` while the course list loads cancels the request, and WebKit reports that.
  await expect(
    page.getByRole('link', { name: seed.courseTitle, exact: true }),
  ).toBeVisible()
  await page.goto('/student/live')
  await expectLessonShown(page, 'Warm-up')
  await expect(
    page.getByText(en.live.teacherConnected, { exact: true }),
  ).toBeVisible()
  const title = page.getByRole('heading', { name: 'Your evening', exact: true })
  await expect(title).not.toBeInViewport()

  await teacher
    .getByRole('button', {
      name: en.live.follow.focusFor.replace('{{item}}', 'Your evening'),
      exact: true,
    })
    .click()

  await expect(title).toBeInViewport()
  const marked = page.getByRole('group', { name: 'Your evening', exact: true })
  await expect(
    marked.getByText(en.live.follow.teacherHere, { exact: true }),
  ).toBeInViewport()
  const focused = teacher.getByText(en.live.follow.focused, { exact: true })
  await expect(focused).toBeVisible()

  await teacher
    .getByRole('button', { name: en.live.follow.clear, exact: true })
    .click()

  await expect(focused).toHaveCount(0)
  await expect(
    teacher.getByText(en.live.follow.currentPart, { exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByText(en.live.follow.teacherHere, { exact: true }),
  ).toHaveCount(0)
  await expect(page.locator('main [aria-current]')).toHaveCount(0)
})

test("[web-live-lesson/R10-S19] the teacher's controls on a phone", async ({
  page,
  playwright,
  baseURL,
  startLive,
  openTeacher,
}) => {
  test.slow()
  const partTitle = 'Разминка'.repeat(12)
  const itemTitle = 'Длинный'.repeat(14)
  const seed = await seedStudent(page, playwright, baseURL, [
    twoAnswers(partTitle, [itemTitle, 'Your evening']),
  ])
  const sessionId = await startLive(seed)
  const teacher = await openTeacher(seed)
  await teacher.setViewportSize({ width: 360, height: 740 })
  await teacher.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await teacher.goto(`/teacher/live/${sessionId}`)
  await expect(
    teacher.getByRole('heading', { name: partTitle, exact: true }),
  ).toBeVisible()

  const focus = teacher.getByRole('button', {
    name: ru.live.follow.focusFor.replace('{{item}}', itemTitle),
    exact: true,
  })
  await focus.click()

  const badges = [ru.live.follow.focused, ru.live.follow.currentPart]
  for (const words of badges) {
    await expectInWindow(teacher.getByText(words, { exact: true }))
  }
  await expectInWindow(focus)
  await expectInWindow(
    teacher.getByRole('button', {
      name: ru.live.follow.bringFor.replace('{{part}}', partTitle),
      exact: true,
    }),
  )
  await expectInWindow(
    teacher.getByRole('button', { name: ru.live.follow.clear, exact: true }),
  )
  await expectInWindow(
    teacher.getByRole('button', { name: ru.live.end.action, exact: true }),
  )
  await expectNoSideScroll(teacher, "the teacher's live page at 360")
})

test("[web-live-lesson/R11-S16] the student's follow bar on a phone", async ({
  page,
  playwright,
  baseURL,
  startLive,
}) => {
  test.slow()
  const seed = await seedStudent(page, playwright, baseURL, [
    twoAnswers('Warm-up', ['Your day', 'Your evening']),
  ])
  const sessionId = await startLive(seed)
  const teacher = await loginContext(
    playwright,
    baseURL,
    seed.teacher.email,
    seed.teacher.password,
  )
  const parts = await teacher.get(
    `/api/teacher/courses/${seed.courseId}/lessons/${seed.lessons[0].id}/parts`,
    { headers: { Accept: ACCEPT } },
  )
  expect(parts.status(), 'reading the parts').toBe(200)
  const [{ id: partId }] = (await parts.json()) as { id: string }[]
  const moveTo = async (itemId: string) => {
    const response = await teacher.put(
      `/api/teacher/live-sessions/${sessionId}/state`,
      { headers: await csrfHeaders(teacher), data: { partId, itemId } },
    )
    expect(response.status(), "moving the teacher's place").toBe(204)
  }
  const [first, second] = seed.lessons[0].itemIds
  await moveTo(second)

  await page.setViewportSize({ width: 360, height: 740 })
  await expect(
    page.getByRole('link', { name: seed.courseTitle, exact: true }),
  ).toBeVisible()
  await page.evaluate(() => localStorage.setItem('teachdash.lang', 'ru'))
  await page.goto('/student/live')

  const bar = page.locator('[data-bottom-bar]')
  const checkbox = page.getByRole('checkbox', {
    name: ru.live.follow.following,
    exact: true,
  })
  const title = page.getByRole('heading', { name: 'Your evening', exact: true })
  const tabBar = page.getByRole('navigation', { name: ru.rail.label })
  await expect(title).toBeInViewport()
  await checkbox.uncheck()
  await moveTo(first)
  const go = page.getByRole('button', {
    name: ru.live.follow.goToTeacher,
    exact: true,
  })
  await expect(go).toBeVisible()

  // A lesson longer than the window: the bar is at its bottom, on the tab bar. From the top,
  // as `uncheck` may have scrolled to the end, where a bar that is not sticky stands too.
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(async () => {
    const box = (await bar.boundingBox())!
    expect(box.y + box.height).toBeCloseTo((await tabBar.boundingBox())!.y, 0)
  }).toPass()
  await expectInWindow(checkbox)
  await expectInWindow(go)
  await expectNoSideScroll(page, "the student's live page at 360")

  // A field under the bar is scrolled clear of it when it takes focus.
  const answer = page
    .getByRole('textbox', {
      name: ru.items.freeText.view.answerLabel,
      exact: true,
    })
    .last()
  await answer.evaluate((element) =>
    window.scrollBy(
      0,
      element.getBoundingClientRect().bottom - window.innerHeight,
    ),
  )
  await answer.focus()
  await expect(async () => {
    const field = (await answer.boundingBox())!
    expect(field.y + field.height).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y,
    )
  }).toPass()

  // And so is the place the page is moved to.
  await checkbox.check()
  await expect(async () => {
    const heading = (await page
      .getByRole('group')
      .getByRole('heading', { name: 'Your day', exact: true })
      .boundingBox())!
    expect(heading.y).toBeGreaterThanOrEqual(0)
    expect(heading.y + heading.height).toBeLessThanOrEqual(
      (await bar.boundingBox())!.y,
    )
  }).toPass()
  await teacher.dispose()
})
