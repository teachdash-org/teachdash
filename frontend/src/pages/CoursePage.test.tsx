import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  MemoryRouter,
  useLocation,
  type InitialEntry,
  type Location,
} from 'react-router'
import { useLayoutEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import { waitForFocus } from '../test-focus'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'
import { emptyStatuses, statusTexts } from '../test-status'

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

function problem(status: number, code: string, errors?: unknown[]) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const teacher = {
  id: '1',
  name: 'Anna Smith',
  email: 'anna@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: null,
}

function lesson(id: string, title: string, position: number) {
  return { id, title, position, createdAt: '', updatedAt: '' }
}

const greetings = lesson('l1', 'Greetings', 1)
const market = lesson('l2', 'At the market', 2)
const past = lesson('l3', 'Past simple', 3)

type Route = (init: RequestInit) => Response | Promise<Response>

// Answers by "METHOD path" (the lessons list is "GET teacher/courses/c1/lessons").
function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (routes[key]) {
      return Promise.resolve(routes[key](init))
    }
    if (key === 'GET me') {
      return Promise.resolve(json(teacher))
    }
    if (key === 'GET teacher/courses/c1') {
      return Promise.resolve(json(course))
    }
    if (key === 'GET teacher/courses/c1/lessons') {
      return Promise.resolve(json([greetings, market]))
    }
    if (key === 'GET teacher/courses/c1/students') {
      return Promise.resolve(json([]))
    }
    // The delete dialogs' affected-student count: no student, so the dialog looks as before.
    if (key.startsWith('GET ') && key.endsWith('/delete-impact')) {
      return Promise.resolve(json({ affectedStudents: 0 }))
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
}

function calls(method: string, path: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      String(call[0]) === `/api/${path}` &&
      ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method,
  )
}

function bodyOf(call: unknown[]) {
  return JSON.parse((call[1] as RequestInit).body as string) as unknown
}

function open(entry: InitialEntry = '/teacher/courses/c1') {
  window.history.replaceState(null, '', '/teacher/courses/c1')
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <App />
    </MemoryRouter>,
  )
}

const LESSONS = 'teacher/courses/c1/lessons'

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { response, release }
}

// The path as "calls" reads it.
const LESSONS_PATH = 'teacher/courses/c1/lessons'

function heading() {
  return screen.getByRole('heading', { level: 1 })
}

function addButton() {
  return screen.findByRole<HTMLButtonElement>('button', {
    name: en.lessons.add,
  })
}

function rows() {
  const table = screen.getByRole('table', { name: en.lessons.tableLabel })
  return within(table).getAllByRole('row').slice(1)
}

function rowTitles() {
  return rows().map((row) => within(row).getAllByRole('cell')[0].textContent)
}

async function tableLoaded() {
  await screen.findByRole('table', { name: en.lessons.tableLabel })
}

function titleField() {
  return screen.getByLabelText<HTMLInputElement>(en.lessons.create.titleLabel)
}

function type(value: string) {
  fireEvent.change(titleField(), { target: { value } })
}

async function openCreate() {
  fireEvent.click(await addButton())
  return screen.findByRole('dialog')
}

function submitCreate() {
  fireEvent.click(
    screen.getByRole('button', { name: en.lessons.create.submit }),
  )
}

async function openRename(title: string) {
  const opener = await screen.findByRole<HTMLButtonElement>('button', {
    name: `Rename: ${title}`,
  })
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

function submitRename() {
  fireEvent.click(
    screen.getByRole('button', { name: en.lessons.rename.submit }),
  )
}

test('[web-content-structure/R5-S2] Each lesson is shown in order with its position and actions', async () => {
  backend({ [`GET ${LESSONS}`]: () => json([greetings, market, past]) })
  open()
  await tableLoaded()

  const table = screen.getByRole('table', { name: en.lessons.tableLabel })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual([en.lessons.columns.title, en.lessons.columns.actions])
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Past simple'])
  const [first] = rows()
  expect(
    within(first)
      .getAllByRole('button')
      .map((button) => [button.textContent, button.getAttribute('aria-label')]),
  ).toEqual([
    ['Rename', 'Rename: Greetings'],
    ['Copy', 'Copy: Greetings'],
    ['Up', 'Up: Greetings'],
    ['Down', 'Down: Greetings'],
    ['Delete', 'Delete: Greetings'],
  ])
  // The title is the only link of the row: it opens the lesson page.
  const links = within(first).getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['Greetings'])
  expect(links[0].getAttribute('href')).toBe('/teacher/courses/c1/lessons/l1')
  expect(heading().textContent).toBe('English B1')
  expect(screen.queryByText(/\b3\b/, { selector: 'h1 *' })).toBeNull()
})

test('[web-content-structure/R5-S3] The title is shown at once on a deep link', async () => {
  for (const entry of [
    '/teacher/courses/c1',
    {
      pathname: '/teacher/courses/c1',
      state: { title: 'English B1', userId: teacher.id },
    },
  ]) {
    const courseRequest = held()
    const list = held()
    backend({
      'GET teacher/courses/c1': () => courseRequest.response,
      [`GET ${LESSONS}`]: () => list.response,
    })
    open(entry)

    expect(await screen.findByText(en.ui.loading)).toBeTruthy()
    expect(heading().textContent).toBe(
      typeof entry === 'string' ? en.lessons.pageTitleFallback : 'English B1',
    )
    expect(screen.queryByRole('button', { name: en.lessons.add })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    courseRequest.release(json({ ...course, title: 'English B1 (real)' }))
    list.release(json([greetings]))
    await tableLoaded()
    expect(heading().textContent).toBe('English B1 (real)')
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R5-S4] A course without lessons', async () => {
  backend({ [`GET ${LESSONS}`]: () => json([]) })
  open()

  expect(await screen.findByText(en.lessons.empty)).toBeTruthy()
  expect(await addButton()).toBeTruthy()
  expect(screen.getAllByRole('button', { name: en.lessons.add })).toHaveLength(
    1,
  )
  expect(screen.queryByRole('table')).toBeNull()
})

test('[web-content-structure/R5-S5] A failed load can be retried', async () => {
  const runs = [
    {
      entry: '/teacher/courses/c1',
      failing: `GET ${LESSONS}`,
      heading: 'English B1',
    },
    {
      entry: {
        pathname: '/teacher/courses/c1',
        state: { title: 'English B1', userId: teacher.id },
      },
      failing: 'GET teacher/courses/c1',
      heading: 'English B1',
    },
    {
      entry: '/teacher/courses/c1',
      failing: 'GET teacher/courses/c1',
      heading: en.lessons.pageTitleFallback,
    },
    {
      entry: {
        pathname: '/teacher/courses/c1',
        state: { title: 'English B1', userId: teacher.id },
      },
      failing: `GET ${LESSONS}`,
      heading: 'English B1',
    },
  ]
  for (const run of runs) {
    let failing = true
    backend({
      [run.failing]: () =>
        failing
          ? problem(500, 'INTERNAL_ERROR')
          : json(run.failing.endsWith('lessons') ? [greetings] : course),
    })
    open(run.entry)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(en.lessons.loadFailed)
    expect(heading().textContent).toBe(run.heading)
    expect(screen.queryByRole('button', { name: en.lessons.add })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    failing = false
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    await tableLoaded()
    expect(await addButton()).toBeTruthy()
    expect(heading().textContent).toBe('English B1')
    cleanup()
    fetchMock.mockReset()
  }
})

// Presses "Try again" and checks the pending state: the alert and that same button stay,
// aria-disabled and focused, and a second press sends nothing.
async function pressRetry(button: HTMLButtonElement) {
  const sent = calls('GET', LESSONS_PATH).length
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('true'))
  expect(button.disabled).toBe(false)
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(button)
  expect(screen.getByRole('alert').textContent).toContain(en.lessons.loadFailed)
  fireEvent.click(button)
  expect(calls('GET', LESSONS_PATH)).toHaveLength(sent + 1)
  expect(document.activeElement).toBe(button)
}

// The retry that failed too: the same button, not pending, with focus still on it.
async function expectFailedAgain(button: HTMLButtonElement) {
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull())
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(button)
  expect(screen.getByRole('alert').textContent).toContain(en.lessons.loadFailed)
  expect(document.activeElement).toBe(button)
}

function retryButton() {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
}

test('[web-content-structure/R5-S5] A pending retry keeps the error and focus, then focuses "Add lesson"', async () => {
  let list: () => Response | Promise<Response> = () =>
    problem(500, 'INTERNAL_ERROR')
  backend({ [`GET ${LESSONS}`]: () => list() })
  open()
  await screen.findByRole('alert')
  const retry = retryButton()

  const failed = held()
  list = () => failed.response
  await pressRetry(retry)
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  failed.release(problem(500, 'INTERNAL_ERROR'))
  await expectFailedAgain(retry)

  const answered = held()
  list = () => answered.response
  await pressRetry(retry)
  answered.release(json([greetings]))
  await tableLoaded()
  expect(screen.queryByRole('alert')).toBeNull()
  const add = await addButton()
  await waitFor(() => expect(document.activeElement).toBe(add))
  cleanup()
  fetchMock.mockReset()

  // focus moved while the retry is pending stays where it is
  list = () => problem(500, 'INTERNAL_ERROR')
  backend({ [`GET ${LESSONS}`]: () => list() })
  open()
  await screen.findByRole('alert')
  const last = held()
  list = () => last.response
  await pressRetry(retryButton())
  const elsewhere = screen.getByRole('link', { name: en.rail.courses })
  elsewhere.focus()
  last.release(json([greetings]))
  await tableLoaded()
  expect(document.activeElement).toBe(elsewhere)
})

