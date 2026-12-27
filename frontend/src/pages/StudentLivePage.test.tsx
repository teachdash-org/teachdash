import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { attachPhoto, attachRecording, fakeMedia } from '../test-media'
import { FakeEventSource } from '../test-eventsource'
import { watchCallerRead, watchCallerReads } from '../test-caller-read'
import { setWide } from '../test-viewport'
import frameStyles from '../ui/AnswerFrame.module.css'
import lessonItemStyles from '../ui/LessonItem.module.css'
import liveHeadStyles from '../ui/LiveHead.module.css'
import { restoreLayout, select, stubLayout } from '../ui/translateTestSupport'

// The real read, not the default of `test-setup.ts`.
vi.unmock('../api/liveSessions')

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

vi.mock('../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../media/prepareImage')>()),
  prepareImage: vi.fn(() => Promise.resolve(new Blob(['x']))),
}))

const fetchMock = vi.fn()
// jsdom has no scrollIntoView
Element.prototype.scrollIntoView = vi.fn()

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubEnv('TZ', 'Europe/Moscow')
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await setUiLanguage('en')
})

type Handler = (init?: RequestInit) => Response | Promise<Response>

function problem(status: number) {
  return new Response(JSON.stringify({ status, code: 'X' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}
const failing = () => problem(500)
const noContent = () => new Response(null, { status: 204 })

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
    release: () => act(async () => release()),
  }
}

// One answer for each call, the last one for every later call.
function inTurn(...handlers: Handler[]): Handler {
  let next = 0
  return (init) => handlers[Math.min(next++, handlers.length - 1)](init)
}

const session = (changes: Record<string, unknown> = {}) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  lessonTitle: 'Прошедшее время',
  teacherName: 'Анна Петрова',
  startedAt: '2026-03-02T09:00:00Z',
  ...changes,
})
const second = () =>
  Response.json(
    session({ id: 's2', lessonId: 'l2', lessonTitle: 'Будущее время' }),
  )

const freeText = (id: string, title: string) => ({
  id,
  type: 'free-text',
  title,
  content: { prompt: 'Напишите.', maxLength: 100 },
})
const lesson = (id: string, title: string, items: unknown[]) => () =>
  Response.json({ id, title, parts: [{ id: 'p1', title: 'Разминка', items }] })
const firstLesson = lesson('l1', 'Прошедшее время', [
  freeText('i1', 'Мой день'),
  freeText('i2', 'Мой вечер'),
])
const secondLesson = lesson('l2', 'Будущее время', [
  freeText('i1', 'Моё завтра'),
])

const SESSION = 'student/live-session'
const STREAM = '/api/student/live-session/events'
const LESSON = 'student/courses/c1/lessons/l1'
const ANSWERS = `${LESSON}/answers`
const LESSON2 = 'student/courses/c1/lessons/l2'
const PAGE = '/student/live'

const user = (role: string) =>
  Response.json({
    id: '1',
    name: 'Sam Student',
    email: 's@example.com',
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

function backend(routes: Record<string, Handler> = {}, role = 'STUDENT') {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () =>
      Response.json([
        {
          id: 'c2',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        },
        {
          id: 'c1',
          title: 'Русский A2',
          instructionLanguage: 'en',
          targetLanguage: 'ru',
        },
      ]),
    [SESSION]: () => Response.json(session()),
    [LESSON]: firstLesson,
    [ANSWERS]: () => Response.json([]),
    [LESSON2]: secondLesson,
    [`${LESSON2}/answers`]: () => Response.json([]),
    ...routes,
  }
  const mine: string[] = []
  answered = mine
  const mark = watchCallerReads((url) => mine.push(url))
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler(init) : problem(404)).then(
      (response) => mark(response, String(url)),
    )
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
}

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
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

const h1 = () => screen.getByRole('heading', { level: 1 })
const where = () => screen.getByTestId('where').textContent
const item = (title: string) =>
  screen
    .getByRole('heading', { level: 3, name: title })
    .closest<HTMLElement>(`.${lessonItemStyles.item}`)!
const field = (title: string) => within(item(title)).getByRole('textbox')
const retryName = { name: en.ui.tryAgain }

function stream() {
  return FakeEventSource.instances[FakeEventSource.instances.length - 1]
}

async function sendState(teacherConnected: boolean, sessionId = 's1') {
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  await act(async () =>
    stream().emit('state', {
      sessionId,
      lessonId: 'l1',
      endedAt: null,
      partId: null,
      itemId: null,
      presence: {
        teacherConnected,
        participants: [{ studentId: 'u2', connected: true }],
      },
    }),
  )
}

// The running page with its lesson read.
async function running(routes: Record<string, Handler> = {}) {
  backend(routes)
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(true)
  await screen.findByText(en.live.teacherConnected)
}

test('[web-live-lesson/R5-S1] a running live lesson', async () => {
  backend()
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  // Counted before the first `state`, which asks for a re-read.
  expect(calls(ANSWERS)).toHaveLength(1)
  await sendState(true)

  expect(h1().textContent).toBe('Прошедшее время')
  expect(screen.getByText('Started: March 2, 2026 at 12:00 PM')).not.toBeNull()
  expect(screen.getByText(en.live.teacherConnected)).not.toBeNull()
  expect(screen.getByRole('heading', { name: 'Разминка' })).not.toBeNull()
  for (const title of ['Мой день', 'Мой вечер']) {
    expect(
      within(item(title)).getByText('Напишите.').closest('[lang="ru"]'),
    ).not.toBeNull()
  }
  const back = await screen.findByRole('link', { name: 'Back: Русский A2' })
  expect(back.getAttribute('href')).toBe('/student/courses/c1')
  expect(FakeEventSource.instances.map((each) => each.url)).toEqual([STREAM])
  expect(calls(LESSON)).toHaveLength(1)
  expect(
    fetchMock.mock.calls.filter((call) => String(call[0]).includes('presence')),
  ).toHaveLength(0)
  expect(
    screen.queryByRole('button', {
      name: en.studentLesson.restart.lesson.action,
    }),
  ).toBeNull()
})

test('[web-live-lesson/R5-S2] loading, and before the first state', async () => {
  const sessionRead = gate(() => Response.json(session()))
  const answersRead = gate(() => Response.json([]))
  backend({ [SESSION]: sessionRead.route, [ANSWERS]: answersRead.route })
  const { container } = open()

  // The app's own start-up shows "Loading…" too, so the page's heading comes first.
  expect(
    await screen.findByRole('heading', { level: 1, name: en.live.title }),
  ).not.toBeNull()
  expect(screen.getByText(en.ui.loading)).not.toBeNull()
  expect(h1().textContent).toBe(en.live.title)

  await sessionRead.release()
  await waitFor(() => expect(calls(LESSON)).toHaveLength(1))
  await bodiesRead(LESSON, 1)
  expect(h1().textContent).toBe('Прошедшее время')
  expect(screen.getByText(/^Started: /)).not.toBeNull()
  expect(screen.getByText(en.ui.loading)).not.toBeNull()
  // The lesson has answered, the answers have not: nothing of it shows.
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByText(en.live.teacherConnected)).toBeNull()
  expect(screen.queryByText(en.live.teacherNotConnected)).toBeNull()
  expect(screen.queryByText(en.liveStream.lost)).toBeNull()
  // The teacher line's room is kept.
  expect(container.querySelector(`.${liveHeadStyles.pending}`)).not.toBeNull()

  await answersRead.release()
  expect(
    await screen.findByRole('heading', { name: 'Мой день' }),
  ).not.toBeNull()
  expect(screen.queryByText(en.ui.loading)).toBeNull()
})

test('[web-live-lesson/R5-S3] the teacher leaves and returns', async () => {
  backend()
  const { container } = open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(false)
  expect(screen.getByText(en.live.teacherNotConnected)).not.toBeNull()
  const regions = () =>
    [...container.querySelectorAll('[role="status"], [aria-live]')].map(
      (region) => region.textContent,
    )
  const before = regions()

  await act(async () =>
    stream().emit('presence-changed', { teacherConnected: true }),
  )
  expect(screen.getByText(en.live.teacherConnected)).not.toBeNull()
  expect(regions()).toEqual(before)
  await act(async () =>
    stream().emit('presence-changed', { teacherConnected: false }),
  )
  expect(screen.getByText(en.live.teacherNotConnected)).not.toBeNull()
  expect(regions()).toEqual(before)
  expect(
    fetchMock.mock.calls.filter((call) => String(call[0]).includes('presence')),
  ).toHaveLength(0)
})

test('[web-live-lesson/R5-S4] nothing about other participants', async () => {
  backend({
    [SESSION]: () =>
      Response.json(
        session({
          participants: [{ studentId: 'u2', name: 'Борис Ёлкин' }],
        }),
      ),
  })
  const { container } = open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(true)

  // The state was taken in: its teacher line shows.
  expect(screen.getByText(en.live.teacherConnected)).not.toBeNull()
  expect(container.innerHTML).not.toContain('Борис Ёлкин')
  expect(container.innerHTML).not.toMatch(/\bu2\b/)
})

test.each([
  ['answers 500', failing],
  ['fails on the network', () => Promise.reject(new TypeError('offline'))],
  [
    'has no lessonId',
    () => Response.json(session({ lessonId: undefined })) as Response,
  ],
] as [string, Handler][])(
  '[web-live-lesson/R5-S5] a session read that %s, and its retry',
  async (_, broken) => {
    const failedRetry = gate(failing)
    backend({
      [SESSION]: inTurn(broken, failedRetry.route, () =>
        Response.json(session()),
      ),
    })
    open()

    expect(await screen.findByText(en.live.loadFailed)).not.toBeNull()
    expect(h1().textContent).toBe(en.live.title)
    expect(FakeEventSource.instances).toHaveLength(0)
    expect(calls(LESSON)).toHaveLength(0)

    const retry = screen.getByRole('button', retryName)
    fireEvent.click(retry)
    fireEvent.click(retry)
    expect(calls(SESSION)).toHaveLength(2)
    await failedRetry.release()
    // A click on the button is ignored until the failed read has been read.
    await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull())
    expect(screen.getByText(en.live.loadFailed)).not.toBeNull()
    expect(document.activeElement).toBe(retry)

    fireEvent.click(retry)
    expect(
      await screen.findByRole('heading', { name: 'Мой день' }),
    ).not.toBeNull()
    expect(h1().textContent).toBe('Прошедшее время')
    expect(document.activeElement).toBe(h1())
  },
)

test('[web-live-lesson/R5-S5] a successful retry leaves a moved focus', async () => {
  const retried = gate(() => Response.json(session()))
  backend({ [SESSION]: inTurn(failing, retried.route) })
  open()
  fireEvent.click(await screen.findByRole('button', retryName))
  const home = screen.getAllByRole('link')[0]
  home.focus()
  await retried.release()
  await screen.findByRole('heading', { name: 'Мой день' })
  expect(document.activeElement).toBe(home)
})

test('[web-live-lesson/R5-S6] no live lesson', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  backend({ [SESSION]: noContent })
  const { container } = open()

  expect(await screen.findByText(en.live.none)).not.toBeNull()
  expect(h1().textContent).toBe(en.live.title)
  expect(
    screen
      .getByRole('link', { name: en.studentLessons.toHome })
      .getAttribute('href'),
  ).toBe('/student')
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  expect(screen.queryByText(en.live.ended)).toBeNull()
  expect(
    container.querySelector(`.${liveHeadStyles.head} [role="status"]`)
      ?.textContent,
  ).toBe('')
  expect(screen.queryByRole('textbox')).toBeNull()

  await act(() => vi.advanceTimersByTimeAsync(30 * 60_000))
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(calls(SESSION)).toHaveLength(1)
  expect(FakeEventSource.instances).toHaveLength(0)
  expect(calls(LESSON)).toHaveLength(0)
})

test('[web-live-lesson/R5-S7] the lesson is not available', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const lessonRead = gate(() => problem(404))
  backend({ [LESSON]: lessonRead.route })
  open()
  await sendState(true)
  await lessonRead.release()

  expect(await screen.findByText(en.studentLesson.notFound)).not.toBeNull()
  expect(
    screen
      .getByRole('link', { name: en.studentLesson.toCourse })
      .getAttribute('href'),
  ).toBe('/student/courses/c1')
  // A re-read would be sent 300 ms after an event.
  await act(async () => stream().emit('answer-updated', { itemId: 'i1' }))
  await act(() => vi.advanceTimersByTimeAsync(1_000))
  expect(calls(ANSWERS)).toHaveLength(1)
  expect(screen.queryByText(en.live.ended)).toBeNull()
})

test('[web-live-lesson/R5-S8] the lesson cannot be loaded, and its retry', async () => {
  backend({ [LESSON]: inTurn(failing, firstLesson) })
  open()
  expect(await screen.findByText(en.studentLesson.loadFailed)).not.toBeNull()
  await sendState(true)

  fireEvent.click(screen.getByRole('button', retryName))
  expect(
    await screen.findByRole('heading', { name: 'Мой день' }),
  ).not.toBeNull()
  expect(document.activeElement).toBe(h1())
  expect(FakeEventSource.instances).toHaveLength(1)
  expect(stream().readyState).not.toBe(FakeEventSource.CLOSED)
})

test('[web-live-lesson/R5-S8] a lesson with no parts', async () => {
  backend({
    [LESSON]: () => Response.json({ id: 'l1', title: 'Пусто', parts: [] }),
  })
  open()
  expect(await screen.findByText(en.studentLesson.empty)).not.toBeNull()
})

test('[web-live-lesson/R5-S9] the earlier answers cannot be loaded', async () => {
  backend({ [ANSWERS]: failing })
  open()

  expect(await screen.findByText(en.studentLesson.answersFailed)).not.toBeNull()
  expect(screen.getByRole('button', retryName)).not.toBeNull()
  expect(field('Мой день').matches(':disabled')).toBe(true)
  expect(field('Мой вечер').matches(':disabled')).toBe(true)
  for (const send of screen.getAllByRole('button', {
    name: en.studentLesson.send,
  })) {
    expect(send.matches(':disabled')).toBe(true)
  }
})

