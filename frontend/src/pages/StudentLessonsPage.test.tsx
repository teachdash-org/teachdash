import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'
import { emptyStatuses, statusTexts } from '../test-status'
import { waitForFocus } from '../test-focus'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  setWide(true)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function user(role: string) {
  return json({
    id: '1',
    name: 'Anna Smith',
    email: 'anna@example.com',
    role,
    timeZone: 'UTC',
  })
}

function lesson(
  id: string,
  title: string,
  position: number,
  open = false,
  openedAt: string | null = null,
) {
  return { id, title, position, open, openedAt }
}
const lessonList = [
  lesson('l1', 'Greetings', 1),
  lesson('l2', 'At the market', 2, true, '2026-12-02T10:00:00Z'),
  lesson('l3', 'Past simple', 3),
]

const students = [
  { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
  { id: 's2', name: 'Boris Ivanov', assignedAt: '2026-12-03T10:00:00Z' },
]

const PATH = '/teacher/courses/c1/students/s1'
const LESSONS = 'GET teacher/courses/c1/students/s1/lessons'
const STUDENTS = 'GET teacher/courses/c1/students'
const PROGRESS = 'GET teacher/courses/c1/students/s1/progress'

// A valid progress answer with nothing to show; the tests of the counts pass their own.
function progressBody() {
  return { lessons: [], total: counts(0, 0, 0, 0) }
}

function counts(
  correct: number,
  wrong: number,
  unchecked: number,
  unanswered: number,
) {
  return {
    answerable: correct + wrong + unchecked + unanswered,
    correct,
    wrong,
    unchecked,
    unanswered,
  }
}

type Route = (init: RequestInit) => Response | Promise<Response>

function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (routes[key]) {
      return Promise.resolve(routes[key](init))
    }
    if (key === 'GET me') {
      return Promise.resolve(user(role))
    }
    if (key === LESSONS) {
      return Promise.resolve(json(lessonList))
    }
    if (key === STUDENTS) {
      return Promise.resolve(json(students))
    }
    if (key === PROGRESS) {
      return Promise.resolve(json(progressBody()))
    }
    if (key === 'GET teacher/courses/c1') {
      return Promise.resolve(
        json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
          targetLanguage: null,
        }),
      )
    }
    if (key === 'GET teacher/courses/c1/lessons') {
      return Promise.resolve(json([]))
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
}

function calls(key: string) {
  return fetchMock.mock.calls.filter((call: unknown[]) => {
    const init = (call[1] ?? {}) as RequestInit
    return (
      `${init.method ?? 'GET'} ${String(call[0]).replace('/api/', '')}` === key
    )
  })
}

function open(state?: unknown, path = PATH) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <App />
    </MemoryRouter>,
  )
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { response, release }
}

const a = en.lessonAccess
const PUT_L1 = 'PUT teacher/courses/c1/students/s1/lessons/l1/access'
const DELETE_L2 = 'DELETE teacher/courses/c1/students/s1/lessons/l2/access'
const PUT_L3 = 'PUT teacher/courses/c1/students/s1/lessons/l3/access'
const noContent = () => new Response(null, { status: 204 })

function rowButton(name: string) {
  return screen.findByRole<HTMLButtonElement>('button', { name })
}

function rowOf(title: string) {
  return screen.getByText(title).closest<HTMLElement>('[role="row"]')!
}

function rowButtons() {
  return within(screen.getByRole('table')).getAllByRole<HTMLButtonElement>(
    'button',
  )
}
const linkState = {
  title: 'Anna Smith',
  courseTitle: 'English B1',
  userId: '1',
}

function h1() {
  return screen.getByRole('heading', { level: 1 })
}

async function heading(name: string) {
  return screen.findByRole('heading', { level: 1, name })
}

function tryAgain() {
  return screen.getByRole<HTMLButtonElement>('button', { name: en.ui.tryAgain })
}

test('[web-course-students/R3-S3] A page opened without the link finds the name itself', async () => {
  // given the lessons answer before the students and there is no link state
  const studentsAnswer = held()
  backend({ [STUDENTS]: () => studentsAnswer.response as unknown as Response })
  open()

  // then both are requested once, and the page keeps the loading state meanwhile
  expect(await heading(a.titleFallback)).toBeTruthy()
  await waitFor(() => expect(calls(LESSONS)).toHaveLength(1))
  expect(calls(STUDENTS)).toHaveLength(1)
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()

  // when the students answer
  studentsAnswer.release(json(students))

  // then the name is the entry whose id is s1, and the table is shown
  expect(await heading('Lessons for Anna Smith')).toBeTruthy()
  const table = await screen.findByRole('table', { name: a.tableLabel })
  expect(within(table).getByText('At the market')).toBeTruthy()
  cleanup()

  // and a failing students request is the load error, whose retry requests both again
  fetchMock.mockReset()
  let failing = true
  backend({
    [STUDENTS]: () =>
      failing ? problem(500, 'INTERNAL_ERROR') : json(students),
  })
  open()
  expect(await screen.findByText(a.loadFailed)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(h1().textContent).toBe(a.titleFallback)
  failing = false
  fireEvent.click(tryAgain())
  expect(await heading('Lessons for Anna Smith')).toBeTruthy()
  expect(calls(LESSONS)).toHaveLength(2)
  expect(calls(STUDENTS)).toHaveLength(2)
  cleanup()

  // and an answer without s1 and a 404 are the not-assigned state, with no wrong name
  for (const answer of [
    () => json([students[1]]),
    () => problem(404, 'NOT_FOUND'),
  ]) {
    fetchMock.mockReset()
    backend({ [STUDENTS]: answer })
    const view = open()
    expect(await screen.findByText(a.notAssigned)).toBeTruthy()
    expect(h1().textContent).toBe(a.titleFallback)
    expect(screen.queryByRole('table')).toBeNull()
    view.unmount()
  }
  fetchMock.mockReset()

  // and with a name in the link state the students request is not made, and the title bar
  // names the course (the state's title, or the word "Course" without one)
  backend()
  setWide(false)
  open(linkState)
  expect(await heading('Lessons for Anna Smith')).toBeTruthy()
  await screen.findByRole('table', { name: a.tableLabel })
  expect(calls(STUDENTS)).toHaveLength(0)
  expect(screen.getByText('English B1')).toBeTruthy()
  cleanup()
  backend()
  open()
  await screen.findByRole('table', { name: a.tableLabel })
  expect(screen.getByText(en.lessons.pageTitleFallback)).toBeTruthy()
})

test('[web-course-students/R3-S4] The lessons are loading, or cannot be loaded and can be retried', async () => {
  // given the lessons request is held
  const lessonsAnswer = held()
  backend({ [LESSONS]: () => lessonsAnswer.response as unknown as Response })
  open(linkState)

  // then the h1 and "Loading…" show, with no table
  expect(await heading('Lessons for Anna Smith')).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  lessonsAnswer.release(json(lessonList))
  await screen.findByRole('table', { name: a.tableLabel })
  cleanup()
  fetchMock.mockReset()

  // given the lessons request fails
  let mode: 'fail' | 'held' | 'ok' = 'fail'
  const retryAnswer = held()
  backend({
    [LESSONS]: () =>
      mode === 'fail'
        ? problem(500, 'INTERNAL_ERROR')
        : mode === 'held'
          ? (retryAnswer.response as unknown as Response)
          : json(lessonList),
  })
  open(linkState)

  // then an alert with a separate secondary "Try again" shows, and no table
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(a.loadFailed)
  expect(screen.queryByRole('table')).toBeNull()

  // when "Try again" is pressed, the button keeps focus while the request is pending
  tryAgain().focus()
  mode = 'held'
  fireEvent.click(tryAgain())
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
  )
  expect(tryAgain().disabled).toBe(false)
  expect(document.activeElement).toBe(tryAgain())

  // and after another failure the alert stays and focus stays on "Try again"
  mode = 'fail'
  retryAnswer.release(problem(500, 'INTERNAL_ERROR'))
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
  )
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(document.activeElement).toBe(tryAgain())

  // and after a success the table shows and focus is on the h1
  mode = 'ok'
  fireEvent.click(tryAgain())
  await screen.findByRole('table', { name: a.tableLabel })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(h1())
  cleanup()
  fetchMock.mockReset()

  // given in more runs a malformed body (not a list, an item without `open`) answers the load
  for (const body of [{}, [{ id: 'l1', title: 'Greetings', position: 1 }]]) {
    backend({ [LESSONS]: () => json(body) })
    open(linkState)

    // then it is the load error and no table shows
    expect((await screen.findByRole('alert')).textContent).toContain(
      a.loadFailed,
    )
    expect(screen.queryByRole('table')).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }

  // and a malformed body on the reload after a 404 shows the generic alert, rows kept
  let reads = 0
  backend({
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: () => (reads++ === 0 ? json(lessonList) : json({})),
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.errors.generic,
  )
  expect(screen.getByRole('table', { name: a.tableLabel })).toBeTruthy()
  expect(screen.getByText('Greetings')).toBeTruthy()
})

