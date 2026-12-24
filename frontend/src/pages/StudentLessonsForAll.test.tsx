import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'
import { emptyStatuses, statusTexts } from '../test-status'
import { waitForFocus } from '../test-focus'

// "All students" on the student's lessons page: one lesson for every student of the course
// (web-course-students R13).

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

const failed = () => problem(500)
const notFound = () => problem(404, 'NOT_FOUND')
const unauthorized = () => problem(401, 'UNAUTHENTICATED')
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
const greetingsOpen = [{ ...mixed[0], open: true }, mixed[1], mixed[2]]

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
const ofLesson = [
  { id: 's1', name: 'Anna Smith', open: true, openedAt: null },
  { id: 's2', name: 'Boris Ivanov', open: false, openedAt: null },
]

const BASE = 'teacher/courses/c1/students/s1'
const LESSONS = `GET ${BASE}/lessons`
const PROGRESS = `GET ${BASE}/progress`
const PUT_ALL = `PUT ${BASE}/lessons/access`
const forLesson = (id: string) => `teacher/courses/c1/lessons/${id}`
const STUDENTS_L1 = `GET ${forLesson('l1')}/students`
const STUDENTS_L3 = `GET ${forLesson('l3')}/students`
const PUT_FOR_ALL = `PUT ${forLesson('l1')}/access`
const DELETE_FOR_ALL = `DELETE ${forLesson('l1')}/access`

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
      [STUDENTS_L1]: ofLesson,
      [STUDENTS_L3]: ofLesson,
      'GET teacher/courses/c1/students': students,
    }
    return Promise.resolve(key in answers ? json(answers[key]) : problem(500))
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
const s = a.allStudents
const GENERIC = en.errors.INTERNAL_ERROR
const fill = (text: string, title: string) => text.replace('{{title}}', title)

function progressSnapshot() {
  return screen
    .getAllByRole('list')
    .map((list) => list.textContent)
    .join('|')
}

async function loaded() {
  render(
    <MemoryRouter initialEntries={['/teacher/courses/c1/students/s1']}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('table', { name: a.tableLabel })
  await screen.findByRole('list', { name: en.courseProgress.total.teacher })
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const forAll = (title = 'Greetings') => button(fill(s.actionFor, title))
const openAll = () => button(a.openAll.action)
const tryAgain = () => button(en.ui.tryAgain)
const h1 = () => screen.getByRole('heading', { level: 1 })
const accessButtons = () => [
  openAll(),
  button(a.closeAll.action),
  ...within(screen.getByRole('table')).getAllByRole<HTMLButtonElement>(
    'button',
  ),
]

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

function expectPressesIgnored(where: string) {
  const before = sent()
  for (const item of accessButtons()) {
    fireEvent.click(item)
  }
  expect(sent(), where).toEqual(before)
  expect(screen.queryByRole('dialog'), where).toBeNull()
}

const rowTitles = () =>
  accessButtons()
    .map((item) => item.getAttribute('aria-label') ?? '')
    .filter((name) => name.startsWith('All students: '))
    .map((name) => name.replace('All students: ', ''))

const rowState = (title: string) =>
  screen.queryByRole('button', { name: `Close lesson: ${title}` })
    ? 'open'
    : 'closed'

function press(item: HTMLButtonElement) {
  item.focus()
  fireEvent.click(item)
}

function escape(dialog: HTMLElement) {
  fireEvent.keyDown(dialog, { key: 'Escape' })
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
}

const inDialog = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name })
const queryInDialog = (dialog: HTMLElement, name: string) =>
  within(dialog).queryByRole('button', { name })

const studentList = (dialog: HTMLElement) =>
  within(dialog).findByRole('list', { name: s.listLabel })

function openDialog(title = 'Greetings') {
  press(forAll(title))
  return screen.getByRole<HTMLDialogElement>('dialog', {
    name: fill(s.actionFor, title),
  })
}

async function openReady(title = 'Greetings') {
  const dialog = openDialog(title)
  await studentList(dialog)
  return dialog
}