test('[web-live-lesson/R5-S10] another session before the first state', async () => {
  const lessonRead = gate(() => secondLesson())
  backend({
    [SESSION]: inTurn(() => Response.json(session()), second),
    [LESSON2]: lessonRead.route,
  })
  open()
  await screen.findByRole('heading', { name: 'Мой день' })
  fireEvent.change(field('Мой день'), { target: { value: 'Я читал' } })
  await sendState(true, 's2')

  await waitFor(() => expect(calls(LESSON2)).toHaveLength(1))
  // Nothing of the old lesson stays while the new one loads.
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.getByText(en.ui.loading)).not.toBeNull()
  await lessonRead.release()

  expect(
    await screen.findByRole('heading', { name: 'Моё завтра' }),
  ).not.toBeNull()
  expect(h1().textContent).toBe('Будущее время')
  expect(screen.getByText(en.live.teacherConnected)).not.toBeNull()
  expect((field('Моё завтра') as HTMLTextAreaElement).value).toBe('')
  expect(calls(`${LESSON2}/answers`)).not.toHaveLength(0)
  expect(screen.queryByText(en.live.ended)).toBeNull()
  expect(stream().readyState).not.toBe(FakeEventSource.CLOSED)
})

test('[web-live-lesson/R5-S10] another session on the same lesson loads it again', async () => {
  backend({
    [SESSION]: inTurn(
      () => Response.json(session()),
      () => Response.json(session({ id: 's2' })),
    ),
  })
  open()
  await screen.findByRole('heading', { name: 'Мой день' })
  fireEvent.change(field('Мой день'), { target: { value: 'Я читал' } })
  await sendState(true, 's2')

  await waitFor(() => expect(calls(LESSON)).toHaveLength(2))
  await waitFor(() =>
    expect((field('Мой день') as HTMLTextAreaElement).value).toBe(''),
  )
})

test('[web-live-lesson/R5-S11] answering on the live page', async () => {
  const put = gate(() =>
    Response.json({
      result: 'unchecked',
      units: [],
      submittedAt: '2026-03-02T09:05:00Z',
      locked: false,
    }),
  )
  await running({
    [ANSWERS]: inTurn(
      () => Response.json([]),
      () => Response.json([]),
      () =>
        Response.json([
          {
            itemId: 'i1',
            answer: 'Я читал',
            result: 'unchecked',
            units: [],
            submittedAt: '2026-03-02T09:05:00Z',
            locked: false,
          },
        ]),
    ),
    [`${LESSON}/items/i1/answer`]: put.route,
  })

  // The re-read of the first `state` first, so that the next one is the send's.
  await bodiesRead(ANSWERS, 2)

  fireEvent.change(field('Мой день'), { target: { value: 'Я читал' } })
  fireEvent.click(
    within(item('Мой день')).getByRole('button', {
      name: en.studentLesson.send,
    }),
  )
  await put.release()

  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(3))
  expect(
    (await within(item('Мой день')).findAllByText('Waiting for the teacher'))
      .length,
  ).toBeGreaterThan(0)
  const sent = calls(`${LESSON}/items/i1/answer`)
  expect(sent).toHaveLength(1)
  expect(sent[0][1].method).toBe('PUT')
  expect(JSON.parse(sent[0][1].body)).toEqual({ answer: 'Я читал' })
  expect((field('Мой день') as HTMLTextAreaElement).value).toBe('Я читал')
})

test('[web-live-lesson/R5-S11] a stored answer with its result and comment', async () => {
  backend({
    [ANSWERS]: () =>
      Response.json([
        {
          itemId: 'i1',
          answer: 'Я читал книгу',
          result: 'correct',
          units: [],
          submittedAt: '2026-03-02T09:05:00Z',
          checkedAt: '2026-03-02T09:06:00Z',
          comment: 'Очень хорошо',
          commentedAt: '2026-03-02T09:06:00Z',
          locked: false,
        },
      ]),
  })
  open()

  expect(await screen.findByText('Очень хорошо')).not.toBeNull()
  expect((field('Мой день') as HTMLTextAreaElement).value).toBe('Я читал книгу')
  expect(screen.getByText('Correct')).not.toBeNull()
})

test.each([
  ['TEACHER', '/teacher'],
  ['ADMIN', '/admin'],
])(
  '[web-live-lesson/R5-S12] a %s is sent to their own page',
  async (role, home) => {
    backend({}, role)
    open()
    await waitFor(() => expect(where()).toBe(home))
    expect(calls(SESSION)).toHaveLength(0)
    expect(FakeEventSource.instances).toHaveLength(0)
  },
)

test('[web-live-lesson/R5-S12] a visitor is sent to the login page', async () => {
  backend({ me: () => problem(401) })
  open()
  await waitFor(() => expect(where()).toBe('/login'))
  expect(calls(SESSION)).toHaveLength(0)
  expect(FakeEventSource.instances).toHaveLength(0)
})

test('[web-live-lesson/R5-S12] a session read answered 401 leads to the login page', async () => {
  backend({ [SESSION]: () => problem(401) })
  open()
  await waitFor(() => expect(where()).toBe('/login'))
  expect(calls(SESSION)).toHaveLength(1)
})

test('[web-live-lesson/R5-S13] the page in Russian', async () => {
  await setUiLanguage('ru')
  backend()
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(true)

  expect(screen.getByText(/^Начало: /)).not.toBeNull()
  // Tests read a plain space for the one-letter word: U+00A0 is checked on the raw file.
  const raw = JSON.parse(
    readFileSync(join(process.cwd(), 'src/i18n/ru.json'), 'utf8'),
  ) as typeof ru
  expect(raw.live.teacherConnected).toBe('Учитель в\u00a0сети')
  expect(raw.live.teacherNotConnected).toBe('Учитель не в\u00a0сети')
  expect(screen.getByText('Учитель в сети')).not.toBeNull()
  await act(async () =>
    stream().emit('presence-changed', { teacherConnected: false }),
  )
  expect(screen.getByText('Учитель не в сети')).not.toBeNull()
})

test('[web-live-lesson/R5-S13] no live lesson in Russian', async () => {
  await setUiLanguage('ru')
  backend({ [SESSION]: noContent })
  open()

  expect(await screen.findByText('Сейчас нет онлайн-урока.')).not.toBeNull()
  expect(h1().textContent).toBe('Онлайн-урок')
  expect(screen.getByRole('link', { name: 'На главную' })).not.toBeNull()
})

test('[web-live-lesson/R5-S14] a narrow window', async () => {
  backend()
  open({ wide: false })
  await screen.findByRole('heading', { name: 'Мой вечер' })

  const back = await screen.findByRole('button', { name: /Русский A2/ })
  expect(screen.getByText('Русский A2')).not.toBeNull()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  fireEvent.click(back)
  expect(where()).toBe('/student/courses/c1')
})

test('[web-live-lesson/R5-S17] a failed second session read keeps the typed lesson', async () => {
  const retried = gate(second)
  backend({
    [SESSION]: inTurn(
      () => Response.json(session()),
      failing,
      failing,
      retried.route,
    ),
  })
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  const typed = field('Мой вечер')
  fireEvent.change(typed, { target: { value: 'Вечером я' } })
  await sendState(true, 's2')

  const error = await screen.findByText(en.live.loadFailed)
  expect(field('Мой вечер')).toBe(typed)
  expect((typed as HTMLTextAreaElement).value).toBe('Вечером я')
  // The error stands above the lesson, and no teacher line until the read succeeds.
  expect(
    error.compareDocumentPosition(typed) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByText(en.live.teacherConnected)).toBeNull()

  const retry = screen.getByRole('button', retryName)
  // A block's distance from what follows the error.
  expect(retry.parentElement!.className).toContain('spaced')
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(calls(SESSION)).toHaveLength(3))
  await waitFor(() =>
    expect(retry.getAttribute('aria-disabled')).not.toBe('true'),
  )
  expect(screen.getByText(en.live.loadFailed)).not.toBeNull()
  expect((typed as HTMLTextAreaElement).value).toBe('Вечером я')
  expect(document.activeElement).toBe(retry)

  fireEvent.click(retry)
  await retried.release()
  expect(
    await screen.findByRole('heading', { name: 'Моё завтра' }),
  ).not.toBeNull()
  expect(screen.queryByRole('heading', { name: 'Мой вечер' })).toBeNull()
  expect(screen.queryByDisplayValue('Вечером я')).toBeNull()
  expect(screen.queryByText(en.live.loadFailed)).toBeNull()
  expect(screen.getByText(en.live.teacherConnected)).not.toBeNull()
  expect(document.activeElement).toBe(h1())
})

const lessonGone = () => problem(404)
const lessonUrl = '/student/courses/c1/lessons/l1'
const PUT = `${LESSON}/items/i1/answer`

const stored = (changes: Record<string, unknown> = {}) => ({
  itemId: 'i1',
  answer: 'Я читал книгу',
  result: 'unchecked',
  units: [],
  submittedAt: '2026-03-02T09:05:00Z',
  locked: false,
  ...changes,
})
const storedAnswers = () => Response.json([stored()])
const accepted = () =>
  Response.json({
    result: 'unchecked',
    units: [],
    submittedAt: '2026-03-02T09:10:00Z',
    locked: false,
  })
const refused = () =>
  new Response(
    JSON.stringify({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'answer', code: 'INVALID' }],
    }),
    {
      status: 400,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )

const value = (title: string) => (field(title) as HTMLTextAreaElement).value
const disabled = (title: string) => field(title).matches(':disabled')
const type = (title: string, text: string) =>
  fireEvent.change(field(title), { target: { value: text } })
const press = (title: string, name: string) =>
  fireEvent.click(within(item(title)).getByRole('button', { name }))
const restartName = () =>
  en.studentLesson.restart.item.actionFor.replace('{{title}}', 'Мой день')
const toLesson = () => screen.queryByRole('link', { name: en.live.toLesson })
// The visible notice under the h1.
const noticeText = () =>
  document.querySelector(`.${liveHeadStyles.head} [role="status"]`)?.textContent
const statusTexts = () =>
  [...document.querySelectorAll('[role="status"], [aria-live]')].map(
    (region) => region.textContent,
  )

async function end() {
  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  await act(async () =>
    stream().emit('ended', {
      sessionId: 's1',
      endedAt: '2026-03-02T10:00:00Z',
    }),
  )
}

async function lose() {
  await act(async () => stream().drop())
  await act(() => vi.advanceTimersByTimeAsync(8_000))
}

// The ended state with the loaded lesson, whatever caused it.
async function expectEndedWithLesson() {
  await waitFor(() => expect(noticeText()).toContain(en.live.ended))
  expect(screen.getByRole('heading', { name: 'Мой вечер' })).not.toBeNull()
  expect(disabled('Мой день')).toBe(true)
  expect(disabled('Мой вечер')).toBe(true)
  expect(toLesson()?.getAttribute('href')).toBe(lessonUrl)
  expect(screen.queryByText(en.studentLesson.notFound)).toBeNull()
  expect(stream().readyState).toBe(FakeEventSource.CLOSED)
}

test('[web-live-lesson/R5-S16] no session after a foreign first state', async () => {
  backend({ [SESSION]: inTurn(() => Response.json(session()), noContent) })
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  type('Мой вечер', 'Вечером я')
  await sendState(true, 's2')

  await expectEndedWithLesson()
  expect(value('Мой вечер')).toBe('Вечером я')
})

test('[web-live-lesson/R5-S16] no session while the lesson is still read', async () => {
  const lessonRead = gate(() => firstLesson())
  backend({
    [SESSION]: inTurn(() => Response.json(session()), noContent),
    [LESSON]: lessonRead.route,
  })
  open()
  await sendState(true, 's2')

  expect(await screen.findByText(en.live.none)).not.toBeNull()
  expect(
    screen.getByRole('link', { name: en.studentLessons.toHome }),
  ).not.toBeNull()
  expect(stream().readyState).toBe(FakeEventSource.CLOSED)
  await lessonRead.release()
  await bodiesRead(LESSON, 1)
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByText(en.live.ended)).toBeNull()
})

test('[web-live-lesson/R6-S1] a lost connection', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await running({
    [ANSWERS]: inTurn(() => Response.json([]), storedAnswers),
    [PUT]: accepted,
  })
  const focused = field('Мой день')
  focused.focus()

  await lose()

  const notice = screen.getByText(en.liveStream.lost)
  expect(screen.getAllByText(en.liveStream.lost)).toHaveLength(1)
  expect(notice.closest('[role="status"]')).not.toBeNull()
  expect(notice.closest('[role="alert"]')).toBeNull()
  expect(
    h1().compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.getByText(en.live.teacherConnected)).not.toBeNull()
  expect(disabled('Мой день')).toBe(false)
  expect(disabled('Мой вечер')).toBe(false)
  expect(document.activeElement).toBe(focused)

  type('Мой день', 'Я читал')
  press('Мой день', en.studentLesson.send)
  expect(
    (await within(item('Мой день')).findAllByText('Waiting for the teacher'))
      .length,
  ).toBeGreaterThan(0)
  expect(calls(PUT)).toHaveLength(1)
})

test('[web-live-lesson/R6-S2] a restored connection', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await running()
  type('Мой вечер', 'Вечером я')
  const focused = field('Мой вечер')
  focused.focus()
  await lose()
  expect(screen.getByText(en.liveStream.lost)).not.toBeNull()

  await sendState(false)

  expect(screen.queryByText(en.liveStream.lost)).toBeNull()
  const restored = screen.getAllByText(en.liveStream.restored)
  expect(restored).toHaveLength(1)
  expect(restored[0].getAttribute('role')).toBe('status')
  expect(noticeText()).toBe('')
  expect(screen.getByText(en.live.teacherNotConnected)).not.toBeNull()
  expect(calls(LESSON)).toHaveLength(1)
  expect(field('Мой вечер')).toBe(focused)
  expect(value('Мой вечер')).toBe('Вечером я')
  expect(document.activeElement).toBe(focused)
})

