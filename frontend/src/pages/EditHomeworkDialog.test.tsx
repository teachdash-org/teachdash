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

// The edit dialog of the teacher's homework page (web-homework R5-S1 to S19 and the edit
// runs of S25).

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
const d = h.editDialog
const PATH = '/teacher/courses/c1/students/s1/homework'
const LIST = 'GET teacher/courses/c1/students/s1/homework'
const GET = `${LIST}/h1`
const PATCH = 'PATCH teacher/courses/c1/students/s1/homework/h1'
const DELETE = (item: string) =>
  `DELETE teacher/courses/c1/students/s1/homework/h1/items/${item}`

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(
  status: number,
  code = 'NOT_FOUND',
  errors?: { field: string; code: string }[],
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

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

const item = (
  itemId: string,
  type: string,
  title: string | null,
  lessonTitle = 'Greetings',
) => ({ itemId, lessonId: 'l1', lessonTitle, type, title, state: 'open' })

const fill = item('i1', 'gap-fill', 'Fill the gaps')
const voice = item('i2', 'voice-recording', null, 'Урок два')
const sort = item('i3', 'sort', 'Sort them')
const match = item('i4', 'matching', 'Match them')

const detail = (extra: Record<string, unknown> = {}) => ({
  id: 'h1',
  title: 'Week 1',
  instruction: 'Do both',
  dueDate: '2026-03-20',
  status: 'new',
  items: [fill, voice],
  ...extra,
})

const holding =
  (...items: unknown[]) =>
  () =>
    json(detail({ items }))

const entry = (extra: Record<string, unknown> = {}) => ({
  id: 'h1',
  title: 'Week 1',
  dueDate: '2026-03-20',
  status: 'new',
  itemCount: 2,
  createdAt: '2026-03-01T10:00:00Z',
  ...extra,
})
const other = entry({
  id: 'h2',
  title: 'Week 2',
  dueDate: null,
  createdAt: '2026-03-02T10:00:00Z',
})

function backend(routes: Record<string, Route> = {}) {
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
            role: 'TEACHER',
            timeZone: 'UTC',
            uiLanguage: null,
          }),
        [LIST]: () => json([entry(), other]),
        [GET]: () => json(detail()),
        [PATCH]: () => json(detail()),
        [DELETE('i1')]: () => json(detail()),
        [DELETE('i2')]: () => json(detail()),
        [DELETE('i3')]: () => json(detail()),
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

function bodyOf(key: string, at = 0) {
  const calls = fetchMock.mock.calls.filter(
    (_: unknown, index: number) => keys()[index] === key,
  )
  return JSON.parse((calls[at][1] as RequestInit).body as string)
}

const router: { navigate?: NavigateFunction } = {}
function Probe() {
  const navigate = useNavigate()
  useEffect(() => {
    router.navigate = navigate
  })
  return null
}

const state = { studentName: 'Anna Smith', userId: '1' }

const editButton = (title = 'Week 1') =>
  screen.getByRole('button', { name: `Edit: ${title}` })
const dialog = () => screen.getByRole('dialog', { name: d.title })
const noDialog = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const inDialog = () => within(dialog())
const button = (name: string) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const save = () => button(d.save)
const press = () => fireEvent.click(save())
const titleField = () =>
  inDialog().getByLabelText<HTMLInputElement>(en.homeworkDialog.titleLabel)
const instruction = () =>
  inDialog().getByLabelText<HTMLTextAreaElement>(
    en.homeworkDialog.instructionLabel,
  )
const due = () =>
  inDialog().getByLabelText<HTMLInputElement>(en.homeworkDialog.dueLabel)
const type = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } })
const rows = () =>
  within(inDialog().getByRole('list', { name: d.items })).getAllByRole(
    'listitem',
  )
const rowButton = (at: number) => within(rows()[at]).getByRole('button')
const mark = (at: number) => fireEvent.click(rowButton(at))
const h1 = () => screen.getByRole('heading', { level: 1 })
const focused = (element: () => Element | null) =>
  waitFor(() => expect(document.activeElement).toBe(element()))
const alerts = () =>
  screen.queryAllByRole('alert').map((alert) => alert.textContent)
const dialogAlert = async (text: string) => {
  await waitFor(() =>
    expect(within(dialog()).getByRole('alert').textContent).toBe(text),
  )
}
const pageStatus = () => screen.queryByText(h.saved)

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

function pressEdit() {
  const edit = editButton()
  edit.focus()
  fireEvent.click(edit)
}

async function openDialog() {
  await showList()
  pressEdit()
  await within(dialog()).findByRole('list', { name: d.items })
  await focused(titleField)
}

