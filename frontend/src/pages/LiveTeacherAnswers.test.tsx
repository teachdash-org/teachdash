import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useEffect } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { FakeEventSource } from '../test-eventsource'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'
import liveStatusStyles from '../ui/LiveStatus.module.css'

// The answers on the teacher's live page (web-live-lesson R7 to R9). The store's own cases are
// in useLiveAnswers.test.tsx.

const fetchMock = vi.fn()

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  await setUiLanguage('en')
})

type Route = () => Response | Promise<Response>

const problem = (status: number) =>
  new Response(JSON.stringify({ status, code: 'X' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
const failing = () => problem(500)
const missing = () => problem(404)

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

const ANNA = { studentId: 'a', name: 'Анна Петрова' }
const BORIS = { studentId: 'b', name: 'Борис Ёлкин' }

const session = (participants = [ANNA, BORIS]) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants,
})

const part = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})
const item = (
  id: string,
  type: string,
  title: string,
  payload: unknown,
  changes: Record<string, unknown> = {},
) => ({
  id,
  type,
  title,
  payload,
  position: 1,
  version: 1,
  createdAt: '',
  updatedAt: '',
  ...changes,
})

const gapFill = (id: string, title: string) =>
  item(id, 'gap-fill', title, {
    segments: [
      { type: 'text', text: 'Я ' },
      { type: 'gap', acceptedAnswers: ['читал'] },
    ],
  })
const trueFalse = (
  id: string,
  title: string,
  changes: Record<string, unknown> = {},
) =>
  item(
    id,
    'true-false',
    title,
    {
      allowNotStated: false,
      statements: [{ text: 'Земля плоская.', answer: 'false' }],
    },
    changes,
  )
const theory = item('i1', 'theory', 'Правило', { text: 'Я читал.' })

const WARM_UP = [
  theory,
  gapFill('i2', 'Пропуски'),
  item('i3', 'free-text', 'Мой день', { prompt: 'Опишите свой день.' }),
  trueFalse('ih', 'Скрытое', { teacherOnly: true }),
  trueFalse('i4', 'Правда или нет'),
]

const answer = (
  itemId: string,
  result: string,
  changes: Record<string, unknown> = {},
) => ({
  itemId,
  result,
  answer: 'text',
  submittedAt: '2026-03-02T09:10:00Z',
  item: { type: 'free-text', title: null, payload: {} },
  ...changes,
})

const ANNAS = [answer('i2', 'correct'), answer('i3', 'unchecked')]
const BORISS = [answer('i2', 'wrong')]

const SESSION = 'teacher/live-sessions/s1'
const P = 'teacher/courses/c1/lessons/l1/parts'
const items = (partId: string) => `${P}/${partId}/items`
const answersOf = (id: string) =>
  `teacher/courses/c1/students/${id}/lessons/l1/answers`
const json =
  (body: unknown): Route =>
  () =>
    Response.json(body)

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
    'teacher/courses/c1': json({
      id: 'c1',
      title: 'Русский A2',
      instructionLanguage: 'en',
      targetLanguage: 'ru',
    }),
    'teacher/courses/c1/lessons': json([
      { id: 'l1', title: 'Прошедшее время', position: 1 },
    ]),
    [P]: json([part('p1', 'Разминка', 1)]),
    [items('p1')]: json(WARM_UP),
    [answersOf('a')]: json(ANNAS),
    [answersOf('b')]: json(BORISS),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler() : missing())
  })
}

const calls = (path: string) =>
  fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
const answerCalls = () =>
  fetchMock.mock.calls
    .map((call) => /students\/(\w+)\/lessons/.exec(String(call[0]))?.[1])
    .filter((id) => id !== undefined)
    .sort()

// Where the router stands, for the tests that leave the page.
let path = ''
function Path() {
  const { pathname } = useLocation()
  useEffect(() => {
    path = pathname
  }, [pathname])
  return null
}

async function open() {
  setWide(true)
  const view = render(
    <MemoryRouter initialEntries={['/teacher/live/s1']}>
      <App />
      <Path />
    </MemoryRouter>,
    { onCaughtError },
  )
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  return view
}

const stream = () => FakeEventSource.instances.at(-1)!

async function emitState(connected: [string, boolean][] = []) {
  const presence = connected.length
    ? connected
    : ([
        ['a', true],
        ['b', true],
      ] as [string, boolean][])
  await act(async () =>
    stream().emit('state', {
      sessionId: 's1',
      lessonId: 'l1',
      endedAt: null,
      partId: null,
      itemId: null,
      presence: {
        teacherConnected: true,
        participants: presence.map(([studentId, connected]) => ({
          studentId,
          connected,
        })),
      },
    }),
  )
}

// The running page with the lesson read, `state` in and what follows from them done.
async function running() {
  const view = await open()
  await screen.findByRole('heading', { level: 3, name: 'Правило' })
  await emitState()
  return view
}

const panel = () => screen.getByRole('region', { name: /^(Students|Ученики)$/ })
const row = (name: string) => within(panel()).getByText(name).closest('li')!
const countsOf = (name: string) =>
  within(row(name))
    .queryAllByRole('listitem')
    .map((each) => each.textContent)
const answersButton = (name: string) =>
  screen.queryByRole('button', { name: `Answers: ${name}` })
const tryAgainFor = (name: string) =>
  screen.getByRole('button', {
    name: `Try again: ${name}`,
  }) as HTMLButtonElement
const LOAD_FAILED = 'The answers could not be loaded.'

// The teacher's block of the item with this title, its texts; null when it has none.
const counter = (title: string) => {
  const heading = screen.getByRole('heading', { level: 3, name: title })
  const block = heading.nextElementSibling
  return block?.firstElementChild?.textContent?.match(/^(Item|Элемент) /)
    ? Array.from(block.children, (each) => each.textContent)
    : null
}
const anyNumber = () => screen.queryByText(/^Item \d/)

const expectAnswered = (name: string, text: string) =>
  expect(within(row(name)).getByText(text)).toBeTruthy()

test('[web-live-lesson/R7-S1] Counters on the items and on the rows', async () => {
  backend()
  await running()

  await waitFor(() =>
    expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 2 of 2']),
  )
  expect(counter('Мой день')).toEqual(['Item 3', 'Answered: 1 of 2'])
  expect(counter('Правда или нет')).toEqual(['Item 4', 'Answered: 0 of 2'])
  expect(counter('Правило')).toBeNull()
  expect(screen.queryByText('Скрытое')).toBeNull()
  expect(screen.getAllByText(/^Item \d/)).toHaveLength(3)

  expectAnswered('Анна Петрова', 'Answered: 2 of 3')
  expect(countsOf('Анна Петрова')).toEqual([
    'Correct 1',
    'Not correct 0',
    'To check 1',
  ])
  expect(answersButton('Анна Петрова')?.textContent).toBe('Answers')
  expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')
  expect(countsOf('Борис Ёлкин')).toEqual([
    'Correct 0',
    'Not correct 1',
    'To check 0',
  ])
})

test('[web-live-lesson/R7-S2] Nothing answered yet', async () => {
  backend({ [answersOf('a')]: json([]), [answersOf('b')]: json([]) })
  await running()

  for (const title of ['Пропуски', 'Мой день', 'Правда или нет']) {
    await waitFor(() => expect(counter(title)?.[1]).toBe('Answered: 0 of 2'))
  }
  for (const name of ['Анна Петрова', 'Борис Ёлкин']) {
    expectAnswered(name, 'Answered: 0 of 3')
    expect(countsOf(name)).toEqual(['Correct 0', 'Not correct 0', 'To check 0'])
  }
})

