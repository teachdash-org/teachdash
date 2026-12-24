import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useEffect } from 'react'
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { setWide } from '../test-viewport'

// The delete dialog of the teacher's homework page (web-homework R5-S20 to S24, S26 and the
// delete run of S25), and both dialogs in Russian (R6-S2).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-10T12:00:00Z'))
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  await i18next.changeLanguage('en')
})

const h = en.teacherHomework
const d = h.deleteDialog
const PATH = '/teacher/courses/c1/students/s1/homework'
const LIST = 'GET teacher/courses/c1/students/s1/homework'
const GET = (id: string) => `${LIST}/${id}`
const PATCH = (id: string) =>
  `PATCH teacher/courses/c1/students/s1/homework/${id}`
const DELETE = (id: string) =>
  `DELETE teacher/courses/c1/students/s1/homework/${id}`
const ITEM = (item: string) => `${DELETE('h1')}/items/${item}`

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const noContent = () => new Response(null, { status: 204 })

const offline: Route = () => {
  throw new TypeError('offline')
}

type Route = () => Response | Promise<Response>

// Answers in turn; the last one repeats.
function inTurn(...routes: Route[]): Route {
  let at = 0
  return () => routes[Math.min(at++, routes.length - 1)]()
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return {
    route: () => response,
    release: (answer: Response) => act(async () => release(answer)),
  }
}

const item = (itemId: string, title: string) => ({
  itemId,
  lessonId: 'l1',
  lessonTitle: 'Greetings',
  type: 'gap-fill',
  title,
  state: 'open',
})
const first = item('i1', 'Fill the gaps')
const second = item('i2', 'Sort them')

const detail = (extra: Record<string, unknown> = {}) => ({
  id: 'h1',
  title: 'Week 1',
  instruction: 'Do both',
  dueDate: '2026-03-20',
  status: 'new',
  items: [first, second],
  ...extra,
})

const entry = (
  id: string,
  title: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  title,
  dueDate: null,
  status: 'new',
  itemCount: 2,
  createdAt: '2026-03-01T10:00:00Z',
  ...extra,
})
const one = entry('h1', 'Week 1')
const two = entry('h2', 'Week 2')
const reviewed = entry('h9', 'Week 9', { status: 'on review' })
const three = entry('h3', 'Week 3')
// The one `on review` stands between the second and the third.
const all = [one, two, reviewed, three]

function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
  fetchMock.mockImplementation(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
      const route = routes[key]
      if (route) return route()
      const defaults: Record<string, Route> = {
        'GET me': () =>
          json({
            id: '1',
            name: 'Teacher',
            email: 't@example.com',
            role,
            timeZone: 'UTC',
            uiLanguage: null,
          }),
        [LIST]: () => json(all),
        [GET('h1')]: () => json(detail()),
        [PATCH('h1')]: () => json(detail()),
        [DELETE('h1')]: noContent,
        [DELETE('h2')]: noContent,
        [DELETE('h3')]: noContent,
        'GET teacher/courses/c1': () =>
          json({
            id: 'c1',
            title: 'English B1',
            instructionLanguage: 'ru',
            targetLanguage: 'en',
          }),
      }
      return defaults[key]?.() ?? problem(500, 'INTERNAL_ERROR')
    },
  )
}

const keys = () =>
  fetchMock.mock.calls.map((call: unknown[]) => {
    const init = (call[1] ?? {}) as RequestInit
    return `${init.method ?? 'GET'} ${String(call[0]).replace('/api/', '')}`
  })
const count = (key: string) => keys().filter((entry) => entry === key).length
const writes = () =>
  keys().filter((key) => key.startsWith('PATCH') || key.startsWith('DELETE'))

const router: { navigate?: NavigateFunction } = {}
function Probe() {
  const navigate = useNavigate()
  useEffect(() => {
    router.navigate = navigate
  })
  return null
}

const state = { studentName: 'Anna Smith', userId: '1' }

async function showList() {
  render(
    <MemoryRouter
      initialEntries={['/teacher/courses/c1', { pathname: PATH, state }]}
      initialIndex={1}
    >
      <App />
      <Probe />
    </MemoryRouter>,
  )
  await screen.findByRole('table')
}

const rowButton = (word: 'Edit' | 'Delete', title: string) =>
  screen.getByRole('button', { name: `${word}: ${title}` })
const rowTitles = () =>
  screen
    .queryAllByRole('row')
    .slice(1)
    .map(
      (row) =>
        within(row)
          .getAllByRole('cell')[0]
          .textContent?.match(/^Week \d/)?.[0],
    )