test('[web-homework/R5-S1] "Edit" opens the dialog on the stored homework', async () => {
  // given the GET held
  const gate = held()
  backend({ [GET]: gate.route })
  await showList()
  await waitFor(() =>
    expect(screen.getByText('Week 1').getAttribute('lang')).toBe('en'),
  )

  // when "Edit" is pressed
  pressEdit()

  // then the dialog loads, "Save" cannot be used and "Cancel" has focus
  expect(inDialog().getByText(en.ui.loading)).toBeTruthy()
  expect(save().disabled).toBe(true)
  await focused(() => button(d.cancel))

  // when the answer arrives
  await gate.release(json(detail()))

  // then the stored values and the items in the received order
  expect(titleField().value).toBe('Week 1')
  expect(instruction().value).toBe('Do both')
  expect(due().value).toBe('2026-03-20')
  expect(due().type).toBe('date')
  expect(inDialog().getByRole('list', { name: d.items }).tagName).toBe('OL')
  const names = ['Gap fill, Fill the gaps', 'Voice recording']
  const lessons = ['Greetings', 'Урок два']
  rows().forEach((row, at) => {
    const name = row.querySelector('span[lang="en"]')!
    expect(name.textContent).toBe(names[at])
    const lesson = within(row).getByText(lessons[at])
    expect(lesson.getAttribute('lang')).toBe('en')
    const remove = within(row).getByRole('button', {
      name: `Remove item ${at + 1}: ${names[at]}`,
    })
    expect(remove.textContent).toBe(d.remove)
    expect(remove.className).toContain('muted')
  })
  await focused(titleField)
  expect(titleField().getAttribute('lang')).toBe('en')
  expect(instruction().getAttribute('lang')).toBe('en')
  cleanup()

  // and focus stays where the teacher moved it from "Cancel"
  const second = held()
  backend({ [GET]: second.route })
  await showList()
  pressEdit()
  await focused(() => button(d.cancel))
  const close = inDialog().getByRole('button', { name: en.ui.closeDialog })
  act(() => close.focus())
  await second.release(json(detail()))
  expect(document.activeElement).toBe(close)
  cleanup()

  // and null fields, a null item title and an unknown type open normally
  backend({
    [GET]: () =>
      json(
        detail({
          title: null,
          instruction: null,
          dueDate: null,
          items: [fill, item('i9', 'hologram', null)],
        }),
      ),
  })
  await openDialog()
  expect(titleField().value).toBe('')
  expect(instruction().value).toBe('')
  expect(due().value).toBe('')
  expect(rows()).toHaveLength(2)
  expect(rows()[1].textContent).toContain(en.items.types.other.full)
})

test('[web-homework/R5-S2] The homework cannot be loaded, or is gone', async () => {
  const bad: unknown[] = [
    null,
    detail({ id: undefined }),
    detail({ title: 5 }),
    detail({ instruction: 5 }),
    detail({ dueDate: '2026-02-30' }),
    detail({ status: 'sent' }),
    detail({ items: {} }),
    detail({ items: [null] }),
    detail({ items: [{ ...fill, itemId: undefined }] }),
    detail({ items: [{ ...fill, lessonTitle: null }] }),
    detail({ items: [{ ...fill, type: 3 }] }),
    detail({ items: [{ ...fill, title: 3 }] }),
  ]
  const failures: Route[] = [
    () => problem(500, 'INTERNAL_ERROR'),
    ...bad.map((body) => () => json(body)),
  ]
  for (const failure of failures) {
    // given a failing read, then a good one
    fetchMock.mockReset()
    const gate = held()
    backend({ [GET]: inTurn(failure, gate.route) })
    await showList()

    // when "Edit" is pressed
    pressEdit()

    // then the load error with "Try again" in the place of "Save"
    await dialogAlert(d.loadFailed)
    expect(inDialog().queryByRole('button', { name: d.save })).toBeNull()
    expect(inDialog().queryByRole('list')).toBeNull()

    // when "Try again" is pressed
    fireEvent.click(button(en.ui.tryAgain))
    await focused(() => button(d.cancel))
    expect(inDialog().getByText(en.ui.loading)).toBeTruthy()
    await gate.release(json(detail()))

    // then it is read again and "Title" takes the focus
    await focused(titleField)
    expect(count(GET)).toBe(2)
    cleanup()
  }

  // and a homework that is gone closes the dialog
  fetchMock.mockReset()
  backend({
    [GET]: () => problem(404),
    [LIST]: inTurn(
      () => json([entry(), other]),
      () => json([other]),
    ),
  })
  await showList()
  pressEdit()
  await noDialog()
  await screen.findByText(h.errors.gone)
  await focused(h1)
  expect(count(LIST)).toBe(2)
  expect(screen.queryByRole('button', { name: 'Edit: Week 1' })).toBeNull()
})