test('[web-live-lesson/R7-S3] While the answers are loading', async () => {
  const anna = gate(json(ANNAS))
  const boris = gate(json(BORISS))
  backend({ [answersOf('a')]: anna.route, [answersOf('b')]: boris.route })
  await open()
  await screen.findByRole('heading', { level: 3, name: 'Правило' })

  const loading = () => {
    for (const name of ['Анна Петрова', 'Борис Ёлкин']) {
      expect(within(row(name)).getByText('Loading…')).toBeTruthy()
      expect(countsOf(name)).toEqual([])
      expect(answersButton(name)).not.toBeNull()
    }
    expect(counter('Пропуски')).toEqual(['Item 2'])
    expect(counter('Правда или нет')).toEqual(['Item 4'])
  }
  loading()
  await emitState()
  expect(answerCalls()).toEqual(['a', 'b'])
  loading()

  await anna.release()
  expectAnswered('Анна Петрова', 'Answered: 2 of 3')
  expect(within(row('Борис Ёлкин')).getByText('Loading…')).toBeTruthy()
  expect(screen.queryByText(/^Answered: \d of 2/)).toBeNull()

  await boris.release()
  expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 2 of 2'])
})

test('[web-live-lesson/R7-S4] Only the rendered answerable items count', async () => {
  backend({
    [answersOf('a')]: json([
      answer('i2', 'correct', { submittedAt: '2026-02-20T09:00:00Z' }),
      answer('ih', 'correct'),
      answer('added-later', 'wrong'),
    ]),
    [answersOf('b')]: json([]),
  })
  await running()

  await waitFor(() =>
    expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 1 of 2']),
  )
  expect(counter('Мой день')?.[1]).toBe('Answered: 0 of 2')
  expect(counter('Правда или нет')?.[1]).toBe('Answered: 0 of 2')
  expectAnswered('Анна Петрова', 'Answered: 1 of 3')
  expect(countsOf('Анна Петрова')).toEqual([
    'Correct 1',
    'Not correct 0',
    'To check 0',
  ])
})

test('[web-live-lesson/R7-S5] Participants who are not connected count', async () => {
  backend()
  await open()
  await screen.findByRole('heading', { level: 3, name: 'Правило' })
  await emitState([
    ['a', true],
    ['b', false],
  ])

  await waitFor(() =>
    expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 2 of 2']),
  )
  const before = [counter('Пропуски'), counter('Мой день')]

  await act(async () =>
    stream().emit('presence-changed', { studentId: 'a', connected: false }),
  )
  expect(within(row('Анна Петрова')).getByText('Not connected')).toBeTruthy()
  expect([counter('Пропуски'), counter('Мой день')]).toEqual(before)
  expect(answerCalls()).toEqual(['a', 'b'])
})

test('[web-live-lesson/R7-S6] No answerable item or no participant', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  for (const routes of [
    {
      [items('p1')]: json([
        theory,
        { ...gapFill('ih', 'Скрытое'), teacherOnly: true },
      ]),
    },
    { [SESSION]: json(session([])) },
  ]) {
    backend(routes)
    const view = await running()
    await act(() => vi.advanceTimersByTimeAsync(30_000))

    expect(answerCalls()).toEqual([])
    expect(anyNumber()).toBeNull()
    expect(screen.queryByText(/^Answered: /)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Answers/ })).toBeNull()
    expect(within(panel()).queryByText('Loading…')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R7-S7] The items of a part fail to load', async () => {
  let attempts = 0
  const two = json([part('p1', 'Разминка', 1), part('p2', 'Практика', 2)])
  const second = json([gapFill('i5', 'Ещё пропуски')])
  backend({
    [P]: two,
    [items('p1')]: () =>
      ++attempts === 1 ? failing() : Response.json(WARM_UP),
    [items('p2')]: second,
  })
  const view = await open()
  await screen.findByRole('heading', { level: 3, name: 'Ещё пропуски' })
  await emitState()

  await waitFor(() =>
    expect(counter('Ещё пропуски')).toEqual(['Item 1', 'Answered: 0 of 2']),
  )
  expectAnswered('Анна Петрова', 'Answered: 0 of 1')

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('heading', { level: 3, name: 'Пропуски' })
  expect(counter('Пропуски')?.[0]).toBe('Item 2')
  expect(counter('Мой день')?.[0]).toBe('Item 3')
  expect(counter('Правда или нет')?.[0]).toBe('Item 4')
  expect(counter('Ещё пропуски')?.[0]).toBe('Item 1')
  expectAnswered('Анна Петрова', 'Answered: 2 of 4')
  expect(answerCalls()).toEqual(['a', 'b'])
  view.unmount()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  const held = gate(second)
  backend({ [P]: two, [items('p2')]: held.route })
  await running()
  expect(anyNumber()).toBeNull()
  expect(screen.queryByText(/^Answered: /)).toBeNull()
  expect(within(panel()).queryByText('Loading…')).toBeNull()
  expect(answerCalls()).toEqual([])
  await held.release()
  await waitFor(() => expect(counter('Пропуски')?.[0]).toBe('Item 2'))
})

test('[web-live-lesson/R7-S8] A student who is not loaded is not counted as unanswered', async () => {
  let attempts = 0
  backend({
    [answersOf('b')]: () =>
      ++attempts === 1 ? failing() : Response.json(BORISS),
  })
  await running()

  await waitFor(() =>
    expect(counter('Пропуски')).toEqual([
      'Item 2',
      'Answered: 1 of 2',
      'Not loaded: 1',
    ]),
  )
  expect(counter('Правда или нет')).toEqual([
    'Item 4',
    'Answered: 0 of 2',
    'Not loaded: 1',
  ])

  fireEvent.click(tryAgainFor('Борис Ёлкин'))
  await waitFor(() =>
    expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 2 of 2']),
  )
  expect(screen.queryByText(/^Not loaded/)).toBeNull()
})

test('[web-live-lesson/R7-S9] The counters in Russian', async () => {
  await setUiLanguage('ru')
  backend({ [answersOf('b')]: failing })
  await running()

  await waitFor(() =>
    expect(counter('Пропуски')).toEqual([
      'Элемент 2',
      'Ответили: 1 из 2',
      'Не загружено: 1',
    ]),
  )
  expectAnswered('Анна Петрова', 'Отвечено: 2 из 3')
  expect(countsOf('Анна Петрова')).toEqual([
    'Верно 1',
    'Неверно 0',
    'На проверку 1',
  ])
  expect(
    screen.getByRole('button', { name: 'Ответы: Анна Петрова' }).textContent,
  ).toBe('Ответы')
})

test('[web-live-lesson/R8-S1] The first reads', async () => {
  backend()
  const view = await open()
  await screen.findByRole('heading', { level: 3, name: 'Правило' })
  await act(async () => {})
  expect(answerCalls()).toEqual([])

  await emitState()
  expect(answerCalls()).toEqual(['a', 'b'])
  expectAnswered('Анна Петрова', 'Answered: 2 of 3')
  // No status region says anything after the reads.
  expect(
    screen
      .getAllByRole('status')
      .map((each) => each.textContent)
      .filter(Boolean),
  ).toEqual([])
  view.unmount()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  const held = gate(json(WARM_UP))
  backend({ [items('p1')]: held.route })
  await open()
  await emitState()
  expect(answerCalls()).toEqual([])
  await held.release()
  await waitFor(() => expect(answerCalls()).toEqual(['a', 'b']))
})

const LOST = 'Connection lost. Reconnecting…'
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

test('[web-live-lesson/R8-S2] Lost before the first state', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  backend()
  await open()
  await screen.findByRole('heading', { level: 3, name: 'Правило' })
  await pass(6_000)
  expect(answerCalls()).toEqual([])

  await pass(2_000)
  expect(screen.getByText(LOST)).toBeTruthy()
  expect(answerCalls()).toEqual(['a', 'b'])
  expectAnswered('Анна Петрова', 'Answered: 2 of 3')

  await emitState()
  expect(answerCalls()).toEqual(['a', 'a', 'b', 'b'])
})