test('[web-course-students/R3-S5] A course without lessons', async () => {
  backend({ [LESSONS]: () => json([]) })
  open(linkState)

  const text = await screen.findByText(a.empty)
  expect(text.getAttribute('role')).toBeNull()
  expect(text.closest('[role]')).toBeNull()
  const link = screen.getByRole('link', { name: a.toCourse })
  expect(link.getAttribute('href')).toBe('/teacher/courses/c1')
  expect(screen.queryByRole('table')).toBeNull()
  expect(statusTexts()).toEqual([])
  expect(screen.queryByRole('alert')).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()
})

test('[web-course-students/R3-S9] The student is no longer assigned', async () => {
  // given the lessons request answers 404, with and without a name from the link
  for (const state of [linkState, undefined]) {
    backend({
      [LESSONS]: () => problem(404, 'NOT_FOUND'),
      // without a link name the lookup finds no such student, so no name is known
      [STUDENTS]: () => json([students[1]]),
    })
    const view = open(state)

    // then the alert and the link to the course show, with no table and no button
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(a.notAssigned)
    // and a first load moves no focus (web-client R36-S17), so the h1 does not have it
    expect(document.activeElement).toBe(document.body)
    expect(document.activeElement).not.toBe(h1())
    expect(
      screen.getByRole('link', { name: a.toCourse }).getAttribute('href'),
    ).toBe('/teacher/courses/c1')
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()

    // and the h1 reads "Lessons" and no name shows, known from the link or not
    expect(h1().textContent).toBe(a.titleFallback)
    expect(screen.getByRole('main').textContent).not.toContain('Anna Smith')
    view.unmount()
  }

  // and in a run where the students lookup gave the name and "Open" then finds the student
  // unassigned
  {
    document.cookie = 'XSRF-TOKEN=token'
    let reads = 0
    backend({
      [LESSONS]: () =>
        reads++ === 0 ? json(lessonList) : problem(404, 'NOT_FOUND'),
      [PUT_L1]: () => problem(404, 'NOT_FOUND'),
    })
    const view = open()
    await heading('Lessons for Anna Smith')
    fireEvent.click(await rowButton('Open lesson: Greetings'))

    // then the not-assigned state replaces the table, focus is on the h1 and no name stays
    expect((await screen.findByRole('alert')).textContent).toContain(
      a.notAssigned,
    )
    expect(
      screen.getByRole('link', { name: a.toCourse }).getAttribute('href'),
    ).toBe('/teacher/courses/c1')
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()
    expect(h1().textContent).toBe(a.titleFallback)
    await waitFor(() => expect(document.activeElement).toBe(h1()))
    expect(screen.getByRole('main').textContent).not.toContain('Anna Smith')
    view.unmount()
  }

  // and a malformed id is the same 404
  backend({
    'GET teacher/courses/c1/students/not-a-uuid/lessons': () =>
      problem(404, 'NOT_FOUND'),
  })
  open(undefined, '/teacher/courses/c1/students/not-a-uuid')
  expect(await screen.findByText(a.notAssigned)).toBeTruthy()
  expect(h1().textContent).toBe(a.titleFallback)
  cleanup()
  fetchMock.mockReset()

  // and in a second run a press answered 404 whose reload also answers 404 replaces the table
  // and gives the h1 focus
  let reads = 0
  backend({
    [LESSONS]: () =>
      reads++ === 0 ? json(lessonList) : problem(404, 'NOT_FOUND'),
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  const gone = await screen.findByText(a.notAssigned)
  expect(gone.closest('[role="alert"]')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('button')).toBeNull()
  expect(screen.getByRole('link', { name: a.toCourse })).toBeTruthy()
  expect(h1().textContent).toBe(a.titleFallback)
  expect(screen.getByRole('main').textContent).not.toContain('Anna Smith')
  await waitFor(() => expect(document.activeElement).toBe(h1()))

  cleanup()
  fetchMock.mockReset()

  // and in a third run the name link on the course page leads to the 404 and the h1 takes focus
  backend({ [LESSONS]: () => problem(404, 'NOT_FOUND') })
  open(undefined, '/teacher/courses/c1')
  fireEvent.click(await screen.findByRole('link', { name: 'Anna Smith' }))
  expect(await screen.findByText(a.notAssigned)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(h1()))
})

test('[web-course-students/R3-S12] The phone back button leads to the course', async () => {
  // given the page below 64rem, reached with the course title in the link state
  backend()
  setWide(false)
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then the title bar shows the back button with the course title as its parent line
  const back = screen.getByRole('button', { name: /^Back/ })
  // (besides "Open all" and "Close all" in the header, the row buttons of the table are the
  // only other buttons)
  const outside = within(screen.getByRole('main'))
    .getAllByRole('button')
    .filter((button) => !button.closest('table'))
  expect(outside).toHaveLength(3)
  expect(outside.slice(1).map((button) => button.textContent)).toEqual([
    a.openAll.action,
    a.closeAll.action,
  ])
  expect(outside[0]).toBe(back)
  expect(screen.getByText('English B1')).toBeTruthy()

  // when it is pressed
  fireEvent.click(back)

  // then the course page shows, and its h1 has focus
  const title = await heading('English B1')
  expect(title.closest('main')).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(title))
  cleanup()

  // and at 64rem and wider there is no back button and no link to the course: the only links
  // in the page body are the link "Homework" and the Results links of the rows
  setWide(true)
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })
  expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull()
  expect(
    within(screen.getByRole('main'))
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label') ?? link.textContent),
  ).toEqual([
    en.teacherHomework.link,
    'Results: Greetings',
    'Results: At the market',
    'Results: Past simple',
  ])
  const nav = screen.getByRole('navigation', { name: en.rail.label })
  expect(
    within(nav)
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
})

test('[web-course-students/R3-S13] The session ends during a request', async () => {
  // given the lessons request answers 401
  backend({ [LESSONS]: () => problem(401, 'UNAUTHENTICATED') })

  // when the page loads
  open(linkState)

  // then the session-ended flow runs and the login page shows
  expect(await heading(en.login.title)).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  // given in a second run the table loads and the PUT of a row answers 401
  backend({ [PUT_L1]: () => problem(401, 'UNAUTHENTICATED') })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))

  // then the session-ended flow runs and the login page shows
  expect(await heading(en.login.title)).toBeTruthy()
})