test('[web-live-lesson/R6-S3] the teacher ends the live lesson', async () => {
  await running({
    [ANSWERS]: () =>
      Response.json([
        stored({
          result: 'correct',
          checkedAt: '2026-03-02T09:06:00Z',
          comment: 'Очень хорошо',
          commentedAt: '2026-03-02T09:06:00Z',
        }),
      ]),
  })
  expect(screen.getByRole('button', { name: restartName() })).not.toBeNull()
  expect(await screen.findByRole('link', { name: /^Back/ })).not.toBeNull()
  field('Мой вечер').focus()

  await end()

  await expectEndedWithLesson()
  // The notice is this one sentence.
  expect(noticeText()).toBe(en.live.ended)
  expect(document.activeElement).toBe(h1())
  expect(value('Мой день')).toBe('Я читал книгу')
  expect(screen.getByText('Correct')).not.toBeNull()
  expect(screen.getByText('Очень хорошо')).not.toBeNull()
  expect(
    screen.queryByRole('button', { name: en.studentLesson.send }),
  ).toBeNull()
  expect(screen.queryByRole('button', { name: restartName() })).toBeNull()
  expect(screen.queryByText(en.studentLesson.locked)).toBeNull()
  expect(screen.getByText(/^Started: /)).not.toBeNull()
  expect(screen.queryByText(en.live.teacherConnected)).toBeNull()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  expect(where()).toBe(PAGE)
})

const causes: [string, Record<string, Handler>, () => Promise<void>][] = [
  [
    'the browser gives up and the session read answers 204',
    { [SESSION]: inTurn(() => Response.json(session()), noContent) },
    async () => {
      await act(async () => stream().fail())
    },
  ],
  [
    'a state of another session arrives',
    {},
    async () => {
      await sendState(true, 's2')
    },
  ],
  [
    'a send and the lesson read after it answer 404',
    { [LESSON]: inTurn(firstLesson, lessonGone), [PUT]: lessonGone },
    async () => {
      type('Мой день', 'Я читал')
      press('Мой день', en.studentLesson.send)
    },
  ],
  [
    'the read of a sent answer answers 404',
    {
      [ANSWERS]: inTurn(
        () => Response.json([]),
        () => Response.json([]),
        failing,
        lessonGone,
      ),
      [PUT]: accepted,
    },
    async () => {
      // The re-read of the first `state` first: its 404 would end the page by itself.
      await bodiesRead(ANSWERS, 2)
      type('Мой день', 'Я читал')
      press('Мой день', en.studentLesson.send)
      await screen.findByText(en.studentLesson.resultLoadFailed)
      press('Мой день', en.ui.tryAgain)
    },
  ],
  [
    'a re-read of the answers answers 404',
    {
      [ANSWERS]: inTurn(
        () => Response.json([]),
        () => Response.json([]),
        lessonGone,
      ),
    },
    async () => {
      await waitFor(() => expect(calls(ANSWERS)).toHaveLength(2))
      fireEvent.focus(window)
    },
  ],
]

test.each(causes)(
  '[web-live-lesson/R6-S4] the ended state when %s',
  async (_, routes, cause) => {
    await running(routes)

    await cause()

    await expectEndedWithLesson()
    expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
    // Nothing of the stream brings the running page back.
    await act(async () => {
      stream().emitLate('state', {
        sessionId: 's1',
        presence: { teacherConnected: true },
      })
      window.dispatchEvent(new Event('online'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(FakeEventSource.instances).toHaveLength(1)
    expect(noticeText()).toContain(en.live.ended)
    expect(screen.queryByText(en.live.teacherConnected)).toBeNull()
  },
)

test('[web-live-lesson/R6-S4] a second session read still pending at the end changes nothing', async () => {
  const again = gate(second)
  backend({
    [SESSION]: inTurn(() => Response.json(session()), again.route),
  })
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  type('Мой вечер', 'Вечером я')
  await sendState(true, 's2')
  await waitFor(() => expect(calls(SESSION)).toHaveLength(2))
  await end()

  await again.release()
  await bodiesRead(SESSION, 2)

  expect(calls(LESSON2)).toHaveLength(0)
  expect(value('Мой вечер')).toBe('Вечером я')
  expect(h1().textContent).toBe('Прошедшее время')
})

test('[web-live-lesson/R6-S4] a failed second session read is not offered again after the end', async () => {
  backend({ [SESSION]: inTurn(() => Response.json(session()), failing) })
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(true, 's2')
  expect(await screen.findByText(en.live.loadFailed)).not.toBeNull()

  await end()

  expect(noticeText()).toContain(en.live.ended)
  expect(screen.queryByText(en.live.loadFailed)).toBeNull()
  expect(screen.queryByRole('button', retryName)).toBeNull()
})

test('[web-live-lesson/R5-S17] a failed second session read offers one "Try again" over a failed lesson', async () => {
  const lessonRead = gate(failing)
  backend({
    [SESSION]: inTurn(() => Response.json(session()), failing),
    [LESSON]: lessonRead.route,
  })
  open()
  await sendState(true, 's2')
  expect(await screen.findByText(en.live.loadFailed)).not.toBeNull()

  await lessonRead.release()

  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
  expect(screen.queryByText(en.studentLesson.loadFailed)).toBeNull()
  expect(screen.getAllByRole('button', retryName)).toHaveLength(1)
})

test('[web-live-lesson/R6-S5] unsent answers at the end', async () => {
  await running()
  type('Мой вечер', 'Я читал')

  await end()

  expect(value('Мой вечер')).toBe('Я читал')
  expect(disabled('Мой вечер')).toBe(true)
  expect(noticeText()).toBe(`${en.live.ended} ${en.live.unsent}`)

  fireEvent.click(toLesson()!)
  expect(where()).toBe(lessonUrl)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-live-lesson/R6-S6] a send in flight that succeeds after the end', async () => {
  const put = gate(accepted)
  const server = answersServer()
  await running({ [ANSWERS]: server.route, [PUT]: put.route })
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await end()
  expect(noticeText()).toBe(`${en.live.ended} ${en.live.unsent}`)

  server.entries = [stored()]
  await put.release()

  expect(
    (await within(item('Мой день')).findAllByText('Waiting for the teacher'))
      .length,
  ).toBeGreaterThan(0)
  await waitFor(() => expect(noticeText()).toBe(en.live.ended))
})

test('[web-live-lesson/R6-S6] a send in flight that fails after the end', async () => {
  const put = gate(failing)
  // A stored answer: its result block is busy while the send is.
  await running({ [ANSWERS]: storedAnswers, [PUT]: put.route })
  type('Мой день', 'Я читал')
  press('Мой день', en.studentLesson.send)
  await end()
  const busy = () => item('Мой день').querySelector('[aria-busy="true"]')
  expect(busy()).not.toBeNull()

  await put.release()

  await waitFor(() => expect(busy()).toBeNull())
  expect(value('Мой день')).toBe('Я читал')
  expect(noticeText()).toBe(`${en.live.ended} ${en.live.unsent}`)
  expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
})

test('[web-live-lesson/R6-S7] focus on the rail stays at the end', async () => {
  await running()
  const link = within(screen.getAllByRole('navigation')[0]).getAllByRole(
    'link',
  )[0]
  link.focus()

  await end()

  expect(noticeText()).toBe(en.live.ended)
  expect(document.activeElement).toBe(link)
})

test('[web-live-lesson/R6-S7] focus on the body goes to the h1', async () => {
  await running()
  ;(document.activeElement as HTMLElement).blur()
  expect(document.activeElement).toBe(document.body)

  await end()

  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R6-S8] the login session ends', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  await running({
    me: inTurn(
      () => user('STUDENT'),
      () => problem(401),
    ),
  })

  await act(() => vi.advanceTimersByTimeAsync(10 * 60_000))

  expect(await screen.findByText(en.login.sessionEnded)).not.toBeNull()
  expect(where()).toBe('/login')
})

// A running page with an answered `i1` and its restart dialog open.
async function restarting(routes: Record<string, Handler>) {
  await running({ [ANSWERS]: storedAnswers, ...routes })
  const opener = screen.getByRole('button', { name: restartName() })
  opener.focus()
  fireEvent.click(opener)
  return screen.getByRole('dialog')
}
const confirm = (dialog: HTMLElement) =>
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: en.studentLesson.restart.item.action,
    }),
  )

test('[web-live-lesson/R6-S18] a restart dialog stays when the lesson ends', async () => {
  const dialog = await restarting({ [PUT]: noContent })
  expect(dialog.contains(document.activeElement)).toBe(true)
  const focused = document.activeElement

  await end()

  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(document.activeElement).toBe(focused)

  confirm(dialog)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(value('Мой день')).toBe('')
  expect(disabled('Мой день')).toBe(true)
})

test('[web-live-lesson/R6-S18] a restart answered 404 after the end shows its error', async () => {
  const dialog = await restarting({
    [PUT]: lessonGone,
    [LESSON]: inTurn(firstLesson, lessonGone),
  })
  await end()

  confirm(dialog)

  expect(
    await within(dialog).findByText(en.studentLesson.restart.item.failed),
  ).not.toBeNull()
  fireEvent.click(
    within(dialog).getByRole('button', {
      name: en.studentLesson.restart.cancel,
    }),
  )
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-live-lesson/R6-S18] a restart answered 404 on a running page ends it', async () => {
  const dialog = await restarting({
    [PUT]: lessonGone,
    [LESSON]: inTurn(firstLesson, lessonGone),
  })

  confirm(dialog)

  expect(
    await within(dialog).findByText(en.studentLesson.restart.item.failed),
  ).not.toBeNull()
  await expectEndedWithLesson()
})

// A running page with typed text in `i2`, where `i1` offers "Reload".
async function offeringReload(routes: Record<string, Handler>) {
  await running({ [PUT]: refused, ...routes })
  // The re-read of the first `state` first: it must not stand in for a later read.
  await bodiesRead(ANSWERS, 2)
  type('Мой вечер', 'Вечером я')
  type('Мой день', 'Я читал')
  press('Мой день', en.studentLesson.send)
  const reload = await within(item('Мой день')).findByRole('button', {
    name: en.studentLesson.reload,
  })
  reload.focus()
  return reload
}

// The loaded lesson with its typed text, and the load error above it.
function expectKeptLesson(typed: HTMLElement) {
  const error = screen.getByText(en.studentLesson.loadFailed)
  expect(field('Мой вечер')).toBe(typed)
  expect(value('Мой вечер')).toBe('Вечером я')
  expect(disabled('Мой вечер')).toBe(false)
  expect(
    error.compareDocumentPosition(typed) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.getAllByRole('button', retryName)).toHaveLength(1)
}

test('[web-live-lesson/R6-S21] a reload that fails on the lesson read', async () => {
  const reload = await offeringReload({
    [LESSON]: inTurn(firstLesson, failing, firstLesson),
  })
  const typed = field('Мой вечер')
  fireEvent.click(reload)

  expect(await screen.findByText(en.studentLesson.loadFailed)).not.toBeNull()
  expectKeptLesson(typed)
  expect(document.activeElement).toBe(reload)

  const retry = screen.getByRole('button', retryName)
  retry.focus()
  fireEvent.click(retry)
  await waitFor(() => expect(value('Мой вечер')).toBe(''))
  expect(screen.queryByText(en.studentLesson.loadFailed)).toBeNull()
  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R6-S21] a reload that fails on the answers read, and a "Try again"', async () => {
  const reload = await offeringReload({
    [ANSWERS]: inTurn(() => Response.json([]), failing),
  })
  const typed = field('Мой вечер')
  fireEvent.click(reload)

  expect(await screen.findByText(en.studentLesson.loadFailed)).not.toBeNull()
  expectKeptLesson(typed)

  const retry = screen.getByRole('button', retryName)
  retry.focus()
  const before = calls(ANSWERS).length
  fireEvent.click(retry)
  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(before + 1))
  await waitFor(() =>
    expect(retry.getAttribute('aria-disabled')).not.toBe('true'),
  )
  expectKeptLesson(typed)
  expect(screen.queryByText(en.studentLesson.answersFailed)).toBeNull()
  expect(document.activeElement).toBe(retry)
})

test('[web-live-lesson/R6-S21] a reload answered 404 ends the page', async () => {
  const reload = await offeringReload({
    [LESSON]: inTurn(firstLesson, lessonGone),
  })
  const typed = field('Мой вечер')
  fireEvent.click(reload)

  await expectEndedWithLesson()
  expect(field('Мой вечер')).toBe(typed)
  expect(value('Мой вечер')).toBe('Вечером я')
  expect(screen.queryByText(en.studentLesson.loadFailed)).toBeNull()
  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R6-S21] a restart whose reload fails shows its error', async () => {
  // The first read, the one after the 404 (there), then the reload.
  const dialog = await restarting({
    [PUT]: lessonGone,
    [LESSON]: inTurn(firstLesson, firstLesson, failing),
  })

  confirm(dialog)

  expect(
    await within(dialog).findByText(en.studentLesson.restart.item.failed),
  ).not.toBeNull()
  expect(calls(LESSON)).toHaveLength(3)
  expect(dialog.contains(document.activeElement)).toBe(true)
  expect(screen.getByText(en.studentLesson.loadFailed)).not.toBeNull()
  expect(value('Мой день')).toBe('Я читал книгу')
})

test('[web-live-lesson/R6-S21] a "Try again" for held fields keeps the lesson when its read fails', async () => {
  await running({
    [ANSWERS]: failing,
    [LESSON]: inTurn(firstLesson, firstLesson, failing),
  })
  const retry = () => screen.getByRole('button', retryName)

  // The answers fail again: a held page has nothing to keep, so it stays as it was.
  fireEvent.click(retry())
  await waitFor(() => expect(calls(LESSON)).toHaveLength(2))
  expect(await screen.findByText(en.studentLesson.answersFailed)).not.toBeNull()
  expect(screen.queryByText(en.studentLesson.loadFailed)).toBeNull()

  await waitFor(() =>
    expect(retry().getAttribute('aria-disabled')).not.toBe('true'),
  )
  fireEvent.click(retry())
  expect(await screen.findByText(en.studentLesson.loadFailed)).not.toBeNull()
  expect(screen.getByRole('heading', { name: 'Мой день' })).not.toBeNull()
  expect(disabled('Мой день')).toBe(true)
  expect(screen.getAllByRole('button', retryName)).toHaveLength(1)
})

test('[web-live-lesson/R6-S23] the end before the lesson has loaded', async () => {
  const lessonRead = gate(() => firstLesson())
  backend({ [LESSON]: lessonRead.route })
  open()
  await end()
  expect(noticeText()).toBe(en.live.ended)
  expect(toLesson()).toBeNull()

  await lessonRead.release()

  await screen.findByRole('heading', { name: 'Мой вечер' })
  await expectEndedWithLesson()
})