test('[web-live-lesson/R8-S9] A restored connection re-reads all', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  for (const drop of [5_000, 8_000]) {
    let reads = 0
    const later = gate(json([...BORISS, answer('i3', 'unchecked')]))
    backend({
      [answersOf('b')]: () =>
        ++reads === 1 ? Response.json(BORISS) : later.route(),
    })
    const view = await running()
    expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')

    act(() => stream().drop())
    await pass(drop)
    expect(screen.queryByText(LOST) !== null).toBe(drop >= 8_000)
    expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')
    expect(counter('Пропуски')?.[1]).toBe('Answered: 2 of 2')
    expect(answerCalls()).toEqual(['a', 'b'])

    await emitState()
    expect(answerCalls()).toEqual(['a', 'a', 'b', 'b'])
    expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')
    expect(within(panel()).queryByText('Loading…')).toBeNull()

    await later.release()
    expectAnswered('Борис Ёлкин', 'Answered: 2 of 3')
    // No region says anything about answers.
    expect(
      screen
        .getAllByRole('status')
        .map((each) => each.textContent)
        .filter((text) => /answer/i.test(text ?? '')),
    ).toEqual([])
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R8-S12] Nothing is read after the end or after leaving', async () => {
  const ids = ['s1', 's2', 's3', 's4', 's5']
  const six = ids.map((studentId) => ({ studentId, name: studentId }))
  for (const stop of ['ended', 'left']) {
    const releases: ReturnType<typeof gate>[] = []
    backend({
      [SESSION]: json(session(six)),
      ...Object.fromEntries(
        ids.map((id) => {
          const held = gate(json([]))
          releases.push(held)
          return [answersOf(id), held.route]
        }),
      ),
    })
    const view = await open()
    await screen.findByRole('heading', { level: 3, name: 'Правило' })
    await emitState(ids.map((id) => [id, true]))
    // Four at once: the fifth waits its turn.
    expect(answerCalls()).toEqual(ids.slice(0, 4))
    const signals = fetchMock.mock.calls
      .filter((call) => String(call[0]).includes('/students/'))
      .map((call) => (call[1] as RequestInit).signal!)
    expect(signals.map((signal) => signal.aborted)).not.toContain(true)

    if (stop === 'ended') {
      await act(async () =>
        stream().emit('ended', {
          sessionId: 's1',
          endedAt: '2026-03-02T10:00:00Z',
        }),
      )
    } else {
      view.unmount()
    }

    expect(signals.map((signal) => signal.aborted)).toEqual([
      true,
      true,
      true,
      true,
    ])
    for (const held of releases) await held.release()
    expect(answerCalls()).toEqual(ids.slice(0, 4))
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S7] A read fails for one student', async () => {
  for (const moved of [false, true]) {
    const second = gate(failing)
    const third = gate(json(ANNAS))
    let reads = 0
    backend({
      [answersOf('a')]: () => {
        reads += 1
        if (reads === 1) return failing()
        return reads === 2 ? second.route() : third.route()
      },
    })
    const view = await running()

    const alert = within(row('Анна Петрова')).getByRole('alert')
    expect(alert.textContent).toBe(LOAD_FAILED)
    expect(within(row('Анна Петрова')).queryByText(/^Answered: /)).toBeNull()
    expect(countsOf('Анна Петрова')).toEqual([])
    expect(answersButton('Анна Петрова')).toBeNull()
    expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')
    expect(answersButton('Борис Ёлкин')).not.toBeNull()

    const button = tryAgainFor('Анна Петрова')
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button)
    expect(calls(answersOf('a'))).toHaveLength(2)

    await second.release()
    await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull())
    expect(within(row('Анна Петрова')).getByRole('alert').textContent).toBe(
      LOAD_FAILED,
    )
    expect(document.activeElement).toBe(button)

    fireEvent.click(button)
    const elsewhere = answersButton('Борис Ёлкин')!
    if (moved) elsewhere.focus()
    await third.release()
    await waitFor(() => expectAnswered('Анна Петрова', 'Answered: 2 of 3'))
    expect(within(panel()).queryByRole('alert')).toBeNull()
    if (moved) expect(document.activeElement).toBe(elsewhere)
    else await waitForFocus(() => answersButton('Анна Петрова'))
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S9] A 404 for a student still in the session', async () => {
  for (const second of [json(session()), failing]) {
    const check = gate(second)
    let reads = 0
    backend({
      [SESSION]: () =>
        ++reads === 1 ? Response.json(session()) : check.route(),
      [answersOf('a')]: missing,
      [answersOf('b')]: missing,
    })
    const view = await running()
    await waitFor(() => expect(calls(SESSION)).toHaveLength(2))
    await check.release()

    for (const name of ['Анна Петрова', 'Борис Ёлкин']) {
      await waitFor(() =>
        expect(within(row(name)).getByRole('alert').textContent).toBe(
          LOAD_FAILED,
        ),
      )
      expect(tryAgainFor(name)).toBeTruthy()
    }
    expect(calls(SESSION)).toHaveLength(2)
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

// The answer region: the second of the head's hidden status regions.
const region = () =>
  document.querySelectorAll(`.${liveStatusStyles.status}`)[1] as HTMLElement
// The texts written into the region from now on.
function writes() {
  const target = region()
  const texts: string[] = []
  new MutationObserver(() => {
    if (target.textContent) texts.push(target.textContent)
  }).observe(target, { childList: true, characterData: true, subtree: true })
  return texts
}
const saved = (studentId: string, itemId: string) =>
  act(async () => stream().emit('answer-saved', { studentId, itemId }))

// One route that gives its answers in turn, the last one from then on.
function inTurn(...routes: Route[]): Route {
  let reads = 0
  return () => routes[Math.min(reads++, routes.length - 1)]()
}

const at = (minute: number) => ({ submittedAt: `2026-03-02T09:${minute}:00Z` })
const NEW_ITEM_2 = 'Борис Ёлкин answered item 2 in “Разминка”.'

test('[web-live-lesson/R8-S3] One event re-reads one student and is announced', async () => {
  backend({ [answersOf('b')]: inTurn(json([]), json(BORISS)) })
  await running()
  expectAnswered('Борис Ёлкин', 'Answered: 0 of 3')
  const status = region()
  expect(screen.getAllByRole('status')).toContain(status)
  expect(status.textContent).toBe('')

  await saved('b', 'i2')
  expect(answerCalls()).toEqual(['a', 'b', 'b'])
  expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')
  expect(counter('Пропуски')?.[1]).toBe('Answered: 2 of 2')
  expect(region()).toBe(status)
  expect(status.textContent).toBe(NEW_ITEM_2)

  await saved('zz', 'i2')
  expect(answerCalls()).toEqual(['a', 'b', 'b'])
})

test('[web-live-lesson/R8-S4] Events during a read and in a burst', async () => {
  const newer = json([...BORISS, answer('i4', 'correct')])
  const pending = gate(newer)
  backend({
    [answersOf('b')]: inTurn(json(BORISS), pending.route, newer),
  })
  await running()
  const texts = writes()

  await saved('b', 'i4')
  for (let event = 0; event < 5; event += 1) await saved('b', 'i4')
  expect(calls(answersOf('b'))).toHaveLength(2)

  await pending.release()
  await waitFor(() => expect(calls(answersOf('b'))).toHaveLength(3))
  await act(async () => {})
  expect(calls(answersOf('b'))).toHaveLength(3)
  expect(texts).toEqual(['Борис Ёлкин answered item 4 in “Разминка”.'])
})

test('[web-live-lesson/R8-S5] At most four reads at once', async () => {
  const ids = ['s1', 's2', 's3', 's4', 's5', 's6']
  const held = ids.map(() => gate(json([])))
  backend({
    [SESSION]: json(
      session(ids.map((studentId) => ({ studentId, name: studentId }))),
    ),
    ...Object.fromEntries(
      ids.map((id, index) => [answersOf(id), held[index].route]),
    ),
  })
  await open()
  await screen.findByRole('heading', { level: 3, name: 'Правило' })
  await emitState(ids.map((id) => [id, true]))
  expect(answerCalls()).toEqual(ids.slice(0, 4))

  await held[1].release()
  await waitFor(() => expect(answerCalls()).toEqual(ids.slice(0, 5)))
})

test('[web-live-lesson/R8-S6] A read with no answer, and a late one', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const late = gate(json([]))
  backend({
    [answersOf('b')]: inTurn(
      json(BORISS),
      late.route,
      json([...BORISS, answer('i3', 'unchecked')]),
    ),
  })
  await running()

  await saved('b', 'i3')
  const signal = (calls(answersOf('b'))[1][1] as RequestInit).signal!
  await pass(19_000)
  expect(signal.aborted).toBe(false)
  expectAnswered('Борис Ёлкин', 'Answered: 1 of 3')

  await pass(1_000)
  expect(signal.aborted).toBe(true)
  expect(within(row('Борис Ёлкин')).getByRole('alert').textContent).toBe(
    LOAD_FAILED,
  )
  expect(tryAgainFor('Борис Ёлкин')).toBeTruthy()

  await saved('b', 'i3')
  expectAnswered('Борис Ёлкин', 'Answered: 2 of 3')
  await late.release()
  expectAnswered('Борис Ёлкин', 'Answered: 2 of 3')
  expect(within(panel()).queryByRole('alert')).toBeNull()
})

