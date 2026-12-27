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
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import en from '../i18n/en.json'
import { watchCallerReads } from '../test-caller-read'
import { FakeEventSource } from '../test-eventsource'
import { unanswered } from '../test-unanswered'
import { setWide } from '../test-viewport'

// The "Add students" dialog of a running live lesson (web-live-lesson R17).

const fetchMock = vi.fn()

beforeEach(async () => {
  await i18next.changeLanguage('en')
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

type Route = (signal?: AbortSignal) => Response | Promise<Response>

const problem = (status: number, code = 'X', errors?: unknown[]) =>
  new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const failing = () => problem(500, 'INTERNAL_ERROR')
const missing = () => problem(404, 'NOT_FOUND')
const tooLong = () =>
  problem(400, 'VALIDATION_FAILED', [{ field: 'studentIds', code: 'TOO_LONG' }])
const offline = () => Promise.reject(new TypeError('Failed to fetch'))
const noContent = () => new Response(null, { status: 204 })
const json =
  (body: unknown): Route =>
  () =>
    Response.json(body)

// Answers each request with the next route, the last one for all that follow.
const inTurn = (...routes: Route[]): Route => {
  let n = 0
  return (signal) => routes[Math.min(n++, routes.length - 1)](signal)
}

function gate(answer: Route) {
  let release: () => void = () => undefined
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: (async (signal) => {
      await wait
      return answer(signal)
    }) as Route,
    release: () => act(async () => release()),
  }
}

type Participant = { studentId: string; name: string }
const ANNA = { studentId: 'a', name: 'Анна Петрова' }
const BORIS = { studentId: 'b', name: 'Борис Ёлкин' }
const VERA = { studentId: 'v', name: 'Вера Щукина' }
const GLEB = { studentId: 'g', name: 'Глеб Жуков' }
const DARIA = { studentId: 'd', name: 'Дарья Фёдорова' }

// `count` students who are in, for a session that has that many.
const many = (count: number): Participant[] =>
  Array.from({ length: count }, (_, n) => ({
    studentId: `s${n}`,
    name: `Student ${n}`,
  }))

const row = ({ studentId, name }: Participant, open = true) => ({
  id: studentId,
  name,
  open,
})
// The course's students in name order: the two who are in, then three to add.
const STUDENTS = [
  row(ANNA),
  row(BORIS),
  row(VERA),
  row(GLEB, false),
  row(DARIA),
]
// Three open students to add.
const OPEN3 = [row(VERA), row(GLEB), row(DARIA)]

const session = (participants: Participant[] = [ANNA, BORIS]) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants,
})
const ENDED_SESSION = { ...session(), endedAt: '2026-03-02T10:00:00Z' }
const FOUR = session([ANNA, BORIS, VERA, DARIA])

const SESSION = 'teacher/live-sessions/s1'
const PRESENCE = `${SESSION}/presence`
const ADD = `POST ${SESSION}/participants`
const LIST = 'teacher/courses/c1/lessons/l1/students'
const ACCESS = 'PUT teacher/courses/c1/students/g/lessons/l1/access'
const P = 'teacher/courses/c1/lessons/l1/parts'

const everybody = [ANNA, BORIS, VERA, GLEB, DARIA]

// Every route answers its default unless the test replaces it. A route is named by its path,
// with the method first where it is not GET.
function backend(routes: Record<string, Route> = {}) {
  const all: Record<string, Route> = {
    me: json({
      id: '1',
      name: 'Tess Teacher',
      email: 't@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
      nativeLanguage: 'en',
    }),
    languages: json([{ code: 'en', content: false }]),
    [SESSION]: json(session()),
    [PRESENCE]: json({
      participants: everybody.map((each) => ({ ...each, connected: false })),
      teacherConnected: true,
    }),
    [ADD]: json(FOUR),
    [LIST]: json(STUDENTS),
    [ACCESS]: noContent,
    'teacher/courses/c1': json({
      id: 'c1',
      title: 'Русский A2',
      instructionLanguage: 'en',
      targetLanguage: 'ru',
    }),
    'teacher/courses/c1/lessons': json([
      { id: 'l1', title: 'Прошедшее время', position: 1 },
    ]),
    [P]: json([]),
    ...routes,
  }
  const mine: string[] = []
  answered = mine
  const seen = watchCallerReads((url) => mine.push(url))
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const method = init?.method ?? 'GET'
    const key = method === 'GET' ? path : `${method} ${path}`
    const route = all[key] ?? (() => problem(404, 'NOT_FOUND'))
    return Promise.resolve(route(init?.signal ?? undefined)).then((response) =>
      seen(response, key),
    )
  })
}

// The requests whose answer bodies the page has read, for the current `backend`.
let answered: string[] = []

