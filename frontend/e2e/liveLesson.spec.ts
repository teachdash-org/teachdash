import {
  expect,
  test as base,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import {
  createTeacherAndLoginInUi,
  csrfHeaders,
  loginContext,
  loginInUi,
} from './accounts'
import { post } from './itemSetup'
import {
  expectNoSideScroll,
  greetings,
  seedStudent,
  type Seeded,
} from './studentSetup'

// The teacher's live page (web-live-lesson R2, R3) where the real application or a real
// layout is needed. The rest is in LiveTeacherPage.test.tsx.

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
}

type LiveFixtures = {
  // Starts a live session with the seeded student and returns its id.
  startLive: (seed: Seeded) => Promise<string>
  // The page of the seeded teacher, in a context of its own.
  openTeacher: (seed: Seeded) => Promise<Page>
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