test('[web-live-lesson/R8-S7] Several new answers, and a repeated text', async () => {
  const both = json([
    answer('i2', 'wrong', at(11)),
    answer('i4', 'correct', at(11)),
  ])
  const second = json([
    answer('i2', 'wrong', at(12)),
    answer('i4', 'correct', at(11)),
  ])
  const third = json([
    answer('i2', 'wrong', at(13)),
    answer('i4', 'correct', at(11)),
  ])
  const pending = gate(both)
  const held = [gate(second), gate(third)]
  backend({
    [answersOf('b')]: inTurn(
      json(BORISS),
      pending.route,
      // The one more read that the event during the pending one gives.
      both,
      held[0].route,
      held[1].route,
    ),
  })
  await running()

  await saved('b', 'i2')
  await saved('b', 'i4')
  await pending.release()
  await waitFor(() =>
    expect(region().textContent).toBe('Борис Ёлкин: new answers: 2.'),
  )

  for (const read of held) {
    await saved('b', 'i2')
    expect(region().textContent).toBe('')
    await read.release()
    await waitFor(() => expect(region().textContent).toBe(NEW_ITEM_2))
  }
})

test('[web-live-lesson/R8-S8] What is not announced', async () => {
  const verdict = [answer('i2', 'correct', { comment: 'Хорошо.' })]
  const hidden = [...BORISS, answer('ih', 'correct')]
  for (const [itemId, read, counts] of [
    ['i2', verdict, ['Correct 1', 'Not correct 0', 'To check 0']],
    ['i2', [], ['Correct 0', 'Not correct 0', 'To check 0']],
    ['ih', hidden, ['Correct 0', 'Not correct 1', 'To check 0']],
  ] as const) {
    const again = json([answer('i2', 'correct', at(20))])
    backend({
      [answersOf('b')]: inTurn(json(BORISS), json(read), again),
    })
    const view = await running()
    const texts = writes()

    await saved('b', itemId)
    expect(calls(answersOf('b'))).toHaveLength(2)
    expect(countsOf('Борис Ёлкин')).toEqual(counts)
    expect(texts).toEqual([])
    expect(region().textContent).toBe('')

    // After the reset the item is answered anew.
    if (read.length === 0) {
      await saved('b', 'i2')
      expect(region().textContent).toBe(NEW_ITEM_2)
    }
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R8-S10] A failed read and a retry announce nothing', async () => {
  backend({
    [answersOf('b')]: inTurn(
      json(BORISS),
      failing,
      json([...BORISS, answer('i3', 'unchecked')]),
    ),
  })
  await running()
  const texts = writes()

  await saved('b', 'i3')
  await act(async () => fireEvent.click(tryAgainFor('Борис Ёлкин')))
  expectAnswered('Борис Ёлкин', 'Answered: 2 of 3')
  expect(texts).toEqual([])
  expect(region().textContent).toBe('')
})

test('[web-live-lesson/R8-S11] Answers stay out of the announcement and the logs', async () => {
  const SECRET = 'секретный ответ'
  const secret = (minute: number) =>
    json([answer('i2', 'unchecked', { answer: SECRET, ...at(minute) })])
  const logged = (['debug', 'log', 'info', 'warn', 'error'] as const).map(
    (level) => vi.spyOn(console, level),
  )
  for (const second of [secret(11), failing]) {
    backend({ [answersOf('b')]: inTurn(secret(10), second) })
    const view = await running()
    await saved('b', 'i2')

    if (second === failing) {
      expect(within(row('Борис Ёлкин')).getByRole('alert')).toBeTruthy()
    } else {
      expect(region().textContent).toBe(NEW_ITEM_2)
    }
    for (const status of screen.getAllByRole('status')) {
      expect(status.textContent).not.toContain(SECRET)
    }
    const written = logged.flatMap((spy) => spy.mock.calls.flat())
    expect(
      written.map((each) => `${String(each)} ${JSON.stringify(each)}`).join(),
    ).not.toContain(SECRET)
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
  for (const spy of logged) spy.mockRestore()
})

test('[web-live-lesson/R8-S13] A new answer in Russian is announced', async () => {
  await setUiLanguage('ru')
  const both = json([
    answer('i2', 'wrong', at(11)),
    answer('i4', 'correct', at(11)),
  ])
  const pending = gate(both)
  backend({
    [answersOf('b')]: inTurn(json([]), json(BORISS), pending.route, both),
  })
  await running()

  await saved('b', 'i2')
  expect(region().textContent).toBe(
    'Борис Ёлкин: получен ответ на элемент 2 в части «Разминка».',
  )
  // Two events, covered by one applied read.
  await saved('b', 'i2')
  await saved('b', 'i4')
  await pending.release()
  await waitFor(() =>
    expect(region().textContent).toBe('Борис Ёлкин: новые ответы: 2.'),
  )
})

test('[web-live-lesson/R8-S14] An answer sent during the first read', async () => {
  for (const held of [BORISS, []]) {
    const first = gate(json(held))
    backend({ [answersOf('b')]: inTurn(first.route, json(BORISS)) })
    const view = await running()
    const texts = writes()

    await saved('b', 'i2')
    await first.release()
    await waitFor(() => expect(calls(answersOf('b'))).toHaveLength(2))
    await waitFor(() => expect(region().textContent).toBe(NEW_ITEM_2))
    expect(texts).toEqual([NEW_ITEM_2])
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

// An answer with the item it answers, as the panel shows it.
const full = (
  itemId: string,
  result: string,
  changes: Record<string, unknown> = {},
) => {
  const found = WARM_UP.find((each) => each.id === itemId)!
  return answer(itemId, result, {
    item: { type: found.type, title: found.title, payload: found.payload },
    ...changes,
  })
}
const FULL = [
  full('i2', 'correct'),
  full('i3', 'unchecked', { answer: 'Я читал' }),
]
const WAITING = 'Waiting for the teacher'
const GONE = 'This answer no longer exists. The list has been updated.'

const openAnswers = (name: string) =>
  act(async () => fireEvent.click(answersButton(name)!))
const detail = (name: string) => screen.getByRole('region', { name })
const headings = (name: string) =>
  within(detail(name))
    .getAllByRole('heading')
    .map((each) => `${each.tagName} ${each.textContent}`)
const backButton = () =>
  screen.getByRole('button', { name: 'Back to students' })
const studentsHeading = () =>
  within(panel()).getByRole('heading', { level: 2, name: 'Students' })
const entry = (name: string, title: RegExp) =>
  within(detail(name))
    .getByRole('heading', { level: 4, name: title })
    .closest('section')!
// Presses "Add comment" on an entry and types; returns the field.
async function typeComment(title: string, text: string) {
  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: `Add comment: ${title}` }),
    ),
  )
  const field = screen.getByRole('textbox', {
    name: `Comment: ${title}`,
  }) as HTMLTextAreaElement
  fireEvent.change(field, { target: { value: text } })
  return field
}
const writeCalls = () =>
  fetchMock.mock.calls.filter(
    (call) => ((call[1] as RequestInit).method ?? 'GET') !== 'GET',
  )