test('[web-homework/R5-S3] "Save" sends the three fields when one changed', async () => {
  // given the list read after the save held
  const gate = held()
  backend({ [LIST]: inTurn(() => json([entry(), other]), gate.route) })
  await openDialog()

  // when the three fields are changed and saved
  type(titleField(), 'Неделя 2')
  type(instruction(), '   ')
  type(due(), '')
  press()

  // then one PATCH, no DELETE, and the rows stay until the list answers
  await noDialog()
  expect(writes()).toEqual([PATCH])
  expect(bodyOf(PATCH)).toEqual({
    title: 'Неделя 2',
    instruction: null,
    dueDate: null,
  })
  expect(pageStatus()!.closest('[role="status"]')).not.toBeNull()
  await focused(() => editButton())
  expect(count(LIST)).toBe(2)
  await gate.release(json([entry({ title: 'Неделя 2', dueDate: null }), other]))
  const row = screen.getByRole('row', { name: /Неделя 2/ })
  expect(row.textContent).not.toContain('Due')
  expect(document.activeElement).toBe(editButton('Неделя 2'))
  cleanup()

  // and when the list read cannot keep the row, the h1 takes the focus
  const reads: [string, () => Response][] = [
    ['failed', () => problem(500, 'INTERNAL_ERROR')],
    ['not assigned', () => problem(404)],
    ['locked', () => json([entry({ status: 'on review' }), other])],
    ['gone', () => json([other])],
  ]
  for (const removals of [false, true]) {
    for (const [name, read] of reads) {
      fetchMock.mockReset()
      backend({ [LIST]: inTurn(() => json([entry(), other]), read) })
      await openDialog()
      if (removals) mark(0)
      else type(titleField(), 'Week one')
      press()
      await noDialog()
      await focused(h1)
      if (name === 'failed') {
        const error = screen.getByText(h.loadFailed)
        expect(
          pageStatus()!.compareDocumentPosition(error) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      }
      if (name === 'not assigned') {
        expect(screen.getByText(en.lessonAccess.notAssigned)).toBeTruthy()
        expect(pageStatus()).toBeNull()
        expect(screen.queryByRole('table')).toBeNull()
      }
      cleanup()
    }
  }

  // and focus that the teacher has moved stays where it is
  fetchMock.mockReset()
  const last = held()
  backend({ [LIST]: inTurn(() => json([entry(), other]), last.route) })
  await openDialog()
  type(titleField(), 'Week one')
  press()
  await noDialog()
  await focused(() => editButton())
  const courses = screen.getByRole('link', { name: en.rail.courses })
  act(() => courses.focus())
  await last.release(json([entry({ status: 'on review' }), other]))
  expect(screen.queryByRole('button', { name: 'Edit: Week 1' })).toBeNull()
  expect(document.activeElement).toBe(courses)
})

test('[web-homework/R5-S4] Nothing changed closes and sends nothing', async () => {
  for (const run of ['unchanged', 'spaces and undo']) {
    // given a null title and two items
    fetchMock.mockReset()
    backend({ [GET]: () => json(detail({ title: null })) })
    await openDialog()

    // when "Save" is pressed with nothing to send
    if (run === 'spaces and undo') {
      type(titleField(), '   ')
      mark(0)
      mark(0)
    }
    press()

    // then the dialog closes, nothing is sent or said
    await noDialog()
    await focused(() => editButton())
    expect(writes()).toEqual([])
    expect(pageStatus()).toBeNull()
    expect(count(LIST)).toBe(1)
    cleanup()
  }
})

test('[web-homework/R5-S5] "Remove" marks an item and "Save" removes it', async () => {
  // given three items, the first DELETE held
  const gate = held()
  backend({
    [GET]: () => json(detail({ items: [fill, voice, sort] })),
    [DELETE('i1')]: gate.route,
    [DELETE('i3')]: holding(voice),
    [LIST]: inTurn(
      () => json([entry({ itemCount: 3 }), other]),
      () => json([entry({ itemCount: 1 }), other]),
    ),
  })
  await openDialog()

  // when "Remove" is pressed on the first and third items
  for (const at of [0, 2]) {
    rowButton(at).focus()
    mark(at)
  }

  // then each is only marked, announced, and its button reads "Undo"
  expect(writes()).toEqual([])
  for (const at of [0, 2]) {
    const notice = within(rows()[at]).getByRole('status')
    expect(notice.textContent).toBe(d.willRemove)
    expect(rowButton(at).textContent).toBe(d.undo)
  }
  expect(within(rows()[1]).getByRole('status').textContent).toBe('')
  expect(rowButton(0).getAttribute('aria-label')).toBe(
    'Undo removal of item 1: Gap fill, Fill the gaps',
  )
  expect(document.activeElement).toBe(rowButton(2))

  // when "Save" is pressed
  press()

  // then no PATCH, and the third DELETE waits for the first
  await waitFor(() => expect(writes()).toEqual([DELETE('i1')]))
  await gate.release(json(detail({ items: [voice, sort] })))
  await noDialog()
  expect(writes()).toEqual([DELETE('i1'), DELETE('i3')])
  expect(pageStatus()).not.toBeNull()
  await focused(() => editButton())
  await screen.findByText('1 item')
})

test('[web-homework/R5-S6] The fields go before the removals', async () => {
  // given a changed title, a marked item and the PATCH held
  const gate = held()
  backend({ [PATCH]: gate.route })
  await openDialog()
  type(titleField(), 'Week one')
  mark(0)

  // when "Save" is pressed
  press()

  // then only the PATCH, and the DELETE after its 200
  await waitFor(() => expect(writes()).toEqual([PATCH]))
  await gate.release(json(detail()))
  await noDialog()
  expect(writes()).toEqual([PATCH, DELETE('i1')])
})

test('[web-homework/R5-S7] The last remaining item cannot be removed', async () => {
  // given one item
  backend({ [GET]: () => json(detail({ items: [fill] })) })
  await openDialog()

  // then "Remove" is disabled and says why
  const remove = rowButton(0) as HTMLButtonElement
  expect(remove.disabled).toBe(true)
  const reason = document.getElementById(
    remove.getAttribute('aria-describedby')!,
  )!
  expect(reason.textContent).toBe(d.lastItem)
  cleanup()

  // given two items
  fetchMock.mockReset()
  backend()
  await openDialog()
  expect(inDialog().queryByText(d.lastItem)).toBeNull()

  // when the first is marked
  mark(0)

  // then the second's "Remove" is disabled with the reason
  expect((rowButton(1) as HTMLButtonElement).disabled).toBe(true)
  expect(rowButton(1).getAttribute('aria-describedby')).toBe(
    inDialog().getByText(d.lastItem).id,
  )

  // and "Undo" enables it and takes the reason away
  mark(0)
  expect((rowButton(1) as HTMLButtonElement).disabled).toBe(false)
  expect(rowButton(1).getAttribute('aria-describedby')).toBeNull()
  expect(inDialog().queryByText(d.lastItem)).toBeNull()
})

test('[web-homework/R5-S8] Cancel, the close button and Escape discard the edits', async () => {
  const ways = {
    cancel: () => fireEvent.click(button(d.cancel)),
    close: () => fireEvent.click(button(en.ui.closeDialog)),
    escape: () =>
      fireEvent(dialog(), new Event('cancel', { cancelable: true })),
  }
  for (const way of Object.values(ways)) {
    // given a changed title and a marked item
    fetchMock.mockReset()
    backend()
    await openDialog()
    type(titleField(), 'Changed')
    mark(0)

    // when the dialog is left
    way()

    // then no question, no write, and focus on "Edit"
    await noDialog()
    await focused(() => editButton())
    expect(writes()).toEqual([])
    expect(count(LIST)).toBe(1)

    // and the reopened dialog reads again and shows the stored values
    pressEdit()
    await within(dialog()).findByRole('list', { name: d.items })
    expect(count(GET)).toBe(2)
    expect(titleField().value).toBe('Week 1')
    expect(inDialog().queryByText(d.willRemove)).toBeNull()
    cleanup()
  }
})

test('[web-homework/R5-S9] A reload with unsaved edits warns', async () => {
  const warns = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }
  const runs: [() => void, boolean][] = [
    [() => type(titleField(), 'Changed'), true],
    [() => mark(0), true],
    [() => undefined, false],
    [
      () => {
        type(titleField(), 'Changed')
        fireEvent.click(button(d.cancel))
      },
      false,
    ],
  ]
  for (const [edit, expected] of runs) {
    fetchMock.mockReset()
    backend()
    await openDialog()
    edit()
    expect(warns()).toBe(expected)
    cleanup()
  }
})

