import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'
import { emptyStatuses, statusTexts } from '../test-status'
import { waitForFocus } from '../test-focus'

// "Open all" and "Close all" on the student's lessons page (web-course-students R12).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  setWide(true)
  document.cookie = 'XSRF-TOKEN=token-1'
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

function problem(status: number, code = 'INTERNAL_ERROR') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const notFound = () => problem(404, 'NOT_FOUND')
const noContent = () => new Response(null, { status: 204 })

function lesson(id: string, title: string, position: number, isOpen = false) {
  return {
    id,
    title,
    position,
    open: isOpen,
    openedAt: isOpen ? '2026-12-02T10:00:00Z' : null,
  }
}

const mixed = [
  lesson('l1', 'Greetings', 1),
  lesson('l2', 'At the market', 2, true),
  lesson('l3', 'Past simple', 3),
]
const allOpen = mixed.map((item) => ({ ...item, open: true }))
const allClosed = mixed.map((item) => ({ ...item, open: false }))

const counts = {
  answerable: 4,
  correct: 1,
  wrong: 1,
  unchecked: 1,
  unanswered: 1,
}
const progressBody = () => ({
  lessons: mixed.map((item) => ({
    lessonId: item.id,
    title: item.title,
    position: item.position,
    open: item.open,
    ...counts,
  })),
  total: counts,
})

const students = [
  { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
  { id: 's2', name: 'Boris Ivanov', assignedAt: '2026-12-03T10:00:00Z' },
]

const PATH = '/teacher/courses/c1/students/s1'
const BASE = 'teacher/courses/c1/students/s1'
const LESSONS = `GET ${BASE}/lessons`
const PROGRESS = `GET ${BASE}/progress`
const PUT_ALL = `PUT ${BASE}/lessons/access`
const DELETE_ALL = `DELETE ${BASE}/lessons/access`
const PUT_L1 = `PUT ${BASE}/lessons/l1/access`

type Route = () => Response | Promise<Response>

function backend(routes: Record<string, Route> = {}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    if (routes[key]) {
      return Promise.resolve(routes[key]())
    }
    const answers: Record<string, unknown> = {
      'GET me': {
        id: '1',
        name: 'Teacher',
        email: 't@example.com',
        role: 'TEACHER',
        timeZone: 'UTC',
      },
      [LESSONS]: mixed,
      [PROGRESS]: progressBody(),
      'GET teacher/courses/c1/students': students,
      'GET teacher/courses/c1': {
        id: 'c1',
        title: 'English B1',
        instructionLanguage: 'en',
        targetLanguage: null,
      },
      'GET teacher/courses/c1/lessons': [],
      'GET teacher/students?page=0&size=100': { items: [], total: 0 },
    }
    return Promise.resolve(
      key in answers ? json(answers[key]) : problem(500, 'INTERNAL_ERROR'),
    )
  })
}

// The answers of one request, in order; the last one repeats.
function inTurn(...routes: Route[]): Route {
  let next = 0
  return () => routes[Math.min(next++, routes.length - 1)]()
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { route: () => response, release }
}

function sent() {
  return fetchMock.mock.calls.map((call: unknown[]) => {
    const init = (call[1] ?? {}) as RequestInit
    return `${init.method ?? 'GET'} ${String(call[0]).replace('/api/', '')}`
  })
}

function calls(key: string) {
  return sent().filter((entry) => entry === key)
}

const a = en.lessonAccess
const GENERIC = en.errors.INTERNAL_ERROR

const navigation: { to: (path: string) => void } = { to: () => undefined }
function Navigator() {
  const navigate = useNavigate()
  useEffect(() => {
    navigation.to = (path) => void navigate(path)
  }, [navigate])
  return null
}

function open() {
  return render(
    <MemoryRouter initialEntries={[PATH]}>
      <App />
      <Navigator />
    </MemoryRouter>,
  )
}

async function loaded() {
  const view = open()
  await screen.findByRole('table', { name: a.tableLabel })
  // the total is shown once the progress has answered
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })
  return view
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })
const openAll = () => button(a.openAll.action)
const closeAll = () => button(a.closeAll.action)
const tryAgain = () => button(en.ui.tryAgain)
const h1 = () => screen.getByRole('heading', { level: 1 })
const tableButtons = () =>
  within(screen.getByRole('table')).getAllByRole<HTMLButtonElement>('button')