test('[web-content-structure/R5-S5] A retry answered under a submitting dialog leaves focus to its opener', async () => {
  // given a failed reload after a move, a held retry and a held rename
  let list: () => Response | Promise<Response> = lists(three, 500)
  const renamed = held()
  backend({
    [`GET ${LESSONS}`]: () => list(),
    [`PATCH ${LESSONS}/l2/position`]: () => json(market),
    [`PATCH ${LESSONS}/l1`]: () => renamed.response,
  })
  open()
  await tableLoaded()
  press('Down', 'At the market')
  await screen.findByText(en.lessons.loadFailed)
  const answered = held()
  list = () => answered.response
  await pressRetry(retryButton())
  const opener = rowButtonFor('Rename', 'Greetings')
  opener.focus()
  await openRename('Greetings')
  submitRename()
  // a browser drops the focus of the now disabled control; jsdom keeps it
  ;(document.activeElement as HTMLElement).blur()

  // when the retry answers first and then the rename does
  answered.release(json(three))
  await waitFor(() =>
    expect(screen.queryByText(en.lessons.loadFailed)).toBeNull(),
  )
  renamed.release(json(greetings))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  // then
  await waitForFocus(() => rowButtonFor('Rename', 'Greetings'))
})

test('[web-content-structure/R5-S5] A lesson created or renamed while a retry is pending ends the pending state', async () => {
  const actions = [
    async () => {
      fireEvent.click(await addButton())
      await screen.findByRole('dialog')
      type('Past simple')
      submitCreate()
    },
    async () => {
      await openRename('Greetings')
      type('Hello')
      submitRename()
    },
  ]
  for (const act of actions) {
    // given the reload after a move failed and its retry is held
    let list = lists([greetings, market], 500)
    let answer: () => Response | Promise<Response> = () => list()
    backend({
      [`GET ${LESSONS}`]: () => answer(),
      [`PATCH ${LESSONS}/l2/position`]: () => json(market),
      [`POST ${LESSONS}`]: () => json(past, 201),
      [`PATCH ${LESSONS}/l1`]: () => json(lesson('l1', 'Hello', 1)),
    })
    open()
    await tableLoaded()
    press('Up', 'At the market')
    await screen.findByText(en.lessons.loadFailed)
    const retry = retryButton()
    const late = held()
    answer = () => late.response
    await pressRetry(retry)

    // when a lesson is created or renamed
    await act()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // then the alert and the same button stay, no longer pending
    expect(screen.getByText(en.lessons.loadFailed)).toBeTruthy()
    expect(retryButton()).toBe(retry)
    expect(retry.getAttribute('aria-disabled')).toBeNull()

    // and the late answer is ignored
    const titles = rowTitles()
    late.release(json([past]))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(rowTitles()).toEqual(titles)
    expect(screen.getByText(en.lessons.loadFailed)).toBeTruthy()

    // and a press sends the requests again
    const sent = calls('GET', LESSONS_PATH).length
    list = lists([greetings])
    answer = () => list()
    fireEvent.click(retry)
    await waitFor(() =>
      expect(screen.queryByText(en.lessons.loadFailed)).toBeNull(),
    )
    expect(calls('GET', LESSONS_PATH)).toHaveLength(sent + 1)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R5-S6] An unknown or foreign course is not found', async () => {
  const notFound = () => problem(404, 'NOT_FOUND')
  const runs: Record<string, Route>[] = [
    { 'GET teacher/courses/c1': notFound, [`GET ${LESSONS}`]: notFound },
    { 'GET teacher/courses/c1': notFound },
    { [`GET ${LESSONS}`]: notFound },
    {
      'GET teacher/courses/not-a-uuid': notFound,
      'GET teacher/courses/not-a-uuid/lessons': notFound,
    },
  ]
  for (const [index, routes] of runs.entries()) {
    backend(routes)
    open(index === 3 ? '/teacher/courses/not-a-uuid' : undefined)

    expect((await screen.findByRole('alert')).textContent).toContain(
      en.lessons.courseNotFound,
    )
    expect(heading().textContent).toBe(en.lessons.pageTitleFallback)
    // A first load that ends in not-found is not a view change: no focus move.
    expect(document.activeElement).not.toBe(heading())
    expect(
      screen
        .getByRole('link', { name: en.lessons.toCourses })
        .getAttribute('href'),
    ).toBe('/teacher')
    expect(screen.queryByRole('button', { name: en.lessons.add })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('English B1')).toBeNull()
    if (index === 0) {
      fireEvent.click(screen.getByRole('link', { name: en.lessons.toCourses }))
      expect(
        await screen.findByRole('heading', { level: 1, name: en.rail.courses }),
      ).toBeTruthy()
      await waitFor(() => expect(document.activeElement).toBe(heading()))
    }
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R5-S7] The session ends during a request', async () => {
  const unauthenticated = () => problem(401, 'UNAUTHENTICATED')
  const runs: Record<string, Route>[] = [
    { 'GET teacher/courses/c1': unauthenticated },
    { [`GET ${LESSONS}`]: unauthenticated },
    { [`POST ${LESSONS}`]: unauthenticated },
    { [`PATCH ${LESSONS}/l1`]: unauthenticated },
    { [`PATCH ${LESSONS}/l1/position`]: unauthenticated },
    { [`DELETE ${LESSONS}/l1`]: unauthenticated },
  ]
  for (const [index, routes] of runs.entries()) {
    backend(routes)
    open()
    if (index === 2) {
      await openCreate()
      type('Lesson')
      submitCreate()
    } else if (index === 3) {
      await openRename('Greetings')
      submitRename()
    } else if (index === 4) {
      await tableLoaded()
      fireEvent.click(rowButtonFor('Down', 'Greetings'))
    } else if (index === 5) {
      await openDelete('Greetings')
      confirmDelete()
    }
    expect(
      await screen.findByRole('heading', { name: en.login.title }),
    ).toBeTruthy()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R6-S1] The create dialog starts empty', async () => {
  backend()
  open()
  const dialog = await openCreate()

  expect(within(dialog).getByText(en.lessons.create.title)).toBeTruthy()
  expect(titleField().value).toBe('')
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  expect(
    within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter(Boolean),
  ).toEqual([en.lessons.create.cancel, en.lessons.create.submit])
  expect(
    within(dialog)
      .getByRole('button', { name: en.lessons.create.submit })
      .querySelector('svg'),
  ).toBeNull()
})

test('[web-content-structure/R6-S2] A lesson is created and appears last', async () => {
  backend({ [`POST ${LESSONS}`]: () => json(past, 201) })
  open()
  await tableLoaded()
  const add = await addButton()
  await openCreate()
  type('Past simple')
  submitCreate()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(bodyOf(calls('POST', LESSONS)[0])).toEqual({ title: 'Past simple' })
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Past simple'])
  expect(statusTexts()).toEqual(['Lesson “Past simple” added.'])
  await waitFor(() => expect(document.activeElement).toBe(add))
})

test('[web-content-structure/R6-S3] The first lesson replaces the empty state', async () => {
  backend({
    [`GET ${LESSONS}`]: () => json([]),
    [`POST ${LESSONS}`]: () => json(greetings, 201),
  })
  open()
  await screen.findByText(en.lessons.empty)
  await openCreate()
  type('Greetings')
  submitCreate()

  await tableLoaded()
  expect(screen.queryByText(en.lessons.empty)).toBeNull()
  expect(rowTitles()).toEqual(['1Greetings'])
  expect(statusTexts()).toEqual(['Lesson “Greetings” added.'])
})

test('[web-content-structure/R6-S4] Title errors are shown by the backend codes under Title', async () => {
  const runs = [
    { code: 'REQUIRED', value: '' },
    { code: 'TOO_LONG', value: 'x' },
    { code: 'INVALID_FORMAT', value: '!!!' },
  ]
  for (const run of runs) {
    backend({
      [`POST ${LESSONS}`]: () =>
        problem(400, 'VALIDATION_FAILED', [{ field: 'title', code: run.code }]),
    })
    open()
    const dialog = await openCreate()
    type(run.value)
    submitCreate()

    const message = await within(dialog).findByText(
      en.fieldErrors[run.code as keyof typeof en.fieldErrors],
    )
    expect(calls('POST', LESSONS)).toHaveLength(1)
    expect(titleField().getAttribute('aria-invalid')).toBe('true')
    expect(titleField().getAttribute('aria-describedby')).toContain(message.id)
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(titleField().value).toBe(run.value)
    await waitFor(() => expect(document.activeElement).toBe(titleField()))
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R6-S6] The lesson limit is shown as a banner', async () => {
  const many = Array.from({ length: 100 }, (_, index) =>
    lesson(`x${index}`, `Lesson ${index + 1}`, index + 1),
  )
  backend({
    [`GET ${LESSONS}`]: () => json(many),
    [`POST ${LESSONS}`]: () => problem(409, 'LESSON_LIMIT_REACHED'),
  })
  open()
  await tableLoaded()
  const dialog = await openCreate()
  type('Lesson 101')
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.lessons.create.submit,
    }).disabled,
  ).toBe(false)
  submitCreate()

  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.LESSON_LIMIT_REACHED,
  )
  expect(dialog.querySelector('[aria-invalid="true"]')).toBeNull()
  expect(titleField().value).toBe('Lesson 101')
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(rows()).toHaveLength(100)
})