test('[web-course-students/R3-S14] Only a teacher gets the page', async () => {
  // given an admin and a student
  for (const role of ['ADMIN', 'STUDENT']) {
    backend({}, role)
    const view = open()

    // then the guard sends them to their own page and no lessons or students request is made
    await heading(role === 'ADMIN' ? en.rail.teachers : en.cabinet.student)
    expect(calls(LESSONS)).toHaveLength(0)
    expect(calls(STUDENTS)).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // and a signed-out visitor is sent to the login page
  backend({ 'GET me': () => problem(401, 'UNAUTHENTICATED') })
  open()
  expect(await heading(en.login.title)).toBeTruthy()
  expect(calls(LESSONS)).toHaveLength(0)
  expect(calls(STUDENTS)).toHaveLength(0)
})

test('[web-course-students/R3-S1] The lessons of one student are listed with their access', async () => {
  // given the course page at 64rem and wider, and the lessons of s1
  backend()
  open(undefined, '/teacher/courses/c1')

  // when the teacher activates the name link in the Students table
  fireEvent.click(await screen.findByRole('link', { name: 'Anna Smith' }))

  // then the lessons request is made and the h1 reads the name and has focus
  const title = await heading('Lessons for Anna Smith')
  await waitFor(() => expect(document.activeElement).toBe(title))
  expect(calls(LESSONS)).toHaveLength(1)
  const nav = screen.getByRole('navigation', { name: en.rail.label })
  expect(
    within(nav)
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')

  // and the table has the two headers and the rows in the order returned
  const table = await screen.findByRole('table', { name: a.tableLabel })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual([a.columns.title, a.columns.actions])
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows).toHaveLength(3)
  expect(rows.map((row) => row.textContent)).toEqual([
    expect.stringMatching(/^1Greetings.*Closed.*ResultsOpenAll students$/),
    expect.stringMatching(/^2At the market.*ResultsCloseAll students$/),
    expect.stringMatching(/^3Past simple.*Closed.*ResultsOpenAll students$/),
  ])

  // and the closed rows show the badge after the title and the open one the hidden word
  for (const closed of ['Greetings', 'Past simple']) {
    const row = rowOf(closed)
    const badge = within(row).getByText(a.state.closed)
    expect(
      screen.getByText(closed).compareDocumentPosition(badge) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(badge.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(
      within(row).getByRole('button', { name: `Open lesson: ${closed}` })
        .textContent,
    ).toBe(a.open.action)
  }
  const openRow = rowOf('At the market')
  expect(within(openRow).queryByText(a.state.closed)).toBeNull()
  const word = within(openRow).getByText(a.state.open)
  expect(
    screen.getByText('At the market').compareDocumentPosition(word) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    within(openRow).getByRole('button', { name: 'Close lesson: At the market' })
      .textContent,
  ).toBe(a.close.action)

  // and the page has no switch, checkbox, open-lesson count or aria-pressed, and no link
  // back: the only links in the page body are "Homework" and the three Results links
  expect(
    within(screen.getByRole('main'))
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label') ?? link.textContent),
  ).toEqual([
    en.teacherHomework.link,
    'Results: Greetings',
    'Results: At the market',
    'Results: Past simple',
  ])
  expect(within(screen.getByRole('main')).queryByRole('switch')).toBeNull()
  expect(within(screen.getByRole('main')).queryByRole('checkbox')).toBeNull()
  const buttons = within(screen.getByRole('main')).getAllByRole('button')
  expect(buttons).toHaveLength(8)
  expect(buttons.slice(0, 2).map((button) => button.textContent)).toEqual([
    a.openAll.action,
    a.closeAll.action,
  ])
  expect(buttons.slice(0, 2).some((button) => button.closest('table'))).toBe(
    false,
  )
  expect(document.querySelector('[aria-pressed]')).toBeNull()
})

test('[web-course-students/R3-S6] A closed lesson is opened after the backend answers', async () => {
  document.cookie = 'XSRF-TOKEN=token'
  const put = held()
  backend({ [PUT_L1]: () => put.response as unknown as Response })
  open(linkState)
  const button = await rowButton('Open lesson: Greetings')
  button.focus()

  // when the teacher presses "Open" on the row "Greetings"
  fireEvent.click(button)

  // then the request has no body and carries the CSRF header
  await waitFor(() => expect(calls(PUT_L1)).toHaveLength(1))
  const init = calls(PUT_L1)[0][1] as RequestInit
  expect(init.body).toBeUndefined()
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe('token')

  // and while it is held the button keeps its word and focus, is aria-disabled and not
  // disabled, the row keeps the badge, and the status line says what is going on
  expect(button.textContent).toBe(a.open.action)
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.hasAttribute('disabled')).toBe(false)
  expect(document.activeElement).toBe(button)
  expect(button.querySelector('[class*="dimmed"]')).not.toBeNull()
  expect(within(rowOf('Greetings')).getByText(a.state.closed)).toBeTruthy()
  const status = screen.getByRole('status')
  expect(status.textContent).toBe('Opening Greetings…')

  // when the backend answers 204
  put.release(noContent())

  // then the badge is gone, the hidden word and the Close button show, and the status
  // replaces the pending one
  const closeButton = await rowButton('Close lesson: Greetings')
  expect(closeButton).toBe(button)
  expect(closeButton.textContent).toBe(a.close.action)
  const row = rowOf('Greetings')
  expect(within(row).queryByText(a.state.closed)).toBeNull()
  expect(within(row).getByText(a.state.open)).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Greetings is open.')
  expect(document.activeElement).toBe(closeButton)
  expect(button.hasAttribute('aria-disabled')).toBe(false)

  // and the other rows are unchanged and the list is not requested again
  expect(within(rowOf('Past simple')).getByText(a.state.closed)).toBeTruthy()
  expect(within(rowOf('At the market')).queryByText(a.state.closed)).toBeNull()
  expect(calls(LESSONS)).toHaveLength(1)
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
  cleanup()
  fetchMock.mockReset()

  // given in a second run the PUT is held and the teacher moves focus to another row
  const slow = held()
  backend({ [PUT_L1]: () => slow.response as unknown as Response })
  open(linkState)
  const pressed = await rowButton('Open lesson: Greetings')
  pressed.focus()
  fireEvent.click(pressed)
  await waitFor(() => expect(calls(PUT_L1)).toHaveLength(1))
  const elsewhere = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Open lesson: Past simple',
  })
  elsewhere.focus()

  // when the 204 arrives, focus stays where the teacher put it
  slow.release(noContent())
  await rowButton('Close lesson: Greetings')
  expect(screen.getByRole('status').textContent).toBe('Greetings is open.')
  expect(document.activeElement).toBe(elsewhere)
})

test('[web-course-students/R3-S7] An open lesson is closed after the backend answers', async () => {
  const del = held()
  backend({ [DELETE_L2]: () => del.response as unknown as Response })
  open(linkState)
  const button = await rowButton('Close lesson: At the market')
  button.focus()

  // when the teacher presses "Close"
  fireEvent.click(button)

  // then while the request is held the button keeps its word, focus and aria-disabled
  await waitFor(() => expect(calls(DELETE_L2)).toHaveLength(1))
  expect(button.textContent).toBe(a.close.action)
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(button.hasAttribute('disabled')).toBe(false)
  expect(document.activeElement).toBe(button)
  expect(button.querySelector('[class*="dimmed"]')).not.toBeNull()
  expect(within(rowOf('At the market')).queryByText(a.state.closed)).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Closing At the market…')

  // when the backend answers 204
  del.release(noContent())

  // then the badge shows, the hidden word is gone and the button reads Open
  const openButton = await rowButton('Open lesson: At the market')
  expect(openButton.textContent).toBe(a.open.action)
  const row = rowOf('At the market')
  expect(within(row).getByText(a.state.closed)).toBeTruthy()
  expect(
    within(row)
      .queryAllByText(a.state.open)
      .filter((item) => !item.closest('button')),
  ).toHaveLength(0)
  expect(screen.getByRole('status').textContent).toBe(
    'At the market is closed.',
  )
  expect(document.activeElement).toBe(openButton)
})