// "Open all", "Close all" and every button of the rows.
const accessButtons = () => [openAll(), closeAll(), ...tableButtons()]

function expectLocked(where: string) {
  for (const item of accessButtons()) {
    expect(item.getAttribute('aria-disabled'), where).toBe('true')
    expect(item.disabled, where).toBe(false)
  }
}

function expectUnlocked(where: string) {
  for (const item of accessButtons()) {
    expect(item.getAttribute('aria-disabled'), where).toBeNull()
  }
}

// Presses every access button and checks that nothing happened.
function expectPressesIgnored(where: string) {
  const before = sent()
  const page = screen.getByRole('main').innerHTML
  const focused = document.activeElement
  for (const item of accessButtons()) {
    fireEvent.click(item)
  }
  expect(sent(), where).toEqual(before)
  expect(screen.queryByRole('dialog'), where).toBeNull()
  expect(screen.getByRole('main').innerHTML, where).toBe(page)
  expect(document.activeElement, where).toBe(focused)
}

function badges() {
  return tableButtons()
    .map((item) => item.getAttribute('aria-label') ?? '')
    .filter((name) => /^(Open|Close) lesson: /.test(name))
    .map((name) => (name.startsWith('Open') ? 'closed' : 'open'))
}

function progressSnapshot() {
  return screen
    .getAllByRole('list')
    .map((list) => list.textContent)
    .join('|')
}

function press(item: HTMLButtonElement) {
  item.focus()
  fireEvent.click(item)
}

function escape(dialog: HTMLElement) {
  fireEvent.keyDown(dialog, { key: 'Escape' })
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
}

async function openCloseDialog() {
  press(closeAll())
  return screen.findByRole<HTMLDialogElement>('dialog', {
    name: a.closeAll.title.replace('{{name}}', 'Anna Smith'),
  })
}

const inDialog = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name })

const tick = () => new Promise((resolve) => setTimeout(resolve, 20))

test('[web-course-students/R12-S1] The two buttons show with the table only', async () => {
  // given the loaded table
  backend()
  await loaded()

  // then the header holds, after the h1 and in this order, two secondary word buttons
  const header = h1().closest('main')!.firstElementChild as HTMLElement
  const headerButtons = within(header)
    .getAllByRole('button')
    .filter((item) => !/^Back/.test(item.getAttribute('aria-label') ?? ''))
  expect(headerButtons.map((item) => item.textContent)).toEqual([
    a.openAll.action,
    a.closeAll.action,
  ])
  expect(
    h1().compareDocumentPosition(headerButtons[0]) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  for (const item of headerButtons) {
    expect(item.className).toContain('secondary')
    expect(item.querySelector('svg')).toBeNull()
  }
  for (const item of within(screen.getByRole('main')).getAllByRole('button')) {
    expect(item.className).not.toContain('primary')
  }
  cleanup()

  // and on the loading, load-error, empty and not-assigned states neither exists; the space
  // is kept only while loading
  const states: [Route, () => Promise<unknown>, boolean][] = [
    [held().route, () => screen.findByText(en.ui.loading), true],
    [() => problem(500), () => screen.findByText(a.loadFailed), false],
    [() => json([]), () => screen.findByText(a.empty), false],
    [notFound, () => screen.findByText(a.notAssigned), false],
  ]
  for (const [route, shown, reserved] of states) {
    fetchMock.mockReset()
    backend({ [LESSONS]: route })
    const view = open()
    await shown()
    expect(queryButton(a.openAll.action)).toBeNull()
    expect(queryButton(a.closeAll.action)).toBeNull()
    expect(view.container.querySelector('[class*="reserved"]') !== null).toBe(
      reserved,
    )
    view.unmount()
  }
})

test('[web-course-students/R12-S2] "Open all" sends one request and reads the list again', async () => {
  // given a held PUT and a held second lessons request
  const put = held()
  const reread = held()
  backend({
    [PUT_ALL]: put.route,
    [LESSONS]: inTurn(() => json(mixed), reread.route),
  })
  await loaded()
  const shownProgress = progressSnapshot()

  // when "Open all" is pressed twice
  fireEvent.click(openAll())
  fireEvent.click(openAll())

  // then one PUT with no body and the CSRF header, no dialog, and the page is locked
  expect(calls(PUT_ALL)).toHaveLength(1)
  const init = fetchMock.mock.calls.at(-1)![1] as RequestInit
  expect(init.body).toBeUndefined()
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe(
    'token-1',
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(statusTexts()).toEqual([a.openAll.pending]))
  expectLocked('PUT held')
  expect(document.activeElement).toBe(openAll())

  // and after the 204 the list is read; rows and counts stay until it answers
  put.release(noContent())
  await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))
  await tick()
  expect(badges()).toEqual(['closed', 'open', 'closed'])
  expect(progressSnapshot()).toBe(shownProgress)
  expect(statusTexts()).toEqual([a.openAll.pending])
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expect(screen.queryByText(en.courseProgress.loading)).toBeNull()
  expectLocked('read held')

  // and after the answer every row is open
  reread.release(json(allOpen))
  await waitFor(() => expect(statusTexts()).toEqual([a.openAll.done]))
  expect(badges()).toEqual(['open', 'open', 'open'])
  expectUnlocked('done')
  expect(document.activeElement).toBe(openAll())
  expect(calls(PROGRESS)).toHaveLength(1)
  expect(progressSnapshot()).toBe(shownProgress)
  expect(calls(PUT_ALL)).toHaveLength(1)
  cleanup()

  // and with every lesson open "Open all" still sends the request
  fetchMock.mockReset()
  backend({ [LESSONS]: () => json(allOpen), [PUT_ALL]: noContent })
  await loaded()
  expect(openAll().disabled).toBe(false)
  expect(openAll().getAttribute('aria-disabled')).toBeNull()
  press(openAll())
  await waitFor(() => expect(statusTexts()).toEqual([a.openAll.done]))
  expect(calls(PUT_ALL)).toHaveLength(1)
})