async function openConfirm() {
  press(inDialog(await openReady(), s.close))
  return screen.getByRole<HTMLDialogElement>('dialog', {
    name: fill(s.confirm.title, 'Greetings'),
  })
}

// Opens the dialog of "Greetings" and sends one of its two calls.
async function send(action: 'open' | 'close') {
  if (action === 'open') {
    const dialog = await openReady()
    const pressed = inDialog(dialog, s.open)
    press(pressed)
    return { dialog, pressed }
  }
  const dialog = await openConfirm()
  const pressed = inDialog(dialog, s.close)
  press(pressed)
  return { dialog, pressed }
}

const noDialog = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

const tick = () => new Promise((resolve) => setTimeout(resolve, 20))

// The dialog is busy: the pressed button and every other control are disabled and Escape
// does nothing.
function expectBusy(
  dialog: HTMLElement,
  pressed: HTMLButtonElement,
  label: string,
  others: string[],
) {
  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(pressed.disabled).toBe(true)
  expect(pressed.getAttribute('aria-busy')).toBe('true')
  expect(pressed.textContent).toContain(label)
  for (const name of [...others, en.ui.closeDialog]) {
    expect(inDialog(dialog, name).disabled, name).toBe(true)
  }
  const stopped = !fireEvent.keyDown(document.body, { key: 'Escape' })
  expect(stopped, 'Escape is blocked').toBe(true)
  escape(dialog)
  expect(screen.getByRole('dialog')).toBe(dialog)
}

test('[web-course-students/R13-S1] Every row ends with "All students"', async () => {
  // given the loaded table
  backend()
  await loaded()

  // then each row holds, in this order, "Results", the row button and "All students"
  for (const [title, action] of [
    ['Greetings', 'Open'],
    ['At the market', 'Close'],
    ['Past simple', 'Open'],
  ]) {
    const last = forAll(title)
    const controls = [...last.parentElement!.children]
    expect(controls.map((item) => item.getAttribute('aria-label'))).toEqual([
      `Results: ${title}`,
      `${action} lesson: ${title}`,
      `All students: ${title}`,
    ])
    expect(last.textContent).toBe(s.action)
    expect(last.className).toContain('muted')
    expect(last.className).toBe((controls[1] as HTMLElement).className)
  }
})

test('[web-course-students/R13-S2] The dialog lists the course’s students with the lesson’s state', async () => {
  // given a held students request and an earlier status
  const list = held()
  backend({ [STUDENTS_L1]: list.route, [PUT_ALL]: noContent })
  await loaded()
  press(openAll())
  await waitFor(() => expect(statusTexts()).toEqual([a.openAll.done]))
  await waitFor(() => expectUnlocked('after "Open all"'))

  // when "All students" is pressed
  const dialog = openDialog()

  // then the list is asked for, the actions wait and "Cancel" has focus
  expect(calls(STUDENTS_L1)).toHaveLength(1)
  expect(statusTexts()).toEqual([])
  expect(within(dialog).getByText(en.ui.loading)).toBeTruthy()
  expect(inDialog(dialog, s.close).disabled).toBe(true)
  expect(inDialog(dialog, s.open).disabled).toBe(true)
  expect(document.activeElement).toBe(inDialog(dialog, s.cancel))

  // and after the answer the list holds the students in order with their states
  list.release(json(ofLesson))
  const shown = await studentList(dialog)
  const items = within(shown).getAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual([
    `Anna Smith${a.state.open}`,
    `Boris Ivanov${a.state.closed}`,
  ])
  expect(items[0].querySelector('svg')).toBeNull()
  expect(items[1].querySelector('svg')).not.toBeNull()
  expect(shown.getAttribute('tabindex')).toBe('0')
  const foot = [s.cancel, s.close, s.open].map((name) => inDialog(dialog, name))
  expect(foot[0].parentElement!.children).toHaveLength(3)
  expect([...foot[0].parentElement!.children]).toEqual(foot)
  expect(foot[1].className).toContain('secondary')
  expect(foot[2].className).toContain('primary')
  expect(foot[1].disabled).toBe(false)
  expect(foot[2].disabled).toBe(false)
  expect(document.activeElement).toBe(foot[0])
  cleanup()

  // and the alert of a failed "Open all" is cleared, and with every student open both
  // actions are enabled
  fetchMock.mockReset()
  backend({
    [PUT_ALL]: failed,
    [STUDENTS_L1]: () =>
      json(ofLesson.map((item) => ({ ...item, open: true }))),
  })
  await loaded()
  press(openAll())
  await screen.findByRole('alert')
  await waitFor(() => expectUnlocked('after the failure'))
  const again = await openReady()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(inDialog(again, s.close).disabled).toBe(false)
  expect(inDialog(again, s.open).disabled).toBe(false)
})

