import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { watchCallerReads } from '../test-caller-read'
import { FakeEventSource } from '../test-eventsource'
import { unanswered } from '../test-unanswered'
import { setWide } from '../test-viewport'

// The participants of a running live lesson as they are added and removed (web-live-lesson
// R18, R2). The add dialog's own scenarios are in LiveAddStudentsDialog.test.tsx; those here
// that add go through the dialog.

const fetchMock = vi.fn()

beforeEach(() => {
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

const problem = (status: number) =>
  new Response(JSON.stringify({ status, code: 'X' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const failing = () => problem(500)
const missing = () => problem(404)
const offline = () => Promise.reject(new TypeError('Failed to fetch'))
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
    route: async () => {
      await wait
      return answer()
    },
    release: () => act(async () => release()),
  }
}

type Student = { studentId: string; name: string }
const ANNA = { studentId: 'a', name: 'Анна Петрова' }
const BORIS = { studentId: 'b', name: 'Борис Ёлкин' }
const VERA = { studentId: 'v', name: 'Вера Щукина' }

const session = (participants: Student[] = [ANNA, BORIS]) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants,
})

const presence = (...rows: [Student, boolean][]) =>
  json({
    participants: rows.map(([student, connected]) => ({
      ...student,
      connected,
    })),
    teacherConnected: true,
  })
// Анна connected, Борис not, Вера connected.
const ALL = presence([ANNA, true], [BORIS, false], [VERA, true])

const gapFill = {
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
}
const answer = {
  itemId: 'i2',
  result: 'correct',
  answer: 'text',
  submittedAt: '2026-03-02T09:10:00Z',
  item: { type: 'gap-fill', title: 'Пропуски', payload: gapFill.payload },
}

const SESSION = 'teacher/live-sessions/s1'
const PRESENCE = `${SESSION}/presence`
const P = 'teacher/courses/c1/lessons/l1/parts'
const answersOf = (id: string) =>
  `teacher/courses/c1/students/${id}/lessons/l1/answers`

// Every route answers its default unless the test replaces it.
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
    [PRESENCE]: ALL,
    'teacher/courses/c1': json({
      id: 'c1',
      title: 'Русский A2',
      instructionLanguage: 'en',
      targetLanguage: 'ru',
    }),
    'teacher/courses/c1/lessons': json([
      { id: 'l1', title: 'Прошедшее время', position: 1 },
    ]),
    [P]: json([
      {
        id: 'p1',
        title: 'Разминка',
        position: 1,
        createdAt: '',
        updatedAt: '',
      },
    ]),
    [`${P}/p1/items`]: json([gapFill]),
    ...routes,
  }
  const mine: string[] = []
  answered = mine
  const seen = watchCallerReads((url) => mine.push(url))
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const route =
      all[path] ?? (path.endsWith('/answers') ? json([]) : () => missing())
    return Promise.resolve(route(init?.signal ?? undefined)).then((response) =>
      seen(response, path),
    )
  })
}

// The paths whose answer bodies the page has read, for the current `backend`.
let answered: string[] = []

// Releases a held answer and waits until the page has read `times` bodies of `path`, so that
// what follows the answer has happened.
async function release(
  held: { release: () => Promise<void> },
  path: string,
  times = 1,
) {
  await held.release()
  await waitFor(() =>
    expect(answered.filter((other) => other === path)).toHaveLength(times),
  )
  await act(async () => {})
}

const calls = (path: string) =>
  fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
const presenceReads = () => calls(PRESENCE).length

const stream = () => FakeEventSource.instances.at(-1)!
const emit = (name: string, data: unknown) =>
  act(async () => stream().emit(name, data))
const added = (studentId: string) => emit('participant-added', { studentId })
const removed = (studentId: string) =>
  emit('participant-removed', { studentId })
const marked = (studentId: string, connected: boolean) =>
  emit('presence-changed', { studentId, connected })
const emitEnded = () =>
  emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })
const emitState = (
  marks: [string, boolean][] = [
    ['a', true],
    ['b', false],
  ],
) =>
  emit('state', {
    sessionId: 's1',
    lessonId: 'l1',
    endedAt: null,
    partId: null,
    itemId: null,
    presence: {
      teacherConnected: true,
      participants: marks.map(([studentId, connected]) => ({
        studentId,
        connected,
      })),
    },
  })

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

// The running page with the lesson read, `state` in and the listed students' answers read.
async function running() {
  setWide(true)
  const view = render(
    <MemoryRouter initialEntries={['/teacher/live/s1']}>
      <App />
    </MemoryRouter>,
    { onCaughtError },
  )
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  await screen.findByRole('heading', { level: 3, name: 'Пропуски' })
  await emitState()
  return view
}

function reset() {
  cleanup()
  fetchMock.mockReset()
  FakeEventSource.instances = []
}

const panel = () => screen.getByRole('region', { name: 'Students' })
const rows = () =>
  Array.from(panel().querySelectorAll('ul[aria-label="Students"] > li'))
const names = () => rows().map((each) => each.firstElementChild!.textContent)
const row = (name: string) => within(panel()).getByText(name).closest('li')!
const listed = (name: string) => within(panel()).queryByText(name) !== null
const mark = (name: string) =>
  within(row(name)).queryByText(/^(Connected|Not connected)$/)?.textContent
const countLine = () => screen.getByText(/^Connected: \d+ of \d+$/).textContent
// The teacher's count of the one answerable item, its texts.
const counter = () =>
  Array.from(
    screen.getByRole('heading', { level: 3, name: 'Пропуски' })
      .nextElementSibling!.children,
    (each) => each.textContent,
  )
const statuses = () =>
  screen.getAllByRole('status').map((each) => each.textContent)
const answersButton = (name: string) =>
  screen.getByRole('button', { name: `Answers: ${name}` })
const studentsHeading = () =>
  within(panel()).getByRole('heading', { level: 2, name: 'Students' })
const LEFT = 'Борис Ёлкин is no longer in this live lesson.'
const ENDED = 'The live lesson has ended.'

test('[web-live-lesson/R2-S18] The mark of an added student', async () => {
  backend()
  await running()

  await added('v')

  await waitFor(() => expect(mark('Вера Щукина')).toBe('Connected'))
  expect(countLine()).toBe('Connected: 2 of 3')
})

test('[web-live-lesson/R18-S1] A student added elsewhere appears once', async () => {
  const read = gate(ALL)
  const answers = gate(json([]))
  backend({ [PRESENCE]: read.route, [answersOf('v')]: answers.route })
  await running()
  await waitFor(() => expect(counter()).toEqual(['Item 1', 'Answered: 0 of 2']))
  const before = statuses()

  await added('v')

  expect(presenceReads()).toBe(1)
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
  expect(countLine()).toBe('Connected: 1 of 2')
  expect(counter()).toEqual(['Item 1', 'Answered: 0 of 2'])

  await release(read, PRESENCE)

  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин', 'Вера Щукина'])
  expect(mark('Вера Щукина')).toBe('Connected')
  expect(countLine()).toBe('Connected: 2 of 3')
  expect(calls(answersOf('v'))).toHaveLength(1)
  expect(within(row('Вера Щукина')).getByText('Loading…')).toBeTruthy()
  expect(counter()).toEqual(['Item 1'])

  await release(answers, answersOf('v'))

  expect(counter()).toEqual(['Item 1', 'Answered: 0 of 3'])
  expect(statuses()).toEqual(before)

  await added('v')

  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин', 'Вера Щукина'])
  expect(calls(answersOf('v'))).toHaveLength(1)
  expect(statuses()).toEqual(before)
})

