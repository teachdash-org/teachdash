import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { BrowserRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import i18next from 'i18next'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import buttonStyles from '../ui/Button.module.css'
import panelStyles from '../ui/Panel.module.css'
import badgeStyles from '../ui/StatusBadge.module.css'
import tableStyles from '../ui/DataTable.module.css'
import { waitForFocus } from '../test-focus'
import { emptyStatuses, statusTexts } from '../test-status'
import { expectLanguageRetry, languageRequests } from '../test-language-retry'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  // A test that failed in `ru` must not leave the next ones in it.
  await i18next.changeLanguage('en')
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.history.pushState({}, '', '/')
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function jsonPage(items: unknown[]) {
  return json({ items, total: items.length })
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const teacherUser = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

function student(over: Record<string, unknown> = {}) {
  return {
    id: '10',
    name: 'Anna Smith',
    email: 'anna@example.com',
    timeZone: 'Europe/Berlin',
    active: true,
    nativeLanguage: 'en',
    ...over,
  }
}

type Handler = () => Response | Promise<Response>

const LIST = 'GET teacher/students'
const RESET = 'POST teacher/students/10/reset-link'

// Answers by "METHOD path"; /api/me is the teacher.
function backend(routes: Record<string, Handler>, user: unknown = teacherUser) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/', '').split('?')[0]}`
    if (key === 'GET me') {
      return Promise.resolve(
        user ? json(user) : problem(401, 'UNAUTHENTICATED'),
      )
    }
    const handler = routes[key]
    if (handler) return Promise.resolve(handler())
    // The page asks for the homework counts beside its list: none are waiting.
    if (key === 'GET teacher/homework/waiting') {
      return Promise.resolve(json({ total: 0, students: [] }))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

function calls(key: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      `${(call[1] as RequestInit | undefined)?.method ?? 'GET'} ${String(call[0]).replace('/api/', '').split('?')[0]}` ===
      key,
  )
}

function open(path = '/teacher/students') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

function pageHeader() {
  const main = screen.getByRole('main')
  return within(main.firstElementChild as HTMLElement)
}

function studentRow(name: string) {
  const row = screen.getByText(name, { exact: true }).closest('tr')
  expect(row).toBeInstanceOf(HTMLTableRowElement)
  return row as HTMLTableRowElement
}

async function rowOf(name: string) {
  await screen.findByText(name, { exact: true })
  return within(studentRow(name))
}

function resetButton(row: ReturnType<typeof within>, name = 'Anna Smith') {
  return row.getByRole('button', {
    name: en.students.resetLink.aria.replace('{{name}}', name),
  }) as HTMLButtonElement
}

function followAfter(row: HTMLTableRowElement) {
  const follow = row.nextElementSibling
  expect(follow).toBeInstanceOf(HTMLTableRowElement)
  const cell = within(follow as HTMLElement).getByRole('cell')
  expect(cell.getAttribute('colspan')).toBe('4')
  return within(follow as HTMLElement)
}

// The alert of the follow row after the student's row.
const rowAlert = (name: string) =>
  followAfter(studentRow(name)).getByRole('alert')

const linkLabel = (name: string) =>
  en.issuedLink.label.replace('{{name}}', name)

test('[web-teacher-students/R1-S1] Each student is shown', async () => {
  // given
  backend({
    [LIST]: () =>
      jsonPage([
        student({ id: '1' }),
        student({
          id: '2',
          name: 'Boris Ivanov',
          email: 'boris@example.com',
          timeZone: 'Europe/Moscow',
          nativeLanguage: 'ru',
        }),
      ]),
  })

  // when
  open()

  // then
  const table = await screen.findByRole('table', { name: en.students.table })
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
    'Students',
  )
  expect(pageHeader().getByText('2', { exact: true })).toBeTruthy()
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual([
    en.students.columns.name,
    en.students.columns.nativeLanguage,
    en.students.columns.timeZone,
    en.students.columns.actions,
  ])
  const rows = Array.from(
    table.querySelectorAll<HTMLTableRowElement>('tbody > tr'),
  )
  expect(rows).toHaveLength(2)
  const first = within(rows[0])
  for (const text of [
    'Anna Smith',
    'anna@example.com',
    'English',
    'Europe/Berlin',
  ]) {
    expect(first.getByText(text)).toBeTruthy()
  }
  expect(
    first.getByText(/^Central European Time \(UTC\+0[12]:00\)$/),
  ).toBeTruthy()
  const second = within(rows[1])
  for (const text of [
    'Boris Ivanov',
    'boris@example.com',
    'Russian',
    'Moscow Standard Time (UTC+03:00)',
    'Europe/Moscow',
  ]) {
    expect(second.getByText(text)).toBeTruthy()
  }
  const rail = screen.getByRole('navigation', { name: en.rail.label })
  const current = within(rail).getByRole('link', { name: en.rail.students })
  expect(current.getAttribute('aria-current')).toBe('page')
  expect(
    within(rail)
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBeNull()
  expect(current.querySelector('path')?.getAttribute('d')).toBe(
    'M3 15.5c.4-2.3 2.2-3.8 4.5-3.8s4.1 1.5 4.5 3.8',
  )
  expect(
    within(rail)
      .getByRole('link', { name: en.rail.courses })
      .querySelector('path')
      ?.getAttribute('d'),
  ).not.toBe(current.querySelector('path')?.getAttribute('d'))
})

test('[web-teacher-students/R1-S2] No students yet', async () => {
  // given
  backend({ [LIST]: () => jsonPage([]) })

  // when
  open()

  // then
  expect(await screen.findByText(en.students.empty)).toBeTruthy()
  const add = screen.getByRole('button', { name: en.students.add })
  expect(add.classList.contains(buttonStyles.primary)).toBe(true)
  expect(pageHeader().getByText('0', { exact: true })).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

test.each([true, false])(
  '[web-teacher-students/R1-S3] The list is loading before an empty response (%s)',
  async (empty) => {
    // given a held list response
    let resolveList!: (response: Response) => void
    backend({
      [LIST]: () =>
        new Promise<Response>((resolve) => {
          resolveList = resolve
        }),
    })

    // when
    open()

    // then
    expect(await screen.findByText(en.ui.loading)).toBeTruthy()
    await waitFor(() => expect(resolveList).toBeDefined())
    expect(screen.queryByText(en.students.empty)).toBeNull()
    expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })
        .disabled,
    ).toBe(false)
    resolveList(jsonPage(empty ? [] : [student()]))
    if (empty) {
      expect(await screen.findByText(en.students.empty)).toBeTruthy()
    } else {
      expect(await screen.findByText('Anna Smith')).toBeTruthy()
      expect(screen.queryByText(en.students.empty)).toBeNull()
    }
  },
)

test('[web-teacher-students/R1-S4] The list fails to load', async () => {
  // given
  let attempt = 0
  backend({
    [LIST]: () =>
      attempt++ === 0 ? problem(500, 'INTERNAL_ERROR') : jsonPage([student()]),
  })

  // when
  open()

  // then
  const alert = await screen.findByRole('alert')
  const retry = screen.getByRole('button', { name: en.ui.tryAgain })
  expect(alert.textContent).toBe(en.students.loadFailed)
  expect(alert.contains(retry)).toBe(false)
  expect(retry.classList.contains(buttonStyles.secondary)).toBe(true)
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })
      .disabled,
  ).toBe(false)
  expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
  fireEvent.click(retry)
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(screen.queryByText(en.students.loadFailed)).toBeNull()
  cleanup()
  fetchMock.mockReset()

  // a retry is pending, fails again, then succeeds
  let list: Handler = () => problem(500, 'INTERNAL_ERROR')
  backend({ [LIST]: () => list() })
  const again = open()
  const button = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  const failed = held()
  list = failed.handler
  await pressRetry(button)
  failed.release(problem(500, 'INTERNAL_ERROR'))
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull())
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(button)
  expect(screen.getByRole('alert').textContent).toBe(en.students.loadFailed)
  expect(document.activeElement).toBe(button)
  const answered = held()
  list = answered.handler
  await pressRetry(button)
  answered.release(jsonPage([student()]))
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  again.unmount()

  // focus moved while the retry is pending stays where it is
  list = () => problem(500, 'INTERNAL_ERROR')
  open()
  const pressed = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  const last = held()
  list = last.handler
  await pressRetry(pressed)
  const add = screen.getByRole('button', { name: en.students.add })
  add.focus()
  last.release(jsonPage([student()]))
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(document.activeElement).toBe(add)
})

test('[web-teacher-students/R1-S4] A list with a malformed student is the load error', async () => {
  // given one good student and one without a name
  backend({
    [LIST]: () => jsonPage([student(), student({ id: '11', name: undefined })]),
  })

  // when
  open()

  // then no row and no count, only the load error
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.students.loadFailed,
  )
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(screen.queryByText('Anna Smith')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
  expect(pageHeader().queryByText(/^\d+$/)).toBeNull()
})

// Presses "Try again" and checks the pending state: the alert and that same button stay,
// aria-disabled and focused, and a second press sends nothing.
async function pressRetry(button: HTMLButtonElement) {
  const sent = calls(LIST).length
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('true'))
  expect(button.disabled).toBe(false)
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(button)
  expect(screen.getByRole('alert').textContent).toBe(en.students.loadFailed)
  fireEvent.click(button)
  expect(calls(LIST)).toHaveLength(sent + 1)
  expect(document.activeElement).toBe(button)
}

test('[web-teacher-students/R1-S5] A failed refresh keeps the last list and count', async () => {
  // given
  let issued = false
  backend({
    [LIST]: () =>
      issued ? problem(500, 'INTERNAL_ERROR') : jsonPage([student()]),
    [RESET]: () => {
      issued = true
      return json({ link: 'https://x.test/set#token=anna' }, 201)
    },
  })
  open()
  const anna = await rowOf('Anna Smith')
  expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()

  // when
  fireEvent.click(resetButton(anna))

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.students.loadFailed)
  expect(
    screen.getByRole('button', { name: en.ui.tryAgain }).classList,
  ).toContain(buttonStyles.secondary)
  expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()
  const table = screen.getByRole('table', { name: en.students.table })
  expect(
    Array.from(table.querySelectorAll('tbody > tr')).filter(
      (row) => (row as HTMLTableRowElement).cells.length === 4,
    ),
  ).toHaveLength(1)
  expect(
    followAfter(studentRow('Anna Smith')).getByDisplayValue(
      'https://x.test/set#token=anna',
    ),
  ).toBeTruthy()

  // and that "Try again" keeps the alert, the button and focus, then focuses the h1
  const retry = screen.getByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  let list: Handler = () => problem(500, 'INTERNAL_ERROR')
  backend({ [LIST]: () => list() })
  const failed = held()
  list = failed.handler
  await pressRetry(retry)
  expect(screen.getByText('Anna Smith')).toBeTruthy()
  failed.release(problem(500, 'INTERNAL_ERROR'))
  await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(retry)
  expect(document.activeElement).toBe(retry)
  const answered = held()
  list = answered.handler
  await pressRetry(retry)
  answered.release(jsonPage([student()]))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
})

test('[web-teacher-students/R1-S5] A student added while a retry is pending leaves no pending button', async () => {
  // given a failed first load and a held retry
  const retried = held()
  let list: Handler = () => problem(500, 'INTERNAL_ERROR')
  addWorld({ [LIST]: () => list() })
  open()
  const retry = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  list = retried.handler
  await pressRetry(retry)

  // when a student is added and the load after it fails too
  const reload = held()
  list = reload.handler
  await fillForm()
  fireEvent.change(zoneField(), { target: { value: 'Europe/Berlin' } })
  fireEvent.click(submitButton())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  // then the old alert went at once
  expect(screen.queryByText(en.students.loadFailed)).toBeNull()
  reload.release(problem(500, 'INTERNAL_ERROR'))

  // and the alert returns with a button that is not pending and sends a request
  await screen.findByText(en.students.loadFailed)
  const again = screen.getByRole('button', { name: en.ui.tryAgain })
  expect(again.getAttribute('aria-disabled')).toBeNull()
  const sent = calls(LIST).length
  list = () => jsonPage([student()])
  fireEvent.click(again)
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(calls(LIST)).toHaveLength(sent + 1)
})

test('[web-teacher-students/R1-S6] A student without a language, and a code with no name', async () => {
  // given
  backend({
    [LIST]: () =>
      jsonPage([
        student({ id: '1', name: 'Anna Smith', nativeLanguage: undefined }),
        student({ id: '2', name: 'Sven Berg', nativeLanguage: 'sv' }),
      ]),
  })

  // when
  open()

  // then
  const anna = await rowOf('Anna Smith')
  const cells = studentRow('Anna Smith').cells
  expect(cells[1].textContent).toBe('')
  expect(anna.queryByText('sv')).toBeNull()
  expect(studentRow('Sven Berg').cells[1].textContent).toBe('sv')
})

test.each([
  ['STUDENT', { ...teacherUser, role: 'STUDENT' }, en.cabinet.student],
  ['ADMIN', { ...teacherUser, role: 'ADMIN' }, en.rail.teachers],
  ['signed out', null, en.login.title],
])(
  '[web-teacher-students/R1-S8] Only a teacher reaches the page (%s)',
  async (_who, user, title) => {
    // given
    backend({ [LIST]: () => jsonPage([student()]) }, user)

    // when
    open()

    // then
    expect(
      await screen.findByRole(
        'heading',
        { level: 1, name: title },
        { timeout: 3000 },
      ),
    ).toBeTruthy()
    expect(screen.queryByRole('table', { name: en.students.table })).toBeNull()
    expect(calls(LIST)).toHaveLength(0)
  },
)

test('[web-teacher-students/R1-S9] Session ends during an action', async () => {
  // given
  let ended = false
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/', '').split('?')[0]}`
    if (key === 'POST auth/login') {
      ended = false
      return Promise.resolve(json(teacherUser))
    }
    if (ended) {
      return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
    }
    if (key === 'GET me') {
      return Promise.resolve(json(teacherUser))
    }
    if (key === LIST) {
      return Promise.resolve(
        jsonPage([student(), student({ id: '11', name: 'Boris Ivanov' })]),
      )
    }
    if (key === 'GET teacher/homework/waiting') {
      return Promise.resolve(json({ total: 0, students: [] }))
    }
    if (key === RESET) {
      return Promise.resolve(json({ link: 'https://x.test/old#token=1' }, 201))
    }
    ended = true
    return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
  })
  window.history.pushState({}, '', '/teacher/students')
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  // a link is shown first, from a request that still works
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByDisplayValue('https://x.test/old#token=1')
  const boris = resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov')
  await waitFor(() => expect(boris.disabled).toBe(false))

  // when the next request gets a 401
  fireEvent.click(boris)

  // then
  await screen.findByText(en.login.sessionEnded)
  expect(statusTexts()).toEqual([en.login.sessionEnded])
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: 'tina@example.com' },
  })
  fireEvent.change(screen.getByLabelText(en.login.password), {
    target: { value: 'secret-pass' },
  })
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(window.location.pathname).toBe('/teacher/students')
  expect(screen.queryByDisplayValue('https://x.test/old#token=1')).toBeNull()
})

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R3-S1] The row action names the student (%s)',
  async (code, copy) => {
    // given
    await i18next.changeLanguage(code)
    backend({
      [LIST]: () =>
        jsonPage([
          student({ id: '1', hasPassword: true }),
          student({ id: '2', name: 'Boris Ivanov' }),
        ]),
    })

    // when
    open()

    // then
    await screen.findByText('Anna Smith')
    expect(
      screen.queryAllByRole('button', {
        name: new RegExp(`^${copy.students.changeEmail.label}`),
      }),
    ).toHaveLength(0)
    for (const name of ['Anna Smith', 'Boris Ivanov']) {
      const button = within(studentRow(name)).getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', name),
      })
      expect(button.textContent).toContain(copy.students.resetLink.label)
      expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      )
      expect(button.querySelector('path')?.getAttribute('d')).toBe(
        'M8.5 11.5l3-3M9 6.5l1.5-1.5a3 3 0 0 1 4.2 4.2l-1.5 1.5M11 13.5l-1.5 1.5a3 3 0 0 1-4.2-4.2l1.5-1.5',
      )
    }
    await i18next.changeLanguage('en')
  },
)

test('[web-teacher-students/R3-S2] Issuing a link for an existing student', async () => {
  // given
  let finish!: () => void
  backend({
    [LIST]: () =>
      jsonPage([
        student({ id: '10' }),
        student({ id: '11', name: 'Boris Ivanov' }),
      ]),
    [RESET]: () =>
      new Promise<Response>((resolve) => {
        finish = () =>
          resolve(json({ link: 'https://x.test/set#token=anna' }, 201))
      }),
  })
  open()
  const anna = await rowOf('Anna Smith')
  const boris = within(studentRow('Boris Ivanov'))
  const button = resetButton(anna)
  button.focus()

  // when
  fireEvent.click(button)

  // then while it runs
  await waitFor(() => expect(button.disabled).toBe(true))
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(button.textContent).toContain(en.students.resetLink.busy)
  expect(resetButton(boris, 'Boris Ivanov').disabled).toBe(true)
  expect(
    resetButton(boris, 'Boris Ivanov').getAttribute('aria-busy'),
  ).toBeNull()
  fireEvent.click(button)
  finish()

  // then after
  await screen.findByDisplayValue('https://x.test/set#token=anna')
  followAfter(studentRow('Anna Smith'))
  expect(calls(RESET)).toHaveLength(1)
  expect(
    within(studentRow('Anna Smith')).queryByText(en.students.justAdded),
  ).toBeNull()
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(document.activeElement).toBe(button)
  expect(button.getAttribute('aria-busy')).toBeNull()
})

test('[web-teacher-students/R3-S3] The link is text with a role-neutral note', async () => {
  // given
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))

  // when
  const field = await screen.findByLabelText<HTMLInputElement>(
    linkLabel('Anna Smith'),
  )

  // then
  expect(field.readOnly).toBe(true)
  expect(field.value).toBe('https://x.test/set#token=anna')
  expect(screen.queryByRole('link', { name: /x\.test/ })).toBeNull()
  expect(
    screen
      .getByRole('button', { name: en.issuedLink.copy })
      .classList.contains(buttonStyles.primary),
  ).toBe(true)
  expect(
    screen
      .getByRole('button', { name: en.issuedLink.close })
      .classList.contains(buttonStyles.secondary),
  ).toBe(true)
  const note = screen.getByText(en.issuedLink.note)
  expect(note.textContent).toContain('your session will end')
  expect(note.textContent).not.toContain('admin')
  expect(ru.issuedLink.note).toContain('ваш сеанс завершится')
  expect(ru.issuedLink.note).not.toContain('администратор')
})

test('[web-teacher-students/R3-S4] Copy puts the link on the clipboard', async () => {
  // given
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
  })
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByDisplayValue('https://x.test/set#token=anna')

  // when
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.copy }))

  // then
  await screen.findByText(en.issuedLink.copied)
  expect(statusTexts()).toEqual([en.issuedLink.copied])
  expect(writeText).toHaveBeenCalledWith('https://x.test/set#token=anna')
})

test('[web-teacher-students/R3-S4] A refused clipboard asks to copy by hand', async () => {
  // given
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
  })
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  const field = await screen.findByDisplayValue<HTMLInputElement>(
    'https://x.test/set#token=anna',
  )

  // when
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.copy }))

  // then
  expect(await screen.findByText(en.issuedLink.copyByHand)).toBeTruthy()
  await waitForFocus(() => field)
  expect(field.selectionEnd! - field.selectionStart!).toBe(field.value.length)
})

test('[web-teacher-students/R3-S5] Closing the link focuses the issuing action', async () => {
  // given
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
  })
  open()
  const issuer = resetButton(await rowOf('Anna Smith'))
  fireEvent.click(issuer)
  const close = await screen.findByRole('button', { name: en.issuedLink.close })
  close.focus()

  // when
  fireEvent.click(close)

  // then
  expect(screen.queryByLabelText(linkLabel('Anna Smith'))).toBeNull()
  expect(document.activeElement).toBe(issuer)
})

test('[web-teacher-students/R3-S5] Closing the link falls back to Add student when the action is gone', async () => {
  // given the issuing row disappears from the refreshed list, then the link row moves above the list
  let issued = false
  backend({
    [LIST]: () =>
      jsonPage(
        issued ? [student({ id: '11', name: 'Boris Ivanov' })] : [student()],
      ),
    [RESET]: () => {
      issued = true
      return json({ link: 'https://x.test/set#token=anna' }, 201)
    },
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  const close = await screen.findByRole('button', { name: en.issuedLink.close })
  await screen.findByText('Boris Ivanov')

  // when
  fireEvent.click(close)

  // then
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: en.students.add }),
  )
})

test('[web-teacher-students/R3-S6] A new link replaces the old one', async () => {
  // given
  backend({
    [LIST]: () =>
      jsonPage([
        student({ id: '10' }),
        student({ id: '11', name: 'Boris Ivanov' }),
      ]),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
    'POST teacher/students/11/reset-link': () =>
      json({ link: 'https://x.test/set#token=boris' }, 201),
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByDisplayValue('https://x.test/set#token=anna')
  await waitFor(() =>
    expect(
      resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov').disabled,
    ).toBe(false),
  )

  // when
  fireEvent.click(
    resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
  )

  // then
  await screen.findByDisplayValue('https://x.test/set#token=boris')
  expect(screen.queryByDisplayValue('https://x.test/set#token=anna')).toBeNull()
  expect(studentRow('Boris Ivanov').nextElementSibling?.textContent).toContain(
    linkLabel('Boris Ivanov'),
  )
  expect(
    studentRow('Anna Smith').nextElementSibling?.textContent,
  ).not.toContain('Link for')
})

test.each(['NOT_FOUND', 'TARGET_ACCOUNT_DEACTIVATED'] as const)(
  '[web-teacher-students/R3-S7] A refused link request is reported (%s)',
  async (code) => {
    // given
    backend({
      [LIST]: () => jsonPage([student()]),
      [RESET]: () => problem(code === 'NOT_FOUND' ? 404 : 409, code),
    })
    open()
    const button = resetButton(await rowOf('Anna Smith'))

    // when
    fireEvent.click(button)

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors[code])
    if (code === 'NOT_FOUND') {
      expect(alert.closest('table')).toBeNull()
    } else {
      expect(rowAlert('Anna Smith')).toBe(alert)
    }
    expect(screen.queryByLabelText(/^Link for/)).toBeNull()
    await waitFor(() => expect(button.disabled).toBe(false))
    await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  },
)

// ---- Add student (R2, and the add-flow cases of R3) ----

const ADD = 'POST teacher/students'
const LANGUAGES = 'GET languages'

function languages(codes = ['de', 'en', 'ru']) {
  return json(codes.map((code) => ({ code, content: false })))
}

const create = en.students.create

function addButton() {
  return screen.findByRole<HTMLButtonElement>('button', {
    name: en.students.add,
  })
}

async function openDialog() {
  fireEvent.click(await addButton())
  return screen.findByRole('dialog')
}

const nameField = () => screen.getByLabelText<HTMLInputElement>(create.name)
const emailField = () => screen.getByLabelText<HTMLInputElement>(create.email)
const zoneField = () =>
  screen.getByLabelText<HTMLSelectElement>(create.timeZone)
const languageField = () =>
  screen.getByLabelText<HTMLSelectElement>(create.nativeLanguage)
// The header button has the same name, so look inside the dialog.
const submitButton = () =>
  within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>('button', {
    name: create.submit,
  })
const busySubmit = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: create.submitting })

async function fillForm(
  name = 'Zoe Young',
  email = 'zoe@example.com',
  language = 'de',
) {
  await openDialog()
  fireEvent.change(nameField(), { target: { value: name } })
  fireEvent.change(emailField(), { target: { value: email } })
  if (language !== '') {
    await screen.findByRole('option', { name: 'German' })
    fireEvent.change(languageField(), { target: { value: language } })
  }
}

function sentBody() {
  return JSON.parse((calls(ADD)[0][1] as RequestInit).body as string) as Record<
    string,
    unknown
  >
}

function validationFailed(errors: { field: string; code: string }[]) {
  return new Response(
    JSON.stringify({ status: 400, code: 'VALIDATION_FAILED', errors }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const ZOE_LINK = 'https://x.test/set#token=zoe'

// The list holds Anna first; once the add succeeds Zoe is added, last by name.
function addWorld(extra: Record<string, Handler> = {}) {
  let added = false
  backend({
    [LIST]: () =>
      jsonPage(
        added
          ? [student(), student({ id: '30', name: 'Zoe Young' })]
          : [student()],
      ),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
    },
    ...extra,
  })
}

function tableRows() {
  const table = screen.getByRole('table', { name: en.students.table })
  return Array.from(table.querySelectorAll('tbody > tr')).filter(
    (row) => (row as HTMLTableRowElement).cells.length === 4,
  ) as HTMLTableRowElement[]
}

test('[web-teacher-students/R1-S10] A failed refresh of an empty list shows no empty text', async () => {
  // given the list answered empty, and the load after an add fails
  let list: Handler = () => jsonPage([])
  addWorld({ [LIST]: () => list() })
  open()
  await screen.findByText(en.students.empty)
  list = () => problem(500, 'INTERNAL_ERROR')

  // when
  await fillForm()
  fireEvent.change(zoneField(), { target: { value: 'Europe/Berlin' } })
  fireEvent.click(submitButton())

  // then the link is above the list with the error, no empty text, no table, count 0
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.students.loadFailed,
  )
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(screen.getByDisplayValue(ZOE_LINK).closest('table')).toBeNull()
  expect(screen.queryByText(en.students.empty)).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
  expect(pageHeader().getByText('0', { exact: true })).toBeTruthy()

  // and "Try again" answered with an empty list brings the empty text back
  list = () => jsonPage([])
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  expect(await screen.findByText(en.students.empty)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-teacher-students/R2-S1] The teacher adds a student', async () => {
  // given
  addWorld()
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.change(zoneField(), { target: { value: 'Europe/Berlin' } })

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sentBody()).toEqual({
    name: 'Zoe Young',
    email: 'zoe@example.com',
    timeZone: 'Europe/Berlin',
    nativeLanguage: 'de',
  })
  const rows = tableRows()
  expect(rows[0].textContent).toContain('Zoe Young')
  expect(rows[0].textContent).toContain(en.students.justAdded)
  expect(
    followAfter(studentRow('Zoe Young')).getByDisplayValue(ZOE_LINK),
  ).toBeTruthy()
  await waitForFocus(() =>
    screen.getByRole('button', { name: en.students.add }),
  )
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: en.students.add }),
  )
})