test('[web-course-students/R12-S3] "Close all" asks first and puts the safe choice first', async () => {
  // given the page, with the status of an "Open all" shown
  backend({ [PUT_ALL]: noContent })
  await loaded()
  press(openAll())
  await waitFor(() => expect(statusTexts()).toEqual([a.openAll.done]))
  await waitFor(() =>
    expect(closeAll().getAttribute('aria-disabled')).toBeNull(),
  )
  const before = sent()

  const ways: ((dialog: HTMLElement) => void)[] = [
    (dialog) => fireEvent.click(inDialog(dialog, a.closeAll.keep)),
    escape,
    (dialog) => fireEvent.click(inDialog(dialog, en.ui.closeDialog)),
  ]
  for (const close of ways) {
    const dialog = await openCloseDialog()
    // then the status is cleared, and the dialog asks with "Keep open" first and focused
    expect(statusTexts()).toEqual([])
    expect(within(dialog).getByText(a.closeAll.body)).toBeTruthy()
    const buttons = within(dialog).getAllByRole('button')
    expect(buttons.slice(1).map((item) => item.textContent)).toEqual([
      a.closeAll.keep,
      a.closeAll.confirm,
    ])
    expect(buttons[1].className).toContain('secondary')
    expect(buttons[2].className).toContain('danger')
    expect(document.activeElement).toBe(buttons[1])

    // and every way of closing sends nothing and gives focus back to "Close all"
    close(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitForFocus(closeAll())
    expect(sent()).toEqual(before)
    expect(badges()).toEqual(['closed', 'open', 'closed'])
  }
  cleanup()

  // and the alert of a failed "Open all" is cleared when the dialog opens
  fetchMock.mockReset()
  backend({ [PUT_ALL]: () => problem(500) })
  await loaded()
  press(openAll())
  await screen.findByRole('alert')
  await openCloseDialog()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(queryButton(en.ui.tryAgain)).toBeNull()
})

test('[web-course-students/R12-S4] A confirmed "Close all" locks the dialog until the list is read again', async () => {
  // given the dialog, a held DELETE and a held second lessons request
  const remove = held()
  const reread = held()
  backend({
    [DELETE_ALL]: remove.route,
    [LESSONS]: inTurn(() => json(mixed), reread.route),
  })
  await loaded()
  const shownProgress = progressSnapshot()
  const dialog = await openCloseDialog()
  expect(calls(DELETE_ALL)).toHaveLength(0)

  // when "Close all lessons" is pressed twice and then Escape
  const confirm = inDialog(dialog, a.closeAll.confirm)
  confirm.focus()
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  escape(dialog)

  // then one DELETE with no body, and the dialog is locked during both requests
  await waitFor(() => expect(calls(DELETE_ALL)).toHaveLength(1))
  expect((fetchMock.mock.calls.at(-1)![1] as RequestInit).body).toBeUndefined()
  const expectBusy = () => {
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(confirm.disabled).toBe(true)
    expect(confirm.getAttribute('aria-busy')).toBe('true')
    expect(confirm.textContent).toContain(a.closeAll.confirming)
    expect(inDialog(dialog, a.closeAll.keep).disabled).toBe(true)
    expect(inDialog(dialog, en.ui.closeDialog).disabled).toBe(true)
    const stopped = !fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(stopped, 'Escape is blocked').toBe(true)
    escape(dialog)
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(badges()).toEqual(['closed', 'open', 'closed'])
  }
  expectBusy()
  remove.release(noContent())
  await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))
  await tick()
  expectBusy()

  // and after the answer the dialog closes, the rows are closed and the h1 has focus
  reread.release(json(allClosed))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(badges()).toEqual(['closed', 'closed', 'closed'])
  expect(screen.getAllByText(a.state.closed)).toHaveLength(3)
  expect(statusTexts()).toEqual([a.closeAll.done])
  await waitForFocus(h1())
  expect(h1().textContent).toBe('Lessons for Anna Smith')
  expectUnlocked('done')
  expect(calls(DELETE_ALL)).toHaveLength(1)
  expect(calls(PROGRESS)).toHaveLength(1)
  expect(progressSnapshot()).toBe(shownProgress)
})