test('[web-content-structure/R6-S7] Another failure shows the generic banner', async () => {
  const answers = [
    () => problem(500, 'INTERNAL_ERROR'),
    () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'title', code: 'SOMETHING_NEW' },
      ]),
  ]
  for (const [index, answer] of answers.entries()) {
    backend({ [`POST ${LESSONS}`]: answer })
    open()
    const dialog = await openCreate()
    type('Past simple')
    submitCreate()

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      index === 0 ? en.errors.INTERNAL_ERROR : en.errors.VALIDATION_FAILED,
    )
    expect(dialog.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(titleField().value).toBe('Past simple')
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R6-S8] The dialog is locked while the request runs', async () => {
  const create = held()
  backend({ [`POST ${LESSONS}`]: () => create.response })
  open()
  const dialog = await openCreate()
  type('Past simple')
  submitCreate()

  const submit = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.lessons.create.submitting,
  })
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  // The idle label stays in the button (hidden), so it keeps its width.
  expect(submit.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    en.lessons.create.submit,
  )
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.lessons.create.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeTruthy()
  create.release(json(past, 201))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('[web-content-structure/R6-S9] Cancel and Escape close the dialog without a request', async () => {
  backend()
  open()
  await tableLoaded()
  const add = await addButton()

  for (const close of ['cancel', 'escape']) {
    const dialog = await openCreate()
    type('Past simple')
    if (close === 'cancel') {
      fireEvent.click(
        within(dialog).getByRole('button', { name: en.lessons.create.cancel }),
      )
    } else {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(add))
  }
  expect(calls('POST', LESSONS)).toHaveLength(0)
  expect(rowTitles()).toEqual(['1Greetings', '2At the market'])
  await openCreate()
  expect(titleField().value).toBe('')
})

test('[web-content-structure/R6-S10] The rename dialog starts with the current title', async () => {
  backend()
  open()
  const { dialog } = await openRename('Greetings')

  expect(within(dialog).getByText(en.lessons.rename.title)).toBeTruthy()
  expect(titleField().value).toBe('Greetings')
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  expect(
    within(dialog)
      .getAllByRole('button')
      .map((button) => button.textContent)
      .filter(Boolean),
  ).toEqual([en.lessons.create.cancel, en.lessons.rename.submit])
})

test('[web-content-structure/R6-S11] A renamed lesson changes in place', async () => {
  backend({
    [`PATCH ${LESSONS}/l2`]: () => json(lesson('l2', 'At the shop', 2)),
  })
  open()
  const { opener } = await openRename('At the market')
  type('At the shop')
  submitRename()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(bodyOf(calls('PATCH', `${LESSONS}/l2`)[0])).toEqual({
    title: 'At the shop',
  })
  expect(rowTitles()).toEqual(['1Greetings', '2At the shop'])
  expect(statusTexts()).toEqual(['Lesson renamed to “At the shop”.'])
  await waitFor(() => expect(document.activeElement).toBe(opener))
})

test('[web-content-structure/R6-S12] Rename errors and the busy state follow the create dialog', async () => {
  backend({
    [`PATCH ${LESSONS}/l1`]: () =>
      problem(400, 'VALIDATION_FAILED', [{ field: 'title', code: 'TOO_LONG' }]),
  })
  open()
  const { dialog } = await openRename('Greetings')
  type('Hi')
  submitRename()
  await within(dialog).findByText(en.fieldErrors.TOO_LONG)
  expect(titleField().getAttribute('aria-invalid')).toBe('true')
  expect(titleField().value).toBe('Hi')
  expect(rowTitles()[0]).toBe('1Greetings')
  await waitFor(() => expect(document.activeElement).toBe(titleField()))
  cleanup()
  fetchMock.mockReset()

  backend({ [`PATCH ${LESSONS}/l1`]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  const second = await openRename('Greetings')
  type('Hi')
  submitRename()
  expect((await within(second.dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(titleField().value).toBe('Hi')
  cleanup()
  fetchMock.mockReset()

  const rename = held()
  backend({ [`PATCH ${LESSONS}/l1`]: () => rename.response })
  open()
  const third = await openRename('Greetings')
  submitRename()
  const submit = await within(third.dialog).findByRole<HTMLButtonElement>(
    'button',
    { name: en.lessons.rename.submitting },
  )
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  expect(submit.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    en.lessons.rename.submit,
  )
  expect(
    within(third.dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  expect(
    within(third.dialog).getByRole<HTMLButtonElement>('button', {
      name: en.lessons.create.cancel,
    }).disabled,
  ).toBe(true)
  fireEvent(third.dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeTruthy()
  rename.release(json(greetings))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

test('[web-content-structure/R6-S13] A lesson that no longer exists', async () => {
  let reloaded = false
  backend({
    [`GET ${LESSONS}`]: () => {
      const answer = json(reloaded ? [market] : [greetings, market])
      reloaded = true
      return answer
    },
    [`PATCH ${LESSONS}/l1`]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await openRename('Greetings')
  submitRename()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessons.errors.gone,
  )
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect(rowTitles()).toEqual(['2At the market'])
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Rename: At the market' }),
    ),
  )
  cleanup()
  fetchMock.mockReset()

  backend({
    [`GET ${LESSONS}`]: () => json([greetings]),
    [`PATCH ${LESSONS}/l1`]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await openRename('Greetings')
  submitRename()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: en.lessons.add }),
    ),
  )
  cleanup()
  fetchMock.mockReset()

  backend({ [`POST ${LESSONS}`]: () => problem(404, 'NOT_FOUND') })
  open()
  await openCreate()
  type('Past simple')
  submitCreate()
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.lessons.courseNotFound,
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText(en.lessons.errors.gone)).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(heading()))
})

test('[web-content-structure/R6-S14] The status is replaced by the next action', async () => {
  backend({
    [`POST ${LESSONS}`]: () => json(past, 201),
    [`PATCH ${LESSONS}/l1`]: () => json(lesson('l1', 'Hello', 1)),
  })
  open()
  await openCreate()
  type('Past simple')
  submitCreate()
  await screen.findByText('Lesson “Past simple” added.')
  expect(statusTexts()).toEqual(['Lesson “Past simple” added.'])

  await openRename('Greetings')
  expect(statusTexts()).toEqual([])
  type('Hello')
  submitRename()
  await waitFor(() =>
    expect(statusTexts()).toEqual(['Lesson renamed to “Hello”.']),
  )
  expect(statusTexts()).toHaveLength(1)
})

test('[web-content-structure/R6-S15] "Add lesson" is offered only once the list has loaded', async () => {
  const list = held()
  backend({ [`GET ${LESSONS}`]: () => list.response })
  open()
  expect(await screen.findByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('button', { name: en.lessons.add })).toBeNull()
  list.release(json([greetings]))
  expect(await addButton()).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  let failing = true
  backend({
    [`GET ${LESSONS}`]: () =>
      failing ? problem(500, 'INTERNAL_ERROR') : json([greetings]),
  })
  open()
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: en.lessons.add })).toBeNull()
  failing = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  expect(await addButton()).toBeTruthy()
})

const three = [greetings, market, past]

function rowButtonFor(kind: string, title: string) {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: `${kind}: ${title}`,
  })
}

function press(kind: string, title: string) {
  fireEvent.click(rowButtonFor(kind, title))
}

// A list that answers with the first entry once, then with the next ones.
function lists(...answers: Array<unknown[] | number>) {
  let index = 0
  return () => {
    const answer = answers[Math.min(index++, answers.length - 1)]
    return typeof answer === 'number'
      ? problem(answer, 'INTERNAL_ERROR')
      : json(answer)
  }
}

test('[web-content-structure/R7-S1] The first row cannot move up and the last cannot move down', async () => {
  backend({ [`GET ${LESSONS}`]: () => json(three) })
  open()
  await tableLoaded()

  expect(rowButtonFor('Up', 'Greetings').disabled).toBe(true)
  expect(rowButtonFor('Down', 'Greetings').disabled).toBe(false)
  expect(rowButtonFor('Up', 'At the market').disabled).toBe(false)
  expect(rowButtonFor('Down', 'At the market').disabled).toBe(false)
  expect(rowButtonFor('Up', 'Past simple').disabled).toBe(false)
  expect(rowButtonFor('Down', 'Past simple').disabled).toBe(true)
  cleanup()
  fetchMock.mockReset()

  backend({ [`GET ${LESSONS}`]: () => json([greetings]) })
  open()
  await tableLoaded()
  expect(rowButtonFor('Up', 'Greetings').disabled).toBe(true)
  expect(rowButtonFor('Down', 'Greetings').disabled).toBe(true)
})

test('[web-content-structure/R7-S2] A lesson moves down by one position', async () => {
  backend({
    [`GET ${LESSONS}`]: lists(three, [
      greetings,
      lesson('l3', 'Past simple', 2),
      lesson('l2', 'At the market', 3),
    ]),
    [`PATCH ${LESSONS}/l2/position`]: () =>
      json(lesson('l2', 'At the market', 3)),
  })
  open()
  await tableLoaded()
  press('Down', 'At the market')

  await waitFor(() =>
    expect(rowTitles()).toEqual([
      '1Greetings',
      '2Past simple',
      '3At the market',
    ]),
  )
  expect(bodyOf(calls('PATCH', `${LESSONS}/l2/position`)[0])).toEqual({
    position: 3,
  })
  expect(calls('GET', LESSONS)).toHaveLength(2)
  expect(statusTexts()).toEqual(['“At the market” moved to position 3 of 3.'])
  // "Down" is now disabled, so focus is on "Up".
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Up', 'At the market')),
  )
})