test('[web-teacher-students/R2-S2] The dialog starts empty with the browser time zone', async () => {
  // given
  const real = Intl.DateTimeFormat
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(((
    ...args: ConstructorParameters<typeof Intl.DateTimeFormat>
  ) => {
    const format = new real(...args)
    return {
      resolvedOptions: () => ({
        ...format.resolvedOptions(),
        timeZone: 'Europe/Moscow',
      }),
    }
  }) as unknown as typeof Intl.DateTimeFormat)
  addWorld()
  open()

  // when
  const dialog = await openDialog()
  await screen.findByRole('option', { name: 'German' })

  // then
  const labels = Array.from(dialog.querySelectorAll('label')).map(
    (label) => label.textContent,
  )
  expect(labels).toEqual([
    create.name,
    create.email,
    en.timeZone.search,
    create.timeZone,
    create.nativeLanguage,
  ])
  expect(zoneField().value).toBe('Europe/Moscow')
  expect(
    within(zoneField())
      .getAllByRole('option')
      .map((option) => option.textContent),
    // the option's text ends with the zone's id, after its name and offset
  ).toContainEqual(expect.stringMatching(/(^|, )UTC$/))
  expect(languageField().value).toBe('')
  expect(
    within(languageField())
      .getAllByRole('option')
      .filter((option) => !(option as HTMLOptionElement).hidden)
      .map((option) => option.textContent),
  ).toEqual(['English', 'German', 'Russian'])
  const hint = screen.getByText(create.languageHint)
  expect(
    languageField().getAttribute('aria-describedby')?.split(' '),
  ).toContain(hint.id)
  expect(nameField().hasAttribute('autocomplete')).toBe(false)
  expect(emailField().hasAttribute('autocomplete')).toBe(false)
  expect(document.activeElement).toBe(nameField())
})

test('[web-teacher-students/R2-S3] No language, no request', async () => {
  // given
  addWorld()
  open()
  await fillForm('Zoe Young', 'zoe@example.com', '')

  // when
  fireEvent.click(submitButton())

  // then
  const message = await screen.findByText(en.languages.required)
  expect(calls(ADD)).toHaveLength(0)
  const described = languageField().getAttribute('aria-describedby')!
  expect(described.split(' ')).toContain(message.id)
  expect(described.split(' ')).toContain(
    screen.getByText(create.languageHint).id,
  )
  await waitFor(() => expect(document.activeElement).toBe(languageField()))
})

test('An empty Add student submit marks every empty field at once and sends nothing', async () => {
  // given: a create that failed with a banner
  addWorld({ [ADD]: () => problem(409, 'STUDENT_EXISTS') })
  open()
  await openDialog()
  const marked = [nameField, emailField, languageField]

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(document.activeElement).toBe(nameField()))
  for (const field of marked) {
    expect(field().getAttribute('aria-invalid')).toBe('true')
  }
  expect(screen.getAllByText(en.fieldErrors.REQUIRED)).toHaveLength(2)
  expect(screen.getByText(en.languages.required)).toBeTruthy()
  expect(calls(ADD)).toHaveLength(0)

  // and an empty submit removes the banner of a failed create
  await screen.findByRole('option', { name: 'German' })
  fireEvent.change(nameField(), { target: { value: 'Zoe Young' } })
  fireEvent.change(emailField(), { target: { value: 'zoe@example.com' } })
  fireEvent.change(languageField(), { target: { value: 'de' } })
  fireEvent.click(submitButton())
  await screen.findByRole('alert')
  fireEvent.change(nameField(), { target: { value: '' } })
  fireEvent.click(submitButton())
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(calls(ADD)).toHaveLength(1)
})

test('[web-teacher-students/R2-S4] The language list does not load', async () => {
  // given
  let attempt = 0
  addWorld({
    [LANGUAGES]: () =>
      attempt++ === 0 ? problem(500, 'INTERNAL_ERROR') : languages(),
  })
  open()
  await fillForm('Zoe Young', 'zoe@example.com', '')
  const dialog = within(screen.getByRole('dialog'))
  const alert = await dialog.findByRole('alert')
  expect(alert.textContent).toBe(en.languages.loadFailed)
  const retry = dialog.getByRole('button', { name: en.ui.tryAgain })

  // when
  fireEvent.click(submitButton())
  await screen.findByText(en.languages.required)
  expect(calls(ADD)).toHaveLength(0)
  fireEvent.click(retry)

  // then
  await screen.findByRole('option', { name: 'German' })
  expect(screen.queryByText(en.languages.loadFailed)).toBeNull()
  expect(nameField().value).toBe('Zoe Young')
  expect(emailField().value).toBe('zoe@example.com')
})

test('[web-teacher-students/R2-S5] The backend rejects fields', async () => {
  // given
  addWorld({
    [ADD]: () =>
      validationFailed([
        { field: 'nativeLanguage', code: 'INVALID_FORMAT' },
        { field: 'email', code: 'INVALID_FORMAT' },
      ]),
  })
  open()
  await fillForm()
  submitButton().focus()

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() =>
    expect(screen.getAllByText(en.fieldErrors.INVALID_FORMAT)).toHaveLength(2),
  )
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(nameField().value).toBe('Zoe Young')
  expect(emailField().value).toBe('zoe@example.com')
  expect(languageField().value).toBe('de')
  expect(emailField().getAttribute('aria-invalid')).toBe('true')
  expect(languageField().getAttribute('aria-invalid')).toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(emailField()))
})

test.each(['EMAIL_TAKEN', 'ALREADY_ENROLLED', 'STUDENT_EXISTS'] as const)(
  '[web-teacher-students/R2-S6] Enrolment conflict %s',
  async (code) => {
    // given
    addWorld({ [ADD]: () => problem(409, code) })
    open()
    await fillForm()
    // A browser drops the focus of the submit button once it is disabled.
    submitButton().blur()

    // when
    fireEvent.click(submitButton())

    // then
    const form = screen.getByRole('dialog').querySelector('form')!
    const alert = await within(form).findByRole('alert')
    expect(alert.textContent).toBe(en.errors[code])
    expect(nameField().value).toBe('Zoe Young')
    expect(emailField().value).toBe('zoe@example.com')
    await waitFor(() => expect(document.activeElement).toBe(nameField()))
    expect(alert.textContent).not.toMatch(/join/i)
  },
)

test('[web-teacher-students/R2-S6] A conflict banner moves focus to Name from another field', async () => {
  // given
  addWorld({ [ADD]: () => problem(409, 'STUDENT_EXISTS') })
  open()
  await fillForm()
  // WebKit does not focus a clicked button: focus stays on the last filled field.
  emailField().focus()

  // when
  fireEvent.click(submitButton())

  // then
  await screen.findByRole('alert')
  await waitFor(() => expect(document.activeElement).toBe(nameField()))
})

test('[web-teacher-students/R2-S6] The conflict messages are in both languages', () => {
  // then
  expect(en.errors.ALREADY_ENROLLED).toMatch(/already in your list/)
  expect(en.errors.STUDENT_EXISTS).toMatch(/password or another teacher/)
  expect(ru.errors.ALREADY_ENROLLED).toBeTruthy()
  expect(ru.errors.STUDENT_EXISTS).toBeTruthy()
})

test('[web-teacher-students/R2-S7] The form is not sent twice', async () => {
  // given
  addWorld({ [ADD]: () => new Promise<Response>(() => {}) })
  open()
  await fillForm()
  const form = submitButton().closest('form')!

  // when
  fireEvent.submit(form)
  await waitFor(() => expect(busySubmit().disabled).toBe(true))
  fireEvent.submit(form)
  fireEvent.click(busySubmit())
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )

  // then
  expect(calls(ADD)).toHaveLength(1)
  expect(busySubmit().getAttribute('aria-busy')).toBe('true')
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: create.cancel })
      .disabled,
  ).toBe(true)
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('[web-teacher-students/R2-S8] Network failure on add', async () => {
  // given
  addWorld({
    [ADD]: () => {
      throw new TypeError('Failed to fetch')
    },
  })
  open()
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then
  const form = screen.getByRole('dialog').querySelector('form')!
  expect((await within(form).findByRole('alert')).textContent).toBe(
    en.errors.generic,
  )
  expect(nameField().value).toBe('Zoe Young')
  expect(emailField().value).toBe('zoe@example.com')
  expect(languageField().value).toBe('de')
  expect(submitButton().disabled).toBe(false)
})

test('[web-teacher-students/R2-S9] Cancelling the dialog', async () => {
  // given
  addWorld()
  open()
  await rowOf('Anna Smith')
  const opener = await addButton()
  for (const cancel of [
    (dialog: HTMLElement) =>
      fireEvent.click(
        within(dialog).getByRole('button', { name: create.cancel }),
      ),
    (dialog: HTMLElement) =>
      fireEvent(dialog, new Event('cancel', { cancelable: true })),
  ]) {
    const dialog = await openDialog()
    fireEvent.change(nameField(), { target: { value: 'Typed Name' } })

    // when
    cancel(dialog)

    // then
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(calls(ADD)).toHaveLength(0)
    await waitForFocus(opener)
    expect(document.activeElement).toBe(opener)
    await openDialog()
    expect(nameField().value).toBe('')
    fireEvent(
      screen.getByRole('dialog'),
      new Event('cancel', { cancelable: true }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
})

test('[web-teacher-students/R2-S10] The new student stays first until a reload', async () => {
  // given the backend sorts by name, so Zoe comes last
  addWorld()
  open()
  await rowOf('Anna Smith')
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  const rows = tableRows()
  expect(rows.map((row) => row.querySelector('th, td')?.textContent)).toEqual([
    expect.stringContaining('Zoe Young'),
    expect.stringContaining('Anna Smith'),
  ])
  const badge = within(rows[0]).getByText(en.students.justAdded)
  expect(badge.parentElement?.classList.contains(badgeStyles.neutral)).toBe(
    true,
  )
  const checkIcon = badge.parentElement?.querySelector('svg')
  expect(checkIcon?.getAttribute('aria-hidden')).toBe('true')
  expect(checkIcon?.querySelector('path')?.getAttribute('d')).toBe(
    'M4.5 10.5l3.5 3.5 7.5-8',
  )
  expect(within(rows[1]).queryByText(en.students.justAdded)).toBeNull()
  cleanup()
  open()
  await rowOf('Anna Smith')
  expect(screen.queryByText(en.students.justAdded)).toBeNull()
  expect(
    tableRows().map((row) => row.querySelector('th, td')?.textContent),
  ).toEqual([
    expect.stringContaining('Anna Smith'),
    expect.stringContaining('Zoe Young'),
  ])
})

test('[web-teacher-students/R2-S11] An existing student without a teacher is assigned', async () => {
  // given the stored name differs from the entered one
  let added = false
  backend({
    [LIST]: () =>
      jsonPage(
        added
          ? [student(), student({ id: '30', name: 'Zoe Stored' })]
          : [student()],
      ),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm('Zoe Entered', 'zoe@example.com')

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await screen.findByText('Zoe Stored', { exact: true })
  expect(screen.queryByText('Zoe Entered')).toBeNull()
  expect(tableRows()[0].textContent).toContain('Zoe Stored')
  expect(tableRows()[0].textContent).toContain(en.students.justAdded)
  const link = followAfter(studentRow('Zoe Stored'))
  expect(link.getByDisplayValue(ZOE_LINK)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-teacher-students/R3-S8] A just-added link stays when the list fails to reload', async () => {
  // given
  let added = false
  backend({
    [LIST]: () =>
      added ? problem(500, 'INTERNAL_ERROR') : jsonPage([student()]),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then the link is above the list with the list's error
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.students.loadFailed)
  expect(
    screen.getByLabelText(linkLabel('Zoe Young')) as HTMLInputElement,
  ).toBeTruthy()
  expect(screen.getByDisplayValue(ZOE_LINK)).toBeTruthy()
  expect(screen.queryByText(en.students.justAdded)).toBeNull()

  // when the retry works, the link moves to the new student's row
  added = false
  backend({
    [LIST]: () =>
      jsonPage([student(), student({ id: '30', name: 'Zoe Young' })]),
  })
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await rowOf('Zoe Young')
  expect(
    followAfter(studentRow('Zoe Young')).getByDisplayValue(ZOE_LINK),
  ).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-teacher-students/R3-S5] Closing the link of an added student focuses Add student', async () => {
  // given
  addWorld()
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  const close = await screen.findByRole('button', { name: en.issuedLink.close })
  await screen.findByText('Zoe Young', { exact: true })
  close.focus()

  // when
  fireEvent.click(close)

  // then
  expect(screen.queryByDisplayValue(ZOE_LINK)).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: en.students.add }),
  )
})

test('[web-teacher-students/R2-S1] The add dialog texts exist in both languages', () => {
  // then
  for (const copy of [en, ru]) {
    for (const key of [
      'title',
      'name',
      'email',
      'timeZone',
      'nativeLanguage',
      'languageHint',
      'cancel',
      'submit',
      'submitting',
    ] as const) {
      expect(copy.students.create[key]).toBeTruthy()
    }
    expect(copy.students.justAdded).toBeTruthy()
  }
  expect(ru.students.justAdded).toBe('Только что добавлен')
})

test('A two-page student list shows one page and reaches the next through the pager', async () => {
  const requested: string[] = []
  fetchMock.mockImplementation((url: string) => {
    const [path, query = ''] = String(url).replace('/api/', '').split('?')
    if (path === 'me') {
      return Promise.resolve(json(teacherUser))
    }
    if (path === 'teacher/students') {
      const page = new URLSearchParams(query).get('page') ?? '0'
      requested.push(page)
      return Promise.resolve(
        page === '0'
          ? json({ items: [student()], total: 21 })
          : json({
              items: [student({ id: '11', name: 'Boris Ivanov' })],
              total: 21,
            }),
      )
    }
    return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
  })
  open()

  expect(await screen.findByText('Anna Smith')).toBeTruthy()
  expect(screen.queryByText('Boris Ivanov')).toBeNull()
  expect(requested).toEqual(['0'])
  fireEvent.click(
    screen.getAllByRole('button', { name: en.adminTeachers.pager.next })[0],
  )
  expect(await screen.findByText('Boris Ivanov')).toBeTruthy()
  expect(screen.queryByText('Anna Smith')).toBeNull()
  expect(requested).toEqual(['0', '1'])
})

test('A bare-array student list answer shows the load-error state, not the empty state', async () => {
  backend({ [LIST]: () => json([student()]) })
  open()

  expect(await screen.findByText(en.students.loadFailed)).toBeTruthy()
  expect(screen.queryByText(en.students.empty)).toBeNull()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
})

test('[web-teacher-students/R6-S2] smtp mode: adding a student shows the notice and no link, and reloads the list', async () => {
  // given the backend mails the link and answers mailedTo
  let added = false
  backend({
    [LIST]: () =>
      jsonPage(
        added
          ? [student(), student({ id: '30', name: 'Zoe Young' })]
          : [student()],
      ),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await rowOf('Zoe Young')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByDisplayValue(/https?:\/\//)).toBeNull()
  expect(screen.queryByRole('button', { name: en.issuedLink.copy })).toBeNull()
  const notice = followAfter(studentRow('Zoe Young'))
  expect(notice.getByRole('button', { name: en.mailedLink.close })).toBeTruthy()
  expect(statusTexts()).toEqual([
    en.mailedLink.announce.replace('{{email}}', 'zoe@example.com'),
  ])
  expect(calls(LIST).length).toBeGreaterThan(1)
})

test('[web-teacher-students/R6-S3] smtp mode: a reset link request shows the notice and no link', async () => {
  // given
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => json({ mailedTo: 'anna@example.com' }, 202),
  })
  open()
  const anna = await rowOf('Anna Smith')

  // when
  fireEvent.click(resetButton(anna))

  // then
  await waitFor(() => expect(calls(RESET)).toHaveLength(1))
  await waitFor(() => expect(calls(LIST).length).toBeGreaterThan(1))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByDisplayValue(/https?:\/\//)).toBeNull()
  expect(screen.queryByRole('button', { name: en.issuedLink.copy })).toBeNull()
  const notice = followAfter(studentRow('Anna Smith'))
  expect(notice.getByRole('button', { name: en.mailedLink.close })).toBeTruthy()
  expect(statusTexts()).toEqual([
    en.mailedLink.announce.replace('{{email}}', 'anna@example.com'),
  ])
  await waitFor(() => expect(resetButton(anna).disabled).toBe(false))
})

const meChecks: Array<[string, () => Response | Promise<Response>]> = [
  ['a teacher', () => json(teacherUser)],
  ['a network error', () => Promise.reject(new TypeError('network'))],
  ['a 500', () => problem(500, 'INTERNAL_ERROR')],
  ['no answer in 10 seconds', () => new Promise<Response>(() => {})],
  ['a 200 that is not a user', () => Response.json({})],
]

test.each(meChecks)(
  '[web-auth/R2-S10] A refused link with an unchanged role shows one alert (the check: %s)',
  async (name, check) => {
    // given a reset link refused with 403 FORBIDDEN
    backend({
      [LIST]: () => jsonPage([student()]),
      [RESET]: () => problem(403, 'FORBIDDEN'),
    })
    const route = fetchMock.getMockImplementation()!
    let reads = 0
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url !== '/api/me' || ++reads === 1) return route(url, init)
      // As `fetch`, the held check rejects when its signal is aborted.
      return Promise.race([
        check(),
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(init.signal!.reason as Error),
          )
        }),
      ])
    })
    open()
    const press = await screen.findByRole<HTMLButtonElement>('button', {
      name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
    })
    if (name === 'no answer in 10 seconds') {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    }

    // when
    fireEvent.click(press)
    if (name === 'no answer in 10 seconds') {
      await act(() => vi.advanceTimersByTimeAsync(9_999))
      expect(press.disabled).toBe(true)
      expect(screen.queryByRole('alert')).toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(1))
      vi.useRealTimers()
    }

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors.FORBIDDEN)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(press))
    expect(press.disabled).toBe(false)
    expect(reads).toBe(2)
    expect(screen.getByText('Anna Smith')).toBeTruthy()
    expect(calls(LIST)).toHaveLength(1)
  },
)

test('[web-auth/R6-S7] The check after a 403 finds no session', async () => {
  // given an action refused while the session is gone
  let user: unknown = teacherUser
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => problem(403, 'FORBIDDEN'),
    'POST auth/login': () => json(teacherUser),
  })
  const route = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    url === '/api/me'
      ? Promise.resolve(user ? json(user) : problem(401, 'UNAUTHENTICATED'))
      : route(url, init),
  )
  window.history.pushState({}, '', '/teacher/students')
  open()
  const press = await screen.findByRole('button', {
    name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
  })
  user = undefined

  // when
  fireEvent.click(press)

  // then the login page says the session ended
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()

  // and logging in again returns to the page
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: 'tina@example.com' },
  })
  fireEvent.change(
    screen.getByLabelText(en.login.password, { selector: 'input' }),
    { target: { value: 'secret-password' } },
  )
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
  expect(
    await screen.findByRole('heading', { level: 1, name: en.rail.students }),
  ).toBeTruthy()
})

// ---- Remove a student (R5) ----

const DELETE_ANNA = 'DELETE teacher/students/10'
const deleteKey = (id: string) => `DELETE teacher/students/${id}`
const TRASH_PATH = 'M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10M9 9v4.5M11 9v4.5'
const REMOVE_COPY = {
  en: {
    action: 'Remove',
    name: (name: string) => `Remove: ${name}`,
    title: (name: string) => `Remove ${name}?`,
    body: "The student is removed from your list. Their course assignments, lesson access and answers, with their answer files, are deleted. If the student joins you again, none of the deleted data comes back. The student's account is not deleted.",
    keep: 'Keep student',
    confirm: 'Remove student',
    busy: 'Removing…',
    done: (name: string) => `${name} is removed from your students.`,
    gone: 'This student is no longer in your list. The list has been updated.',
  },
  ru: {
    action: 'Удалить из списка',
    name: (name: string) => `Удалить из списка: ${name}`,
    title: (name: string) => `Удалить из списка: ${name}?`,
    body: 'Ученик будет удалён из вашего списка. Его прикрепления к курсам, доступ к урокам и ответы вместе с файлами ответов будут удалены. Если ученик снова присоединится к вам, ничего из удалённого не вернётся. Учётная запись ученика не удаляется.',
    keep: 'Оставить ученика',
    confirm: 'Удалить из списка',
    busy: 'Удаление…',
    done: (name: string) => `Ученик удалён из списка: ${name}.`,
    gone: 'Этого ученика больше нет в списке. Список обновлён.',
  },
}
const removeCopy = REMOVE_COPY.en

const anna = () => student()
const boris = () => student({ id: '11', name: 'Boris Ivanov' })
const carol = () => student({ id: '12', name: 'Carol White' })

// The backend's list: a successful DELETE takes the student out of it.
function removeWorld(
  students = [anna(), boris()],
  extra: Record<string, Handler> = {},
) {
  let list = students
  const removals: Record<string, Handler> = {}
  for (const { id } of students) {
    removals[deleteKey(String(id))] = () => {
      list = list.filter((item) => item.id !== id)
      return new Response(null, { status: 204 })
    }
  }
  backend({ [LIST]: () => jsonPage(list), ...removals, ...extra })
}

function removeButton(name: string, copy = removeCopy) {
  return screen.getByRole<HTMLButtonElement>('button', {
    name: copy.name(name),
  })
}

async function openRemove(name = 'Anna Smith', copy = removeCopy) {
  await screen.findByText(name, { exact: true })
  const opener = removeButton(name, copy)
  opener.focus()
  fireEvent.click(opener)
  const dialog = await screen.findByRole<HTMLDialogElement>('dialog')
  return { dialog, opener }
}

function dialogButton(name: string) {
  return within(screen.getByRole('dialog')).getByRole<HTMLButtonElement>(
    'button',
    { name },
  )
}

async function confirmRemove(name = 'Anna Smith') {
  await openRemove(name)
  fireEvent.click(dialogButton(removeCopy.confirm))
}

const dialogGone = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

function held() {
  let release!: (response: Response) => void
  const handler = () =>
    new Promise<Response>((resolve) => {
      release = resolve
    })
  return { handler, release: (response: Response) => release(response) }
}

const rowNames = () =>
  tableRows().map((row) => row.cells[0].textContent?.split('anna@')[0])

test.each(['en', 'ru'] as const)(
  '[web-teacher-students/R5-S1] The row action names the student (%s)',
  async (code) => {
    // given
    await i18next.changeLanguage(code)
    const copy = REMOVE_COPY[code]
    removeWorld()

    // when
    open()

    // then
    await screen.findByText('Anna Smith')
    for (const name of ['Anna Smith', 'Boris Ivanov']) {
      const buttons = within(studentRow(name)).getAllByRole('button')
      expect(buttons).toHaveLength(2)
      const [reset, remove] = buttons
      expect(remove).toBe(removeButton(name, copy))
      expect(remove.textContent).toBe(copy.action)
      const icon = remove.querySelector('svg')
      expect(icon?.getAttribute('aria-hidden')).toBe('true')
      expect(remove.querySelector('path')?.getAttribute('d')).toBe(TRASH_PATH)
      expect(remove.className).toBe(reset.className)
      expect(remove.classList.contains(buttonStyles.quiet)).toBe(true)
    }
    await i18next.changeLanguage('en')
  },
)

test.each(['en', 'ru'] as const)(
  '[web-teacher-students/R5-S2] The dialog says what is deleted and keeping is the safe choice (%s)',
  async (code) => {
    // given
    await i18next.changeLanguage(code)
    const copy = REMOVE_COPY[code]
    removeWorld()
    open()

    // when
    const { dialog } = await openRemove('Anna Smith', copy)

    // then
    expect(dialog.open).toBe(true)
    expect(screen.getByRole('dialog', { name: copy.title('Anna Smith') })).toBe(
      dialog,
    )
    expect(within(dialog).getByText(copy.body)).toBeTruthy()
    const footer = within(dialog)
      .getAllByRole('button')
      .filter((button) => button.textContent !== '')
    expect(footer.map((button) => button.textContent)).toEqual([
      copy.keep,
      copy.confirm,
    ])
    expect(document.activeElement).toBe(footer[0])
    expect(footer[0].classList.contains(buttonStyles.secondary)).toBe(true)
    expect(dialog.querySelectorAll(`.${buttonStyles.danger}`)).toHaveLength(1)
    expect(footer[1].classList.contains(buttonStyles.danger)).toBe(true)
    expect(calls(DELETE_ANNA)).toHaveLength(0)
    await i18next.changeLanguage('en')
  },
)

test.each(['Keep student', 'Escape', 'Close'])(
  '[web-teacher-students/R5-S3] Cancelling sends nothing (%s)',
  async (way) => {
    // given
    removeWorld()
    open()
    const { dialog, opener } = await openRemove()

    // when
    if (way === 'Escape') {
      fireEvent(dialog, new Event('cancel', { cancelable: true }))
    } else {
      fireEvent.click(
        dialogButton(way === 'Close' ? en.ui.closeDialog : removeCopy.keep),
      )
    }

    // then
    await dialogGone()
    expect(calls(DELETE_ANNA)).toHaveLength(0)
    expect(studentRow('Anna Smith')).toBeTruthy()
    await waitForFocus(opener)
  },
)

test('[web-teacher-students/R5-S3] Cancelling after the row left the list focuses Add student', async () => {
  // given the reload after a link request is still running
  const reload = held()
  let loads = 0
  backend({
    [LIST]: () =>
      loads++ === 0 ? jsonPage([anna(), boris()]) : reload.handler(),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await waitFor(() => expect(removeButton('Anna Smith').disabled).toBe(false))
  await openRemove()

  // when the reload drops her and the teacher cancels
  reload.release(jsonPage([boris()]))
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: removeCopy.name('Anna Smith') }),
    ).toBeNull(),
  )
  fireEvent.click(dialogButton(removeCopy.keep))

  // then
  await dialogGone()
  await waitForFocus(() =>
    screen.getByRole('button', { name: en.students.add }),
  )
})