test('[web-course-students/R12-S5] A failed "Close all" stays in its dialog', async () => {
  // given the DELETE fails
  backend({ [DELETE_ALL]: () => problem(500) })
  await loaded()
  const dialog = await openCloseDialog()
  const confirm = inDialog(dialog, a.closeAll.confirm)

  // when it is confirmed
  press(confirm)

  // then the dialog stays with the error, and nothing else happens
  expect((await within(dialog).findByRole('alert')).textContent).toBe(GENERIC)
  await waitForFocus(confirm)
  expect(confirm.disabled).toBe(false)
  expect(calls(LESSONS)).toHaveLength(1)
  expect(badges()).toEqual(['closed', 'open', 'closed'])
  expect(statusTexts()).toEqual([])

  // and a second press sends a new DELETE, and "Keep open" closes the dialog
  press(confirm)
  await waitFor(() => expect(calls(DELETE_ALL)).toHaveLength(2))
  await waitFor(() => expect(confirm.disabled).toBe(false))
  fireEvent.click(inDialog(dialog, a.closeAll.keep))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await waitForFocus(closeAll())
  expect(badges()).toEqual(['closed', 'open', 'closed'])
  expectUnlocked('closed')
})

test('[web-course-students/R12-S6] A failed "Open all" can be tried again', async () => {
  for (const outcome of ['204', '500', 'focus moved'] as const) {
    // given the first PUT fails and the second is held
    fetchMock.mockReset()
    const second = held()
    backend({
      [PUT_ALL]: inTurn(() => problem(500), second.route),
      [LESSONS]: inTurn(
        () => json(mixed),
        () => json(allOpen),
      ),
    })
    await loaded()
    press(openAll())

    // then the alert with a secondary "Try again" stands between the status line and table
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(GENERIC)
    expect(statusTexts()).toEqual([])
    const status = emptyStatuses()[0]
    const following = Node.DOCUMENT_POSITION_FOLLOWING
    expect(status.compareDocumentPosition(alert) & following).toBeTruthy()
    expect(
      tryAgain().compareDocumentPosition(screen.getByRole('table')) & following,
    ).toBeTruthy()
    expect(tryAgain().className).toContain('secondary')
    expect(badges()).toEqual(['closed', 'open', 'closed'])
    expect(calls(LESSONS)).toHaveLength(1)
    expect(document.activeElement).toBe(openAll())
    await waitFor(() =>
      expect(openAll().getAttribute('aria-disabled')).toBeNull(),
    )
    expectUnlocked('after the failure')

    // when "Try again" is pressed, the PUT is sent again and the page is locked
    const retry = tryAgain()
    press(retry)
    await waitFor(() =>
      expect(retry.getAttribute('aria-disabled')).toBe('true'),
    )
    fireEvent.click(retry)
    expect(calls(PUT_ALL)).toHaveLength(2)
    expect(retry.disabled).toBe(false)
    expect(document.activeElement).toBe(retry)
    expect(screen.getByRole('alert').textContent).toBe(GENERIC)
    expect(statusTexts()).toEqual([])
    expectLocked('retry held')
    expectPressesIgnored('retry held')

    if (outcome === '500') {
      second.release(problem(500))
      await waitFor(() =>
        expect(retry.getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toBe(GENERIC)
      expect(document.activeElement).toBe(retry)
      expectUnlocked('after the second failure')
    } else {
      const results = screen.getByRole('link', { name: 'Results: Greetings' })
      if (outcome === 'focus moved') results.focus()
      second.release(noContent())
      await waitFor(() => expect(statusTexts()).toEqual([a.openAll.done]))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(queryButton(en.ui.tryAgain)).toBeNull()
      expect(calls(LESSONS)).toHaveLength(2)
      expect(badges()).toEqual(['open', 'open', 'open'])
      await tick()
      await waitForFocus(outcome === 'focus moved' ? results : h1())
    }
    cleanup()
  }

  // and a press of a row button while the alert shows clears it and sends the row's request
  fetchMock.mockReset()
  backend({ [PUT_ALL]: () => problem(500), [PUT_L1]: noContent })
  await loaded()
  press(openAll())
  await screen.findByRole('alert')
  await waitFor(() =>
    expect(openAll().getAttribute('aria-disabled')).toBeNull(),
  )
  press(button('Open lesson: Greetings'))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(queryButton(en.ui.tryAgain)).toBeNull()
  await waitFor(() => expect(calls(PUT_L1)).toHaveLength(1))
})

test('[web-course-students/R12-S7] The change is saved but the list cannot be read again', async () => {
  for (const run of ['close', 'open'] as const) {
    fetchMock.mockReset()
    backend({
      [PUT_ALL]: noContent,
      [DELETE_ALL]: noContent,
      [LESSONS]: inTurn(
        () => json(mixed),
        () => problem(500),
      ),
    })
    await loaded()
    const shownProgress = progressSnapshot()
    if (run === 'close') {
      press(inDialog(await openCloseDialog(), a.closeAll.confirm))
    } else {
      press(openAll())
    }

    // then the old rows stay, with no success status and the alert with "Try again"
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(a.reloadFailed)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(statusTexts()).toEqual([])
    expect(badges()).toEqual(['closed', 'open', 'closed'])
    expect(progressSnapshot()).toBe(shownProgress)
    expect(tryAgain().className).toContain('secondary')
    expect(
      alert.compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await tick()
    await waitForFocus(run === 'close' ? tryAgain() : openAll())

    // and every access button stays locked and ignores presses, the alert stays
    expectLocked(run)
    expectPressesIgnored(run)
    expect(screen.getByRole('alert').textContent).toBe(a.reloadFailed)

    // and "Results" is live
    const results = screen.getByRole('link', { name: 'Results: Greetings' })
    expect(results.getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(results)
    await screen.findByRole('heading', { level: 1, name: /^Results/ })
    cleanup()
  }
})

test('[web-course-students/R12-S8] "Try again" after a failed re-read only reads the list', async () => {
  for (const outcome of ['200', 'focus moved', '500', '404'] as const) {
    fetchMock.mockReset()
    const third = held()
    backend({
      [PUT_ALL]: noContent,
      [LESSONS]: inTurn(
        () => json(mixed),
        () => problem(500),
        third.route,
      ),
    })
    await loaded()
    press(openAll())
    await screen.findByRole('alert')
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
    )
    const before = sent().length

    // when "Try again" is pressed twice
    const retry = tryAgain()
    press(retry)
    fireEvent.click(retry)

    // then only one lessons GET is sent, and the page stays locked
    await waitFor(() =>
      expect(retry.getAttribute('aria-disabled')).toBe('true'),
    )
    fireEvent.click(retry)
    expect(sent().slice(before)).toEqual([LESSONS])
    expect(retry.disabled).toBe(false)
    expect(document.activeElement).toBe(retry)
    expect(screen.getByRole('alert').textContent).toBe(a.reloadFailed)
    expectLocked(outcome)
    expectPressesIgnored(outcome)

    if (outcome === '500') {
      third.release(problem(500))
      await waitFor(() =>
        expect(retry.getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toBe(a.reloadFailed)
      expectLocked('after 500')
      expect(document.activeElement).toBe(retry)
    } else if (outcome === '404') {
      third.release(notFound())
      expect(await screen.findByText(a.notAssigned)).toBeTruthy()
      expect(screen.queryByRole('table')).toBeNull()
      expect(queryButton(en.ui.tryAgain)).toBeNull()
      await waitForFocus(h1())
    } else {
      const results = screen.getByRole('link', { name: 'Results: Greetings' })
      if (outcome === 'focus moved') results.focus()
      third.release(json(allOpen))
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
      expect(badges()).toEqual(['open', 'open', 'open'])
      expect(statusTexts()).toEqual([])
      await waitFor(() =>
        expect(openAll().getAttribute('aria-disabled')).toBeNull(),
      )
      expectUnlocked('after 200')
      await tick()
      await waitForFocus(outcome === 'focus moved' ? results : h1())
    }
    cleanup()
  }
})

test('[web-course-students/R12-S9] The student is no longer assigned, or the session ends', async () => {
  const goneRuns: [Record<string, Route>, 'open' | 'close'][] = [
    [{ [PUT_ALL]: notFound }, 'open'],
    [{ [DELETE_ALL]: notFound }, 'close'],
    [
      { [PUT_ALL]: noContent, [LESSONS]: inTurn(() => json(mixed), notFound) },
      'open',
    ],
    // the same after a "Close all"
    [
      {
        [DELETE_ALL]: noContent,
        [LESSONS]: inTurn(() => json(mixed), notFound),
      },
      'close',
    ],
  ]
  for (const [routes, run] of goneRuns) {
    fetchMock.mockReset()
    backend(routes)
    await loaded()
    if (run === 'close') {
      press(inDialog(await openCloseDialog(), a.closeAll.confirm))
    } else {
      press(openAll())
    }
    expect(await screen.findByText(a.notAssigned)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(h1().textContent).toBe(a.titleFallback)
    await waitForFocus(h1())
    expect(queryButton(a.openAll.action)).toBeNull()
    expect(queryButton(a.closeAll.action)).toBeNull()
    expect(queryButton(en.ui.tryAgain)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(
      screen.queryByRole('list', { name: en.courseProgress.total.teacher }),
    ).toBeNull()
    expect(statusTexts()).toEqual([])
    cleanup()
  }

  const unauthorized = () => problem(401, 'UNAUTHENTICATED')
  const sessionRuns: [Record<string, Route>, 'open' | 'close'][] = [
    [{ [PUT_ALL]: unauthorized }, 'open'],
    [{ [DELETE_ALL]: unauthorized }, 'close'],
    [
      {
        [DELETE_ALL]: noContent,
        [LESSONS]: inTurn(() => json(mixed), unauthorized),
      },
      'close',
    ],
    [
      {
        [PUT_ALL]: noContent,
        [LESSONS]: inTurn(() => json(mixed), unauthorized),
      },
      'open',
    ],
  ]
  for (const [routes, run] of sessionRuns) {
    fetchMock.mockReset()
    backend(routes)
    await loaded()
    if (run === 'close') {
      press(inDialog(await openCloseDialog(), a.closeAll.confirm))
    } else {
      press(openAll())
    }
    expect(
      await screen.findByRole('heading', { level: 1, name: en.login.title }),
    ).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()
  }
})

test('[web-course-students/R12-S10] The list read again has no lessons', async () => {
  for (const run of ['open', 'close'] as const) {
    fetchMock.mockReset()
    backend({
      [PUT_ALL]: noContent,
      [DELETE_ALL]: noContent,
      [LESSONS]: inTurn(
        () => json(mixed),
        () => json([]),
      ),
    })
    await loaded()
    if (run === 'close') {
      press(inDialog(await openCloseDialog(), a.closeAll.confirm))
    } else {
      press(openAll())
    }
    expect(await screen.findByText(a.empty)).toBeTruthy()
    expect(screen.getByRole('link', { name: a.toCourse })).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(
      screen.queryByRole('list', { name: en.courseProgress.total.teacher }),
    ).toBeNull()
    expect(queryButton(a.openAll.action)).toBeNull()
    expect(queryButton(a.closeAll.action)).toBeNull()
    expect(statusTexts()).toEqual([])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitForFocus(h1())
    cleanup()
  }
})

test('[web-course-students/R12-S11] Only one request runs at a time', async () => {
  for (const run of ['put', 'read', 'row'] as const) {
    fetchMock.mockReset()
    const request = held()
    backend({
      [PUT_ALL]: run === 'put' ? request.route : noContent,
      [PUT_L1]: request.route,
      [LESSONS]: inTurn(
        () => json(mixed),
        run === 'read' ? request.route : () => json(allOpen),
      ),
    })
    await loaded()
    if (run === 'row') {
      press(button('Open lesson: Greetings'))
    } else {
      press(openAll())
    }
    await waitFor(() =>
      expect(openAll().getAttribute('aria-disabled')).toBe('true'),
    )
    if (run === 'read') {
      await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))
    }

    // then every access button is aria-disabled and a press on any does nothing
    expectLocked(run)
    expectPressesIgnored(run)

    request.release(run === 'read' ? json(allOpen) : noContent())
    await waitFor(() =>
      expect(openAll().getAttribute('aria-disabled')).toBeNull(),
    )
    expectUnlocked(run)
    cleanup()
  }
})

test('[web-course-students/R12-S12] A late answer changes nothing on another page', async () => {
  const BORIS = 'teacher/courses/c1/students/s2'
  const boris = [lesson('l9', 'Colours', 1)]
  for (const answer of [() => json(allOpen), () => problem(500), notFound]) {
    fetchMock.mockReset()
    const reread = held()
    backend({
      [PUT_ALL]: noContent,
      [LESSONS]: inTurn(() => json(mixed), reread.route),
      [`GET ${BORIS}/lessons`]: () => json(boris),
      [`GET ${BORIS}/progress`]: () =>
        json({ lessons: [], total: { ...counts, answerable: 0 } }),
    })
    await loaded()
    press(openAll())
    await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))

    // when the teacher goes to the course page and then to Boris's lessons
    navigation.to('/teacher/courses/c1')
    await screen.findByRole('heading', { level: 1, name: 'English B1' })
    navigation.to('/teacher/courses/c1/students/s2')
    await screen.findByRole('heading', {
      level: 1,
      name: 'Lessons for Boris Ivanov',
    })
    await screen.findByRole('table', { name: a.tableLabel })
    await tick()
    // the teacher is on a control of the new page
    const focused = screen.getByRole('link', { name: 'Results: Colours' })
    focused.focus()
    const page = screen.getByRole('main').innerHTML

    // and the held read of Anna's list answers
    reread.release(answer())
    await tick()

    // then Boris's page is as it was
    expect(screen.getByRole('main').innerHTML).toBe(page)
    expect(document.activeElement).toBe(focused)
    expect(statusTexts()).toEqual([])
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
  }
})

test('[web-course-students/R12-S13] A progress error and a bulk error show together', async () => {
  for (const run of ['call', 'read'] as const) {
    fetchMock.mockReset()
    backend({
      [PROGRESS]: () => problem(500),
      [PUT_ALL]: run === 'call' ? () => problem(500) : noContent,
      [LESSONS]: inTurn(
        () => json(mixed),
        () => problem(500),
      ),
    })
    open()
    await screen.findByText(en.courseProgress.loadFailed)
    press(openAll())
    const bulkText = run === 'call' ? GENERIC : a.reloadFailed
    await screen.findByText(bulkText)
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('button', { name: en.ui.tryAgain })
          .filter((item) => item.getAttribute('aria-disabled')),
      ).toHaveLength(0),
    )

    // then two alerts, the progress one first, the bulk one before the table
    const alerts = screen.getAllByRole('alert')
    expect(alerts.map((item) => item.textContent)).toEqual([
      en.courseProgress.loadFailed,
      bulkText,
    ])
    expect(
      alerts[1].compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const [progressRetry, bulkRetry] = screen.getAllByRole<HTMLButtonElement>(
      'button',
      { name: en.ui.tryAgain },
    )

    // and each button sends only its own request and leaves the other alert
    let before = sent().length
    press(progressRetry)
    await waitFor(() => expect(sent().slice(before)).toEqual([PROGRESS]))
    await tick()
    expect(sent().slice(before)).toEqual([PROGRESS])
    expect(screen.getByText(bulkText)).toBeTruthy()

    before = sent().length
    const own = run === 'call' ? PUT_ALL : LESSONS
    press(bulkRetry)
    await waitFor(() => expect(sent().slice(before)).toEqual([own]))
    await tick()
    expect(sent().slice(before)).toEqual([own])
    expect(screen.getByText(en.courseProgress.loadFailed)).toBeTruthy()
    cleanup()
  }
})