test('[web-course-students/R3-S8] Only one request runs at a time and the next press replaces the status', async () => {
  // given a PUT for the row "Greetings" is held
  const put = held()
  backend({ [PUT_L1]: () => put.response as unknown as Response })
  open(linkState)
  const first = await rowButton('Open lesson: Greetings')
  fireEvent.click(first)
  await waitFor(() => expect(calls(PUT_L1)).toHaveLength(1))

  // when the teacher focuses a row button and presses two other rows
  const focused = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Close lesson: At the market',
  })
  focused.focus()
  fireEvent.click(
    screen.getByRole('button', { name: 'Open lesson: Past simple' }),
  )
  fireEvent.click(focused)
  expect(document.activeElement).toBe(focused)

  // then every button is aria-disabled, none is natively disabled, and no request is sent
  for (const button of rowButtons()) {
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(false)
  }
  expect(calls(PUT_L3)).toHaveLength(0)
  expect(calls(DELETE_L2)).toHaveLength(0)
  expect(statusTexts()).toEqual(['Opening Greetings…'])

  // and after the 204 only the row "Greetings" has changed and no button is aria-disabled
  put.release(noContent())
  await rowButton('Close lesson: Greetings')
  expect(within(rowOf('Past simple')).getByText(a.state.closed)).toBeTruthy()
  expect(within(rowOf('At the market')).queryByText(a.state.closed)).toBeNull()
  for (const button of rowButtons()) {
    expect(button.hasAttribute('aria-disabled')).toBe(false)
  }
  cleanup()
  fetchMock.mockReset()

  // given in a second run the status of an earlier press is shown
  const second = held()
  backend({
    [PUT_L1]: noContent,
    [PUT_L3]: () => second.response as unknown as Response,
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  await screen.findByText('Greetings is open.')
  expect(statusTexts()).toEqual(['Greetings is open.'])

  // when another row is pressed, the earlier status is cleared and the pending one shows
  fireEvent.click(
    screen.getByRole('button', { name: 'Open lesson: Past simple' }),
  )
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Opening Past simple…'),
  )
  expect(screen.getAllByRole('status')).toHaveLength(1)
  expect(screen.queryByRole('alert')).toBeNull()

  // and the answer shows only its own status
  second.release(noContent())
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Past simple is open.'),
  )
  expect(screen.getAllByRole('status')).toHaveLength(1)
})