test('[web-teacher-students/R5-S4] An older list load does not bring the removed row back', async () => {
  // given the reload after a link request is still running
  const old = held()
  let loads = 0
  backend({
    [LIST]: () => {
      loads += 1
      if (loads === 1) return jsonPage([anna(), boris()])
      return loads === 2 ? old.handler() : jsonPage([boris()])
    },
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
    [DELETE_ANNA]: () => new Response(null, { status: 204 }),
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await waitFor(() => expect(removeButton('Anna Smith').disabled).toBe(false))
  await confirmRemove()
  await dialogGone()
  expect(calls(LIST)).toHaveLength(3)

  // when the older load answers with her still in the list
  await act(async () => {
    old.release(jsonPage([anna(), boris()]))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

  // then
  expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull()
  expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()
})

test.each(['en', 'ru'] as const)(
  '[web-teacher-students/R5-S4] Confirming removes the student (%s)',
  async (code) => {
    // given the next list request is held
    await i18next.changeLanguage(code)
    const copy = REMOVE_COPY[code]
    const reload = held()
    let loads = 0
    backend({
      [LIST]: () =>
        loads++ === 0 ? jsonPage([anna(), boris()]) : reload.handler(),
      [DELETE_ANNA]: () => new Response(null, { status: 204 }),
    })
    open()
    await openRemove('Anna Smith', copy)
    const regions = emptyStatuses()

    // when
    fireEvent.click(dialogButton(copy.confirm))

    // then
    await dialogGone()
    expect(calls(DELETE_ANNA)).toHaveLength(1)
    expect(String(calls(DELETE_ANNA)[0][0])).toBe('/api/teacher/students/10')
    expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull()
    expect(pageHeader().getByText('1', { exact: true })).toBeTruthy()
    const message = screen.getByText(copy.done('Anna Smith'))
    // in a status region that was on the page before it
    expect(regions).toContain(message.closest('[role="status"]'))
    expect(calls(LIST)).toHaveLength(2)
    reload.release(jsonPage([boris()]))
    await i18next.changeLanguage('en')
  },
)

test('[web-teacher-students/R5-S5] Focus goes to the next row, the previous one, then Add student', async () => {
  // given
  removeWorld([anna(), boris(), carol()])
  open()

  // when the middle row is removed
  await confirmRemove('Boris Ivanov')

  // then
  await dialogGone()
  await waitForFocus(() => removeButton('Carol White'))

  // when the last row is removed
  await confirmRemove('Carol White')

  // then
  await dialogGone()
  await waitForFocus(() => removeButton('Anna Smith'))

  // when the only row is removed
  await confirmRemove('Anna Smith')

  // then
  await dialogGone()
  await waitForFocus(() =>
    screen.getByRole('button', { name: en.students.add }),
  )
  expect(pageHeader().getByText('0', { exact: true })).toBeTruthy()
  const message = screen.getByText(removeCopy.done('Anna Smith'))
  const empty = screen.getByText(en.students.empty)
  expect(
    message.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
})

test('[web-teacher-students/R5-S5] Focus follows the displayed order for a just-added student', async () => {
  // given Zoe is shown first although the backend lists her last
  let list = [anna(), boris()]
  backend({
    [LIST]: () => jsonPage(list),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      list = [...list, student({ id: '30', name: 'Zoe Young' })]
      return json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
    },
    [deleteKey('30')]: () => {
      list = list.filter((item) => item.id !== '30')
      return new Response(null, { status: 204 })
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  expect(rowNames()[0]).toContain('Zoe Young')

  // when
  await confirmRemove('Zoe Young')

  // then
  await dialogGone()
  expect(rowNames()[0]).toContain('Anna Smith')
  await waitForFocus(() => removeButton('Anna Smith'))
})

test('[web-teacher-students/R5-S6] The list fails to reload after a removal', async () => {
  // given
  let loads = 0
  backend({
    [LIST]: () => {
      loads += 1
      if (loads === 1) return jsonPage([anna(), boris()])
      return loads === 2 ? problem(500, 'INTERNAL_ERROR') : jsonPage([boris()])
    },
    [DELETE_ANNA]: () => new Response(null, { status: 204 }),
  })
  open()

  // when
  await confirmRemove()

  // then
  expect(await screen.findByText(en.students.loadFailed)).toBeTruthy()
  expect(screen.getByText(removeCopy.done('Anna Smith'))).toBeTruthy()
  expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await waitFor(() =>
    expect(screen.queryByText(en.students.loadFailed)).toBeNull(),
  )
  expect(calls(LIST)).toHaveLength(3)
  expect(studentRow('Boris Ivanov')).toBeTruthy()
})

test.each(['Anna', 'the just-added student', 'Boris'])(
  '[web-teacher-students/R5-S7] Only the removed student link box closes (link of %s)',
  async (holder) => {
    // given a shown link
    let list = [anna(), boris()]
    const removed = holder === 'the just-added student' ? '30' : '10'
    backend({
      [LIST]: () => jsonPage(list),
      [LANGUAGES]: () => languages(),
      [ADD]: () => {
        list = [...list, student({ id: '30', name: 'Zoe Young' })]
        return json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
      },
      [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
      'POST teacher/students/11/reset-link': () =>
        json({ link: 'https://x.test/set#token=boris' }, 201),
      [deleteKey(removed)]: () => {
        list = list.filter((item) => item.id !== removed)
        return new Response(null, { status: 204 })
      },
    })
    open()
    await rowOf('Anna Smith')
    let linkName: string
    if (holder === 'the just-added student') {
      linkName = 'Zoe Young'
      await fillForm()
      fireEvent.click(submitButton())
      await dialogGone()
    } else {
      linkName = holder === 'Boris' ? 'Boris Ivanov' : 'Anna Smith'
      fireEvent.click(resetButton(within(studentRow(linkName)), linkName))
    }
    await screen.findByLabelText(linkLabel(linkName))
    await waitFor(() => expect(removeButton('Anna Smith').disabled).toBe(false))

    // when
    await confirmRemove(
      holder === 'the just-added student' ? 'Zoe Young' : 'Anna Smith',
    )

    // then
    await dialogGone()
    if (holder === 'Boris') {
      expect(
        followAfter(studentRow('Boris Ivanov')).getByLabelText(
          linkLabel('Boris Ivanov'),
        ),
      ).toBeTruthy()
    } else {
      expect(screen.queryByLabelText(linkLabel(linkName))).toBeNull()
      expect(screen.queryByDisplayValue(/^https:/)).toBeNull()
    }
  },
)

test.each(['en', 'ru'] as const)(
  '[web-teacher-students/R5-S8] The student was already removed (%s)',
  async (code) => {
    // given her link box is shown behind the dialog
    await i18next.changeLanguage(code)
    const copy = REMOVE_COPY[code]
    const bundle = code === 'en' ? en : ru
    let list = [anna(), boris()]
    backend({
      [LIST]: () => jsonPage(list),
      [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
      [DELETE_ANNA]: () => {
        list = [boris()]
        return problem(404, 'NOT_FOUND')
      },
    })
    open()
    await screen.findByText('Anna Smith')
    fireEvent.click(
      screen.getByRole('button', {
        name: bundle.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )
    await screen.findByDisplayValue('https://x.test/set#token=anna')
    await waitFor(() =>
      expect(removeButton('Anna Smith', copy).disabled).toBe(false),
    )
    const loads = calls(LIST).length
    await openRemove('Anna Smith', copy)

    // when
    fireEvent.click(dialogButton(copy.confirm))

    // then
    await dialogGone()
    expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull()
    expect(screen.queryByDisplayValue(/^https:/)).toBeNull()
    await waitForFocus(() => removeButton('Boris Ivanov', copy))
    expect(calls(LIST)).toHaveLength(loads + 1)
    expect(
      screen.getByRole('alert').textContent?.replaceAll('\u00a0', ' '),
    ).toBe(copy.gone)
    expect(screen.queryByText(copy.done('Anna Smith'))).toBeNull()
    expect(statusTexts()).toEqual([])
    await i18next.changeLanguage('en')
  },
)

const REMOVAL_FAILURES: Array<[string, Handler, string]> = [
  [
    'network',
    () => Promise.reject(new TypeError('offline')),
    en.errors.generic,
  ],
  ['500', () => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  [
    '403 CSRF_INVALID',
    () => problem(403, 'CSRF_INVALID'),
    en.errors.CSRF_INVALID,
  ],
]

test.each(
  REMOVAL_FAILURES.flatMap(([name, failure, message]) =>
    [204, 404].map((retry) => [name, retry, failure, message] as const),
  ),
)(
  '[web-teacher-students/R5-S9] A failure stays in the dialog and can be retried (%s, then %i)',
  async (_name, retry, failure, message) => {
    // given, and the retry's answer takes her out of the backend's list
    let attempts = 0
    let list = [anna(), boris()]
    backend({
      [LIST]: () => jsonPage(list),
      [DELETE_ANNA]: () => {
        if (attempts++ === 0) return failure()
        list = [boris()]
        return retry === 204
          ? new Response(null, { status: 204 })
          : problem(404, 'NOT_FOUND')
      },
    })
    open()
    await openRemove()

    // when, with focus on the body, where a browser leaves it after disabling the button
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.click(dialogButton(removeCopy.confirm))

    // then
    const dialog = screen.getByRole('dialog')
    expect((await within(dialog).findByRole('alert')).textContent).toBe(message)
    await waitForFocus(() => dialogButton(removeCopy.confirm))
    for (const button of within(dialog).getAllByRole<HTMLButtonElement>(
      'button',
    )) {
      expect(button.disabled).toBe(false)
    }
    expect(studentRow('Anna Smith')).toBeTruthy()

    // when pressed again
    fireEvent.click(dialogButton(removeCopy.confirm))

    // then
    await dialogGone()
    expect(calls(DELETE_ANNA)).toHaveLength(2)
    expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull()
    expect(
      screen.getByText(
        retry === 204 ? removeCopy.done('Anna Smith') : removeCopy.gone,
      ),
    ).toBeTruthy()
  },
)

test('[web-teacher-students/R5-S9] A 401 goes to the login page', async () => {
  // given
  removeWorld([anna()], {
    [DELETE_ANNA]: () => problem(401, 'UNAUTHENTICATED'),
  })
  open()

  // when
  await confirmRemove()

  // then
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each(['en', 'ru'] as const)(
  '[web-teacher-students/R5-S10] The request is sent once and the dialog stays while it runs (%s)',
  async (code) => {
    // given
    await i18next.changeLanguage(code)
    const copy = REMOVE_COPY[code]
    const bundle = code === 'en' ? en : ru
    const answer = held()
    backend({
      [LIST]: () => jsonPage([anna()]),
      [DELETE_ANNA]: answer.handler,
    })
    open()
    const { dialog } = await openRemove('Anna Smith', copy)
    const confirm = dialogButton(copy.confirm)

    // when
    fireEvent.click(confirm)
    await waitFor(() => expect(confirm.disabled).toBe(true))
    fireEvent.click(confirm)
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    fireEvent(dialog, new Event('cancel', { cancelable: true }))

    // then
    expect(dialogButton(copy.busy)).toBe(confirm)
    expect(confirm.getAttribute('aria-busy')).toBe('true')
    expect(confirm.disabled).toBe(true)
    expect(dialogButton(copy.keep).disabled).toBe(true)
    expect(dialogButton(bundle.ui.closeDialog).disabled).toBe(true)
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(calls(DELETE_ANNA)).toHaveLength(1)
    answer.release(new Response(null, { status: 204 }))
    await dialogGone()
    await i18next.changeLanguage('en')
  },
)

test('[web-teacher-students/R5-S11] Remove is disabled while a link request runs', async () => {
  // given
  const link = held()
  removeWorld([anna(), boris()], { [RESET]: link.handler })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await waitFor(() => expect(removeButton('Anna Smith').disabled).toBe(true))

  // when
  for (const name of ['Anna Smith', 'Boris Ivanov']) {
    fireEvent.click(removeButton(name))
  }

  // then
  for (const name of ['Anna Smith', 'Boris Ivanov']) {
    expect(removeButton(name).disabled).toBe(true)
    expect(removeButton(name).getAttribute('aria-busy')).toBeNull()
    expect(removeButton(name).textContent).toBe(removeCopy.action)
  }
  expect(screen.queryByRole('dialog')).toBeNull()
  link.release(json({ link: 'https://x.test/set#token=anna' }, 201))
  await waitFor(() => expect(removeButton('Anna Smith').disabled).toBe(false))
  expect(removeButton('Boris Ivanov').disabled).toBe(false)
})

test.each(
  (['removal message', 'link alert'] as const).flatMap((shown) =>
    (['Remove', 'Password reset link', 'Add student'] as const).map(
      (action) => [shown, action] as const,
    ),
  ),
)(
  '[web-teacher-students/R5-S12] Old messages are cleared (%s, then %s)',
  async (shown, action) => {
    // given a message on the page
    let list = [anna(), boris(), carol()]
    backend({
      [LIST]: () => jsonPage(list),
      [LANGUAGES]: () => languages(),
      [ADD]: () => {
        list = [...list, student({ id: '30', name: 'Zoe Young' })]
        return json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
      },
      [RESET]: () => problem(404, 'NOT_FOUND'),
      'POST teacher/students/11/reset-link': () =>
        json({ link: 'https://x.test/set#token=boris' }, 201),
      [deleteKey('12')]: () => {
        list = [anna(), boris()]
        return new Response(null, { status: 204 })
      },
    })
    open()
    await rowOf('Anna Smith')
    let message: string
    if (shown === 'removal message') {
      message = removeCopy.done('Carol White')
      await confirmRemove('Carol White')
      await dialogGone()
    } else {
      message = en.errors.NOT_FOUND
      fireEvent.click(resetButton(within(studentRow('Anna Smith'))))
    }
    await screen.findByText(message)
    await waitFor(() =>
      expect(removeButton('Boris Ivanov').disabled).toBe(false),
    )

    // when
    if (action === 'Remove') {
      fireEvent.click(removeButton('Boris Ivanov'))
      await screen.findByRole('dialog')
    } else if (action === 'Password reset link') {
      fireEvent.click(
        resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
      )
      await screen.findByDisplayValue('https://x.test/set#token=boris')
    } else {
      await fillForm()
      fireEvent.click(submitButton())
      await dialogGone()
    }

    // then
    expect(screen.queryByText(message)).toBeNull()
  },
)

test.each([false, true])(
  '[web-admin-teachers/R2-S13] "Add student": the language retry keeps the error while pending; the success goes to the select (focus moved: %s)',
  async (moved) => {
    const requests = languageRequests(languages, () =>
      problem(500, 'INTERNAL_ERROR'),
    )
    addWorld({ [LANGUAGES]: requests.handler })
    open()
    await fillForm('Zoe Young', 'zoe@example.com', '')

    await expectLanguageRetry(requests, {
      scope: () => screen.getByRole('dialog'),
      select: languageField,
      other: moved ? nameField : undefined,
    })
  },
)

// ---- Mailed-link notice (R6): the first actions; "Send again" has its own tests ----

const RESET_BORIS = 'POST teacher/students/11/reset-link'
const THREE = () => [
  student({ id: '10' }),
  student({ id: '11', name: 'Boris Ivanov', email: 'boris@example.com' }),
  student({ id: '12', name: 'Carol White', email: 'carol@example.com' }),
]

const mailed = (email: string) => json({ mailedTo: email }, 202)
const noticeSentence = (email: string, copy: typeof en | typeof ru = en) =>
  copy.mailedLink.text.replace('{{email}}', email)
// The element of the notice's sentence; its identity shows whether the notice was remounted.
const noticeText = (email: string, copy: typeof en | typeof ru = en) => {
  const text = noticeSentence(email, copy)
  return screen.getByText(
    (_, element) =>
      element?.textContent === text && element.children.length === 0,
  )
}
const noNotice = () =>
  expect(
    screen.queryByRole('button', { name: en.mailedLink.sendAgain }),
  ).toBeNull()
const announcement = (email: string) =>
  en.mailedLink.announce.replace('{{email}}', email)
const sendAgainButton = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.sendAgain,
  })
const closeButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: en.mailedLink.close })
const accessibleName = (button: HTMLElement) =>
  button.getAttribute('aria-label') ?? button.textContent
// The names of the enabled buttons after `from`, in page (tab) order.
const tabsAfter = (from: HTMLElement, count: number) => {
  const buttons = Array.from(document.querySelectorAll('button')).filter(
    (button) => !button.disabled,
  )
  const start = buttons.indexOf(from as HTMLButtonElement)
  return buttons.slice(start + 1, start + 1 + count).map(accessibleName)
}

function mailedAddWorld(extra: Record<string, Handler> = {}) {
  let added = false
  backend({
    [LIST]: () =>
      jsonPage(
        added
          ? [student(), student({ id: '30', name: 'Zoe Young' })]
          : [student()],
      ),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
    ...extra,
  })
}

async function addZoe() {
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  await rowOf('Zoe Young')
}

test.each([
  ['en', 'row', en],
  ['ru', 'row', ru],
  ['en', 'add', en],
  ['ru', 'add', ru],
] as const)(
  '[web-teacher-students/R6-S1] The notice says where the link went (%s, %s action)',
  async (code, action, copy) => {
    // given
    // (the dialog helpers use the English labels, so an Add student run adds in English and
    // then switches the language under the shown notice)
    await i18next.changeLanguage(action === 'row' ? code : 'en')
    const email = action === 'row' ? 'anna@example.com' : 'zoe@example.com'
    const name = action === 'row' ? 'Anna Smith' : 'Zoe Young'
    if (action === 'row') {
      backend({
        [LIST]: () => jsonPage([student()]),
        [RESET]: () => mailed(email),
      })
      open()
      await screen.findByText(name)
    } else {
      mailedAddWorld()
      open()
    }

    // when
    if (action === 'row') {
      fireEvent.click(
        within(studentRow(name)).getByRole('button', {
          name: copy.students.resetLink.aria.replace('{{name}}', name),
        }),
      )
    } else {
      await addZoe()
      await act(async () => {
        await i18next.changeLanguage(code)
      })
    }

    // then
    const sentence = await screen.findByText(
      (_, element) =>
        element?.textContent === noticeSentence(email, copy) &&
        element.children.length === 0,
    )
    expect(sentence.textContent).toBe(noticeSentence(email, copy))
    if (code === 'ru') {
      expect(sentence.textContent).toContain('в течение 7\u00a0дней')
    }
    const box = followAfter(studentRow(name))
    // the same box as the R3 link box: the shared Panel, with no box of its own inside it
    const panel = sentence.closest('section')
    expect(panel?.classList.contains(panelStyles.box)).toBe(true)
    expect(panel?.parentElement?.closest('section')).toBeNull()
    const send = box.getByRole('button', { name: copy.mailedLink.sendAgain })
    const close = box.getByRole('button', { name: copy.mailedLink.close })
    expect(send.classList.contains(buttonStyles.secondary)).toBe(true)
    expect(close.classList.contains(buttonStyles.secondary)).toBe(true)
    expect(send.classList.contains(buttonStyles.primary)).toBe(false)
    expect(screen.queryByDisplayValue(/https?:\/\//)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText(copy.issuedLink.note)).toBeNull()
    expect(
      screen.queryByRole('button', { name: copy.issuedLink.copy }),
    ).toBeNull()
    expect(
      sentence.closest('[aria-live], [role="status"], [role="alert"]'),
    ).toBe(null)
    await i18next.changeLanguage('en')
  },
)

test('[web-teacher-students/R6-S2] The notice after Add student sits in the new row, focus on Add student', async () => {
  // given
  mailedAddWorld()
  open()

  // when
  await addZoe()

  // then
  const rows = tableRows()
  expect(rows[0].textContent).toContain('Zoe Young')
  expect(within(rows[0]).getByText(en.students.justAdded)).toBeTruthy()
  const box = followAfter(rows[0])
  expect(box.getByText(noticeSentence('zoe@example.com'))).toBeTruthy()
  expect(box.queryByRole('textbox')).toBeNull()
  const add = await addButton()
  await waitForFocus(add)
  expect(document.activeElement).toBe(add)
  expect(tabsAfter(add, 5)).toEqual([
    en.students.resetLink.aria.replace('{{name}}', 'Zoe Young'),
    removeCopy.name('Zoe Young'),
    en.mailedLink.sendAgain,
    en.emailCorrect.open,
    en.mailedLink.close,
  ])
  expect(statusTexts()).toEqual([announcement('zoe@example.com')])
})

test('[web-teacher-students/R6-S2] While the list reloads the notice is above it and moves into the row as the same element', async () => {
  // given the reload after the add is held
  const reload = held()
  let added = false
  mailedAddWorld({
    [LIST]: () => {
      if (!added) return jsonPage([student()])
      return reload.handler()
    },
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then it is above the list
  const sentence = await waitFor(() => noticeText('zoe@example.com'))
  expect(screen.getByRole('table').contains(sentence)).toBe(false)

  // when the list answers
  reload.release(
    jsonPage([student(), student({ id: '30', name: 'Zoe Young' })]),
  )

  // then it is in the new row, not remounted
  await rowOf('Zoe Young')
  await waitFor(() =>
    expect(screen.getByRole('table').contains(sentence)).toBe(true),
  )
  expect(noticeText('zoe@example.com')).toBe(sentence)
  expect(
    followAfter(tableRows()[0]).getByText(sentence.textContent!),
  ).toBeTruthy()
})

test('[web-teacher-students/R6-S3] The notice after Password reset link: busy row, notice after the row, focus kept', async () => {
  // given
  const answer = held()
  backend({
    [LIST]: () => jsonPage(THREE()),
    [RESET_BORIS]: answer.handler,
  })
  open()
  await screen.findByText('Boris Ivanov')
  const button = resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov')
  button.focus()

  // when
  fireEvent.click(button)

  // then while it runs
  await waitFor(() => expect(button.disabled).toBe(true))
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(button.textContent).toContain(en.students.resetLink.busy)
  for (const name of ['Anna Smith', 'Carol White']) {
    expect(resetButton(within(studentRow(name)), name).disabled).toBe(true)
  }
  expect(calls(RESET_BORIS)).toHaveLength(1)

  // when it answers
  answer.release(mailed('boris@example.com'))

  // then
  await screen.findByText(noticeSentence('boris@example.com'))
  const box = followAfter(studentRow('Boris Ivanov'))
  expect(box.getByText(noticeSentence('boris@example.com'))).toBeTruthy()
  expect(
    within(studentRow('Boris Ivanov')).queryByText(en.students.justAdded),
  ).toBeNull()
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(document.activeElement).toBe(button)
  expect(button.getAttribute('aria-busy')).toBeNull()
  expect(tabsAfter(button, 4)).toEqual([
    removeCopy.name('Boris Ivanov'),
    en.mailedLink.sendAgain,
    en.emailCorrect.open,
    en.mailedLink.close,
  ])
})

test('[web-teacher-students/R6-S3] Send again of another student is disabled while a row action runs', async () => {
  // given Anna's notice, then Boris's request held and refused
  const answer = held()
  backend({
    [LIST]: () => jsonPage(THREE()),
    [RESET]: () => mailed('anna@example.com'),
    [RESET_BORIS]: answer.handler,
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByText(noticeSentence('anna@example.com'))
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  expect(sendAgainButton().disabled).toBe(false)

  // when Boris's action runs
  fireEvent.click(
    resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
  )

  // then
  await waitFor(() => expect(sendAgainButton().disabled).toBe(true))
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })
      .disabled,
  ).toBe(false)
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.students.joinLink.open,
    }).disabled,
  ).toBe(false)

  // when it ends without a notice
  answer.release(problem(429, 'RATE_LIMITED'))

  // then Anna's Send again works again
  await screen.findByText(en.errors.RATE_LIMITED)
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  expect(noticeText('anna@example.com')).toBeTruthy()
})

test('[web-teacher-students/R6-S4] Closing the notice of a row action returns focus to the issuing button', async () => {
  // given
  backend({
    [LIST]: () => jsonPage([student()]),
    [RESET]: () => mailed('anna@example.com'),
  })
  open()
  const button = resetButton(await rowOf('Anna Smith'))
  fireEvent.click(button)
  await screen.findByText(noticeSentence('anna@example.com'))
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(statusTexts()).toEqual([announcement('anna@example.com')])

  // when
  fireEvent.click(closeButton())

  // then
  noNotice()
  expect(document.activeElement).toBe(button)
  expect(statusTexts()).toEqual([])
  expect(document.body.textContent).not.toContain('anna@example.com on')
  expect(document.body.textContent).not.toContain(
    noticeSentence('anna@example.com'),
  )
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(
    'anna@example.com',
  )
})

test('[web-teacher-students/R6-S4] Closing the notice focuses Add student when the issuing button is gone', async () => {
  // given the reload after the press no longer lists her
  let pressed = false
  backend({
    [LIST]: () => jsonPage(pressed ? [] : [student()]),
    [RESET]: () => {
      pressed = true
      return mailed('anna@example.com')
    },
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByText(noticeSentence('anna@example.com'))
  await waitFor(() => expect(screen.queryByRole('table')).toBeNull())

  // when
  fireEvent.click(closeButton())

  // then
  noNotice()
  expect(document.activeElement).toBe(await addButton())
})

test('[web-teacher-students/R6-S5] Closing the notice of Add student keeps the row and focuses Add student', async () => {
  // given
  mailedAddWorld()
  open()
  await addZoe()

  // when
  fireEvent.click(closeButton())

  // then
  noNotice()
  const rows = tableRows()
  expect(rows[0].textContent).toContain('Zoe Young')
  expect(within(rows[0]).getByText(en.students.justAdded)).toBeTruthy()
  expect(document.activeElement).toBe(await addButton())
  expect(document.body.textContent).not.toContain('zoe@example.com')
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(
    'zoe@example.com',
  )
})

test('[web-teacher-students/R6-S6] A new notice replaces the old one, and is a new box', async () => {
  // given Anna's notice
  backend({
    [LIST]: () => jsonPage(THREE()),
    [RESET]: () => mailed('anna@example.com'),
    [RESET_BORIS]: () => mailed('boris@example.com'),
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  const annaNotice = await waitFor(() => noticeText('anna@example.com'))
  await waitFor(() => expect(calls(LIST).length).toBeGreaterThan(1))

  // when Boris's action gets a notice
  fireEvent.click(
    resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
  )
  await screen.findByText(noticeSentence('boris@example.com'))

  // then
  expect(screen.queryByText(noticeSentence('anna@example.com'))).toBeNull()
  expect(
    screen.getAllByRole('button', { name: en.mailedLink.close }),
  ).toHaveLength(1)
  expect(
    followAfter(studentRow('Boris Ivanov')).getByText(
      noticeSentence('boris@example.com'),
    ),
  ).toBeTruthy()
  expect(studentRow('Anna Smith').nextElementSibling).toBe(
    studentRow('Boris Ivanov'),
  )
  expect(annaNotice.isConnected).toBe(false)

  // when Boris's own action is pressed again: shown once, in the same place, as a new box
  const first = noticeText('boris@example.com')
  await waitFor(() =>
    expect(
      resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov').disabled,
    ).toBe(false),
  )
  fireEvent.click(
    resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
  )
  await waitFor(() => expect(calls(RESET_BORIS)).toHaveLength(2))
  await waitFor(() => expect(noticeText('boris@example.com')).not.toBe(first))
  expect(
    screen.getAllByRole('button', { name: en.mailedLink.close }),
  ).toHaveLength(1)
  expect(
    followAfter(studentRow('Boris Ivanov')).getByText(
      noticeSentence('boris@example.com'),
    ),
  ).toBeTruthy()
})

test('[web-teacher-students/R6-S6] A link box replaces the notice of another student', async () => {
  // given
  backend({
    [LIST]: () => jsonPage(THREE()),
    [RESET]: () => mailed('anna@example.com'),
    [RESET_BORIS]: () => json({ link: 'https://x.test/set#token=boris' }, 201),
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByText(noticeSentence('anna@example.com'))
  await waitFor(() => expect(calls(LIST).length).toBeGreaterThan(1))

  // when
  fireEvent.click(
    resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
  )

  // then
  await screen.findByDisplayValue('https://x.test/set#token=boris')
  expect(screen.queryByText(noticeSentence('anna@example.com'))).toBeNull()
  noNotice()
  expect(screen.getAllByText(en.issuedLink.note)).toHaveLength(1)
})

test('[web-teacher-students/R6-S7] A notice replaces a link box and does not carry its copy status', async () => {
  // given Anna's link box with "Copied."
  backend({
    [LIST]: () => jsonPage(THREE()),
    [RESET]: () => json({ link: 'https://x.test/set#token=anna' }, 201),
    [RESET_BORIS]: () => mailed('boris@example.com'),
  })
  vi.stubGlobal('navigator', {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
  open()
  fireEvent.click(resetButton(await rowOf('Anna Smith')))
  await screen.findByDisplayValue('https://x.test/set#token=anna')
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.copy }))
  await screen.findByText(en.issuedLink.copied)
  const pressed = resetButton(
    within(studentRow('Boris Ivanov')),
    'Boris Ivanov',
  )
  pressed.focus()

  // when
  fireEvent.click(pressed)

  // then
  await screen.findByText(noticeSentence('boris@example.com'))
  expect(screen.queryByDisplayValue(/https?:\/\//)).toBeNull()
  expect(screen.queryByText(en.issuedLink.copied)).toBeNull()
  expect(
    followAfter(studentRow('Boris Ivanov')).getByText(
      noticeSentence('boris@example.com'),
    ),
  ).toBeTruthy()
  await waitFor(() => expect(pressed.disabled).toBe(false))
  expect(document.activeElement).toBe(pressed)
})

test.each(['other', 'own'] as const)(
  '[web-teacher-students/R6-S8] A link box replaces a notice (%s row action)',
  async (which) => {
    // given Anna's notice, then a link answer
    let link = false
    backend({
      [LIST]: () => jsonPage(THREE()),
      [RESET]: () =>
        link
          ? json({ link: 'https://x.test/set#token=anna' }, 201)
          : mailed('anna@example.com'),
      [RESET_BORIS]: () =>
        json({ link: 'https://x.test/set#token=boris' }, 201),
    })
    open()
    fireEvent.click(resetButton(await rowOf('Anna Smith')))
    await screen.findByText(noticeSentence('anna@example.com'))
    await waitFor(() => expect(calls(LIST).length).toBeGreaterThan(1))
    expect(statusTexts()).toEqual([announcement('anna@example.com')])
    link = true
    const [name, token] =
      which === 'own'
        ? (['Anna Smith', 'anna'] as const)
        : (['Boris Ivanov', 'boris'] as const)
    const pressed = resetButton(within(studentRow(name)), name)
    await waitFor(() => expect(pressed.disabled).toBe(false))
    pressed.focus()

    // when
    fireEvent.click(pressed)

    // then
    await screen.findByDisplayValue(`https://x.test/set#token=${token}`)
    expect(screen.queryByText(noticeSentence('anna@example.com'))).toBeNull()
    noNotice()
    expect(
      followAfter(studentRow(name)).getByText(en.issuedLink.note),
    ).toBeTruthy()
    expect(statusTexts()).toEqual([])
    await waitFor(() => expect(pressed.disabled).toBe(false))
    expect(document.activeElement).toBe(pressed)
  },
)

test.each(['anna', 'added', 'other'] as const)(
  '[web-teacher-students/R6-S17] Removing the student closes the notice (%s)',
  async (run) => {
    // given
    const students =
      run === 'added'
        ? [anna(), student({ id: '30', name: 'Zoe Young' })]
        : [anna(), boris()]
    let list = students
    backend({
      [LIST]: () => jsonPage(list),
      [RESET]: () => mailed('anna@example.com'),
      [RESET_BORIS]: () => mailed('boris@example.com'),
      [ADD]: () => json({ id: '30', mailedTo: 'zoe@example.com' }, 201),
      [LANGUAGES]: () => languages(),
      'DELETE teacher/students/10': () => {
        list = list.filter((item) => item.id !== '10')
        return new Response(null, { status: 204 })
      },
      'DELETE teacher/students/30': () => {
        list = list.filter((item) => item.id !== '30')
        return new Response(null, { status: 204 })
      },
    })
    open()
    let removed = 'Anna Smith'
    if (run === 'added') {
      list = [anna()]
      await rowOf('Anna Smith')
      await fillForm()
      list = students
      fireEvent.click(submitButton())
      await dialogGone()
      await rowOf('Zoe Young')
      removed = 'Zoe Young'
    } else if (run === 'anna') {
      fireEvent.click(resetButton(await rowOf('Anna Smith')))
    } else {
      fireEvent.click(resetButton(await rowOf('Boris Ivanov'), 'Boris Ivanov'))
    }
    const email =
      run === 'added'
        ? 'zoe@example.com'
        : run === 'anna'
          ? 'anna@example.com'
          : 'boris@example.com'
    await screen.findByText(noticeSentence(email))
    await waitFor(() => expect(calls(LIST).length).toBeGreaterThan(1))
    expect(statusTexts()).toEqual([announcement(email)])

    // when
    await confirmRemove(removed)
    await dialogGone()

    // then
    await waitFor(() =>
      expect(screen.queryByText(removed, { exact: true })).toBeNull(),
    )
    if (run === 'other') {
      expect(screen.getByText(noticeSentence(email))).toBeTruthy()
      expect(
        followAfter(studentRow('Boris Ivanov')).getByText(
          noticeSentence(email),
        ),
      ).toBeTruthy()
      expect(statusTexts()).toContain(announcement(email))
    } else {
      noNotice()
      expect(screen.queryByText(noticeSentence(email))).toBeNull()
      expect(statusTexts().some((text) => text?.includes(email))).toBe(false)
    }
    expect(document.activeElement).not.toBe(document.body)
  },
)

test('[web-teacher-students/R6-S18] The notice stays above the list when the reload fails, and moves into the row as the same element', async () => {
  // given the reload after the add fails
  let added = false
  let reloadWorks = false
  backend({
    [LIST]: () =>
      !added
        ? jsonPage([student()])
        : reloadWorks
          ? jsonPage([student(), student({ id: '30', name: 'Zoe Young' })])
          : problem(500, 'INTERNAL_ERROR'),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then the notice is above the list with the student's name still known, with the list's error
  const sentence = await waitFor(() => noticeText('zoe@example.com'))
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.students.loadFailed,
  )
  expect(screen.getByRole('table').contains(sentence)).toBe(false)

  // when the retry works
  reloadWorks = true
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then it moves into the new row, not remounted
  await rowOf('Zoe Young')
  await waitFor(() =>
    expect(screen.getByRole('table').contains(sentence)).toBe(true),
  )
  expect(noticeText('zoe@example.com')).toBe(sentence)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-teacher-students/R6-S20] The notice is announced once, outside the notice, and cleared on Close', async () => {
  // given a page with a status region before any notice
  backend({
    [LIST]: () => jsonPage([anna(), boris()]),
    [RESET]: () => mailed('anna@example.com'),
    'DELETE teacher/students/11': () => new Response(null, { status: 204 }),
  })
  open()
  const button = resetButton(await rowOf('Anna Smith'))
  const regions = screen.getAllByRole('status')
  expect(statusTexts()).toEqual([])

  // when the notice appears
  fireEvent.click(button)
  const sentence = await screen.findByText(noticeSentence('anna@example.com'))

  // then
  expect(statusTexts()).toEqual([announcement('anna@example.com')])
  expect(
    screen.getAllByRole('status').filter((r) => regions.includes(r)),
  ).toHaveLength(regions.length)
  expect(sentence.closest('[role="status"]')).toBeNull()
  expect(sentence.closest('[aria-live]')).toBeNull()

  // when the removal message appears for another student
  await waitFor(() => expect(button.disabled).toBe(false))
  await confirmRemove('Boris Ivanov')
  await dialogGone()

  // then the announcement stays
  await screen.findByText(
    en.students.remove.done.replace('{{name}}', 'Boris Ivanov'),
  )
  expect(statusTexts()).toContain(announcement('anna@example.com'))

  // when the same action is pressed again, the text is cleared and set again
  const region = screen
    .getAllByRole('status')
    .find((item) => item.textContent === announcement('anna@example.com'))!
  const records: MutationRecord[] = []
  const observer = new MutationObserver((list) => records.push(...list))
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  fireEvent.click(button)
  await waitFor(() => expect(calls(RESET)).toHaveLength(2))
  await waitFor(() => expect(button.disabled).toBe(false))
  records.push(...observer.takeRecords())
  observer.disconnect()
  expect(records.length).toBeGreaterThanOrEqual(2)
  expect(region.textContent).toBe(announcement('anna@example.com'))

  // when closed
  fireEvent.click(closeButton())

  // then
  expect(region.textContent).toBe('')
})

test('[web-teacher-students/R6-S20] A failed list reload does not clear the announcement', async () => {
  // given
  let added = false
  backend({
    [LIST]: () =>
      added ? problem(500, 'INTERNAL_ERROR') : jsonPage([student()]),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()

  // when
  fireEvent.click(submitButton())

  // then
  await screen.findByText(en.students.loadFailed)
  expect(statusTexts()).toEqual([announcement('zoe@example.com')])
})

test.each([
  [
    'a link and mailedTo',
    { link: 'https://x.test/set#token=anna', mailedTo: 'anna@example.com' },
    'link',
  ],
  [
    'an empty link and mailedTo',
    { link: '', mailedTo: 'anna@example.com' },
    'notice',
  ],
  [
    'a numeric link and mailedTo',
    { link: 5, mailedTo: 'anna@example.com' },
    'notice',
  ],
  ['neither', {}, 'error'],
  ['an empty mailedTo', { mailedTo: '' }, 'error'],
  ['a null mailedTo', { mailedTo: null }, 'error'],
  ['an object mailedTo', { mailedTo: { a: 1 } }, 'error'],
] as const)(
  '[web-teacher-students/R6-S22] A row action answered with %s',
  async (_name, body, shown) => {
    // given
    backend({
      [LIST]: () => jsonPage([student()]),
      [RESET]: () => json(body, 201),
    })
    open()

    // when
    fireEvent.click(resetButton(await rowOf('Anna Smith')))

    // then
    if (shown === 'link') {
      await screen.findByDisplayValue('https://x.test/set#token=anna')
      noNotice()
    } else if (shown === 'notice') {
      await screen.findByText(noticeSentence('anna@example.com'))
      expect(screen.queryByRole('textbox')).toBeNull()
    } else {
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBe(en.errors.generic)
      expect(rowAlert('Anna Smith')).toBe(alert)
      noNotice()
      expect(screen.queryByRole('textbox')).toBeNull()
    }
  },
)

test.each([
  [
    'a link and mailedTo',
    { id: '30', setPasswordLink: ZOE_LINK, mailedTo: 'zoe@example.com' },
    'link',
  ],
  [
    'an empty link and mailedTo',
    { id: '30', setPasswordLink: '', mailedTo: 'zoe@example.com' },
    'notice',
  ],
  ['neither', { id: '30' }, 'error'],
  ['a null mailedTo', { id: '30', mailedTo: null }, 'error'],
] as const)(
  '[web-teacher-students/R6-S22] Add student answered with %s',
  async (_name, body, shown) => {
    // given
    let added = false
    addWorld({
      [LIST]: () =>
        jsonPage(
          added
            ? [student(), student({ id: '30', name: 'Zoe Young' })]
            : [student()],
        ),
      [ADD]: () => {
        added = true
        return json(body, 201)
      },
    })
    open()
    await rowOf('Anna Smith')
    await fillForm()

    // when
    fireEvent.click(submitButton())

    // then
    if (shown === 'error') {
      const form = screen.getByRole('dialog').querySelector('form')!
      expect((await within(form).findByRole('alert')).textContent).toBe(
        en.errors.generic,
      )
      return
    }
    await dialogGone()
    await rowOf('Zoe Young')
    if (shown === 'link') {
      expect(screen.getByDisplayValue(ZOE_LINK)).toBeTruthy()
      noNotice()
    } else {
      expect(screen.getByText(noticeSentence('zoe@example.com'))).toBeTruthy()
      expect(screen.queryByDisplayValue(ZOE_LINK)).toBeNull()
    }
  },
)

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R6-S23] Rate limit on the first action (%s)',
  async (code, copy) => {
    // given
    await i18next.changeLanguage(code)
    addWorld({
      [ADD]: () => problem(429, 'RATE_LIMITED'),
      [RESET]: () => problem(429, 'RATE_LIMITED'),
    })
    open()
    await screen.findByText('Anna Smith')

    // when the dialog is submitted
    fireEvent.click(
      await screen.findByRole('button', { name: copy.students.add }),
    )
    await screen.findByRole('dialog')
    const name = screen.getByLabelText<HTMLInputElement>(
      copy.students.create.name,
    )
    fireEvent.change(name, { target: { value: 'Zoe Young' } })
    fireEvent.change(
      screen.getByLabelText<HTMLInputElement>(copy.students.create.email),
      { target: { value: 'zoe@example.com' } },
    )
    await screen.findByRole('option', {
      name: code === 'en' ? 'German' : 'Немецкий',
    })
    fireEvent.change(
      screen.getByLabelText<HTMLSelectElement>(
        copy.students.create.nativeLanguage,
      ),
      { target: { value: 'de' } },
    )
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: copy.students.create.submit,
      }),
    )

    // then the dialog keeps its values with the banner
    const form = screen.getByRole('dialog').querySelector('form')!
    expect((await within(form).findByRole('alert')).textContent).toBe(
      copy.errors.RATE_LIMITED,
    )
    expect(name.value).toBe('Zoe Young')
    expect(screen.queryByText(copy.mailedLink.close)).toBeNull()

    // when the dialog is cancelled and the row action is pressed
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: copy.students.create.cancel,
      }),
    )
    await dialogGone()
    fireEvent.click(
      within(studentRow('Anna Smith')).getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )

    // then the alert in her row, the list stays, no notice
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.errors.RATE_LIMITED)
    expect(rowAlert('Anna Smith')).toBe(alert)
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.queryByText(copy.mailedLink.close)).toBeNull()
    await i18next.changeLanguage('en')
  },
)

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R6-S24] An address that cannot receive mail, on the first actions (%s)',
  async (code, copy) => {
    // given
    await i18next.changeLanguage(code)
    expect(copy.errors.EMAIL_NOT_DELIVERABLE).toBe(
      code === 'en'
        ? 'A link cannot be sent to this email address. Check that the address is correct.'
        : 'На этот адрес электронной почты нельзя отправить ссылку. Проверьте, что адрес указан верно.',
    )
    addWorld({
      [ADD]: () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
      [RESET]: () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
    })
    open()
    await screen.findByText('Anna Smith')

    // when the dialog is submitted
    fireEvent.click(
      await screen.findByRole('button', { name: copy.students.add }),
    )
    await screen.findByRole('dialog')
    const name = screen.getByLabelText<HTMLInputElement>(
      copy.students.create.name,
    )
    fireEvent.change(name, { target: { value: 'Zoe Young' } })
    fireEvent.change(
      screen.getByLabelText<HTMLInputElement>(copy.students.create.email),
      { target: { value: 'zoe@example.com' } },
    )
    await screen.findByRole('option', {
      name: code === 'en' ? 'German' : 'Немецкий',
    })
    fireEvent.change(
      screen.getByLabelText<HTMLSelectElement>(
        copy.students.create.nativeLanguage,
      ),
      { target: { value: 'de' } },
    )
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: copy.students.create.submit,
      }),
    )

    // then
    const form = screen.getByRole('dialog').querySelector('form')!
    expect((await within(form).findByRole('alert')).textContent).toBe(
      copy.errors.EMAIL_NOT_DELIVERABLE,
    )
    expect(name.value).toBe('Zoe Young')

    // when the row action is pressed
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: copy.students.create.cancel,
      }),
    )
    await dialogGone()
    fireEvent.click(
      within(studentRow('Anna Smith')).getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.errors.EMAIL_NOT_DELIVERABLE)
    expect(rowAlert('Anna Smith')).toBe(alert)
    expect(screen.queryByText(copy.mailedLink.close)).toBeNull()
    await i18next.changeLanguage('en')
  },
)

// ---- Send again (R6-S9 to R6-S16, and its parts of R6-S3, R6-S18, R6-S20, R6-S24) ----

const RESET_ZOE = 'POST teacher/students/30/reset-link'
const ANNA_LINK = 'https://x.test/set#token=anna'
const sentAgain = () => screen.queryByText(en.mailedLink.sentAgain)
const noticeAlerts = () => screen.queryAllByRole('alert')
const networkFailure = () => Promise.reject(new TypeError('Failed to fetch'))
// A browser takes focus from a button that becomes disabled; jsdom does not, so the tests
// do it, and a missing restore then fails them.
const loseFocus = (button: HTMLElement) => {
  if (document.activeElement === button) button.blur()
}
const rowButtons = () =>
  tableRows().flatMap((row) => Array.from(row.querySelectorAll('button')))

// The notice of Anna's row action is shown and the list has reloaded; later answers of her
// reset-link request come from `world.next`, the list from `world.list`.
async function noticeWorld(extra: Record<string, Handler> = {}) {
  const world = {
    next: (() => mailed('anna@example.com')) as Handler,
    list: () => [anna(), boris(), carol()] as unknown[],
  }
  backend({
    [LIST]: () => jsonPage(world.list()),
    [RESET]: () => world.next(),
    [RESET_BORIS]: () => mailed('boris@example.com'),
    ...extra,
  })
  open()
  const issuer = resetButton(await rowOf('Anna Smith'))
  fireEvent.click(issuer)
  await screen.findByText(noticeSentence('anna@example.com'))
  await waitFor(() => expect(issuer.disabled).toBe(false))
  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  return { world, issuer }
}

// Presses Send again with its answer held; returns the release.
async function pressHeld(world: { next: Handler }) {
  const answer = held()
  world.next = answer.handler
  const send = sendAgainButton()
  send.focus()
  fireEvent.click(send)
  await waitFor(() => expect(send.disabled).toBe(true))
  loseFocus(send)
  return { send, release: answer.release }
}

test('[web-teacher-students/R6-S9] Send again repeats the reset-link request once, busy, with every row action disabled', async () => {
  // given Anna's notice and the next request held
  const { world, issuer } = await noticeWorld()
  const lists = calls(LIST).length
  const posts = () =>
    fetchMock.mock.calls.filter(
      (call: unknown[]) =>
        (call[1] as RequestInit | undefined)?.method === 'POST',
    ).length
  const before = posts()

  // when Send again is pressed, then pressed again
  const { send, release } = await pressHeld(world)
  fireEvent.click(send)

  // then one request goes to her reset-link endpoint and no other POST
  expect(calls(RESET)).toHaveLength(2)
  expect(posts()).toBe(before + 1)
  // and the button is busy and disabled, Close works, every row action is disabled
  expect(send.getAttribute('aria-busy')).toBe('true')
  expect(send.textContent).toContain(en.mailedLink.sending)
  expect(send.querySelector('svg')).toBeNull()
  expect(closeButton().disabled).toBe(false)
  expect(rowButtons().length).toBeGreaterThan(0)
  expect(rowButtons().every((button) => button.disabled)).toBe(true)
  // and her own button keeps its label, with no busy state
  expect(issuer.textContent).toContain(en.students.resetLink.label)
  expect(issuer.textContent).not.toContain(en.students.resetLink.busy)
  expect(issuer.getAttribute('aria-busy')).toBeNull()

  // when it answers
  release(mailed('anna@example.com'))

  // then the list loads again and the buttons work again
  await waitFor(() => expect(calls(LIST)).toHaveLength(lists + 1))
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  expect(rowButtons().every((button) => !button.disabled)).toBe(true)
})

test('[web-teacher-students/R6-S3] During a resend Add student and Join link stay enabled and Send again is disabled', async () => {
  // given a resend that runs
  const { world } = await noticeWorld()
  const { send, release } = await pressHeld(world)

  // then
  expect(send.disabled).toBe(true)
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })
      .disabled,
  ).toBe(false)
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.students.joinLink.open,
    }).disabled,
  ).toBe(false)

  // when it ends, Send again is enabled again
  release(mailed('anna@example.com'))
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
})

