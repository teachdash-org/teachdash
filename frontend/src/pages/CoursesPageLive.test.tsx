import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import {
  MemoryRouter,
  type NavigateFunction,
  useLocation,
  useNavigate,
} from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import bannerStyles from '../ui/LiveSessionBanner.module.css'
import statusStyles from '../ui/StatusMessage.module.css'

const fetchMock = vi.fn()
let hidden = false

beforeEach(() => {
  vi.useFakeTimers()
  hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('TZ', 'Europe/Moscow')
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await setUiLanguage('en')
})

type Route = (signal?: AbortSignal) => Response | Promise<Response>

const CURRENT = 'teacher/live-sessions/current'
const STARTED = '2026-03-02T09:00:00Z'

const session = (id = 's1') => ({
  id,
  courseId: 'c1',
  lessonId: 'l1',
  startedAt: STARTED,
  endedAt: null,
  participants: [],
})
const running = () => Response.json(session())
const none = () => new Response(null, { status: 204 })

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

// An answer that arrives when the test releases it, or never. An aborted request rejects, as
// `fetch` does.
function pending(answer: () => Response) {
  let release: () => void = () => undefined
  const signals: AbortSignal[] = []
  const route: Route = (signal) =>
    new Promise<Response>((resolve, reject) => {
      release = () => resolve(answer())
      if (signal) {
        signals.push(signal)
        signal.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        )
      }
    })
  return {
    route,
    signals,
    release: async () => {
      release()
      await settle()
    },
  }
}

const user = (role: string) =>
  Response.json({
    id: '1',
    name: 'Tess Teacher',
    email: 't@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })

const course = {
  id: 'c1',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage: null,
  createdAt: '',
  updatedAt: '',
}

const courseList = () => Response.json({ items: [course], total: 1 })

// Every route answers its default unless the test replaces it. The answers of the read are
// taken from `reads` in turn; the last one stays.
function backend(reads: Route[] = [none], routes: Record<string, Route> = {}) {
  let next = 0
  const all: Record<string, Route> = {
    me: () => user('TEACHER'),
    languages: () => Response.json([{ code: 'en', content: true }]),
    'teacher/courses': courseList,
    'teacher/courses/c1': () => Response.json(course),
    [CURRENT]: (signal) => reads[Math.min(next++, reads.length - 1)](signal),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler(init?.signal ?? undefined) : problem(404, 'NOT_FOUND'),
    )
  })
}

const calls = (path: string) =>
  fetchMock.mock.calls.filter((call) => call[0] === `/api/${path}`)
const reads = () => calls(CURRENT).length

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const settle = () => pass(0)

let navigateTo: NavigateFunction

function Where() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    navigateTo = navigate
  }, [navigate])
  return <p data-testid="where">{location.pathname}</p>
}

async function open(path = '/teacher') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Where />
    </MemoryRouter>,
    { onCaughtError },
  )
  await settle()
}

async function go(path: string) {
  await act(async () => {
    await navigateTo(path)
  })
  await settle()
}

const where = () => screen.getByTestId('where').textContent
const wrapper = () =>
  document.querySelector<HTMLElement>(`.${bannerStyles.banner}`)!
// The banner's own status region, there with or without a message.
const region = () => wrapper().querySelector('[role="status"]')!
const link = () => screen.queryByRole('link', { name: en.live.toCurrent })
const title = () => screen.getByRole('heading', { level: 1 })
const addCourse = () => screen.getByRole('button', { name: en.courses.add })

const sentence = (language = 'en', zone = 'Europe/Moscow') =>
  new Intl.DateTimeFormat(language, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: zone,
  }).format(new Date(STARTED))
const shown = () =>
  `A live lesson has been running since ${sentence()}. Go to the live lesson`

async function focusWindow() {
  act(() => {
    window.dispatchEvent(new Event('focus'))
  })
  await settle()
}

async function setHidden(value: boolean) {
  hidden = value
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await settle()
}

test('[web-live-lesson/R15-S1] The start page reads the current session at once, and no other page does', async () => {
  // given a course list that does not answer
  const list = pending(courseList)
  backend([none], { 'teacher/courses': list.route })

  // when the teacher opens the start page
  await open()

  // then one read is sent, after the list's request
  expect(reads()).toBe(1)
  const paths = fetchMock.mock.calls.map(
    (call) => String(call[0]).split('?')[0],
  )
  expect(paths).toEqual(['/api/me', '/api/teacher/courses', `/api/${CURRENT}`])

  // and on the other pages no read is sent, however long they stay
  await list.release()
  for (const path of [
    '/teacher/courses/c1',
    '/teacher/courses/c1/lessons/l1',
    '/teacher/students',
    '/profile',
  ]) {
    fetchMock.mockClear()
    await go(path)
    await pass(30_000)
    await focusWindow()
    expect(where(), path).toBe(path)
    expect(reads(), path).toBe(0)
  }

  // and back on the start page it is sent again
  await go('/teacher')
  expect(reads()).toBe(1)
})