test('[web-homework/R5-S10] While saving, the dialog is locked', async () => {
  // given changes and the request held
  const gate = held()
  backend({ [PATCH]: gate.route })
  await openDialog()
  type(titleField(), 'Changed')
  mark(0)

  // when "Save" is pressed twice, then Escape and the close button
  const submit = save()
  fireEvent.click(submit)
  fireEvent.click(submit)
  const escape = new Event('cancel', { cancelable: true })
  fireEvent(dialog(), escape)
  fireEvent.click(button(en.ui.closeDialog))

  // then the busy state, and one request
  const saving = button(d.saving)
  expect(saving.getAttribute('aria-busy')).toBe('true')
  // the idle label keeps its place, so the width does not change
  expect(saving.textContent).toBe(d.save + d.saving)
  for (const field of [titleField(), instruction(), due()]) {
    expect(field.disabled).toBe(true)
  }
  expect((rowButton(0) as HTMLButtonElement).disabled).toBe(true)
  expect((rowButton(1) as HTMLButtonElement).disabled).toBe(true)
  expect(button(d.cancel).disabled).toBe(true)
  expect(button(en.ui.closeDialog).disabled).toBe(true)
  expect(writes()).toEqual([PATCH])
  await gate.release(json(detail()))
  await noDialog()
})

test('[web-homework/R5-S11] Leaving the page stops the requests', async () => {
  for (const run of ['delete', 'patch']) {
    // given a held request with more to send
    fetchMock.mockReset()
    const gate = held()
    backend({
      [GET]: () => json(detail({ items: [fill, voice, sort] })),
      [run === 'patch' ? PATCH : DELETE('i1')]: gate.route,
    })
    await openDialog()
    if (run === 'patch') type(titleField(), 'Changed')
    mark(0)
    if (run === 'delete') mark(1)
    press()
    await waitFor(() => expect(writes()).toHaveLength(1))

    // when the teacher goes Back and the request then answers
    await act(async () => void (await router.navigate!(-1)))
    await gate.release(json(detail()))

    // then nothing more is sent or said
    expect(writes()).toHaveLength(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(pageStatus()).toBeNull()
    expect(alerts()).not.toContain(h.errors.gone)
    expect(alerts()).not.toContain(d.noAnswer)
    cleanup()
  }
})

test('[web-homework/R5-S12] Field errors stand under their fields', async () => {
  // given a PATCH that refuses two fields
  backend({
    [PATCH]: () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'title', code: 'TOO_LONG' },
        { field: 'instruction', code: 'TOO_LONG' },
      ]),
  })
  await openDialog()
  type(titleField(), 'Changed')
  mark(0)

  // when "Save" is pressed
  press()

  // then each field shows its error and the first has focus
  await focused(titleField)
  for (const field of [titleField(), instruction()]) {
    expect(field.getAttribute('aria-invalid')).toBe('true')
    const message = document.getElementById(
      field.getAttribute('aria-describedby')!,
    )!
    expect(message.textContent).toBe(en.fieldErrors.TOO_LONG)
  }
  expect(titleField().value).toBe('Changed')
  expect(rowButton(0).textContent).toBe(d.undo)
  expect(writes()).toEqual([PATCH])
})