test('[web-course-students/R3-S10] A lesson that no longer exists', async () => {
  const reloaded = (...items: ReturnType<typeof lesson>[]) => {
    let reads = 0
    return () => (reads++ === 0 ? json(lessonList) : json(items))
  }

  // given the PUT for "Greetings" answers 404 and the reload lists the others
  backend({
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: reloaded(
      lesson('l2', 'At the market', 2, true),
      lesson('l3', 'Past simple', 3, true),
    ),
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))

  // then the list is requested again, the row is gone, the others show the reloaded access
  const alert = await screen.findByText(en.lessons.errors.gone)
  expect(alert.closest('[role="alert"]')).toBeTruthy()
  expect(screen.queryByText('Greetings')).toBeNull()
  expect(calls(LESSONS)).toHaveLength(2)
  expect(within(rowOf('Past simple')).queryByText(a.state.closed)).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()

  // and focus is on the button of the row that took its place
  const next = screen.getByRole('button', {
    name: 'Close lesson: At the market',
  })
  await waitFor(() => expect(document.activeElement).toBe(next))
  cleanup()
  fetchMock.mockReset()

  // and for the last row the row before it takes the focus
  backend({
    [PUT_L3]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: reloaded(lessonList[0], lessonList[1]),
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Past simple'))
  await screen.findByText(en.lessons.errors.gone)
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Close lesson: At the market' }),
    ),
  )
  cleanup()
  fetchMock.mockReset()

  // and with no lesson left the h1 has focus and the empty text shows
  backend({
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: reloaded(),
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  await screen.findByText(a.empty)
  expect(screen.getByText(en.lessons.errors.gone)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(h1()))
  cleanup()
  fetchMock.mockReset()

  // and in a second run the DELETE of a closed lesson answers 404 the same way
  backend({
    [DELETE_L2]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: reloaded(lessonList[0], lessonList[2]),
  })
  open(linkState)
  fireEvent.click(await rowButton('Close lesson: At the market'))
  await screen.findByText(en.lessons.errors.gone)
  expect(screen.queryByText('At the market')).toBeNull()
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Open lesson: Past simple' }),
    ),
  )
  cleanup()
  fetchMock.mockReset()

  // and a reload that fails keeps the rows, shows the generic error and keeps focus
  let reads = 0
  backend({
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: () =>
      reads++ === 0 ? json(lessonList) : problem(500, 'INTERNAL_ERROR'),
  })
  open(linkState)
  const pressed = await rowButton('Open lesson: Greetings')
  fireEvent.click(pressed)
  const failure = await screen.findByRole('alert')
  expect(failure.textContent).toContain(en.errors.generic)
  expect(screen.getByText('Greetings')).toBeTruthy()
  expect(rowButtons()).toHaveLength(6)
  await waitFor(() => expect(document.activeElement).toBe(pressed))
  cleanup()
  fetchMock.mockReset()

  // and a reload that still lists the pressed lesson shows the reloaded rows and the generic
  // error, never "no longer exists"
  backend({
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
    [LESSONS]: reloaded(lesson('l1', 'Greetings', 1, true), lessonList[1]),
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  const generic = await screen.findByRole('alert')
  expect(generic.textContent).toContain(en.errors.generic)
  expect(screen.queryByText(en.lessons.errors.gone)).toBeNull()
  const kept = await rowButton('Close lesson: Greetings')
  expect(screen.getByText('Greetings')).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(kept))
})

test('[web-course-students/R3-S11] A failed press changes nothing', async () => {
  // given the PUT for "Greetings" fails with 500
  let fail = true
  const next = held()
  backend({
    [PUT_L1]: () =>
      fail
        ? problem(500, 'INTERNAL_ERROR')
        : (next.response as unknown as Response),
    [DELETE_L2]: () => problem(403, 'CSRF_INVALID'),
  })
  open(linkState)
  const button = await rowButton('Open lesson: Greetings')
  button.focus()

  // when it is pressed
  fireEvent.click(button)

  // then the translated error shows as an alert above the table, the row is unchanged, no
  // success status shows and focus is on the pressed button
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain(en.errors.INTERNAL_ERROR)
  expect(
    alert.compareDocumentPosition(screen.getByRole('table')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(within(rowOf('Greetings')).getByText(a.state.closed)).toBeTruthy()
  expect(button.textContent).toBe(a.open.action)
  expect(screen.queryByRole('status')).toBeNull()
  expect(document.activeElement).toBe(button)

  // and no button is aria-disabled and a new press sends a new request that clears the banner
  for (const item of rowButtons()) {
    expect(item.hasAttribute('aria-disabled')).toBe(false)
  }
  fail = false
  fireEvent.click(button)
  await waitFor(() => expect(calls(PUT_L1)).toHaveLength(2))

  // and the banner is already gone, with the pending status shown, while the request is held
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('status').textContent).toBe('Opening Greetings…')
  next.release(noContent())
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Greetings is open.'),
  )

  // and in a second run the DELETE answered 403 CSRF_INVALID shows its translated error
  const close = await rowButton('Close lesson: At the market')
  close.focus()
  fireEvent.click(close)
  const csrf = await screen.findByRole('alert')
  expect(csrf.textContent).toContain(en.errors.CSRF_INVALID)
  expect(within(rowOf('At the market')).queryByText(a.state.closed)).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
  expect(document.activeElement).toBe(close)
})

function LocationProbe() {
  const location = useLocation()
  return (
    <output data-testid="location">
      {JSON.stringify({ path: location.pathname, state: location.state })}
    </output>
  )
}

test('[web-course-students/R5-S1] Every row has the link Results before its button', async () => {
  // given the three lessons of s1 and a held PUT of the first row
  document.cookie = 'XSRF-TOKEN=token'
  const put = held()
  backend({ [PUT_L1]: () => put.response as unknown as Response })
  render(
    <MemoryRouter initialEntries={[{ pathname: PATH, state: linkState }]}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  )

  // when the teacher opens the page
  await screen.findByRole('table', { name: a.tableLabel })

  // then each row holds, in one row of controls, the link and then its button
  const wanted = [
    ['Greetings', 'l1', 'Open lesson: Greetings'],
    ['At the market', 'l2', 'Close lesson: At the market'],
    ['Past simple', 'l3', 'Open lesson: Past simple'],
  ]
  for (const [title, id, buttonName] of wanted) {
    const row = rowOf(title)
    const link = within(row).getByRole('link', { name: `Results: ${title}` })
    const button = within(row).getByRole('button', { name: buttonName })
    expect(within(row).getAllByRole('link')).toHaveLength(1)
    expect(link.textContent).toBe('Results')
    expect(link.parentElement).toBe(button.parentElement)
    expect(
      link.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // an a element with the address of the lesson, no icon, never aria-disabled
    expect(link.tagName).toBe('A')
    expect(link.getAttribute('href')).toBe(
      `/teacher/courses/c1/students/s1/lessons/${id}`,
    )
    expect(link.querySelector('svg')).toBeNull()
    expect(link.hasAttribute('aria-disabled')).toBe(false)
    // the muted look, as the button beside it
    expect(link.className).toContain('muted')
    expect(link.className).not.toContain('quiet')
    expect(button.className).toContain('muted')
    // and after that button, last, "All students"
    const last = within(row).getByRole('button', {
      name: `All students: ${title}`,
    })
    expect([...link.parentElement!.children]).toEqual([link, button, last])
    expect(last.className).toContain('muted')
  }

  // and while the PUT of a row is held the link is live and a press on it navigates
  const first = rowOf('Greetings')
  fireEvent.click(
    within(first).getByRole('button', { name: 'Open lesson: Greetings' }),
  )
  await waitFor(() =>
    expect(
      within(first)
        .getByRole('button', { name: 'Open lesson: Greetings' })
        .getAttribute('aria-disabled'),
    ).toBe('true'),
  )
  const link = within(first).getByRole('link', { name: 'Results: Greetings' })
  expect(link.hasAttribute('aria-disabled')).toBe(false)
  fireEvent.click(link)

  // then the router state is the lesson's title and the student's name, those keys only
  await waitFor(() =>
    expect(JSON.parse(screen.getByTestId('location').textContent!)).toEqual({
      path: '/teacher/courses/c1/students/s1/lessons/l1',
      state: {
        lessonTitle: 'Greetings',
        studentName: 'Anna Smith',
        userId: '1',
      },
    }),
  )
  put.release(noContent())
})

test.each([
  [
    'Open lesson: Greetings',
    PUT_L1,
    'Opening Greetings…',
    'Greetings is open.',
    'Close lesson: Greetings',
    'DELETE teacher/courses/c1/students/s1/lessons/l1/access',
    'Closing Greetings…',
  ],
  [
    'Close lesson: At the market',
    DELETE_L2,
    'Closing At the market…',
    'At the market is closed.',
    'Open lesson: At the market',
    'PUT teacher/courses/c1/students/s1/lessons/l2/access',
    'Opening At the market…',
  ],
])(
  '[web-client/R31-S7] Lesson access writes %s progress and result into one region',
  async (name, request, progress, result, next, nextRequest, nextProgress) => {
    // given the page with an empty status region
    const answer = held()
    const second = held()
    backend({
      [request]: () => answer.response,
      [nextRequest]: () => second.response,
    })
    open(linkState)
    await rowButton(name)
    const before = emptyStatuses()
    expect(before).not.toHaveLength(0)

    // when
    fireEvent.click(await rowButton(name))

    // then the progress status is written into an element that was there
    const region = screen.getByText(progress).closest('[role="status"]')
    expect(before).toContain(region)

    // and the result replaces it in that element
    answer.release(noContent())
    const message = await screen.findByText(result)
    expect(message.closest('[role="status"]')).toBe(region)

    // and the next progress status is written over that result, in the same element
    fireEvent.click(await rowButton(next))
    const written = screen.getByText(nextProgress)
    expect(written.closest('[role="status"]')).toBe(region)
    expect(screen.queryByText(result)).toBeNull()
    second.release(noContent())
  },
)

test('[web-client/R31-S10] A press after an error replaces the alert with the progress status', async () => {
  // given a failed open
  const answer = held()
  let presses = 0
  backend({
    [PUT_L1]: () =>
      presses++ === 0 ? problem(500, 'INTERNAL_ERROR') : answer.response,
  })
  open(linkState)
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  await screen.findByRole('alert')
  expect(statusTexts()).toEqual([])

  // when the button is pressed again
  fireEvent.click(await rowButton('Open lesson: Greetings'))

  // then the progress status replaces the alert at once
  expect(screen.queryByRole('alert')).toBeNull()
  const region = screen
    .getByText('Opening Greetings…')
    .closest('[role="status"]')
  expect(region).not.toBeNull()

  // and the success that follows is in that same element
  answer.release(noContent())
  const message = await screen.findByText('Greetings is open.')
  expect(message.closest('[role="status"]')).toBe(region)
})

const teacherB = () =>
  json({
    id: '2',
    name: 'Boris Petrov',
    email: 'boris@example.com',
    role: 'TEACHER',
    timeZone: 'UTC',
  })

test("[web-client/R49-S2] The lessons page takes nothing from another teacher's state or a state without a user id", async () => {
  // given the state the student's name link on the course page wrote for teacher A
  backend()
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1']}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('link', { name: 'Anna Smith' }))
  await waitFor(() =>
    expect(screen.getByTestId('location').textContent).toContain(PATH),
  )
  const written = JSON.parse(screen.getByTestId('location').textContent!)
    .state as Record<string, unknown>
  expect(written).toEqual(linkState)
  cleanup()
  setWide(false)
  const unstamped = { ...written }
  delete unstamped.userId

  for (const [state, me, status] of [
    [written, teacherB, 404],
    [unstamped, undefined, 200],
  ] as const) {
    // when the page is mounted with it and its requests are held
    fetchMock.mockReset()
    const lessonsHeld = held()
    const studentsHeld = held()
    backend({
      ...(me ? { 'GET me': me } : {}),
      [LESSONS]: () => lessonsHeld.response,
      [STUDENTS]: () => studentsHeld.response,
    })
    const view = open(state)
    await heading(a.titleFallback)

    // then nothing of the state shows and the students of the course are asked for
    const back = () => screen.getByRole('button', { name: 'Back: Course' })
    expect(back()).toBeTruthy()
    expect(h1().previousElementSibling?.textContent).toBe('Course')
    expect(document.body.innerHTML).not.toContain('English B1')
    expect(screen.getByRole('main').textContent).not.toContain('Anna Smith')
    expect(calls(STUDENTS)).toHaveLength(1)

    if (status === 404) {
      lessonsHeld.release(problem(404, 'NOT_FOUND'))
      studentsHeld.release(problem(404, 'NOT_FOUND'))
      expect((await screen.findByRole('alert')).textContent).toContain(
        a.notAssigned,
      )
      expect(h1().textContent).toBe(a.titleFallback)
      expect(document.body.innerHTML).not.toContain('Anna Smith')
    } else {
      lessonsHeld.release(json(lessonList))
      studentsHeld.release(json(students))
      await heading('Lessons for Anna Smith')
    }
    expect(back()).toBeTruthy()
    expect(h1().previousElementSibling?.textContent).toBe('Course')
    expect(document.body.innerHTML).not.toContain('English B1')
    view.unmount()
  }
})

test('[web-client/R49-S4] "Results" writes the user id, and the results page is named by that state', async () => {
  // given the lessons page of a signed-in teacher, the results requests held
  const results = {
    'GET teacher/courses/c1': () => held().response,
    'GET teacher/courses/c1/students/s1/lessons/l1/answers': () =>
      held().response,
  }
  backend(results)
  render(
    <MemoryRouter initialEntries={[{ pathname: PATH, state: linkState }]}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  )

  // when "Results" is activated
  fireEvent.click(
    await screen.findByRole('link', { name: 'Results: Greetings' }),
  )

  // then the state carries the names and the user id, and the page shows them at once
  await heading('Results: Greetings')
  const written = JSON.parse(screen.getByTestId('location').textContent!)
    .state as unknown
  expect(written).toEqual({
    lessonTitle: 'Greetings',
    studentName: 'Anna Smith',
    userId: '1',
  })
  expect(screen.getByRole('link', { name: 'Back: Anna Smith' })).toBeTruthy()
  cleanup()

  // and so on two remounts of the written state, as after a reload
  for (const run of ['reload', 'second remount']) {
    backend(results)
    const view = open(written, `${PATH}/lessons/l1`)
    await heading('Results: Greetings')
    expect(
      screen.getByRole('link', { name: 'Back: Anna Smith' }),
      run,
    ).toBeTruthy()
    view.unmount()
  }
})

test.each([
  ['success', () => json(lessonList)],
  ['failure', () => problem(500, 'INTERNAL_ERROR')],
  ['404', () => problem(404, 'NOT_FOUND')],
] as const)(
  '[web-course-students/R3-S15] A retry leaves focus where the teacher moved it (%s)',
  async (outcome, answer) => {
    // given a failed load and a held retry
    backend({ [LESSONS]: () => problem(500, 'INTERNAL_ERROR') })
    open(linkState)
    await screen.findByRole('alert')
    const retry = held()
    backend({ [LESSONS]: () => retry.response })

    // when the teacher moves to "Courses" before the answer
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    const link = within(
      screen.getByRole('navigation', { name: en.rail.label }),
    ).getByRole('link', { name: en.rail.courses })
    link.focus()
    retry.release(answer())

    // then focus stays there and the answer is shown
    if (outcome === 'success') {
      await screen.findByRole('table', { name: a.tableLabel })
    } else if (outcome === 'failure') {
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toContain(a.loadFailed)
    } else {
      await screen.findByText(a.notAssigned)
      expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    }
    expect(document.activeElement).toBe(link)
  },
)

test('A retry answered 404 while focus stayed focuses the h1', async () => {
  // given a failed load
  backend({ [LESSONS]: () => problem(500, 'INTERNAL_ERROR') })
  open(linkState)
  await screen.findByRole('alert')
  backend({ [LESSONS]: () => problem(404, 'NOT_FOUND') })

  // when "Try again" is pressed and focus stays on it
  tryAgain().focus()
  fireEvent.click(tryAgain())

  // then the not-assigned state is shown with focus on the h1
  await screen.findByText(a.notAssigned)
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
})

// ---- Result counts (web-course-students R11, web-student-content R13 teacher half) ----

type Entry = { id: string; counts: ReturnType<typeof counts> }

function progressOf(entries: Entry[], total: ReturnType<typeof counts>) {
  return {
    lessons: entries.map(({ id, counts: entryCounts }) => {
      const source = lessonList.find((item) => item.id === id) ?? {
        title: 'Removed',
        position: 9,
        open: false,
      }
      return {
        lessonId: id,
        title: source.title,
        position: source.position,
        open: source.open,
        ...entryCounts,
      }
    }),
    total,
  }
}

const GREETINGS = counts(2, 1, 1, 1)
const MARKET = counts(2, 0, 0, 0)
const TOTAL = counts(4, 1, 1, 1)
const shown = () =>
  progressOf(
    [
      { id: 'l1', counts: GREETINGS },
      { id: 'l2', counts: MARKET },
      { id: 'l3', counts: counts(0, 0, 0, 0) },
    ],
    TOTAL,
  )

function itemTexts(list: HTMLElement) {
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent!.replace(/\s+/g, ' ').trim())
}

function rowList(title: string) {
  return within(rowOf(title)).queryByRole('list')
}

const noProgressText = () => {
  expect(screen.queryByText(en.courseProgress.loading)).toBeNull()
  expect(screen.queryByText(en.courseProgress.loadFailed)).toBeNull()
  expect(screen.queryByText(en.courseProgress.total.teacher)).toBeNull()
}

test('[web-course-students/R11-S1] Each row shows the four counts under its title', async () => {
  // given the lessons request is held while the progress answers
  const lessonsAnswer = held()
  backend({
    [LESSONS]: () => lessonsAnswer.response as unknown as Response,
    [PROGRESS]: () => json(shown()),
  })
  open(linkState)

  // then the progress is asked for with the same ids, before the lessons are answered
  await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
  expect(calls(LESSONS)).toHaveLength(1)
  lessonsAnswer.release(json(lessonList))
  await screen.findByRole('table', { name: a.tableLabel })

  // and the row lists the four counts in order, as text with an aria-hidden icon
  const list = rowList('Greetings')!
  expect(itemTexts(list)).toEqual([
    'Correct 2',
    'Not correct 1',
    'Waiting for the teacher 1',
    'Not answered 1',
  ])
  const icons = list.querySelectorAll('svg')
  expect(icons).toHaveLength(4)
  icons.forEach((icon) => expect(icon.getAttribute('aria-hidden')).toBe('true'))
  expect(calls(PROGRESS)).toHaveLength(1)

  // and the counts stand in the primary cell, the buttons stay in place
  const row = rowOf('Greetings')
  expect(row.contains(list)).toBe(true)
  expect(
    within(row).getByRole('button', { name: 'Open lesson: Greetings' }),
  ).toBeTruthy()
  expect(
    within(row).getByRole('link', { name: 'Results: Greetings' }),
  ).toBeTruthy()
  cleanup()

  // and in Russian the words are Russian
  const { default: i18n } = await import('../i18n')
  await i18n.changeLanguage('ru')
  backend({ [PROGRESS]: () => json(shown()) })
  open(linkState)
  await screen.findByRole('table')
  expect(itemTexts(rowList('Greetings')!)).toEqual(
    [
      ru.studentLesson.result.correct + ' 2',
      ru.studentLesson.result.wrong + ' 1',
      ru.studentLesson.result.unchecked + ' 1',
      ru.courseProgress.unanswered + ' 1',
    ].map((text) => text.replace(/\s+/g, ' ')),
  )
  await i18n.changeLanguage('en')
})

test('[web-course-students/R11-S2] A zero count is shown', async () => {
  // given a row whose last three counts are 0
  backend({ [PROGRESS]: () => json(shown()) })

  // when the teacher opens the page
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then all four are shown, zeros included
  const list = rowList('At the market')!
  expect(itemTexts(list)).toEqual([
    'Correct 2',
    'Not correct 0',
    'Waiting for the teacher 0',
    'Not answered 0',
  ])
  const numbers = list.querySelectorAll('li > span:last-child')
  expect(new Set([...numbers].map((node) => node.className)).size).toBe(1)
})

test('[web-course-students/R11-S3] A lesson with nothing to answer shows no counts', async () => {
  // given a progress entry of "Past simple" with answerable 0
  backend({ [PROGRESS]: () => json(shown()) })

  // when the teacher opens the page
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then it shows its title and buttons and no counts, the others and the total do
  expect(rowList('Past simple')).toBeNull()
  expect(
    within(rowOf('Past simple')).getByRole('button', {
      name: 'Open lesson: Past simple',
    }),
  ).toBeTruthy()
  expect(rowList('Greetings')).toBeTruthy()
  expect(
    screen.getByRole('list', { name: en.courseProgress.total.teacher }),
  ).toBeTruthy()
})

test('[web-course-students/R11-S4] The total for the course stands above the table', async () => {
  // given a total of 7 answerable
  backend({ [PROGRESS]: () => json(shown()) })

  // when the teacher opens the page
  open(linkState)
  const table = await screen.findByRole('table', { name: a.tableLabel })

  // then the label and the four counts stand after the h1 and before the table
  const total = screen.getByRole('list', {
    name: en.courseProgress.total.teacher,
  })
  expect(itemTexts(total)).toEqual([
    'Correct 4',
    'Not correct 1',
    'Waiting for the teacher 1',
    'Not answered 1',
  ])
  const label = screen.getByText(en.courseProgress.total.teacher)
  expect(
    h1().compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    label.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  // and no count of open lessons is shown
  expect(screen.queryByText(/open lessons/i)).toBeNull()
  cleanup()

  // and with a total of 0 answerable no total and no row counts are shown
  backend({ [PROGRESS]: () => json(progressOf([], counts(0, 0, 0, 0))) })
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })
  expect(screen.queryByText(en.courseProgress.total.teacher)).toBeNull()
  expect(within(screen.getByRole('table')).queryByRole('list')).toBeNull()
})