test('[web-content-structure/R7-S3] A lesson moves up and focus follows the enabled button', async () => {
  backend({
    [`GET ${LESSONS}`]: lists(
      [greetings, market],
      [lesson('l2', 'At the market', 1), lesson('l1', 'Greetings', 2)],
    ),
    [`PATCH ${LESSONS}/l2/position`]: () =>
      json(lesson('l2', 'At the market', 1)),
  })
  open()
  await tableLoaded()
  press('Up', 'At the market')

  await waitFor(() =>
    expect(rowTitles()).toEqual(['1At the market', '2Greetings']),
  )
  expect(bodyOf(calls('PATCH', `${LESSONS}/l2/position`)[0])).toEqual({
    position: 1,
  })
  expect(rowButtonFor('Up', 'At the market').disabled).toBe(true)
  expect(statusTexts()).toEqual(['“At the market” moved to position 1 of 2.'])
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Down', 'At the market')),
  )
})

test('[web-content-structure/R7-S4] Repeated presses while a move runs are ignored', async () => {
  const move = held()
  const reload = held()
  let listCalls = 0
  backend({
    [`GET ${LESSONS}`]: () =>
      ++listCalls === 1 ? json(three) : reload.response,
    [`PATCH ${LESSONS}/l1/position`]: () => move.response,
  })
  open()
  await tableLoaded()

  const attempts = () => {
    press('Down', 'Greetings')
    press('Down', 'At the market')
    press('Up', 'Past simple')
    press('Rename', 'At the market')
    press('Delete', 'At the market')
    fireEvent.click(screen.getByRole('button', { name: en.lessons.add }))
  }
  attempts()
  expect(rowButtonFor('Down', 'Greetings').disabled).toBe(false)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(
    fetchMock.mock.calls.filter((call) => call[1]?.method === 'PATCH'),
  ).toHaveLength(1)

  move.release(json(lesson('l1', 'Greetings', 2)))
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  attempts()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(
    fetchMock.mock.calls.filter((call) => call[1]?.method === 'PATCH'),
  ).toHaveLength(1)

  reload.release(
    json(
      [market, lesson('l1', 'Greetings', 2), past].map((item, index) => ({
        ...item,
        position: index + 1,
      })),
    ),
  )
  await waitFor(() =>
    expect(statusTexts()).toEqual(['“Greetings” moved to position 2 of 3.']),
  )
  expect(statusTexts()).toHaveLength(1)
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Down', 'Greetings')),
  )
  fireEvent.click(rowButtonFor('Rename', 'Past simple'))
  expect(await screen.findByRole('dialog')).toBeTruthy()
})

test('[web-content-structure/R7-S5] A failed move shows an alert and reloads the list', async () => {
  backend({
    [`GET ${LESSONS}`]: () => json(three),
    [`PATCH ${LESSONS}/l2/position`]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await tableLoaded()
  const pressed = rowButtonFor('Down', 'At the market')
  pressed.focus()
  fireEvent.click(pressed)

  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect((await screen.findByRole('alert')).textContent).toBe(en.errors.generic)
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Past simple'])
  await waitFor(() => expect(document.activeElement).toBe(pressed))
  cleanup()
  fetchMock.mockReset()

  const reload = held()
  let listCalls = 0
  backend({
    [`GET ${LESSONS}`]: () =>
      ++listCalls === 1 ? json(three) : reload.response,
    [`PATCH ${LESSONS}/l2/position`]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await tableLoaded()
  press('Down', 'At the market')
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  // Focus is on the neighbour while the reload is still held.
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
  reload.release(json([greetings, lesson('l3', 'Past simple', 2)]))
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessons.errors.gone,
  )
  await waitFor(() =>
    expect(rowTitles()).toEqual(['1Greetings', '2Past simple']),
  )
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
})

test('[web-content-structure/R7-S5] A move whose reload finds the course gone moves focus to the title', async () => {
  backend({
    [`GET ${LESSONS}`]: lists(three, 404),
    [`PATCH ${LESSONS}/l2/position`]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await tableLoaded()
  const pressed = rowButtonFor('Down', 'At the market')
  pressed.focus()
  fireEvent.click(pressed)

  expect((await screen.findByRole('alert')).textContent).toContain(
    en.lessons.courseNotFound,
  )
  expect(screen.queryByRole('table')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(heading()))
})

async function openDelete(title: string) {
  const opener = await screen.findByRole<HTMLButtonElement>('button', {
    name: `Delete: ${title}`,
  })
  fireEvent.click(opener)
  return { dialog: await screen.findByRole('dialog'), opener }
}

function confirmDelete() {
  fireEvent.click(
    screen.getByRole('button', { name: en.lessons.delete.confirm }),
  )
}

test('[web-content-structure/R7-S6] The delete dialog asks first and puts the safe choice first', async () => {
  backend({ [`GET ${LESSONS}`]: () => json([past]) })
  open()
  const { dialog } = await openDelete('Past simple')

  expect(
    within(dialog).getByRole('heading', { name: 'Delete “Past simple”?' }),
  ).toBeTruthy()
  expect(within(dialog).getByText(en.lessons.delete.body)).toBeTruthy()
  const buttons = within(dialog)
    .getAllByRole('button')
    .map((button) => button.textContent)
    .filter((text) => text !== '' && text !== 'Close')
  expect(buttons.slice(-2)).toEqual([
    en.lessons.delete.cancel,
    en.lessons.delete.confirm,
  ])
  await waitFor(() =>
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: en.lessons.delete.cancel }),
    ),
  )
  expect(calls('DELETE', `${LESSONS}/l3`)).toHaveLength(0)
})

test('[web-content-structure/R7-S7] Keeping the lesson closes the dialog without a request', async () => {
  backend({ [`GET ${LESSONS}`]: () => json(three) })
  open()
  const first = await openDelete('Past simple')
  fireEvent.click(
    screen.getByRole('button', { name: en.lessons.delete.cancel }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(first.opener))

  const second = await openDelete('Past simple')
  fireEvent(second.dialog, new Event('cancel', { cancelable: true }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(second.opener))
  expect(
    fetchMock.mock.calls.filter((call) => call[1]?.method === 'DELETE'),
  ).toHaveLength(0)
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Past simple'])
})

test('[web-content-structure/R7-S8] A deleted lesson is removed and focus moves on', async () => {
  const reload = held()
  let listCalls = 0
  backend({
    [`GET ${LESSONS}`]: () =>
      ++listCalls === 1 ? json(three) : reload.response,
    [`DELETE ${LESSONS}/l2`]: () => new Response(null, { status: 204 }),
  })
  open()
  await openDelete('At the market')
  confirmDelete()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
  expect(statusTexts()).toEqual(['Lesson “At the market” deleted.'])
  expect(calls('DELETE', `${LESSONS}/l2`)).toHaveLength(1)
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
  reload.release(json([greetings, lesson('l3', 'Past simple', 2)]))
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
  cleanup()
  fetchMock.mockReset()

  backend({
    [`GET ${LESSONS}`]: lists(three, [greetings, market]),
    [`DELETE ${LESSONS}/l3`]: () => new Response(null, { status: 204 }),
  })
  open()
  await openDelete('Past simple')
  confirmDelete()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitFor(() =>
    expect(document.activeElement).toBe(
      rowButtonFor('Rename', 'At the market'),
    ),
  )
  cleanup()
  fetchMock.mockReset()

  backend({
    [`GET ${LESSONS}`]: lists([greetings], []),
    [`DELETE ${LESSONS}/l1`]: () => new Response(null, { status: 204 }),
  })
  open()
  await openDelete('Greetings')
  confirmDelete()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByText(en.lessons.empty)).toBeTruthy()
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: en.lessons.add }),
    ),
  )
})

test('[web-content-structure/R7-S9] The delete dialog is locked while the request runs and failures stay in it', async () => {
  const pending = held()
  backend({
    [`GET ${LESSONS}`]: () => json(three),
    [`DELETE ${LESSONS}/l3`]: () => pending.response,
  })
  open()
  const { dialog } = await openDelete('Past simple')
  confirmDelete()

  const busy = await within(dialog).findByRole<HTMLButtonElement>('button', {
    name: en.lessons.delete.confirming,
  })
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(busy.querySelector('[aria-hidden="true"]')?.textContent).toBe(
    en.lessons.delete.confirm,
  )
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.lessons.delete.cancel,
    }).disabled,
  ).toBe(true)
  expect(
    within(dialog).getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).toBeTruthy()
  pending.release(problem(500, 'INTERNAL_ERROR'))

  expect((await within(dialog).findByRole('alert')).textContent).toBe(
    en.errors.INTERNAL_ERROR,
  )
  expect(screen.queryByRole('dialog')).toBeTruthy()
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Past simple'])
  // The page's status above the table: the dialog's own count region does not count.
  expect(
    screen
      .queryAllByRole('status')
      .filter((status) => !dialog.contains(status) && status.textContent),
  ).toEqual([])
})