test('[web-teacher-students/R6-S10] A successful resend keeps one notice, says so, and focus is back on Send again', async () => {
  // given
  const { world } = await noticeWorld()
  const sentence = noticeText('anna@example.com')

  // when Send again is pressed
  const first = await pressHeld(world)
  first.release(mailed('anna@example.com'))

  // then the same notice says so, once, and focus is on Send again
  await screen.findByText(en.mailedLink.sentAgain)
  expect(noticeText('anna@example.com')).toBe(sentence)
  expect(screen.getAllByText(en.mailedLink.sentAgain)).toHaveLength(1)
  expect(statusTexts().sort()).toEqual(
    [announcement('anna@example.com'), en.mailedLink.sentAgain].sort(),
  )
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  await waitForFocus(sendAgainButton)

  // when it is pressed again, the text is cleared while it runs and set again
  const second = await pressHeld(world)
  expect(sentAgain()).toBeNull()
  expect(statusTexts()).toEqual([announcement('anna@example.com')])
  second.release(mailed('anna@example.com'))
  await screen.findByText(en.mailedLink.sentAgain)
  expect(noticeText('anna@example.com')).toBe(sentence)
  await waitForFocus(sendAgainButton)
})

test('[web-teacher-students/R6-S10] An error banner of an earlier failure is gone after a successful resend', async () => {
  // given a failed resend
  const { world } = await noticeWorld()
  world.next = () => problem(500, 'INTERNAL_ERROR')
  fireEvent.click(sendAgainButton())
  await screen.findByRole('button', { name: en.ui.tryAgain })

  // when Send again is pressed and answered
  world.next = () => mailed('anna@example.com')
  fireEvent.click(sendAgainButton())

  // then
  await screen.findByText(en.mailedLink.sentAgain)
  expect(noticeAlerts()).toHaveLength(0)
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
})

test('[web-teacher-students/R6-S10] Focus the teacher moved to another control during the resend stays there', async () => {
  // given a resend that runs
  const { world } = await noticeWorld()
  const { release } = await pressHeld(world)
  const add = screen.getByRole<HTMLButtonElement>('button', {
    name: en.students.add,
  })
  add.focus()

  // when it answers
  release(mailed('anna@example.com'))

  // then
  await screen.findByText(en.mailedLink.sentAgain)
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  expect(document.activeElement).toBe(add)
})

test('[web-teacher-students/R6-S11] A rate-limited resend is an alert inside the notice with no Try again', async () => {
  // given
  const { world } = await noticeWorld()

  // when
  const { release } = await pressHeld(world)
  release(problem(429, 'RATE_LIMITED'))

  // then the alert is in the notice, below the buttons, and nowhere else
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.RATE_LIMITED)
  expect(followAfter(studentRow('Anna Smith')).getByRole('alert')).toBe(alert)
  expect(noticeAlerts()).toHaveLength(1)
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  // and both buttons work, with focus on Send again, and the notice stays
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  expect(closeButton().disabled).toBe(false)
  await waitForFocus(sendAgainButton)
  expect(noticeText('anna@example.com')).toBeTruthy()

  // when it is pressed again, a new request is sent and the alert goes
  world.next = () => mailed('anna@example.com')
  fireEvent.click(sendAgainButton())
  await screen.findByText(en.mailedLink.sentAgain)
  expect(calls(RESET)).toHaveLength(3)
  expect(noticeAlerts()).toHaveLength(0)
})

test.each([
  ['a 500', () => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  ['a network failure', networkFailure, en.errors.generic],
] as const)(
  '[web-teacher-students/R6-S12] Another resend error (%s): a banner with Try again, the retry is aria-disabled, keeps focus and ignores presses',
  async (_name, failure, text) => {
    // given
    const { world } = await noticeWorld()
    world.next = failure as Handler

    // when Send again fails: the first press is natively disabled while it runs, never aria-disabled
    const first = sendAgainButton()
    fireEvent.click(first)
    await waitFor(() => expect(first.disabled).toBe(true))
    expect(first.getAttribute('aria-disabled')).toBeNull()

    // then a banner and Try again are inside the notice, the page's alert place is empty
    const retry = await screen.findByRole<HTMLButtonElement>('button', {
      name: en.ui.tryAgain,
    })
    expect(noticeAlerts()).toHaveLength(1)
    expect(noticeAlerts()[0].textContent).toBe(text)
    expect(followAfter(studentRow('Anna Smith')).getByRole('alert')).toBe(
      noticeAlerts()[0],
    )
    expect(noticeText('anna@example.com')).toBeTruthy()
    expect(retry.getAttribute('aria-disabled')).toBeNull()
    expect(retry.disabled).toBe(false)

    // when Try again is pressed and held
    const answer = held()
    world.next = answer.handler
    retry.focus()
    fireEvent.click(retry)
    await waitFor(() => expect(calls(RESET)).toHaveLength(3))

    // then it is aria-disabled, not natively disabled, keeps focus and ignores presses
    await waitFor(() =>
      expect(retry.getAttribute('aria-disabled')).toBe('true'),
    )
    expect(retry.disabled).toBe(false)
    expect(document.activeElement).toBe(retry)
    fireEvent.click(retry)
    expect(calls(RESET)).toHaveLength(3)

    // when the retry succeeds
    answer.release(mailed('anna@example.com'))

    // then the banner and Try again are gone, the success line shows, focus is on Send again
    await screen.findByText(en.mailedLink.sentAgain)
    expect(noticeAlerts()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
    await waitForFocus(sendAgainButton)
    expect(sendAgainButton().getAttribute('aria-disabled')).toBeNull()
  },
)

test('[web-teacher-students/R6-S12] A resend answered 403 shows the FORBIDDEN banner with Try again and does not reload the list', async () => {
  // given
  const { world } = await noticeWorld()
  const lists = calls(LIST).length
  world.next = () => problem(403, 'FORBIDDEN')

  // when Send again is refused
  fireEvent.click(sendAgainButton())

  // then the banner is inside the notice and the list is not loaded again
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.FORBIDDEN)
  expect(followAfter(studentRow('Anna Smith')).getByRole('alert')).toBe(alert)
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  expect(calls(LIST)).toHaveLength(lists)
})

test.each([
  ['404', () => problem(404, 'NOT_FOUND'), en.errors.NOT_FOUND],
  [
    '409',
    () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED'),
    en.errors.TARGET_ACCOUNT_DEACTIVATED,
  ],
] as const)(
  '[web-teacher-students/R6-S13] A resend answered %s is a final error: no Try again, Send again removed, focus on Close, the list loads again',
  async (_name, answer, text) => {
    // given
    const { world } = await noticeWorld()
    const lists = calls(LIST).length

    // when
    const { release } = await pressHeld(world)
    release(answer())

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(followAfter(studentRow('Anna Smith')).getByRole('alert')).toBe(alert)
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    expect(
      screen.queryByRole('button', { name: en.mailedLink.sendAgain }),
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: en.mailedLink.sending }),
    ).toBeNull()
    await waitForFocus(closeButton)
    await waitFor(() => expect(calls(LIST)).toHaveLength(lists + 1))
    expect(noticeAlerts()).toHaveLength(1)
  },
)

test.each([
  ['404', () => problem(404, 'NOT_FOUND'), en.errors.NOT_FOUND],
  [
    '409',
    () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED'),
    en.errors.TARGET_ACCOUNT_DEACTIVATED,
  ],
] as const)(
  '[web-teacher-students/R6-S13] After a %s the reload drops her row: the notice stays above the list with Close only, and focus stays on Close',
  async (_name, answer, text) => {
    // given the reload no longer lists Anna
    const { world } = await noticeWorld()
    const sentence = noticeText('anna@example.com')
    world.list = () => [boris(), carol()]

    // when
    const { release } = await pressHeld(world)
    release(answer())

    // then the row is gone and the same notice is above the list with its error
    await waitFor(() => expect(screen.queryByText('Anna Smith')).toBeNull())
    expect(screen.getByRole('alert').textContent).toBe(text)
    expect(screen.getByRole('table').contains(sentence)).toBe(false)
    expect(noticeText('anna@example.com')).toBe(sentence)
    expect(
      screen.getAllByRole('button', { name: en.mailedLink.close }),
    ).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: en.mailedLink.sendAgain }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    await waitForFocus(closeButton)
    // and it stays through a later reload
    await act(async () => {})
    expect(document.activeElement).toBe(closeButton())
  },
)