test('[web-course-students/R11-S5] A closed lesson shows its counts', async () => {
  // given "Greetings" is closed and has counts
  backend({ [PROGRESS]: () => json(shown()) })

  // when the teacher opens the page
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then the row shows the badge "Closed" and its counts
  const row = rowOf('Greetings')
  expect(within(row).getByText(a.state.closed)).toBeTruthy()
  expect(itemTexts(rowList('Greetings')!)[0]).toBe('Correct 2')
})

test('[web-course-students/R11-S6] A line says that progress is loading', async () => {
  // given the progress request is held
  const progressAnswer = held()
  backend({ [PROGRESS]: () => progressAnswer.response as unknown as Response })

  // when the teacher opens the page
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then every row and button shows without counts, with the muted line and no spinner
  expect(screen.getByText(en.courseProgress.loading)).toBeTruthy()
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(within(screen.getByRole('table')).queryByRole('list')).toBeNull()
  expect(rowButtons()).toHaveLength(6)
  rowButtons().forEach((button) =>
    expect(button.getAttribute('aria-disabled')).not.toBe('true'),
  )

  // when the answer arrives
  progressAnswer.release(json(shown()))

  // then the line is replaced by the total and the rows gain counts
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })
  expect(screen.queryByText(en.courseProgress.loading)).toBeNull()
  expect(rowList('Greetings')).toBeTruthy()
})

