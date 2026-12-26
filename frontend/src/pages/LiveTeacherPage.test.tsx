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
  type NavigateFunction,
  useLocation,
  useNavigate,
} from 'react-router'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import { FakeEventSource } from '../test-eventsource'
import { dropFocus, waitForFocus } from '../test-focus'
import { unanswered } from '../test-unanswered'
import { setWide } from '../test-viewport'
import lessonItemStyles from '../ui/LessonItem.module.css'
import liveHeadStyles from '../ui/LiveHead.module.css'
import liveStatusStyles from '../ui/LiveStatus.module.css'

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

// The URLs whose answer bodies the page has read, for the current `backend`.
let answered: string[] = []

// Waits until the page has read `times` bodies of `path`; `calls()` counts requests sent.
const bodiesRead = (path: string, times: number) =>
  waitFor(() =>
    expect(answered.filter((url) => url === `/api/${path}`)).toHaveLength(
      times,
    ),
  )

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
    'teacher/courses/c1/students/a/lessons/l1/answers': () => Response.json([]),
    'teacher/courses/c1/students/b/lessons/l1/answers': () => Response.json([]),
    ...routes,
  }
  const mine: string[] = []
  answered = mine
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler() : missing()).then((response) => {
      for (const kind of ['json', 'text'] as const) {
        const read = response[kind].bind(response)
        response[kind] = async () => {
          const body = await read()
          mine.push(String(url))
          return body
        }
      }
      return response
    })
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
}

// As the browser's Back and Forward do: a change of address from outside the page.
let navigateTo: NavigateFunction

function Where() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    navigateTo = navigate
  }, [navigate])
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
// The empty line that keeps the count's place until the first `state`.
const countRoom = () => document.querySelector(`.${liveHeadStyles.pending}`)
// Per row, the label whose size the row keeps free for its mark.
const markRooms = () =>
  within(panel())
    .getAllByRole('listitem')
    .map((row) =>
      row
        .querySelector('[aria-hidden="true"] [data-room]')
        ?.getAttribute('data-room'),
    )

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
  expect(statuses()).toEqual(['', '', '', ''])
  expect(screen.queryByRole('alert')).toBeNull()

  // The count and the marks have their room already, with no text in it.
  expect(countRoom()?.textContent).toBe('')
  expect(countRoom()?.getAttribute('aria-hidden')).toBe('true')
  expect(markRooms()).toEqual(['Not connected', 'Not connected'])

  // A change before the first state gives no mark.
  change({ studentId: 'a', connected: true })
  expect(rows()[0]).toEqual(['Анна Петрова', ''])
  expect(connectedLine()).toBeUndefined()

  emitState([['a', true]])
  expect(countRoom()).toBeNull()
  expect(markRooms()).toEqual(['Not connected'])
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
  expect(statuses()).toEqual(['', '', '', ''])

  change({ studentId: 'a', connected: false })
  expect(connectedLine()).toBe('Connected: 0 of 2')
  expect(rows()[0]).toEqual(['Анна Петрова', 'Not connected'])
  expect(statuses()).toEqual(['', '', '', ''])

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

  // A late change for someone the last state did not name brings nobody back.
  change({ studentId: 'b', connected: true })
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
  await bodiesRead(SESSION, 2)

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