test('[web-homework/R5-S13] A date that is not complete is not sent', async () => {
  const half = () =>
    Object.defineProperty(due(), 'validity', { value: { badInput: true } })
  const runs: [string | null, () => void][] = [
    [
      '2026-03-20',
      () => {
        half()
        type(due(), '')
      },
    ],
    ['2026-03-20', () => type(due(), '12026-03-20')],
    [null, half],
  ]
  for (const [stored, edit] of runs) {
    fetchMock.mockReset()
    backend({ [GET]: () => json(detail({ dueDate: stored })) })
    await openDialog()
    edit()

    // when "Save" is pressed
    press()

    // then the message under the date, focus there, nothing sent
    await focused(due)
    const message = inDialog().getByText(en.homeworkDialog.badDate)
    expect(due().getAttribute('aria-describedby')).toContain(
      message.closest('[id]')!.id,
    )
    expect(writes()).toEqual([])
    cleanup()
  }
})

test('[web-homework/R5-S14] The homework became locked', async () => {
  const locked = () => problem(409, 'HOMEWORK_LOCKED')
  const sent = (itemCount: number) => () =>
    json([entry({ status: 'on review', itemCount }), other])
  const expectLocked = async (items: string) => {
    await noDialog()
    await screen.findByText(h.errors.locked)
    expect(alerts()).toEqual([h.errors.locked])
    await focused(h1)
    await screen.findByText(en.homework.status.onReview)
    const row = screen.getByRole('row', { name: /Week 1/ })
    expect(row.textContent).toContain(items)
    expect(within(row).queryByRole('button')).toBeNull()
    expect(count(LIST)).toBe(2)
  }

  // the PATCH is refused
  backend({ [PATCH]: locked, [LIST]: inTurn(() => json([entry()]), sent(2)) })
  await openDialog()
  type(titleField(), 'Changed')
  mark(0)
  press()
  await expectLocked('2 items')
  expect(writes()).toEqual([PATCH])
  cleanup()

  // the second DELETE is refused
  fetchMock.mockReset()
  backend({
    [GET]: () => json(detail({ items: [fill, voice, sort, match] })),
    [DELETE('i1')]: holding(voice, sort, match),
    [DELETE('i2')]: locked,
    [LIST]: inTurn(() => json([entry({ itemCount: 4 })]), sent(3)),
  })
  await openDialog()
  for (const at of [0, 1, 2]) mark(at)
  press()
  await expectLocked('3 items')
  expect(writes()).toEqual([DELETE('i1'), DELETE('i2')])
  cleanup()

  // the homework is read as locked
  for (const status of ['on review', 'returned', 'completed']) {
    fetchMock.mockReset()
    backend({
      [GET]: () => json(detail({ status })),
      [LIST]: inTurn(
        () => json([entry()]),
        () => json([entry({ status })]),
      ),
    })
    await showList()
    pressEdit()
    expect(inDialog().queryByRole('textbox')).toBeNull()
    await noDialog()
    await screen.findByText(h.errors.locked)
    await focused(h1)
    expect(screen.queryByRole('button', { name: 'Edit: Week 1' })).toBeNull()
    expect(count(LIST)).toBe(2)
    expect(writes()).toEqual([])
    cleanup()
  }
})