test.each([
  ['500', () => problem(500, 'INTERNAL_ERROR')],
  ['404', () => problem(404, 'NOT_FOUND')],
])(
  '[web-course-students/R11-S7] A failed progress request (%s) shows an error and keeps the list usable',
  async (_name, answer) => {
    // given the progress request fails
    backend({ [PROGRESS]: answer, [PUT_L1]: noContent })

    // when the teacher opens the page
    open(linkState)
    await screen.findByRole('table', { name: a.tableLabel })
    const alert = await screen.findByRole('alert')

    // then the alert and "Try again" show, no counts, and no other alert
    expect(alert.textContent).toContain(en.courseProgress.loadFailed)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(tryAgain().getAttribute('aria-disabled')).toBeNull()
    expect(within(screen.getByRole('table')).queryByRole('list')).toBeNull()

    // and a lesson can be opened with the status of R3
    fireEvent.click(await rowButton('Open lesson: Greetings'))
    await waitFor(() => expect(calls(PUT_L1)).toHaveLength(1))
    await waitFor(() => expect(statusTexts().join()).toContain('Greetings'))
    expect(
      within(rowOf('Greetings')).getByRole('link', {
        name: 'Results: Greetings',
      }),
    ).toBeTruthy()
  },
)

test.each([
  ['success', () => json(shown())],
  ['failure', () => problem(500, 'INTERNAL_ERROR')],
])(
  '[web-course-students/R11-S8] Try again on the progress error asks again (%s)',
  async (outcome, answer) => {
    // given the progress error and a held second request
    backend({ [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
    open(linkState)
    await screen.findByRole('alert')
    const retry = held()
    backend({ [PROGRESS]: () => retry.response as unknown as Response })

    // when "Try again" is pressed
    tryAgain().focus()
    fireEvent.click(tryAgain())

    // then it is aria-disabled, one request is sent and the lessons are not requested again
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    expect(calls(PROGRESS)).toHaveLength(2)
    expect(calls(LESSONS)).toHaveLength(1)
    retry.release(answer())

    if (outcome === 'success') {
      // then the total and the counts replace the error and focus goes to the h1
      await screen.findByRole('list', { name: en.courseProgress.total.teacher })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(rowList('Greetings')).toBeTruthy()
      await waitForFocus(h1())
    } else {
      // and on a failure the alert stays and focus stays on the button
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toContain(
        en.courseProgress.loadFailed,
      )
      await waitForFocus(tryAgain())
    }
  },
)

test('[web-course-students/R11-S8] Focus the teacher moved stays moved after the retry', async () => {
  // given the progress error and a held retry
  backend({ [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
  open(linkState)
  await screen.findByRole('alert')
  const retry = held()
  backend({ [PROGRESS]: () => retry.response as unknown as Response })
  tryAgain().focus()
  fireEvent.click(tryAgain())
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
  )

  // when the teacher moves focus to a row button and the answer arrives
  const button = await rowButton('Open lesson: Greetings')
  button.focus()
  retry.release(json(shown()))
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })

  // then focus stays there
  expect(document.activeElement).toBe(button)
})

test("[web-course-students/R11-S9] The list's Try again asks for progress again", async () => {
  // given the lessons request failed
  let failing = true
  backend({
    [LESSONS]: () =>
      failing ? problem(500, 'INTERNAL_ERROR') : json(lessonList),
    [PROGRESS]: () => json(shown()),
  })
  open(linkState)
  await screen.findByText(a.loadFailed)
  // then no progress state is shown
  noProgressText()

  // when "Try again" is pressed
  failing = false
  fireEvent.click(tryAgain())

  // then both are requested again, the counts and the total show and focus is on the h1
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })
  expect(rowList('Greetings')).toBeTruthy()
  expect(calls(LESSONS)).toHaveLength(2)
  expect(calls(PROGRESS)).toHaveLength(2)
  await waitForFocus(h1())
  cleanup()

  // and an empty course shows no progress state
  backend({ [LESSONS]: () => json([]), [PROGRESS]: () => json(shown()) })
  open(linkState)
  await screen.findByText(a.empty)
  noProgressText()
  cleanup()

  // and when "Open" ends in the not-assigned state the total and the counts go with the table
  let reloads = 0
  backend({
    [LESSONS]: () =>
      reloads++ === 0 ? json(lessonList) : problem(404, 'NOT_FOUND'),
    [PROGRESS]: () => json(shown()),
    [PUT_L1]: () => problem(404, 'NOT_FOUND'),
  })
  open(linkState)
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })
  fireEvent.click(await rowButton('Open lesson: Greetings'))
  await screen.findByText(a.notAssigned)
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByRole('list')).toBeNull()
  noProgressText()
})

test('[web-course-students/R11-S10] A lesson that only one answer has gets no counts', async () => {
  // given the progress holds "Removed", which the list lacks, and lacks "At the market"
  backend({
    [PROGRESS]: () =>
      json(
        progressOf(
          [
            { id: 'l1', counts: GREETINGS },
            { id: 'gone', counts: counts(1, 0, 0, 0) },
          ],
          TOTAL,
        ),
      ),
  })

  // when the teacher opens the page
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then "Greetings" has counts, the others none, no row "Removed", and no error
  expect(rowList('Greetings')).toBeTruthy()
  expect(rowList('At the market')).toBeNull()
  expect(screen.queryByText('Removed')).toBeNull()
  expect(screen.getAllByRole('row').length).toBe(1 + lessonList.length)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-course-students/R11-S11] Open and Close do not refresh the counts', async () => {
  // given the counts are shown
  backend({ [PROGRESS]: () => json(shown()), [PUT_L3]: noContent })
  open(linkState)
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })

  // when "Open" on "Past simple" is answered
  fireEvent.click(await rowButton('Open lesson: Past simple'))
  await rowButton('Close lesson: Past simple')

  // then no further progress request is sent and the counts stay
  expect(calls(PROGRESS)).toHaveLength(1)
  expect(itemTexts(rowList('Greetings')!)[0]).toBe('Correct 2')
  expect(
    itemTexts(
      screen.getByRole('list', { name: en.courseProgress.total.teacher }),
    )[0],
  ).toBe('Correct 4')
})