test('[web-course-students/R13-S3] The list cannot be loaded or is empty', async () => {
  // given a 500, and a retry held twice
  const second = held()
  const third = held()
  backend({ [STUDENTS_L1]: inTurn(failed, second.route, third.route) })
  await loaded()
  const dialog = openDialog()

  // then the alert, "Cancel" and "Try again" in the place of the actions
  const alert = await within(dialog).findByRole('alert')
  expect(alert.textContent).toBe(s.loadFailed)
  expect(within(dialog).queryByRole('list')).toBeNull()
  const retry = inDialog(dialog, en.ui.tryAgain)
  expect([...retry.parentElement!.children]).toEqual([
    inDialog(dialog, s.cancel),
    retry,
  ])
  expect(retry.className).toContain('secondary')

  // and while the retry is pending it keeps focus and is aria-disabled
  press(retry)
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  expect(retry.disabled).toBe(false)
  fireEvent.click(retry)
  expect(calls(STUDENTS_L1)).toHaveLength(2)
  expect(document.activeElement).toBe(retry)

  // and after another failure the alert stays and focus stays on it
  second.release(problem(500))
  await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())
  expect(within(dialog).getByRole('alert').textContent).toBe(s.loadFailed)
  expect(document.activeElement).toBe(retry)

  // and after a successful one the list shows and focus is on "Cancel"
  press(retry)
  third.release(json(ofLesson))
  await studentList(dialog)
  expect(within(dialog).queryByRole('alert')).toBeNull()
  await waitForFocus(inDialog(dialog, s.cancel))
  cleanup()

  // and a malformed entry is the same load error
  for (const entry of [
    { name: 'Anna', open: true },
    { id: 's1', name: 7, open: true },
    { id: 's1', name: 'Anna', open: 'yes' },
  ]) {
    fetchMock.mockReset()
    backend({ [STUDENTS_L1]: () => json([ofLesson[1], entry]) })
    await loaded()
    const bad = openDialog()
    expect((await within(bad).findByRole('alert')).textContent).toBe(
      s.loadFailed,
    )
    expect(within(bad).queryByRole('list')).toBeNull()
    expect(inDialog(bad, en.ui.tryAgain)).toBeTruthy()
    expect(queryInDialog(bad, s.close)).toBeNull()
    expect(queryInDialog(bad, s.open)).toBeNull()
    cleanup()
  }

  // and an empty course shows the text with "Cancel" only, focused
  fetchMock.mockReset()
  backend({ [STUDENTS_L1]: () => json([]) })
  await loaded()
  const empty = openDialog()
  expect(await within(empty).findByText(s.empty)).toBeTruthy()
  const only = inDialog(empty, s.cancel)
  expect(within(empty).getAllByRole('button')).toEqual([
    inDialog(empty, en.ui.closeDialog),
    only,
  ])
  expect(document.activeElement).toBe(only)
})