test('[web-live-lesson/R15-S2] A running live lesson shows when it started and links to it', async () => {
  // given
  backend([running])

  // when
  await open()

  // then a neutral banner between the header and the content holds the text and the link
  expect(region().textContent).toBe(shown())
  const box = region().firstElementChild!
  expect(box.classList.contains(statusStyles.neutral)).toBe(true)
  // the header before it, the content's own status region after it, then the table
  expect(wrapper().previousElementSibling!.contains(title())).toBe(true)
  const content = wrapper().nextElementSibling!
  expect(content.querySelector('[role="status"]')).not.toBeNull()
  expect(content.compareDocumentPosition(screen.getByRole('table'))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
  expect(link()!.getAttribute('href')).toBe('/teacher/live/s1')

  // and the link opens the live page
  fireEvent.click(link()!)
  await settle()
  expect(where()).toBe('/teacher/live/s1')
})

test('[web-live-lesson/R15-S3] With no live lesson there is no banner', async () => {
  // given
  backend([none])

  // when
  await open()

  // then the read was answered, and the region for the banner is empty
  expect(reads()).toBe(1)
  expect(screen.getByRole('table')).toBeTruthy()
  expect(region().childNodes).toHaveLength(0)
  expect(wrapper().textContent).toBe('')
  expect(link()).toBeNull()
})

test('[web-live-lesson/R15-S4] The banner goes when the lesson has ended', async () => {
  // given the banner is shown
  backend([running, none])
  await open()
  expect(link()).not.toBeNull()

  // when the next read answers 204
  await pass(15_000)

  // then
  expect(reads()).toBe(2)
  expect(link()).toBeNull()
  expect(region().childNodes).toHaveLength(0)
})

test('[web-live-lesson/R15-S4] A banner that goes with its link focused hands focus to the heading', async () => {
  // given focus on the banner's link
  backend([running, none])
  await open()
  act(() => link()!.focus())
  expect(document.activeElement).toBe(link())

  // when
  await pass(15_000)

  // then
  expect(link()).toBeNull()
  expect(document.activeElement).toBe(title())
})

test('[web-live-lesson/R15-S5] The next read is sent 15 seconds after an answer', async () => {
  // given a first read that answers after 5 seconds
  const first = pending(none)
  backend([first.route, none])
  await open()
  await pass(5_000)
  await first.release()

  // when not quite 15 seconds have passed since the answer
  await pass(14_999)

  // then
  expect(reads()).toBe(1)
  await pass(1)
  expect(reads()).toBe(2)
  await pass(15_000)
  expect(reads()).toBe(3)
})

test('[web-live-lesson/R15-S6] A hidden tab sends no read, and one at once when visible again', async () => {
  // given a read that is answered after the tab was hidden
  const second = pending(none)
  backend([none, second.route, none])
  await open()
  await pass(15_000)
  expect(reads()).toBe(2)
  await setHidden(true)
  await second.release()

  // when more than 15 seconds pass, with a focus of the window
  await pass(60_000)
  await focusWindow()

  // then
  expect(reads()).toBe(2)

  // and the visible tab reads at once
  await setHidden(false)
  expect(reads()).toBe(3)
})

test('[web-live-lesson/R15-S6] A tab hidden between two reads sends none', async () => {
  // given an answered read
  backend([none])
  await open()

  // when
  await setHidden(true)
  await pass(60_000)

  // then
  expect(reads()).toBe(1)
  await setHidden(false)
  expect(reads()).toBe(2)
})

test('[web-live-lesson/R15-S6] A page opened in a hidden tab reads when the tab becomes visible', async () => {
  // given
  hidden = true
  backend([none])
  await open()

  // when
  await pass(60_000)

  // then the list was loaded, and no read was sent
  expect(screen.getByRole('table')).toBeTruthy()
  expect(reads()).toBe(0)
  await setHidden(false)
  expect(reads()).toBe(1)
})

test('[web-live-lesson/R15-S7] The focused window reads at once and counts the 15 seconds anew', async () => {
  // given no read is pending, 10 seconds after an answer
  backend([none])
  await open()
  await pass(10_000)

  // when
  await focusWindow()

  // then
  expect(reads()).toBe(2)
  await pass(14_999)
  expect(reads()).toBe(2)
  await pass(1)
  expect(reads()).toBe(3)
})

test('[web-live-lesson/R15-S8] One read at a time', async () => {
  // given a pending read
  const first = pending(none)
  backend([first.route, none])
  await open()

  // when the window gets focus and the tab is reported visible
  await focusWindow()
  await setHidden(false)

  // then
  expect(reads()).toBe(1)

  // and with no read pending both events together send one
  await first.release()
  act(() => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await settle()
  expect(reads()).toBe(2)
})

const failures: [string, Route][] = [
  ['500', () => problem(500, 'INTERNAL_ERROR')],
  ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ['a body of another shape', () => Response.json({ id: 's1' })],
]

test.each(failures)(
  '[web-live-lesson/R15-S9] A read that ends in %s leaves a shown banner',
  async (_name, failure) => {
    // given the banner is shown
    backend([running, failure, none])
    await open()

    // when
    await pass(15_000)

    // then
    expect(reads()).toBe(2)
    expect(region().textContent).toBe(shown())
    expect(screen.queryByRole('alert')).toBeNull()

    // and the next read's answer is shown
    await pass(15_000)
    expect(reads()).toBe(3)
    expect(link()).toBeNull()
  },
)

test.each(failures)(
  '[web-live-lesson/R15-S9] A read that ends in %s shows nothing when nothing was shown',
  async (_name, failure) => {
    // given a first read that fails after the list has loaded
    const late: Route = async () => {
      await new Promise((resolve) => setTimeout(resolve, 1_000))
      return failure()
    }
    backend([late, running])

    // when
    await open()
    await pass(1_000)

    // then
    expect(reads()).toBe(1)
    expect(region().childNodes).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()

    // and the next read's answer is shown
    await pass(15_000)
    expect(region().textContent).toBe(shown())
  },
)

test('[web-live-lesson/R15-S10] An answer after the page is left changes nothing', async () => {
  // given a pending read
  const first = pending(running)
  backend([first.route, none])
  await open()

  // when the teacher leaves, the read answers and a minute passes
  await go('/teacher/courses/c1')
  await first.release()
  await pass(60_000)
  await focusWindow()

  // then
  expect(where()).toBe('/teacher/courses/c1')
  expect(link()).toBeNull()
  expect(reads()).toBe(1)

  // and the start page, opened again, reads
  await go('/teacher')
  expect(reads()).toBe(2)
})

test('[web-live-lesson/R15-S11] A read with no answer is aborted after 10 seconds', async () => {
  // given the banner is shown and the second read gets no answer
  const silent = pending(none)
  backend([running, silent.route, running])
  await open()
  await pass(15_000)
  expect(reads()).toBe(2)

  // when
  await pass(9_999)
  expect(silent.signals[0].aborted).toBe(false)
  await pass(1)

  // then it is aborted and the banner stays
  expect(silent.signals[0].aborted).toBe(true)
  expect(region().textContent).toBe(shown())
  expect(screen.queryByRole('alert')).toBeNull()

  // and the next read is sent 15 seconds later
  await pass(14_999)
  expect(reads()).toBe(2)
  await pass(1)
  expect(reads()).toBe(3)
})

test('[web-live-lesson/R15-S12] The banner moves no focus and is announced once', async () => {
  // given focus on "Add course", before the first answer
  const first = pending(running)
  backend([first.route, running, none])
  await open()
  const status = region()
  act(() => addCourse().focus())

  // when the banner appears
  await first.release()

  // then its text arrives in the region that was already there
  expect(status.isConnected).toBe(true)
  expect(status.textContent).toBe(shown())
  expect(document.activeElement).toBe(addCourse())

  // and a read with the same session changes nothing in that region
  // Kept by the callback: records it was given are gone from `takeRecords`.
  const records: MutationRecord[] = []
  const changes = new MutationObserver((list) => records.push(...list))
  changes.observe(status, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  })
  await pass(15_000)
  expect(reads()).toBe(2)
  expect([...records, ...changes.takeRecords()]).toEqual([])
  expect(status.isConnected).toBe(true)

  // and when the banner disappears focus stays
  await pass(15_000)
  expect(status.textContent).toBe('')
  expect(document.activeElement).toBe(addCourse())
  changes.disconnect()
})

test('[web-live-lesson/R15-S13] The banner reads in Russian', async () => {
  // given
  await setUiLanguage('ru')
  backend([running])

  // when
  await open()

  // then (in tests the space after a one-letter word is a plain one, vite.config.ts)
  expect(region().textContent).toBe(
    `Идёт онлайн-урок, начало: ${sentence('ru')}. Перейти к онлайн-уроку`,
  )
  expect(
    screen.getByRole('link', { name: 'Перейти к онлайн-уроку' }),
  ).toBeTruthy()
})

test('[web-live-lesson/R15-S14] A read answered 401 leads to sign-in', async () => {
  // given
  backend([() => problem(401, 'UNAUTHENTICATED')])

  // when
  await open()

  // then
  expect(reads()).toBe(1)
  expect(where()).toBe('/login')
})

test('[web-live-lesson/R15-S14] A read answered 403 checks the role', async () => {
  // given a person who is by now no teacher
  let role = 'TEACHER'
  backend(
    [
      () => {
        role = 'STUDENT'
        return problem(403, 'FORBIDDEN')
      },
    ],
    { me: () => user(role) },
  )

  // when
  await open()

  // then the current user was read again, and the teacher's page is left
  expect(calls('me')).toHaveLength(2)
  expect(where()).not.toBe('/teacher')
})