// Releases a held answer and waits until the page has read its body, so that what follows the
// answer has happened.
async function release(
  held: { release: () => Promise<void> },
  key: string,
  times = 1,
) {
  await held.release()
  await waitFor(() =>
    expect(answered.filter((other) => other === key)).toHaveLength(times),
  )
  await act(async () => {})
}

const calls = (key: string) => {
  const [method, path] = key.includes(' ') ? key.split(' ') : ['GET', key]
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).split('?')[0] === `/api/${path}` &&
      ((init as RequestInit | undefined)?.method ?? 'GET') === method,
  )
}
const sentIds = (n = 0) =>
  (
    JSON.parse(String((calls(ADD)[n][1] as RequestInit).body)) as {
      studentIds: string[]
    }
  ).studentIds

const stream = () => FakeEventSource.instances.at(-1)!
const emit = (name: string, data: unknown) =>
  act(async () => stream().emit(name, data))
const added = (studentId: string) => emit('participant-added', { studentId })
const removed = (studentId: string) =>
  emit('participant-removed', { studentId })
const emitEnded = () =>
  emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })
const emitState = (participants: Participant[]) =>
  emit('state', {
    sessionId: 's1',
    lessonId: 'l1',
    endedAt: null,
    partId: null,
    itemId: null,
    presence: {
      teacherConnected: true,
      participants: participants.map(({ studentId }) => ({
        studentId,
        connected: false,
      })),
    },
  })

// The running page after `state`, with `participants` in the session.
async function running(
  participants: Participant[] = [ANNA, BORIS],
  routes: Record<string, Route> = {},
) {
  backend({ [SESSION]: json(session(participants)), ...routes })
  setWide(true)
  const view = render(
    <MemoryRouter initialEntries={['/teacher/live/s1']}>
      <App />
    </MemoryRouter>,
    { onCaughtError },
  )
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  await screen.findByRole('button', { name: ADD_NAME() })
  await emitState(participants)
  return view
}

function reset() {
  cleanup()
  fetchMock.mockReset()
  FakeEventSource.instances = []
}

const ADD_NAME = () => i18next.t('live.add.action')
const panel = () =>
  screen.getByRole('region', { name: i18next.t('courseStudents.title') })
const addStudents = () => screen.getByRole('button', { name: ADD_NAME() })
const noAddStudents = () =>
  expect(screen.queryByRole('button', { name: ADD_NAME() })).toBeNull()
const names = () =>
  Array.from(
    panel().querySelectorAll('ul > li'),
    (each) => each.firstElementChild!.textContent,
  )
const h1 = () => screen.getByRole('heading', { level: 1 })
const dialog = () => screen.getByRole('dialog', { name: ADD_NAME() })
const noDialog = () => expect(screen.queryByRole('dialog')).toBeNull()
const inDialog = () => within(dialog())
const click = (element: Element) => act(async () => fireEvent.click(element))
// Takes the focus off a control that a pending request has disabled, as a browser does; jsdom
// keeps it there. Safari leaves it on the dialog itself.
const dropFocus = () =>
  act(() => {
    dialog().tabIndex = -1
    dialog().focus()
  })
// Presses as a keyboard does: the control has the focus.
const press = (element: HTMLElement) => {
  act(() => element.focus())
  return click(element)
}
const button = (name: string) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const noButton = (name: string) =>
  expect(inDialog().queryByRole('button', { name })).toBeNull()
const cancel = () => button(i18next.t('live.start.cancel'))
const submit = () => button(i18next.t('live.add.submit'))
const noSubmit = () => noButton(i18next.t('live.add.submit'))
const box = (name: string) =>
  inDialog().getByRole<HTMLInputElement>('checkbox', { name })
const boxes = () => inDialog().queryAllByRole<HTMLInputElement>('checkbox')
const listed = () => boxes().map((each) => each.closest('label')!.textContent)
const ticked = () => listed().filter((name) => box(name).checked)
const tick = async (...students: Participant[]) => {
  for (const { name } of students) await click(box(name))
}
const dialogText = () => dialog().textContent
const alerts = () =>
  inDialog()
    .queryAllByRole('alert')
    .map((each) => each.textContent)
// The texts of the dialog's live region and hint and of the page's status regions.
const statuses = () =>
  screen.getAllByRole('status').map((each) => each.textContent)
const hint = () =>
  inDialog().queryByRole('group')!.querySelector('legend + p')?.textContent
const focused = () => document.activeElement

// Opens the dialog and waits for its list.
async function opened() {
  await press(addStudents())
  await waitFor(() =>
    expect(inDialog().queryByText(i18next.t('ui.loading'))).toBeNull(),
  )
}

const LOAD_FAILED = en.live.start.loadFailed
const CHANGED = en.live.add.changed
const EVERYONE = en.live.add.everyone
const FULL = en.live.add.full
const CHOOSE = en.live.start.choose
const DONE = (count: number) => `Students added: ${count}.`
const UP_TO = (count: number) =>
  `You can choose up to ${count} more student${count === 1 ? '' : 's'}.`