test('[web-course-students/R13-S4] Closing the dialog sends nothing and a late list is ignored', async () => {
  const ways: ((dialog: HTMLElement) => void)[] = [
    (dialog) => fireEvent.click(inDialog(dialog, s.cancel)),
    escape,
    (dialog) => fireEvent.click(inDialog(dialog, en.ui.closeDialog)),
  ]
  // the list is shown
  backend()
  await loaded()
  for (const close of ways) {
    const dialog = await openReady()
    const before = sent()
    close(dialog)
    await noDialog()
    await waitForFocus(forAll())
    await tick()
    expect(sent()).toEqual(before)
    expect(rowState('Greetings')).toBe('closed')
  }
  cleanup()

  // the list is held: a late answer changes nothing, also with another dialog open
  for (const answer of [() => json(ofLesson), notFound, failed]) {
    for (const [index, close] of ways.entries()) {
      fetchMock.mockReset()
      const late = held()
      const own = held()
      backend({ [STUDENTS_L1]: late.route, [STUDENTS_L3]: own.route })
      await loaded()
      close(openDialog())
      await noDialog()
      await waitForFocus(forAll())
      const before = sent()
      if (index === 0) {
        // nothing is opened meanwhile
        const page = screen.getByRole('main').innerHTML
        late.release(answer())
        await tick()
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(screen.getByRole('main').innerHTML).toBe(page)
        expect(sent()).toEqual(before)
      } else {
        const next = openDialog('Past simple')
        late.release(answer())
        await tick()
        expect(screen.getByRole('dialog')).toBe(next)
        expect(within(next).getByText(en.ui.loading)).toBeTruthy()
        expect(within(next).queryByRole('alert')).toBeNull()
        expect(sent()).toEqual([...before, STUDENTS_L3])
        own.release(json([{ id: 's9', name: 'Vera', open: false }]))
        const shown = await studentList(next)
        expect(within(shown).getAllByRole('listitem')).toHaveLength(1)
        expect(shown.textContent).toContain('Vera')
      }
      cleanup()
    }
  }
})

test('[web-course-students/R13-S5] "Open for all" opens the lesson and reads the list again', async () => {
  // given a held PUT and a held second lessons request
  const put = held()
  const reread = held()
  backend({
    [PUT_FOR_ALL]: put.route,
    [LESSONS]: inTurn(() => json(mixed), reread.route),
  })
  await loaded()
  const progress = progressSnapshot()
  const dialog = await openReady()
  const open = inDialog(dialog, s.open)

  // when "Open for all" is pressed twice and then Escape
  open.focus()
  fireEvent.click(open)
  fireEvent.click(open)
  escape(dialog)

  // then one PUT with no body and the CSRF header, and the dialog is locked
  expect(calls(PUT_FOR_ALL)).toHaveLength(1)
  const init = fetchMock.mock.calls.at(-1)![1] as RequestInit
  expect(init.body).toBeUndefined()
  expect((init.headers as Record<string, string>)['X-XSRF-TOKEN']).toBe(
    'token-1',
  )
  const locked = () => {
    expectBusy(dialog, open, s.opening, [s.cancel, s.close])
    expect(rowState('Greetings')).toBe('closed')
    expect(statusTexts()).toEqual([])
  }
  locked()
  put.release(noContent())
  await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))
  await tick()
  locked()

  // and after the answer the dialog closes, the row is open and the h1 has focus
  reread.release(json(greetingsOpen))
  await noDialog()
  expect(rowState('Greetings')).toBe('open')
  expect(statusTexts()).toEqual([fill(s.opened, 'Greetings')])
  await waitForFocus(h1())
  expectUnlocked('done')
  expect(calls(PUT_FOR_ALL)).toHaveLength(1)
  expect(calls(LESSONS)).toHaveLength(2)
  expect(calls(PROGRESS)).toHaveLength(1)
  expect(progressSnapshot()).toBe(progress)
})