test('[web-live-lesson/R2-S5] A second read answered 404 closes the confirmation and focuses the heading', async () => {
  for (const confirm of [true, false]) {
    let reads = 0
    backend({
      [paths.session]: () =>
        ++reads === 1 ? Response.json(session()) : missing(),
    })
    const view = await running()
    const opener = endButton()!
    opener.focus()
    if (confirm) {
      fireEvent.click(opener)
      expect(document.activeElement).toBe(keepButton())
    }

    emitState([['a', true]], 's2')
    await screen.findByText(en.live.notFound)

    expect(dialog()).toBeNull()
    await waitForFocus(title)
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R2-S1] Another session id is another page', async () => {
  const second = '/api/teacher/live-sessions/s2/events'
  backend({
    'teacher/live-sessions/s2': () => Response.json(session({ id: 's2' })),
  })
  await running(CONNECTED)
  emitEnded()
  expect(screen.getByText(en.live.ended)).toBeTruthy()

  act(() => void navigateTo('/teacher/live/s2'))

  await waitFor(() =>
    expect(FakeEventSource.instances.map((each) => each.url)).toEqual([
      `/api/${SESSION}/events`,
      second,
    ]),
  )
  expect(screen.queryByText(en.live.ended)).toBeNull()
  expect(endButton()).not.toBeNull()
  expect(connectedLine()).toBeUndefined()
  expect(rows()).toEqual([
    ['Анна Петрова', ''],
    ['Борис Ёлкин', ''],
  ])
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
  expect(screen.queryByText(en.live.localOnly)).toBeNull()

  await held.release()
  await h1(TITLE)
  expect(screen.getByText('This lesson has no content yet.')).toBeTruthy()
  expect(within(main()).queryByText('Loading…')).toBeNull()
  expect(screen.queryByText(en.live.localOnly)).toBeNull()
})

