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
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { FakeEventSource } from '../test-eventsource'
import { setWide } from '../test-viewport'
import lessonItemStyles from '../ui/LessonItem.module.css'
import liveHeadStyles from '../ui/LiveHead.module.css'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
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

type Handler = () => Response | Promise<Response>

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
  return () => handlers[Math.min(next++, handlers.length - 1)]()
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
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(handler ? handler() : problem(404))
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
  expect(calls(ANSWERS)).toHaveLength(1)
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

  expect(await screen.findByText(en.ui.loading)).not.toBeNull()
  expect(h1().textContent).toBe(en.live.title)

  await sessionRead.release()
  await waitFor(() => expect(calls(LESSON)).toHaveLength(1))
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
  expect(calls(`${LESSON2}/answers`)).toHaveLength(1)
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

  fireEvent.change(field('Мой день'), { target: { value: 'Я читал' } })
  fireEvent.click(
    within(item('Мой день')).getByRole('button', {
      name: en.studentLesson.send,
    }),
  )
  await put.release()

  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(2))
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
      [ANSWERS]: inTurn(() => Response.json([]), failing, lessonGone),
      [PUT]: accepted,
    },
    async () => {
      type('Мой день', 'Я читал')
      press('Мой день', en.studentLesson.send)
      await screen.findByText(en.studentLesson.resultLoadFailed)
      press('Мой день', en.ui.tryAgain)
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
  await running({
    [ANSWERS]: inTurn(() => Response.json([]), storedAnswers),
    [PUT]: put.route,
  })
  type('Мой день', 'Я читал книгу')
  press('Мой день', en.studentLesson.send)
  await end()
  expect(noticeText()).toBe(`${en.live.ended} ${en.live.unsent}`)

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
  fireEvent.click(retry)
  await waitFor(() => expect(calls(ANSWERS)).toHaveLength(3))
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