const ENDED = en.live.ended
const TRY_AGAIN = en.ui.tryAgain
const openFor = (name: string) => `Open the lesson: ${name}`

const ended = () => {
  noDialog()
  expect(screen.getByText(ENDED)).toBeTruthy()
  noAddStudents()
  expect(focused()).toBe(h1())
  expect(
    statuses().filter((text) => /Students added/.test(text ?? '')),
  ).toEqual([])
  expect(screen.queryByRole('alert')).toBeNull()
}

test('[web-live-lesson/R17-S1] The button and its place', async () => {
  await running()

  const add = addStudents()
  const heading = within(panel()).getByRole('heading', { level: 2 })
  const list = panel().querySelector('ul')!
  expect(add.querySelector('svg')).toBeTruthy()
  expect(add.className).toContain('quiet')
  expect(
    heading.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    add.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(calls(LIST)).toHaveLength(0)

  await removed('a')
  await removed('b')
  const empty = within(panel()).getByText(en.live.noStudents)
  expect(
    addStudents().compareDocumentPosition(empty) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  reset()

  // Not while a student's answers are open.
  await running([ANNA, BORIS], {
    [P]: json([
      {
        id: 'p1',
        title: 'Разминка',
        position: 1,
        createdAt: '',
        updatedAt: '',
      },
    ]),
    [`${P}/p1/items`]: json([
      {
        id: 'i2',
        type: 'gap-fill',
        title: 'Пропуски',
        payload: {
          segments: [
            { type: 'text', text: 'Я ' },
            { type: 'gap', acceptedAnswers: ['читал'] },
          ],
        },
        position: 1,
        version: 1,
        createdAt: '',
        updatedAt: '',
      },
    ]),
    'teacher/courses/c1/students/a/lessons/l1/answers': json([]),
    'teacher/courses/c1/students/b/lessons/l1/answers': json([]),
  })
  await click(
    await screen.findByRole('button', { name: 'Answers: Анна Петрова' }),
  )
  noAddStudents()
  await click(screen.getByRole('button', { name: en.live.answers.back }))
  expect(addStudents()).toBeTruthy()
  reset()

  backend({ [SESSION]: json(ENDED_SESSION) })
  render(
    <MemoryRouter initialEntries={['/teacher/live/s1']}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByText(ENDED)
  noAddStudents()
  reset()

  backend({ [SESSION]: missing })
  render(
    <MemoryRouter initialEntries={['/teacher/live/s1']}>
      <App />
    </MemoryRouter>,
  )
  await screen.findByText(en.live.notFound)
  noAddStudents()
})

test('[web-live-lesson/R17-S2] The dialog opens with nothing ticked', async () => {
  const read = gate(json(STUDENTS))
  await running([ANNA, BORIS], { [LIST]: read.route })

  await press(addStudents())

  expect(inDialog().getByText('Loading…')).toBeTruthy()
  expect(focused()).toBe(cancel())
  expect(submit().disabled).toBe(true)

  await release(read, LIST)

  expect(inDialog().getByRole('group', { name: 'Students' })).toBeTruthy()
  expect(listed()).toEqual([VERA.name, GLEB.name, DARIA.name])
  expect(ticked()).toEqual([])
  expect(hint()).toBeUndefined()
  expect(box(GLEB.name).disabled).toBe(true)
  expect(inDialog().getByText('Closed')).toBeTruthy()
  expect(button(openFor(GLEB.name))).toBeTruthy()
  const order = inDialog()
    .getAllByRole('button')
    .map((each) => each.textContent)
  expect(order.slice(-2)).toEqual(['Cancel', 'Add'])
  expect(focused()).toBe(cancel())
})

test('[web-live-lesson/R17-S3] The list fails to load', async () => {
  const retried = gate(failing)
  await running([ANNA, BORIS], {
    [LIST]: inTurn(failing, retried.route, json(STUDENTS)),
  })

  await opened()

  expect(alerts()).toEqual([LOAD_FAILED])
  noSubmit()
  expect(button(TRY_AGAIN)).toBeTruthy()

  await press(button(TRY_AGAIN))
  await press(button(TRY_AGAIN))
  expect(calls(LIST)).toHaveLength(2)
  await release(retried, LIST, 2)

  expect(alerts()).toEqual([LOAD_FAILED])
  expect(button(TRY_AGAIN)).toBeTruthy()

  await press(button(TRY_AGAIN))

  await waitFor(() =>
    expect(listed()).toEqual([VERA.name, GLEB.name, DARIA.name]),
  )
  expect(focused()).toBe(cancel())
})

test('[web-live-lesson/R17-S4] Everyone is in, or the course has no students', async () => {
  await running([ANNA, BORIS], { [LIST]: json([row(ANNA), row(BORIS)]) })
  await opened()

  expect(inDialog().getByText(EVERYONE)).toBeTruthy()
  noSubmit()
  expect(cancel()).toBeTruthy()
  expect(boxes()).toEqual([])
  reset()

  await running([ANNA, BORIS], { [LIST]: json([]) })
  await opened()

  expect(
    inDialog().getByText('No students are assigned to this course yet.'),
  ).toBeTruthy()
  expect(
    inDialog()
      .getByRole('link', { name: 'Go to the course' })
      .getAttribute('href'),
  ).toBe('/teacher/courses/c1')
  noSubmit()
  expect(cancel()).toBeTruthy()
})

test('[web-live-lesson/R17-S5] Adding sends one request', async () => {
  const add = gate(json(FOUR))
  await running([ANNA, BORIS], { [ADD]: add.route })
  await opened()
  await tick(VERA, DARIA)
  const sending = submit()

  act(() => sending.focus())
  fireEvent.click(sending)
  fireEvent.click(sending)
  await act(async () => {})

  expect(calls(ADD)).toHaveLength(1)
  expect(sentIds()).toEqual(['v', 'd'])
  const busy = button('Adding…')
  expect(busy.disabled).toBe(true)
  const controls = dialog().querySelectorAll('button, input')
  expect(
    Array.from(controls).filter(
      (each) => !(each as HTMLButtonElement).disabled,
    ),
  ).toEqual([])
  fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))
  await click(button('Close dialog'))
  expect(dialog()).toBeTruthy()

  await release(add, ADD)

  noDialog()
  expect(names()).toEqual([ANNA.name, BORIS.name, VERA.name, DARIA.name])
  expect(focused()).toBe(addStudents())
  expect(statuses().filter((text) => text === DONE(2))).toHaveLength(1)
  const elsewhere = Array.from(
    document.querySelectorAll('[aria-live], [role="alert"], [role="log"]'),
  ).filter((each) => each.textContent?.includes(DONE(2)))
  expect(elsewhere).toEqual([])
})

test('[web-live-lesson/R17-S6] Nothing is ticked at "Add"', async () => {
  await running()
  await opened()

  await press(submit())

  expect(calls(ADD)).toHaveLength(0)
  expect(alerts()).toEqual([CHOOSE])
  expect(focused()).toBe(box(VERA.name))

  await tick(DARIA)
  expect(alerts()).toEqual([])
  reset()

  await running([ANNA, BORIS], {
    [LIST]: json([row(ANNA), row(BORIS), row(GLEB, false)]),
  })
  await opened()
  expect(submit().disabled).toBe(false)

  await press(submit())

  expect(calls(ADD)).toHaveLength(0)
  expect(alerts()).toEqual([CHOOSE])
  expect(focused()).toBe(button(openFor(GLEB.name)))
})

test('[web-live-lesson/R17-S7] Fewer places than students to add', async () => {
  await running(many(28), { [LIST]: json(OPEN3) })
  await opened()

  expect(hint()).toBe(UP_TO(2))
  expect(ticked()).toEqual([])

  await tick(VERA, GLEB)
  expect(box(DARIA.name).disabled).toBe(true)
  await tick(GLEB)
  expect(box(DARIA.name).disabled).toBe(false)
  reset()

  await running(many(29), { [LIST]: json(OPEN3) })
  await opened()
  expect(hint()).toBe(UP_TO(1))
})

test('[web-live-lesson/R17-S8] No place left', async () => {
  await running(many(30), {
    [LIST]: inTurn(
      json([row(VERA), row(GLEB, false)]),
      json([row(VERA), row(GLEB)]),
    ),
  })
  await opened()

  expect(hint()).toBe(FULL)
  expect(alerts()).toEqual([])
  expect(boxes().map((each) => each.disabled)).toEqual([true, true])
  expect(button(openFor(GLEB.name)).disabled).toBe(false)
  noSubmit()
  expect(cancel()).toBeTruthy()

  await press(button(openFor(GLEB.name)))

  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  await waitFor(() => expect(focused()).toBe(cancel()))
  expect(ticked()).toEqual([])
  expect(listed()).toEqual([VERA.name, GLEB.name])
})

test('[web-live-lesson/R17-S9] The places shrink below the ticks', async () => {
  await running(many(28), { [LIST]: json(OPEN3) })
  await opened()
  await tick(VERA, GLEB)

  await added('d')

  expect(listed()).toEqual([VERA.name, GLEB.name])
  expect(ticked()).toEqual([VERA.name, GLEB.name])

  await press(submit())

  expect(calls(ADD)).toHaveLength(0)
  expect(alerts()).toEqual([UP_TO(1)])
  expect(dialogText().split(UP_TO(1))).toHaveLength(2)
  expect(hint()).toBeUndefined()

  await tick(GLEB)
  expect(alerts()).toEqual([])
  expect(hint()).toBe(UP_TO(1))
  reset()

  // One of the ticked two is added elsewhere instead.
  await running(many(28), { [LIST]: json(OPEN3) })
  await opened()
  await tick(VERA, GLEB)
  await added('g')
  await press(submit())
  await waitFor(() => expect(calls(ADD)).toHaveLength(1))
  expect(sentIds()).toEqual(['v'])
  reset()

  await running(many(27), { [LIST]: json(OPEN3) })
  await opened()
  await tick(VERA, GLEB, DARIA)
  await added('x')
  await press(submit())
  expect(alerts()).toEqual([UP_TO(2)])
  await added('y')
  expect(alerts()).toEqual([UP_TO(1)])
  expect(calls(ADD)).toHaveLength(0)
})

test('[web-live-lesson/R17-S10] A student added elsewhere leaves the open dialog', async () => {
  await running()
  await opened()
  await tick(VERA)
  act(() => box(DARIA.name).focus())

  await added('d')

  expect(listed()).toEqual([VERA.name, GLEB.name])
  expect(ticked()).toEqual([VERA.name])
  expect(focused()).toBe(cancel())

  await removed('d')
  expect(listed()).toEqual([VERA.name, GLEB.name, DARIA.name])
  expect(ticked()).toEqual([VERA.name])
  await removed('b')
  expect(listed()).toContain(BORIS.name)
  expect(box(BORIS.name).checked).toBe(false)

  act(() => box(VERA.name).focus())
  await added('b')
  await added('v')
  await added('g')
  await added('d')
  expect(inDialog().getByText(EVERYONE)).toBeTruthy()
  expect(focused()).toBe(cancel())
  reset()

  await running()
  await opened()
  await tick(VERA)
  act(() => submit().focus())
  await added('v')
  await added('g')
  await added('d')
  expect(inDialog().getByText(EVERYONE)).toBeTruthy()
  noSubmit()
  expect(focused()).toBe(cancel())
})

test('a row added elsewhere leaves focus alone when the person moved it', async () => {
  await running()
  await opened()
  act(() => box(DARIA.name).focus())
  act(() => box(VERA.name).focus())

  await added('d')

  expect(focused()).toBe(box(VERA.name))
})

test('[web-live-lesson/R17-S11] Events while "Add" is pending', async () => {
  const add = gate(failing)
  await running([ANNA, BORIS], { [ADD]: add.route })
  await opened()
  await tick(VERA, DARIA)
  await press(submit())

  await added('v')
  await added('d')

  expect(listed()).toEqual([VERA.name, GLEB.name, DARIA.name])
  expect(ticked()).toEqual([VERA.name, DARIA.name])
  expect(button('Adding…')).toBeTruthy()
  expect(inDialog().queryByText(EVERYONE)).toBeNull()

  await release(add, ADD)

  expect(listed()).toEqual([GLEB.name])
})

test('[web-live-lesson/R17-S12] Opening the lesson for a closed student', async () => {
  const put = gate(noContent)
  const after = gate(json([row(VERA), row(GLEB), row(DARIA)]))
  await running([ANNA, BORIS], {
    [ACCESS]: put.route,
    [LIST]: inTurn(json(STUDENTS), after.route),
  })
  await opened()
  const open = button(openFor(GLEB.name))

  await press(open)

  expect(calls(ACCESS)).toHaveLength(1)
  expect(open.textContent).toContain('Opening…')
  expect(cancel().disabled).toBe(true)
  expect(button('Close dialog').disabled).toBe(true)
  expect(submit().disabled).toBe(true)
  fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))
  expect(dialog()).toBeTruthy()

  await put.release()
  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  expect(inDialog().queryByText('Loading…')).toBeNull()
  await release(after, LIST, 2)

  expect(ticked()).toEqual([GLEB.name])
  await waitFor(() => expect(focused()).toBe(box(GLEB.name)))
  reset()

  await running([ANNA, BORIS], { [ACCESS]: failing })
  await opened()
  await tick(VERA)
  await press(button(openFor(GLEB.name)))
  await waitFor(() =>
    expect(alerts()).toEqual([en.errors.INTERNAL_ERROR.toString()]),
  )
  expect(ticked()).toEqual([VERA.name])
  expect(focused()).toBe(button(openFor(GLEB.name)))
  reset()

  await running([ANNA, BORIS], { [ACCESS]: missing })
  await opened()
  await press(button(openFor(GLEB.name)))
  await waitFor(() => expect(alerts()).toEqual([CHANGED]))
  expect(calls(LIST)).toHaveLength(2)
})