test('[web-teacher-students/R6-S14] A resend answered with a link replaces the notice and the link field takes focus once', async () => {
  // given
  const { world } = await noticeWorld()

  // when
  const { release } = await pressHeld(world)
  release(json({ link: ANNA_LINK }, 201))

  // then the link box is in her row, the notice and its lines are gone
  const field = await screen.findByDisplayValue(ANNA_LINK)
  noNotice()
  expect(sentAgain()).toBeNull()
  expect(
    followAfter(studentRow('Anna Smith')).getByText(en.issuedLink.note),
  ).toBeTruthy()
  // and the field has focus, and the announcement is cleared
  await waitForFocus(field)
  expect(statusTexts()).toEqual([])
})

test('[web-teacher-students/R6-S14] A resend link answer does not take focus the teacher moved to another control', async () => {
  // given a resend that runs, with focus moved to Add student
  const { world } = await noticeWorld()
  const { release } = await pressHeld(world)
  const add = screen.getByRole<HTMLButtonElement>('button', {
    name: en.students.add,
  })
  add.focus()

  // when the link arrives
  release(json({ link: ANNA_LINK }, 201))

  // then that control keeps focus
  const field = await screen.findByDisplayValue(ANNA_LINK)
  await act(async () => {})
  expect(document.activeElement).toBe(add)
  expect(document.activeElement).not.toBe(field)
})

test('[web-teacher-students/R6-S14] A resend link answer takes focus left on the main region (a click in Safari)', async () => {
  // given a resend that runs, with focus on <main>, where WebKit leaves it after a click
  const { world } = await noticeWorld()
  const { release } = await pressHeld(world)
  const main = document.querySelector('main')
  expect(main).not.toBeNull()
  main?.focus()
  expect(document.activeElement).toBe(main)

  // when the link arrives
  release(json({ link: ANNA_LINK }, 201))

  // then the link field takes focus
  const field = await screen.findByDisplayValue(ANNA_LINK)
  await waitForFocus(field)
  expect(document.activeElement).toBe(field)
})

test('[web-teacher-students/R6-S14] The link field takes focus once: a later move of the box does not take it again', async () => {
  // given the add succeeded and the reload fails, so Zoe's notice is above the list
  let added = false
  let reloadWorks = false
  backend({
    [LIST]: () =>
      !added
        ? jsonPage([student()])
        : reloadWorks
          ? jsonPage([student(), student({ id: '30', name: 'Zoe Young' })])
          : problem(500, 'INTERNAL_ERROR'),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
    [RESET_ZOE]: () => json({ link: ZOE_LINK }, 201),
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  await screen.findByText(noticeSentence('zoe@example.com'))
  await screen.findByText(en.students.loadFailed)

  // when Send again is answered with a link and the field takes focus
  const send = sendAgainButton()
  send.focus()
  fireEvent.click(send)
  await waitFor(() => expect(send.disabled).toBe(true))
  loseFocus(send)
  const field = await screen.findByDisplayValue(ZOE_LINK)
  await waitForFocus(field)

  // and the teacher moves on, and the list then loads, which moves the box into the row
  const add = screen.getByRole<HTMLButtonElement>('button', {
    name: en.students.add,
  })
  add.focus()
  reloadWorks = true
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await rowOf('Zoe Young')
  await waitFor(() =>
    expect(
      followAfter(studentRow('Zoe Young')).getByDisplayValue(ZOE_LINK),
    ).toBeTruthy(),
  )
  await act(async () => {})

  // then the field did not take focus again
  expect(document.activeElement).not.toBe(
    screen.getByDisplayValue<HTMLInputElement>(ZOE_LINK),
  )
  expect(document.activeElement).not.toBe(document.body)
})

test.each([
  ['with neither a link nor mailedTo', () => json({}, 202)],
  ['that is not JSON', () => new Response('<html>', { status: 202 })],
] as const)(
  '[web-teacher-students/R6-S15] A resend answer %s is the generic error with Try again inside the notice',
  async (_name, answer) => {
    // given
    const { world } = await noticeWorld()
    world.next = answer

    // when
    fireEvent.click(sendAgainButton())

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors.generic)
    expect(followAfter(studentRow('Anna Smith')).getByRole('alert')).toBe(alert)
    expect(noticeAlerts()).toHaveLength(1)
    expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
    await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
    expect(closeButton().disabled).toBe(false)
    expect(sentAgain()).toBeNull()
  },
)

const LATE_ANSWERS = [
  ['202', () => mailed('anna@example.com')],
  ['429', () => problem(429, 'RATE_LIMITED')],
  ['a failure', () => problem(500, 'INTERNAL_ERROR')],
  ['a link', () => json({ link: ANNA_LINK }, 201)],
] as const

test.each(LATE_ANSWERS)(
  '[web-teacher-students/R6-S16] A resend answered (%s) after Close is ignored, and focus stays on Add student',
  async (_name, answer) => {
    // given a resend that runs and Close pressed meanwhile
    const { world } = await noticeWorld()
    const { release } = await pressHeld(world)
    const lists = calls(LIST).length
    fireEvent.click(closeButton())
    noNotice()
    const add = screen.getByRole<HTMLButtonElement>('button', {
      name: en.students.add,
    })
    // the issuer is disabled while the resend runs
    expect(document.activeElement).toBe(add)

    // when the held request answers
    release(answer())

    // then nothing comes back, nothing is shown, focus is where it was, the list loads
    await waitFor(() => expect(calls(LIST)).toHaveLength(lists + 1))
    await act(async () => {})
    noNotice()
    expect(screen.queryByText(noticeSentence('anna@example.com'))).toBeNull()
    expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
    expect(noticeAlerts()).toHaveLength(0)
    expect(statusTexts()).toEqual([])
    expect(document.activeElement).toBe(add)
  },
)

test.each(
  (['notice', 'link'] as const).flatMap((added) =>
    LATE_ANSWERS.map(([name, answer]) => [added, name, answer] as const),
  ),
)(
  '[web-teacher-students/R6-S16] A resend answered after Add student brought a %s is ignored: it does not land in the new box',
  async (added, _name, answer) => {
    // given a resend that runs, and a student added meanwhile
    let created = false
    const { world } = await noticeWorld({
      [LANGUAGES]: () => languages(),
      [ADD]: () => {
        created = true
        return added === 'notice'
          ? json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
          : json({ id: '30', setPasswordLink: ZOE_LINK }, 201)
      },
    })
    world.list = () =>
      created
        ? [anna(), student({ id: '30', name: 'Zoe Young' }), boris(), carol()]
        : [anna(), boris(), carol()]
    const { release } = await pressHeld(world)
    await fillForm()
    fireEvent.click(submitButton())
    await dialogGone()
    await rowOf('Zoe Young')
    if (added === 'notice') {
      await screen.findByText(noticeSentence('zoe@example.com'))
    } else {
      await screen.findByDisplayValue(ZOE_LINK)
    }
    const add = screen.getByRole<HTMLButtonElement>('button', {
      name: en.students.add,
    })
    await waitFor(() => expect(document.activeElement).toBe(add))
    const box = document.querySelector(
      added === 'notice' ? 'section p' : 'section input',
    )

    // when the held request answers
    release(answer())
    await waitFor(() =>
      expect(rowButtons().every((b) => !b.disabled)).toBe(true),
    )
    await act(async () => {})

    // then Zoe's box is as it was: no alert, no "sent again", no link of Anna, the same element
    expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
    expect(noticeAlerts()).toHaveLength(0)
    expect(sentAgain()).toBeNull()
    if (added === 'notice') {
      expect(noticeText('zoe@example.com')).toBe(box)
      expect(screen.queryByText(noticeSentence('anna@example.com'))).toBeNull()
      expect(statusTexts()).toEqual([announcement('zoe@example.com')])
    } else {
      expect(screen.getByDisplayValue(ZOE_LINK)).toBe(box)
    }
    expect(document.activeElement).toBe(add)
  },
)

test('[web-teacher-students/R6-S18] A resend held while the list fails to reload keeps its busy state and lands in the moved notice', async () => {
  // given Zoe's notice above the list (the reload after the add failed) and Send again held
  let added = false
  let reloadWorks = false
  const answer = held()
  backend({
    [LIST]: () =>
      !added
        ? jsonPage([student()])
        : reloadWorks
          ? jsonPage([student(), student({ id: '30', name: 'Zoe Young' })])
          : problem(500, 'INTERNAL_ERROR'),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
    [RESET_ZOE]: answer.handler,
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  const sentence = await screen.findByText(noticeSentence('zoe@example.com'))
  await screen.findByText(en.students.loadFailed)
  const send = sendAgainButton()
  fireEvent.click(send)
  await waitFor(() => expect(send.disabled).toBe(true))

  // when the list loads and the notice moves into the row
  reloadWorks = true
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  await rowOf('Zoe Young')
  await waitFor(() =>
    expect(screen.getByRole('table').contains(sentence)).toBe(true),
  )

  // then it is the same notice and still busy
  expect(noticeText('zoe@example.com')).toBe(sentence)
  const busy = screen.getByRole<HTMLButtonElement>('button', {
    name: en.mailedLink.sending,
  })
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')

  // when the held request answers, it lands in that notice
  answer.release(mailed('zoe@example.com'))
  await screen.findByText(en.mailedLink.sentAgain)
  expect(
    followAfter(studentRow('Zoe Young')).getByText(en.mailedLink.sentAgain),
  ).toBeTruthy()
  expect(noticeText('zoe@example.com')).toBe(sentence)
})

test('[web-teacher-students/R6-S18] Focus on Send again, the "sent again" line and the notice are kept when the resend\'s own reload moves the notice into the row', async () => {
  // given Zoe's notice above the list because the reload after the add failed
  let added = false
  let reloadWorks = false
  backend({
    [LIST]: () =>
      !added
        ? jsonPage([student()])
        : reloadWorks
          ? jsonPage([student(), student({ id: '30', name: 'Zoe Young' })])
          : problem(500, 'INTERNAL_ERROR'),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
    [RESET_ZOE]: () => {
      reloadWorks = true
      return mailed('zoe@example.com')
    },
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  const sentence = await screen.findByText(noticeSentence('zoe@example.com'))
  await screen.findByText(en.students.loadFailed)
  const send = sendAgainButton()
  send.focus()

  // when Send again answers and the reload that follows lists Zoe
  fireEvent.click(send)
  await waitFor(() => expect(send.disabled).toBe(true))
  loseFocus(send)

  // then the notice moved into her row, as the same element, with the line and focus
  await rowOf('Zoe Young')
  await screen.findByText(en.mailedLink.sentAgain)
  await waitFor(() =>
    expect(screen.getByRole('table').contains(sentence)).toBe(true),
  )
  expect(noticeText('zoe@example.com')).toBe(sentence)
  await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  await waitForFocus(sendAgainButton)
})

test('[web-teacher-students/R6-S18] The error with Try again moves with the notice and keeps its place', async () => {
  // given Zoe's notice above the list, and a resend that failed
  let added = false
  let reloadWorks = false
  backend({
    [LIST]: () =>
      !added
        ? jsonPage([student()])
        : reloadWorks
          ? jsonPage([student(), student({ id: '30', name: 'Zoe Young' })])
          : problem(500, 'INTERNAL_ERROR'),
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      added = true
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
    [RESET_ZOE]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await rowOf('Anna Smith')
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  const sentence = await screen.findByText(noticeSentence('zoe@example.com'))
  fireEvent.click(sendAgainButton())
  await waitFor(() => expect(calls(RESET_ZOE)).toHaveLength(1))
  await waitFor(() => expect(noticeAlerts().length).toBeGreaterThan(0))
  const errorText = en.errors.INTERNAL_ERROR
  expect(
    noticeAlerts().filter((alert) => alert.textContent === errorText),
  ).toHaveLength(1)

  // when the list loads and the notice moves into the row
  reloadWorks = true
  const listRetry = screen.getAllByRole('button', { name: en.ui.tryAgain })
  fireEvent.click(listRetry[0])
  await rowOf('Zoe Young')
  await waitFor(() =>
    expect(screen.getByRole('table').contains(sentence)).toBe(true),
  )

  // then the notice is the same element and still shows its error with Try again
  expect(noticeText('zoe@example.com')).toBe(sentence)
  const inRow = followAfter(studentRow('Zoe Young'))
  expect(inRow.getByRole('alert').textContent).toBe(errorText)
  expect(inRow.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
})

test('[web-teacher-students/R6-S20] A resend does not clear or repeat the announcement, whatever its answer', async () => {
  // given Anna's notice and its announcement
  const { world } = await noticeWorld()
  const region = screen
    .getAllByRole('status')
    .find((item) => item.textContent === announcement('anna@example.com'))!
  const records: MutationRecord[] = []
  const observer = new MutationObserver((list) => records.push(...list))
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  })

  // when Send again succeeds, is rate limited, and fails
  for (const answer of [
    () => mailed('anna@example.com'),
    () => problem(429, 'RATE_LIMITED'),
    () => problem(500, 'INTERNAL_ERROR'),
  ]) {
    world.next = answer
    const lists = calls(LIST).length
    fireEvent.click(sendAgainButton())
    await waitFor(() => expect(calls(LIST)).toHaveLength(lists + 1))
    await waitFor(() => expect(sendAgainButton().disabled).toBe(false))
  }

  // then the region was never written
  records.push(...observer.takeRecords())
  observer.disconnect()
  expect(records).toHaveLength(0)
  expect(region.textContent).toBe(announcement('anna@example.com'))

  // and a link answer clears it
  world.next = () => json({ link: ANNA_LINK }, 201)
  fireEvent.click(sendAgainButton())
  await screen.findByDisplayValue(ANNA_LINK)
  expect(region.textContent).toBe('')
})

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R6-S24] A resend answered 422 shows the alert inside the notice with Try again (%s)',
  async (code, copy) => {
    // given the notice in this language
    await i18next.changeLanguage(code)
    let denied = false
    backend({
      [LIST]: () => jsonPage([anna()]),
      [RESET]: () =>
        denied
          ? problem(422, 'EMAIL_NOT_DELIVERABLE')
          : mailed('anna@example.com'),
    })
    open()
    await screen.findByText('Anna Smith')
    fireEvent.click(
      within(studentRow('Anna Smith')).getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )
    await waitFor(() => noticeText('anna@example.com', copy))
    await waitFor(() =>
      expect(
        screen.getByRole<HTMLButtonElement>('button', {
          name: copy.mailedLink.sendAgain,
        }).disabled,
      ).toBe(false),
    )
    denied = true

    // when Send again is pressed
    fireEvent.click(
      screen.getByRole('button', { name: copy.mailedLink.sendAgain }),
    )

    // then the alert is inside the notice, with Try again, and the page's alert place is empty
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.errors.EMAIL_NOT_DELIVERABLE)
    expect(followAfter(studentRow('Anna Smith')).getByRole('alert')).toBe(alert)
    expect(noticeAlerts()).toHaveLength(1)
    expect(screen.getByRole('button', { name: copy.ui.tryAgain })).toBeTruthy()
  },
)

// ---- "Wrong address?" and the dialog of R8 (R6-S1, R6-S3, R6-S13, R6-S25, R6-S26, R8-S1 to R8-S14) ----

const WRONG = 'anna@exmple.com'
const RIGHT = 'anna@example.com'
const CORRECT = 'POST teacher/students/10/email'
const ANNA_SET_LINK = 'https://x.test/set#token=anna-new'

type CorrectAnswer = (email: string) => Response | Promise<Response>

function fieldProblem(status: number, code: string, field = 'email') {
  return new Response(
    JSON.stringify({ status, code, errors: [{ field, code }] }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

// Anna (address WRONG), Boris and Carol. `correct` answers the dialog's request and, by default,
// stores the new address as the backend does; `gone` ids leave the list; `listGate` holds the
// next list answers (the row must show the new address before they land).
function correctWorld() {
  const state = {
    anna: student({ email: WRONG }),
    bodies: [] as unknown[],
    reset: (() => mailed(String(state.anna.email))) as Handler,
    borisLink: (() => mailed('boris@example.com')) as Handler,
    correct: ((email: string) => {
      state.anna = { ...state.anna, email }
      return json({ mailedTo: email })
    }) as CorrectAnswer,
    gone: new Set<string>(),
    listGate: undefined as Promise<void> | undefined,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/', '').split('?')[0]}`
    if (key === 'GET me') return Promise.resolve(json(teacherUser))
    if (key === LIST) {
      const answer = () =>
        jsonPage(
          [state.anna, boris(), carol()].filter(
            (item) => !state.gone.has(String(item.id)),
          ),
        )
      return state.listGate
        ? state.listGate.then(answer)
        : Promise.resolve(answer())
    }
    if (key === CORRECT) {
      const body = JSON.parse(String(init?.body)) as { email: string }
      state.bodies.push(body)
      return Promise.resolve(state.correct(body.email))
    }
    if (key === RESET) return Promise.resolve(state.reset())
    if (key === RESET_BORIS) return Promise.resolve(state.borisLink())
    if (key === 'GET teacher/homework/waiting') {
      return Promise.resolve(json({ total: 0, students: [] }))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
  return state
}

const correctPosts = () => calls(CORRECT)

// Anna's notice for the wrong address, from her "Password reset link" button.
async function showWrongNotice() {
  open()
  const issuer = resetButton(await rowOf('Anna Smith'))
  issuer.focus()
  fireEvent.click(issuer)
  await screen.findByText(noticeSentence(WRONG))
  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  await waitFor(() => expect(issuer.disabled).toBe(false))
  return issuer
}

const wrongButton = (copy: typeof en | typeof ru = en) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: copy.emailCorrect.open,
  })
const wrongButtonBehind = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.emailCorrect.open,
    hidden: true,
  })
const correctDialog = (copy: typeof en | typeof ru = en) =>
  screen.getByRole('dialog', { name: copy.emailCorrect.title })
const correctField = (copy: typeof en | typeof ru = en) =>
  within(correctDialog(copy)).getByLabelText<HTMLInputElement>(
    copy.emailCorrect.field,
  )
// Save changes its name while busy, so it is found by its type.
const saveButton = (copy: typeof en | typeof ru = en) =>
  correctDialog(copy).querySelector<HTMLButtonElement>('button[type="submit"]')!
const cancelButton = (copy: typeof en | typeof ru = en) =>
  within(correctDialog(copy)).getByRole<HTMLButtonElement>('button', {
    name: copy.emailCorrect.cancel,
  })
const typeAddress = (value: string) =>
  fireEvent.change(correctField(), { target: { value } })
const noticeBox = (name = 'Anna Smith') => followAfter(studentRow(name))
const buttonNames = (box: ReturnType<typeof followAfter>) =>
  box.getAllByRole('button').map((button: HTMLElement) => button.textContent)

async function openCorrection() {
  const issuer = await showWrongNotice()
  wrongButton().focus()
  fireEvent.click(wrongButton())
  await screen.findByRole('dialog', { name: en.emailCorrect.title })
  return issuer
}

// Types the address and presses Save (focused, as a browser that focuses clicks does).
function pressSave(value = RIGHT) {
  typeAddress(value)
  saveButton().focus()
  fireEvent.click(saveButton())
}

// Types the address and sends it with Enter in the field.
function pressEnter(value = RIGHT) {
  typeAddress(value)
  correctField().focus()
  fireEvent.submit(correctField().closest('form')!)
}

function heldCorrection(state: ReturnType<typeof correctWorld>) {
  const gate = held()
  state.correct = (email) => {
    const answer = gate.handler()
    return answer.then((response) => {
      if (response.ok) state.anna = { ...state.anna, email }
      return response
    })
  }
  return gate
}

// The text snapshots of the page's status regions while `action` runs.
async function regionSnapshots(action: () => unknown) {
  const seen: string[][] = []
  const observer = new MutationObserver(() => seen.push(statusTexts()))
  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  await action()
  await act(async () => {})
  observer.disconnect()
  return seen
}

describe('[web-teacher-students/R6-S1] The notice has Send again, Wrong address? and Close, all secondary', () => {
  test.each([
    ['a row action', 'row'],
    ['Add student', 'add'],
  ] as const)('after %s', async (_name, how) => {
    // given the mail answer of this run
    if (how === 'row') {
      correctWorld()
      open()
      fireEvent.click(resetButton(await rowOf('Anna Smith')))
      await screen.findByText(noticeSentence(WRONG))
    } else {
      mailedAddWorld()
      open()
      await addZoe()
    }

    // then the three buttons are in this order, native, none primary
    const name = how === 'row' ? 'Anna Smith' : 'Zoe Young'
    const box = noticeBox(name)
    expect(buttonNames(box)).toEqual([
      en.mailedLink.sendAgain,
      en.emailCorrect.open,
      en.mailedLink.close,
    ])
    const [send, wrong, close] = box.getAllByRole('button')
    for (const button of [send, wrong, close]) {
      expect(button.classList.contains(buttonStyles.secondary)).toBe(true)
      expect(button.classList.contains(buttonStyles.primary)).toBe(false)
    }
    expect(wrong.getAttribute('type')).toBe('button')
    expect(wrong.hasAttribute('disabled')).toBe(false)
    expect(wrong.getAttribute('aria-disabled')).toBeNull()
  })

  test('in Russian', async () => {
    // given Russian and the notice
    await i18next.changeLanguage('ru')
    correctWorld()
    open()
    await screen.findByText('Anna Smith', { exact: true })
    fireEvent.click(
      within(studentRow('Anna Smith')).getByRole('button', {
        name: ru.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )
    await screen.findByText(/Ссылка отправляется на/)

    // then the buttons are «Отправить ещё раз», «Неверный адрес?» and «Закрыть»
    expect(buttonNames(noticeBox())).toEqual([
      ru.mailedLink.sendAgain,
      ru.emailCorrect.open,
      ru.mailedLink.close,
    ])
  })
})

test("[web-teacher-students/R6-S3] While another student's row action runs, Send again and Wrong address? of Anna's notice are disabled, and enabled again after", async () => {
  // given Anna's notice and Boris's request held
  const state = correctWorld()
  await showWrongNotice()
  const gate = held()
  state.borisLink = gate.handler
  const boris = resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov')

  // when Boris's row action is pressed
  fireEvent.click(boris)
  await waitFor(() => expect(boris.disabled).toBe(true))

  // then both buttons of Anna's notice are natively disabled, Add student and Join link are not
  expect(wrongButton().disabled).toBe(true)
  expect(sendAgainButton().disabled).toBe(true)
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })
      .disabled,
  ).toBe(false)
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: en.students.joinLink.open,
    }).disabled,
  ).toBe(false)

  // and when it ends without a notice, both are enabled again
  gate.release(problem(429, 'RATE_LIMITED'))
  await screen.findByText(en.errors.RATE_LIMITED)
  await waitFor(() => expect(wrongButton().disabled).toBe(false))
  expect(sendAgainButton().disabled).toBe(false)
})

test.each([
  ['404', () => problem(404, 'NOT_FOUND')],
  ['409', () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')],
] as const)(
  '[web-teacher-students/R6-S13] A final resend failure (%s) removes Send again and Wrong address?, so only Close remains',
  async (_name, answer) => {
    // given the notice with its three buttons
    const state = correctWorld()
    await showWrongNotice()
    expect(wrongButton()).toBeTruthy()
    state.reset = answer

    // when Send again is pressed (the browser takes focus from the busy button)
    const send = sendAgainButton()
    send.focus()
    fireEvent.click(send)
    await waitFor(() => expect(send.disabled).toBe(true))
    loseFocus(send)

    // then Close is the only button, with the alert and no Try again, and focus is on it
    await screen.findByRole('alert')
    expect(buttonNames(noticeBox())).toEqual([en.mailedLink.close])
    expect(
      screen.queryByRole('button', { name: en.emailCorrect.open }),
    ).toBeNull()
    await waitForFocus(closeButton)
  },
)

describe('[web-teacher-students/R6-S25] The notice offers "Wrong address?"', () => {
  test.each([
    ['en', en],
    ['ru', ru],
  ] as const)(
    'Tab order, native button, opens the dialog for her address, no request (%s, %s)',
    async (code, copy) => {
      // given the notice, in this language
      await i18next.changeLanguage(code)
      correctWorld()
      open()
      await screen.findByText('Anna Smith', { exact: true })
      const issuer = within(
        studentRow('Anna Smith'),
      ).getByRole<HTMLButtonElement>('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      })
      fireEvent.click(issuer)
      await screen.findByText(
        code === 'ru' ? /Ссылка отправляется на/ : noticeSentence(WRONG),
      )
      await waitFor(() => expect(calls(LIST)).toHaveLength(2))
      await waitFor(() => expect(issuer.disabled).toBe(false))
      const requests = fetchMock.mock.calls.length

      // then Tab reaches Send again, Wrong address?, Close, all native buttons, no tabindex
      const buttons = noticeBox().getAllByRole('button')
      expect(buttons.map((button) => button.textContent)).toEqual([
        copy.mailedLink.sendAgain,
        copy.emailCorrect.open,
        copy.mailedLink.close,
      ])
      expect(buttons.every((button) => !button.hasAttribute('tabindex'))).toBe(
        true,
      )
      expect(tabsAfter(issuer, 4)).toEqual([
        REMOVE_COPY[code].name('Anna Smith'),
        copy.mailedLink.sendAgain,
        copy.emailCorrect.open,
        copy.mailedLink.close,
      ])

      // when it is pressed, the dialog for her current address opens and no request went
      fireEvent.click(buttons[1])
      const dialog = await screen.findByRole('dialog', {
        name: copy.emailCorrect.title,
      })
      expect(
        within(dialog).getByText(
          copy.emailCorrect.current.replace('{{email}}', WRONG),
        ),
      ).toBeTruthy()
      expect(fetchMock.mock.calls).toHaveLength(requests)
    },
  )

  test('the button is there after Add student too, and opens her dialog', async () => {
    // given the notice of an added student
    mailedAddWorld()
    open()
    await addZoe()

    // when Wrong address? is pressed
    fireEvent.click(wrongButton())

    // then the dialog holds Zoe's address
    await screen.findByRole('dialog', { name: en.emailCorrect.title })
    expect(correctField().value).toBe('zoe@example.com')
  })

  test.each([
    ['429', () => problem(429, 'RATE_LIMITED')],
    ['500', () => problem(500, 'INTERNAL_ERROR')],
    ['a network failure', () => networkFailure() as never],
    ['a body that is not JSON', () => new Response('<html>', { status: 202 })],
  ] as const)(
    'the button stays after a resend failure that is not final (%s)',
    async (_name, answer) => {
      // given the notice and a resend that fails
      const state = correctWorld()
      await showWrongNotice()
      state.reset = answer

      // when Send again is pressed
      fireEvent.click(sendAgainButton())
      await screen.findByRole('alert')

      // then the three buttons stay (Try again comes last)
      expect(buttonNames(noticeBox()).slice(0, 3)).toEqual([
        en.mailedLink.sendAgain,
        en.emailCorrect.open,
        en.mailedLink.close,
      ])
    },
  )
})

describe('[web-teacher-students/R6-S26] The notice and the dialog do not run requests together', () => {
  test('while her resend runs Wrong address? is disabled with no loading state, and enabled again after', async () => {
    // given the notice and a held resend
    const state = correctWorld()
    await showWrongNotice()
    const gate = held()
    state.reset = gate.handler
    sendAgainButton().focus()

    // when Send again is pressed
    fireEvent.click(sendAgainButton())
    const busy = await screen.findByRole<HTMLButtonElement>('button', {
      name: en.mailedLink.sending,
    })

    // then Wrong address? is natively disabled, with no busy attribute and its own label
    const wrong = wrongButton()
    expect(wrong.disabled).toBe(true)
    expect(wrong.getAttribute('aria-busy')).toBeNull()
    expect(wrong.getAttribute('aria-disabled')).toBeNull()
    expect(wrong.textContent).toBe(en.emailCorrect.open)

    // and both are enabled when it ends, with focus on Send again
    gate.release(mailed(RIGHT))
    await screen.findByText(en.mailedLink.sentAgain)
    await waitFor(() => expect(wrongButton().disabled).toBe(false))
    expect(busy.disabled).toBe(false)
    await waitForFocus(sendAgainButton)
  })

  test('while a row button of hers runs it is disabled, and focus the teacher moved stays', async () => {
    // given the notice and a held row action of hers
    const state = correctWorld()
    const issuer = await showWrongNotice()
    const gate = held()
    state.reset = gate.handler
    fireEvent.click(issuer)
    await waitFor(() => expect(issuer.disabled).toBe(true))

    // then both notice buttons are disabled and Send again keeps its label
    expect(wrongButton().disabled).toBe(true)
    expect(sendAgainButton().disabled).toBe(true)
    expect(sendAgainButton().getAttribute('aria-busy')).toBeNull()

    // when the teacher moves focus to Add student and the request ends
    const add = await addButton()
    add.focus()
    gate.release(mailed(WRONG))
    await waitFor(() => expect(wrongButton().disabled).toBe(false))

    // then focus stays where the teacher put it
    expect(document.activeElement).toBe(add)
  })

  test('while the dialog saves, Send again is disabled and keeps its label', async () => {
    // given the dialog with its request held
    const state = correctWorld()
    await openCorrection()
    const gate = heldCorrection(state)

    // when Save is pressed
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))

    // then Send again behind the dialog is natively disabled with its own label
    const send = screen.getByRole<HTMLButtonElement>('button', {
      name: en.mailedLink.sendAgain,
      hidden: true,
    })
    expect(send.disabled).toBe(true)
    expect(send.getAttribute('aria-busy')).toBeNull()
    expect(send.textContent).toBe(en.mailedLink.sendAgain)
    expect(wrongButtonBehind().disabled).toBe(true)
    gate.release(json({ mailedTo: RIGHT }))
    await screen.findByText(noticeSentence(RIGHT))
  })
})