test('[web-content-structure/R7-S10] A lesson that is already gone', async () => {
  backend({
    [`GET ${LESSONS}`]: lists(three, [
      greetings,
      lesson('l3', 'Past simple', 2),
    ]),
    [`DELETE ${LESSONS}/l2`]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await openDelete('At the market')
  confirmDelete()

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessons.errors.gone,
  )
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
})

test('[web-content-structure/R7-S11] A failed reload keeps the rows and focus', async () => {
  const reordered = [
    greetings,
    lesson('l3', 'Past simple', 2),
    lesson('l2', 'At the market', 3),
  ]
  let list = lists(three, 500)
  let answer: () => Response | Promise<Response> = () => list()
  backend({
    [`GET ${LESSONS}`]: () => answer(),
    [`PATCH ${LESSONS}/l2/position`]: () =>
      json(lesson('l2', 'At the market', 3)),
  })
  open()
  await tableLoaded()
  press('Down', 'At the market')

  const alert = await screen.findByText(en.lessons.loadFailed)
  expect(alert).toBeTruthy()
  expect(rowTitles()).toEqual(['1Greetings', '2At the market', '3Past simple'])
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Down', 'At the market')),
  )
  const retry = retryButton()
  const failed = held()
  answer = () => failed.response
  await pressRetry(retry)
  failed.release(problem(500, 'INTERNAL_ERROR'))
  await expectFailedAgain(retry)
  const answered = held()
  answer = () => answered.response
  await pressRetry(retry)
  answered.release(json(reordered))
  await waitFor(() =>
    expect(screen.queryByText(en.lessons.loadFailed)).toBeNull(),
  )
  await waitFor(() =>
    expect(rowTitles()).toEqual([
      '1Greetings',
      '2Past simple',
      '3At the market',
    ]),
  )
  await waitFor(async () =>
    expect(document.activeElement).toBe(await addButton()),
  )
  cleanup()
  fetchMock.mockReset()

  list = lists(three, 500)
  answer = () => list()
  backend({
    [`GET ${LESSONS}`]: () => answer(),
    [`DELETE ${LESSONS}/l2`]: () => new Response(null, { status: 204 }),
  })
  open()
  await openDelete('At the market')
  confirmDelete()
  await screen.findByText(en.lessons.loadFailed)
  expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expect(statusTexts()).toEqual([])
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
  const again = retryButton()
  const held2 = held()
  answer = () => held2.response
  await pressRetry(again)
  held2.release(problem(500, 'INTERNAL_ERROR'))
  await expectFailedAgain(again)
  const held3 = held()
  answer = () => held3.response
  await pressRetry(again)
  held3.release(json(three))
  await waitFor(() =>
    expect(rowTitles()).toEqual([
      '1Greetings',
      '2At the market',
      '3Past simple',
    ]),
  )
  await waitFor(async () =>
    expect(document.activeElement).toBe(await addButton()),
  )
})

test('[web-content-structure/R5-S6] Retry answered with not-found gives the heading focus', async () => {
  let failing = true
  backend({
    'GET teacher/courses/c1': () =>
      failing ? problem(500, 'INTERNAL_ERROR') : problem(404, 'NOT_FOUND'),
    [`GET ${LESSONS}`]: () => json([greetings]),
  })
  open()

  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  retry.focus()
  failing = false
  fireEvent.click(retry)

  // the load error stays while the retry is pending, so wait for the not-found text
  await waitFor(() =>
    expect(screen.getByRole('alert').textContent).toContain(
      en.lessons.courseNotFound,
    ),
  )
  await waitFor(() => expect(document.activeElement).toBe(heading()))
})

test('[web-content-structure/R8-S1] The page and dialogs read in Russian', async () => {
  const { default: i18n } = await import('../i18n')
  await i18n.changeLanguage('ru')
  try {
    const first = lesson('l1', 'Приветствия', 1)
    const second = lesson('l2', 'На рынке', 2)
    let list = [first, second]
    backend({
      'GET teacher/courses/c1': () =>
        json({ ...course, title: 'Английский B1' }),
      [`GET ${LESSONS}`]: () => json(list),
      [`PATCH ${LESSONS}/l1/position`]: () => {
        list = [lesson('l2', 'На рынке', 1), lesson('l1', 'Знакомство', 2)]
        return json(lesson('l1', 'Знакомство', 2))
      },
      [`DELETE ${LESSONS}/l2`]: () => new Response(null, { status: 204 }),
    })
    setWide(false)
    open()

    await screen.findByRole('button', { name: 'Добавить урок' })
    expect(heading().textContent).toBe('Английский B1')
    expect(screen.getByRole('button', { name: /Назад/ })).toBeTruthy()
    expect(heading().parentElement?.querySelector('p')?.textContent).toBe(
      'Курсы',
    )
    const table = screen.getByRole('table', { name: 'Уроки' })
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Название', 'Действия'])
    for (const name of [
      'Переименовать: Приветствия',
      'Копировать: Приветствия',
      'Вверх: Приветствия',
      'Вниз: Приветствия',
      'Удалить: Приветствия',
    ]) {
      expect(within(table).getByRole('button', { name })).toBeTruthy()
    }
    expect(
      within(table)
        .getAllByRole('button')
        .slice(0, 5)
        .map((button) => button.textContent),
    ).toEqual(['Переименовать', 'Копировать', 'Вверх', 'Вниз', 'Удалить'])

    // create: a REQUIRED error, then the limit banner
    fireEvent.click(screen.getByRole('button', { name: 'Добавить урок' }))
    const createDialog = await screen.findByRole('dialog')
    expect(
      within(createDialog).getByRole('heading', { name: 'Новый урок' }),
    ).toBeTruthy()
    expect(within(createDialog).getByLabelText(/Название/)).toBeTruthy()
    expect(
      within(createDialog).getByRole('button', { name: 'Отмена' }),
    ).toBeTruthy()
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(
        problem(400, 'VALIDATION_FAILED', [
          { field: 'title', code: 'REQUIRED' },
        ]),
      ),
    )
    fireEvent.click(
      within(createDialog).getByRole('button', { name: 'Создать урок' }),
    )
    expect(
      await within(createDialog).findByText('Заполните это поле.'),
    ).toBeTruthy()
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(problem(409, 'LESSON_LIMIT_REACHED')),
    )
    fireEvent.click(
      within(createDialog).getByRole('button', { name: 'Создать урок' }),
    )
    expect(
      await within(createDialog).findByText('Достигнут предел числа уроков.'),
    ).toBeTruthy()
    fireEvent.click(
      within(createDialog).getByRole('button', { name: 'Отмена' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // rename
    fireEvent.click(
      screen.getByRole('button', { name: 'Переименовать: Приветствия' }),
    )
    const renameDialog = await screen.findByRole('dialog')
    expect(
      within(renameDialog).getByRole('heading', { name: 'Переименовать урок' }),
    ).toBeTruthy()
    expect(
      within(renameDialog).getByRole('button', { name: 'Переименовать' }),
    ).toBeTruthy()
    list = [lesson('l1', 'Знакомство', 1), second]
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(json(lesson('l1', 'Знакомство', 1))),
    )
    fireEvent.change(within(renameDialog).getByLabelText(/Название/), {
      target: { value: 'Знакомство' },
    })
    fireEvent.click(
      within(renameDialog).getByRole('button', { name: 'Переименовать' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(statusTexts()).toEqual(['Урок переименован: «Знакомство».'])

    // move
    fireEvent.click(screen.getByRole('button', { name: 'Вниз: Знакомство' }))
    await waitFor(() =>
      expect(statusTexts()).toEqual([
        'Урок «Знакомство» перемещён на позицию 2 из 2.',
      ]),
    )

    // delete
    fireEvent.click(screen.getByRole('button', { name: 'Удалить: На рынке' }))
    const deleteDialog = await screen.findByRole('dialog')
    expect(
      within(deleteDialog).getByRole('heading', {
        name: 'Удалить «На рынке»?',
      }),
    ).toBeTruthy()
    expect(
      within(deleteDialog).getByText(
        'Урок и всё его содержимое будут удалены. Это действие нельзя отменить.',
      ),
    ).toBeTruthy()
    expect(
      within(deleteDialog).getByRole('button', { name: 'Оставить урок' }),
    ).toBeTruthy()
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Удалить урок' }),
    )
    await waitFor(() =>
      expect(statusTexts()).toEqual(['Урок «На рынке» удалён.']),
    )
    expect(document.body.textContent).not.toMatch(/Lesson|Delete|Rename/)
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('[web-content-structure/R8-S1] The Russian status, gone, empty and not-found texts', async () => {
  const { default: i18n } = await import('../i18n')
  await i18n.changeLanguage('ru')
  try {
    backend({
      [`GET ${LESSONS}`]: () => json([]),
      [`POST ${LESSONS}`]: () => json(lesson('l9', 'Прошедшее время', 1), 201),
    })
    open()
    expect(
      await screen.findByText(
        'Уроков пока нет. Добавьте первый урок кнопкой выше.',
      ),
    ).toBeTruthy()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Добавить урок' }),
    )
    fireEvent.change(await screen.findByLabelText(/Название/), {
      target: { value: 'Прошедшее время' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Создать урок' }))
    await waitFor(() =>
      expect(statusTexts()).toEqual(['Урок «Прошедшее время» добавлен.']),
    )
    cleanup()
    fetchMock.mockReset()

    backend({
      'GET teacher/courses/c1': () => problem(404, 'NOT_FOUND'),
    })
    open()
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Курс не найден. Вернитесь к списку курсов и выберите другой.',
    )
    expect(screen.getByRole('link', { name: 'К списку курсов' })).toBeTruthy()
    cleanup()
    fetchMock.mockReset()

    backend({
      [`GET ${LESSONS}`]: () => json([lesson('l1', 'Приветствия', 1)]),
      [`PATCH ${LESSONS}/l1`]: () => problem(404, 'NOT_FOUND'),
    })
    open()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Переименовать: Приветствия' }),
    )
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Переименовать',
      }),
    )
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Этого урока больше нет. Список обновлён.',
    )
  } finally {
    await i18n.changeLanguage('en')
  }
})

// The affected-student count in the lesson delete dialog (R13-R15).

const IMPACT = (id: string) => `${LESSONS}/${id}/delete-impact`

function impactCalls() {
  return fetchMock.mock.calls.filter((call: unknown[]) =>
    String(call[0]).endsWith('/delete-impact'),
  )
}

function deleteCalls() {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      (call[1] as RequestInit | undefined)?.method === 'DELETE',
  )
}

