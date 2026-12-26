import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { FakeEventSource } from '../test-eventsource'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubEnv('TZ', 'Europe/Moscow')
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await setUiLanguage('en')
})

type Route = () => Response | Promise<Response>

function problem(status: number, code = 'X') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const failing = () => problem(500, 'INTERNAL_ERROR')
const missing = () => problem(404, 'NOT_FOUND')

function gate(answer: () => Response) {
  let release: () => void = () => undefined
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: async () => {
      await wait
      return answer()
    },
    release: () => act(() => release()),
  }
}

const ANNA = { studentId: 'a', name: 'Анна Петрова' }
const BORIS = { studentId: 'b', name: 'Борис Ёлкин' }

const session = (changes: Record<string, unknown> = {}) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: '2026-03-02T09:00:00Z',
  endedAt: null,
  participants: [ANNA, BORIS],
  ...changes,
})
const ended = () => session({ endedAt: '2026-03-02T10:00:00Z' })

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
  title: string | null,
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

const SESSION = 'teacher/live-sessions/s1'
const P = 'teacher/courses/c1/lessons/l1/parts'
const paths = {
  session: SESSION,
  course: 'teacher/courses/c1',
  lessons: 'teacher/courses/c1/lessons',
  parts: P,
  items: (id: string) => `${P}/${id}/items`,
}
const PAGE = '/teacher/live/s1'
const LESSON = '/teacher/courses/c1/lessons/l1'
const TITLE = 'Прошедшее время'

const user = (role: string) =>
  Response.json({
    id: '1',
    name: 'Tess Teacher',
    email: 't@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })

// Every route answers its default unless the test replaces it.
function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
  const all: Record<string, Route> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    [paths.session]: () => Response.json(session()),
    [paths.course]: () =>
      Response.json({
        id: 'c1',
        title: 'Русский A2',
        instructionLanguage: 'en',
        targetLanguage: 'ru',
      }),
    [paths.lessons]: () =>
      Response.json([{ id: 'l1', title: TITLE, position: 1 }]),
    [paths.parts]: () => Response.json([part('p1', 'Разминка', 1)]),
    [paths.items('p1')]: () =>
      Response.json([
        item('i1', 'theory', 'Правило', { text: 'Я **читал** книгу.' }),
        item(
          'i2',
          'theory',
          'Только для учителя',
          { text: 'Ответы' },
          { teacherOnly: true },
        ),
      ]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler() : missing())
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
}

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname}</p>
}

function open({ wide = true }: { wide?: boolean } = {}) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[PAGE]}>
      <App />
      <Where />
    </MemoryRouter>,
    { onCaughtError },
  )
}

const main = () => screen.getByRole('main')
const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })
const title = () => screen.getByRole('heading', { level: 1 })
const where = () => screen.getByTestId('where').textContent
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement
const endButton = () =>
  screen.queryByRole('button', { name: 'End live lesson' })
const panel = () => screen.getByRole('region', { name: 'Students' })
const rows = () =>
  within(panel())
    .queryAllByRole('listitem')
    .map((row) => Array.from(row.children, (cell) => cell.textContent))
const statuses = () =>
  screen.getAllByRole('status').map((status) => status.textContent)
const connectedLine = () => screen.queryByText(/^Connected: /)?.textContent

const stream = () => FakeEventSource.instances.at(-1)!

type Presence = [string, boolean][]