test('[web-live-lesson/R2-S7] A lesson answering 404 keeps the back link "Back: Lesson"', async () => {
  backend({ [paths.lessons]: missing })
  open()
  await screen.findByText(en.parts.lessonNotFound)
  expect(screen.queryByText(en.live.localOnly)).toBeNull()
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
  expect(screen.queryByText(en.live.localOnly)).toBeNull()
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
  expect(screen.getByText(en.live.localOnly)).toBeTruthy()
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
  const blocks = main().querySelectorAll<HTMLElement>(
    `.${lessonItemStyles.item}`,
  )
  expect(blocks).toHaveLength(3)
  for (const block of blocks) {
    for (const button of within(block).queryAllByRole('button')) {
      fireEvent.click(button)
    }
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
  expect(countRoom()).toBeNull()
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
  expect(countRoom()).toBeNull()
  await first.release()
  const alert = await screen.findByRole('alert')
  expect(countRoom()).toBeNull()
  expect(alert.textContent).toBe('The live lesson could not be loaded.')
  expect(FakeEventSource.instances).toHaveLength(0)

  const button = tryAgain()
  button.focus()
  fireEvent.click(button)
  fireEvent.click(button)
  expect(button.getAttribute('aria-disabled')).toBe('true')
  expect(calls(SESSION)).toHaveLength(2)
  await retry.release()
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull())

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
  expect(countRoom()).toBeNull()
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
  fireEvent.click(screen.getByRole('button', { name: 'Завершить онлайн-урок' }))
  const dialog = screen.getByRole('dialog', { name: 'Завершить онлайн-урок?' })
  expect(
    within(dialog).getByText(
      'Ученики будут отключены. Завершённый онлайн-урок нельзя продолжить.',
    ),
  ).toBeTruthy()
  expect(
    within(dialog).getByRole('button', { name: 'Не завершать' }),
  ).toBeTruthy()
  expect(
    within(dialog).getByRole('button', { name: 'Завершить онлайн-урок' }),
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

const END = `${SESSION}/end`
const noContent = () => new Response(null, { status: 204 })
const LOST = 'Connection lost. Reconnecting…'
const RESTORED = 'Connection restored.'
const CONNECTED: Presence = [
  ['a', true],
  ['b', false],
]

const dialog = () =>
  screen.queryByRole('dialog', { name: 'End the live lesson?' })
const inDialog = (name: string) =>
  within(dialog()!).getByRole('button', { name }) as HTMLButtonElement
const keepButton = () => inDialog('Keep it running')
const confirmButton = () => inDialog('End live lesson')

// As a person does it: the pressed button has focus.
function openConfirmation() {
  const button = endButton()!
  button.focus()
  fireEvent.click(button)
  return button
}

// The texts of every live region that holds `text`.
const regionsWith = (text: string) =>
  Array.from(
    document.querySelectorAll(
      '[role="status"], [role="alert"], [role="log"], [aria-live]',
    ),
    (region) => region.textContent,
  ).filter((content) => content.includes(text))

const emit = (name: string, data: unknown) =>
  act(() => stream().emit(name, data))
const emitEnded = () =>
  emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })

// Runs `ms` of fake time and what it starts.
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

// Fake timers from before the page opens, so the stream's timers are fake too.
async function runningWithFakeTimers(presence: Presence) {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  return running(presence)
}

afterEach(() => {
  vi.useRealTimers()
})

function expectEnded() {
  expect(screen.getByText(en.live.ended)).toBeTruthy()
  expect(
    screen.getByRole('link', { name: 'Go to the lesson' }).getAttribute('href'),
  ).toBe(LESSON)
  expect(title().textContent).toBe(TITLE)
  expect(screen.getByText(/^Started: /)).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Students' })).toBeNull()
  expect(screen.queryByText(en.live.localOnly)).toBeNull()
  expect(screen.queryByText('читал')).toBeNull()
  expect(endButton()).toBeNull()
  expect(dialog()).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(stream().readyState).toBe(FakeEventSource.CLOSED)
}

test('[web-live-lesson/R3-S1] Ending after a confirmation', async () => {
  const held = gate(noContent)
  backend({ [END]: held.route })
  await running(CONNECTED)

  openConfirmation()
  const texts = within(dialog()!)
    .getAllByRole('button')
    .map((button) => button.textContent)
    .filter(Boolean)
  expect(texts).toEqual(['Keep it running', 'End live lesson'])
  expect(
    within(dialog()!).getByText(
      'Students will be disconnected. An ended live lesson cannot be resumed.',
    ),
  ).toBeTruthy()
  expect(document.activeElement).toBe(keepButton())
  expect(calls(END)).toHaveLength(0)

  const confirm = confirmButton()
  fireEvent.click(confirm)
  // The idle label stays in the button, hidden, to hold its width.
  expect(inDialog('Ending…')).toBe(confirm)
  expect(confirm.disabled).toBe(true)
  expect(keepButton().disabled).toBe(true)
  expect(inDialog(en.ui.closeDialog).disabled).toBe(true)

  await held.release()
  await waitFor(() => expect(dialog()).toBeNull())
  expectEnded()
  expect(document.activeElement).toBe(title())
  expect(calls(END)[0][1]).toMatchObject({ method: 'POST' })
})

test('[web-live-lesson/R3-S2] Keeping the lesson running', async () => {
  backend()
  await running(CONNECTED)

  for (const close of [
    () => fireEvent.click(keepButton()),
    () => fireEvent(dialog()!, new Event('cancel', { cancelable: true })),
    () => fireEvent.click(inDialog(en.ui.closeDialog)),
  ]) {
    const opener = openConfirmation()
    expect(dialog()).not.toBeNull()
    close()
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(opener)
  }
  expect(calls(END)).toHaveLength(0)
  expect(connectedLine()).toBe('Connected: 1 of 2')
  expect(screen.getByText('читал')).toBeTruthy()
  expect(screen.queryByText(en.live.ended)).toBeNull()
  expect(stream().readyState).not.toBe(FakeEventSource.CLOSED)
})

test('[web-live-lesson/R3-S3] A double press sends one request', async () => {
  const held = gate(noContent)
  backend({ [END]: held.route })
  await running()

  openConfirmation()
  const confirm = confirmButton()
  // Both presses before React has rendered the disabled button.
  act(() => {
    confirm.click()
    confirm.click()
  })
  expect(calls(END)).toHaveLength(1)
  await held.release()
  await waitFor(() => expect(dialog()).toBeNull())
  expect(calls(END)).toHaveLength(1)
})

test('[web-live-lesson/R3-S4] A 404 on ending gives the ended state', async () => {
  backend({ [END]: missing })
  await running(CONNECTED)

  openConfirmation()
  fireEvent.click(confirmButton())
  await waitFor(() => expect(dialog()).toBeNull())
  expectEnded()
  expect(document.activeElement).toBe(title())
})

test('[web-live-lesson/R3-S5] A failed end and its retry', async () => {
  let attempts = 0
  backend({ [END]: () => (++attempts === 1 ? failing() : noContent()) })
  await running(CONNECTED)

  openConfirmation()
  const confirm = confirmButton()
  confirm.focus()
  fireEvent.click(confirm)
  const alert = await within(dialog()!).findByRole('alert')
  expect(alert.textContent).toBe(en.errors.INTERNAL_ERROR)
  expect(
    confirm.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(confirm))
  expect(screen.queryByText(en.live.ended)).toBeNull()
  expect(connectedLine()).toBe('Connected: 1 of 2')
  expect(screen.getByText('читал')).toBeTruthy()
  expect(stream().readyState).not.toBe(FakeEventSource.CLOSED)

  fireEvent.click(confirm)
  await waitFor(() => expect(dialog()).toBeNull())
  expect(calls(END)).toHaveLength(2)
  expectEnded()
})

test('[web-client/R51-S7] End live lesson unlocks', async () => {
  // given the confirmed end is never answered
  backend({ [END]: () => unanswered(calls(END)[0][1].signal) })
  await running(CONNECTED)
  openConfirmation()
  const confirm = confirmButton()
  confirm.focus()
  vi.useFakeTimers()
  fireEvent.click(confirm)
  dropFocus()
  expect(document.activeElement).not.toBe(confirm)
  await pass(29_999)
  expect(confirm.disabled).toBe(true)
  expect(keepButton().disabled).toBe(true)
  expect(within(dialog()!).queryByRole('alert')).toBeNull()

  // when 30 seconds pass
  await pass(1)

  // then both buttons are enabled, one alert stands below them and focus is on the confirm
  expect(confirm.disabled).toBe(false)
  expect(keepButton().disabled).toBe(false)
  const alerts = screen.getAllByRole('alert')
  expect(alerts.map((alert) => alert.textContent)).toEqual([en.errors.timeout])
  expect(
    confirm.compareDocumentPosition(alerts[0]) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(document.activeElement).toBe(confirm)
  // and Escape (the dialog's `cancel` event) closes it
  fireEvent(dialog()!, new Event('cancel', { cancelable: true }))
  expect(dialog()).toBeNull()
})

test('[web-live-lesson/R3-S6] Ended from another tab', async () => {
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
      ]),
  })
  await running(CONNECTED)
  const control = screen.getByRole('textbox')
  control.focus()
  expect(document.activeElement).toBe(control)
  const region = screen.getAllByRole('status')[0]
  expect(region.textContent).toBe('')

  emitEnded()

  expectEnded()
  expect(region.isConnected).toBe(true)
  expect(region.textContent).toBe(en.live.ended)
  expect(regionsWith(en.live.ended)).toHaveLength(1)
  expect(document.activeElement).toBe(title())
  await act(async () => {})
  expect(calls(END)).toHaveLength(0)
  expect(calls(SESSION)).toHaveLength(1)
})