test('[web-live-lesson/R17-S13] The session has ended', async () => {
  await running([ANNA, BORIS], {
    [ADD]: () => problem(409, 'LIVE_SESSION_ENDED'),
  })
  await opened()
  await tick(VERA)

  await press(submit())

  await waitFor(() => expect(screen.getByText(ENDED)).toBeTruthy())
  ended()
})

test('[web-live-lesson/R17-S14] The lesson is closed for a ticked student', async () => {
  const closed = [row(VERA), row(GLEB, false), row(DARIA)]
  const after = gate(json(closed))
  await running([ANNA, BORIS], {
    [ADD]: () => problem(409, 'LESSON_NOT_OPEN'),
    [LIST]: inTurn(json(OPEN3), after.route),
  })
  await opened()
  await tick(VERA, GLEB)

  await press(submit())

  await waitFor(() => expect(calls(LIST)).toHaveLength(2))
  expect(inDialog().queryByText('Loading…')).toBeNull()
  dropFocus()
  await release(after, LIST, 2)

  expect(calls(SESSION)).toHaveLength(1)
  expect(alerts()).toEqual([CHANGED])
  expect(ticked()).toEqual([VERA.name])
  await waitFor(() => expect(focused()).toBe(submit()))
  reset()

  await running([ANNA, BORIS], {
    [ADD]: () => problem(409, 'LESSON_NOT_OPEN'),
    [LIST]: inTurn(json(OPEN3), failing),
  })
  await opened()
  await tick(VERA)
  await press(submit())
  await waitFor(() => expect(alerts()).toEqual([LOAD_FAILED]))
  expect(button(TRY_AGAIN)).toBeTruthy()
  expect(focused()).toBe(button(TRY_AGAIN))
})