test('[web-live-lesson/R6-S23] a lesson answered 404 after the end', async () => {
  const lessonRead = gate(lessonGone)
  const answersRead = gate(lessonGone)
  backend({ [LESSON]: lessonRead.route, [ANSWERS]: answersRead.route })
  open()
  await end()

  await lessonRead.release()
  await answersRead.release()

  await waitFor(() => expect(screen.queryByText(en.ui.loading)).toBeNull())
  expect(noticeText()).toBe(en.live.ended)
  expect(screen.queryByText(en.studentLesson.notFound)).toBeNull()
  expect(toLesson()).toBeNull()
  expect(statusTexts().join('')).toBe(en.live.ended)
})

test('[web-live-lesson/R6-S23] a failed lesson read after the end, and its retry', async () => {
  const lessonRead = gate(failing)
  backend({ [LESSON]: inTurn(lessonRead.route, firstLesson) })
  open()
  await end()
  await lessonRead.release()

  expect(await screen.findByText(en.studentLesson.loadFailed)).not.toBeNull()
  fireEvent.click(screen.getByRole('button', retryName))

  await screen.findByRole('heading', { name: 'Мой вечер' })
  await expectEndedWithLesson()
})

// What the server holds of the answers; a test changes it between two reads.
function answersServer(...entries: unknown[]) {
  const server = {
    entries,
    failure: undefined as Handler | undefined,
    route: (init?: RequestInit): Response | Promise<Response> =>
      server.failure ? server.failure(init) : Response.json(server.entries),
  }
  return server
}

// The clock stands still from here: only `tick` moves it, so a count of reads is exact.
// Nothing that waits with a timer (`findBy`, `waitFor`) works after it.
const tick = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))
// The pause before a re-read.
const reread = () => tick(300)
const emit = (name: string, data: unknown = {}) =>
  act(async () => stream().emit(name, data))
const updated = () => emit('answer-updated', { itemId: 'i1' })
const stateAgain = () =>
  emit('state', { sessionId: 's1', presence: { teacherConnected: true } })
const focusWindow = () => act(async () => void fireEvent.focus(window))
const showTab = () =>
  act(async () => void document.dispatchEvent(new Event('visibilitychange')))
const reads = () => calls(ANSWERS).length

// The running page after the re-read of its first `state`, with the clock stopped.
async function settled(routes: Record<string, Handler> = {}) {
  await running(routes)
  await bodiesRead(ANSWERS, 2)
  vi.useFakeTimers()
  await tick()
}

// The page's own hidden region, beside the notice.
const pageSaid = () =>
  [
    ...document.querySelectorAll(`.${liveHeadStyles.head} > [role="status"]`),
  ].pop()?.textContent
const times = (text: string) =>
  statusTexts().filter((each) => each?.includes(text)).length
const restartButton = () =>
  screen.queryByRole('button', { name: restartName() })
const restartDone = en.studentLesson.restart.item.done

// A "Send" of `i1` with `sent` as what the server then holds.
async function sendFirst(
  server: ReturnType<typeof answersServer>,
  sent: Record<string, unknown> = {},
) {
  type('Мой день', 'Я читал книгу')
  server.entries = [stored({ submittedAt: '2026-03-02T09:10:00Z', ...sent })]
  press('Мой день', en.studentLesson.send)
  await tick()
}

test.each([
  ['a state arrives', stateAgain],
  ['an answer-updated arrives', updated],
  ['the window gets focus', focusWindow],
  ['the tab becomes visible', showTab],
])(
  '[web-live-lesson/R6-S9] the answers are read again when %s',
  async (_, trigger) => {
    await settled()

    await trigger()
    await tick(299)
    expect(reads()).toBe(2)
    await tick(1)

    expect(reads()).toBe(3)
    await tick(5_000)
    expect(reads()).toBe(3)
    expect(calls(LESSON)).toHaveLength(1)
  },
)

test('[web-live-lesson/R6-S9] events close together send one read, a hidden tab none', async () => {
  await settled()

  for (let n = 0; n < 5; n += 1) {
    await updated()
    await tick(40)
  }
  await focusWindow()
  await tick(299)
  expect(reads()).toBe(2)
  await tick(5_000)
  expect(reads()).toBe(3)

  const hidden = vi
    .spyOn(document, 'visibilityState', 'get')
    .mockReturnValue('hidden')
  await showTab()
  await tick(5_000)
  expect(reads()).toBe(3)
  hidden.mockRestore()
  await showTab()
  await reread()
  expect(reads()).toBe(4)
})

test('[web-live-lesson/R6-S10] one read at a time', async () => {
  const pending = gate(() => Response.json([]))
  await settled({
    [ANSWERS]: inTurn(
      () => Response.json([]),
      () => Response.json([]),
      pending.route,
      () => Response.json([]),
    ),
  })
  await updated()
  await reread()
  expect(reads()).toBe(3)

  await updated()
  await updated()
  await tick(2_000)
  expect(reads()).toBe(3)

  await pending.release()
  await reread()
  expect(reads()).toBe(4)
  await tick(5_000)
  expect(reads()).toBe(4)
})

test('[web-live-lesson/R6-S10] a read without an answer is aborted, and a failed one changes nothing', async () => {
  const server = answersServer(stored({ comment: 'Очень хорошо' }))
  await settled({ [ANSWERS]: server.route })
  const unchanged = () => {
    expect(within(item('Мой день')).getByText('Очень хорошо')).not.toBeNull()
    expect(restartButton()).not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(en.studentLesson.answersFailed)).toBeNull()
    expect(screen.queryByText(en.studentLesson.loadFailed)).toBeNull()
    expect(noticeText()).toBe('')
    expect(pageSaid()).toBe('')
  }

  // Answers only by the abort of its signal.
  server.failure = (init) =>
    new Promise((_, reject) =>
      init?.signal?.addEventListener('abort', () =>
        reject(new DOMException('aborted', 'AbortError')),
      ),
    )
  await updated()
  await reread()
  const signal = calls(ANSWERS)[2][1].signal as AbortSignal
  await tick(9_999)
  expect(signal.aborted).toBe(false)
  await tick(1)
  expect(signal.aborted).toBe(true)
  unchanged()

  for (const [n, failure] of [
    failing,
    () => Promise.reject(new TypeError('offline')),
  ].entries()) {
    server.failure = failure
    await updated()
    await reread()
    expect(reads()).toBe(4 + n)
    unchanged()
  }

  server.failure = undefined
  server.entries = [stored({ comment: 'Отлично' })]
  await updated()
  await reread()
  expect(reads()).toBe(6)
  expect(within(item('Мой день')).getByText('Отлично')).not.toBeNull()
})

const older = () => Response.json([stored({ comment: 'Старый комментарий' })])

test('[web-live-lesson/R6-S11] a read sent before a "Send" is dropped and repeated', async () => {
  const pending = gate(older)
  const server = answersServer(stored())
  await settled({
    [ANSWERS]: inTurn(
      server.route,
      server.route,
      pending.route,
      server.route,
      server.route,
    ),
    [PUT]: accepted,
  })
  await updated()
  await reread()
  await sendFirst(server)
  expect(reads()).toBe(4)

  await pending.release()
  await tick()

  expect(screen.queryByText('Старый комментарий')).toBeNull()
  await reread()
  expect(reads()).toBe(5)
})

test('[web-live-lesson/R6-S11] a removed result does not come back from an older read', async () => {
  const pending = gate(older)
  const server = answersServer(stored())
  await settled({
    [ANSWERS]: inTurn(server.route, server.route, pending.route, server.route),
    [PUT]: noContent,
  })
  await updated()
  await reread()
  fireEvent.click(restartButton()!)
  server.entries = []
  confirm(screen.getByRole('dialog'))
  await tick()
  expect(screen.queryByRole('dialog')).toBeNull()

  await pending.release()
  await tick()

  expect(screen.queryByText('Старый комментарий')).toBeNull()
  expect(restartButton()).toBeNull()
  await reread()
  expect(reads()).toBe(4)
})

test('[web-live-lesson/R6-S12] what is typed is never overwritten', async () => {
  const server = answersServer(stored())
  await settled({ [ANSWERS]: server.route })
  type('Мой вечер', 'Вечером я')
  const typed = field('Мой вечер') as HTMLTextAreaElement
  typed.focus()
  typed.setSelectionRange(7, 7)

  server.entries = [
    stored({ result: 'correct', checkedAt: '2026-03-02T09:06:00Z' }),
    stored({ itemId: 'i2', answer: 'Из другой вкладки' }),
  ]
  await updated()
  await reread()

  expect(within(item('Мой день')).getByText('Correct')).not.toBeNull()
  // The other tab's answer is applied to the item, not to its field.
  expect(
    within(item('Мой вечер')).getByText(en.studentLesson.previousResult),
  ).not.toBeNull()
  expect(field('Мой вечер')).toBe(typed)
  expect(typed.value).toBe('Вечером я')
  expect(document.activeElement).toBe(typed)
  expect([typed.selectionStart, typed.selectionEnd]).toEqual([7, 7])
})

test("[web-live-lesson/R6-S13] a teacher's review is announced once", async () => {
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendFirst(server)
  await lose()
  await stateAgain()
  await reread()
  expect(pageSaid()).toBe(en.liveStream.restored)

  const checked = {
    submittedAt: '2026-03-02T09:10:00Z',
    result: 'correct',
    checkedAt: '2026-03-02T09:11:00Z',
  }
  server.entries = [stored(checked)]
  await updated()
  await reread()

  expect(
    within(item('Мой день')).getAllByText('Correct').length,
  ).toBeGreaterThan(0)
  expect(pageSaid()).toBe(en.live.reviewed)
  expect(times(en.live.reviewed)).toBe(1)
  expect(noticeText()).toBe('')

  // An unchanged read says nothing; the earlier text is cleared with the trigger.
  let count = reads()
  await updated()
  await reread()
  expect(reads()).toBe(count + 1)
  expect(times(en.live.reviewed)).toBe(0)

  const commented = {
    ...checked,
    comment: 'Хорошо',
    commentedAt: '2026-03-02T09:12:00Z',
  }
  server.entries = [stored(commented)]
  await updated()
  await reread()
  expect(screen.getByText('Хорошо')).not.toBeNull()
  expect(pageSaid()).toBe(en.live.reviewed)

  count = reads()
  await focusWindow()
  expect(pageSaid()).toBe('')
  await reread()
  expect(reads()).toBe(count + 1)
  expect(times(en.liveStream.restored)).toBe(0)
  expect(pageSaid()).toBe('')

  // First seen by the read of a `state`, with no `answer-updated` since the last one.
  server.entries = [
    stored({
      ...commented,
      comment: 'Ещё раз',
      commentedAt: '2026-03-02T09:13:00Z',
    }),
  ]
  await stateAgain()
  await reread()
  expect(screen.getByText('Ещё раз')).not.toBeNull()
  expect(pageSaid()).toBe('')

  // With one since then (its own read failed) it is announced.
  server.failure = failing
  await updated()
  await reread()
  server.failure = undefined
  server.entries = [
    stored({
      ...commented,
      comment: 'И ещё',
      commentedAt: '2026-03-02T09:14:00Z',
    }),
  ]
  await stateAgain()
  await reread()
  expect(screen.getByText('И ещё')).not.toBeNull()
  expect(pageSaid()).toBe(en.live.reviewed)
})

test('[web-live-lesson/R6-S14] the teacher resets an answer', async () => {
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendFirst(server, { comment: 'Хорошо' })
  expect(screen.getByText('Хорошо')).not.toBeNull()
  expect(restartButton()).not.toBeNull()
  type('Мой день', 'Новый текст')

  server.entries = []
  await updated()
  await reread()

  expect(screen.queryByText('Хорошо')).toBeNull()
  expect(restartButton()).toBeNull()
  expect(value('Мой день')).toBe('Новый текст')
  expect(pageSaid()).toBe(restartDone)
  expect(times(restartDone)).toBe(1)
})

test("[web-live-lesson/R6-S14] a reset after a removal that failed is the teacher's", async () => {
  const server = answersServer(stored())
  await settled({ [ANSWERS]: server.route, [PUT]: failing })
  fireEvent.click(restartButton()!)
  const dialog = screen.getByRole('dialog')
  confirm(dialog)
  await tick()
  expect(
    within(dialog).getByText(en.studentLesson.restart.item.failed),
  ).not.toBeNull()

  server.entries = []
  await updated()
  await reread()

  expect(pageSaid()).toBe(restartDone)
})

test('[web-live-lesson/R6-S20] an answer stored again after a removal can be reset', async () => {
  const server = answersServer(stored())
  await settled({ [ANSWERS]: server.route, [PUT]: noContent })
  fireEvent.click(restartButton()!)
  server.entries = []
  confirm(screen.getByRole('dialog'))
  await tick()
  expect(restartButton()).toBeNull()

  // Sent again in another tab: only an applied read holds it here.
  server.entries = [stored({ submittedAt: '2026-03-02T09:20:00Z' })]
  await updated()
  await reread()
  expect(restartButton()).not.toBeNull()
  expect(pageSaid()).toBe('')

  server.entries = []
  await updated()
  await reread()

  expect(restartButton()).toBeNull()
  expect(pageSaid()).toBe(restartDone)
})

test("[web-live-lesson/R6-S15] the student's own change is not announced by the page", async () => {
  const server = answersServer()
  const put = gate(accepted)
  await settled({
    [ANSWERS]: server.route,
    [PUT]: inTurn(put.route, noContent),
  })
  await sendFirst(server)
  // The echo may arrive before the response of the send.
  await updated()
  await reread()
  expect(reads()).toBe(3)
  expect(
    within(item('Мой день')).getAllByText('Waiting for the teacher').length,
  ).toBeGreaterThan(0)
  expect(pageSaid()).toBe('')

  await put.release()
  await tick()
  let count = reads()
  await updated()
  await reread()
  expect(reads()).toBe(count + 1)
  expect(pageSaid()).toBe('')

  fireEvent.click(restartButton()!)
  server.entries = []
  confirm(screen.getByRole('dialog'))
  await tick()
  count = reads()
  await updated()
  await reread()

  expect(reads()).toBe(count + 1)
  expect(within(item('Мой день')).getByText(restartDone)).not.toBeNull()
  expect(pageSaid()).toBe('')
  expect(times(restartDone)).toBe(1)

  // A newer answer of their own, already checked, is no review of the one before.
  server.entries = [stored()]
  await updated()
  await reread()
  server.entries = [
    stored({
      submittedAt: '2026-03-02T09:30:00Z',
      checkedAt: '2026-03-02T09:30:00Z',
      comment: 'Уже проверено',
    }),
  ]
  await updated()
  await reread()
  expect(screen.getByText('Уже проверено')).not.toBeNull()
  expect(pageSaid()).toBe('')
})