test('[web-live-lesson/R9-S1] Opening a participant’s answers', async () => {
  backend({
    [answersOf('a')]: json([
      ...FULL,
      full('ih', 'correct', { teacherOnly: true }),
    ]),
  })
  await running()

  await openAnswers('Анна Петрова')

  const shown = detail('Анна Петрова')
  expect(screen.queryByRole('region', { name: 'Students' })).toBeNull()
  expect(backButton()).toBeTruthy()
  expect(headings('Анна Петрова')).toEqual([
    'H2 Анна Петрова',
    'H3 Разминка',
    'H4 2. Пропуски',
    'H4 3. Мой день',
    'H4 Скрытое',
  ])
  expect(within(shown).getByText('Answered: 2 of 3')).toBeTruthy()
  for (const count of ['Correct 1', 'Not correct 0', 'To check 1']) {
    expect(
      within(shown)
        .getAllByRole('listitem')
        .map((each) => each.textContent),
    ).toContain(count)
  }
  // As on the results page: the result, the answer and the review controls.
  expect(
    within(entry('Анна Петрова', /Мой день/)).getByText(WAITING),
  ).toBeTruthy()
  expect(within(shown).getByText('Я читал')).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Mark correct: Мой день' }),
  ).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Add comment: Пропуски' }),
  ).toBeTruthy()
  expect(
    within(entry('Анна Петрова', /Скрытое/)).getByText('Hidden from students'),
  ).toBeTruthy()
  expect(document.activeElement).toBe(
    within(shown).getByRole('heading', { level: 2 }),
  )
  expect(answerCalls()).toEqual(['a', 'b'])
  expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 2 of 2'])
})

test('[web-live-lesson/R9-S2] Back to the list, by keyboard', async () => {
  backend({ [answersOf('a')]: json(FULL) })
  await running()
  await openAnswers('Анна Петрова')

  const focused = document.activeElement!
  await act(async () => fireEvent.keyDown(focused, { key: 'Escape' }))
  expect(detail('Анна Петрова')).toBeTruthy()
  expect(document.activeElement).toBe(focused)

  const back = backButton()
  expect(back.tagName).toBe('BUTTON')
  expect(back.getAttribute('tabindex')).toBeNull()
  await act(async () => fireEvent.click(back))
  expect(screen.queryByRole('region', { name: 'Анна Петрова' })).toBeNull()
  await waitForFocus(() => answersButton('Анна Петрова'))
})

test('[web-live-lesson/R9-S3] An answer waiting for check', async () => {
  const VERDICT = `teacher/courses/c1/students/a/lessons/l1/items/i3/answer/verdict`
  const marked = [
    full('i2', 'correct'),
    full('i3', 'correct', { checkedAt: '2026-03-02T09:20:00Z' }),
  ]
  backend({
    [answersOf('a')]: inTurn(json(FULL), json(marked)),
    [VERDICT]: () => new Response(null, { status: 204 }),
  })
  await running()
  expect(countsOf('Анна Петрова')).toEqual([
    'Correct 1',
    'Not correct 0',
    'To check 1',
  ])
  await openAnswers('Анна Петрова')
  expect(
    within(entry('Анна Петрова', /Мой день/)).getByText(WAITING),
  ).toBeTruthy()
  const texts = writes()

  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Mark correct: Мой день' }),
    ),
  )

  expect(writeCalls()).toHaveLength(1)
  const [url, init] = writeCalls()[0] as [string, RequestInit]
  expect(url).toBe(`/api/${VERDICT}`)
  expect(init.method).toBe('PUT')
  expect(JSON.parse(init.body as string)).toEqual({
    result: 'correct',
    submittedAt: FULL[1].submittedAt,
  })
  expect(calls(answersOf('a'))).toHaveLength(2)
  expect(calls(answersOf('b'))).toHaveLength(1)
  await saved('a', 'i3')
  expect(texts).toEqual([])
  expect(region().textContent).toBe('')
  await act(async () => fireEvent.click(backButton()))
  expect(countsOf('Анна Петрова')).toEqual([
    'Correct 2',
    'Not correct 0',
    'To check 0',
  ])
})

test('[web-live-lesson/R9-S4] A re-read keeps the typed comment and the focus', async () => {
  const newer = [
    full('i2', 'correct'),
    full('i3', 'unchecked', at(30)),
    full('i4', 'correct', at(30)),
  ]
  backend({ [answersOf('a')]: inTurn(json(FULL), json(newer)) })
  await running()
  await openAnswers('Анна Петрова')
  const field = await typeComment('Мой день', 'Хорошая работа')
  field.focus()
  field.setSelectionRange(3, 3)

  await saved('a', 'i3')

  expect(
    within(entry('Анна Петрова', /Мой день/)).getByText(
      'The student sent a new answer',
    ),
  ).toBeTruthy()
  expect(entry('Анна Петрова', /4\. Правда или нет/)).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Comment: Мой день' })).toBe(field)
  expect(field.value).toBe('Хорошая работа')
  expect(document.activeElement).toBe(field)
  expect([field.selectionStart, field.selectionEnd]).toEqual([3, 3])

  const before = detail('Анна Петрова').innerHTML
  await saved('b', 'i2')
  expect(calls(answersOf('b'))).toHaveLength(2)
  expect(detail('Анна Петрова').innerHTML).toBe(before)
})

test('[web-live-lesson/R9-S5] An answer is removed while the teacher is in it', async () => {
  for (const inside of [true, false]) {
    backend({
      [answersOf('a')]: inTurn(json(FULL), json([FULL[0]])),
    })
    const view = await running()
    await openAnswers('Анна Петрова')
    const field = await typeComment(
      inside ? 'Мой день' : 'Пропуски',
      inside ? '' : 'Черновик',
    )
    field.focus()

    await saved('a', 'i3')

    expect(
      within(detail('Анна Петрова')).queryByRole('heading', {
        name: /Мой день/,
      }),
    ).toBeNull()
    if (inside) {
      expect(
        within(detail('Анна Петрова')).getByRole('alert').textContent,
      ).toBe(GONE)
      expect(document.activeElement).toBe(
        within(detail('Анна Петрова')).getByRole('heading', { level: 2 }),
      )
    } else {
      expect(screen.queryByText(GONE)).toBeNull()
      expect(document.activeElement).toBe(field)
      expect(field.value).toBe('Черновик')
    }
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S6] A student who is loading or has no answers', async () => {
  for (const read of [json([]), failing]) {
    const held = gate(read)
    backend({ [answersOf('b')]: held.route })
    const view = await running()
    await openAnswers('Борис Ёлкин')

    const shown = () => within(detail('Борис Ёлкин'))
    expect(backButton()).toBeTruthy()
    expect(headings('Борис Ёлкин')).toEqual(['H2 Борис Ёлкин'])
    expect(shown().getByText('Loading…')).toBeTruthy()

    await held.release()
    expect(shown().queryByText('Loading…')).toBeNull()
    if (read === failing) {
      expect(shown().getByRole('alert').textContent).toBe(LOAD_FAILED)
      expect(tryAgainFor('Борис Ёлкин').textContent).toBe('Try again')
      expect(shown().queryByText('No answers yet.')).toBeNull()
      expect(shown().queryByText(/^Answered: /)).toBeNull()
      expect(shown().queryByRole('listitem')).toBeNull()
    } else {
      expect(shown().getByText('No answers yet.')).toBeTruthy()
    }
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S8] A re-read fails while the panel is open', async () => {
  for (const moved of [false, true]) {
    const again = gate(json(FULL))
    backend({
      [answersOf('a')]: inTurn(json(FULL), failing, again.route),
    })
    const view = await running()
    await openAnswers('Анна Петрова')
    const field = await typeComment('Мой день', 'Черновик')

    await saved('a', 'i2')

    const shown = within(detail('Анна Петрова'))
    const alert = shown.getByRole('alert')
    expect(alert.textContent).toBe(LOAD_FAILED)
    expect(shown.queryByText(/^Answered: /)).toBeNull()
    expect(
      alert.compareDocumentPosition(entry('Анна Петрова', /Пропуски/)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(entry('Анна Петрова', /Мой день/)).toBeTruthy()
    expect(field.value).toBe('Черновик')
    expect(counter('Пропуски')).toContain('Not loaded: 1')

    const button = tryAgainFor('Анна Петрова')
    button.focus()
    await act(async () => fireEvent.click(button))
    if (moved) field.focus()
    await again.release()

    expect(shown.queryByRole('alert')).toBeNull()
    expect(shown.getByText('Answered: 2 of 3')).toBeTruthy()
    expect(field.value).toBe('Черновик')
    expect(document.activeElement).toBe(
      moved ? field : shown.getByRole('heading', { level: 2 }),
    )
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S14] A lost connection with the panel open', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  backend({ [answersOf('a')]: json(FULL) })
  await running()
  await openAnswers('Анна Петрова')
  const field = await typeComment('Мой день', 'Черновик')

  act(() => stream().drop())
  await pass(8_000)

  expect(screen.getByText(LOST)).toBeTruthy()
  expect(entry('Анна Петрова', /Пропуски/)).toBeTruthy()
  expect(field.value).toBe('Черновик')
  expect(field.disabled).toBe(false)
  for (const button of within(detail('Анна Петрова')).getAllByRole('button')) {
    expect((button as HTMLButtonElement).disabled).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBeNull()
  }
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Save: Мой день' })),
  )
  expect(writeCalls()).toHaveLength(1)
  expect((writeCalls()[0][1] as RequestInit).method).toBe('PUT')
})

test('[web-live-lesson/R9-S17] A focused row control is replaced or removed', async () => {
  for (const moved of [false, true]) {
    let sessions = 0
    backend({
      [SESSION]: () =>
        Response.json(++sessions === 1 ? session() : session([BORIS])),
      [answersOf('a')]: inTurn(json(ANNAS), failing, json(ANNAS), missing),
    })
    const view = await running()
    const elsewhere = answersButton('Борис Ёлкин')!
    const focusOn = (own: HTMLElement) => (moved ? elsewhere : own).focus()

    focusOn(answersButton('Анна Петрова')!)
    await saved('a', 'i2')
    expect(document.activeElement).toBe(
      moved ? elsewhere : tryAgainFor('Анна Петрова'),
    )

    focusOn(tryAgainFor('Анна Петрова'))
    await saved('a', 'i2')
    expect(document.activeElement).toBe(
      moved ? elsewhere : answersButton('Анна Петрова'),
    )

    focusOn(answersButton('Анна Петрова')!)
    await saved('a', 'i2')
    await waitFor(() =>
      expect(within(panel()).queryByText('Анна Петрова')).toBeNull(),
    )
    expect(document.activeElement).toBe(moved ? elsewhere : studentsHeading())
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S19] Entries under their parts', async () => {
  const essay = item('i5', 'free-text', 'Рассказ', { prompt: 'Расскажите.' })
  let attempts = 0
  backend({
    [P]: json([part('p1', 'Разминка', 1), part('p2', 'Практика', 2)]),
    [items('p1')]: () =>
      ++attempts === 1 ? failing() : Response.json(WARM_UP),
    [items('p2')]: json([essay]),
    [answersOf('a')]: json([
      full('i2', 'correct'),
      answer('i5', 'unchecked', {
        item: { type: 'free-text', title: 'Рассказ', payload: essay.payload },
      }),
    ]),
  })
  await open()
  await screen.findByRole('heading', { level: 3, name: 'Рассказ' })
  await emitState()
  await openAnswers('Анна Петрова')
  const field = await typeComment('Пропуски', 'Черновик')

  expect(headings('Анна Петрова')).toEqual([
    'H2 Анна Петрова',
    'H3 Пропуски',
    'H3 Практика',
    'H4 1. Рассказ',
  ])

  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Try again' })),
  )
  await waitFor(() =>
    expect(headings('Анна Петрова')).toEqual([
      'H2 Анна Петрова',
      'H3 Разминка',
      'H4 2. Пропуски',
      'H3 Практика',
      'H4 1. Рассказ',
    ]),
  )
  expect(screen.getByRole('textbox', { name: 'Comment: Пропуски' })).toBe(field)
  expect(field.value).toBe('Черновик')
})