test('[web-live-lesson/R17-S15] A 404 of the add request', async () => {
  await running([ANNA, BORIS], {
    [ADD]: missing,
    [LIST]: inTurn(
      json(OPEN3),
      json([row(VERA), row(GLEB, false), row(DARIA)]),
    ),
  })
  await opened()
  await tick(VERA, GLEB)

  await press(submit())

  await waitFor(() => expect(alerts()).toEqual([CHANGED]))
  expect(calls(SESSION)).toHaveLength(2)
  expect(ticked()).toEqual([VERA.name])
  await waitFor(() => expect(focused()).toBe(submit()))
  reset()

  for (const second of [missing, json(ENDED_SESSION)]) {
    await running([ANNA, BORIS], {
      [ADD]: missing,
      [SESSION]: inTurn(json(session()), second),
    })
    await opened()
    await tick(VERA)
    await press(submit())
    await waitFor(() => expect(screen.getByText(ENDED)).toBeTruthy())
    ended()
    expect(calls(LIST)).toHaveLength(1)
    reset()
  }

  for (const again of [failing, missing]) {
    await running([ANNA, BORIS], {
      [ADD]: missing,
      [LIST]: inTurn(json(OPEN3), again, json(OPEN3)),
    })
    await opened()
    await tick(VERA)
    await press(submit())
    await waitFor(() => expect(alerts()).toEqual([LOAD_FAILED]))
    expect(button(TRY_AGAIN)).toBeTruthy()
    expect(screen.queryByText(en.live.notFound)).toBeNull()
    expect(calls(LIST)).toHaveLength(2)
    reset()
  }
})