test('[web-live-lesson/R6-S16] a later read opens fields held after a failed one', async () => {
  const server = answersServer()
  server.failure = failing
  await settled({ [ANSWERS]: server.route })
  expect(screen.getByText(en.studentLesson.answersFailed)).not.toBeNull()
  expect(disabled('Мой день')).toBe(true)

  server.failure = undefined
  server.entries = [stored()]
  await updated()
  await reread()

  expect(screen.queryByText(en.studentLesson.answersFailed)).toBeNull()
  expect(value('Мой день')).toBe('Я читал книгу')
  expect(restartButton()).not.toBeNull()
  expect(disabled('Мой день')).toBe(false)
  expect(disabled('Мой вечер')).toBe(false)
})

test('[web-live-lesson/R6-S17] the connection, the end and the review in Russian', async () => {
  await setUiLanguage('ru')
  const server = answersServer()
  backend({ [ANSWERS]: server.route, [PUT]: accepted })
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(true)
  await bodiesRead(ANSWERS, 2)
  vi.useFakeTimers()
  await tick()

  await lose()
  expect(noticeText()).toBe('Соединение потеряно. Переподключение…')
  await stateAgain()
  await reread()
  expect(pageSaid()).toBe('Соединение восстановлено.')

  type('Мой день', 'Я читал книгу')
  server.entries = [stored({ submittedAt: '2026-03-02T09:10:00Z' })]
  press('Мой день', ru.studentLesson.send)
  await tick()
  server.entries = [
    stored({
      submittedAt: '2026-03-02T09:10:00Z',
      checkedAt: '2026-03-02T09:11:00Z',
    }),
  ]
  await updated()
  await reread()
  expect(pageSaid()).toBe('Учитель проверил ответ.')
  server.entries = []
  await updated()
  await reread()
  expect(pageSaid()).toBe('Ответ удалён. Вы можете ответить снова.')

  type('Мой вечер', 'Вечером я')
  await emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })
  expect(noticeText()).toBe(
    'Онлайн-урок завершён. Часть ответов не отправлена. Они останутся на этой странице, пока вы её не закроете. Возможно, их получится отправить на странице урока.',
  )
  // Tests read a plain space for the one-letter word: U+00A0 is checked on the raw file.
  const raw = JSON.parse(
    readFileSync(join(process.cwd(), 'src/i18n/ru.json'), 'utf8'),
  ) as typeof ru
  expect(raw.live.toLesson).toBe('Перейти к\u00a0уроку')
  expect(screen.getByRole('link', { name: 'Перейти к уроку' })).not.toBeNull()
})

test('[web-live-lesson/R6-S19] a waiting re-read is dropped at the end', async () => {
  await settled()
  // A focus sends a read while the lesson runs.
  await focusWindow()
  await reread()
  expect(reads()).toBe(3)
  await updated()
  await tick(100)

  await emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })
  await focusWindow()
  await showTab()
  await tick(5_000)

  expect(noticeText()).toBe(en.live.ended)
  expect(reads()).toBe(3)
})

test('[web-live-lesson/R6-S19] a pending re-read is not applied after the end', async () => {
  const response = older()
  const read = watchCallerRead(response)
  const pending = gate(() => response)
  await settled({
    [ANSWERS]: inTurn(
      () => Response.json([]),
      () => Response.json([]),
      pending.route,
    ),
  })
  await updated()
  await reread()
  // A trigger during the read asks for one more: it goes too.
  await updated()
  await reread()

  await emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })
  await focusWindow()
  await showTab()
  await pending.release()
  await tick(5_000)

  expect(read()).toBeDefined()
  expect(screen.queryByText('Старый комментарий')).toBeNull()
  expect(reads()).toBe(3)
})

test("[web-live-lesson/R6-S20] the student's removal seen before it answers", async () => {
  const server = answersServer(stored())
  const removal = gate(() => new Response(null, { status: 204 }))
  await settled({
    [ANSWERS]: server.route,
    [PUT]: inTurn(removal.route, accepted),
  })
  fireEvent.click(restartButton()!)
  confirm(screen.getByRole('dialog'))
  server.entries = []
  await updated()
  await reread()
  // The re-read was applied: the result's "Answer again" is gone.
  expect(restartButton()).toBeNull()
  expect(pageSaid()).toBe('')

  await removal.release()
  await tick()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(item('Мой день')).getByText(restartDone)).not.toBeNull()
  expect(pageSaid()).toBe('')

  await sendFirst(server)
  expect(restartButton()).not.toBeNull()
  server.entries = []
  await updated()
  await reread()

  expect(restartButton()).toBeNull()
  expect(pageSaid()).toBe(restartDone)
  expect(
    [
      ...document.querySelectorAll(`.${liveHeadStyles.head} > [role="status"]`),
    ].filter((region) => region.textContent === restartDone),
  ).toHaveLength(1)
})

test('[web-live-lesson/R6-S22] a trigger during the first load is read after it', async () => {
  vi.useFakeTimers()
  const lessonRead = gate(() => firstLesson())
  backend({ [LESSON]: lessonRead.route })
  open()
  await tick()
  await stateAgain()
  await updated()
  await tick(2_000)
  expect(reads()).toBe(1)

  await lessonRead.release()
  await reread()

  expect(screen.getByRole('heading', { name: 'Мой вечер' })).not.toBeNull()
  expect(reads()).toBe(2)
  await tick(5_000)
  expect(reads()).toBe(2)
})

test.each(['"Reload"', '"Try again"'])(
  '[web-live-lesson/R6-S22] a re-read sent before a %s is not applied',
  async (press_) => {
    const pending = gate(older)
    const loading = gate(() => firstLesson())
    const server = answersServer()
    await settled({
      [ANSWERS]: server.route,
      [PUT]: refused,
      [LESSON]:
        press_ === '"Reload"'
          ? inTurn(firstLesson, loading.route)
          : inTurn(firstLesson, failing, loading.route),
    })
    type('Мой день', 'Я читал')
    press('Мой день', en.studentLesson.send)
    await tick()
    const reload = () =>
      fireEvent.click(
        within(item('Мой день')).getByRole('button', {
          name: en.studentLesson.reload,
        }),
      )
    if (press_ === '"Try again"') {
      reload()
      await tick()
    }
    server.failure = pending.route
    await updated()
    await reread()
    server.failure = undefined

    if (press_ === '"Reload"') reload()
    else fireEvent.click(screen.getByRole('button', retryName))
    await pending.release()
    await tick()

    expect(screen.queryByText('Старый комментарий')).toBeNull()
    expect(value('Мой день')).toBe('Я читал')
    await loading.release()
  },
)

test('[web-live-lesson/R6-S22] no re-read without a loaded lesson', async () => {
  vi.useFakeTimers()
  backend({ [LESSON]: inTurn(failing, firstLesson) })
  open()
  await tick()
  expect(screen.getByText(en.studentLesson.loadFailed)).not.toBeNull()

  await focusWindow()
  await updated()
  await tick(5_000)
  expect(reads()).toBe(1)

  // With the lesson there, the same events send one.
  fireEvent.click(screen.getByRole('button', retryName))
  await tick()
  await focusWindow()
  await reread()
  expect(reads()).toBe(3)
})

const focusCases: [
  string,
  Record<string, unknown>[] | 'failed',
  () => HTMLElement,
  Record<string, unknown>[],
][] = [
  ['"Answer again" whose answer is gone', [{}], () => restartButton()!, []],
  [
    '"Send" of an item set "correct"',
    [{}],
    () =>
      within(item('Мой день')).getByRole('button', {
        name: en.studentLesson.send,
      }),
    [{ result: 'correct', checkedAt: '2026-03-02T09:06:00Z' }],
  ],
  [
    '"Send" of an item locked by sent homework',
    [{}],
    () =>
      within(item('Мой день')).getByRole('button', {
        name: en.studentLesson.send,
      }),
    [{ locked: true }],
  ],
  [
    '"Try again" of the failed answers read',
    'failed',
    () => screen.getByRole('button', retryName),
    [{}],
  ],
  [
    'a field locked by sent homework',
    [{}],
    () => field('Мой день'),
    [{ locked: true }],
  ],
]

test.each(focusCases)(
  '[web-live-lesson/R6-S24] focus on %s goes to the h1',
  async (_, before, control, after) => {
    const server = answersServer()
    if (before === 'failed') server.failure = failing
    else server.entries = before.map((each) => stored(each))
    await settled({ [ANSWERS]: server.route })
    const focused = control()
    focused.focus()
    expect(document.activeElement).toBe(focused)
    const focus = vi.spyOn(h1(), 'focus')

    server.failure = undefined
    server.entries = after.map((each) => stored(each))
    await updated()
    await reread()

    expect(document.activeElement).toBe(h1())
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  },
)

test('[web-live-lesson/R6-S24] focus on a field that stays enabled is not moved', async () => {
  const server = answersServer(stored())
  await settled({ [ANSWERS]: server.route })
  const focused = field('Мой вечер')
  focused.focus()

  server.entries = []
  await updated()
  await reread()

  expect(restartButton()).toBeNull()
  expect(document.activeElement).toBe(focused)
})

test('[web-live-lesson/R6-S2] the answers are read again after a restored connection', async () => {
  await settled()
  type('Мой вечер', 'Вечером я')
  const typed = field('Мой вечер')
  typed.focus()
  await lose()
  expect(reads()).toBe(2)

  await stateAgain()
  await reread()

  expect(reads()).toBe(3)
  expect(calls(LESSON)).toHaveLength(1)
  expect(field('Мой вечер')).toBe(typed)
  expect(value('Мой вечер')).toBe('Вечером я')
  expect(document.activeElement).toBe(typed)
})

// The words the session's lesson offers, and the requests that carry its ids.
test('[web-translate/R1-S26] the live lesson page uses the ids of its session', async () => {
  const translate = `${LESSON}/items/i1/translate`
  backend({
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'ru',
      }),
    'student/courses': () =>
      Response.json([
        {
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
          targetLanguage: 'en',
        },
      ]),
    [LESSON]: lesson('l1', 'Food', [
      {
        id: 'i1',
        type: 'theory',
        title: null,
        content: { text: 'I like green apples.' },
      },
    ]),
    [translate]: () =>
      Response.json({
        translation: 'зелёные яблоки',
        sourceLanguage: 'en',
        targetLanguage: 'ru',
      }),
    'student/vocabulary': () => Response.json({}, { status: 201 }),
  })
  open()
  const text = await screen.findByText(/I like green apples/)
  await screen.findByRole('link', { name: 'Back: English B1' })

  onTestFinished(restoreLayout)
  stubLayout()
  select(text, 'green apples')
  const press = async (name: string) => {
    fireEvent.click(screen.getByRole('button', { name }))
    await tick()
  }
  await press('Translate')
  expect(screen.getByText('зелёные яблоки')).not.toBeNull()
  await press('Add to dictionary')

  expect(calls(translate)).toHaveLength(1)
  expect(calls(translate)[0][1].method).toBe('POST')
  expect(JSON.parse(calls(translate)[0][1].body)).toEqual({
    selection: 'green apples',
    context: 'I like green apples.',
  })
  expect(calls('student/vocabulary')).toHaveLength(1)
  expect(calls('student/vocabulary')[0][1].method).toBe('POST')
  expect(JSON.parse(calls('student/vocabulary')[0][1].body)).toEqual({
    courseId: 'c1',
    lessonId: 'l1',
    itemId: 'i1',
    text: 'green apples',
    translation: 'зелёные яблоки',
    context: 'I like green apples.',
  })
})

test('[web-live-lesson/R5-S18] a word of a word list is added to the dictionary', async () => {
  const add = `${LESSON}/items/i3/vocabulary`
  backend({
    [LESSON]: lesson('l1', 'Прошедшее время', [
      freeText('i1', 'Мой день'),
      {
        id: 'i3',
        type: 'wordlist',
        title: null,
        content: {
          translationLanguage: 'en',
          words: [{ word: 'яблоко', translation: 'apple' }],
        },
      },
    ]),
    [add]: () => Response.json({ added: [{ text: 'яблоко' }], skipped: [] }),
  })
  open()

  fireEvent.click(await screen.findByRole('button', { name: 'Add: яблоко' }))

  await waitFor(() => expect(calls(add)).toHaveLength(1))
  expect(calls(add)[0][1].method).toBe('POST')
  expect(JSON.parse(calls(add)[0][1].body)).toEqual({ words: ['яблоко'] })
})

const notLoaded = () => screen.queryByText(en.studentLesson.resultLoadFailed)

// A "Send" of `i1` that the server takes, with the read after it failing.
async function sendUnread(server: ReturnType<typeof answersServer>) {
  type('Мой день', 'Я читал книгу')
  server.failure = failing
  press('Мой день', en.studentLesson.send)
  await tick()
  expect(notLoaded()).not.toBeNull()
  server.failure = undefined
}

test.each([
  ['a first answer', []],
  ['an answer over an older one', [stored({ comment: 'Раньше' })]],
])(
  '[web-live-lesson/R6-S14] the teacher resets %s whose details did not load',
  async (_, before) => {
    const server = answersServer(...before)
    await settled({ [ANSWERS]: server.route, [PUT]: accepted })
    await sendUnread(server)
    type('Мой день', 'Новый текст')
    const retry = within(item('Мой день')).getByRole('button', retryName)
    retry.focus()
    const focus = vi.spyOn(h1(), 'focus')

    server.entries = []
    await updated()
    await reread()

    expect(notLoaded()).toBeNull()
    expect(screen.queryByText('Раньше')).toBeNull()
    expect(
      within(item('Мой день')).queryByText('Waiting for the teacher'),
    ).toBeNull()
    expect(restartButton()).toBeNull()
    expect(value('Мой день')).toBe('Новый текст')
    expect(pageSaid()).toBe(restartDone)
    expect(times(restartDone)).toBe(1)
    expect(document.activeElement).toBe(h1())
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })

    // Said once: the next unchanged read says nothing.
    const count = reads()
    await updated()
    await reread()
    expect(reads()).toBe(count + 1)
    expect(pageSaid()).toBe('')
  },
)