test('[web-course-students/R11-S12] The counts do not rely on colour', async () => {
  // given the counts are shown
  backend({ [PROGRESS]: () => json(shown()) })
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })

  // then every item has word and number as text, and icons of four shapes, aria-hidden
  const list = rowList('Greetings')!
  list.querySelectorAll('li').forEach((item) => {
    expect(item.textContent).toMatch(/\S+\s\d+$/)
  })
  const shapes = [...list.querySelectorAll('svg')].map((icon) => icon.innerHTML)
  expect(new Set(shapes).size).toBe(4)

  // and the existing row content keeps its names, and counts are no tab stops
  const row = rowOf('Greetings')
  expect(within(row).getByText(a.state.closed)).toBeTruthy()
  expect(
    within(row).getByRole('link', { name: 'Results: Greetings' }),
  ).toBeTruthy()
  expect(
    within(row).getByRole('button', { name: 'Open lesson: Greetings' }),
  ).toBeTruthy()
  expect(list.querySelectorAll('a, button, [tabindex]')).toHaveLength(0)
  const total = screen.getByRole('list', {
    name: en.courseProgress.total.teacher,
  })
  expect(total.querySelectorAll('a, button, [tabindex]')).toHaveLength(0)
})

test('[web-course-students/R11-S13] A progress answer that comes before the list shows nothing yet', async () => {
  // given the lessons request is held and the progress answers 200
  const lessonsAnswer = held()
  backend({
    [LESSONS]: () => lessonsAnswer.response as unknown as Response,
    [PROGRESS]: () => json(shown()),
  })
  open(linkState)
  await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
  await new Promise((resolve) => setTimeout(resolve, 20))

  // then only the loading state is shown
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  noProgressText()
  expect(screen.queryByRole('list')).toBeNull()

  // when the list arrives the counts and the total show
  lessonsAnswer.release(json(lessonList))
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })
  expect(rowList('Greetings')).toBeTruthy()
  cleanup()

  // and with a failing progress the alert shows once the list arrives
  const later = held()
  backend({
    [LESSONS]: () => later.response as unknown as Response,
    [PROGRESS]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open(linkState)
  await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.queryByRole('alert')).toBeNull()
  later.release(json(lessonList))
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courseProgress.loadFailed,
  )
  cleanup()

  // and a failed list shows its own error alone, whatever the progress answered
  fetchMock.mockReset()
  for (const answer of [
    () => json(shown()),
    () => problem(500, 'INTERNAL_ERROR'),
  ]) {
    backend({
      [LESSONS]: () => problem(500, 'INTERNAL_ERROR'),
      [PROGRESS]: answer,
    })
    const view = open(linkState)
    await screen.findByText(a.loadFailed)
    await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    noProgressText()
    view.unmount()
    fetchMock.mockReset()
  }

  // and a not-assigned student shows the state of R3 alone
  backend({
    [STUDENTS]: () => problem(404, 'NOT_FOUND'),
    [PROGRESS]: () => json(shown()),
  })
  open()
  await screen.findByText(a.notAssigned)
  noProgressText()
  expect(screen.queryByRole('list')).toBeNull()
})

test('[web-course-students/R11-S14] A session end or refusal on the progress request is handled as on the other requests', async () => {
  // given the progress answers 401
  backend({ [PROGRESS]: () => problem(401, 'UNAUTHENTICATED') })

  // when the teacher opens the page
  open(linkState)

  // then the login page shows and no progress alert
  expect(await heading(en.login.title)).toBeTruthy()
  expect(screen.queryByText(en.courseProgress.loadFailed)).toBeNull()
  cleanup()
  fetchMock.mockReset()

  // and a 403 shows the progress error with the table usable
  backend({ [PROGRESS]: () => problem(403, 'FORBIDDEN') })
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courseProgress.loadFailed,
  )
  expect(rowButtons().length).toBeGreaterThan(0)
  cleanup()
  fetchMock.mockReset()

  // and a 401 on the retry ends the session too
  backend({ [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
  open(linkState)
  await screen.findByRole('alert')
  backend({ [PROGRESS]: () => problem(401, 'UNAUTHENTICATED') })
  fireEvent.click(tryAgain())
  expect(await heading(en.login.title)).toBeTruthy()
})

test('[web-student-content/R13-S1] The counts read in Russian on the teacher page', async () => {
  // given the UI language ru
  const { default: i18n } = await import('../i18n')
  await i18n.changeLanguage('ru')
  const norm = (text: string) => text.replace(/\s+/g, ' ').trim()
  backend({ [PROGRESS]: () => json(shown()) })

  // when the page is opened
  open(linkState)
  await screen.findByRole('table')

  // then the total label and the items are Russian
  const total = screen.getByRole('list', {
    name: ru.courseProgress.total.teacher,
  })
  expect(itemTexts(total)).toEqual([
    norm(`${ru.studentLesson.result.correct} 4`),
    norm(`${ru.studentLesson.result.wrong} 1`),
    norm(`${ru.studentLesson.result.unchecked} 1`),
    norm(`${ru.courseProgress.unanswered} 1`),
  ])
  cleanup()

  // and the loading line and the error are Russian, with the Russian button
  const progressAnswer = held()
  backend({ [PROGRESS]: () => progressAnswer.response as unknown as Response })
  open(linkState)
  await screen.findByRole('table')
  expect(screen.getByText(ru.courseProgress.loading)).toBeTruthy()
  cleanup()
  backend({ [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
  open(linkState)
  expect((await screen.findByRole('alert')).textContent).toContain(
    ru.courseProgress.loadFailed,
  )
  expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBeTruthy()
  await i18n.changeLanguage('en')
})

// The look of the counts, read from the style files like the R2-S1 test of the course page.
function countsCss() {
  const read = (name: string) =>
    `\n${readFileSync(join(import.meta.dirname, '../ui', name), 'utf8')}`
  const rule = (css: string, selector: string) =>
    new RegExp(`\\n\\.${selector} \\{([^}]*)\\}`).exec(css)![1]
  const counts = read('ProgressCounts.module.css')
  const total = read('ProgressTotal.module.css')
  return { counts, total, rule }
}

test('[web-course-students/R11-S1] The counts line of a row is small, the words muted and the numbers strong', async () => {
  backend({ [PROGRESS]: () => json(shown()) })
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })
  const list = rowList('Greetings')!
  const first = list.querySelector('li')!
  const word = first.querySelector('span:first-of-type')!
  const number = first.querySelector('span:last-of-type')!

  // then the line is the small one, the word is muted and the number is strong
  expect(list.className).toContain('small')
  expect(list.className).not.toContain('base')
  expect(word.textContent).toBe('Correct')
  expect(word.className).toContain('word')
  expect(number.className).toContain('number')
  const { counts, rule } = countsCss()
  expect(rule(counts, 'small')).toContain('font-size: var(--text-small)')
  expect(rule(counts, 'small')).toContain(
    'line-height: var(--line-height-small)',
  )
  expect(rule(counts, 'word')).toContain('color: var(--color-text-muted)')
  expect(rule(counts, 'number')).toContain('font-weight: var(--weight-strong)')
})

test('[web-course-students/R11-S4] The total is a plain base-size line before the status line', async () => {
  backend({ [PROGRESS]: () => json(shown()) })
  open(linkState)
  await screen.findByRole('table', { name: a.tableLabel })
  const total = screen.getByRole('list', {
    name: en.courseProgress.total.teacher,
  })
  const label = screen.getByText(en.courseProgress.total.teacher)

  // then the list is the base one and the line has no box
  expect(total.className).toContain('base')
  expect(total.className).not.toContain('small')
  const { counts, total: totalCss, rule } = countsCss()
  expect(rule(counts, 'base')).toContain('font-size: var(--text-base)')
  for (const css of [rule(totalCss, 'total'), rule(totalCss, 'label')]) {
    expect(css).not.toMatch(/background|border|box-shadow|padding/)
  }
  expect(rule(totalCss, 'label')).toContain('font-size: var(--text-base)')
  // and it comes before the status line
  const status = document.querySelector('[role="status"]')!
  expect(
    label.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})