test('[web-live-lesson/R18-S2] Many students added at once', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const many = Array.from({ length: 30 }, (_, n) => ({
    studentId: `s${n}`,
    name: `Student ${n}`,
  }))
  const first = gate(presence([ANNA, true], [BORIS, false], [many[0], false]))
  const second = gate(
    presence(
      ...[ANNA, BORIS, ...many].map((each): [Student, boolean] => [
        each,
        false,
      ]),
    ),
  )
  backend({ [PRESENCE]: inTurn(first.route, second.route) })
  await running()

  for (const { studentId } of many) await added(studentId)

  expect(presenceReads()).toBe(1)
  await release(first, PRESENCE)
  expect(presenceReads()).toBe(2)
  await release(second, PRESENCE, 2)
  expect(names()).toEqual([ANNA, BORIS, ...many].map((each) => each.name))
  await wait(60_000)
  expect(presenceReads()).toBe(2)
})

test('[web-live-lesson/R18-S3] A failed presence read is repeated', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  let hung: AbortSignal | undefined
  const hang: Route = (signal) => {
    hung = signal
    return unanswered(signal)
  }
  backend({
    [PRESENCE]: inTurn(failing, offline, hang, failing, failing, failing, ALL),
  })
  await running()

  await added('v')
  expect(presenceReads()).toBe(1)

  const silent = () => {
    expect(listed('Вера Щукина')).toBe(false)
    expect(screen.queryByRole('alert')).toBeNull()
  }
  // Nothing before the wait is over (less a margin for the clock's own advance).
  const repeatsAfter = async (ms: number, reads: number) => {
    await wait(ms - 1_000)
    expect(presenceReads()).toBe(reads - 1)
    await wait(1_100)
    expect(presenceReads()).toBe(reads)
    silent()
  }
  silent()
  await repeatsAfter(2_000, 2)
  await repeatsAfter(5_000, 3)
  await wait(9_000)
  expect(hung?.aborted).toBe(false)
  await wait(1_100)
  expect(hung?.aborted).toBe(true)
  await repeatsAfter(10_000, 4)
  await repeatsAfter(30_000, 5)
  await repeatsAfter(30_000, 6)

  await wait(30_100)
  expect(presenceReads()).toBe(7)
  expect(listed('Вера Щукина')).toBe(true)
  await wait(120_000)
  expect(presenceReads()).toBe(7)
  reset()

  // The one that succeeds does not contain her.
  backend({
    [PRESENCE]: inTurn(
      failing,
      presence([ANNA, true], [BORIS, false]),
      failing,
    ),
  })
  await running()
  await added('v')
  await wait(2_100)
  expect(presenceReads()).toBe(2)
  await wait(120_000)
  expect(presenceReads()).toBe(2)
  expect(listed('Вера Щукина')).toBe(false)
  // She is no longer asked about: a later failed read for another is not repeated for her.
  await added('a')
  await wait(120_000)
  expect(presenceReads()).toBe(3)
  reset()

  // She is removed first.
  backend({ [PRESENCE]: failing })
  await running()
  await added('v')
  expect(presenceReads()).toBe(1)
  await removed('v')
  await wait(120_000)
  expect(presenceReads()).toBe(1)
})

test('[web-live-lesson/R18-S4] An older answer changes no newer fact', async () => {
  const run = async (answered: Route, between: () => Promise<unknown>) => {
    const read = gate(answered)
    backend({ [PRESENCE]: read.route })
    await running()
    await added('v')
    await between()
    await release(read, PRESENCE)
  }
  const stale = presence([ANNA, true], [BORIS, false], [VERA, false])

  await run(stale, () => marked('v', true))
  expect(mark('Вера Щукина')).toBe('Connected')
  reset()

  await run(stale, () => removed('v'))
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
  reset()

  await run(presence([ANNA, true], [VERA, true]), async () => {})
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин', 'Вера Щукина'])
  expect(mark('Борис Ёлкин')).toBe('Not connected')
})