test('[web-homework/R5-S15] The homework no longer exists', async () => {
  const gone = () => problem(404)
  const afterOpen = (then: Route) => inTurn(() => json(detail()), then)

  for (const run of ['patch', 'delete', 'list gone']) {
    fetchMock.mockReset()
    backend({
      [PATCH]: gone,
      [DELETE('i1')]: gone,
      [GET]: afterOpen(gone),
      [LIST]: inTurn(
        () => json([entry(), other]),
        run === 'list gone' ? gone : () => json([other]),
      ),
    })
    await openDialog()
    if (run === 'delete') mark(0)
    else type(titleField(), 'Changed')
    press()
    await noDialog()
    await focused(h1)
    if (run === 'list gone') {
      await screen.findByText(en.lessonAccess.notAssigned)
      expect(screen.queryByText(h.errors.gone)).toBeNull()
      expect(screen.queryByRole('table')).toBeNull()
      expect(h1().textContent).toBe(h.titleFallback)
    } else {
      await screen.findByText(h.errors.gone)
      await waitFor(() => expect(count(LIST)).toBe(2))
    }
    cleanup()
  }

  // a homework that is still there: the usual message
  const stays: [Route, string][] = [
    [() => json(detail()), en.errors.NOT_FOUND],
    [offline, d.noAnswer],
    [() => problem(502, 'BAD_GATEWAY'), d.noAnswer],
    [() => problem(403, 'FORBIDDEN'), en.errors.FORBIDDEN],
  ]
  for (const [read, message] of stays) {
    fetchMock.mockReset()
    backend({ [PATCH]: gone, [GET]: afterOpen(read) })
    await openDialog()
    type(titleField(), 'Changed')
    mark(0)
    press()
    await dialogAlert(message)
    expect(titleField().value).toBe('Changed')
    expect(rowButton(0).textContent).toBe(d.undo)
    await focused(save)
    expect(writes()).toEqual([PATCH])
    // the 404 leaves the list stale, so "Cancel" reads it again
    fireEvent.click(button(d.cancel))
    await noDialog()
    await waitFor(() => expect(count(LIST)).toBe(2))
    cleanup()
  }

  // a homework that lost an item the teacher keeps: the save stops and shows it as read
  fetchMock.mockReset()
  backend({ [PATCH]: gone, [GET]: afterOpen(holding(fill)) })
  await openDialog()
  type(titleField(), 'Changed')
  mark(0)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([PATCH])
  expect(titleField().value).toBe('Changed')
  expect(rows()).toHaveLength(1)
  expect(rows()[0].textContent).toContain('Fill the gaps')
  expect(rowButton(0).textContent).toBe(d.remove)
  expect(inDialog().queryByText(d.willRemove)).toBeNull()
})

test('[web-homework/R5-S16] A retry after a removal with no answer', async () => {
  const three = () => json(detail({ items: [fill, voice, sort] }))
  const without = () => json(detail({ items: [voice, sort] }))
  // the title changed, two items marked, the first DELETE with no answer
  async function lose(routes: Record<string, Route> = {}) {
    fetchMock.mockReset()
    backend({
      [GET]: three,
      [PATCH]: inTurn(three, without),
      [DELETE('i1')]: offline,
      [DELETE('i2')]: holding(sort),
      ...routes,
    })
    await openDialog()
    type(titleField(), 'Changed')
    mark(0)
    mark(1)
    press()
    await dialogAlert(d.noAnswer)
    await focused(save)
    expect(writes()).toEqual([PATCH, DELETE('i1')])
    expect(rowButton(0).textContent).toBe(d.undo)
    expect(rowButton(1).textContent).toBe(d.undo)
  }

  // the second press: the PATCH again, and the second DELETE alone
  const gate = held()
  await lose({ [DELETE('i2')]: gate.route })
  press()
  await waitFor(() =>
    expect(writes()).toEqual([PATCH, DELETE('i1'), PATCH, DELETE('i2')]),
  )
  expect(bodyOf(PATCH, 1).title).toBe('Changed')
  expect(rows()).toHaveLength(2)
  await gate.release(json(detail({ items: [sort] })))
  await noDialog()
  expect(pageStatus()).not.toBeNull()
  cleanup()

  // "Undo" on the removed item: the save stops
  await lose()
  mark(0)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([PATCH, DELETE('i1'), PATCH])
  expect(rows()).toHaveLength(2)
  expect(rows()[0].textContent).toContain('Voice recording')
  expect(inDialog().queryByText(d.willRemove)).toBeNull()
  cleanup()

  // two items: the other one, now marked, is not removed
  fetchMock.mockReset()
  backend({
    [PATCH]: inTurn(
      () => json(detail()),
      () => json(detail({ items: [voice] })),
    ),
    [DELETE('i1')]: offline,
  })
  await openDialog()
  type(titleField(), 'Changed')
  mark(0)
  press()
  await dialogAlert(d.noAnswer)
  mark(0)
  mark(1)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([PATCH, DELETE('i1'), PATCH])
  expect(rows()).toHaveLength(1)
  expect(rowButton(0).textContent).toBe(d.remove)
  expect((rowButton(0) as HTMLButtonElement).disabled).toBe(true)
  cleanup()

  // no save left unanswered: a 404 for a removed item, and the save goes on
  fetchMock.mockReset()
  backend({
    [GET]: inTurn(three, without),
    [DELETE('i1')]: () => problem(404),
    [DELETE('i2')]: holding(sort),
  })
  await openDialog()
  mark(0)
  mark(1)
  press()
  await noDialog()
  expect(writes()).toEqual([DELETE('i1'), DELETE('i2')])
  expect(pageStatus()).not.toBeNull()
  cleanup()

  // an unmarked item went too: the save stops
  fetchMock.mockReset()
  backend({
    [GET]: inTurn(three, () => json(detail({ items: [voice] }))),
    [DELETE('i1')]: () => problem(404),
  })
  await openDialog()
  mark(0)
  mark(1)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([DELETE('i1')])
  expect(rows()).toHaveLength(1)
  expect(rows()[0].textContent).toContain('Voice recording')
  expect(rowButton(0).textContent).toBe(d.remove)
  cleanup()

  // a DELETE answered 200 without a kept item: no further DELETE
  fetchMock.mockReset()
  backend({ [GET]: three, [DELETE('i1')]: holding(voice) })
  await openDialog()
  mark(0)
  mark(1)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([DELETE('i1')])
  expect(rows()).toHaveLength(1)
  expect(rows()[0].textContent).toContain('Voice recording')
  expect(rowButton(0).textContent).toBe(d.remove)
  cleanup()

  // a PATCH answered 200 without a kept item: no DELETE at all
  fetchMock.mockReset()
  backend({ [GET]: three, [PATCH]: holding(fill, voice) })
  await openDialog()
  type(titleField(), 'Changed')
  mark(0)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([PATCH])
  expect(rows()).toHaveLength(2)
  expect(inDialog().queryByText(d.willRemove)).toBeNull()
  cleanup()

  // marked items missing from a 200 count as removed
  fetchMock.mockReset()
  backend({ [GET]: three, [DELETE('i1')]: holding(sort) })
  await openDialog()
  mark(0)
  mark(1)
  press()
  await noDialog()
  expect(writes()).toEqual([DELETE('i1')])
  expect(pageStatus()).not.toBeNull()
  cleanup()

  // a DELETE answered 404, the item still there but a kept one gone: the save stops
  fetchMock.mockReset()
  backend({
    [GET]: inTurn(three, () => json(detail())),
    [DELETE('i1')]: () => problem(404),
  })
  await openDialog()
  mark(0)
  press()
  await dialogAlert(d.itemGone)
  await focused(save)
  expect(writes()).toEqual([DELETE('i1')])
  expect(rows()).toHaveLength(2)
  expect(rows()[0].textContent).toContain('Fill the gaps')
  expect(rows()[1].textContent).toContain('Voice recording')
  expect(rowButton(0).textContent).toBe(d.remove)
  expect(rowButton(1).textContent).toBe(d.remove)
  expect(inDialog().queryByText(d.willRemove)).toBeNull()
  cleanup()

  // with every kept item there, the usual message and the mark stays
  fetchMock.mockReset()
  backend({ [GET]: three, [DELETE('i1')]: () => problem(404) })
  await openDialog()
  mark(0)
  press()
  await dialogAlert(en.errors.NOT_FOUND)
  await focused(save)
  expect(writes()).toEqual([DELETE('i1')])
  expect(rows()).toHaveLength(3)
  expect(rowButton(0).textContent).toBe(d.undo)
})