function lessonLine(count: number) {
  return count === 1
    ? '1\u00a0student loses access to this lesson, and the answers in it are deleted.'
    : `${count}\u00a0students lose access to this lesson, and the answers in it are deleted.`
}

function paragraphs(dialog: HTMLElement) {
  return [...dialog.querySelectorAll('p')].map((p) => p.textContent)
}

function keepOf(dialog: HTMLElement) {
  return within(dialog).getByRole<HTMLButtonElement>('button', {
    name: en.lessons.delete.cancel,
  })
}

function confirmOf(dialog: HTMLElement) {
  return within(dialog).getByRole<HTMLButtonElement>('button', {
    name: /^(Delete lesson|Deleting…)$/,
  })
}

// Lets every answer that has arrived run to its end.
function settle() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))
}

// Count requests that wait until the test answers them, one entry per request.
function heldCounts() {
  const answers: Array<(response: Response | Promise<Response>) => void> = []
  const signals: Array<AbortSignal | null | undefined> = []
  return {
    route: (init: RequestInit) => {
      signals.push(init.signal)
      return new Promise<Response>((resolve) => answers.push(resolve))
    },
    answer: async (index: number, response: Response | Promise<Response>) => {
      answers[index](response)
      await settle()
    },
    signals,
    get sent() {
      return answers.length
    },
  }
}

test('[web-content-structure/R13-S1] While the count loads the dialog says so and Delete stays enabled', async () => {
  const counts = heldCounts()
  backend({
    [`GET ${LESSONS}`]: () => json([past]),
    [`GET ${IMPACT('l3')}`]: counts.route,
  })
  open()
  const { dialog } = await openDelete('Past simple')

  expect(impactCalls()).toHaveLength(1)
  expect(calls('GET', IMPACT('l3'))).toHaveLength(1)
  expect(deleteCalls()).toHaveLength(0)
  expect(paragraphs(dialog)).toEqual([
    en.lessons.delete.body,
    en.deleteImpact.loading,
  ])
  const [body, line] = [...dialog.querySelectorAll('p')]
  expect(line.className).toBe(body.className)
  expect(line.parentElement?.getAttribute('role')).toBe('status')
  expect(line.parentElement?.querySelector('svg')).toBeNull()
  expect(within(dialog).queryByRole('alert')).toBeNull()
  const confirm = confirmOf(dialog)
  expect(
    line.compareDocumentPosition(confirm) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(confirm.disabled).toBe(false)
  expect(confirm.getAttribute('aria-busy')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(keepOf(dialog)))
  expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([confirm])
})

test('[web-content-structure/R13-S2] The count is shown in the line', async () => {
  const counts = heldCounts()
  backend({
    [`GET ${LESSONS}`]: () => json([past]),
    [`GET ${IMPACT('l3')}`]: counts.route,
  })
  open()
  const { dialog } = await openDelete('Past simple')
  await waitFor(() => expect(document.activeElement).toBe(keepOf(dialog)))

  await counts.answer(0, json({ affectedStudents: 3 }))

  expect(within(dialog).getByRole('status').textContent).toBe(lessonLine(3))
  expect(paragraphs(dialog)).toEqual([en.lessons.delete.body, lessonLine(3)])
  expect(
    within(dialog).getByRole('heading', { name: 'Delete “Past simple”?' }),
  ).toBeTruthy()
  expect(confirmOf(dialog).disabled).toBe(false)
  expect(document.activeElement).toBe(keepOf(dialog))
})

test('[web-content-structure/R13-S3] One student and several students in English', async () => {
  const answers = [1, 2]
  backend({
    [`GET ${LESSONS}`]: () => json([past]),
    [`GET ${IMPACT('l3')}`]: () =>
      json({ affectedStudents: answers[impactCalls().length - 1] }),
  })
  open()
  for (const count of answers) {
    const { dialog } = await openDelete('Past simple')
    await waitFor(() =>
      expect(within(dialog).getByRole('status').textContent).toBe(
        lessonLine(count),
      ),
    )
    fireEvent.click(keepOf(dialog))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
  expect(lessonLine(1)).toBe(
    '1\u00a0student loses access to this lesson, and the answers in it are deleted.',
  )
})

test('[web-content-structure/R13-S4] The Russian plural forms', async () => {
  const { default: i18n } = await import('../i18n')
  await i18n.changeLanguage('ru')
  try {
    const forms: Array<[number, string]> = [
      [1, 'ученик потеряет'],
      [21, 'ученик потеряет'],
      [2, 'ученика потеряют'],
      [3, 'ученика потеряют'],
      [4, 'ученика потеряют'],
      [22, 'ученика потеряют'],
      [5, 'учеников потеряют'],
      [11, 'учеников потеряют'],
      [12, 'учеников потеряют'],
      [14, 'учеников потеряют'],
    ]
    const answers: Array<() => Response | Promise<Response>> = [
      ...forms.map(
        ([count]) =>
          () =>
            json({ affectedStudents: count }),
      ),
      () => new Promise<Response>(() => undefined),
      () => problem(500, 'INTERNAL_ERROR'),
    ]
    backend({
      [`GET ${LESSONS}`]: () => json([lesson('l3', 'Прошедшее время', 1)]),
      [`GET ${IMPACT('l3')}`]: () => answers[impactCalls().length - 1](),
    })
    open()
    const expected = [
      ...forms.map(
        ([count, words]) =>
          `${count}\u00a0${words} доступ к уроку, а ответы в нём будут удалены.`,
      ),
      'Подсчёт учеников…',
      'Не удалось подсчитать учеников, которые это видят.',
    ]
    for (const text of expected) {
      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Удалить: Прошедшее время',
        }),
      )
      const dialog = await screen.findByRole('dialog')
      await waitFor(() =>
        expect(within(dialog).getByRole('status').textContent).toBe(text),
      )
      expect(dialog.textContent).not.toMatch(/[A-Za-z]/)
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'Оставить урок' }),
      )
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }
  } finally {
    await i18n.changeLanguage('en')
  }
})

test('[web-content-structure/R13-S5] No affected student, no line', async () => {
  backend({ [`GET ${LESSONS}`]: () => json([past]) })
  open()
  const { dialog } = await openDelete('Past simple')

  await waitFor(() =>
    expect(paragraphs(dialog)).toEqual([en.lessons.delete.body]),
  )
  expect(calls('GET', IMPACT('l3'))).toHaveLength(1)
  const region = within(dialog).getByRole('status')
  expect(region.childNodes).toHaveLength(0)
  expect(confirmOf(dialog).disabled).toBe(false)
  await waitFor(() => expect(document.activeElement).toBe(keepOf(dialog)))
})