describe('[web-teacher-students/R8-S1] The dialog opens with the current address', () => {
  test.each([
    ['en', en],
    ['ru', ru],
  ] as const)('in %s', async (code, copy) => {
    // given the notice, in this language
    await i18next.changeLanguage(code)
    correctWorld()
    open()
    await screen.findByText('Anna Smith', { exact: true })
    fireEvent.click(
      within(studentRow('Anna Smith')).getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )
    await screen.findByText(
      code === 'ru' ? /Ссылка отправляется на/ : noticeSentence(WRONG),
    )
    await waitFor(() => expect(calls(LIST)).toHaveLength(2))
    await waitFor(() => expect(wrongButton(copy).disabled).toBe(false))
    const requests = fetchMock.mock.calls.length

    // when Wrong address? is pressed
    fireEvent.click(wrongButton(copy))

    // then the dialog is named by its title, with the line and the labelled prefilled field
    const dialog = await screen.findByRole('dialog', {
      name: copy.emailCorrect.title,
    })
    expect(
      within(dialog).getByText(
        copy.emailCorrect.current.replace('{{email}}', WRONG),
      ),
    ).toBeTruthy()
    const input = correctField(copy)
    expect(input.value).toBe(WRONG)
    expect(input.type).toBe('email')
    expect(input.getAttribute('spellcheck')).toBe('false')
    expect(input.getAttribute('autocapitalize')).toBe('off')
    expect(input.getAttribute('autocorrect')).toBe('off')
    expect(input.hasAttribute('autocomplete')).toBe(false)
    expect(input.hasAttribute('placeholder')).toBe(false)
    expect(dialog.querySelector('form')?.hasAttribute('novalidate')).toBe(true)
    // and focus is on the field, Cancel comes before the primary Save, which is disabled
    await waitForFocus(input)
    const buttons = within(dialog).getAllByRole('button')
    expect(buttons.slice(-2).map((button) => button.textContent)).toEqual([
      copy.emailCorrect.cancel,
      copy.emailCorrect.save,
    ])
    const save = buttons[buttons.length - 1] as HTMLButtonElement
    expect(save.disabled).toBe(true)
    expect(save.classList.contains(buttonStyles.primary)).toBe(true)
    expect(fetchMock.mock.calls).toHaveLength(requests)
  })

  test('an address of 200 characters is in the line and in the field', async () => {
    // given a 200-character address
    const long = `${'a'.repeat(185)}@example.com`
    const state = correctWorld()
    state.anna = { ...state.anna, email: long }
    state.reset = () => mailed(long)

    // when the dialog is opened
    open()
    fireEvent.click(resetButton(await rowOf('Anna Smith')))
    await screen.findByText(noticeSentence(long))
    await waitFor(() => expect(wrongButton().disabled).toBe(false))
    fireEvent.click(wrongButton())
    await screen.findByRole('dialog', { name: en.emailCorrect.title })

    // then the line shows it whole, and so does the field, with no request sent
    expect(
      within(correctDialog()).getByText(
        en.emailCorrect.current.replace('{{email}}', long),
      ),
    ).toBeTruthy()
    expect(correctField().value).toBe(long)
    expect(correctPosts()).toHaveLength(0)
  })
})

test('[web-teacher-students/R8-S2] Save is disabled for an empty, spaces-only or unchanged value, enabled for a case change or a new address; Enter with it disabled sends nothing', async () => {
  // given the dialog
  correctWorld()
  await openCorrection()

  // when each value of the scenario is typed
  const saveEnabled = (value: string) => {
    typeAddress(value)
    return !saveButton().disabled
  }

  // then
  expect(saveEnabled('')).toBe(false)
  expect(saveEnabled('   ')).toBe(false)
  expect(saveEnabled(`  ${WRONG}  `)).toBe(false)
  expect(saveEnabled('Anna@exmple.com')).toBe(true)
  expect(saveEnabled(RIGHT)).toBe(true)

  // and Enter in the field while Save is disabled sends no request
  typeAddress(`  ${WRONG} `)
  fireEvent.submit(correctField().closest('form')!)
  await act(async () => {})
  expect(correctPosts()).toHaveLength(0)
})

describe('[web-teacher-students/R8-S3] Save sends one request and is busy', () => {
  test('run (a): Save pressed twice', async () => {
    // given the dialog and a held request
    const state = correctWorld()
    await openCorrection()
    const gate = heldCorrection(state)
    typeAddress(` ${RIGHT} `)
    saveButton().focus()

    // when Save is pressed twice
    fireEvent.click(saveButton())
    fireEvent.click(saveButton())
    await waitFor(() => expect(saveButton().disabled).toBe(true))

    // then one request with the trimmed address went, to her id
    expect(correctPosts()).toHaveLength(1)
    expect(state.bodies).toEqual([{ email: RIGHT }])
    expect(String(correctPosts()[0][0])).toBe('/api/teacher/students/10/email')
    // and Save is busy with its label, Cancel is disabled, Escape does not close it
    expect(saveButton().getAttribute('aria-busy')).toBe('true')
    expect(saveButton().textContent).toContain(en.emailCorrect.saving)
    expect(cancelButton().disabled).toBe(true)
    fireEvent(correctDialog(), new Event('cancel', { cancelable: true }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    // and focus is not on <body>, and Send again behind it is disabled
    expect(document.activeElement).not.toBe(document.body)
    expect(wrongButtonBehind().disabled).toBe(true)
    gate.release(json({ mailedTo: RIGHT }))
    await screen.findByText(noticeSentence(RIGHT))
  })

  test('run (b): Enter in the field, then Enter again', async () => {
    // given the dialog and a held request
    const state = correctWorld()
    await openCorrection()
    const gate = heldCorrection(state)

    // when Enter is pressed in the field, then again
    pressEnter(` ${RIGHT} `)
    await waitFor(() => expect(saveButton().disabled).toBe(true))
    fireEvent.submit(correctField().closest('form')!)

    // then one request went, the field is read-only and still focused
    expect(correctPosts()).toHaveLength(1)
    expect(state.bodies).toEqual([{ email: RIGHT }])
    expect(correctField().readOnly).toBe(true)
    expect(document.activeElement).toBe(correctField())
    gate.release(json({ mailedTo: RIGHT }))
    await screen.findByText(noticeSentence(RIGHT))
  })
})

describe('[web-teacher-students/R8-S4] A mailed answer shows the notice for the new address', () => {
  test('replaces the notice, updates the row at once, announces once and focuses Wrong address?', async () => {
    // given the dialog, and the reload held so the row's address can only come from the answer
    const state = correctWorld()
    const issuer = await openCorrection()
    let release!: () => void
    const reloaded = new Promise<void>((resolve) => (release = resolve))

    // when Save is pressed (the list answers only later)
    const seen = await regionSnapshots(async () => {
      state.listGate = reloaded
      pressSave()
      await screen.findByText(noticeSentence(RIGHT))
    })

    // then the dialog is gone, the old address is nowhere, not in the storage either
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(noticeSentence(WRONG))).toBeNull()
    expect(document.body.textContent).not.toContain(WRONG)
    expect(
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    ).not.toContain(WRONG)
    // and her row shows the new address while the list is still loading, and after it loads
    expect(within(studentRow('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    state.listGate = undefined
    release()
    await waitFor(() => expect(calls(LIST)).toHaveLength(3))
    await act(async () => {})
    expect(within(studentRow('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    // and the region says it once
    expect(statusTexts()).toEqual([announcement(RIGHT)])
    const texts = seen
      .map((snapshot) => snapshot.join('|'))
      .filter((text, index, all) => text !== all[index - 1])
    expect(texts.filter((text) => text === announcement(RIGHT))).toHaveLength(1)
    // and focus is on the new notice's Wrong address?, never on <body>
    await waitForFocus(wrongButton)
    // and Close of the new notice restores focus to the control that issued the old one
    fireEvent.click(closeButton())
    await waitForFocus(issuer)
  })

  test('Close restores focus to Add student when the issuer is gone', async () => {
    // given the correction done for a notice that came from Add student
    mailedAddWorld()
    open()
    await addZoe()
    fireEvent.click(wrongButton())
    await screen.findByRole('dialog', { name: en.emailCorrect.title })
    typeAddress('zoe2@example.com')
    saveButton().focus()
    fetchMock.mockImplementation(
      (url: string, init?: RequestInit) =>
        Promise.resolve(
          String(url).endsWith('/email')
            ? json({ mailedTo: 'zoe2@example.com' })
            : String(url).includes('/me')
              ? json(teacherUser)
              : String(url).includes('waiting')
                ? json({ total: 0, students: [] })
                : jsonPage([
                    student(),
                    student({
                      id: '30',
                      name: 'Zoe Young',
                      email: 'zoe2@example.com',
                    }),
                  ]),
        ) ?? init,
    )
    fireEvent.click(saveButton())
    await screen.findByText(noticeSentence('zoe2@example.com'))

    // when Close is pressed
    fireEvent.click(closeButton())

    // then focus goes to Add student
    await waitForFocus(await addButton())
  })

  test('the focus is spent once: a later reload does not take it again', async () => {
    // given the correction done, focus on Wrong address?
    correctWorld()
    await openCorrection()
    pressSave()
    await screen.findByText(noticeSentence(RIGHT))
    await waitForFocus(wrongButton)

    // when the teacher moves on to Add student and another reload runs
    const add = await addButton()
    add.focus()
    fireEvent.click(
      resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
    )
    await screen.findByText(noticeSentence('boris@example.com'))
    await waitFor(() => expect(calls(LIST)).toHaveLength(4))
    await act(async () => {})

    // then nothing takes focus from Add student
    expect(document.activeElement).toBe(add)
  })

  test('focus the teacher moved before the button is enabled is not taken', async () => {
    // given the dialog, and a watcher that moves focus to Join link the moment the new notice
    // appears (its Wrong address? is still disabled: the request is ending)
    correctWorld()
    await openCorrection()
    const join = screen.getByRole<HTMLButtonElement>('button', {
      name: en.students.joinLink.open,
    })
    const watcher = new MutationObserver(() => {
      if (
        screen.queryByText(noticeSentence(RIGHT)) &&
        join !== document.activeElement
      ) {
        watcher.disconnect()
        join.focus()
      }
    })
    watcher.observe(document.body, { childList: true, subtree: true })

    // when Save is pressed and the answer lands
    pressSave()
    await screen.findByText(noticeSentence(RIGHT))
    await waitFor(() => expect(wrongButton().disabled).toBe(false))
    await act(async () => {})
    watcher.disconnect()

    // then focus stays on Join link
    expect(document.activeElement).toBe(join)
  })

  test('with the old opener gone when the answer arrives, focus is still on the new button', async () => {
    // given the dialog, the request held, and the opener removed from the page
    const state = correctWorld()
    await openCorrection()
    const gate = heldCorrection(state)
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))
    wrongButtonBehind().remove()

    // when the answer arrives
    gate.release(json({ mailedTo: RIGHT }))
    await screen.findByText(noticeSentence(RIGHT))

    // then the new notice's button has focus, not <body>
    await waitForFocus(wrongButton)
  })

  test('a dialog for another notice starts fresh (one box, one dialog)', async () => {
    // given Anna's dialog with a value typed, cancelled
    correctWorld()
    await openCorrection()
    typeAddress('typed@example.com')
    fireEvent.click(cancelButton())
    await dialogGone()

    // when Boris's notice replaces hers and his dialog is opened
    fireEvent.click(
      resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
    )
    await screen.findByText(noticeSentence('boris@example.com'))
    await waitFor(() => expect(wrongButton().disabled).toBe(false))
    fireEvent.click(wrongButton())
    await screen.findByRole('dialog', { name: en.emailCorrect.title })

    // then it holds his address, not what was typed for her, with Save disabled
    expect(correctField().value).toBe('boris@example.com')
    expect(saveButton().disabled).toBe(true)
  })
})

describe('[web-teacher-students/R8-S5] A link answer shows the link box', () => {
  test.each([
    ['a link', () => json({ setPasswordLink: ANNA_SET_LINK })],
    [
      'a link and mailedTo',
      () => json({ setPasswordLink: ANNA_SET_LINK, mailedTo: RIGHT }),
    ],
  ] as const)('%s', async (_name, answer) => {
    // given the dialog
    const state = correctWorld()
    await openCorrection()
    state.correct = (email) => {
      state.anna = { ...state.anna, email }
      return answer()
    }

    // when Save is pressed
    pressSave()

    // then the link box replaces the notice, with its note and Copy; the link field has focus
    const input = await screen.findByDisplayValue(ANNA_SET_LINK)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(noticeSentence(WRONG))).toBeNull()
    expect(screen.queryByText(noticeSentence(RIGHT))).toBeNull()
    expect(screen.getByText(en.issuedLink.note)).toBeTruthy()
    expect(
      screen.getByRole('button', { name: en.issuedLink.copy }),
    ).toBeTruthy()
    await waitForFocus(input)
    // and her row shows the new address, and the status region is cleared
    await waitFor(() => expect(calls(LIST)).toHaveLength(3))
    await act(async () => {})
    expect(within(studentRow('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    expect(statusTexts()).toEqual([])
    // and a later reload does not take the focus again
    const add = await addButton()
    add.focus()
    fireEvent.click(
      resetButton(within(studentRow('Boris Ivanov')), 'Boris Ivanov'),
    )
    await waitFor(() => expect(calls(LIST)).toHaveLength(4))
    await act(async () => {})
    expect(document.activeElement).not.toBe(input)
  })

  test('with the old opener gone when the answer arrives, the link field has focus', async () => {
    // given the dialog, the request held, and the opener removed
    const state = correctWorld()
    await openCorrection()
    const gate = heldCorrection(state)
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))
    wrongButtonBehind().remove()

    // when the answer arrives
    gate.release(json({ setPasswordLink: ANNA_SET_LINK }))

    // then the link field has focus
    await waitForFocus(await screen.findByDisplayValue(ANNA_SET_LINK))
  })
})

test('[web-teacher-students/R8-S6] An address that is taken is a field error', async () => {
  // given the dialog and a 409 EMAIL_TAKEN at the field
  const state = correctWorld()
  await openCorrection()
  state.correct = () => fieldProblem(409, 'EMAIL_TAKEN')
  const loads = calls(LIST).length

  // when Save is pressed
  pressSave('bob@example.com')

  // then the message is below the field, which is invalid and described by it, with no banner
  const message = await within(correctDialog()).findByText(
    en.errors.EMAIL_TAKEN,
  )
  expect(correctField().value).toBe('bob@example.com')
  expect(correctField().getAttribute('aria-invalid')).toBe('true')
  expect(correctField().getAttribute('aria-describedby')).toContain(message.id)
  expect(screen.queryByRole('alert')).toBeNull()
  // and focus is on the field, the old notice is behind, Save is enabled, no list request went
  await waitForFocus(correctField)
  expect(screen.getByText(noticeSentence(WRONG), { exact: true })).toBeTruthy()
  expect(saveButton().disabled).toBe(false)
  await act(async () => {})
  expect(calls(LIST)).toHaveLength(loads)

  // and typing clears the field error
  typeAddress('bobby@example.com')
  expect(screen.queryByText(en.errors.EMAIL_TAKEN)).toBeNull()
})

describe.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R8-S7] A broken value or an undeliverable address is a field error (%s)',
  (code, copy) => {
    test.each([
      ['REQUIRED', () => fieldProblem(400, 'REQUIRED'), 'fieldErrors'],
      ['TOO_LONG', () => fieldProblem(400, 'TOO_LONG'), 'fieldErrors'],
      [
        'INVALID_FORMAT',
        () => fieldProblem(400, 'INVALID_FORMAT'),
        'fieldErrors',
      ],
      ['INVALID_TYPE', () => fieldProblem(400, 'INVALID_TYPE'), 'fieldErrors'],
      [
        'EMAIL_NOT_DELIVERABLE',
        () => problem(422, 'EMAIL_NOT_DELIVERABLE'),
        'errors',
      ],
    ] as const)('%s', async (key, answer, group) => {
      // given the dialog and the answer of this run
      await i18next.changeLanguage(code)
      const state = correctWorld()
      open()
      await screen.findByText('Anna Smith', { exact: true })
      fireEvent.click(
        within(studentRow('Anna Smith')).getByRole('button', {
          name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
        }),
      )
      await screen.findByText(/^(A link is on its way|Ссылка отправляется)/)
      await waitFor(() => expect(calls(LIST)).toHaveLength(2))
      await waitFor(() => expect(wrongButton(copy).disabled).toBe(false))
      fireEvent.click(wrongButton(copy))
      await screen.findByRole('dialog', { name: copy.emailCorrect.title })
      state.correct = answer
      const loads = calls(LIST).length

      // when Save is pressed
      fireEvent.change(correctField(copy), { target: { value: 'bad' } })
      saveButton(copy).focus()
      fireEvent.click(saveButton(copy))

      // then the message of that code is below the field and the typed value is kept
      const text = (copy[group] as Record<string, string>)[key]
      await within(correctDialog(copy)).findByText(text)
      expect(correctField(copy).value).toBe('bad')
      // and focus is on the field, no banner, no list request
      await waitForFocus(() => correctField(copy))
      expect(screen.queryByRole('alert')).toBeNull()
      await act(async () => {})
      expect(calls(LIST)).toHaveLength(loads)
    })
  },
)

test('[web-teacher-students/R8-S7] A 400 with no field error is the banner of R8-S10', async () => {
  // given the dialog and a 400 MALFORMED_REQUEST
  const state = correctWorld()
  await openCorrection()
  state.correct = () => problem(400, 'MALFORMED_REQUEST')

  // when Save is pressed
  pressSave()

  // then a banner shows, not a field error
  const alert = await within(correctDialog()).findByRole('alert')
  expect(alert.textContent).toBe(en.errors.MALFORMED_REQUEST)
  expect(correctField().getAttribute('aria-invalid')).toBeNull()
})

describe.each([
  ['EMAIL_LOCKED', en.emailCorrect.errors.locked],
  ['TARGET_ACCOUNT_DEACTIVATED', en.emailCorrect.errors.deactivated],
] as const)('[web-teacher-students/R8-S8] %s is a banner', (code, text) => {
  test.each([
    ['Enter in the field', 'enter'],
    ['pressing Save', 'save'],
  ] as const)('sent by %s', async (_how, how) => {
    // given the dialog and the 409
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(409, code)
    const loads = calls(LIST).length

    // when it is sent
    if (how === 'enter') pressEnter()
    else pressSave()

    // then the banner is above the buttons, with no field error, the value is kept
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(correctField().getAttribute('aria-invalid')).toBeNull()
    expect(correctField().value).toBe(RIGHT)
    // and Save and Cancel are enabled, the list loads again
    expect(saveButton().disabled).toBe(false)
    expect(cancelButton().disabled).toBe(false)
    await waitFor(() => expect(calls(LIST)).toHaveLength(loads + 1))
    // and focus is on the control that sent it, never <body>
    await waitForFocus(how === 'enter' ? correctField : saveButton)
  })

  test('a Save press where the browser gave the click no focus still ends on Save', async () => {
    // given the dialog and the 409, with focus left on <body> by the click
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(409, code)

    // when Save is pressed with no focus on it
    typeAddress(RIGHT)
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.click(saveButton())

    // then the banner shows and focus is on Save, not <body>
    await within(correctDialog()).findByRole('alert')
    await waitForFocus(saveButton)
  })

  test('a control the teacher moved focus to keeps it, and Cancel leaves the notice as it was', async () => {
    // given the dialog and a held 409
    const state = correctWorld()
    await openCorrection()
    const gate = held()
    state.correct = gate.handler as CorrectAnswer
    pressSave()
    await waitFor(() => expect(saveButton().disabled).toBe(true))

    // when the teacher moves focus to the field while it runs, then it answers
    correctField().focus()
    gate.release(problem(409, code))
    await within(correctDialog()).findByRole('alert')

    // then focus is not taken back from where it was moved
    expect(document.activeElement).toBe(correctField())

    // and after Cancel the notice is unchanged
    fireEvent.click(cancelButton())
    await dialogGone()
    expect(screen.getByText(noticeSentence(WRONG))).toBeTruthy()
  })
})

test('[web-teacher-students/R8-S8] After a deactivated answer and Cancel, Send again answers as R6-S13 does', async () => {
  // given the 409 TARGET_ACCOUNT_DEACTIVATED, then Cancel
  const state = correctWorld()
  await openCorrection()
  state.correct = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  pressSave()
  await within(correctDialog()).findByRole('alert')
  fireEvent.click(cancelButton())
  await dialogGone()
  state.reset = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')

  // when Send again is pressed
  fireEvent.click(sendAgainButton())

  // then only Close is left with the alert
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.errors.TARGET_ACCOUNT_DEACTIVATED)
  expect(buttonNames(noticeBox())).toEqual([en.mailedLink.close])
})

describe('[web-teacher-students/R8-S9] A rate-limited correction', () => {
  test.each([
    ['the address throttle, Enter in the field', 'enter'],
    ["the teacher's mail budget, pressing Save", 'save'],
  ] as const)('%s', async (_name, how) => {
    // given the dialog and a 429
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(429, 'RATE_LIMITED')
    const loads = calls(LIST).length

    // when it is sent
    if (how === 'enter') pressEnter()
    else pressSave()

    // then the banner has no retry button, Save is enabled and the value is kept
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(en.errors.RATE_LIMITED)
    expect(
      within(correctDialog()).queryByRole('button', { name: en.ui.tryAgain }),
    ).toBeNull()
    expect(saveButton().disabled).toBe(false)
    expect(correctField().value).toBe(RIGHT)
    // and no list request went, and focus is where it was
    await act(async () => {})
    expect(calls(LIST)).toHaveLength(loads)
    await waitForFocus(how === 'enter' ? correctField : saveButton)
  })
})

describe('[web-teacher-students/R8-S10] Any other failure is a banner', () => {
  test.each([
    [
      '403 FORBIDDEN',
      () => problem(403, 'FORBIDDEN'),
      en.errors.FORBIDDEN,
      false,
    ],
    [
      '403 CSRF_INVALID',
      () => problem(403, 'CSRF_INVALID'),
      en.errors.CSRF_INVALID,
      false,
    ],
    [
      '500 INTERNAL_ERROR',
      () => problem(500, 'INTERNAL_ERROR'),
      en.errors.INTERNAL_ERROR,
      true,
    ],
    [
      'a 400 with no field error',
      () => problem(400, 'VALIDATION_FAILED'),
      en.errors.VALIDATION_FAILED,
      true,
    ],
    [
      'a 200 with an empty mailedTo',
      () => json({ mailedTo: '' }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 with a numeric mailedTo',
      () => json({ mailedTo: 7 }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 with a null mailedTo',
      () => json({ mailedTo: null }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 with an object mailedTo',
      () => json({ mailedTo: {} }),
      en.errors.generic,
      true,
    ],
    [
      'a 200 that is not JSON',
      () => new Response('<html>', { status: 200 }),
      en.errors.generic,
      true,
    ],
    [
      'a network failure',
      () => networkFailure() as never,
      en.errors.generic,
      true,
    ],
  ] as const)('%s', async (_name, answer, text, reloads) => {
    // given the dialog and the answer of this run
    const state = correctWorld()
    await openCorrection()
    state.correct = answer
    const loads = calls(LIST).length

    // when Save is pressed
    pressSave()

    // then the banner shows the message and the dialog keeps the value, Save enabled
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(text)
    expect(correctField().value).toBe(RIGHT)
    expect(saveButton().disabled).toBe(false)
    // and the notice is not replaced, the list loads again except after a 403
    expect(
      screen.getByText(noticeSentence(WRONG), { exact: true }),
    ).toBeTruthy()
    await act(async () => {})
    if (reloads)
      await waitFor(() => expect(calls(LIST)).toHaveLength(loads + 1))
    else expect(calls(LIST)).toHaveLength(loads)
    // and focus is on Save, never <body>
    await waitForFocus(saveButton)
  })

  test('after a network failure with Enter in the field, focus is on the field', async () => {
    // given the dialog and a failure
    const state = correctWorld()
    await openCorrection()
    state.correct = () => networkFailure() as never

    // when Enter sends it
    pressEnter()

    // then the banner shows and the field has focus
    await within(correctDialog()).findByRole('alert')
    await waitForFocus(correctField)
  })

  test('a network failure after the account changed shows the old address in the notice and the new one in the row', async () => {
    // given the backend stored the address but the answer never came
    const state = correctWorld()
    await openCorrection()
    const loads = calls(LIST).length
    state.correct = (email) => {
      state.anna = { ...state.anna, email }
      return networkFailure() as never
    }

    // when Save is pressed
    pressSave()

    // then the generic banner shows, the dialog and the notice still show the old address
    const alert = await within(correctDialog()).findByRole('alert')
    expect(alert.textContent).toBe(en.errors.generic)
    expect(
      within(correctDialog()).getByText(
        en.emailCorrect.current.replace('{{email}}', WRONG),
      ),
    ).toBeTruthy()
    expect(
      screen.getByText(noticeSentence(WRONG), { exact: true }),
    ).toBeTruthy()
    // and the row shows what the reload returned
    await waitFor(() => expect(calls(LIST)).toHaveLength(loads + 1))
    expect(within(studentRow('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    await waitForFocus(saveButton)
  })
})

describe('[web-teacher-students/R8-S11] The student is gone', () => {
  test('closes the dialog and the notice, says so, loads the list again, focus on the next Remove', async () => {
    // given the dialog and a 404, with a value typed, and Anna gone from the list
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(404, 'NOT_FOUND')
    state.gone.add('10')
    const loads = calls(LIST).length

    // when Save is pressed
    pressSave('gone@example.com')

    // then the dialog and the notice are gone, her row left, and the message is shown
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.students.remove.alreadyRemoved)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(noticeSentence(WRONG))).toBeNull()
    expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull()
    // and the list loads again, once
    await waitFor(() => expect(calls(LIST)).toHaveLength(loads + 1))
    await act(async () => {})
    expect(calls(LIST)).toHaveLength(loads + 1)
    // and focus follows R5-S5: the next row's Remove, never <body>
    await waitForFocus(() => removeButton('Boris Ivanov'))
    // and the typed address is on the page nowhere
    expect(document.body.textContent).not.toContain('gone@example.com')
  })

  test('with no row after hers, focus goes to the previous Remove, else Add student', async () => {
    // given Anna alone in the list with Boris and Carol gone
    const state = correctWorld()
    state.gone.add('11')
    state.gone.add('12')
    await openCorrection()
    state.correct = () => problem(404, 'NOT_FOUND')
    state.gone.add('10')

    // when Save is pressed
    pressSave()

    // then focus is on Add student
    await screen.findByText(en.students.remove.alreadyRemoved)
    await waitForFocus(await addButton())
  })

  test('with her row not listed, focus goes to Add student and the message shows', async () => {
    // given the dialog, and a reload after a failed Save that dropped her row
    const state = correctWorld()
    await openCorrection()
    state.correct = () => problem(500, 'INTERNAL_ERROR')
    state.gone.add('10')
    const loads = calls(LIST).length
    pressSave()
    await waitFor(() => expect(calls(LIST)).toHaveLength(loads + 1))
    await waitFor(() =>
      expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull(),
    )
    state.correct = () => problem(404, 'NOT_FOUND')

    // when Save is pressed and the answer is 404
    pressSave()

    // then the message is shown, the dialog and the notice are gone
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.students.remove.alreadyRemoved)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(noticeSentence(WRONG))).toBeNull()
    // and focus is on Add student, not on the first row's Remove
    await waitForFocus(await addButton())
  })
})

describe('[web-teacher-students/R8-S12] Cancel and Escape close the dialog', () => {
  test.each([
    ['Cancel', 'cancel'],
    ['Escape', 'escape'],
  ] as const)('%s', async (_name, how) => {
    // given the dialog with a value typed
    correctWorld()
    await openCorrection()
    typeAddress('typed@example.com')
    const requests = fetchMock.mock.calls.length

    // when it is closed
    if (how === 'cancel') fireEvent.click(cancelButton())
    else fireEvent(correctDialog(), new Event('cancel', { cancelable: true }))

    // then it is gone, no request went, the notice is unchanged, the value is gone
    await dialogGone()
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.getByText(noticeSentence(WRONG))).toBeTruthy()
    expect(document.body.textContent).not.toContain('typed@example.com')
    // and focus is back on Wrong address?
    await waitForFocus(wrongButton)
  })

  test('with Wrong address? gone when it closes, focus goes to Add student', async () => {
    // given the dialog
    correctWorld()
    await openCorrection()

    // when the opener leaves the page and Escape is pressed
    wrongButtonBehind().remove()
    fireEvent(correctDialog(), new Event('cancel', { cancelable: true }))

    // then focus is on Add student
    await waitForFocus(await addButton())
  })
})

test.each([
  ['en', en],
  ['ru', ru],
] as const)(
  '[web-teacher-students/R8-S14] The texts exist in both languages and the dialog shows them (%s)',
  async (code, copy) => {
    // given the language
    await i18next.changeLanguage(code)
    correctWorld()
    open()
    fireEvent.click(
      (await rowOf('Anna Smith')).getByRole('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      }),
    )
    await screen.findByText(/^(A link is on its way|Ссылка отправляется)/)
    await waitFor(() => expect(wrongButton(copy).disabled).toBe(false))

    // when the dialog is shown
    fireEvent.click(wrongButton(copy))
    const dialog = await screen.findByRole('dialog', {
      name: copy.emailCorrect.title,
    })

    // then its strings come from the keys of this language, which both languages have
    expect(Object.keys(en.emailCorrect).sort()).toEqual(
      Object.keys(ru.emailCorrect).sort(),
    )
    expect(Object.keys(en.emailCorrect.errors).sort()).toEqual(
      Object.keys(ru.emailCorrect.errors).sort(),
    )
    expect(within(dialog).getByText(copy.emailCorrect.title)).toBeTruthy()
    expect(within(dialog).getByLabelText(copy.emailCorrect.field)).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: copy.emailCorrect.cancel }),
    ).toBeTruthy()
    expect(
      within(dialog).getByRole('button', { name: copy.emailCorrect.save }),
    ).toBeTruthy()
    // and the ru texts are formal, with no «пожалуйста» (the non-breaking spaces are checked
    // by copyRules.test.ts)
    const all = JSON.stringify(ru.emailCorrect)
    expect(all.toLowerCase()).not.toContain('пожалуйста')
  },
)

// ---- A student who has not used the invite (R1-S11 to S13, R3-S9 to S14, R8-S15 to S23) ----

const CLOCK_FACE = 'M10 6v4l2.5 2'
const PENCIL_PATH = 'M4 16l1-4 8-8 3 3-8 8zM11 6l3 3'
const LINK_PATH =
  'M8.5 11.5l3-3M9 6.5l1.5-1.5a3 3 0 0 1 4.2 4.2l-1.5 1.5M11 13.5l-1.5 1.5a3 3 0 0 1-4.2-4.2l1.5-1.5'
const BOTH_COPIES = [
  ['en', en],
  ['ru', ru],
] as const

type Copy = typeof en | typeof ru

const invitedAnna = () => student({ hasPassword: false })
const invitedBoris = () =>
  student({
    id: '11',
    name: 'Boris Ivanov',
    email: 'boris@example.com',
    hasPassword: false,
  })

// The list is `world.list`, answered by `world.answer` (a test holds or fails it there).
function inviteWorld(
  students: ReturnType<typeof student>[],
  extra: Record<string, Handler> = {},
) {
  const world = {
    list: students,
    answer: (): Response | Promise<Response> => jsonPage(world.list),
  }
  backend({ [LIST]: () => world.answer(), ...extra })
  return world
}

const CHANGE = (id = '10') => `POST teacher/students/${id}/email`

const named = (text: string, name: string) => text.replace('{{name}}', name)
const rowButton = (text: string, name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name: named(text, name) })
const invite = (name = 'Anna Smith', copy: Copy = en) =>
  rowButton(copy.students.resendInvite.aria, name)