test('[web-live-lesson/R18-S5] A state names a student the page does not list', async () => {
  backend({
    [PRESENCE]: presence([ANNA, true], [BORIS, false], [VERA, false]),
  })
  await running()
  expect(presenceReads()).toBe(0)

  await act(async () => stream().drop())
  await emitState([
    ['a', true],
    ['b', false],
    ['v', true],
  ])

  expect(presenceReads()).toBe(1)
  await waitFor(() => expect(listed('Вера Щукина')).toBe(true))
  expect(mark('Вера Щукина')).toBe('Connected')
})

test('[web-live-lesson/R18-S6] A removed student leaves the list', async () => {
  backend()
  await running()
  await waitFor(() => expect(counter()).toEqual(['Item 1', 'Answered: 0 of 2']))
  answersButton('Борис Ёлкин').focus()
  const before = statuses()

  await removed('b')

  expect(names()).toEqual(['Анна Петрова'])
  expect(countLine()).toBe('Connected: 1 of 1')
  expect(counter()).toEqual(['Item 1', 'Answered: 0 of 1'])
  expect(document.activeElement).toBe(studentsHeading())
  expect(statuses()).toEqual(before)

  await removed('a')

  expect(
    within(panel()).getByText('No students in this live lesson.'),
  ).toBeTruthy()
  expect(
    within(panel()).getByRole('button', { name: 'Add students' }),
  ).toBeTruthy()
})

const LIST = 'teacher/courses/c1/lessons/l1/students'
const ADD = `${SESSION}/participants`
// The add's routes: Вера is the one student to add, and the 200 lists all three.
const addRoutes = (add: Route): Record<string, Route> => ({
  [LIST]: json(
    [ANNA, BORIS, VERA].map(({ studentId, name }) => ({
      id: studentId,
      name,
      open: true,
    })),
  ),
  [ADD]: add,
})
const ADDED = json(session([ANNA, BORIS, VERA]))

// Adds Вера through the dialog, up to the request.
async function addVera() {
  fireEvent.click(screen.getByRole('button', { name: 'Add students' }))
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Вера Щукина' }))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
  })
}

test('[web-live-lesson/R18-S9] The answer of an own add and its events', async () => {
  // Her event before the 200, and after it.
  for (const early of [true, false]) {
    const add = gate(ADDED)
    backend(addRoutes(add.route))
    await running()
    await addVera()
    if (early) await added('v')
    await release(add, ADD)
    if (!early) await added('v')
    await waitFor(() => expect(mark('Вера Щукина')).toBe('Connected'))
    expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин', 'Вера Щукина'])
    reset()
  }

  // A presence read has marked her before the 200.
  const add = gate(ADDED)
  backend(addRoutes(add.route))
  await running()
  await addVera()
  await added('v')
  await waitFor(() => expect(mark('Вера Щукина')).toBe('Connected'))
  await release(add, ADD)
  expect(mark('Вера Щукина')).toBe('Connected')
  expect(countLine()).toBe('Connected: 2 of 3')
  reset()

  // The connection is lost, and no event comes at all.
  const silent = gate(ADDED)
  backend(addRoutes(silent.route))
  await running()
  await addVera()
  await act(async () => stream().drop())
  await release(silent, ADD)
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин', 'Вера Щукина'])
  expect(mark('Вера Щукина')).toBeUndefined()
  await waitFor(() => expect(calls(answersOf('v'))).toHaveLength(1))
})

test('[web-live-lesson/R18-S10] A late 200 restores no removed student', async () => {
  const add = gate(ADDED)
  backend(addRoutes(add.route))
  await running()
  await addVera()
  await removed('v')
  await release(add, ADD)
  expect(listed('Вера Щукина')).toBe(false)
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
  reset()

  // The removal was not heard: a new `state` without her says it.
  const late = gate(ADDED)
  backend(addRoutes(late.route))
  await running()
  await addVera()
  await act(async () => stream().drop())
  await emitState()
  await release(late, ADD)
  expect(listed('Вера Щукина')).toBe(false)
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
})