test('[web-homework/R5-S17] A partial failure during the removals', async () => {
  const four = () => json(detail({ items: [fill, voice, sort, match] }))
  const refusal = () => problem(403, 'CSRF_INVALID')
  async function removeThree(routes: Record<string, Route>) {
    fetchMock.mockReset()
    backend({
      [GET]: four,
      [PATCH]: four,
      [DELETE('i1')]: holding(voice, sort, match),
      [DELETE('i2')]: holding(sort, match),
      [DELETE('i3')]: holding(match),
      ...routes,
    })
    await openDialog()
    for (const at of [0, 1, 2]) mark(at)
    press()
    await focused(save)
  }
  const marks = () =>
    inDialog().queryAllByRole('button', { name: /^Undo removal/ }).length

  // an answered refusal after one removal
  await removeThree({
    [DELETE('i2')]: inTurn(refusal, holding(sort, match)),
  })
  await dialogAlert(
    'Removed 1 of 3 items. The others are still in the homework. Save again to remove them.',
  )
  expect(writes()).toEqual([DELETE('i1'), DELETE('i2')])
  expect(rows()).toHaveLength(3)
  expect(marks()).toBe(2)
  press()
  await noDialog()
  expect(writes().slice(2)).toEqual([DELETE('i2'), DELETE('i3')])
  cleanup()

  // no answer for the second: the retry starts with a PATCH
  await removeThree({
    [DELETE('i2')]: inTurn(
      () => problem(500, 'INTERNAL_ERROR'),
      holding(sort, match),
    ),
    [PATCH]: holding(voice, sort, match),
  })
  await dialogAlert(d.noAnswer)
  expect(rows()).toHaveLength(3)
  expect(marks()).toBe(2)
  press()
  await noDialog()
  expect(writes().slice(2)).toEqual([PATCH, DELETE('i2'), DELETE('i3')])
  cleanup()

  // nothing removed: the client's usual message
  await removeThree({
    [DELETE('i1')]: inTurn(refusal, holding(voice, sort, match)),
  })
  await dialogAlert(en.errors.CSRF_INVALID)
  expect(marks()).toBe(3)
  press()
  await noDialog()
  expect(writes().slice(1)).toEqual([DELETE('i1'), DELETE('i2'), DELETE('i3')])
  cleanup()

  // closing instead reads the list again, after a removal or with no answer
  const failures: Record<string, Route>[] = [
    { [DELETE('i2')]: refusal },
    { [DELETE('i1')]: offline },
  ]
  for (const routes of failures) {
    await removeThree(routes)
    fireEvent.click(button(d.cancel))
    await noDialog()
    await waitFor(() => expect(count(LIST)).toBe(2))
    await focused(() => editButton())
    cleanup()
  }
  await removeThree({
    [DELETE('i2')]: refusal,
    [LIST]: inTurn(
      () => json([entry()]),
      () => problem(500, 'INTERNAL_ERROR'),
    ),
  })
  fireEvent.click(button(d.cancel))
  await noDialog()
  await screen.findByText(h.loadFailed)
  await focused(h1)
  cleanup()

  // after a saved title and a refused removal, "Cancel" reads the list again, and "Save"
  // with nothing left to send says that the homework was saved
  for (const leave of ['cancel', 'save']) {
    fetchMock.mockReset()
    backend({ [DELETE('i1')]: refusal })
    await openDialog()
    type(titleField(), 'Changed')
    mark(0)
    press()
    await dialogAlert(en.errors.CSRF_INVALID)
    await focused(save)
    expect(writes()).toEqual([PATCH, DELETE('i1')])
    if (leave === 'cancel') {
      fireEvent.click(button(d.cancel))
    } else {
      mark(0)
      press()
    }
    await noDialog()
    await waitFor(() => expect(count(LIST)).toBe(2))
    await focused(() => editButton())
    expect(writes()).toHaveLength(2)
    if (leave === 'cancel') expect(pageStatus()).toBeNull()
    else expect(pageStatus()).not.toBeNull()
    cleanup()
  }
})