const ENDED = 'The live lesson has ended.'
const LEFT = 'Борис Ёлкин is no longer in this live lesson.'
const LESSON_PATH = '/teacher/courses/c1/lessons/l1'
const commentOf = (studentId: string, itemId: string) =>
  `teacher/courses/c1/students/${studentId}/lessons/l1/items/${itemId}/answer/comment`
const noContent: Route = () => new Response(null, { status: 204 })

const emitEnded = () =>
  act(async () =>
    stream().emit('ended', {
      sessionId: 's1',
      endedAt: '2026-03-02T10:00:00Z',
    }),
  )
const press = (element: HTMLElement) =>
  act(async () => fireEvent.click(element))
const pressButton = (name: string) =>
  press(screen.getByRole('button', { name }))
const heading1 = () => screen.getByRole('heading', { level: 1 })
const discardDialog = () =>
  screen.queryByRole('dialog', { name: 'Discard changes?' })
const students = () => screen.queryByRole('region', { name: 'Students' })
const answersPanel = (name = 'Анна Петрова') =>
  screen.queryByRole('region', { name })
const saveButton = (title: string) =>
  screen.getByRole('button', { name: `Save: ${title}` })

// The panel of a student with a comment typed on one of their entries.
async function draftOf(name = 'Анна Петрова', title = 'Мой день') {
  await openAnswers(name)
  const field = await typeComment(title, 'Черновик')
  field.focus()
  return field
}
const ONLY_A: [string, boolean][] = [['a', true]]

test('[web-live-lesson/R9-S10] A 404 for a student or a session that is gone', async () => {
  for (const open of [false, true]) {
    let sessions = 0
    backend({
      [SESSION]: () =>
        Response.json(++sessions === 1 ? session() : session([ANNA])),
      [answersOf('b')]: open ? inTurn(json(BORISS), missing) : missing,
    })
    const view = await running()
    if (open) {
      await openAnswers('Борис Ёлкин')
      backButton().focus()
      await saved('b', 'i2')
    }
    await waitFor(() => expect(screen.queryByText('Борис Ёлкин')).toBeNull())
    expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 1 of 1'])
    expect(students()).toBeTruthy()
    if (open) {
      expect(answersPanel('Борис Ёлкин')).toBeNull()
      expect(document.activeElement).toBe(studentsHeading())
      expect(region().textContent).toBe(LEFT)
    }
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }

  const over = { ...session(), endedAt: '2026-03-02T10:00:00Z' }
  for (const second of [missing, json(over)]) {
    backend({
      [SESSION]: inTurn(json(session()), second),
      [answersOf('b')]: missing,
    })
    const view = await open()
    await screen.findByRole('heading', { level: 3, name: 'Правило' })
    await emitState()
    await waitFor(() => expect(screen.getByText(ENDED)).toBeTruthy())
    expect(students()).toBeNull()
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S11] The open participant leaves the list', async () => {
  for (const moved of [false, true]) {
    backend()
    const view = await running()
    await openAnswers('Борис Ёлкин')
    await act(async () =>
      stream().emit('presence-changed', { studentId: 'b', connected: false }),
    )
    expect(answersPanel('Борис Ёлкин')).toBeTruthy()

    const elsewhere = screen.getByRole('link', { name: en.rail.courses })
    const focused = moved ? elsewhere : backButton()
    focused.focus()
    await emitState(ONLY_A)

    expect(answersPanel('Борис Ёлкин')).toBeNull()
    expect(within(panel()).queryByText('Борис Ёлкин')).toBeNull()
    expect(document.activeElement).toBe(moved ? elsewhere : studentsHeading())
    expect(region().textContent).toBe(LEFT)
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S12] The open participant leaves while a comment is typed', async () => {
  for (const run of ['save', 'cancel', 'return'] as const) {
    const read = json([full('i2', 'wrong')])
    backend({
      [answersOf('b')]: run === 'return' ? read : inTurn(read, missing),
      [commentOf('b', 'i2')]: missing,
    })
    const view = await running()
    const field = await draftOf('Борис Ёлкин', 'Пропуски')

    await emitState(ONLY_A)

    expect(answersPanel('Борис Ёлкин')).toBeTruthy()
    expect(field.value).toBe('Черновик')
    const banner = screen.getByText(LEFT)
    expect(banner.closest('[role="status"]')).toBeTruthy()
    expect(screen.getAllByText(LEFT)).toHaveLength(1)
    expect(region().textContent).toBe('')
    expect(calls(answersOf('b'))).toHaveLength(1)

    if (run === 'return') {
      await emitState()
      expect(screen.queryByText(LEFT)).toBeNull()
      expect(answersPanel('Борис Ёлкин')).toBeTruthy()
      expect(field.value).toBe('Черновик')
      await press(backButton())
      await pressButton('Discard changes')
      // With nothing typed the next leave is announced; a panel opened after it empties that.
      await openAnswers('Борис Ёлкин')
      await emitState(ONLY_A)
      expect(region().textContent).toBe(LEFT)
      await openAnswers('Анна Петрова')
      expect(region().textContent).toBe('')
    } else if (run === 'cancel') {
      await pressButton('Cancel: Пропуски')
      await pressButton('Discard changes')
      expect(answersPanel('Борис Ёлкин')).toBeTruthy()
      await press(backButton())
      expect(discardDialog()).toBeNull()
    } else {
      await press(saveButton('Пропуски'))
      expect(calls(answersOf('b'))).toHaveLength(2)
      expect(calls(SESSION)).toHaveLength(1)
      expect(field.value).toBe('Черновик')
      expect(screen.getByText(en.errors.generic)).toBeTruthy()
      await press(backButton())
      expect(discardDialog()).toBeTruthy()
      await pressButton('Discard changes')
    }
    expect(answersPanel('Борис Ёлкин')).toBeNull()
    if (run !== 'return') await waitForFocus(studentsHeading)
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S13] Leaving with typed text asks first', async () => {
  const controls = [
    { get: backButton, wide: true, goes: null },
    {
      get: () => screen.getByRole('link', { name: 'Back: Прошедшее время' }),
      wide: true,
      goes: LESSON_PATH,
    },
    {
      get: () => screen.getByRole('button', { name: 'Back: Прошедшее время' }),
      wide: false,
      goes: LESSON_PATH,
    },
    {
      get: () => screen.getByRole('link', { name: en.rail.courses }),
      wide: true,
      goes: '/teacher',
    },
  ]
  for (const control of controls) {
    backend({ [answersOf('a')]: json(FULL) })
    const view = await running()
    act(() => setWide(control.wide))
    const field = await draftOf()
    const opener = control.get()

    await press(opener)
    expect(discardDialog()).toBeTruthy()
    expect(
      within(discardDialog()!).getByText('The unsaved comment will be lost.'),
    ).toBeTruthy()
    await pressButton('Keep editing')
    expect(discardDialog()).toBeNull()
    expect(path).toBe('/teacher/live/s1')
    expect(field.isConnected).toBe(true)
    expect(field.value).toBe('Черновик')
    await waitForFocus(opener)

    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(true)

    await press(opener)
    await pressButton('Discard changes')
    if (control.goes === null) {
      expect(answersPanel()).toBeNull()
      await waitForFocus(() => answersButton('Анна Петрова'))
    } else {
      await waitFor(() => expect(path).toBe(control.goes))
    }
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }

  backend({ [answersOf('a')]: json(FULL) })
  await running()
  await draftOf()
  await pressButton('End live lesson')
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(
    screen.getByRole('dialog', { name: 'End the live lesson?' }),
  ).toBeTruthy()
})