function emitState(presence: Presence, sessionId = 's1') {
  act(() =>
    stream().emit('state', {
      sessionId,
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

const change = (data: unknown) =>
  act(() => stream().emit('presence-changed', data))

// The running page with the session, the lesson and the stream all up.
async function running(presence?: Presence, options?: { wide?: boolean }) {
  const view = open(options)
  await screen.findByText('читал')
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  if (presence) emitState(presence)
  return view
}

test('[web-live-lesson/R2-S1] A running live lesson shows its title, start, participants and lesson', async () => {
  backend()
  await running([
    ['a', true],
    ['b', false],
  ])

  expect(title().textContent).toBe(TITLE)
  expect(screen.getByText('Started: March 2, 2026 at 12:00 PM')).toBeTruthy()
  expect(connectedLine()).toBe('Connected: 1 of 2')
  expect(endButton()).not.toBeNull()
  expect(
    within(panel()).getByRole('heading', { level: 2, name: 'Students' }),
  ).toBeTruthy()
  expect(rows()).toEqual([
    ['Анна Петрова', 'Connected'],
    ['Борис Ёлкин', 'Not connected'],
  ])

  expect(
    screen.getByText('Students do not see what you enter here.'),
  ).toBeTruthy()
  expect(
    screen.getByRole('heading', { level: 2, name: 'Разминка' }),
  ).toBeTruthy()
  expect(
    screen.getByText('читал').closest('[lang]')!.getAttribute('lang'),
  ).toBe('ru')
  expect(screen.queryByText('Только для учителя')).toBeNull()
  expect(screen.queryByText('Ответы')).toBeNull()

  expect(
    screen.getByRole('link', { name: `Back: ${TITLE}` }).getAttribute('href'),
  ).toBe(LESSON)
  const rail = screen.getByRole('navigation')
  expect(within(rail).getAllByRole('link').length).toBeGreaterThan(1)
  expect(rail.querySelector('[aria-current]')).toBeNull()

  expect(FakeEventSource.instances.map((each) => each.url)).toEqual([
    `/api/${SESSION}/events`,
  ])
  expect(
    fetchMock.mock.calls.filter((call) => String(call[0]).includes('presence')),
  ).toEqual([])
})

test("[web-live-lesson/R2-S1] On a phone the title bar's back button leads to the lesson page", async () => {
  backend()
  await running(undefined, { wide: false })
  const back = screen.getByRole('button', { name: `Back: ${TITLE}` })
  expect(screen.getByText('Русский A2')).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  fireEvent.click(back)
  await waitFor(() => expect(where()).toBe(LESSON))
})

test('[web-live-lesson/R2-S2] Before the first state there are names and no marks', async () => {
  backend()
  await running()

  expect(title().textContent).toBe(TITLE)
  expect(screen.getByText(/^Started: /)).toBeTruthy()
  expect(endButton()).not.toBeNull()
  expect(rows()).toEqual([
    ['Анна Петрова', ''],
    ['Борис Ёлкин', ''],
  ])
  expect(connectedLine()).toBeUndefined()
  expect(statuses()).toEqual(['', ''])
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-live-lesson/R2-S3] A presence change updates the mark and the count only', async () => {
  backend()
  await running([
    ['a', false],
    ['b', false],
  ])
  expect(connectedLine()).toBe('Connected: 0 of 2')

  change({ studentId: 'a', connected: true })
  expect(connectedLine()).toBe('Connected: 1 of 2')
  expect(rows()[0]).toEqual(['Анна Петрова', 'Connected'])
  expect(statuses()).toEqual(['', ''])

  change({ studentId: 'a', connected: false })
  expect(connectedLine()).toBe('Connected: 0 of 2')
  expect(rows()[0]).toEqual(['Анна Петрова', 'Not connected'])
  expect(statuses()).toEqual(['', ''])

  const before = fetchMock.mock.calls.length
  const shown = rows()
  change({ studentId: 'zz', connected: true })
  change({ teacherConnected: true })
  await act(async () => {})
  expect(rows()).toEqual(shown)
  expect(connectedLine()).toBe('Connected: 0 of 2')
  expect(fetchMock.mock.calls.length).toBe(before)
})

test('[web-live-lesson/R2-S4] A later state replaces the marks and the list', async () => {
  backend()
  await running([
    ['a', false],
    ['b', true],
  ])
  expect(rows()).toHaveLength(2)

  emitState([['a', true]])
  expect(rows()).toEqual([['Анна Петрова', 'Connected']])
  expect(connectedLine()).toBe('Connected: 1 of 1')

  emitState([
    ['a', false],
    ['b', true],
  ])
  expect(rows()).toEqual([
    ['Анна Петрова', 'Not connected'],
    ['Борис Ёлкин', 'Connected'],
  ])
  await act(async () => {})
  expect(calls(SESSION)).toHaveLength(1)
})

test('[web-live-lesson/R2-S5] A state of another session reads the session again and applies no marks', async () => {
  const second = gate(failing)
  let reads = 0
  backend({
    [paths.session]: () =>
      ++reads === 1 ? Response.json(session()) : second.route(),
  })
  await running()

  emitState([['a', true]], 's2')
  await waitFor(() => expect(calls(SESSION)).toHaveLength(2))
  await second.release()

  expect(title().textContent).toBe(TITLE)
  expect(rows()).toEqual([
    ['Анна Петрова', ''],
    ['Борис Ёлкин', ''],
  ])
  expect(connectedLine()).toBeUndefined()
  expect(endButton()).not.toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-live-lesson/R2-S5] The second read is answered like the first: ended or not found', async () => {
  for (const [answer, text] of [
    [() => Response.json(ended()), en.live.ended],
    [missing, en.live.notFound],
  ] as const) {
    let reads = 0
    backend({
      [paths.session]: () =>
        ++reads === 1 ? Response.json(session()) : answer(),
    })
    const view = await running()
    emitState([['a', true]], 's2')
    expect(await screen.findByText(text)).toBeTruthy()
    expect(endButton()).toBeNull()
    expect(screen.queryByRole('region', { name: 'Students' })).toBeNull()
    expect(stream().readyState).toBe(FakeEventSource.CLOSED)
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R2-S6] A live lesson with no participants', async () => {
  backend({
    [paths.session]: () => Response.json(session({ participants: [] })),
  })
  await running([])

  expect(
    within(panel()).getByText('No students in this live lesson.'),
  ).toBeTruthy()
  expect(connectedLine()).toBe('Connected: 0 of 0')
  expect(screen.getByText('читал')).toBeTruthy()
  expect(endButton()).not.toBeNull()
})

test('[web-live-lesson/R2-S7] A lesson that is loading and then has no parts', async () => {
  const held = gate(() =>
    Response.json([{ id: 'l1', title: TITLE, position: 1 }]),
  )
  backend({
    [paths.lessons]: held.route,
    [paths.parts]: () => Response.json([]),
  })
  open()

  expect(await screen.findByRole('link', { name: 'Back: Lesson' })).toBeTruthy()
  expect(title().textContent).toBe('Live lesson')
  expect(within(main()).getByText('Loading…')).toBeTruthy()
  expect(rows()).toHaveLength(2)
  expect(endButton()).not.toBeNull()

  await held.release()
  await h1(TITLE)
  expect(screen.getByText('This lesson has no content yet.')).toBeTruthy()
  expect(within(main()).queryByText('Loading…')).toBeNull()
})

test('[web-live-lesson/R2-S7] A lesson answering 404 keeps the back link "Back: Lesson"', async () => {
  backend({ [paths.lessons]: missing })
  open()
  await screen.findByText(en.parts.lessonNotFound)
  expect(screen.getByRole('link', { name: 'Back: Lesson' })).toBeTruthy()
  expect(title().textContent).toBe('Live lesson')
})

test('[web-live-lesson/R2-S8] A part that fails to load and its retry', async () => {
  let attempts = 0
  backend({
    [paths.parts]: () =>
      Response.json([part('p1', 'One', 1), part('p2', 'Two', 2)]),
    [paths.items('p2')]: () =>
      ++attempts === 1
        ? failing()
        : Response.json([item('i3', 'theory', 'Ещё', { text: 'второй' })]),
  })
  await running()
  expect(await screen.findByText(en.items.loadFailed)).toBeTruthy()

  tryAgain().focus()
  fireEvent.click(tryAgain())
  await screen.findByText('второй')
  await waitForFocus(() =>
    screen.getByRole('heading', { level: 2, name: 'Two' }),
  )
  expect(FakeEventSource.instances).toHaveLength(1)
  expect(stream().readyState).not.toBe(FakeEventSource.CLOSED)
})

test('[web-live-lesson/R2-S9] A lesson that fails to load keeps the page usable and can be retried', async () => {
  let attempts = 0
  backend({
    [paths.parts]: () =>
      ++attempts === 1 ? failing() : Response.json([part('p1', 'Разминка', 1)]),
  })
  open()
  expect(await screen.findByText(en.parts.loadFailed)).toBeTruthy()
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  emitState([
    ['a', true],
    ['b', true],
  ])
  expect(rows()).toHaveLength(2)
  expect(connectedLine()).toBe('Connected: 2 of 2')
  expect((endButton() as HTMLButtonElement).disabled).toBe(false)

  tryAgain().focus()
  fireEvent.click(tryAgain())
  await screen.findByText('читал')
  await waitForFocus(title)
  expect(screen.queryByText(en.parts.loadFailed)).toBeNull()
})

test('[web-live-lesson/R2-S9] A lesson answering 404 says it was not found', async () => {
  backend({ [paths.parts]: missing })
  open()
  expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  expect(rows()).toHaveLength(2)
  expect(endButton()).not.toBeNull()
})

test('[web-live-lesson/R2-S10] Nothing entered in the lesson is sent', async () => {
  backend({
    [paths.items('p1')]: () =>
      Response.json([
        item('i1', 'theory', null, { text: 'Я **читал** книгу.' }),
        item('i2', 'gap-fill', null, {
          segments: [
            { type: 'text', text: 'Я ' },
            { type: 'gap', acceptedAnswers: ['читал'] },
          ],
        }),
        item('i3', 'true-false', null, {
          allowNotStated: false,
          statements: [{ text: 'Земля плоская.', answer: 'false' }],
        }),
      ]),
  })
  await running()

  const gap = screen.getByRole('textbox') as HTMLInputElement
  fireEvent.change(gap, { target: { value: 'ответ' } })
  fireEvent.keyDown(gap, { key: 'Enter' })
  const choice = screen.getAllByRole('radio')[0] as HTMLInputElement
  fireEvent.click(choice)
  for (const button of within(main()).queryAllByRole('button')) {
    fireEvent.click(button)
  }
  await act(async () => {})

  expect(gap.value).toBe('ответ')
  expect(choice.checked).toBe(true)
  const methods = fetchMock.mock.calls.map(
    (call) => (call[1] as RequestInit | undefined)?.method ?? 'GET',
  )
  expect(methods.filter((method) => method !== 'GET')).toEqual([])
})

test('[web-live-lesson/R2-S11] An unknown live lesson', async () => {
  backend({ [paths.session]: missing })
  open()

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('This live lesson could not be found.')
  expect(title().textContent).toBe('Live lesson')
  expect(
    screen.getByRole('link', { name: 'Go to courses' }).getAttribute('href'),
  ).toBe('/teacher')
  expect(within(main()).queryByRole('list')).toBeNull()
  expect(within(main()).queryByRole('button')).toBeNull()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  expect(FakeEventSource.instances).toHaveLength(0)
  for (const path of [paths.course, paths.lessons, paths.parts]) {
    expect(calls(path)).toHaveLength(0)
  }
})

test('[web-live-lesson/R2-S12] A pending and a failed session read, and a failed retry', async () => {
  const first = gate(failing)
  const retry = gate(failing)
  let reads = 0
  backend({
    [paths.session]: () => (++reads === 1 ? first.route() : retry.route()),
  })
  open()

  await h1('Live lesson')
  expect(screen.getByText('Loading…')).toBeTruthy()
  await first.release()
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('The live lesson could not be loaded.')
  expect(FakeEventSource.instances).toHaveLength(0)

  const button = tryAgain()
  button.focus()
  fireEvent.click(button)
  fireEvent.click(button)
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(calls(SESSION)).toHaveLength(2)
  await retry.release()

  expect(screen.getByRole('alert').textContent).toBe(
    'The live lesson could not be loaded.',
  )
  expect(button.getAttribute('aria-disabled')).toBeNull()
  expect(document.activeElement).toBe(button)
  expect(FakeEventSource.instances).toHaveLength(0)
})

test('[web-live-lesson/R2-S12] A successful, not found or ended retry moves focus to the heading', async () => {
  for (const [answer, shown] of [
    [() => Response.json(session()), 'Анна Петрова'],
    [missing, en.live.notFound],
    [() => Response.json(ended()), en.live.ended],
  ] as const) {
    let reads = 0
    backend({
      [paths.session]: () => (++reads === 1 ? failing() : answer()),
    })
    const view = open()
    await screen.findByRole('alert')
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await screen.findByText(shown)
    await waitForFocus(title)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-live-lesson/R2-S12] A retry leaves focus that the teacher has moved', async () => {
  for (const [answer, shown] of [
    [() => Response.json(session()), 'Анна Петрова'],
    [missing, en.live.notFound],
    [() => Response.json(ended()), en.live.ended],
  ] as const) {
    const retry = gate(answer)
    let reads = 0
    backend({
      [paths.session]: () => (++reads === 1 ? failing() : retry.route()),
    })
    const view = open()
    await screen.findByRole('alert')
    tryAgain().focus()
    fireEvent.click(tryAgain())
    const elsewhere = screen.getByRole('link', { name: en.rail.courses })
    elsewhere.focus()
    await retry.release()
    await screen.findByText(shown)
    await act(async () => {})
    expect(document.activeElement).toBe(elsewhere)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-live-lesson/R2-S13] An ended live lesson on load', async () => {
  backend({ [paths.session]: () => Response.json(ended()) })
  open()

  const notice = await screen.findByText('The live lesson has ended.')
  expect(notice.closest('[role="status"]')).not.toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(title().textContent).toBe('Live lesson')
  expect(screen.getByText('Started: March 2, 2026 at 12:00 PM')).toBeTruthy()
  expect(
    screen.getByRole('link', { name: 'Go to the lesson' }).getAttribute('href'),
  ).toBe(LESSON)
  expect(screen.queryByRole('region', { name: 'Students' })).toBeNull()
  expect(screen.queryByText(en.live.localOnly)).toBeNull()
  expect(connectedLine()).toBeUndefined()
  expect(endButton()).toBeNull()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  await act(async () => {})
  expect(FakeEventSource.instances).toHaveLength(0)
  for (const path of [paths.course, paths.lessons, paths.parts]) {
    expect(calls(path)).toHaveLength(0)
  }
})

test('[web-live-lesson/R2-S14] The running page in Russian', async () => {
  await setUiLanguage('ru')
  backend()
  await running([
    ['a', true],
    ['b', false],
  ])

  expect(screen.getByText('Начало: 2 марта 2026 г. в 12:00')).toBeTruthy()
  expect(screen.getByText('В сети: 1 из 2')).toBeTruthy()
  const students = screen.getByRole('region', { name: 'Ученики' })
  expect(within(students).getByText('В сети')).toBeTruthy()
  expect(within(students).getByText('Не в сети')).toBeTruthy()
  expect(
    screen.getByText('Ученики не видят то, что вы вводите здесь.'),
  ).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'Завершить онлайн-урок' }),
  ).toBeTruthy()
})

test('[web-live-lesson/R2-S15] Only a teacher gets the page', async () => {
  for (const [me, landing] of [
    [() => user('STUDENT'), '/student'],
    [() => user('ADMIN'), '/admin'],
    [() => problem(401, 'UNAUTHENTICATED'), '/login'],
  ] as const) {
    backend({ me })
    const view = open()
    await waitFor(() => expect(where()).toBe(landing))
    await act(async () => {})
    expect(calls(SESSION)).toHaveLength(0)
    expect(FakeEventSource.instances).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-live-lesson/R2-S16] The participants panel is one named tab stop', async () => {
  backend()
  await running()
  expect(panel().getAttribute('tabindex')).toBe('0')
  expect(within(panel()).getByRole('list').getAttribute('tabindex')).toBeNull()
})