test('[web-homework/R5-S18] No answer to the change of the fields', async () => {
  const bad = () => problem(502, 'BAD_GATEWAY')
  async function lose(answer: Route) {
    fetchMock.mockReset()
    backend({ [PATCH]: inTurn(answer, () => json(detail())) })
    await openDialog()
    type(titleField(), 'Changed')
    mark(0)
    press()
    await dialogAlert(d.noAnswer)
    await focused(save)
    expect(writes()).toEqual([PATCH])
    expect(titleField().value).toBe('Changed')
    expect(rowButton(0).textContent).toBe(d.undo)
  }

  for (const answer of [offline, bad]) {
    // the second press sends the PATCH again, then the DELETE
    await lose(answer)
    press()
    await noDialog()
    expect(writes()).toEqual([PATCH, PATCH, DELETE('i1')])
    cleanup()

    // the old title typed back: the PATCH still goes
    await lose(answer)
    type(titleField(), 'Week 1')
    mark(0)
    press()
    await noDialog()
    expect(writes()).toEqual([PATCH, PATCH])
    expect(bodyOf(PATCH, 1)).toEqual({
      title: 'Week 1',
      instruction: 'Do both',
      dueDate: '2026-03-20',
    })
    expect(pageStatus()).not.toBeNull()
    cleanup()

    // "Cancel" instead reads the list again
    await lose(answer)
    fireEvent.click(button(d.cancel))
    await noDialog()
    await waitFor(() => expect(count(LIST)).toBe(2))
    await focused(() => editButton())
    cleanup()
  }

  // an item DELETE answered 200 with a body that cannot be read: the outcome is unknown
  fetchMock.mockReset()
  backend({
    [DELETE('i1')]: inTurn(
      () => new Response(null, { status: 200 }),
      holding(voice),
    ),
  })
  await openDialog()
  mark(0)
  press()
  await dialogAlert(d.noAnswer)
  await focused(save)
  expect(rowButton(0).textContent).toBe(d.undo)
  press()
  await noDialog()
  expect(writes()).toEqual([DELETE('i1'), PATCH, DELETE('i1')])
  cleanup()

  await lose(offline)
  const read = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    String(url).endsWith('/homework')
      ? Promise.resolve(json([other]))
      : read(url, init),
  )
  fireEvent.click(button(d.cancel))
  await noDialog()
  await focused(h1)
})

test('[web-homework/R5-S19] A removal that answers 204', async () => {
  // given a homework whose other item was deleted elsewhere
  const gate = held()
  backend({
    [DELETE('i1')]: () => new Response(null, { status: 204 }),
    [LIST]: inTurn(() => json([entry(), other]), gate.route),
  })
  await openDialog()
  mark(0)

  // when "Save" is pressed
  press()

  // then the row is gone at once, the status shows and the next row's "Edit" has focus
  await noDialog()
  expect(screen.queryByRole('button', { name: 'Edit: Week 1' })).toBeNull()
  expect(screen.getByText(h.deleted).closest('[role="status"]')).not.toBeNull()
  await focused(() => editButton('Week 2'))
  expect(count(LIST)).toBe(2)
  await gate.release(json([other]))
  expect(document.activeElement).toBe(editButton('Week 2'))
})

test('[web-homework/R5-S25] The session ends in a dialog', async () => {
  const ended = () => problem(401, 'UNAUTHENTICATED')
  const runs: [string, (() => void) | undefined][] = [
    [GET, undefined],
    [
      PATCH,
      () => {
        type(titleField(), 'Changed')
        mark(0)
      },
    ],
    [
      DELETE('i1'),
      () => {
        mark(0)
        mark(1)
      },
    ],
  ]
  for (const [request, edit] of runs) {
    fetchMock.mockReset()
    backend({
      [GET]: () => json(detail({ items: [fill, voice, sort] })),
      [request]: ended,
    })
    await showList()
    pressEdit()
    if (edit) {
      await within(dialog()).findByRole('list', { name: d.items })
      edit()
      press()
    }

    // then the session-ended flow runs, and nothing more is sent
    expect(
      await screen.findByRole('heading', { level: 1, name: en.login.title }),
    ).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(writes()).toEqual(request === GET ? [] : [request])
    cleanup()
  }
})