function press(button: HTMLElement) {
  button.focus()
  fireEvent.click(button)
}

const dialog = () => screen.getByRole('dialog')
const noDialog = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const button = (name: string) =>
  within(dialog()).getByRole<HTMLButtonElement>('button', { name })
const keep = () => button(d.keep)
const confirm = () => button(d.confirm)
const h1 = () => screen.getByRole('heading', { level: 1 })
const focused = (element: () => Element | null) =>
  waitFor(() => expect(document.activeElement).toBe(element()))
const alerts = () =>
  screen.queryAllByRole('alert').map((alert) => alert.textContent)
const dialogAlert = (text: string) =>
  waitFor(() =>
    expect(within(dialog()).getByRole('alert').textContent).toBe(text),
  )
// The page's status line, without the dialog's live region.
const statusLine = () =>
  screen
    .queryAllByRole('status')
    .map((status) => status.textContent)
    .filter(Boolean)

async function deleteRow(title: string) {
  press(rowButton('Delete', title))
  press(confirm())
  await noDialog()
}

test('[web-homework/R5-S20] "Delete" asks first', async () => {
  backend()
  await showList()

  for (const way of ['keep', 'escape', 'close']) {
    // when "Delete" is pressed
    press(rowButton('Delete', 'Week 1'))

    // then the confirmation, described by its body, the safe choice first and focused
    const open = screen.getByRole('dialog', { name: 'Delete Week 1?' })
    expect(
      document.getElementById(open.getAttribute('aria-describedby')!)!
        .textContent,
    ).toBe(d.body)
    expect(document.activeElement).toBe(keep())
    expect(
      keep().compareDocumentPosition(confirm()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(confirm().className).toContain('danger')

    // and closing it sends nothing and returns to "Delete"
    if (way === 'keep') fireEvent.click(keep())
    else if (way === 'close') fireEvent.click(button(en.ui.closeDialog))
    else fireEvent(open, new Event('cancel', { cancelable: true }))
    await noDialog()
    expect(document.activeElement).toBe(rowButton('Delete', 'Week 1'))
  }
  expect(writes()).toEqual([])
  expect(count(LIST)).toBe(1)
})

test('[web-homework/R5-S21] A confirmed delete removes the row', async () => {
  const runs = [
    // the next row with buttons, past the locked one
    { id: 'h2', title: 'Week 2', list: all, focus: 'Week 3' },
    // the last row: the previous one with buttons
    { id: 'h3', title: 'Week 3', list: all, focus: 'Week 2' },
    // the only homework: the h1
    { id: 'h1', title: 'Week 1', list: [one], focus: undefined },
  ]
  for (const run of runs) {
    fetchMock.mockReset()
    const gate = held()
    const after = run.list.filter((row) => row.id !== run.id)
    backend({ [LIST]: inTurn(() => json(run.list), gate.route) })
    await showList()

    await deleteRow(run.title)

    // then one DELETE, the row gone before the list answers, the status and the focus
    expect(writes()).toEqual([DELETE(run.id)])
    expect(rowTitles()).toEqual(after.map((row) => row.title))
    expect(statusLine()).toEqual([h.deleted])
    expect(count(LIST)).toBe(2)
    const target = () =>
      run.focus ? rowButton('Edit', run.focus) : (h1() as Element)
    await focused(target)
    await gate.release(json(after))
    expect(document.activeElement).toBe(target())
    if (!run.focus) expect(screen.getByText(h.empty)).toBeTruthy()
    cleanup()
  }

  // and when the list read cannot keep the focused row, the h1 takes the focus
  const reads: Route[] = [
    () => problem(500, 'INTERNAL_ERROR'),
    () => problem(404),
    () => json([one, entry('h3', 'Week 3', { status: 'returned' })]),
    () => json([one, reviewed]),
  ]
  for (const read of reads) {
    fetchMock.mockReset()
    backend({ [LIST]: inTurn(() => json(all), read) })
    await showList()
    await deleteRow('Week 2')
    await focused(h1)
    cleanup()
  }

  // unless the teacher has moved it elsewhere
  fetchMock.mockReset()
  const last = held()
  backend({ [LIST]: inTurn(() => json(all), last.route) })
  await showList()
  await deleteRow('Week 2')
  await focused(() => rowButton('Edit', 'Week 3'))
  const courses = screen.getByRole('link', { name: en.rail.courses })
  act(() => courses.focus())
  await last.release(json([one, reviewed]))
  expect(screen.queryByRole('button', { name: 'Edit: Week 3' })).toBeNull()
  expect(document.activeElement).toBe(courses)
})

test('[web-homework/R5-S21] The rows and the focus target are those of the newest list', async () => {
  // given the list read after a save of the first row held, and the delete of the second held
  const list = held()
  const deletion = held()
  backend({
    [LIST]: inTurn(
      () => json(all),
      list.route,
      () => new Promise<Response>(() => undefined),
    ),
    [DELETE('h2')]: deletion.route,
  })
  await showList()
  press(rowButton('Edit', 'Week 1'))
  const field = await within(dialog()).findByLabelText(
    en.homeworkDialog.titleLabel,
  )
  fireEvent.change(field, { target: { value: 'Week one' } })
  fireEvent.click(button(h.editDialog.save))
  await noDialog()
  press(rowButton('Delete', 'Week 2'))
  press(confirm())

  // when the list answers with the third row locked, and then the delete
  await list.release(
    json([
      entry('h1', 'Week one'),
      two,
      reviewed,
      entry('h3', 'Week 3', { status: 'returned' }),
    ]),
  )
  await deletion.release(noContent())
  await noDialog()

  // then the new rows stay, and the focus goes by them: the previous row, not the locked one
  expect(screen.getByRole('row', { name: /Week one/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Edit: Week 3' })).toBeNull()
  await focused(() => rowButton('Edit', 'Week one'))
})

test('[web-homework/R5-S22] While deleting, the dialog is locked', async () => {
  for (const run of ['stay', 'leave']) {
    fetchMock.mockReset()
    const gate = held()
    backend({ [DELETE('h1')]: gate.route })
    await showList()
    press(rowButton('Delete', 'Week 1'))

    // when "Delete homework" is pressed twice and then Escape
    press(confirm())
    const busy = button(d.confirming)
    fireEvent.click(busy)
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))

    // then everything is disabled and one request has been sent
    expect(busy.getAttribute('aria-busy')).toBe('true')
    expect(busy.disabled).toBe(true)
    // the idle label stays, hidden, in the same grid cell: the width does not change
    expect(busy.querySelector('[aria-hidden="true"]')?.textContent).toBe(
      d.confirm,
    )
    expect(keep().disabled).toBe(true)
    expect(button(en.ui.closeDialog).disabled).toBe(true)
    expect(writes()).toEqual([DELETE('h1')])

    if (run === 'leave') {
      // and the page is left before the answer: nothing is said where the teacher is
      await act(async () => router.navigate!(-1))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await gate.release(noContent())
      expect(screen.queryByText(h.deleted)).toBeNull()
      expect(alerts()).not.toContain(h.errors.locked)
      expect(alerts()).not.toContain(h.errors.gone)
      expect(count(LIST)).toBe(1)
    }
    cleanup()
  }
})

test('[web-homework/R5-S23] A delete refused because the homework is locked or gone', async () => {
  // locked: the list is read again and the alert shown
  backend({
    [DELETE('h1')]: () => problem(409, 'HOMEWORK_LOCKED'),
    [LIST]: inTurn(
      () => json(all),
      () => json([entry('h1', 'Week 1', { status: 'on review' }), two]),
    ),
  })
  await showList()
  await deleteRow('Week 1')
  await screen.findByText(h.errors.locked)
  expect(alerts()).toEqual([h.errors.locked])
  expect(count(LIST)).toBe(2)
  await focused(h1)
  expect(screen.queryByRole('button', { name: 'Delete: Week 1' })).toBeNull()
  cleanup()

  // gone: as a successful delete
  fetchMock.mockReset()
  backend({
    [DELETE('h1')]: () => problem(404),
    [LIST]: inTurn(
      () => json(all),
      () => json([two, reviewed, three]),
    ),
  })
  await showList()
  await deleteRow('Week 1')
  expect(statusLine()).toEqual([h.deleted])
  expect(alerts()).toEqual([])
  expect(rowTitles()).toEqual(['Week 2', 'Week 9', 'Week 3'])
  await focused(() => rowButton('Edit', 'Week 2'))
  expect(count(LIST)).toBe(2)
})

test('[web-homework/R5-S24] A delete with no answer or another failure', async () => {
  const failures: [string, Route, string, boolean][] = [
    ['no response', offline, en.errors.generic, true],
    [
      '500',
      () => problem(500, 'INTERNAL_ERROR'),
      en.errors.INTERNAL_ERROR,
      true,
    ],
    ['403', () => problem(403, 'CSRF_INVALID'), en.errors.CSRF_INVALID, false],
  ]
  for (const [, failure, message, readsAgain] of failures) {
    // the second press finds it gone
    fetchMock.mockReset()
    backend({
      [DELETE('h1')]: inTurn(failure, () => problem(404)),
      [LIST]: inTurn(
        () => json(all),
        () => json([two, reviewed, three]),
      ),
    })
    await showList()
    press(rowButton('Delete', 'Week 1'))
    press(confirm())
    await dialogAlert(message)
    // under the buttons, the focus back on the button, the row still listed
    expect(
      confirm().compareDocumentPosition(within(dialog()).getByRole('alert')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await focused(confirm)
    expect(rowTitles()).toContain('Week 1')
    press(confirm())
    await noDialog()
    expect(statusLine()).toEqual([h.deleted])
    expect(rowTitles()).not.toContain('Week 1')
    cleanup()

    // "Keep homework" instead: the list is read only when the outcome is unknown
    const reads: [Route, boolean][] = [
      [() => json(all), true],
      [() => problem(500, 'INTERNAL_ERROR'), false],
      [() => problem(404), false],
      [() => json([entry('h1', 'Week 1', { status: 'returned' }), two]), false],
      [() => json([two]), false],
    ]
    for (const [read, kept] of readsAgain ? reads : reads.slice(0, 1)) {
      fetchMock.mockReset()
      const gate = held()
      backend({
        [DELETE('h1')]: failure,
        [LIST]: inTurn(() => json(all), gate.route),
      })
      await showList()
      press(rowButton('Delete', 'Week 1'))
      press(confirm())
      await dialogAlert(message)
      fireEvent.click(keep())
      await noDialog()
      await focused(() => rowButton('Delete', 'Week 1'))
      expect(count(LIST)).toBe(readsAgain ? 2 : 1)
      expect(writes()).toEqual([DELETE('h1')])
      if (readsAgain) {
        await gate.release((await read()) as Response)
        await focused(() => (kept ? rowButton('Delete', 'Week 1') : h1()))
      }
      cleanup()
    }
  }

  // focus that the teacher has moved stays where it is
  fetchMock.mockReset()
  const last = held()
  backend({
    [DELETE('h1')]: offline,
    [LIST]: inTurn(() => json(all), last.route),
  })
  await showList()
  press(rowButton('Delete', 'Week 1'))
  press(confirm())
  await dialogAlert(en.errors.generic)
  fireEvent.click(keep())
  await noDialog()
  const courses = screen.getByRole('link', { name: en.rail.courses })
  act(() => courses.focus())
  await last.release(json([two]))
  expect(document.activeElement).toBe(courses)
})

test('[web-homework/R5-S25] The session ends in a dialog (the homework DELETE)', async () => {
  backend({ [DELETE('h1')]: () => problem(401, 'UNAUTHENTICATED') })
  await showList()
  press(rowButton('Delete', 'Week 1'))

  press(confirm())

  // then the session-ended flow runs, and nothing more is sent
  expect(
    await screen.findByRole('heading', { level: 1, name: en.login.title }),
  ).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(writes()).toEqual([DELETE('h1')])
  expect(count(LIST)).toBe(1)
})

test('[web-homework/R5-S26] The page shows one message at a time, above the table', async () => {
  const lists = inTurn(
    () => json([one, two, three]),
    () => json([one, two, three]),
    () => json([one, three]),
    () => json([one]),
    () => json([entry('h1', 'Week 1', { status: 'on review' })]),
  )
  backend({
    [LIST]: lists,
    [PATCH('h1')]: inTurn(
      () => json(detail()),
      () => problem(409, 'HOMEWORK_LOCKED'),
    ),
  })
  await showList()

  // The one place: the message stands before the table, a status and an alert never both.
  const oneMessage = (status: string[], alert: string[]) => {
    expect(statusLine()).toEqual(status)
    expect(alerts()).toEqual(alert)
    const text = screen.getByText([...status, ...alert][0])
    expect(
      text.compareDocumentPosition(screen.getByRole('table')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  }
  const change = async (title: string) => {
    press(rowButton('Edit', 'Week 1'))
    // pressing "Edit" cleared the message
    expect(statusLine()).toEqual([])
    const field = await within(dialog()).findByLabelText(
      en.homeworkDialog.titleLabel,
    )
    fireEvent.change(field, { target: { value: title } })
    fireEvent.click(button(h.editDialog.save))
    await noDialog()
  }

  await change('Week one')
  oneMessage([h.saved], [])
  const region = screen.getByText(h.saved).closest('[role="status"]')!
  for (const title of ['Week 2', 'Week 3']) {
    press(rowButton('Delete', title))
    // pressing "Delete" cleared the message, so the same text is announced again
    expect(region.textContent).toBe('')
    press(confirm())
    await noDialog()
    oneMessage([h.deleted], [])
  }
  await change('Week uno')
  await screen.findByText(h.errors.locked)
  oneMessage([], [h.errors.locked])
  cleanup()

  // and a failed list read after a save leaves the status above the load error
  fetchMock.mockReset()
  backend({
    [LIST]: inTurn(
      () => json([one]),
      () => problem(500, 'INTERNAL_ERROR'),
    ),
  })
  await showList()
  await change('Week one')
  const error = await screen.findByText(h.loadFailed)
  expect(statusLine()).toEqual([h.saved])
  expect(
    screen.getByText(h.saved).compareDocumentPosition(error) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('[web-homework/R5-S3] Focus is not left on <body> when a row is locked behind a dialog', async () => {
  const locked = () =>
    json([entry('h1', 'Week 1', { status: 'on review' }), two])
  const saveFirst = async () => {
    press(rowButton('Edit', 'Week 1'))
    const field = await within(dialog()).findByLabelText(
      en.homeworkDialog.titleLabel,
    )
    fireEvent.change(field, { target: { value: 'Week one' } })
    fireEvent.click(button(h.editDialog.save))
    await noDialog()
  }

  for (const word of ['Edit', 'Delete'] as const) {
    for (const when of ['behind the dialog', 'after it closed']) {
      // given the list read after a write still pending
      fetchMock.mockReset()
      const list = held()
      backend({
        [LIST]: inTurn(() => json([one, two]), list.route),
        [GET('h1')]: inTurn(
          () => json(detail()),
          () => problem(500, 'INTERNAL_ERROR'),
        ),
      })
      await showList()
      await saveFirst()

      // when a dialog of that row is opened, the row reads as locked and it is cancelled
      press(rowButton(word, 'Week 1'))
      if (word === 'Edit') {
        await within(dialog()).findByText(h.editDialog.loadFailed)
      }
      const cancel = word === 'Edit' ? h.editDialog.cancel : d.keep
      if (when === 'behind the dialog') await list.release(locked())
      fireEvent.click(button(cancel))
      await noDialog()
      if (when === 'after it closed') await list.release(locked())

      // then the h1 has the focus
      await focused(h1)
      cleanup()
    }
  }

  // and also when the pending read was for another row's write
  fetchMock.mockReset()
  const list = held()
  backend({ [LIST]: inTurn(() => json([one, two]), list.route) })
  await showList()
  await saveFirst()
  press(rowButton('Delete', 'Week 2'))
  fireEvent.click(keep())
  await noDialog()
  await list.release(json([one, entry('h2', 'Week 2', { status: 'returned' })]))
  await focused(h1)
})

test('[web-homework/R6-S2] The dialogs and messages read in Russian', async () => {
  await i18next.changeLanguage('ru')
  const rows = () =>
    within(within(dialog()).getByRole('list', { name: 'Элементы' }))
  const byName = (name: string | RegExp) =>
    within(dialog()).getByRole<HTMLButtonElement>('button', { name })
  const says = async (text: string) => {
    await waitFor(() =>
      expect(
        within(dialog())
          .getByRole('alert')
          .textContent?.replace(/\u00a0/g, ' '),
      ).toBe(text),
    )
  }
  const page = (text: string) =>
    waitFor(() =>
      expect(
        screen.queryAllByText(
          (_, element) =>
            element?.textContent?.replace(/\u00a0/g, ' ') === text,
        ).length,
      ).toBeGreaterThan(0),
    )
  const open = async (
    routes: Record<string, Route> = {},
    loaded: boolean = true,
  ) => {
    cleanup()
    fetchMock.mockReset()
    backend({ [LIST]: () => json([one, two]), ...routes })
    await showList()
    press(screen.getByRole('button', { name: 'Изменить: Week 1' }))
    if (loaded) await within(dialog()).findByRole('list')
  }
  const save = () => fireEvent.click(byName('Сохранить'))

  // the edit dialog, its items, busy and success
  const gate = held()
  await open({ [PATCH('h1')]: gate.route })
  expect(screen.getByRole('dialog', { name: 'Изменить задание' })).toBeTruthy()
  for (const label of [
    'Название (необязательно)',
    'Инструкция (необязательно)',
    'Срок сдачи (необязательно)',
  ]) {
    expect(within(dialog()).getByLabelText(label)).toBeTruthy()
  }
  const remove = byName(new RegExp('^Убрать элемент 1: '))
  expect(remove.textContent).toContain('Убрать')
  expect(remove.getAttribute('aria-label')).toMatch(
    /^Убрать элемент 1: .+, Fill the gaps$/,
  )
  fireEvent.click(remove)
  expect(rows().getByText('Будет убран после сохранения.')).toBeTruthy()
  const undo = byName(new RegExp('^Вернуть элемент 1: '))
  expect(undo.textContent).toContain('Вернуть')
  fireEvent.click(undo)
  fireEvent.change(
    within(dialog()).getByLabelText('Название (необязательно)'),
    { target: { value: 'Week one' } },
  )
  expect(byName('Отмена')).toBeTruthy()
  save()
  expect(byName('Сохранение…').getAttribute('aria-busy')).toBe('true')
  await gate.release(json(detail()))
  await noDialog()
  await page('Задание сохранено.')

  // the last item, and a half typed date
  await open({ [GET('h1')]: () => json(detail({ items: [first] })) })
  expect(
    within(dialog()).getByText(
      (_, element) =>
        element?.tagName === 'P' &&
        element.textContent?.replace(/\u00a0/g, ' ') ===
          'В задании должен остаться хотя бы один элемент. Чтобы убрать его, удалите задание.',
    ),
  ).toBeTruthy()
  const date = within(dialog()).getByLabelText<HTMLInputElement>(
    'Срок сдачи (необязательно)',
  )
  Object.defineProperty(date, 'validity', { value: { badInput: true } })
  save()
  expect(
    within(dialog()).getByText('Введите дату полностью или очистите поле.'),
  ).toBeTruthy()

  // the load failure
  await open({ [GET('h1')]: () => problem(500, 'INTERNAL_ERROR') }, false)
  await says('Не удалось загрузить задание.')

  // a partial failure, no answer and an item gone meanwhile
  const three = [first, second, item('i3', 'Match them')]
  await open({
    [GET('h1')]: () => json(detail({ items: three })),
    [ITEM('i1')]: () => json(detail({ items: three.slice(1) })),
    [ITEM('i2')]: () => problem(403, 'CSRF_INVALID'),
  })
  for (const at of [1, 2]) {
    fireEvent.click(byName(new RegExp(`^Убрать элемент ${at}: `)))
  }
  save()
  await says(
    'Убрано элементов: 1 из 2. Остальные ещё в задании. Сохраните ещё раз, чтобы убрать их.',
  )

  await open({
    [PATCH('h1')]: inTurn(offline, () => json(detail({ items: [first] }))),
  })
  fireEvent.change(
    within(dialog()).getByLabelText('Название (необязательно)'),
    { target: { value: 'Week one' } },
  )
  save()
  await says(
    'Сервер не ответил. Возможно, изменения уже сохранены. Сохранить ещё раз безопасно.',
  )
  await waitFor(() => expect(byName('Сохранить').disabled).toBe(false))
  save()
  await says('Одного из элементов больше нет в задании. Элементы обновлены.')

  // locked and gone
  await open({ [PATCH('h1')]: () => problem(409, 'HOMEWORK_LOCKED') })
  fireEvent.change(
    within(dialog()).getByLabelText('Название (необязательно)'),
    { target: { value: 'Week one' } },
  )
  save()
  await noDialog()
  await page('Это задание уже нельзя изменить.')

  await open({ [GET('h1')]: () => problem(404) }, false)
  await noDialog()
  await page('Этого задания больше нет.')

  // the delete dialog, busy and success
  cleanup()
  fetchMock.mockReset()
  const deletion = held()
  backend({ [DELETE('h1')]: deletion.route })
  await showList()
  press(screen.getByRole('button', { name: 'Удалить: Week 1' }))
  const asked = screen.getByRole('dialog', { name: 'Удалить: Week 1?' })
  expect(asked.textContent).toContain(
    'Ученик больше не будет видеть это задание. Его ответы сохранятся.',
  )
  expect(byName('Оставить задание')).toBeTruthy()
  fireEvent.click(byName('Удалить задание'))
  expect(byName('Удаление…').getAttribute('aria-busy')).toBe('true')
  await deletion.release(noContent())
  await noDialog()
  await page('Задание удалено.')
})