test('[web-live-lesson/R9-S15] The panel in Russian', async () => {
  await setUiLanguage('ru')
  backend({
    me: json({
      id: '1',
      name: 'Tess Teacher',
      email: 't@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
      nativeLanguage: 'ru',
    }),
    [answersOf('a')]: json(FULL),
  })
  await running()
  await press(screen.getByRole('button', { name: 'Ответы: Анна Петрова' }))
  const shown = detail('Анна Петрова')
  expect(
    within(shown).getByRole('button', { name: 'К списку учеников' }),
  ).toBeTruthy()
  expect(within(shown).getByText('Отвечено: 2 из 3')).toBeTruthy()
  expect(within(shown).getByText('Ждёт проверки учителем')).toBeTruthy()
  await pressButton('Добавить комментарий: Мой день')
  fireEvent.change(
    screen.getByRole('textbox', { name: 'Комментарий: Мой день' }),
    { target: { value: 'Черновик' } },
  )

  await emitState([['b', true]])

  // Unit tests read the copy with plain spaces after one-letter words (vite.config.ts).
  expect(
    within(detail('Анна Петрова')).getByText(
      'Анна Петрова: ученика больше нет в этом онлайн-уроке.',
    ),
  ).toBeTruthy()
})

test('[web-live-lesson/R9-S18] A focused panel control or the dialog’s opener is removed', async () => {
  for (const wide of [true, false]) {
    backend({ [answersOf('a')]: inTurn(json(FULL), failing, json(FULL)) })
    const view = await running()
    act(() => setWide(wide))
    await draftOf()
    await saved('a', 'i2')
    const retry = within(detail('Анна Петрова')).getByRole('button', {
      name: /Try again/,
    })
    retry.focus()
    await saved('a', 'i2')
    expect(screen.queryByText(LOAD_FAILED)).toBeNull()
    expect(document.activeElement).toBe(
      within(detail('Анна Петрова')).getByRole('heading', { level: 2 }),
    )

    await press(
      screen.getByRole(wide ? 'link' : 'button', {
        name: 'Back: Прошедшее время',
      }),
    )
    expect(discardDialog()).toBeTruthy()
    await emitEnded()
    await pressButton('Keep editing')
    await waitForFocus(heading1)
    expect(answersPanel()).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R9-S20] A save for a student who has left', async () => {
  backend({
    [answersOf('b')]: inTurn(
      json([full('i2', 'wrong')]),
      json([full('i2', 'wrong', { comment: 'Черновик' })]),
    ),
    [commentOf('b', 'i2')]: noContent,
  })
  const view = await running()
  await draftOf('Борис Ёлкин', 'Пропуски')
  await emitState(ONLY_A)

  await press(saveButton('Пропуски'))

  expect(
    screen.queryByRole('textbox', { name: 'Comment: Пропуски' }),
  ).toBeNull()
  expect(screen.getByText('Черновик')).toBeTruthy()
  expect(screen.getByText('Saved.')).toBeTruthy()
  expect(calls(answersOf('b'))).toHaveLength(2)
  expect(calls(SESSION)).toHaveLength(1)
  expect(answersPanel('Борис Ёлкин')).toBeTruthy()
  await press(backButton())
  expect(discardDialog()).toBeNull()
  expect(students()).toBeTruthy()
  view.unmount()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  backend({
    [SESSION]: inTurn(
      json(session()),
      json({ ...session(), endedAt: '2026-03-02T10:00:00Z' }),
    ),
    [answersOf('b')]: inTurn(json([full('i2', 'wrong')]), missing),
    [commentOf('b', 'i2')]: noContent,
  })
  await running()
  await draftOf('Борис Ёлкин', 'Пропуски')

  await press(saveButton('Пропуски'))

  await waitFor(() => expect(screen.getByText(ENDED)).toBeTruthy())
  expect(answersPanel('Борис Ёлкин')).toBeTruthy()
  expect(screen.getByText('Saved.')).toBeTruthy()
  for (const button of within(entry('Борис Ёлкин', /Пропуски/)).getAllByRole(
    'button',
  )) {
    expect(button.getAttribute('aria-disabled')).not.toBe('true')
  }
})

test('[web-live-lesson/R3-S15] The end keeps an answers panel with unsent text', async () => {
  for (const own of [false, true]) {
    backend({
      [answersOf('a')]: json(FULL),
      [commentOf('a', 'i3')]: noContent,
      [`${SESSION}/end`]: noContent,
    })
    const view = await running()
    const field = await draftOf()

    if (own) {
      await pressButton('End live lesson')
      await press(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'End live lesson',
        }),
      )
    } else {
      await emitEnded()
    }

    expect(screen.getByText(ENDED)).toBeTruthy()
    expect(screen.queryByText('Правило')).toBeNull()
    expect(students()).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Comment: Мой день' })).toBe(
      field,
    )
    expect(field.value).toBe('Черновик')
    if (own) await waitForFocus(heading1)
    else expect(document.activeElement).toBe(field)

    await press(saveButton('Мой день'))
    expect(writeCalls().at(-1)![0]).toBe(`/api/${commentOf('a', 'i3')}`)
    expect(calls(answersOf('a'))).toHaveLength(2)
    expect(calls(answersOf('b'))).toHaveLength(1)
    expect(answersPanel()).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R10-S10] A follow write with the answers panel open, the last one finding the session over', async () => {
  let writes = 0
  backend({
    [answersOf('a')]: json(FULL),
    [`${SESSION}/state`]: () =>
      ++writes < 3
        ? noContent()
        : new Response(JSON.stringify({ code: 'LIVE_SESSION_ENDED' }), {
            status: 409,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
  })
  await running()
  const field = await draftOf()

  // Following works beside the open panel and asks nothing about the typed text.
  await pressButton('Focus: Мой день')
  await pressButton('Clear')
  expect(writes).toBe(2)
  expect(discardDialog()).toBeNull()
  expect(field.disabled).toBe(false)
  expect(field.value).toBe('Черновик')

  field.focus()
  await pressButton('Bring students here: Разминка')

  expect(screen.getByText(ENDED)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: /^Focus:/ })).toBeNull()
  expect(screen.getByRole('textbox', { name: 'Comment: Мой день' })).toBe(field)
  expect(field.value).toBe('Черновик')
  expect(document.activeElement).toBe(field)
})