test('[web-live-lesson/R3-S7] Ended elsewhere while the confirmation is open', async () => {
  backend()
  await running(CONNECTED)
  openConfirmation()
  expect(dialog()).not.toBeNull()

  emitEnded()

  expectEnded()
  expect(document.activeElement).toBe(title())
  await act(async () => {})
  expect(calls(END)).toHaveLength(0)
})

test('[web-live-lesson/R3-S8] The ended event before the answer', async () => {
  for (const answer of [noContent, failing]) {
    const held = gate(answer)
    backend({ [END]: held.route })
    const view = await running(CONNECTED)
    openConfirmation()
    fireEvent.click(confirmButton())
    expect(calls(END)).toHaveLength(1)

    emitEnded()
    expectEnded()
    expect(document.activeElement).toBe(title())

    await held.release()
    await act(async () => {})
    // The success answer has no body; the failure is read from one.
    if (answer === failing) await bodiesRead(END, 1)
    expectEnded()
    expect(document.activeElement).toBe(title())
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R3-S9] The lesson is deleted during the session', async () => {
  for (const deleted of [() => emitEnded(), () => act(() => stream().fail())]) {
    let reads = 0
    backend({
      [paths.session]: () =>
        ++reads === 1 ? Response.json(session()) : missing(),
    })
    const view = await running(CONNECTED)
    deleted()
    await screen.findByText(en.live.ended)
    expectEnded()
    view.unmount()
    fetchMock.mockReset()
    FakeEventSource.instances = []
  }
})