test("[web-live-lesson/R6-S15] the student's removal of an answer whose details did not load is not announced", async () => {
  const server = answersServer()
  await settled({
    [ANSWERS]: server.route,
    [PUT]: inTurn(accepted, refused, noContent),
  })
  await sendUnread(server)
  // The next "Send" offers "Reload", and the reload shows the saved answer.
  press('Мой день', en.studentLesson.send)
  await tick()
  server.entries = [stored({ submittedAt: '2026-03-02T09:10:00Z' })]
  press('Мой день', en.studentLesson.reload)
  await tick()
  expect(notLoaded()).toBeNull()

  fireEvent.click(restartButton()!)
  server.entries = []
  confirm(screen.getByRole('dialog'))
  await tick()
  expect(within(item('Мой день')).getByText(restartDone)).not.toBeNull()
  const count = reads()
  await updated()
  await reread()

  expect(reads()).toBe(count + 1)
  expect(pageSaid()).toBe('')
  expect(times(restartDone)).toBe(1)
})

test('[web-live-lesson/R5-S17] a kept lesson with held fields has no "Try again" of its own beside the session one', async () => {
  const again = gate(failing)
  backend({
    [ANSWERS]: failing,
    [SESSION]: inTurn(
      () => Response.json(session()),
      again.route,
      () => Response.json(session()),
    ),
  })
  open()
  expect(await screen.findByText(en.studentLesson.answersFailed)).not.toBeNull()
  await sendState(true, 's2')
  const own = screen.getByRole('button', retryName)
  own.focus()

  await again.release()

  expect(await screen.findByText(en.live.loadFailed)).not.toBeNull()
  expect(screen.getByText(en.studentLesson.answersFailed)).not.toBeNull()
  expect(screen.getAllByRole('button', retryName)).toHaveLength(1)
  expect(own.isConnected).toBe(false)
  expect(document.activeElement).toBe(h1())

  // The session's "Try again" answers the same session: the lesson and its button stay.
  fireEvent.click(screen.getByRole('button', retryName))
  await waitFor(() => expect(screen.queryByText(en.live.loadFailed)).toBeNull())
  expect(screen.getByText(en.studentLesson.answersFailed)).not.toBeNull()
  const lessonReads = calls(LESSON).length
  fireEvent.click(screen.getByRole('button', retryName))
  await waitFor(() => expect(calls(LESSON)).toHaveLength(lessonReads + 1))
})

test('[web-live-lesson/R5-S17] a reload that fails beside the session error has no button, and focus elsewhere stays', async () => {
  const again = gate(failing)
  backend({
    [SESSION]: inTurn(() => Response.json(session()), again.route),
    [LESSON]: inTurn(firstLesson, failing),
    [PUT]: refused,
  })
  open()
  await screen.findByRole('heading', { name: 'Мой вечер' })
  await sendState(true, 's2')
  const typed = field('Мой вечер')
  typed.focus()
  await again.release()
  expect(await screen.findByText(en.live.loadFailed)).not.toBeNull()
  expect(document.activeElement).toBe(typed)
  type('Мой день', 'Я читал')
  press('Мой день', en.studentLesson.send)
  const reload = await within(item('Мой день')).findByRole('button', {
    name: en.studentLesson.reload,
  })
  reload.focus()

  fireEvent.click(reload)

  expect(await screen.findByText(en.studentLesson.loadFailed)).not.toBeNull()
  expect(screen.getAllByRole('button', retryName)).toHaveLength(1)
  expect(value('Мой день')).toBe('Я читал')
  expect(document.activeElement).toBe(reload)
})

const locked409 = () => problem(409)
const sendButton = (title: string) =>
  within(item(title)).queryByRole('button', { name: en.studentLesson.send })

test('[web-live-lesson/R6-S14] a reset ends the lock of a refused send', async () => {
  const server = answersServer(stored())
  await settled({ [ANSWERS]: server.route, [PUT]: locked409 })
  type('Мой день', 'Ещё раз')
  press('Мой день', en.studentLesson.send)
  await tick()
  expect(screen.getByText(en.studentLesson.locked)).not.toBeNull()
  expect(disabled('Мой день')).toBe(true)

  server.entries = []
  await updated()
  await reread()

  expect(screen.queryByText(en.studentLesson.locked)).toBeNull()
  expect(disabled('Мой день')).toBe(false)
  expect(sendButton('Мой день')).not.toBeNull()
  expect(value('Мой день')).toBe('Ещё раз')
})

test('[web-live-lesson/R6-S14] a send refused for want of attempts keeps its line across a re-read', async () => {
  const server = answersServer(stored())
  await settled({
    [ANSWERS]: server.route,
    [PUT]: () =>
      Response.json({ status: 409, code: 'NO_ATTEMPTS_LEFT' }, { status: 409 }),
  })
  type('Мой день', 'Ещё раз')
  press('Мой день', en.studentLesson.send)
  await tick()
  const line = screen.getByText(en.studentLesson.locked).closest('[tabindex]')
  expect(document.activeElement).toBe(line)

  await updated()
  await reread()

  expect(screen.getByText(en.studentLesson.locked)).not.toBeNull()
  expect(document.activeElement).toBe(line)
  expect(disabled('Мой день')).toBe(true)
  expect(sendButton('Мой день')).toBeNull()
})

test('[web-live-lesson/R6-S14] the sent text left in the field is unsent after a reset', async () => {
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendFirst(server)

  server.entries = []
  await updated()
  await reread()
  await emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })

  expect(value('Мой день')).toBe('Я читал книгу')
  expect(noticeText()).toBe(`${en.live.ended} ${en.live.unsent}`)
})

test('[web-live-lesson/R6-S14] a reset leaves a photo field empty', async () => {
  const server = answersServer(
    stored({ answer: { mediaIds: ['0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f70'] } }),
  )
  await settled({
    [LESSON]: lesson('l1', 'Прошедшее время', [
      {
        id: 'i1',
        type: 'photo-answer',
        title: 'Мой день',
        content: { prompt: 'Снимите.', maxPhotos: 3 },
      },
      freeText('i2', 'Мой вечер'),
    ]),
    [ANSWERS]: server.route,
  })
  const photos = () =>
    screen.queryAllByRole('button', { name: /^Remove photo/ })
  expect(photos()).toHaveLength(1)

  server.entries = []
  await updated()
  await reread()

  expect(photos()).toHaveLength(0)
  press('Мой день', en.studentLesson.send)
  await tick()
  expect(calls(PUT)).toHaveLength(0)
})

test('[web-live-lesson/R6-S14] "could not be sent" goes when a read brings the stored answer', async () => {
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: failing })
  await sendFirst(server)
  // Stored all the same: only the response was lost.
  expect(screen.getByText(en.studentLesson.sendFailed)).not.toBeNull()

  await updated()
  await reread()

  expect(screen.queryByText(en.studentLesson.sendFailed)).toBeNull()
  expect(restartButton()).not.toBeNull()
})

test.each([
  ['checked', { result: 'correct', checkedAt: '2026-03-02T09:11:00Z' }],
  ['commented', { comment: 'Хорошо', commentedAt: '2026-03-02T09:11:00Z' }],
])(
  '[web-live-lesson/R6-S13] an answer that only the send knows, %s, is announced',
  async (_, review) => {
    const server = answersServer()
    await settled({ [ANSWERS]: server.route, [PUT]: accepted })
    await sendUnread(server)

    server.entries = [
      stored({ submittedAt: '2026-03-02T09:10:00Z', ...review }),
    ]
    await updated()
    await reread()

    expect(pageSaid()).toBe(en.live.reviewed)
    await updated()
    await reread()
    expect(pageSaid()).toBe('')
  },
)

test('[web-live-lesson/R6-S13] a review of a newer answer over an older one, not read after its send, is announced', async () => {
  const server = answersServer(stored())
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendUnread(server)

  server.entries = [
    stored({
      submittedAt: '2026-03-02T09:10:00Z',
      checkedAt: '2026-03-02T09:11:00Z',
    }),
  ]
  await updated()
  await reread()

  expect(pageSaid()).toBe(en.live.reviewed)
})

test('[web-live-lesson/R6-S14] a reset first seen by the read after a send is announced at the next read', async () => {
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()
  expect(pageSaid()).toBe('')

  await updated()
  await reread()

  expect(pageSaid()).toBe(restartDone)
})

// The read of the item itself answers with what the server held when it was sent.
const slowRead = (entries: unknown[]) => {
  const response = Response.json(entries)
  const read = gate(() => response)
  return { ...read, response }
}

test.each([
  [
    'a review',
    [
      stored({
        submittedAt: '2026-03-02T09:10:00Z',
        result: 'correct',
        checkedAt: '2026-03-02T09:11:00Z',
      }),
    ],
    en.live.reviewed,
  ],
  ['a reset', [], restartDone],
])(
  '[web-live-lesson/R6-S11] the read after a send that %s has overtaken is not applied',
  async (_, after, said) => {
    const own = slowRead([stored({ submittedAt: '2026-03-02T09:10:00Z' })])
    const server = answersServer()
    await settled({ [ANSWERS]: server.route, [PUT]: accepted })
    server.failure = own.route
    type('Мой день', 'Я читал книгу')
    press('Мой день', en.studentLesson.send)
    await tick()
    server.failure = undefined
    server.entries = after
    await updated()
    await reread()
    expect(pageSaid()).toBe(said)
    const count = reads()

    const ownRead = watchCallerRead(own.response)
    await own.release()
    await tick()

    expect(ownRead()).toBeDefined()
    expect(
      within(item('Мой день')).queryByText('Waiting for the teacher'),
    ).toBeNull()
    if (after.length > 0) {
      expect(
        within(item('Мой день')).getAllByText('Correct').length,
      ).toBeGreaterThan(0)
    } else {
      expect(restartButton()).toBeNull()
      // Nothing of what was sent is on the server: it is unsent.
      await reread()
      await emit('ended', { sessionId: 's1' })
      expect(noticeText()).toBe(`${en.live.ended} ${en.live.unsent}`)
      return
    }
    await reread()
    expect(reads()).toBe(count + 1)
  },
)

test('[web-live-lesson/R6-S11] an overtaken "Try again" under a result is not applied', async () => {
  const own = slowRead([stored({ submittedAt: '2026-03-02T09:10:00Z' })])
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendUnread(server)
  server.failure = own.route
  press('Мой день', en.ui.tryAgain)
  server.failure = undefined
  server.entries = []
  await updated()
  await reread()
  const count = reads()

  const ownRead = watchCallerRead(own.response)
  await own.release()
  await tick()

  expect(ownRead()).toBeDefined()
  expect(restartButton()).toBeNull()
  expect(
    within(item('Мой день')).queryByText('Waiting for the teacher'),
  ).toBeNull()
  await reread()
  expect(reads()).toBe(count + 1)
})

// A "Send" of `i1` in the session `s1`, then a first `state` of `s2` with the lesson `l2`.
// The page has had no `state` before, so it reads the second session.
async function twoSessions(routes: Record<string, Handler>) {
  vi.useFakeTimers()
  backend({
    [SESSION]: inTurn(() => Response.json(session()), second),
    ...routes,
  })
  open()
  await tick()
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()
}

test.each(['before', 'after'])(
  '[web-live-lesson/R5-S10] a send answered %s the other session is read is forgotten',
  async (when) => {
    const put = gate(accepted)
    const lessonRead = gate(() => secondLesson())
    await twoSessions({
      [PUT]: put.route,
      [LESSON2]: lessonRead.route,
      // The read after the send fails.
      [ANSWERS]: inTurn(() => Response.json([]), failing),
    })
    expect(calls(PUT)).toHaveLength(1)
    if (when === 'before') await put.release()
    await tick()
    await emit('state', {
      sessionId: 's2',
      presence: { teacherConnected: true },
    })
    if (when === 'after') await put.release()
    await tick()
    // The second session is on the page before the event of its answers.
    expect(h1().textContent).toBe('Будущее время')
    await updated()
    await lessonRead.release()
    await reread()

    expect(calls(`${LESSON2}/answers`)).toHaveLength(2)
    expect(h1().textContent).toBe('Будущее время')
    expect(pageSaid()).toBe('')
  },
)

test('[web-live-lesson/R5-S10] a 404 of a request of the earlier session does not end the new one', async () => {
  const recheck = gate(() => problem(404))
  await twoSessions({
    [PUT]: () => problem(404),
    [LESSON]: inTurn(firstLesson, recheck.route),
  })
  await emit('state', {
    sessionId: 's2',
    presence: { teacherConnected: true },
  })
  await tick()

  await recheck.release()
  await tick()

  expect(h1().textContent).toBe('Будущее время')
  expect(noticeText()).toBe('')
  expect(disabled('Моё завтра')).toBe(false)
})

test('[web-live-lesson/R6-S20] a load that holds the answer ends the mark of its removal', async () => {
  const server = answersServer(stored(), stored({ itemId: 'i2' }))
  await settled({
    [ANSWERS]: server.route,
    [PUT]: noContent,
    [`${LESSON}/items/i2/answer`]: refused,
  })
  fireEvent.click(restartButton()!)
  server.entries = [stored({ itemId: 'i2' })]
  confirm(screen.getByRole('dialog'))
  await tick()
  // Sent again elsewhere, and only a reload reads it here.
  server.entries = [stored(), stored({ itemId: 'i2' })]
  type('Мой вечер', 'Вечером я')
  press('Мой вечер', en.studentLesson.send)
  await tick()
  press('Мой вечер', en.studentLesson.reload)
  await tick()
  expect(restartButton()).not.toBeNull()

  server.entries = [stored({ itemId: 'i2' })]
  await updated()
  await reread()

  expect(restartButton()).toBeNull()
  expect(pageSaid()).toBe(restartDone)
})

test('[web-live-lesson/R6-S15] a reload that holds the sent answer leaves no save to announce', async () => {
  const server = answersServer()
  await settled({
    [ANSWERS]: server.route,
    [PUT]: accepted,
    [`${LESSON}/items/i2/answer`]: refused,
  })
  await sendUnread(server)
  server.entries = [
    stored({
      submittedAt: '2026-03-02T09:10:00Z',
      checkedAt: '2026-03-02T09:11:00Z',
    }),
  ]
  type('Мой вечер', 'Вечером я')
  press('Мой вечер', en.studentLesson.send)
  await tick()
  press('Мой вечер', en.studentLesson.reload)
  await tick()

  await updated()
  await reread()

  expect(pageSaid()).toBe('')
})