const change = (name = 'Anna Smith', copy: Copy = en) =>
  rowButton(copy.students.changeEmail.aria, name)
const resetLink = (name = 'Anna Smith') =>
  rowButton(en.students.resetLink.aria, name)
const noChange = (name = 'Anna Smith', copy: Copy = en) =>
  expect(
    screen.queryByRole('button', {
      name: named(copy.students.changeEmail.aria, name),
      hidden: true,
    }),
  ).toBeNull()
const badge = (name: string, copy: Copy = en) =>
  within(studentRow(name).cells[0]).queryByText(copy.students.inviteNotUsed)

// The layout of an invited list (D4, D14): jsdom measures nothing, so only the class.
const actionsBelow = () =>
  screen
    .getByRole('table', { name: i18next.t('students.table') })
    .classList.contains(tableStyles.actionsBelow)

async function listed(name = 'Anna Smith') {
  await screen.findByText(name, { exact: true })
}

// Presses a row's "Change email" as a browser that focuses clicks does.
async function openFromRow(name = 'Anna Smith', copy: Copy = en) {
  await listed(name)
  const opener = change(name, copy)
  opener.focus()
  fireEvent.click(opener)
  await screen.findByRole('dialog', { name: copy.emailCorrect.title })
  return opener
}

const escape = () =>
  fireEvent(correctDialog(), new Event('cancel', { cancelable: true }))

// The list answer that a test holds, and then releases with the list of that moment.
function holdList(world: ReturnType<typeof inviteWorld>) {
  const gate = held()
  world.answer = gate.handler
  return (response: Response = jsonPage(world.list)) => gate.release(response)
}

test.each(BOTH_COPIES)(
  '[web-teacher-students/R1-S11] Only a student without a password has the badge (%s)',
  async (code, copy) => {
    // given one student of each value
    await i18next.changeLanguage(code)
    const others = [
      ['11', 'Boris Ivanov', true],
      ['12', 'Carol White', undefined],
      ['13', 'Dan Brown', 'false'],
      ['14', 'Eve Green', 0],
      ['15', 'Fay Stone', null],
    ] as const
    inviteWorld([
      invitedAnna(),
      ...others.map(([id, name, hasPassword]) =>
        student({ id, name, hasPassword }),
      ),
    ])

    // when the page is shown
    open()
    await listed()

    // then Anna alone has the neutral badge with the clock, after her name
    const mark = badge('Anna Smith', copy)!.closest(`.${badgeStyles.badge}`)!
    expect(mark.classList.contains(badgeStyles.neutral)).toBe(true)
    const icon = mark.querySelector('svg')!
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.querySelector('path')?.getAttribute('d')).toBe(CLOCK_FACE)
    expect(
      screen
        .getByText('Anna Smith', { exact: true })
        .compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.getAllByText(copy.students.inviteNotUsed)).toHaveLength(1)
    expect(actionsBelow()).toBe(true)
    // and the columns are those of R1-S1
    expect(
      screen.getAllByRole('columnheader').map((header) => header.textContent),
    ).toEqual([
      copy.students.columns.name,
      copy.students.columns.nativeLanguage,
      copy.students.columns.timeZone,
      copy.students.columns.actions,
    ])
    // and every other row is as before, with no load error
    for (const [, name] of others) {
      expect(badge(name, copy)).toBeNull()
      expect(rowButton(copy.students.resetLink.aria, name)).toBeTruthy()
      noChange(name, copy)
    }
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-teacher-students/R1-S11] With no student without a password no row has the badge', async () => {
  // given
  inviteWorld([student({ hasPassword: true })])

  // when
  open()
  await listed()

  // then
  expect(screen.queryByText(en.students.inviteNotUsed)).toBeNull()
  noChange()
  expect(actionsBelow()).toBe(false)
})

test('[web-teacher-students/R1-S12] A just-added student gets the badge when the list reload lands', async () => {
  // given an add answered with a link, and the list that follows held
  const world = inviteWorld([student({ hasPassword: true })], {
    [LANGUAGES]: () => languages(),
    [ADD]: () => json({ id: '30', setPasswordLink: ZOE_LINK }, 201),
  })
  open()
  await listed()
  const release = holdList(world)
  await fillForm()
  fireEvent.click(submitButton())
  await dialogGone()
  await screen.findByDisplayValue(ZOE_LINK)

  // then while it is held there is no row and no badge
  expect(screen.queryByText('Zoe Young', { exact: true })).toBeNull()
  expect(screen.queryByText(en.students.inviteNotUsed)).toBeNull()

  // when the list answers
  world.list = [
    ...world.list,
    student({ id: '30', name: 'Zoe Young', hasPassword: false }),
  ]
  release()

  // then her row is first, with "Just added" and then "Invite not used" after her name
  await listed('Zoe Young')
  const nameCell = tableRows()[0].cells[0]
  expect(nameCell.textContent).toContain(
    `Zoe Young${en.students.justAdded}${en.students.inviteNotUsed}`,
  )
})

test('[web-teacher-students/R1-S13] A failed reload keeps the badge', async () => {
  // given Anna without a password, and a list request that fails after her invite
  const world = inviteWorld([invitedAnna()], {
    [RESET]: () => json({ link: ANNA_LINK }, 201),
  })
  open()
  await listed()
  world.answer = () => problem(500, 'INTERNAL_ERROR')

  // when
  fireEvent.click(invite())

  // then
  await screen.findByText(en.students.loadFailed)
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(badge('Anna Smith')).not.toBeNull()
  expect(invite()).toBeTruthy()
  expect(change()).toBeTruthy()
})

test.each(BOTH_COPIES)(
  '[web-teacher-students/R3-S9] A student without a password has the invite actions (%s)',
  async (code, copy) => {
    // given
    await i18next.changeLanguage(code)
    inviteWorld([
      invitedAnna(),
      student({ id: '11', name: 'Boris Ivanov', hasPassword: true }),
    ])

    // when
    open()
    await listed()

    // then Anna's row has the actions in this order
    const row = within(studentRow('Anna Smith'))
    const actions = studentRow('Anna Smith').cells[3]
    expect(
      Array.from(actions.querySelectorAll('a, button'), (item) =>
        item.getAttribute('aria-label'),
      ),
    ).toEqual([
      named(copy.students.dictionary.aria, 'Anna Smith'),
      named(copy.students.resendInvite.aria, 'Anna Smith'),
      named(copy.students.changeEmail.aria, 'Anna Smith'),
      named(copy.students.remove.actionFor, 'Anna Smith'),
    ])
    for (const [button, text, path] of [
      [invite('Anna Smith', copy), copy.students.resendInvite.label, LINK_PATH],
      [
        change('Anna Smith', copy),
        copy.students.changeEmail.label,
        PENCIL_PATH,
      ],
    ] as const) {
      expect(button.textContent).toBe(text)
      expect(button.querySelector('path')?.getAttribute('d')).toBe(path)
      expect(button.classList.contains(buttonStyles.quiet)).toBe(true)
      expect(button.classList.contains(buttonStyles.rowAction)).toBe(true)
    }
    expect(
      row.queryByRole('button', {
        name: named(copy.students.resetLink.aria, 'Anna Smith'),
      }),
    ).toBeNull()
    // and Boris's row is as before
    expect(rowButton(copy.students.resetLink.aria, 'Boris Ivanov')).toBeTruthy()
    noChange('Boris Ivanov', copy)
    // and the new strings are in both languages
    for (const texts of [en.students, ru.students]) {
      expect(texts.inviteNotUsed).toBeTruthy()
      expect(Object.keys(texts.resendInvite)).toEqual(['label', 'aria'])
      expect(Object.keys(texts.changeEmail)).toEqual(['label', 'aria'])
    }
  },
)

test('[web-teacher-students/R3-S10] Send invite again sends the same request and shows the link', async () => {
  // given the reset-link answer held
  const gate = held()
  inviteWorld([invitedAnna(), invitedBoris()], { [RESET]: gate.handler })
  open()
  await listed()
  const button = invite()
  button.focus()

  // when pressed twice
  fireEvent.click(button)
  await waitFor(() => expect(button.disabled).toBe(true))
  fireEvent.click(button)

  // then it is busy and every row button is disabled
  expect(button.textContent).toContain(en.students.resetLink.busy)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(rowButtons().length).toBeGreaterThan(5)
  expect(rowButtons().every((item) => item.disabled)).toBe(true)
  expect(change().disabled).toBe(true)

  // and one request shows the link after her row, with focus kept, and the list loads again
  gate.release(json({ link: ANNA_LINK }, 201))
  await screen.findByDisplayValue(ANNA_LINK)
  expect(calls(RESET)).toHaveLength(1)
  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  await act(async () => {})
  followAfter(studentRow('Anna Smith')).getByDisplayValue(ANNA_LINK)
  expect(document.activeElement).toBe(button)
  expect(badge('Anna Smith')).not.toBeNull()
  expect(invite()).toBe(button)
  expect(change()).toBeTruthy()
  const close = screen.getByRole('button', { name: en.issuedLink.close })
  close.focus()
  fireEvent.click(close)
  expect(document.activeElement).toBe(button)
})

test('[web-teacher-students/R3-S11] In mail mode Send invite again shows the notice', async () => {
  // given
  inviteWorld([invitedAnna()], {
    [RESET]: () => mailed('anna@example.com'),
  })
  open()
  await listed()
  const button = invite()
  button.focus()

  // when
  fireEvent.click(button)

  // then the notice is after her row, with no link box, and focus stays
  await screen.findByText(noticeSentence('anna@example.com'))
  expect(noticeBox().getByText(noticeSentence('anna@example.com'))).toBeTruthy()
  expect(screen.queryByText(en.issuedLink.note)).toBeNull()
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(document.activeElement).toBe(button)
  closeButton().focus()
  fireEvent.click(closeButton())
  expect(document.activeElement).toBe(button)
})

// The focusable elements of the page in tab (document) order.
const tabStops = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      'a[href], input, button:not(:disabled)',
    ),
  )
const stopNames = (from: HTMLElement, count: number) => {
  const stops = tabStops()
  const start = stops.indexOf(from)
  return stops
    .slice(start, start + count)
    .map((item) => item.getAttribute('aria-label') ?? item.textContent)
}

test('[web-teacher-students/R3-S12] Tab order of an invited row', async () => {
  // given Anna with homework waiting and her link box shown
  inviteWorld([invitedAnna(), invitedBoris()], {
    [RESET]: () => json({ link: ANNA_LINK }, 201),
    'GET teacher/homework/waiting': () =>
      json({
        total: 1,
        students: [
          {
            studentId: '10',
            count: 1,
            courses: [{ courseId: '1', courseTitle: 'English B1', count: 1 }],
          },
        ],
      }),
  })
  open()
  await listed()
  await waitFor(() =>
    expect(studentRow('Anna Smith').cells[0].querySelector('a')).not.toBeNull(),
  )
  fireEvent.click(invite())
  await screen.findByDisplayValue(ANNA_LINK)
  await waitFor(() => expect(invite().disabled).toBe(false))

  // then her row's stops come in this order
  const homework = studentRow('Anna Smith').cells[0].querySelector('a')!
  const field = screen.getByDisplayValue(ANNA_LINK)
  const stops = tabStops()
  expect(
    stops.slice(
      stops.indexOf(homework),
      stops.indexOf(screen.getByRole('button', { name: en.issuedLink.copy })) +
        1,
    ),
  ).toEqual([
    homework,
    screen.getByRole('link', {
      name: named(en.students.dictionary.aria, 'Anna Smith'),
    }),
    invite(),
    change(),
    removeButton('Anna Smith'),
    field,
    screen.getByRole('button', { name: en.issuedLink.copy }),
  ])
})

test('[web-teacher-students/R3-S12] After the search field the first stop from Add student is the just-added student', async () => {
  // given Zoe, added without a password
  const world = inviteWorld([invitedAnna()], {
    [LANGUAGES]: () => languages(),
    [ADD]: () => {
      world.list = [
        ...world.list,
        student({ id: '30', name: 'Zoe Young', hasPassword: false }),
      ]
      return json({ id: '30', mailedTo: 'zoe@example.com' }, 201)
    },
  })
  open()
  await addZoe()
  const add = await addButton()
  add.focus()

  // then
  const stops = tabStops()
  expect(stops[stops.indexOf(add) + 1]).toBe(
    screen.getByRole('searchbox', { name: en.students.search.label }),
  )
  expect(stopNames(add, 4)).toEqual([
    en.students.add,
    '',
    named(en.students.dictionary.aria, 'Zoe Young'),
    named(en.students.resendInvite.aria, 'Zoe Young'),
  ])
})

test.each([
  ['a row link request', 'row'],
  ['Send again of the notice', 'resend'],
] as const)(
  '[web-teacher-students/R3-S13] Change email is disabled while %s runs',
  async (_name, how) => {
    // given two invited students and the notice of the first
    let next: Handler = () => mailed('anna@example.com')
    inviteWorld([invitedAnna(), invitedBoris()], { [RESET]: () => next() })
    open()
    await listed()
    fireEvent.click(invite())
    await screen.findByText(noticeSentence('anna@example.com'))
    await waitFor(() => expect(invite().disabled).toBe(false))
    const gate = held()
    next = gate.handler

    // when a request runs and each "Change email" is pressed
    fireEvent.click(how === 'row' ? invite() : sendAgainButton())
    await waitFor(() => expect(change().disabled).toBe(true))
    for (const name of ['Anna Smith', 'Boris Ivanov']) {
      const button = change(name)
      expect(button.disabled).toBe(true)
      expect(button.textContent).toBe(en.students.changeEmail.label)
      expect(button.getAttribute('aria-busy')).toBeNull()
      fireEvent.click(button)
    }

    // then no dialog opens, and after the answer they are enabled
    expect(screen.queryByRole('dialog')).toBeNull()
    gate.release(mailed('anna@example.com'))
    await waitFor(() => expect(change().disabled).toBe(false))
    expect(change('Boris Ivanov').disabled).toBe(false)
    expect(screen.queryByRole('dialog')).toBeNull()
  },
)

test.each([
  ['with focus left on the link button', false],
  ['with focus moved to Change email', true],
] as const)(
  '[web-teacher-students/R3-S14] A reload that finds a password relabels the row, %s',
  async (_name, moved) => {
    // given the link answered and the list that follows held
    const world = inviteWorld([invitedAnna()], {
      [RESET]: () => json({ link: ANNA_LINK }, 201),
    })
    open()
    await listed()
    const button = invite()
    button.focus()
    const release = holdList(world)
    fireEvent.click(button)
    await screen.findByDisplayValue(ANNA_LINK)
    await waitFor(() => expect(button.disabled).toBe(false))
    if (moved) change().focus()
    expect(actionsBelow()).toBe(true)

    // when the list answers that she has a password
    world.list = [student({ hasPassword: true })]
    release()

    // then the badge and "Change email" go, and the same button is the reset link with focus
    await waitFor(() => expect(badge('Anna Smith')).toBeNull())
    noChange()
    expect(actionsBelow()).toBe(false)
    expect(resetLink()).toBe(button)
    expect(button.textContent).toContain(en.students.resetLink.label)
    await waitForFocus(button)
  },
)

test.each(BOTH_COPIES)(
  '[web-teacher-students/R8-S15] Change email of a row opens the dialog (%s)',
  async (code, copy) => {
    // given Anna without a password and Boris's link box
    await i18next.changeLanguage(code)
    inviteWorld(
      [
        student({ email: WRONG, hasPassword: false }),
        student({ id: '11', name: 'Boris Ivanov', hasPassword: true }),
      ],
      { [RESET_BORIS]: () => json({ link: ANNA_LINK }, 201) },
    )
    open()
    await listed()
    fireEvent.click(rowButton(copy.students.resetLink.aria, 'Boris Ivanov'))
    await screen.findByDisplayValue(ANNA_LINK)
    await waitFor(() => expect(change('Anna Smith', copy).disabled).toBe(false))
    await waitFor(() => expect(calls(LIST)).toHaveLength(2))
    const requests = fetchMock.mock.calls.length

    // when
    await openFromRow('Anna Smith', copy)

    // then the dialog holds her address, nothing is sent, and the box stays behind
    expect(
      within(correctDialog(copy)).getByText(
        copy.emailCorrect.current.replace('{{email}}', WRONG),
      ),
    ).toBeTruthy()
    expect(correctField(copy).value).toBe(WRONG)
    await waitForFocus(correctField(copy))
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.getByDisplayValue(ANNA_LINK)).toBeTruthy()
  },
)

test.each([
  ['a removal message', 'removal'],
  ['the alert of a refused link request', 'refused'],
] as const)(
  '[web-teacher-students/R8-S16] Opening from a row clears %s',
  async (_name, how) => {
    // given the message
    const world = inviteWorld([invitedAnna(), invitedBoris()], {
      [RESET]: () => problem(404, 'NOT_FOUND'),
      [deleteKey('11')]: () => {
        world.list = [invitedAnna()]
        return new Response(null, { status: 204 })
      },
    })
    open()
    await listed()
    if (how === 'removal') await confirmRemove('Boris Ivanov')
    else fireEvent.click(invite())
    const message =
      how === 'removal'
        ? named(en.students.remove.done, 'Boris Ivanov')
        : en.errors.NOT_FOUND
    await screen.findByText(message)
    await waitFor(() => expect(change().disabled).toBe(false))

    // when
    await openFromRow()

    // then
    expect(screen.queryByText(message)).toBeNull()
  },
)

test.each([
  ['Cancel', 'cancel'],
  ['Escape', 'escape'],
  ['a second Escape', 'twice'],
] as const)(
  '[web-teacher-students/R8-S17] %s returns to the row',
  async (_name, how) => {
    // given the notice of another student and the dialog with a value typed
    inviteWorld([invitedAnna(), invitedBoris()], {
      [RESET_BORIS]: () => mailed('boris@example.com'),
    })
    open()
    await listed()
    fireEvent.click(invite('Boris Ivanov'))
    await screen.findByText(noticeSentence('boris@example.com'))
    await waitFor(() => expect(change().disabled).toBe(false))
    await waitFor(() => expect(calls(LIST)).toHaveLength(2))
    const opener = await openFromRow()
    typeAddress('typed@example.com')
    const requests = fetchMock.mock.calls.length

    // when
    const dialog = correctDialog() as HTMLDialogElement
    if (how === 'cancel') fireEvent.click(cancelButton())
    else if (how === 'escape') escape()
    else {
      // one act, so the dialog is still attached for the second Escape, on which
      // Chrome closes the <dialog> itself
      act(() => {
        escape()
        expect(dialog.isConnected).toBe(true)
        dialog.close()
      })
    }

    // then
    await dialogGone()
    await act(async () => {})
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(screen.getByText(noticeSentence('boris@example.com'))).toBeTruthy()
    expect(document.body.textContent).not.toContain('typed@example.com')
    expect(document.activeElement).toBe(opener)
  },
)

// The dialog opened from Anna's row while Boris's link box is shown, its request held.
async function changeFromRowHeld() {
  const gate = held()
  const world = inviteWorld(
    [student({ email: WRONG, hasPassword: false }), invitedBoris()],
    {
      [RESET_BORIS]: () => json({ link: ANNA_LINK }, 201),
      [CHANGE()]: gate.handler,
    },
  )
  open()
  await listed()
  fireEvent.click(invite('Boris Ivanov'))
  await screen.findByDisplayValue(ANNA_LINK)
  await waitFor(() => expect(change().disabled).toBe(false))
  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  const opener = await openFromRow()
  pressSave()
  await waitFor(() => expect(saveButton().disabled).toBe(true))
  const answer = (body: unknown) => {
    world.list = [student({ email: RIGHT, hasPassword: false }), invitedBoris()]
    gate.release(json(body))
  }
  return { world, opener, answer }
}