test('[web-live-lesson/R17-S16] A 404 of the first list read', async () => {
  await running([ANNA, BORIS], { [LIST]: inTurn(missing, json(STUDENTS)) })
  await opened()

  expect(calls(SESSION)).toHaveLength(2)
  expect(calls(LIST)).toHaveLength(2)
  expect(listed()).toEqual([VERA.name, GLEB.name, DARIA.name])
  expect(alerts()).toEqual([])
  reset()

  await running([ANNA, BORIS], {
    [LIST]: inTurn(missing, missing, json(STUDENTS)),
  })
  await opened()
  expect(alerts()).toEqual([LOAD_FAILED])
  expect(button(TRY_AGAIN)).toBeTruthy()
  expect(calls(LIST)).toHaveLength(2)
  expect(screen.queryByText(en.live.notFound)).toBeNull()
  reset()

  for (const second of [missing, json(ENDED_SESSION)]) {
    await running([ANNA, BORIS], {
      [LIST]: missing,
      [SESSION]: inTurn(json(session()), second),
    })
    await press(addStudents())
    await waitFor(() => expect(screen.getByText(ENDED)).toBeTruthy())
    ended()
    expect(calls(LIST)).toHaveLength(1)
    reset()
  }
})

test('[web-live-lesson/R17-S17] Too many students for the server', async () => {
  const known = many(28)
  const grown = [...known, DARIA]
  const read = gate(json(session(grown)))
  await running(known, {
    [ADD]: tooLong,
    [LIST]: json(OPEN3),
    [SESSION]: inTurn(json(session(known)), read.route),
    [PRESENCE]: json({ participants: [], teacherConnected: true }),
  })
  await opened()
  await tick(VERA, GLEB)

  await press(submit())
  await waitFor(() => expect(calls(SESSION)).toHaveLength(2))
  dropFocus()
  await release(read, SESSION, 2)

  expect(names()).toHaveLength(29)
  expect(names()).toContain(DARIA.name)
  expect(listed()).toEqual([VERA.name, GLEB.name])
  expect(calls(LIST)).toHaveLength(1)
  expect(alerts()).toEqual([UP_TO(1)])
  expect(hint()).toBeUndefined()
  expect(ticked()).toEqual([VERA.name, GLEB.name])
  expect(focused()).toBe(submit())

  await removed('s0')

  expect(alerts()).toEqual([UP_TO(2)])
  expect(hint()).toBeUndefined()
})