test.each([
  ['pending', true],
  ['failed', false],
])(
  '[web-live-lesson/R5-S17] the old lesson is not re-read while the second session read is %s',
  async (_, pending) => {
    const again = gate(failing)
    const server = answersServer()
    vi.useFakeTimers()
    backend({
      [SESSION]: inTurn(
        () => Response.json(session()),
        pending ? again.route : failing,
        () => Response.json(session()),
      ),
      [ANSWERS]: server.route,
    })
    open()
    await tick()
    await emit('state', {
      sessionId: 's2',
      presence: { teacherConnected: true },
    })
    await updated()
    await focusWindow()
    await tick(5_000)
    expect(reads()).toBe(1)

    if (pending) await again.release()
    // The same session after all: what was left is read.
    fireEvent.click(screen.getByRole('button', retryName))
    await tick()
    await reread()
    expect(reads()).toBe(2)
  },
)

test.each([
  ['a send', en.studentLesson.send],
  ['a reload', en.studentLesson.reload],
])(
  '[web-live-lesson/R5-S17] %s answered 404 beside the session error does not end the page',
  async (_, press_) => {
    vi.useFakeTimers()
    const reload = press_ === en.studentLesson.reload
    backend({
      [SESSION]: inTurn(() => Response.json(session()), failing),
      [LESSON]: inTurn(firstLesson, lessonGone),
      [PUT]: reload ? refused : lessonGone,
    })
    open()
    await tick()
    type('Мой день', 'Я читал')
    if (reload) {
      press('Мой день', en.studentLesson.send)
      await tick()
    }
    await emit('state', {
      sessionId: 's2',
      presence: { teacherConnected: true },
    })
    await tick()

    press('Мой день', press_)
    await tick()

    expect(calls(LESSON)).toHaveLength(2)
    expect(noticeText()).toBe('')
    expect(screen.getByText(en.live.loadFailed)).not.toBeNull()
    expect(value('Мой день')).toBe('Я читал')
    expect(disabled('Мой день')).toBe(false)
    expect(stream().readyState).not.toBe(FakeEventSource.CLOSED)
    if (!reload) {
      expect(screen.getByText(en.studentLesson.sendFailed)).not.toBeNull()
    }
  },
)

test('[web-live-lesson/R6-S19] no read is sent after the page is left', async () => {
  const pending = gate(() => Response.json([]))
  await settled({
    [ANSWERS]: inTurn(
      () => Response.json([]),
      () => Response.json([]),
      pending.route,
      () => Response.json([]),
    ),
  })
  await updated()
  await reread()
  // A trigger during the read asks for one more.
  await updated()
  await reread()
  expect(reads()).toBe(3)

  cleanup()
  await pending.release()
  await tick(5_000)

  expect(reads()).toBe(3)
})

test('[web-live-lesson/R6-S24] a field that a send disabled keeps its focus at a re-read', async () => {
  const put = gate(accepted)
  await settled({ [PUT]: put.route })
  type('Мой день', 'Я читал')
  const focused = field('Мой день')
  focused.focus()
  fireEvent.submit(focused.closest('form')!)
  await tick()
  expect(focused.matches(':disabled')).toBe(true)
  expect(document.activeElement).toBe(focused)

  await updated()
  await reread()

  expect(reads()).toBe(3)
  expect(document.activeElement).toBe(focused)
})

test('[web-item-test/R7-S12] an unchecked item on the live page reads "Send" and, while held, "Sending…"', async () => {
  const put = gate(() =>
    Response.json({
      result: 'unchecked',
      submittedAt: '2026-03-02T09:05:00Z',
      locked: false,
    }),
  )
  await running({
    [LESSON]: lesson('l1', 'Прошедшее время', [
      {
        id: 'i1',
        type: 'test',
        title: 'Выбор',
        content: {
          unchecked: true,
          questions: [
            {
              text: 'Что выбрать?',
              multiple: false,
              options: [{ text: 'чай' }, { text: 'кофе' }],
            },
          ],
        },
      },
      freeText('i2', 'Мой вечер'),
    ]),
    [`${LESSON}/items/i1/answer`]: put.route,
  })
  await bodiesRead(ANSWERS, 2)
  const button = within(item('Выбор')).getByRole('button', {
    name: en.studentLesson.send,
  })

  fireEvent.click(button)

  await waitFor(() => expect(button.getAttribute('aria-busy')).toBe('true'))
  expect((button as HTMLButtonElement).disabled).toBe(true)
  expect(
    within(item('Выбор')).getByRole('button', {
      name: en.studentLesson.sending,
    }),
  ).toBe(button)
  await put.release()
})

// The line of the stored result of an item, and what its own live region says.
const resultText = (title: string) =>
  item(title).querySelector(`.${frameStyles.resultLine}`)?.textContent
const itemSaid = (title: string) =>
  within(item(title))
    .queryAllByRole('status')
    .map((region) => region.textContent)
const itemRetry = (title: string) =>
  within(item(title)).queryByRole('button', retryName)
const SENT_AT = '2026-03-02T09:10:00Z'
const sentEntry = (changes: Record<string, unknown> = {}) =>
  stored({ submittedAt: SENT_AT, ...changes })
const reviewed = () =>
  sentEntry({ result: 'correct', checkedAt: '2026-03-02T09:11:00Z' })
const endLesson = () =>
  emit('ended', { sessionId: 's1', endedAt: '2026-03-02T10:00:00Z' })
const unsentNotice = () => `${en.live.ended} ${en.live.unsent}`

// What a page shows of `i1` once its sent text was reset by the teacher.
function expectResetText() {
  expect(resultText('Мой день')).toBeUndefined()
  expect(restartButton()).toBeNull()
  expect(notLoaded()).toBeNull()
  expect(itemRetry('Мой день')).toBeNull()
  expect(value('Мой день')).toBe('Я читал книгу')
}

// "Send" of `i1` whose own read is held, the server holding `body` for it.
async function sendWithHeldRead(
  server: ReturnType<typeof answersServer>,
  read: { route: Handler },
) {
  server.failure = read.route
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()
  server.failure = undefined
}

test("[web-live-lesson/R6-S25] the item's own read fails after a newer re-read", async () => {
  const own = gate(failing)
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendWithHeldRead(server, own)
  server.entries = [reviewed()]
  await updated()
  await reread()

  await own.release()
  await tick()

  expect(resultText('Мой день')).toContain(en.studentLesson.result.correct)
  expect(
    within(item('Мой день')).queryByText(en.studentLesson.result.unchecked),
  ).toBeNull()
  expect(notLoaded()).toBeNull()
  expect(itemRetry('Мой день')).toBeNull()
  expect(pageSaid()).toBe(en.live.reviewed)
  expect(times(en.live.reviewed)).toBe(1)
})

test('[web-live-lesson/R6-S26] a re-read brings the sent answer before the send answers', async () => {
  const put = gate(accepted)
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: put.route })
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()
  server.entries = [reviewed()]
  await updated()
  await reread()
  server.failure = failing

  await put.release()
  await tick()

  expect(resultText('Мой день')).toContain(en.studentLesson.result.correct)
  expect(
    within(item('Мой день')).queryByText(en.studentLesson.result.unchecked),
  ).toBeNull()
  expect(notLoaded()).toBeNull()
  expect(itemRetry('Мой день')).toBeNull()
  expect(itemSaid('Мой день')).toContain(en.studentLesson.result.correct)
})

test.each(['answers', 'fails'])(
  "[web-live-lesson/R6-S27] a reset between two re-reads while the item's own read, which then %s, runs",
  async (outcome) => {
    const entry = sentEntry()
    const own = outcome === 'fails' ? gate(failing) : slowRead([entry])
    const server = answersServer()
    await settled({ [ANSWERS]: server.route, [PUT]: accepted })
    await sendWithHeldRead(server, own)
    server.entries = [entry]
    await updated()
    await reread()
    server.entries = []
    await updated()
    await reread()
    const count = reads()

    await own.release()
    await tick()

    expectResetText()
    expect(pageSaid()).toBe(restartDone)
    expect(times(restartDone)).toBe(1)
    await reread()
    // The refused read is made again; a failed one is not.
    expect(reads()).toBe(count + (outcome === 'answers' ? 1 : 0))
    await endLesson()
    expect(noticeText()).toBe(unsentNotice())
  },
)

test("[web-live-lesson/R6-S28] the item's own read is the first to see a reset", async () => {
  // given a `PUT` 200 and a server that holds nothing when the own read is made
  await settled({ [PUT]: accepted })
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()

  await endLesson()

  expectResetText()
  expect(noticeText()).toBe(unsentNotice())
})

test('[web-live-lesson/R6-S28] the next re-read announces a reset the own read saw first', async () => {
  await settled({ [PUT]: accepted })
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()

  await updated()
  await reread()

  expect(pageSaid()).toBe(restartDone)
  expect(times(restartDone)).toBe(1)
})

const mediaLesson = (type: string, content: unknown) =>
  lesson('l1', 'Прошедшее время', [
    { id: 'i1', type, title: 'Мой день', content },
    freeText('i2', 'Мой вечер'),
  ])
const photoLesson = mediaLesson('photo-answer', {
  prompt: 'Снимите.',
  maxPhotos: 3,
})
const voiceLesson = mediaLesson('voice-recording', {
  prompt: 'Скажите.',
  timeLimitSeconds: 60,
})
const photosIn = (title: string) =>
  within(item(title)).queryAllByRole('button', { name: /^Remove photo/ })
const recordButton = (title: string) =>
  within(item(title)).queryByRole('button', { name: 'Record' })

test.each([
  ['photo', photoLesson, attachPhoto],
  ['recording', voiceLesson, attachRecording],
])(
  "[web-live-lesson/R6-S28] a reset seen by the item's own read leaves the %s field empty",
  async (kind, route, attach) => {
    fakeMedia()
    await settled({ [LESSON]: route, [PUT]: accepted })
    await attach(item('Мой день'))
    if (kind === 'photo') expect(photosIn('Мой день')).toHaveLength(1)
    else expect(recordButton('Мой день')).toBeNull()

    press('Мой день', en.studentLesson.send)
    await tick()

    expect(calls(PUT)).toHaveLength(1)
    expect(resultText('Мой день')).toBeUndefined()
    if (kind === 'photo') expect(photosIn('Мой день')).toHaveLength(0)
    else expect(recordButton('Мой день')).not.toBeNull()
  },
)

test('[web-live-lesson/R6-S28] a reset first seen by "Try again" shows the same', async () => {
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendUnread(server)

  press('Мой день', en.ui.tryAgain)
  await tick()
  await endLesson()

  expectResetText()
  expect(noticeText()).toBe(unsentNotice())
})

// The reads of the lesson and the answers that a "Reload" of `i2` then makes.
async function offerReloadOfSecond(routes: Record<string, Handler>) {
  await settled({
    [`${LESSON}/items/i2/answer`]: refused,
    ...routes,
  })
  type('Мой вечер', 'Вечером я')
  press('Мой вечер', en.studentLesson.send)
  await tick()
}