test.each([
  ['her Change email', false],
  ['Add student once it is gone', true],
] as const)(
  '[web-teacher-students/R8-S18] A mailed answer to a change from a row; Close returns to %s',
  async (_name, gone) => {
    // given
    const { world, opener, answer } = await changeFromRowHeld()
    expect(screen.getByDisplayValue(ANNA_LINK)).toBeTruthy()
    const release = holdList(world)

    // when the answer arrives
    answer({ mailedTo: RIGHT })

    // then her notice replaces Boris's box, her row shows the address at once with the badge
    await screen.findByText(noticeSentence(RIGHT))
    expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
    expect(noticeBox().getByText(noticeSentence(RIGHT))).toBeTruthy()
    expect(within(studentRow('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    expect(badge('Anna Smith')).not.toBeNull()
    expect(calls(CHANGE())).toHaveLength(1)
    expect(
      JSON.parse((calls(CHANGE())[0][1] as RequestInit).body as string),
    ).toEqual({ email: RIGHT })
    await waitFor(() => expect(calls(LIST)).toHaveLength(3))
    await waitForFocus(wrongButton)
    if (gone) {
      world.list = [student({ email: RIGHT, hasPassword: true })]
    }
    release()
    if (gone) await waitFor(() => noChange())
    await act(async () => {})

    // and Close returns focus
    closeButton().focus()
    fireEvent.click(closeButton())
    expect(document.activeElement).toBe(gone ? await addButton() : opener)
  },
)

test.each([
  ['her Change email', false],
  ['Add student once it is gone', true],
] as const)(
  '[web-teacher-students/R8-S19] A link answer to a change from a row; Close returns to %s',
  async (_name, gone) => {
    // given
    const { world, opener, answer } = await changeFromRowHeld()
    const release = holdList(world)

    // when
    answer({ setPasswordLink: ANNA_SET_LINK })

    // then the link box is after her row, its field focused, the address new
    const field = await screen.findByDisplayValue(ANNA_SET_LINK)
    followAfter(studentRow('Anna Smith')).getByDisplayValue(ANNA_SET_LINK)
    await waitForFocus(field)
    expect(within(studentRow('Anna Smith')).getByText(RIGHT)).toBeTruthy()
    if (gone) {
      world.list = [student({ email: RIGHT, hasPassword: true })]
    }
    release()
    if (gone) await waitFor(() => noChange())
    await act(async () => {})
    const close = screen.getByRole('button', { name: en.issuedLink.close })
    close.focus()
    fireEvent.click(close)
    expect(document.activeElement).toBe(gone ? await addButton() : opener)
  },
)

// The dialog from Anna's row, answered EMAIL_LOCKED with the list that follows held.
async function lockedFromRow() {
  const world = inviteWorld([invitedAnna(), invitedBoris()], {
    [CHANGE()]: () => problem(409, 'EMAIL_LOCKED'),
  })
  open()
  const opener = await openFromRow()
  const release = holdList(world)
  pressSave('new@example.com')
  await screen.findByText(en.emailCorrect.errors.locked)
  return { world, opener, release }
}

test.each([
  ['she has a password', true],
  ['she is no longer listed', false],
] as const)(
  '[web-teacher-students/R8-S20] The student set a password meanwhile: %s',
  async (_name, kept) => {
    // given the locked banner
    const { world, release } = await lockedFromRow()

    // when the reload lands while the dialog is open
    world.list = kept
      ? [student({ hasPassword: true }), invitedBoris()]
      : [invitedBoris()]
    release()
    await waitFor(() =>
      expect(
        screen.queryByRole('button', {
          name: named(en.students.changeEmail.aria, 'Anna Smith'),
          hidden: true,
        }),
      ).toBeNull(),
    )

    // then the dialog stays with its banner, and the row behind lost the badge
    expect(screen.getByText(en.emailCorrect.errors.locked)).toBeTruthy()
    if (kept) expect(badge('Anna Smith')).toBeNull()

    // and after Cancel focus is on her link button, else on Add student
    fireEvent.click(cancelButton())
    await dialogGone()
    await act(async () => {})
    expect(document.activeElement).toBe(kept ? resetLink() : await addButton())
  },
)

test.each([
  ['it moves to her link button', 'relabel'],
  ['focus the teacher moved stays', 'moved'],
  ['it moves to Add student when she is gone', 'gone'],
  ['a failed reload leaves it', 'failed'],
] as const)(
  '[web-teacher-students/R8-S21] Cancel before the reload after a locked address: %s',
  async (_name, how) => {
    // given the locked banner with the list still held
    const { world, opener, release } = await lockedFromRow()
    fireEvent.click(cancelButton())
    await dialogGone()
    expect(document.activeElement).toBe(opener)
    const other = screen.getByRole('link', {
      name: named(en.students.dictionary.aria, 'Boris Ivanov'),
    })
    if (how === 'moved') other.focus()

    // when the list answers
    world.list =
      how === 'gone'
        ? [invitedBoris()]
        : [student({ hasPassword: true }), invitedBoris()]
    if (how === 'failed') {
      release(problem(500, 'INTERNAL_ERROR'))
      await screen.findByText(en.students.loadFailed)
    } else {
      release()
      await waitFor(() => noChange())
    }
    await act(async () => {})

    // then
    const target = {
      relabel: () => resetLink(),
      moved: () => other,
      gone: () => screen.getByRole('button', { name: en.students.add }),
      failed: () => opener,
    }[how]()
    expect(document.activeElement).toBe(target)
    expect(document.activeElement).not.toBe(document.body)
  },
)

test('[web-teacher-students/R8-S22] The student is gone, from a row', async () => {
  // given the dialog from Boris's row, with Anna's link box shown
  const carolInvited = student({ id: '12', name: 'Carol White' })
  const world = inviteWorld([invitedAnna(), invitedBoris(), carolInvited], {
    [RESET]: () => json({ link: ANNA_LINK }, 201),
    [CHANGE('11')]: () => {
      world.list = [invitedAnna(), carolInvited]
      return problem(404, 'NOT_FOUND')
    },
  })
  open()
  await listed()
  fireEvent.click(invite())
  await screen.findByDisplayValue(ANNA_LINK)
  await waitFor(() => expect(change('Boris Ivanov').disabled).toBe(false))
  await openFromRow('Boris Ivanov')

  // when
  pressSave('gone@example.com')

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.students.remove.alreadyRemoved)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText('Boris Ivanov', { exact: true })).toBeNull()
  await waitForFocus(() => removeButton('Carol White'))
  expect(screen.getByDisplayValue(ANNA_LINK)).toBeTruthy()
})

test.each([
  ['a taken address', 409, 'EMAIL_TAKEN', en.errors.EMAIL_TAKEN],
  [
    'a deactivated account',
    409,
    'TARGET_ACCOUNT_DEACTIVATED',
    en.emailCorrect.errors.deactivated,
  ],
  ['a rate limit', 429, 'RATE_LIMITED', en.errors.RATE_LIMITED],
] as const)(
  '[web-teacher-students/R8-S23] Another failure from a row: %s',
  async (_name, status, code, message) => {
    // given the dialog from Anna's row
    inviteWorld([invitedAnna()], {
      [CHANGE()]: () =>
        code === 'EMAIL_TAKEN'
          ? fieldProblem(status, code)
          : problem(status, code),
    })
    open()
    const opener = await openFromRow()

    // when Save is pressed
    pressSave('new@example.com')

    // then the failure is in the dialog, the value kept, with no notice or link box
    await within(correctDialog()).findByText(message)
    expect(correctField().value).toBe('new@example.com')
    noNotice()
    expect(screen.queryByText(en.issuedLink.note)).toBeNull()

    // and Cancel returns to her "Change email"
    await waitFor(() => expect(cancelButton().disabled).toBe(false))
    fireEvent.click(cancelButton())
    await dialogGone()
    await act(async () => {})
    expect(document.activeElement).toBe(opener)
  },
)

// ---- Where a failed link request is reported (R3-S15 to S22, R6-S28) ----
const RESET_CAROL = 'POST teacher/students/12/reset-link'
const serverError = () => problem(500, 'INTERNAL_ERROR')
const notFound = () => problem(404, 'NOT_FOUND')

// A held request answered with what `answer` gives: a response or a network failure.
function heldRequest() {
  let resolve!: (response: Response | Promise<Response>) => void
  const handler = () =>
    new Promise<Response>((done) => {
      resolve = done
    })
  return { handler, answer: (answer: Handler) => resolve(answer()) }
}

// Focus on <body>, as a browser leaves it after disabling the button (jsdom keeps it there, and
// its blur() does nothing on a disabled button).
function dropFocus() {
  const elsewhere = document.createElement('button')
  document.body.append(elsewhere)
  elsewhere.focus()
  elsewhere.blur()
  elsewhere.remove()
  expect(document.activeElement).toBe(document.body)
}

// Three students; each one's reset-link answer and the list's answer can be changed.
function failWorld(extra: Record<string, Handler> = {}) {
  const world = {
    list: [anna(), boris(), carol()] as ReturnType<typeof student>[],
    answer: (): Response | Promise<Response> => jsonPage(world.list),
    anna: serverError as Handler,
    boris: serverError as Handler,
    carol: (() => json({ link: ANNA_LINK }, 201)) as Handler,
  }
  backend({
    [LIST]: () => world.answer(),
    [RESET]: () => world.anna(),
    [RESET_BORIS]: () => world.boris(),
    [RESET_CAROL]: () => world.carol(),
    ...extra,
  })
  return world
}

const linkButton = (name = 'Anna Smith') =>
  resetButton(within(studentRow(name)), name)
const idle = () =>
  waitFor(() =>
    expect(document.querySelectorAll('tbody button:disabled')).toHaveLength(0),
  )
const alertsAbove = () =>
  screen
    .queryAllByRole('alert')
    .filter((alert) => !alert.closest('table'))
    .map((alert) => alert.textContent)
// The alert after the student's row; none when the next row is another student's.
const alertIn = (name: string) => {
  const next = studentRow(name).nextElementSibling as HTMLTableRowElement | null
  return next?.cells.length === 1 ? within(next).queryByRole('alert') : null
}

// Presses the student's link button and waits for the answer.
async function press(name = 'Anna Smith') {
  fireEvent.click(linkButton(name))
  await idle()
}

async function openWorld(extra: Record<string, Handler> = {}) {
  const world = failWorld(extra)
  open()
  await rowOf('Anna Smith')
  return world
}

const FAILURES = [
  ['403', () => problem(403, 'FORBIDDEN'), 'FORBIDDEN'],
  [
    '409 deactivated',
    () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED'),
    'TARGET_ACCOUNT_DEACTIVATED',
  ],
  ['409 conflict', () => problem(409, 'LINK_CONFLICT'), 'LINK_CONFLICT'],
  ['422', () => problem(422, 'EMAIL_NOT_DELIVERABLE'), 'EMAIL_NOT_DELIVERABLE'],
  ['429', () => problem(429, 'RATE_LIMITED'), 'RATE_LIMITED'],
  ['500', serverError, 'INTERNAL_ERROR'],
  ['a network failure', networkFailure, 'generic'],
] as const

test.each(
  FAILURES.flatMap(([name, answer, key]) =>
    BOTH_COPIES.map(([code, copy]) => [name, code, answer, key, copy] as const),
  ),
)(
  "[web-teacher-students/R3-S15] A refused link request's alert stands in the student's row (%s, %s)",
  async (_name, code, answer, key, copy) => {
    // given
    await i18next.changeLanguage(code)
    const world = failWorld()
    world.anna = answer as Handler
    open()
    await screen.findByText('Anna Smith')
    const button = () =>
      within(studentRow('Anna Smith')).getByRole<HTMLButtonElement>('button', {
        name: copy.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
      })

    // when
    fireEvent.click(button())
    await idle()

    // then
    const alerts = screen.getAllByRole('alert')
    expect(alerts).toHaveLength(1)
    expect(alerts[0].textContent).toBe(copy.errors[key])
    expect(rowAlert('Anna Smith')).toBe(alerts[0])
    expect(alertsAbove()).toEqual([])
  },
)

test.each([
  ['a link', () => json({ link: ANNA_LINK }, 201)],
  ['a notice', () => mailed('boris@example.com')],
  ['a failure', serverError],
] as const)(
  "[web-teacher-students/R3-S17] Another row's alert stays (%s)",
  async (kind, answer) => {
    // given Anna's alert
    const world = await openWorld()
    await press()
    const alert = rowAlert('Anna Smith')

    // when Boris's request is held
    const request = held()
    world.boris = request.handler
    fireEvent.click(linkButton('Boris Ivanov'))
    await waitFor(() => expect(linkButton().disabled).toBe(true))

    // then her alert stays while it runs and after it ends
    expect(rowAlert('Anna Smith')).toBe(alert)
    request.release(answer())
    await idle()
    expect(rowAlert('Anna Smith')).toBe(alert)
    if (kind !== 'a failure') return
    expect(rowAlert('Boris Ivanov').textContent).toBe(en.errors.INTERNAL_ERROR)

    // and her own press removes hers and leaves his
    const again = held()
    world.anna = again.handler
    const own = linkButton()
    fireEvent.click(own)
    await waitFor(() => expect(own.disabled).toBe(true))
    expect(alert.isConnected).toBe(false)
    expect(rowAlert('Boris Ivanov').textContent).toBe(en.errors.INTERNAL_ERROR)
    again.release(serverError())
    await idle()
  },
)

test.each([
  'Remove',
  'Change email',
  'Wrong address',
  'add one',
  'add several',
] as const)(
  "[web-teacher-students/R3-S17] %s removes every row's alert",
  async (action) => {
    // given the alerts of Anna and Boris, and Carol's notice
    const world = failWorld({
      [LANGUAGES]: () => languages(),
      [ADD]: () => json({ id: '30', setPasswordLink: ZOE_LINK }, 201),
      'POST teacher/students/bulk': () =>
        json({ results: [{ index: 0, status: 'created', id: '31' }] }),
      'POST teacher/students/12/email': serverError,
    })
    world.list = [
      student({ id: '10', hasPassword: false }),
      boris(),
      student({ id: '12', name: 'Carol White', hasPassword: false }),
    ]
    world.carol = () => mailed('carol@example.com')
    open()
    await rowOf('Anna Smith')
    await press('Boris Ivanov')
    fireEvent.click(rowButton(en.students.resendInvite.aria, 'Carol White'))
    await idle()
    fireEvent.click(rowButton(en.students.resendInvite.aria, 'Anna Smith'))
    await idle()
    expect(alertIn('Anna Smith')).not.toBeNull()
    expect(alertIn('Boris Ivanov')).not.toBeNull()

    // when
    if (action === 'Remove') {
      fireEvent.click(removeButton('Carol White'))
    } else if (action === 'Change email') {
      fireEvent.click(change('Carol White'))
    } else if (action === 'Wrong address') {
      fireEvent.click(wrongButton())
      // Opening the dialog from the notice clears nothing; saving does.
      await screen.findByRole('dialog')
      expect(
        screen.queryAllByRole('alert', { hidden: true }).length,
      ).toBeGreaterThanOrEqual(2)
      pressSave('carol2@example.com')
      await within(correctDialog()).findByRole('alert')
    } else if (action === 'add one') {
      await fillForm()
      fireEvent.click(submitButton())
      await dialogGone()
    } else {
      fireEvent.click(
        screen.getByRole('button', { name: en.students.bulk.open }),
      )
      const dialog = within(screen.getByRole('dialog'))
      fireEvent.change(
        dialog.getByRole('textbox', { name: en.students.bulk.lines }),
        { target: { value: 'Yan Li, yan@example.com' } },
      )
      await dialog.findByRole('option', { name: 'German' })
      fireEvent.change(
        dialog.getByRole('combobox', {
          name: en.students.create.nativeLanguage,
        }),
        { target: { value: 'de' } },
      )
      fireEvent.click(
        dialog.getByRole('button', { name: en.students.bulk.submit }),
      )
    }

    // then
    await waitFor(() => {
      expect(alertIn('Anna Smith')).toBeNull()
      expect(alertIn('Boris Ivanov')).toBeNull()
    })
  },
)

test("[web-teacher-students/R3-S17] Close of a box and the list's Try again keep every alert", async () => {
  // given Anna's alert above her link box
  const world = await openWorld()
  world.anna = () => json({ link: ANNA_LINK }, 201)
  await press()
  world.anna = serverError
  await press()
  const alert = rowAlert('Anna Smith')

  // when the box is closed
  fireEvent.click(screen.getByRole('button', { name: en.issuedLink.close }))

  // then
  expect(screen.queryByDisplayValue(ANNA_LINK)).toBeNull()
  expect(rowAlert('Anna Smith')).toBe(alert)

  // when a later reload fails and Try again loads the list
  world.answer = () => problem(500, 'INTERNAL_ERROR')
  await press('Carol White')
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  world.answer = () => jsonPage(world.list)
  fireEvent.click(retry)
  await waitFor(() =>
    expect(screen.queryByText(en.students.loadFailed)).toBeNull(),
  )

  // then
  expect(rowAlert('Anna Smith')).toBe(alert)
})

test.each([
  ['the reload succeeds', true],
  ['the reload fails', false],
] as const)(
  '[web-teacher-students/R3-S18] A 404 alert is above the list at once, %s',
  async (_name, loads) => {
    // given her 404, with the reload held
    const world = await openWorld()
    world.anna = notFound
    const list = held()
    world.answer = list.handler

    // when
    await press()

    // then above the list while her row is still shown
    expect(alertsAbove()).toEqual([en.errors.NOT_FOUND])
    expect(alertIn('Anna Smith')).toBeNull()
    list.release(
      loads ? jsonPage([boris(), carol()]) : problem(500, 'INTERNAL_ERROR'),
    )
    await waitFor(() =>
      loads
        ? expect(screen.queryByText('Anna Smith')).toBeNull()
        : expect(screen.getByText(en.students.loadFailed)).toBeTruthy(),
    )
    expect(alertsAbove()[0]).toBe(en.errors.NOT_FOUND)

    // and another row's press removes it
    world.answer = () => jsonPage([boris(), carol()])
    await press('Carol White')
    expect(screen.queryByText(en.errors.NOT_FOUND)).toBeNull()
  },
)

test('[web-teacher-students/R3-S18] A row alert whose row the reload drops stands above the list', async () => {
  // given
  const world = await openWorld()
  world.anna = () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')
  world.answer = () => jsonPage([boris(), carol()])

  // when
  await press()
  await waitFor(() => expect(screen.queryByText('Anna Smith')).toBeNull())

  // then
  expect(alertsAbove()).toEqual([en.errors.TARGET_ACCOUNT_DEACTIVATED])

  // and another row's press removes it
  await press('Carol White')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-teacher-students/R3-S18] Of two rows dropped together only the latest alert is above the list', async () => {
  // given the alerts of Anna, then Boris
  const world = await openWorld()
  world.boris = () => problem(429, 'RATE_LIMITED')
  await press()
  await press('Boris Ivanov')
  const request = held()
  world.carol = request.handler
  fireEvent.click(linkButton('Carol White'))

  // when a reload drops both
  world.answer = () => jsonPage([carol()])
  request.release(json({ link: ANNA_LINK }, 201))
  await waitFor(() => expect(screen.queryByText('Anna Smith')).toBeNull())
  await idle()

  // then
  expect(alertsAbove()).toEqual([en.errors.RATE_LIMITED])

  // a press removes the latest and does not bring the older one up
  world.carol = () => json({ link: ANNA_LINK }, 201)
  await press('Carol White')
  expect(screen.queryByRole('alert')).toBeNull()

  // the older one stands in its row once it is listed again
  world.answer = () => jsonPage([anna(), carol()])
  await press('Carol White')
  await screen.findByText('Anna Smith')
  expect(rowAlert('Anna Smith').textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(alertsAbove()).toEqual([])
})

test.each([
  ['her link box', () => json({ link: ANNA_LINK }, 201)],
  ['her notice', () => mailed('anna@example.com')],
] as const)(
  "[web-teacher-students/R3-S19] The alert stands above the row's %s",
  async (kind, answer) => {
    // given
    const world = await openWorld()
    world.anna = answer
    await press()
    const content = () =>
      kind === 'her link box'
        ? screen.getByDisplayValue(ANNA_LINK)
        : noticeText('anna@example.com')
    const before = content()

    // when
    world.anna = serverError
    await press()

    // then
    const alert = rowAlert('Anna Smith')
    expect(content()).toBe(before)
    const follow = studentRow('Anna Smith').nextElementSibling!
    expect(follow.contains(before)).toBe(true)
    expect(
      alert.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(follow.nextElementSibling).toBe(studentRow('Boris Ivanov'))
  },
)

test.each([
  ...FAILURES.map(([name, answer]) => [name, answer] as const),
  ['404', notFound] as const,
])(
  '[web-teacher-students/R3-S20] Focus returns to the pressed button after %s',
  async (_name, answer) => {
    // given
    const world = await openWorld()
    const request = heldRequest()
    world.anna = request.handler
    const button = linkButton()
    button.focus()

    // when focus is lost while the button is disabled
    fireEvent.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    dropFocus()
    request.answer(answer as Handler)
    await idle()

    // then
    await waitForFocus(button)
  },
)

test('[web-teacher-students/R3-S20] A 404 with a failed reload keeps focus on the pressed button', async () => {
  // given
  const world = await openWorld()
  const request = heldRequest()
  world.anna = request.handler
  world.answer = () => problem(500, 'INTERNAL_ERROR')
  const button = linkButton()
  button.focus()

  // when
  fireEvent.click(button)
  await waitFor(() => expect(button.disabled).toBe(true))
  dropFocus()
  request.answer(notFound)
  await screen.findByText(en.students.loadFailed)

  // then
  await waitForFocus(button)
})

const DROPPING = [
  ['404', notFound],
  ['409', () => problem(409, 'TARGET_ACCOUNT_DEACTIVATED')],
  ['500', serverError],
] as const

test.each(
  DROPPING.flatMap(([name, answer]) =>
    (['lost', 'kept on the button', 'moved'] as const).map(
      (focus) => [name, focus, answer] as const,
    ),
  ),
)(
  '[web-teacher-students/R3-S20] A reload that drops the row after %s, focus %s',
  async (_name, focus, answer) => {
    // given the reload held
    const world = await openWorld()
    const list = held()
    world.answer = list.handler
    const request = heldRequest()
    world.anna = request.handler
    const button = linkButton()
    button.focus()
    fireEvent.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    if (focus !== 'kept on the button') dropFocus()
    if (focus === 'moved') addSeveral().focus()
    request.answer(answer)
    await idle()

    // when the list answers without her
    list.release(jsonPage([boris(), carol()]))
    await waitFor(() => expect(screen.queryByText('Anna Smith')).toBeNull())

    // then
    await waitForFocus(focus === 'moved' ? addSeveral() : addStudentButton())
  },
)

test.each(['lost', 'moved'] as const)(
  '[web-teacher-students/R3-S20] A 403 while an earlier reload runs waits for it, focus %s',
  async (focus) => {
    // given the reload of an earlier press still running
    const world = await openWorld()
    const list = held()
    world.answer = list.handler
    await press('Carol White')
    const request = heldRequest()
    world.anna = request.handler
    const button = linkButton()
    button.focus()
    fireEvent.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    dropFocus()
    if (focus === 'moved') addSeveral().focus()
    request.answer(() => problem(403, 'FORBIDDEN'))
    await idle()

    // when that list answers without her
    list.release(jsonPage([boris(), carol()]))
    await waitFor(() => expect(screen.queryByText('Anna Smith')).toBeNull())

    // then
    await waitForFocus(focus === 'moved' ? addSeveral() : addStudentButton())
  },
)

test.each(['lost', 'kept on the button', 'moved'] as const)(
  '[web-teacher-students/R3-S20] A row already gone when the 403 arrives, focus %s',
  async (focus) => {
    // given the reload of an earlier press still running
    const world = await openWorld()
    const list = held()
    world.answer = list.handler
    await press('Carol White')
    const request = held()
    world.anna = request.handler
    const button = linkButton()
    button.focus()
    fireEvent.click(button)
    await waitFor(() => expect(button.disabled).toBe(true))
    if (focus !== 'kept on the button') dropFocus()
    if (focus === 'moved') addSeveral().focus()

    // when the list drops her before the answer
    list.release(jsonPage([boris(), carol()]))
    await waitFor(() => expect(screen.queryByText('Anna Smith')).toBeNull())
    request.release(problem(403, 'FORBIDDEN'))
    await idle()

    // then
    await waitForFocus(focus === 'moved' ? addSeveral() : addStudentButton())
  },
)

const addSeveral = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.students.bulk.open,
  })

const addStudentButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })

// Anna's notice with her failed link request's alert above it.
async function alertAboveNotice() {
  const { world } = await noticeWorld({ [RESET_BORIS]: notFound })
  world.next = serverError
  await press()
  return { world, alert: rowAlert('Anna Smith') }
}

test.each([
  ['Send again', '202', () => mailed('anna@example.com')],
  ['Send again', '429', () => problem(429, 'RATE_LIMITED')],
  ['Send again', '500', serverError],
  ['Try again', '202', () => mailed('anna@example.com')],
  ['Try again', '429', () => problem(429, 'RATE_LIMITED')],
  ['Try again', '500', serverError],
] as const)(
  "[web-teacher-students/R3-S22] %s answered %s keeps the row's alert",
  async (control, _status, answer) => {
    // given
    const { world, alert } = await alertAboveNotice()
    if (control === 'Try again') {
      fireEvent.click(sendAgainButton())
      await screen.findByRole('button', { name: en.ui.tryAgain })
      await idle()
    }
    const request = held()
    world.next = request.handler

    // when
    const own = linkButton()
    fireEvent.click(
      control === 'Try again'
        ? screen.getByRole('button', { name: en.ui.tryAgain })
        : sendAgainButton(),
    )
    await waitFor(() => expect(own.disabled).toBe(true))

    // then her alert stays while it runs and after it ends
    expect(alert.isConnected).toBe(true)
    request.release(answer())
    await idle()
    expect(alert.isConnected).toBe(true)
    expect(followAfter(studentRow('Anna Smith')).getAllByRole('alert')[0]).toBe(
      alert,
    )
  },
)

test('[web-teacher-students/R3-S22] A resend answered with a link removes the alert', async () => {
  // given
  const { world, alert } = await alertAboveNotice()
  world.next = () => json({ link: ANNA_LINK }, 201)

  // when
  fireEvent.click(sendAgainButton())

  // then
  await screen.findByDisplayValue(ANNA_LINK)
  noNotice()
  expect(alert.isConnected).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-teacher-students/R3-S22] A resend removes a 404 alert above the list', async () => {
  // given
  const { world, alert } = await alertAboveNotice()
  await press('Boris Ivanov')
  expect(alertsAbove()).toEqual([en.errors.NOT_FOUND])
  world.next = () => mailed('anna@example.com')

  // when
  fireEvent.click(sendAgainButton())
  await idle()

  // then
  expect(alertsAbove()).toEqual([])
  expect(alert.isConnected).toBe(true)
})

test('[web-teacher-students/R6-S28] Try again waits for another request', async () => {
  // given Anna's notice with a resend error
  const boris = held()
  const { world } = await noticeWorld({ [RESET_BORIS]: boris.handler })
  world.next = serverError
  fireEvent.click(sendAgainButton())
  const retry = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  await idle()

  // when Boris's request is held
  fireEvent.click(linkButton('Boris Ivanov'))
  await waitFor(() => expect(retry.disabled).toBe(true))

  // then natively disabled with no busy state, and a press sends nothing
  expect(retry.getAttribute('aria-busy')).toBeNull()
  expect(retry.getAttribute('aria-disabled')).toBeNull()
  fireEvent.click(retry)
  expect(calls(RESET)).toHaveLength(2)

  // and enabled again when that request fails
  boris.release(serverError())
  await waitFor(() => expect(retry.disabled).toBe(false))

  // its own retry is aria-disabled, not natively disabled, with focus on it
  const answer = held()
  world.next = answer.handler
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBe('true'))
  expect(retry.disabled).toBe(false)
  expect(document.activeElement).toBe(retry)
  answer.release(mailed('anna@example.com'))
  await idle()
})