test('a refused add whose session read fails keeps the places the page knows', async () => {
  await running(many(28), {
    [ADD]: tooLong,
    [LIST]: json(OPEN3),
    [SESSION]: inTurn(json(session(many(28))), failing),
  })
  await opened()
  await tick(VERA)

  await press(submit())

  await waitFor(() => expect(alerts()).toEqual([UP_TO(2)]))
  expect(ticked()).toEqual([VERA.name])
})

test('[web-live-lesson/R17-S18] Another failure keeps the ticks', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const cases: [Route, string][] = [
    [() => problem(403, 'ACCOUNT_DEACTIVATED'), en.errors.ACCOUNT_DEACTIVATED],
    [failing, en.errors.INTERNAL_ERROR],
    [offline, en.errors.generic],
    [(signal) => unanswered(signal), en.errors.timeout],
  ]
  for (const [answer, text] of cases) {
    const add = gate(answer)
    await running([ANNA, BORIS], { [ADD]: add.route })
    await opened()
    await tick(VERA)

    await press(submit())
    dropFocus()
    await add.release()
    await act(() => vi.advanceTimersByTimeAsync(30_100))

    expect(alerts()).toEqual([text])
    expect(ticked()).toEqual([VERA.name])
    expect(focused()).toBe(submit())
    await press(submit())
    expect(calls(ADD)).toHaveLength(2)
    reset()
  }

  // Events during the request leave no "Add": everyone is in, or no place is left.
  const leave: [Participant[], Participant[]][] = [
    [
      [ANNA, BORIS],
      [VERA, GLEB, DARIA],
    ],
    [many(29), [GLEB]],
  ]
  for (const [participants, adds] of leave) {
    const add = gate(failing)
    await running(participants, { [ADD]: add.route, [LIST]: json(OPEN3) })
    await opened()
    await tick(VERA)
    await press(submit())
    for (const { studentId } of adds) await added(studentId)

    await release(add, ADD)

    noSubmit()
    expect(focused()).toBe(cancel())
    reset()
  }
})

test('[web-live-lesson/R17-S19] Closing without adding', async () => {
  const closings = [
    () => click(cancel()),
    () =>
      act(async () => {
        fireEvent(dialog(), new Event('cancel', { cancelable: true }))
      }),
    () => click(button('Close dialog')),
  ]
  for (const close of closings) {
    await running()
    await opened()
    await press(submit())
    await tick(VERA)

    await close()

    noDialog()
    expect(calls(ADD)).toHaveLength(0)
    expect(focused()).toBe(addStudents())

    await opened()
    expect(calls(LIST)).toHaveLength(2)
    expect(ticked()).toEqual([])
    expect(alerts()).toEqual([])
    reset()
  }
})

test('[web-live-lesson/R17-S20] The session ends while the dialog is open', async () => {
  await running()
  await opened()

  await emitEnded()

  ended()
  reset()

  for (const answer of [json(FOUR), failing]) {
    const add = gate(answer)
    await running([ANNA, BORIS], { [ADD]: add.route })
    await opened()
    await tick(VERA)
    await press(submit())
    await emitEnded()
    ended()

    await release(add, ADD)

    ended()
    expect(screen.queryByText(VERA.name)).toBeNull()
    reset()
  }
})