test('[web-live-lesson/R18-S11] An older session read takes no name away', async () => {
  const read = gate(json(session()))
  backend({
    ...addRoutes(ADDED),
    [SESSION]: inTurn(json(session()), read.route),
    // The 404 of an answers read makes the page read the session again.
    [answersOf('b')]: missing,
  })
  await running()
  await waitFor(() => expect(calls(SESSION)).toHaveLength(2))

  await addVera()
  await waitFor(() => expect(listed('Вера Щукина')).toBe(true))
  await release(read, SESSION, 2)

  expect(listed('Вера Щукина')).toBe(true)
})

test('an older session read leaves the answers of an added student to be read again', async () => {
  // Борис's answers answer 404, and the session read that follows is pending while Вера is
  // added and hers answer 404 too.
  const read = gate(json(session([ANNA])))
  backend({
    [SESSION]: inTurn(json(session()), read.route),
    [answersOf('b')]: missing,
    [answersOf('v')]: inTurn(missing, json([])),
  })
  await running()
  await waitFor(() => expect(calls(SESSION)).toHaveLength(2))

  await added('v')
  await waitFor(() => expect(calls(answersOf('v'))).toHaveLength(1))
  await waitFor(() => expect(listed('Вера Щукина')).toBe(true))
  await release(read, SESSION, 2)

  const vera = () => within(row('Вера Щукина'))
  await waitFor(() =>
    expect(vera().getByRole('button', { name: /Try again/ })).toBeTruthy(),
  )
  fireEvent.click(vera().getByRole('button', { name: /Try again/ }))
  await waitFor(() => expect(vera().getByText('Answered: 0 of 1')).toBeTruthy())
})

test('[web-live-lesson/R18-S7] The open student is removed', async () => {
  for (const typed of [false, true]) {
    backend({ [answersOf('b')]: json([answer]) })
    await running()
    await waitFor(() =>
      expect(counter()).toEqual(['Item 1', 'Answered: 1 of 2']),
    )
    fireEvent.click(answersButton('Борис Ёлкин'))
    let field: HTMLTextAreaElement | undefined
    if (typed) {
      fireEvent.click(
        screen.getByRole('button', { name: 'Add comment: Пропуски' }),
      )
      field = screen.getByRole('textbox', { name: 'Comment: Пропуски' })
      fireEvent.change(field, { target: { value: 'Черновик' } })
    }

    await removed('b')

    if (typed) {
      expect(screen.getByRole('region', { name: 'Борис Ёлкин' })).toBeTruthy()
      expect(field!.value).toBe('Черновик')
      expect(screen.getByText(LEFT)).toBeTruthy()
    } else {
      expect(screen.queryByRole('region', { name: 'Борис Ёлкин' })).toBeNull()
      expect(names()).toEqual(['Анна Петрова'])
      expect(statuses()).toContain(LEFT)
    }
    reset()
  }
})

test('[web-live-lesson/R18-S8] Removed and added again', async () => {
  const read = gate(failing)
  backend({
    [PRESENCE]: inTurn(presence([ANNA, true], [BORIS, true]), read.route),
    [answersOf('a')]: json([answer]),
  })
  await running()
  await waitFor(() => expect(calls(answersOf('b'))).toHaveLength(1))

  await removed('b')
  expect(listed('Борис Ёлкин')).toBe(false)
  await added('b')

  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
  await waitFor(() => expect(calls(answersOf('b'))).toHaveLength(2))

  const annas = () => [
    mark('Анна Петрова'),
    within(row('Анна Петрова')).getByText(/^Answered: /).textContent,
    countLine(),
    counter(),
  ]
  await waitFor(() => expect(counter()).toEqual(['Item 1', 'Answered: 1 of 2']))
  const before = annas()
  expect(before).toEqual([
    'Connected',
    'Answered: 1 of 1',
    'Connected: 2 of 2',
    ['Item 1', 'Answered: 1 of 2'],
  ])

  await added('a')
  expect(presenceReads()).toBe(2)
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
  expect(annas()).toEqual(before)
  // The second presence read of this run.
  await release(read, PRESENCE, 2)
  expect(names()).toEqual(['Анна Петрова', 'Борис Ёлкин'])
  expect(annas()).toEqual(before)
})