test('[web-live-lesson/R10-S1] An untitled item is named by the number its block shows', async () => {
  backend({
    [items('p1')]: json([
      theory,
      trueFalse('ih', 'Скрытое', { teacherOnly: true }),
      gapFill('i2', ''),
    ]),
  })
  await running()

  await waitFor(() => expect(screen.getByText('Item 2')).toBeTruthy())
  expect(
    screen.getByRole('button', { name: 'Focus: Разминка, item 2' }),
  ).toBeTruthy()
})

test('[web-live-lesson/R3-S16] Closing the kept panel', async () => {
  const toLesson = () => screen.getByRole('link', { name: 'Go to the lesson' })
  for (const control of [backButton, toLesson]) {
    backend({ [answersOf('a')]: json(FULL) })
    const view = await running()
    const field = await draftOf()
    await emitEnded()

    await press(control())
    expect(discardDialog()).toBeTruthy()
    await pressButton('Keep editing')
    expect(answersPanel()).toBeTruthy()
    expect(field.value).toBe('Черновик')
    expect(path).toBe('/teacher/live/s1')

    await press(control())
    await pressButton('Discard changes')
    if (control === backButton) {
      expect(answersPanel()).toBeNull()
      expect(students()).toBeNull()
      await waitForFocus(heading1)
    } else {
      await waitFor(() => expect(path).toBe(LESSON_PATH))
    }
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R3-S17] The end closes a panel with nothing to lose', async () => {
  for (const editor of [false, true]) {
    const answers = [
      full('i2', 'correct'),
      full('i3', 'unchecked', { comment: 'Хорошо' }),
    ]
    backend({
      [answersOf('a')]: inTurn(
        json(answers),
        json([...answers, full('i4', 'correct')]),
      ),
    })
    const view = await running()
    await openAnswers('Анна Петрова')
    // An announced answer, for the end to take away.
    await saved('a', 'i4')
    const news = region()
    expect(news.textContent).toContain('answered item 4')
    if (editor) {
      await pressButton('Edit comment: Мой день')
      screen.getByRole('textbox', { name: 'Comment: Мой день' }).focus()
    } else {
      backButton().focus()
    }
    expect(detail('Анна Петрова').contains(document.activeElement)).toBe(true)

    await emitEnded()

    expect(answersPanel()).toBeNull()
    expect(students()).toBeNull()
    expect(screen.getByText(ENDED)).toBeTruthy()
    expect(document.activeElement).toBe(heading1())
    expect(news.isConnected).toBe(true)
    expect(news.textContent).toBe('')
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

// Answers of the items of a hidden part (web-content-structure R31).

const secretGap = gapFill('i5', 'Тайные пропуски')
const secret = (minute: number) =>
  answer('i5', 'correct', {
    ...at(minute),
    item: {
      type: secretGap.type,
      title: secretGap.title,
      payload: secretGap.payload,
    },
  })
const hiddenSecond = [
  part('p1', 'Разминка', 1),
  { ...part('p2', 'Практика', 2), hidden: true },
]

test('[web-content-structure/R31-S5] Answers of hidden items are not counted but stay in the panel', async () => {
  backend({
    [P]: json(hiddenSecond),
    [items('p2')]: json([secretGap]),
    [answersOf('a')]: inTurn(
      json([...FULL, secret(10)]),
      // The next read also turns a visible result, to show when it has been applied.
      json([full('i2', 'wrong'), FULL[1], secret(20)]),
    ),
  })
  const view = await running()
  const announced = writes()

  await waitFor(() =>
    expect(counter('Пропуски')).toEqual(['Item 2', 'Answered: 2 of 2']),
  )
  expect(counter('Мой день')).toEqual(['Item 3', 'Answered: 1 of 2'])
  expect(screen.getAllByText(/^Item \d/)).toHaveLength(3)
  const counts = ['Correct 1', 'Not correct 0', 'To check 1']
  expectAnswered('Анна Петрова', 'Answered: 2 of 3')
  expect(countsOf('Анна Петрова')).toEqual(counts)

  await openAnswers('Анна Петрова')
  const shown = () => detail('Анна Петрова')
  expect(within(shown()).getByText('Answered: 2 of 3')).toBeTruthy()
  const listed = within(shown())
    .getAllByRole('listitem')
    .map((each) => each.textContent)
  for (const count of counts) expect(listed).toContain(count)
  expect(headings('Анна Петрова')).toEqual([
    'H2 Анна Петрова',
    'H3 Разминка',
    'H4 2. Пропуски',
    'H4 3. Мой день',
    'H3 Практика',
    'H4 Тайные пропуски',
  ])

  await saved('a', 'i5')
  await waitFor(() =>
    expect(
      within(shown())
        .getAllByRole('listitem')
        .map((each) => each.textContent),
    ).toContain('Not correct 1'),
  )
  expect(calls(answersOf('a'))).toHaveLength(2)
  expect(announced).toEqual([])
  view.unmount()
  fetchMock.mockReset()
  FakeEventSource.instances = []

  // The only answerable item is in the hidden part.
  vi.useFakeTimers({ shouldAdvanceTime: true })
  backend({
    [P]: json(hiddenSecond),
    [items('p1')]: json([theory]),
    [items('p2')]: json([secretGap]),
  })
  await running()
  await act(() => vi.advanceTimersByTimeAsync(30_000))

  expect(answerCalls()).toEqual([])
  expect(anyNumber()).toBeNull()
  expect(screen.queryByText(/^Answered: /)).toBeNull()
  expect(screen.queryByRole('button', { name: /^Answers/ })).toBeNull()
  expect(within(panel()).queryByText('Loading…')).toBeNull()
})

test('[web-content-structure/R31-S6] The last counted part becomes hidden while a panel is open', async () => {
  const two = [part('p1', 'Разминка', 1), part('p2', 'Практика', 2)]
  backend({
    [P]: inTurn(json(two), json([two[0], { ...two[1], hidden: true }])),
    [items('p1')]: json([theory]),
    [items('p2')]: json([secretGap]),
    [`${SESSION}/state`]: () =>
      new Response(JSON.stringify({ status: 409, code: 'PART_HIDDEN' }), {
        status: 409,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    [answersOf('a')]: json([secret(10)]),
  })
  await running()
  await openAnswers('Анна Петрова')
  await waitFor(() =>
    expect(
      within(detail('Анна Петрова')).getByText(/^Answered: /),
    ).toBeTruthy(),
  )

  await act(async () =>
    fireEvent.click(
      screen.getByRole('button', { name: 'Bring students here: Практика' }),
    ),
  )
  await screen.findByText(en.live.follow.partHidden)

  const shown = detail('Анна Петрова')
  expect(
    within(shown).getByRole('heading', { level: 4, name: /Тайные пропуски/ }),
  ).toBeTruthy()
  expect(within(shown).queryByText(/^Answered: /)).toBeNull()
  expect(
    within(shown).queryByText(/^(Correct|Not correct|To check) /),
  ).toBeNull()

  const before = answerCalls()
  await saved('a', 'i5')
  await saved('b', 'i5')
  expect(answerCalls()).toEqual(before)

  await act(async () => fireEvent.click(backButton()))
  expect(screen.queryByRole('button', { name: /^Answers/ })).toBeNull()
  expect(document.activeElement).toBe(studentsHeading())
})