test('[web-live-lesson/R6-S29] a slow read of one item after a "Reload" of another', async () => {
  const own = slowRead([sentEntry()])
  const server = answersServer()
  await offerReloadOfSecond({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendWithHeldRead(server, own)
  server.entries = [
    { ...reviewed(), comment: 'Хорошо', commentedAt: '2026-03-02T09:11:00Z' },
  ]
  press('Мой вечер', en.studentLesson.reload)
  await tick()
  const count = reads()

  await own.release()
  await tick()

  expect(resultText('Мой день')).toContain(en.studentLesson.result.correct)
  expect(within(item('Мой день')).getByText('Хорошо')).not.toBeNull()
  expect(
    within(item('Мой день')).queryByText(en.studentLesson.result.unchecked),
  ).toBeNull()
  await reread()
  expect(reads()).toBe(count + 1)
})

test("[web-live-lesson/R6-S30] a load sent before the student's own removal", async () => {
  const load = gate(() => Response.json([stored()]))
  const server = answersServer(stored())
  await offerReloadOfSecond({
    [ANSWERS]: server.route,
    [PUT]: noContent,
  })
  server.failure = load.route
  press('Мой вечер', en.studentLesson.reload)
  await tick()
  server.failure = undefined
  server.entries = []
  fireEvent.click(restartButton()!)
  confirm(screen.getByRole('dialog'))
  await tick()
  await updated()

  await load.release()
  await reread()
  await reread()

  expect(resultText('Мой день')).toBeUndefined()
  expect(restartButton()).toBeNull()
  expect(value('Мой день')).toBe('')
  expect(pageSaid()).toBe('')
})

// What the page shows of `i1` once another device saved "dog" over what this page knew.
function expectOtherAnswer() {
  expect(resultText('Мой день')).toContain(en.studentLesson.result.unchecked)
  expect(
    within(item('Мой день')).queryByText(en.studentLesson.previousResult),
  ).not.toBeNull()
}
const otherDevice = () =>
  stored({ answer: 'dog', submittedAt: '2026-03-02T09:20:00Z' })

test.each([
  ['a stored', 'cat', [stored({ answer: 'cat' })], unsentNotice()],
  ['no', '', [], en.live.ended],
])(
  '[web-live-lesson/R6-S31] An answer changed on another device, over %s answer',
  async (_, held, entries, notice) => {
    const server = answersServer(...entries)
    await settled({ [ANSWERS]: server.route })
    expect(value('Мой день')).toBe(held)
    const untouched = field('Мой день')

    server.entries = [otherDevice()]
    await updated()
    await reread()

    expect(field('Мой день')).toBe(untouched)
    expect(value('Мой день')).toBe(held)
    expectOtherAnswer()
    expect(pageSaid()).toBe('')
    await endLesson()
    expect(noticeText()).toBe(notice)
  },
)

test('[web-live-lesson/R6-S31] An answer changed on another device before the 200 of a later press', async () => {
  const put = gate(accepted)
  const server = answersServer(stored({ answer: 'cat' }))
  await settled({ [ANSWERS]: server.route, [PUT]: put.route })
  press('Мой день', en.studentLesson.send)
  await tick()
  server.entries = [otherDevice()]
  await updated()
  await reread()
  server.failure = failing

  await put.release()
  await tick()

  expectOtherAnswer()
  expect(value('Мой день')).toBe('cat')
  expect(notLoaded()).toBeNull()
  expect(itemSaid('Мой день').join('')).toBe('')
  await endLesson()
  expect(noticeText()).toBe(unsentNotice())
})

const PHOTO_A = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71'
const PHOTO_B = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f72'
const PHOTO_C = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f73'
const photos = (...mediaIds: string[]) => stored({ answer: { mediaIds } })
const later = (entry: ReturnType<typeof stored>) => ({
  ...entry,
  submittedAt: '2026-03-02T09:20:00Z',
})

test('[web-live-lesson/R6-S32] A photo replaced on another device', async () => {
  fakeMedia()
  const server = answersServer(photos(PHOTO_A, PHOTO_B))
  await settled({ [LESSON]: photoLesson, [ANSWERS]: server.route })
  expect(photosIn('Мой день')).toHaveLength(2)

  server.entries = [later(photos(PHOTO_A, PHOTO_C))]
  await updated()
  await reread()

  // A stays, B is gone and C is not added.
  expect(photosIn('Мой день')).toHaveLength(1)
  await endLesson()
  expect(noticeText()).toBe(unsentNotice())
})

test('[web-live-lesson/R6-S32] A recording replaced on another device', async () => {
  fakeMedia()
  const recording = (mediaId: string) => stored({ answer: { mediaId } })
  const server = answersServer(recording(PHOTO_A))
  await settled({ [LESSON]: voiceLesson, [ANSWERS]: server.route })

  server.entries = [later(recording(PHOTO_B))]
  await updated()
  await reread()

  expect(recordButton('Мой день')).not.toBeNull()
  expect(
    within(item('Мой день')).queryByText(en.items.voiceRecording.view.replaces),
  ).not.toBeNull()
  // Nothing was chosen here: the emptied field cannot store over the other recording.
  press('Мой день', en.studentLesson.send)
  await tick()
  expect(calls(PUT)).toHaveLength(0)
  await endLesson()
  expect(noticeText()).toBe(unsentNotice())
})

test('a photo that the replaced answer still holds is what the next "Send" stores', async () => {
  fakeMedia()
  const server = answersServer(photos(PHOTO_A, PHOTO_B))
  await settled({
    [LESSON]: photoLesson,
    [ANSWERS]: server.route,
    [PUT]: accepted,
  })
  server.entries = [later(photos(PHOTO_A, PHOTO_C))]
  await updated()
  await reread()

  press('Мой день', en.studentLesson.send)
  await tick()

  expect(JSON.parse(calls(PUT)[0][1]?.body as string)).toEqual({
    mediaIds: [PHOTO_A],
  })
})

const gapLesson = mediaLesson('gap-fill', {
  segments: [{ type: 'text', text: 'I have a ' }, { type: 'gap' }],
})

test.each(['fails', 'answers with no entry'])(
  '[web-live-lesson/R6-S33] An all-blank send stores nothing, when the own read %s',
  async (outcome) => {
    const server = answersServer()
    const nothing = () =>
      Response.json({
        result: null,
        units: [],
        submittedAt: null,
        locked: false,
      })
    await settled({
      [LESSON]: gapLesson,
      [ANSWERS]: server.route,
      [PUT]: nothing,
    })
    if (outcome === 'fails') server.failure = failing
    press('Мой день', en.studentLesson.check)
    await tick()
    expect(calls(PUT)).toHaveLength(1)
    server.failure = undefined

    await updated()
    await reread()

    expect(resultText('Мой день')).toBeUndefined()
    expect(notLoaded()).toBeNull()
    expect(times(restartDone)).toBe(0)
  },
)

test('[web-live-lesson/R6-S35] a review is announced after a re-read that was refused', async () => {
  const put = gate(accepted)
  const held = slowRead([reviewed()])
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: put.route })
  type('Мой вечер', 'Вечером я')
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await tick()
  server.failure = held.route
  await updated()
  await reread()
  server.failure = failing
  await put.release()
  await tick()
  server.failure = undefined
  server.entries = [reviewed()]
  const typed = field('Мой вечер')
  const count = reads()

  await held.release()
  await tick()

  expect(
    within(item('Мой день')).queryByText(en.studentLesson.result.unchecked),
  ).not.toBeNull()
  expect(times(en.live.reviewed)).toBe(0)
  // A refused item remounts nothing: what is typed elsewhere stays in its field.
  expect(field('Мой вечер')).toBe(typed)
  expect(value('Мой вечер')).toBe('Вечером я')
  await reread()
  expect(reads()).toBe(count + 1)
  expect(resultText('Мой день')).toContain(en.studentLesson.result.correct)
  expect(pageSaid()).toBe(en.live.reviewed)
  expect(times(en.live.reviewed)).toBe(1)
})

test('[web-live-lesson/R6-S11] a re-read sent before the own read and applied while it ran leaves the own read taken', async () => {
  const page = slowRead([sentEntry()])
  const own = slowRead([reviewed()])
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendUnread(server)
  server.failure = page.route
  await updated()
  await reread()
  server.failure = own.route
  press('Мой день', en.ui.tryAgain)
  server.failure = undefined

  await page.release()
  await tick()
  await own.release()
  await tick()

  expect(resultText('Мой день')).toContain(en.studentLesson.result.correct)
})

test('[web-live-lesson/R6-S11] a re-read sent after the own read, answering after it, is applied', async () => {
  const own = slowRead([sentEntry()])
  const page = slowRead([reviewed()])
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendWithHeldRead(server, own)
  server.failure = page.route
  await updated()
  await reread()

  await own.release()
  await tick()
  await page.release()
  await tick()

  expect(resultText('Мой день')).toContain(en.studentLesson.result.correct)
  expect(pageSaid()).toBe(en.live.reviewed)
})

test('[web-live-lesson/R6-S14] a reset keeps a newer photo that was not sent', async () => {
  fakeMedia()
  const earlier = '0b8c0f43-6a56-4a39-9d0e-2a3c4d5e6f71'
  const server = answersServer(stored({ answer: { mediaIds: [earlier] } }))
  await settled({ [LESSON]: photoLesson, [ANSWERS]: server.route })
  await attachPhoto(item('Мой день'))
  expect(photosIn('Мой день')).toHaveLength(2)

  server.entries = []
  await updated()
  await reread()
  await endLesson()

  // The deleted file left; the newer photo stays and counts as not sent.
  expect(photosIn('Мой день')).toHaveLength(1)
  expect(noticeText()).toBe(unsentNotice())
})

test('[web-live-lesson/R6-S14] a reset keeps a newer recording that was not sent', async () => {
  fakeMedia()
  const server = answersServer(stored({ answer: { mediaId: PHOTO_A } }))
  await settled({ [LESSON]: voiceLesson, [ANSWERS]: server.route })
  await attachRecording(item('Мой день'))

  server.entries = []
  await updated()
  await reread()

  // The stored recording is gone, the new take stays and counts as not sent.
  expect(resultText('Мой день')).toBeUndefined()
  expect(restartButton()).toBeNull()
  expect(recordButton('Мой день')).toBeNull()
  await endLesson()
  expect(noticeText()).toBe(unsentNotice())
})

test('[web-live-lesson/R6-S15] a removal that answers after a "Reload" remounted its item is not announced', async () => {
  const del = gate(noContent)
  const server = answersServer(stored())
  await offerReloadOfSecond({ [ANSWERS]: server.route, [PUT]: del.route })
  fireEvent.click(restartButton()!)
  press('Мой вечер', en.studentLesson.reload)
  confirm(screen.getByRole('dialog'))
  await tick()
  await del.release()
  await tick()
  server.entries = []

  await updated()
  await reread()

  expect(restartButton()).toBeNull()
  expect(pageSaid()).toBe('')
})

test('[web-live-lesson/R6-S24] a reset after a removal no frame saw and a new send still sends focus to the h1', async () => {
  const del = gate(noContent)
  const server = answersServer(stored())
  await offerReloadOfSecond({
    [ANSWERS]: server.route,
    [PUT]: inTurn(del.route, accepted),
  })
  fireEvent.click(restartButton()!)
  press('Мой вечер', en.studentLesson.reload)
  confirm(screen.getByRole('dialog'))
  await tick()
  server.entries = []
  await del.release()
  await tick()
  expect(restartButton()).toBeNull()

  type('Мой день', 'Я читал')
  server.entries = [stored({ submittedAt: '2026-03-02T09:10:00Z' })]
  press('Мой день', en.studentLesson.send)
  await tick()
  restartButton()!.focus()
  expect(document.activeElement).toBe(restartButton())

  server.entries = []
  await updated()
  await reread()

  expect(restartButton()).toBeNull()
  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R6-S35] a refused item says nothing about a reset its own read saw', async () => {
  const page = slowRead([sentEntry()])
  const server = answersServer()
  await settled({ [ANSWERS]: server.route, [PUT]: accepted })
  await sendUnread(server)
  server.failure = page.route
  await updated()
  await reread()
  server.failure = undefined
  press('Мой день', en.ui.tryAgain)
  await tick()

  await page.release()
  await tick()

  expect(pageSaid()).toBe('')
  await reread()
  expect(pageSaid()).toBe(restartDone)
})

// "dog" is sent in `i1` over the stored "cat" with the `PUT` held, and "Reload" of `i2`
// remounts both items.
async function reloadedDuringSend(answer: () => Response) {
  const put = gate(answer)
  const server = answersServer(stored({ answer: 'cat' }))
  await running({
    [ANSWERS]: server.route,
    [PUT]: put.route,
    [`${LESSON}/items/i2/answer`]: refused,
  })
  await bodiesRead(ANSWERS, 2)
  type('Мой вечер', 'Вечером я')
  press('Мой вечер', en.studentLesson.send)
  const reload = await within(item('Мой вечер')).findByRole('button', {
    name: en.studentLesson.reload,
  })
  type('Мой день', 'dog')
  press('Мой день', en.studentLesson.send)
  const before = field('Мой день')

  await act(async () => void fireEvent.click(reload))
  await waitFor(() => expect(field('Мой день')).not.toBe(before))
  await act(async () => {})

  expect(value('Мой день')).toBe('dog')
  expect(disabled('Мой день')).toBe(true)
  const busy = within(item('Мой день')).getByRole('button', {
    name: en.studentLesson.sending,
  })
  expect(busy.matches(':disabled')).toBe(true)
  await act(
    async () => void fireEvent.submit(field('Мой день').closest('form')!),
  )
  expect(calls(PUT)).toHaveLength(1)
  return { put, server }
}

test('[web-live-lesson/R6-S34] A "Reload" while a send is pending', async () => {
  const { put, server } = await reloadedDuringSend(accepted)
  server.entries = [sentEntry({ answer: 'dog' })]

  await act(async () => put.release())

  await waitFor(() => expect(disabled('Мой день')).toBe(false))
  expect(value('Мой день')).toBe('dog')
  expect(resultText('Мой день')).toContain(en.studentLesson.result.unchecked)
  expect(
    within(item('Мой день')).queryByText(en.studentLesson.previousResult),
  ).toBeNull()
  expect(itemSaid('Мой день')).toContain(en.studentLesson.result.unchecked)
  expect(document.activeElement).toBe(h1())
})

test('[web-live-lesson/R6-S34] A "Reload" while a send that then fails is pending', async () => {
  const { put } = await reloadedDuringSend(failing)

  await act(async () => put.release())

  await within(item('Мой день')).findByText(en.studentLesson.sendFailed)
  expect(value('Мой день')).toBe('dog')
  expect(
    within(item('Мой день'))
      .getByRole('button', { name: en.studentLesson.send })
      .matches(':disabled'),
  ).toBe(false)
  expect(document.activeElement).toBe(h1())
  await end()
  expect(noticeText()).toBe(unsentNotice())
})

// A failed answers read keeps the live page's frames, so the frame shows the failure itself.
test('a send that fails after a "Reload" that failed says so once, and the next load shows neither the failure nor the text', async () => {
  const put = gate(failing)
  const server = answersServer()
  await running({
    [ANSWERS]: server.route,
    [PUT]: put.route,
    [`${LESSON}/items/i2/answer`]: refused,
  })
  await bodiesRead(ANSWERS, 2)
  type('Мой вечер', 'Вечером я')
  press('Мой вечер', en.studentLesson.send)
  const reload = await within(item('Мой вечер')).findByRole('button', {
    name: en.studentLesson.reload,
  })
  type('Мой день', 'dog')
  press('Мой день', en.studentLesson.send)
  const typed = field('Мой день')
  server.failure = failing
  await act(async () => void fireEvent.click(reload))
  await screen.findByText(en.studentLesson.loadFailed)

  await act(async () => put.release())

  await within(item('Мой день')).findByText(en.studentLesson.sendFailed)
  expect(field('Мой день')).toBe(typed)
  expect(value('Мой день')).toBe('dog')
  expect(disabled('Мой день')).toBe(false)

  server.failure = undefined
  await act(
    async () => void fireEvent.click(screen.getByRole('button', retryName)),
  )
  await waitFor(() => expect(field('Мой день')).not.toBe(typed))
  await act(async () => {})

  expect(value('Мой день')).toBe('')
  expect(
    within(item('Мой день')).queryByText(en.studentLesson.sendFailed),
  ).toBeNull()
})

test.each([
  ['and "Reload" is pressed', true],
  ['without "Reload"', false],
])(
  '[web-live-lesson/R6-S36] A reset seen while a send is pending is not undone by its end, %s',
  async (_, pressReload) => {
    const own = slowRead([sentEntry()])
    const server = answersServer()
    await running({
      [ANSWERS]: server.route,
      [PUT]: accepted,
      [`${LESSON}/items/i2/answer`]: refused,
    })
    await bodiesRead(ANSWERS, 2)
    type('Мой вечер', 'Вечером я')
    press('Мой вечер', en.studentLesson.send)
    const reload = await within(item('Мой вечер')).findByRole('button', {
      name: en.studentLesson.reload,
    })
    // Nothing unsent in the other item: the notice at the end speaks of this one.
    type('Мой вечер', '')
    vi.useFakeTimers()
    await tick()
    await sendWithHeldRead(server, own)
    server.entries = []
    await updated()
    await reread()
    if (pressReload) {
      const before = field('Мой день')
      await act(async () => void fireEvent.click(reload))
      await tick()
      expect(field('Мой день')).not.toBe(before)
    }

    await own.release()
    await tick()

    expect(disabled('Мой день')).toBe(false)
    expectResetText()
    await endLesson()
    expect(noticeText()).toBe(unsentNotice())
  },
)