test('[web-course-students/R13-S6] "Close for all" asks first in a dialog that replaces the list', async () => {
  backend()
  await loaded()
  await openReady()
  const before = sent()
  const ways: ((dialog: HTMLElement) => void)[] = [
    (dialog) => fireEvent.click(inDialog(dialog, s.confirm.keep)),
    escape,
    (dialog) => fireEvent.click(inDialog(dialog, en.ui.closeDialog)),
  ]
  for (const back of ways) {
    // when "Close for all" is pressed
    const list = screen.getByRole('dialog')
    press(inDialog(list, s.close))

    // then one dialog, the confirmation, with "Keep open" first and focused
    expect(list.isConnected).toBe(false)
    const confirm = screen.getByRole('dialog')
    expect(document.querySelectorAll('dialog')).toHaveLength(1)
    expect(confirm).toBe(
      screen.getByRole('dialog', {
        name: fill(s.confirm.title, 'Greetings'),
      }),
    )
    expect(within(confirm).getByText(s.confirm.body)).toBeTruthy()
    const buttons = within(confirm).getAllByRole('button').slice(1)
    expect(buttons.map((item) => item.textContent)).toEqual([
      s.confirm.keep,
      s.close,
    ])
    expect(buttons[0].className).toContain('secondary')
    expect(buttons[1].className).toContain('danger')
    expect(document.activeElement).toBe(buttons[0])

    // and every way back shows the same list with focus on "Close for all"
    back(confirm)
    const again = screen.getByRole('dialog', {
      name: fill(s.actionFor, 'Greetings'),
    })
    expect(
      within(again)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([`Anna Smith${a.state.open}`, `Boris Ivanov${a.state.closed}`])
    await waitForFocus(inDialog(again, s.close))
    await tick()
    expect(document.activeElement).toBe(inDialog(again, s.close))
    expect(sent()).toEqual(before)
  }
})

test('[web-course-students/R13-S7] A confirmed "Close for all" closes the lesson', async () => {
  const remove = held()
  const reread = held()
  backend({
    [DELETE_FOR_ALL]: remove.route,
    [LESSONS]: inTurn(() => json(greetingsOpen), reread.route),
  })
  await loaded()
  const dialog = await openConfirm()
  expect(calls(DELETE_FOR_ALL)).toHaveLength(0)

  // when "Close for all" is pressed twice
  const confirm = inDialog(dialog, s.close)
  confirm.focus()
  fireEvent.click(confirm)
  fireEvent.click(confirm)

  // then one DELETE with no body, and the confirmation is locked during both requests
  expect(calls(DELETE_FOR_ALL)).toHaveLength(1)
  expect((fetchMock.mock.calls.at(-1)![1] as RequestInit).body).toBeUndefined()
  const locked = () => {
    expectBusy(dialog, confirm, s.closing, [s.confirm.keep])
    expect(rowState('Greetings')).toBe('open')
  }
  locked()
  remove.release(noContent())
  await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))
  await tick()
  locked()

  reread.release(json(mixed))
  await noDialog()
  expect(rowState('Greetings')).toBe('closed')
  expect(statusTexts()).toEqual([fill(s.closed, 'Greetings')])
  await waitForFocus(h1())
  expect(calls(DELETE_FOR_ALL)).toHaveLength(1)
  expect(calls(PROGRESS)).toHaveLength(1)
})

test('[web-course-students/R13-S8] A failed call stays in the dialog', async () => {
  for (const action of ['open', 'close'] as const) {
    fetchMock.mockReset()
    const key = action === 'open' ? PUT_FOR_ALL : DELETE_FOR_ALL
    const first = held()
    const rows = action === 'open' ? mixed : greetingsOpen
    const old = action === 'open' ? 'closed' : 'open'
    backend({
      [key]: inTurn(first.route, failed),
      [LESSONS]: () => json(rows),
    })
    await loaded()
    const { dialog, pressed } = await send(action)
    // a browser takes focus off a disabled button, jsdom does not: take it off as one does
    pressed.removeAttribute('disabled')
    pressed.blur()
    pressed.setAttribute('disabled', '')
    expect(document.activeElement).toBe(document.body)
    first.release(problem(500))

    // then the dialog stays with the error, and nothing else happens
    expect((await within(dialog).findByRole('alert')).textContent).toBe(GENERIC)
    await waitForFocus(pressed)
    expect(screen.getByRole('dialog')).toBe(dialog)
    for (const item of within(dialog).getAllByRole<HTMLButtonElement>(
      'button',
    )) {
      expect(item.disabled, item.textContent!).toBe(false)
    }
    expect(calls(LESSONS)).toHaveLength(1)
    expect(rowState('Greetings')).toBe(old)
    expect(statusTexts()).toEqual([])
    expect(screen.getAllByRole('alert')).toHaveLength(1)

    // and a second press sends a new request
    press(pressed)
    await waitFor(() => expect(calls(key)).toHaveLength(2))
    await waitFor(() => expect(pressed.disabled).toBe(false))

    // and closing the dialogs returns focus to the row's "All students"
    if (action === 'close') {
      fireEvent.click(inDialog(dialog, s.confirm.keep))
      const list = screen.getByRole('dialog')
      expect(within(list).queryByRole('alert')).toBeNull()
      fireEvent.click(inDialog(list, s.cancel))
    } else {
      fireEvent.click(inDialog(dialog, s.cancel))
    }
    await noDialog()
    await waitForFocus(forAll())
    expectUnlocked(action)
    cleanup()
  }
})