test('[web-content-structure/R13-S6] A failed count says so and does not block the delete', async () => {
  const failures: Array<[string, () => Response | Promise<Response>]> = [
    ['500', () => problem(500, 'INTERNAL_ERROR')],
    ['403', () => problem(403, 'FORBIDDEN')],
    ['network', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['{}', () => json({})],
    ['-1', () => json({ affectedStudents: -1 })],
    ['"3"', () => json({ affectedStudents: '3' })],
    ['1.5', () => json({ affectedStudents: 1.5 })],
  ]
  for (const [name, failure] of failures) {
    backend({
      [`GET ${LESSONS}`]: lists(three, [
        greetings,
        lesson('l3', 'Past simple', 2),
      ]),
      [`GET ${IMPACT('l2')}`]: failure,
      [`DELETE ${LESSONS}/l2`]: () => new Response(null, { status: 204 }),
    })
    open()
    const { dialog } = await openDelete('At the market')

    await waitFor(() =>
      expect(within(dialog).getByRole('status').textContent, name).toBe(
        en.deleteImpact.failed,
      ),
    )
    const [body, line] = [...dialog.querySelectorAll('p')]
    expect(line.className).toBe(body.className)
    expect(line.parentElement?.querySelector('svg')).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect([...dialog.querySelectorAll('[class*="danger"]')]).toEqual([
      confirmOf(dialog),
    ])
    await settle()
    expect(impactCalls(), name).toHaveLength(1)
    expect(confirmOf(dialog).disabled).toBe(false)
    expect(document.activeElement).toBe(keepOf(dialog))

    fireEvent.click(confirmOf(dialog))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(deleteCalls()).toHaveLength(1)
    expect(statusTexts()).toEqual(['Lesson “At the market” deleted.'])
    await waitFor(() =>
      expect(document.activeElement).toBe(
        rowButtonFor('Rename', 'Past simple'),
      ),
    )
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R13-S7] The line is announced once in a polite status region', async () => {
  const runs: Array<[string, () => Response, string]> = [
    ['count', () => json({ affectedStudents: 3 }), lessonLine(3)],
    ['failed', () => problem(500, 'INTERNAL_ERROR'), en.deleteImpact.failed],
    ['zero', () => json({ affectedStudents: 0 }), ''],
  ]
  for (const [name, answer, text] of runs) {
    const counts = heldCounts()
    backend({
      [`GET ${LESSONS}`]: () => json([past]),
      [`GET ${IMPACT('l3')}`]: counts.route,
    })
    open()
    const { dialog } = await openDelete('Past simple')
    expect(screen.getByRole('dialog', { name: 'Delete “Past simple”?' })).toBe(
      dialog,
    )
    expect(dialog.hasAttribute('aria-describedby')).toBe(false)
    const [region] = within(dialog).getAllByRole('status')
    expect(within(dialog).getAllByRole('status')).toHaveLength(1)
    expect(region.textContent).toBe(en.deleteImpact.loading)
    expect(region.getAttribute('aria-live')).not.toBe('assertive')
    expect(within(dialog).queryByRole('alert')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(keepOf(dialog)))
    const texts: string[] = []
    const observer = new MutationObserver(() => texts.push(region.textContent))
    observer.observe(region, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    await counts.answer(0, answer())
    await settle()
    observer.disconnect()

    expect(texts, name).toEqual([text])
    expect(within(dialog).getAllByRole('status')).toEqual([region])
    expect(region.textContent).toBe(text)
    if (name === 'zero') expect(region.querySelector('p')).toBeNull()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(keepOf(dialog))
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S1] Delete pressed while the count loads, and the delete succeeds', async () => {
  for (const run of ['count after', '404 after', '404 while held']) {
    const counts = heldCounts()
    const removal = held()
    backend({
      [`GET ${LESSONS}`]: lists(three, [
        greetings,
        lesson('l3', 'Past simple', 2),
      ]),
      [`GET ${IMPACT('l2')}`]: counts.route,
      [`DELETE ${LESSONS}/l2`]: () => removal.response,
    })
    open()
    const { dialog } = await openDelete('At the market')
    fireEvent.click(confirmOf(dialog))
    await within(dialog).findByRole('button', {
      name: en.lessons.delete.confirming,
    })
    if (run === '404 while held') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    expect(within(dialog).getByRole('status').textContent).toBe(
      en.deleteImpact.loading,
    )

    removal.release(new Response(null, { status: 204 }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    if (run === 'count after') {
      await counts.answer(0, json({ affectedStudents: 3 }))
    }
    if (run === '404 after') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    await settle()

    expect(deleteCalls(), run).toHaveLength(1)
    expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
    expect(statusTexts()).toEqual(['Lesson “At the market” deleted.'])
    expect(screen.queryByText(en.lessons.errors.gone)).toBeNull()
    expect(screen.queryByText(lessonLine(3))).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(
        rowButtonFor('Rename', 'Past simple'),
      ),
    )
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S2] Delete pressed while the count loads, and the delete fails', async () => {
  const runs: Array<[string, () => Response, string]> = [
    [
      'count while deleting',
      () => json({ affectedStudents: 3 }),
      lessonLine(3),
    ],
    [
      '500 while deleting',
      () => problem(500, 'INTERNAL_ERROR'),
      en.deleteImpact.failed,
    ],
    [
      'count after the failure',
      () => json({ affectedStudents: 3 }),
      lessonLine(3),
    ],
  ]
  for (const [run, answer, text] of runs) {
    const counts = heldCounts()
    const removal = held()
    let removals = 0
    backend({
      [`GET ${LESSONS}`]: () => json(three),
      [`GET ${IMPACT('l2')}`]: counts.route,
      [`DELETE ${LESSONS}/l2`]: () =>
        ++removals === 1 ? removal.response : problem(500, 'INTERNAL_ERROR'),
    })
    open()
    const { dialog } = await openDelete('At the market')
    fireEvent.click(confirmOf(dialog))
    await within(dialog).findByRole('button', {
      name: en.lessons.delete.confirming,
    })
    if (run !== 'count after the failure') {
      await counts.answer(0, answer())
    }
    expect(within(dialog).getByRole('status').textContent, run).toBe(
      en.deleteImpact.loading,
    )

    removal.release(problem(500, 'INTERNAL_ERROR'))
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      en.errors.INTERNAL_ERROR,
    )
    await waitFor(() => expect(document.activeElement).toBe(keepOf(dialog)))
    if (run === 'count after the failure') {
      expect(within(dialog).getByRole('status').textContent).toBe(
        en.deleteImpact.loading,
      )
      await counts.answer(0, answer())
    }
    await waitFor(() =>
      expect(within(dialog).getByRole('status').textContent, run).toBe(text),
    )
    const line = within(dialog).getByRole('status')
    const banner = within(dialog).getByRole('alert')
    const body = within(dialog).getByText(en.lessons.delete.body)
    expect(
      body.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      line.compareDocumentPosition(confirmOf(dialog)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      confirmOf(dialog).compareDocumentPosition(banner) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(confirmOf(dialog).disabled).toBe(false)
    expect(document.activeElement).toBe(keepOf(dialog))

    fireEvent.click(confirmOf(dialog))
    await waitFor(() => expect(deleteCalls()).toHaveLength(2))
    await settle()
    expect(impactCalls()).toHaveLength(1)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S3] A count 404 held during a failed delete runs the gone path once', async () => {
  const counts = heldCounts()
  const removal = held()
  backend({
    [`GET ${LESSONS}`]: lists(three, [
      greetings,
      lesson('l3', 'Past simple', 2),
    ]),
    [`GET ${IMPACT('l2')}`]: counts.route,
    [`DELETE ${LESSONS}/l2`]: () => removal.response,
  })
  open()
  const { dialog } = await openDelete('At the market')
  fireEvent.click(confirmOf(dialog))
  await within(dialog).findByRole('button', {
    name: en.lessons.delete.confirming,
  })
  await counts.answer(0, problem(404, 'NOT_FOUND'))
  expect(screen.queryByText(en.lessons.errors.gone)).toBeNull()

  removal.release(problem(500, 'INTERNAL_ERROR'))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessons.errors.gone,
  )
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect(screen.getAllByText(en.lessons.errors.gone)).toHaveLength(1)
  expect(screen.queryByText(en.errors.INTERNAL_ERROR)).toBeNull()
  expect(deleteCalls()).toHaveLength(1)
  expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
})

test('[web-content-structure/R14-S4] A delete answered 404 runs one gone flow', async () => {
  for (const run of ['count 404 after', 'count 404 while held']) {
    const counts = heldCounts()
    const removal = held()
    backend({
      [`GET ${LESSONS}`]: lists(three, [
        greetings,
        lesson('l3', 'Past simple', 2),
      ]),
      [`GET ${IMPACT('l2')}`]: counts.route,
      [`DELETE ${LESSONS}/l2`]: () => removal.response,
    })
    open()
    const { dialog } = await openDelete('At the market')
    fireEvent.click(confirmOf(dialog))
    await within(dialog).findByRole('button', {
      name: en.lessons.delete.confirming,
    })
    if (run === 'count 404 while held') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    removal.release(problem(404, 'NOT_FOUND'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    if (run === 'count 404 after') {
      await counts.answer(0, problem(404, 'NOT_FOUND'))
    }
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.lessons.errors.gone,
    )
    await settle()
    expect(screen.getAllByText(en.lessons.errors.gone), run).toHaveLength(1)
    expect(calls('GET', LESSONS), run).toHaveLength(2)
    expect(rowTitles()).toEqual(['1Greetings', '2Past simple'])
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S5] A count that answers after the dialog closed is dropped', async () => {
  for (const close of ['keep', 'escape', 'close']) {
    for (const late of ['count', '404']) {
      const counts = heldCounts()
      backend({
        [`GET ${LESSONS}`]: () => json(three),
        [`GET ${IMPACT('l2')}`]: counts.route,
      })
      open()
      const { dialog, opener } = await openDelete('At the market')
      if (close === 'keep') fireEvent.click(keepOf(dialog))
      if (close === 'escape') {
        fireEvent(dialog, new Event('cancel', { cancelable: true }))
      }
      if (close === 'close') {
        fireEvent.click(
          within(dialog).getByRole('button', { name: en.ui.closeDialog }),
        )
      }
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(counts.signals[0]?.aborted, close).toBe(true)

      await counts.answer(
        0,
        late === 'count'
          ? json({ affectedStudents: 3 })
          : problem(404, 'NOT_FOUND'),
      )

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(statusTexts()).toEqual([])
      expect(deleteCalls()).toHaveLength(0)
      expect(calls('GET', LESSONS)).toHaveLength(1)
      expect(rowTitles()).toEqual([
        '1Greetings',
        '2At the market',
        '3Past simple',
      ])
      await waitFor(() => expect(document.activeElement).toBe(opener))
      cleanup()
      fetchMock.mockReset()
    }
  }
})

test('[web-content-structure/R14-S6] A stale answer never shows in another dialog', async () => {
  for (const first of ['count', '404']) {
    const greetingsCounts = heldCounts()
    const pastCounts = heldCounts()
    backend({
      [`GET ${LESSONS}`]: () => json([greetings, past]),
      [`GET ${IMPACT('l1')}`]: greetingsCounts.route,
      [`GET ${IMPACT('l3')}`]: pastCounts.route,
    })
    open()
    const one = await openDelete('Greetings')
    fireEvent.click(keepOf(one.dialog))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const { dialog } = await openDelete('Past simple')

    await greetingsCounts.answer(
      0,
      first === 'count'
        ? json({ affectedStudents: 3 })
        : problem(404, 'NOT_FOUND'),
    )
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(within(dialog).getByRole('status').textContent).toBe(
      en.deleteImpact.loading,
    )
    await pastCounts.answer(0, json({ affectedStudents: 1 }))

    expect(within(dialog).getByRole('status').textContent).toBe(lessonLine(1))
    expect(greetingsCounts.sent + pastCounts.sent).toBe(2)
    expect(screen.queryByText(lessonLine(3))).toBeNull()
    expect(screen.queryByText(en.lessons.errors.gone)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(rowTitles()).toEqual(['1Greetings', '3Past simple'])
    expect(calls('GET', LESSONS)).toHaveLength(1)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R14-S7] Reopening the same dialog reads the count again', async () => {
  for (const run of ['answered', 'still held']) {
    const counts = heldCounts()
    backend({
      [`GET ${LESSONS}`]: () => json([past]),
      [`GET ${IMPACT('l3')}`]: counts.route,
    })
    open()
    let { dialog } = await openDelete('Past simple')
    if (run === 'answered') {
      await counts.answer(0, json({ affectedStudents: 3 }))
      expect(within(dialog).getByRole('status').textContent).toBe(lessonLine(3))
    }
    fireEvent.click(keepOf(dialog))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    ;({ dialog } = await openDelete('Past simple'))

    expect(counts.sent).toBe(2)
    expect(within(dialog).getByRole('status').textContent).toBe(
      en.deleteImpact.loading,
    )
    if (run === 'still held') {
      await counts.answer(0, json({ affectedStudents: 3 }))
      expect(within(dialog).getByRole('status').textContent).toBe(
        en.deleteImpact.loading,
      )
    }
    await counts.answer(1, json({ affectedStudents: 0 }))
    expect(paragraphs(dialog)).toEqual([en.lessons.delete.body])
    expect(within(dialog).getByRole('status').textContent).toBe('')
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-content-structure/R15-S1] A lesson whose count answers 404 is already gone', async () => {
  backend({
    [`GET ${LESSONS}`]: lists(three, [
      greetings,
      lesson('l3', 'Past simple', 2),
    ]),
    [`GET ${IMPACT('l2')}`]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await tableLoaded()
  press('Delete', 'At the market')

  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(deleteCalls()).toHaveLength(0)
  await waitFor(() =>
    expect(rowTitles()).toEqual(['1Greetings', '2Past simple']),
  )
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessons.errors.gone,
  )
  await waitFor(() =>
    expect(document.activeElement).toBe(rowButtonFor('Rename', 'Past simple')),
  )
  cleanup()
  fetchMock.mockReset()

  // the whole course is gone: the reload answers 404 too
  let courseGone = false
  backend({
    'GET teacher/courses/c1': () =>
      courseGone ? problem(404, 'NOT_FOUND') : json(course),
    [`GET ${LESSONS}`]: () =>
      courseGone ? problem(404, 'NOT_FOUND') : json(three),
    [`GET ${IMPACT('l2')}`]: () => {
      courseGone = true
      return problem(404, 'NOT_FOUND')
    },
  })
  open()
  await tableLoaded()
  press('Delete', 'At the market')

  expect((await screen.findByRole('alert')).textContent).toContain(
    en.lessons.courseNotFound,
  )
  expect(deleteCalls()).toHaveLength(0)
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(heading()))
})

test('[web-content-structure/R15-S5] The session ends during the count read', async () => {
  const counts = heldCounts()
  backend({
    [`GET ${LESSONS}`]: () => json(three),
    [`GET ${IMPACT('l2')}`]: counts.route,
  })
  open()
  const { dialog } = await openDelete('At the market')
  const failedShown: boolean[] = []
  const observer = new MutationObserver(() =>
    failedShown.push(
      document.body.textContent?.includes(en.deleteImpact.failed) ?? false,
    ),
  )
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })
  expect(within(dialog).getByRole('status').textContent).toBe(
    en.deleteImpact.loading,
  )

  await counts.answer(0, problem(401, 'UNAUTHENTICATED'))

  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  observer.disconnect()
  expect(failedShown).not.toContain(true)
  expect(deleteCalls()).toHaveLength(0)
})

test('[web-auth/R2-S10] A refused lesson move by the same role shows one alert and reloads the list', async () => {
  // given a move answered 403 FORBIDDEN, and the current user still a teacher
  backend({
    [`GET ${LESSONS}`]: () => json(three),
    [`PATCH ${LESSONS}/l2/position`]: () => problem(403, 'FORBIDDEN'),
  })
  open()
  await tableLoaded()
  const pressed = rowButtonFor('Down', 'At the market')
  pressed.focus()

  // when
  fireEvent.click(pressed)

  // then one alert with the move's error, after one check and one reload
  await waitFor(() => expect(calls('GET', LESSONS)).toHaveLength(2))
  expect((await screen.findByRole('alert')).textContent).toBe(en.errors.generic)
  expect(calls('GET', 'me')).toHaveLength(2)
  await waitFor(() => expect(document.activeElement).toBe(pressed))
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(pressed.disabled).toBe(false)
})

let location: Location | undefined
function LocationProbe() {
  const current = useLocation()
  useLayoutEffect(() => {
    location = current
  })
  return null
}

test('[web-content-structure/R5-S10] A title written for another account is not shown', async () => {
  // given the state teacher A's activation of the title link wrote
  backend({
    'GET teacher/courses?page=0&size=100': () =>
      json({ items: [course], total: 1 }),
  })
  window.history.replaceState(null, '', '/teacher')
  const list = render(
    <MemoryRouter initialEntries={['/teacher']}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByRole('link', { name: 'English B1' }))
  await tableLoaded()
  const written = location?.state as object
  list.unmount()
  const otherTeacher = { ...teacher, id: '2', name: 'Boris Petrov' }

  for (const state of [written, { title: 'English B1' }]) {
    // when teacher B goes Back to it while the course and the lessons are held
    const courseRequest = held()
    const lessonsRequest = held()
    backend({
      'GET me': () => json(otherTeacher),
      'GET teacher/courses/c1': () => courseRequest.response,
      [`GET ${LESSONS}`]: () => lessonsRequest.response,
    })
    const view = open({ pathname: '/teacher/courses/c1', state })
    await screen.findByText(en.ui.loading)

    // then the title is nowhere on the page
    expect(heading().textContent).toBe(en.lessons.pageTitleFallback)
    expect(document.body.textContent).not.toContain('English B1')

    // and the 404s give the not-found state
    courseRequest.release(problem(404, 'NOT_FOUND'))
    lessonsRequest.release(problem(404, 'NOT_FOUND'))
    expect(await screen.findByText(en.lessons.courseNotFound)).toBeTruthy()
    view.unmount()
  }

  // and teacher A sees it at once on the same entry, by Back or a reload
  backend({
    'GET teacher/courses/c1': () => held().response,
    [`GET ${LESSONS}`]: () => held().response,
  })
  open({ pathname: '/teacher/courses/c1', state: written })
  await screen.findByText(en.ui.loading)
  expect(heading().textContent).toBe('English B1')
})

test('[web-client/R31-S7] The lesson list status is in the page before its message', async () => {
  // given the list with an empty status region
  backend({
    [`GET ${LESSONS}`]: lists(three, [
      greetings,
      lesson('l3', 'Past simple', 2),
      lesson('l2', 'At the market', 3),
    ]),
    [`PATCH ${LESSONS}/l2/position`]: () =>
      json(lesson('l2', 'At the market', 3)),
  })
  open()
  await tableLoaded()
  const before = emptyStatuses()
  expect(before).not.toHaveLength(0)

  // when a lesson is moved
  press('Down', 'At the market')

  // then an element that was there holds the message
  const message = await screen.findByText(
    '“At the market” moved to position 3 of 3.',
  )
  expect(before).toContain(message.closest('[role="status"]'))
})

test("[web-client/R49-S4] The student's name link writes the user id, and the lessons page is named by that state", async () => {
  // given the course page of a signed-in teacher, the lessons page's request held
  const path = '/teacher/courses/c1/students/s1'
  const routes = {
    'GET teacher/courses/c1/students': () =>
      json([
        { id: 's1', name: 'Ira Volkova', assignedAt: '2026-12-01T10:00:00Z' },
      ]),
    [`GET teacher/courses/c1/students/s1/lessons`]: () => held().response,
  }
  backend(routes)
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1']}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  )

  // when the student's name is activated
  fireEvent.click(await screen.findByRole('link', { name: 'Ira Volkova' }))

  // then the state carries the names and the user id, and the page shows them at once
  await waitFor(() => expect(location?.pathname).toBe(path))
  expect(heading().textContent).toBe('Lessons for Ira Volkova')
  const written = location?.state as unknown
  expect(written).toEqual({
    title: 'Ira Volkova',
    courseTitle: 'English B1',
    userId: teacher.id,
  })
  // the course page's own students request is the only one
  expect(calls('GET', 'teacher/courses/c1/students')).toHaveLength(1)
  cleanup()

  // and so on two remounts of the written state, as after a reload, with no
  // students request
  for (let run = 0; run < 2; run++) {
    fetchMock.mockReset()
    backend(routes)
    const view = open({ pathname: path, state: written })
    await screen.findByText(en.ui.loading)
    expect(heading().textContent).toBe('Lessons for Ira Volkova')
    expect(calls('GET', 'teacher/courses/c1/students')).toHaveLength(0)
    view.unmount()
  }
})