test('[web-live-lesson/R3-S10] The session read after a give-up says ended', async () => {
  let reads = 0
  backend({
    [paths.session]: () => Response.json(++reads === 1 ? session() : ended()),
  })
  await runningWithFakeTimers(CONNECTED)
  const button = endButton()!
  button.focus()
  expect(document.activeElement).toBe(button)

  act(() => stream().fail())
  await screen.findByText(en.live.ended)

  expectEnded()
  expect(calls(SESSION)).toHaveLength(2)
  expect(document.activeElement).toBe(title())
  await pass(60_000)
  expect(FakeEventSource.instances).toHaveLength(1)
})

test('[web-live-lesson/R3-S11] A lost connection', async () => {
  backend({ [END]: noContent })
  await runningWithFakeTimers(CONNECTED)
  const control = screen.getByRole('link', { name: `Back: ${TITLE}` })
  control.focus()
  const region = screen.getAllByRole('status')[0]

  act(() => stream().drop())
  await pass(7_000)
  expect(screen.queryByText(LOST)).toBeNull()
  await pass(1_000)

  expect(screen.getAllByText(LOST)).toHaveLength(1)
  expect(regionsWith(LOST)).toEqual([LOST])
  expect(region.textContent).toBe(LOST)
  expect(
    title().compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(rows()).toEqual([
    ['Анна Петрова', 'Connected'],
    ['Борис Ёлкин', 'Not connected'],
  ])
  expect(connectedLine()).toBe('Connected: 1 of 2')
  expect(document.activeElement).toBe(control)
  expect(main().querySelector(':disabled, [aria-disabled="true"]')).toBeNull()

  act(() => stream().drop())
  await pass(30_000)
  expect(screen.getAllByText(LOST)).toHaveLength(1)
  expect(regionsWith(LOST)).toEqual([LOST])

  openConfirmation()
  fireEvent.click(confirmButton())
  await waitFor(() => expect(dialog()).toBeNull())
  expectEnded()
  expect(screen.queryByText(LOST)).toBeNull()
})

test('[web-live-lesson/R3-S12] A restored connection', async () => {
  backend()
  await runningWithFakeTimers(CONNECTED)
  const control = screen.getByRole('link', { name: `Back: ${TITLE}` })
  control.focus()

  // A short drop shows and announces nothing.
  act(() => stream().drop())
  await pass(5_000)
  emitState(CONNECTED)
  await pass(10_000)
  expect(statuses().filter(Boolean)).toEqual([])

  act(() => stream().drop())
  await pass(8_000)
  expect(screen.getByText(LOST)).toBeTruthy()

  emitState([['b', true]])

  expect(screen.queryByText(LOST)).toBeNull()
  expect(screen.getAllByText(RESTORED)).toHaveLength(1)
  expect(regionsWith(RESTORED)).toEqual([RESTORED])
  const region = screen.getByText(RESTORED)
  expect(region.getAttribute('role')).toBe('status')
  expect(region.className).toBe(liveStatusStyles.status)
  expect(rows()).toEqual([['Борис Ёлкин', 'Connected']])
  expect(connectedLine()).toBe('Connected: 1 of 1')
  expect(document.activeElement).toBe(control)
  await pass(1_000)
  expect(calls(SESSION)).toHaveLength(1)
})

test('[web-live-lesson/R3-S13] Focus that stays', async () => {
  backend()
  await running(CONNECTED)
  const item = screen.getByRole('link', { name: en.rail.courses })
  item.focus()
  expect(document.activeElement).toBe(item)

  emitEnded()

  expectEnded()
  await act(async () => {})
  expect(document.activeElement).toBe(item)
})