test('[web-course-students/R13-S9] The change is saved but the list cannot be read again', async () => {
  for (const action of ['open', 'close'] as const) {
    fetchMock.mockReset()
    const third = held()
    const rows = action === 'open' ? mixed : greetingsOpen
    const old = action === 'open' ? 'closed' : 'open'
    backend({
      [PUT_FOR_ALL]: noContent,
      [DELETE_FOR_ALL]: noContent,
      [LESSONS]: inTurn(() => json(rows), failed, third.route),
    })
    await loaded()
    await send(action)

    // then the dialog closes, the old rows stay and "Try again" has focus
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(a.reloadFailed)
    await noDialog()
    expect(statusTexts()).toEqual([])
    expect(rowState('Greetings')).toBe(old)
    await tick()
    await waitForFocus(tryAgain())
    expectLocked(action)
    expectPressesIgnored(action)

    // and "Try again" only reads the list, with the page locked meanwhile
    const before = sent().length
    const retry = tryAgain()
    press(retry)
    await waitFor(() =>
      expect(retry.getAttribute('aria-disabled')).toBe('true'),
    )
    expect(sent().slice(before)).toEqual([LESSONS])
    expectLocked('retry held')
    expectPressesIgnored('retry held')

    third.release(json(action === 'open' ? greetingsOpen : mixed))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(rowState('Greetings')).toBe(action === 'open' ? 'open' : 'closed')
    await waitForFocus(h1())
    expect(sent().slice(before)).toEqual([LESSONS])
    cleanup()
  }
})