test('[web-live-lesson/R18-S12] The session ends during the presence read', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const ended = () => {
    expect(screen.getByText(ENDED)).toBeTruthy()
    expect(screen.queryByText('Вера Щукина')).toBeNull()
  }

  let read = gate(ALL)
  let signal: AbortSignal | undefined
  const held: Route = (sent) => {
    signal = sent
    return read.route()
  }
  backend({ [PRESENCE]: held })
  await running()
  await added('v')
  await added('b')
  await emitEnded()
  expect(signal?.aborted).toBe(true)
  await release(read, PRESENCE)
  await wait(60_000)
  ended()
  expect(presenceReads()).toBe(1)
  reset()

  const over = { ...session(), endedAt: '2026-03-02T10:00:00Z' }
  for (const second of [missing, json(over)]) {
    backend({
      [PRESENCE]: missing,
      [SESSION]: inTurn(json(session()), second),
    })
    await running()
    await added('v')
    await waitFor(() => expect(screen.getByText(ENDED)).toBeTruthy())
    await wait(60_000)
    ended()
    expect(presenceReads()).toBe(1)
    reset()
  }

  backend({ [PRESENCE]: failing })
  await running()
  await added('v')
  await emitEnded()
  await wait(60_000)
  ended()
  expect(presenceReads()).toBe(1)
  reset()

  // The page is left, with the read pending and with a repeat waiting.
  for (const pending of [true, false]) {
    read = gate(failing)
    signal = undefined
    backend({ [PRESENCE]: pending ? held : failing })
    const view = await running()
    await added('v')
    // A second event waits for the read in flight.
    if (pending) await added('b')
    view.unmount()
    if (pending) {
      expect((signal as AbortSignal | undefined)?.aborted).toBe(true)
      await release(read, PRESENCE)
    }
    await wait(60_000)
    expect(presenceReads()).toBe(1)
    reset()
  }
})

test('a presence 404 in a running session is repeated on the schedule', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  backend({ [PRESENCE]: inTurn(missing, ALL) })
  await running()

  await added('v')
  await wait(1_000)
  expect(presenceReads()).toBe(1)
  expect(calls(SESSION)).toHaveLength(2)

  await wait(1_100)
  expect(presenceReads()).toBe(2)
  expect(listed('Вера Щукина')).toBe(true)
})

test('[web-live-lesson/R18-S13] An answer saved before the student is named', async () => {
  const read = gate(ALL)
  backend({ [PRESENCE]: read.route, [answersOf('v')]: json([answer]) })
  await running()
  await added('v')
  const before = statuses()

  await emit('answer-saved', { studentId: 'v', itemId: 'i2' })
  await release(read, PRESENCE)

  await waitFor(() =>
    expect(
      within(row('Вера Щукина')).getByText('Answered: 1 of 1'),
    ).toBeTruthy(),
  )
  expect(counter()).toEqual(['Item 1', 'Answered: 1 of 3'])
  expect(calls(answersOf('v'))).toHaveLength(1)
  expect(statuses()).toEqual(before)
})

test('[web-live-lesson/R18-S14] A listed student with no mark is read again', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  backend({
    [PRESENCE]: inTurn(failing, presence([ANNA, true], [BORIS, true])),
  })
  await running()
  await removed('b')

  await added('b')

  expect(listed('Борис Ёлкин')).toBe(true)
  expect(mark('Борис Ёлкин')).toBeUndefined()
  await wait(1_000)
  expect(presenceReads()).toBe(1)
  await wait(1_100)
  expect(presenceReads()).toBe(2)
  expect(mark('Борис Ёлкин')).toBe('Connected')
  await wait(60_000)
  expect(presenceReads()).toBe(2)
})