// Unit tests read a one-letter Russian word with a plain space after it (vite.config.ts); the
// shipped U+00A0 there is checked on the raw bundle (web-client R15-S5).
test('[web-live-lesson/R17-S21] The dialog in Russian', async () => {
  await i18next.changeLanguage('ru')
  const add = gate(json(FOUR))
  await running([ANNA, BORIS], { [ADD]: add.route })
  await press(screen.getByRole('button', { name: 'Добавить учеников' }))
  await waitFor(() => expect(boxes()).toHaveLength(3))
  expect(dialog()).toBe(
    screen.getByRole('dialog', { name: 'Добавить учеников' }),
  )
  await tick(VERA, DARIA)
  await press(button('Добавить'))
  expect(button('Добавляем…')).toBeTruthy()
  await release(add, ADD)
  expect(statuses()).toContain('Добавлены ученики: 2.')
  reset()

  const hints: [number, string][] = [
    [28, 'Можно выбрать ещё не больше 2\u00a0учеников.'],
    [29, 'Можно выбрать ещё не больше 1\u00a0ученика.'],
    [30, 'В онлайн-уроке уже 30\u00a0учеников.'],
  ]
  for (const [count, text] of hints) {
    await running(many(count), { [LIST]: json(OPEN3) })
    await opened()
    expect(hint()).toBe(text)
    reset()
  }

  await running([ANNA, BORIS], { [LIST]: json([row(ANNA), row(BORIS)]) })
  await opened()
  expect(inDialog().getByText('Все ученики курса уже на уроке.')).toBeTruthy()
  reset()

  await running([ANNA, BORIS], {
    [ADD]: () => problem(409, 'LESSON_NOT_OPEN'),
  })
  await opened()
  await tick(VERA)
  await press(button('Добавить'))
  await waitFor(() =>
    expect(alerts()).toEqual([
      'Список учеников изменился. Проверьте выбор и добавьте снова.',
    ]),
  )
})

test('[web-live-lesson/R17-S22] No place left with ticks', async () => {
  await running(many(28), { [LIST]: json(OPEN3) })
  await opened()
  await tick(VERA, GLEB)
  act(() => submit().focus())

  await added('d')
  await added('x')

  expect(boxes().map((each) => each.disabled)).toEqual([true, true])
  expect(ticked()).toEqual([VERA.name, GLEB.name])
  expect(hint()).toBe(FULL)
  noSubmit()
  expect(focused()).toBe(cancel())
  expect(dialogText()).not.toContain('up to 0')

  await removed('x')

  expect(boxes().map((each) => each.disabled)).toEqual([false, false])
  expect(ticked()).toEqual([VERA.name, GLEB.name])
  expect(submit()).toBeTruthy()
  reset()

  // The refused add itself leaves no place.
  const filled = [...many(28), ...[0, 1].map((n) => many(30)[28 + n])]
  await running(many(28), {
    [ADD]: tooLong,
    [LIST]: json(OPEN3),
    [SESSION]: inTurn(json(session(many(28))), json(session(filled))),
    [PRESENCE]: json({ participants: [], teacherConnected: true }),
  })
  await opened()
  await tick(VERA, GLEB)
  await press(submit())

  await waitFor(() => expect(alerts()).toEqual([FULL]))
  expect(hint()).toBeUndefined()
  expect(dialogText().split(FULL)).toHaveLength(2)
  expect(ticked()).toEqual([VERA.name, GLEB.name])
  noSubmit()
  expect(focused()).toBe(cancel())

  await removed('s0')

  expect(alerts()).toEqual([])
  expect(hint()).toBe(UP_TO(1))
  expect(box(VERA.name).disabled).toBe(false)
  expect(box(GLEB.name).disabled).toBe(false)

  await added('x')

  expect(hint()).toBe(FULL)
  expect(alerts()).toEqual([])
  reset()

  // The limit text as the field error, and as the banner, before the places run out.
  await running(many(28), { [LIST]: json(OPEN3) })
  await opened()
  await tick(VERA, GLEB)
  await added('x')
  await press(submit())
  expect(alerts()).toEqual([UP_TO(1)])
  await added('y')
  expect(alerts()).toEqual([])
  expect(hint()).toBe(FULL)
  await removed('y')
  expect(alerts()).toEqual([])
  reset()

  await running(many(28), {
    [ADD]: tooLong,
    [LIST]: json(OPEN3),
    [SESSION]: inTurn(json(session(many(28))), json(session(many(29)))),
    [PRESENCE]: json({ participants: [], teacherConnected: true }),
  })
  await opened()
  await tick(VERA, GLEB)
  await press(submit())
  await waitFor(() => expect(alerts()).toEqual([UP_TO(1)]))
  await added('y')
  expect(alerts()).toEqual([])
  expect(hint()).toBe(FULL)
  await removed('y')
  expect(alerts()).toEqual([])
})

test('[web-live-lesson/R17-S23] A second add of as many students is announced', async () => {
  const second = gate(json(session([ANNA, BORIS, VERA, DARIA])))
  await running([ANNA, BORIS], {
    [ADD]: inTurn(json(session([ANNA, BORIS, VERA])), second.route),
  })
  await opened()
  await tick(VERA)
  await press(submit())
  await waitFor(() => expect(statuses()).toContain(DONE(1)))

  await opened()

  expect(statuses()).not.toContain(DONE(1))

  await tick(DARIA)
  await press(submit())
  await release(second, ADD, 2)

  expect(statuses()).toContain(DONE(1))
})