test('[web-course-students/R13-S10] A lesson, student or course that is gone', async () => {
  const without = () => json([mixed[1], mixed[2]])
  for (const source of ['students', 'open', 'close'] as const) {
    for (const outcome of ['without', 'gone', 'listed', 'failed'] as const) {
      const where = `${source}, ${outcome}`
      fetchMock.mockReset()
      const reread = held()
      // "Close for all" starts from an open lesson, so that the old row and a listed one differ
      const closing = source === 'close'
      const rows = closing ? greetingsOpen : mixed
      const listed = closing ? mixed : greetingsOpen
      const reads = { without, gone: notFound, listed, failed }
      backend({
        [STUDENTS_L1]: source === 'students' ? notFound : () => json(ofLesson),
        [PUT_FOR_ALL]: notFound,
        [DELETE_FOR_ALL]: notFound,
        [LESSONS]: inTurn(() => json(rows), reread.route),
      })
      await loaded()
      let dialog: HTMLElement | undefined
      if (source === 'students') {
        openDialog()
      } else {
        dialog = (await send(source)).dialog
      }
      await waitFor(() => expect(calls(LESSONS)).toHaveLength(2))
      await tick()

      // then after a 404 of a call the dialog stays locked; after a 404 of the list it has
      // closed and the page is locked
      if (dialog) {
        expect(screen.getByRole('dialog'), where).toBe(dialog)
        expect(inDialog(dialog, en.ui.closeDialog).disabled, where).toBe(true)
      } else {
        expect(screen.queryByRole('dialog'), where).toBeNull()
        expect(document.activeElement, where).toBe(forAll())
        expectLocked(where)
        expectPressesIgnored(where)
      }

      const read = reads[outcome]
      reread.release(typeof read === 'function' ? read() : json(read))
      await noDialog()
      expect(calls(PROGRESS), where).toHaveLength(1)
      expect(calls(LESSONS), where).toHaveLength(2)
      expect(statusTexts(), where).toEqual([])
      if (outcome === 'gone') {
        expect(await screen.findByText(a.notAssigned)).toBeTruthy()
        expect(screen.queryByRole('table'), where).toBeNull()
        await waitForFocus(h1())
      } else {
        const banner = await screen.findByRole('alert')
        expect(banner.textContent, where).toBe(
          outcome === 'without' ? en.lessons.errors.gone : en.errors.generic,
        )
        expect(
          screen.queryByRole('button', { name: en.ui.tryAgain }),
          where,
        ).toBeNull()
        if (outcome === 'without') {
          expect(rowTitles(), where).toEqual(['At the market', 'Past simple'])
          await waitForFocus(forAll('At the market'))
        } else {
          // the listed answer flips the row, a failed read keeps the old one
          expect(rowState('Greetings'), where).toBe(
            (outcome === 'listed') !== closing ? 'open' : 'closed',
          )
          await waitForFocus(forAll())
        }
        expectUnlocked(where)
      }
      cleanup()
    }
  }

  // and with no next row focus goes to the row before, and with no row left to the h1
  for (const [rows, gone, left] of [
    [mixed, 'l3', 'At the market'],
    [[mixed[0]], 'l1', undefined],
  ] as const) {
    for (const source of ['students', 'call'] as const) {
      fetchMock.mockReset()
      const title = rows.find((item) => item.id === gone)!.title
      backend({
        [`GET ${forLesson(gone)}/students`]:
          source === 'students' ? notFound : () => json(ofLesson),
        [`PUT ${forLesson(gone)}/access`]: notFound,
        [LESSONS]: inTurn(
          () => json(rows),
          () => json(rows.filter((item) => item.id !== gone)),
        ),
      })
      await loaded()
      if (source === 'students') {
        openDialog(title)
      } else {
        press(inDialog(await openReady(title), s.open))
      }
      expect((await screen.findByRole('alert')).textContent).toBe(
        en.lessons.errors.gone,
      )
      await noDialog()
      if (left) {
        await waitForFocus(forAll(left))
      } else {
        expect(screen.getByText(a.empty)).toBeTruthy()
        await waitForFocus(h1())
      }
      cleanup()
    }
  }
})

test('[web-course-students/R13-S11] The list read again is empty or not found, or the session ends', async () => {
  for (const action of ['open', 'close'] as const) {
    for (const [read, text] of [
      [() => json([]), a.empty],
      [notFound, a.notAssigned],
    ] as const) {
      fetchMock.mockReset()
      backend({
        [PUT_FOR_ALL]: noContent,
        [DELETE_FOR_ALL]: noContent,
        [LESSONS]: inTurn(() => json(mixed), read),
      })
      await loaded()
      await send(action)
      expect(await screen.findByText(text)).toBeTruthy()
      await noDialog()
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
      expect(screen.queryByRole('alert')?.textContent ?? '').toBe(
        text === a.notAssigned ? a.notAssigned : '',
      )
      expect(statusTexts().filter((entry) => entry !== a.notAssigned)).toEqual(
        [],
      )
      expect(emptyStatuses().length).toBeGreaterThan(0)
      await waitForFocus(h1())
      cleanup()
    }
  }

  const sessions: [Record<string, Route>, 'load' | 'open' | 'close'][] = [
    [{ [STUDENTS_L1]: unauthorized }, 'load'],
    [{ [PUT_FOR_ALL]: unauthorized }, 'open'],
    [{ [DELETE_FOR_ALL]: unauthorized }, 'close'],
    [
      {
        [PUT_FOR_ALL]: noContent,
        [LESSONS]: inTurn(() => json(mixed), unauthorized),
      },
      'open',
    ],
    [
      {
        [DELETE_FOR_ALL]: noContent,
        [LESSONS]: inTurn(() => json(mixed), unauthorized),
      },
      'close',
    ],
  ]
  for (const [routes, run] of sessions) {
    fetchMock.mockReset()
    backend(routes)
    await loaded()
    if (run === 'load') {
      openDialog()
    } else {
      await send(run)
    }
    expect(
      await screen.findByRole('heading', { level: 1, name: en.login.title }),
    ).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()
  }
})
