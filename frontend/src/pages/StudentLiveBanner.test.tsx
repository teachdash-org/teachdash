import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useEffect, useRef } from 'react'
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
import ru from '../i18n/ru.json'
import { FakeEventSource } from '../test-eventsource'
import { setShortNarrow, setWide } from '../test-viewport'
import frameStyles from '../ui/AppFrame.module.css'
import { HomeworkBar } from '../ui/HomeworkBar'
import { PlayIcon } from '../ui/icons'
import { LiveSessionBottomBar } from '../ui/LiveSessionBanner'
import bannerStyles from '../ui/LiveSessionBanner.module.css'
import statusStyles from '../ui/StatusMessage.module.css'

// The real read, not the default of `test-setup.ts`.
vi.unmock('../api/liveSessions')

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()
let hidden = false
// jsdom has no scrollIntoView
Element.prototype.scrollIntoView = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  hidden = false
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Route = (signal?: AbortSignal) => Response | Promise<Response>

const READ = 'student/live-session'
const TITLE = 'Прошедшее время'
const invite = (title = TITLE) => `Your teacher started a lesson: ${title}`

const session = (changes: Record<string, unknown> = {}) => ({
  id: 's1',
  courseId: 'c1',
  lessonId: 'l1',
  lessonTitle: TITLE,
  teacherName: 'Анна Петрова',
  startedAt: '2026-03-02T09:00:00Z',
  ...changes,
})
const running = () => Response.json(session())
const none = () => new Response(null, { status: 204 })
// A request of the page's own that never answers.
const never = () => new Promise<Response>(() => {})

function problem(status: number, code = 'X') {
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

const user = (role: string, id = '1') =>
  Response.json({
    id,
    name: 'Sam Student',
    email: 's@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })

// The answers of the read are taken from `reads` in turn; the last one stays. A request that
// no route names never answers.
function backend(reads: Route[] = [none], routes: Record<string, Route> = {}) {
  let next = 0
  const all: Record<string, Route> = {
    me: () => user('STUDENT'),
    [READ]: (signal) => reads[Math.min(next++, reads.length - 1)](signal),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]] ?? never
    return Promise.resolve(handler(init?.signal ?? undefined))
  })
}

const calls = (path: string) =>
  fetchMock.mock.calls.filter((call) => call[0] === `/api/${path}`)
const reads = () => calls(READ).length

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

async function open(path = '/student') {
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

async function press(element: Element, init?: object) {
  fireEvent.click(element, init)
  await settle()
}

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

const where = () => screen.getByTestId('where').textContent
const bar = () => document.querySelector<HTMLElement>(`.${bannerStyles.bottom}`)
const region = () => bar()!.querySelector('[role="status"]')!
const joinLink = () => screen.queryByRole('link', { name: en.live.join })
const title = () => screen.getByRole('heading', { level: 1 })
const main = () => screen.getByRole('main')
const reserved = () => document.documentElement.style.scrollPaddingBottom
const barHeight = () =>
  document.documentElement.style.getPropertyValue('--live-bar-height')

function stubHeights(live: number, other = 0) {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.classList.contains(bannerStyles.bottom) ? live : other
    },
  )
}

test('[web-live-lesson/R4-S1] Every student page but the live page reads at once and shows the bar below its content', async () => {
  for (const path of [
    '/student',
    '/student/courses/c1',
    '/student/courses/c1/lessons/l1',
    '/student/homework',
    '/student/homework/h1',
    '/student/teachers',
    '/student/vocabulary',
    '/student/vocabulary/practice',
    '/profile',
    '/nowhere',
  ]) {
    // given a page whose own requests never answer
    fetchMock.mockClear()
    backend([running])

    // when the student opens it
    await open(path)

    // then the read is sent and the bar stands after the page's content
    expect(reads(), path).toBe(1)
    expect(bar()!.textContent, path).toContain(invite())
    expect(main().contains(bar()), path).toBe(false)
    expect(main().compareDocumentPosition(bar()!), path).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    cleanup()
  }
})

test('[web-live-lesson/R4-S2] A neutral status with the title, and a Join link with the play icon', async () => {
  // given
  backend([running])
  const icon = render(<PlayIcon />)
  const play = icon.container.innerHTML
  icon.unmount()

  // when
  await open()

  // then
  expect(region().textContent).toBe(invite())
  expect(
    region().firstElementChild!.classList.contains(statusStyles.neutral),
  ).toBe(true)
  expect(joinLink()!.getAttribute('href')).toBe('/student/live')
  expect(joinLink()!.innerHTML).toContain(play)
  // and no language on the title, no heading and no button
  expect(bar()!.querySelector('[lang]')).toBeNull()
  expect(within(bar()!).queryByRole('heading')).toBeNull()
  expect(within(bar()!).queryByRole('button')).toBeNull()
})

const onLivePage: [string, Route, string][] = [
  ['loading', never, en.ui.loading],
  ['the running lesson', running, TITLE],
  ['the ended lesson', running, en.live.ended],
  ['no live lesson', none, en.live.none],
  ['the load error', () => problem(500), en.live.loadFailed],
]

test.each(onLivePage)(
  '[web-live-lesson/R4-S3] On the live page with %s there is no bar and no read of its own',
  async (state, answer, text) => {
    // given
    backend([answer])
    await open('/student/live')
    if (state === 'the ended lesson') {
      act(() =>
        FakeEventSource.instances[0].emit('ended', {
          sessionId: 's1',
          endedAt: '2026-03-02T10:00:00Z',
        }),
      )
      await settle()
    }
    expect(main().textContent).toContain(text)

    // when 60 s, a focus and a return to the tab pass
    await pass(60_000)
    await focusWindow()
    await setHidden(true)
    await setHidden(false)

    // then the only read is the page's first one
    expect(reads()).toBe(1)
    expect(bar()).toBeNull()
  },
)

test('[web-live-lesson/R4-S4] No teacher, admin, visitor or public page reads or shows it', async () => {
  const cases: [string, Route][] = [
    ['/teacher', () => user('TEACHER')],
    ['/profile', () => user('TEACHER')],
    ['/admin', () => user('ADMIN')],
    ['/login', () => problem(401)],
    ['/nowhere', () => problem(401)],
    ['/join', () => user('STUDENT')],
    ['/verify-email', () => user('STUDENT')],
    ['/set-password', () => user('STUDENT')],
  ]
  for (const [path, me] of cases) {
    // given
    fetchMock.mockClear()
    backend([running], { me })

    // when
    await open(path)
    await pass(30_000)
    await focusWindow()

    // then the user was asked for, and nothing of the bar is there
    expect(calls('me').length, path).toBeGreaterThan(0)
    expect(reads(), path).toBe(0)
    expect(bar(), path).toBeNull()
    cleanup()
  }
})

test('[web-live-lesson/R4-S5] With no live lesson nothing is shown and nothing reserved', async () => {
  // given a bar that would be high if it reserved its height
  stubHeights(60)
  backend([none])

  // when
  await open()

  // then the read was answered
  expect(reads()).toBe(1)
  expect(region().childNodes).toHaveLength(0)
  expect(bar()!.textContent).toBe('')
  expect(joinLink()).toBeNull()
  expect(bar()!.classList.contains(bannerStyles.filled)).toBe(false)
  expect(document.querySelector('[data-bottom-bar]')).toBeNull()
  expect(barHeight()).toBe('')
  expect(reserved()).toBe('')
})

test('[web-live-lesson/R4-S6] The next read is sent 15 seconds after an answer', async () => {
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
})

test('[web-live-lesson/R4-S7] A hidden tab sends no read, and one at once when visible again', async () => {
  // given an answered read
  backend([none])
  await open()

  // when the tab is hidden for a minute
  await setHidden(true)
  await pass(60_000)
  await focusWindow()

  // then
  expect(reads()).toBe(1)
  await setHidden(false)
  expect(reads()).toBe(2)
})

test('[web-live-lesson/R4-S7] A page opened in a hidden tab reads when the tab becomes visible', async () => {
  // given
  hidden = true
  backend([running])

  // when
  await open()
  await pass(60_000)

  // then
  expect(calls('me')).toHaveLength(1)
  expect(reads()).toBe(0)
  await setHidden(false)
  expect(reads()).toBe(1)
})

test('[web-live-lesson/R4-S8] The focused window reads at once and counts the 15 seconds anew', async () => {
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

test('[web-live-lesson/R4-S9] One read at a time', async () => {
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

test('[web-live-lesson/R4-S10] A read with no answer is aborted after 10 seconds', async () => {
  // given the bar is shown and the second read gets no answer
  const silent = pending(none)
  backend([running, silent.route, running])
  await open()
  await pass(15_000)
  expect(reads()).toBe(2)

  // when
  await pass(9_999)
  expect(silent.signals[0].aborted).toBe(false)
  await pass(1)

  // then it is aborted and the bar stays
  expect(silent.signals[0].aborted).toBe(true)
  expect(region().textContent).toBe(invite())
  await pass(14_999)
  expect(reads()).toBe(2)
  await pass(1)
  expect(reads()).toBe(3)
})

const failures: [string, Route][] = [
  ['500', () => problem(500)],
  ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ['a body of another shape', () => Response.json({ id: 's1' })],
]

test.each(failures)(
  '[web-live-lesson/R4-S11] A read that ends in %s leaves a shown bar',
  async (_name, failure) => {
    // given
    backend([running, failure, none])
    await open()

    // when
    await pass(15_000)

    // then
    expect(reads()).toBe(2)
    expect(region().textContent).toBe(invite())
    expect(screen.queryByRole('alert')).toBeNull()
    await pass(15_000)
    expect(reads()).toBe(3)
    expect(joinLink()).toBeNull()
  },
)

test.each(failures)(
  '[web-live-lesson/R4-S11] A read that ends in %s shows nothing when nothing was shown',
  async (_name, failure) => {
    // given
    backend([failure, running])

    // when
    await open()

    // then
    expect(reads()).toBe(1)
    expect(region().childNodes).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
    await pass(15_000)
    expect(region().textContent).toBe(invite())
  },
)

test('[web-live-lesson/R4-S12] A read answered 401 leads to sign-in', async () => {
  // given
  backend([() => problem(401)])

  // when
  await open()

  // then
  expect(reads()).toBe(1)
  expect(where()).toBe('/login')
})

test('[web-live-lesson/R4-S12] A read answered 403 checks the role', async () => {
  // given a person who is by now no student
  let role = 'STUDENT'
  backend(
    [
      () => {
        role = 'TEACHER'
        return problem(403, 'FORBIDDEN')
      },
    ],
    { me: () => user(role) },
  )

  // when
  await open()

  // then the current user was read again, and the student's page is left
  expect(calls('me')).toHaveLength(2)
  expect(where()).toBe('/teacher')
  expect(bar()).toBeNull()
})

test('[web-live-lesson/R4-S13] The bar that goes reserves nothing', async () => {
  // given the bar is shown, 60px high
  stubHeights(60)
  backend([running, none])
  await open()
  expect(barHeight()).toBe('60px')
  expect(reserved()).toBe('calc(60px + var(--tabbar-occupied-height))')

  // when the next read answers 204
  await pass(15_000)

  // then
  expect(joinLink()).toBeNull()
  expect(barHeight()).toBe('')
  expect(reserved()).toBe('')
  expect(document.querySelector('[data-bottom-bar]')).toBeNull()
})

test.each(['the h1', 'main'])(
  '[web-live-lesson/R4-S13] A bar that goes with Join focused hands focus to %s without a scroll',
  async (target) => {
    // given focus on "Join", and in the second run a page with no h1
    backend([running, none])
    await open()
    if (target === 'main') title().remove()
    const goal = target === 'main' ? main() : title()
    const focus = vi.spyOn(goal, 'focus')
    act(() => joinLink()!.focus())
    expect(document.activeElement).toBe(joinLink())

    // when
    await pass(15_000)

    // then
    expect(joinLink()).toBeNull()
    expect(document.activeElement).toBe(goal)
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]])
  },
)

test('[web-live-lesson/R4-S14] The bar takes no focus', async () => {
  // given focus on a control of the page
  const first = pending(running)
  backend([first.route, none])
  await open()
  const control = screen.getByRole('button', { name: en.header.profile })
  act(() => control.focus())

  // when the bar appears
  await first.release()
  expect(joinLink()).not.toBeNull()
  expect(document.activeElement).toBe(control)

  // and when it disappears
  await pass(15_000)
  expect(joinLink()).toBeNull()
  expect(document.activeElement).toBe(control)
})

test('[web-live-lesson/R4-S15] Each session is announced once', async () => {
  // given the status region is in the page before the answer
  const first = pending(running)
  const s2 = () => Response.json(session({ id: 's2' }))
  const s3 = () =>
    Response.json(session({ id: 's3', lessonTitle: 'Будущее время' }))
  backend([first.route, running, s2, s3])
  await open()
  const status = region()
  expect(status.textContent).toBe('')
  await first.release()

  // then the text arrives in that region
  expect(status.isConnected).toBe(true)
  expect(status.textContent).toBe(invite())

  // and a read with the same session changes nothing in it
  // Kept by the callback: records it was given are gone from `takeRecords`.
  const records: MutationRecord[] = []
  const changes = new MutationObserver((list) => records.push(...list))
  const taken = () => [...records.splice(0), ...changes.takeRecords()]
  changes.observe(status, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  })
  await pass(15_000)
  expect(reads()).toBe(2)
  expect(taken()).toEqual([])

  // and another session with the same title is new content in the same region
  await pass(15_000)
  const added = taken().flatMap((r) => [...r.addedNodes])
  expect(added.map((node) => node.textContent)).toContain(invite())
  expect(region()).toBe(status)

  // and one with another title says it
  await pass(15_000)
  expect(region()).toBe(status)
  expect(status.textContent).toBe(invite('Будущее время'))
  changes.disconnect()
})

test('[web-live-lesson/R4-S16] A page change and the 64rem switch keep the bar', async () => {
  // given the bar on Home, 5 seconds after the answer
  backend([running])
  await open()
  await pass(5_000)
  const shown = bar()!
  const text = region().firstElementChild!.querySelector('span')!

  // when the student goes to the homework list and the window changes both ways
  await go('/student/homework')
  act(() => setWide(true))
  await settle()
  expect(bar()).toBe(shown)
  act(() => setWide(false))
  await settle()

  // then
  expect(where()).toBe('/student/homework')
  expect(bar()).toBe(shown)
  expect(text.isConnected).toBe(true)
  expect(region().textContent).toBe(invite())
  expect(reads()).toBe(1)
  await pass(9_999)
  expect(reads()).toBe(1)
  await pass(1)
  expect(reads()).toBe(2)
})

test('[web-live-lesson/R4-S17] Leaving the live page reads at once and announces again', async () => {
  // given the student on the live page of a running lesson
  const next = pending(running)
  backend([running, next.route])
  await open('/student/live')
  await pass(20_000)
  expect(reads()).toBe(1)

  // when the student goes to Home
  await go('/student')

  // then one read is sent, and the text arrives in a region that was empty
  expect(reads()).toBe(2)
  const status = region()
  expect(status.textContent).toBe('')
  await next.release()
  expect(region()).toBe(status)
  expect(status.textContent).toBe(invite())
})

test('[web-live-lesson/R4-S18] After a sign-out another student never sees the bar of the first', async () => {
  // given the bar of student A
  let signedIn = '1'
  const second = pending(none)
  backend([running, second.route], {
    me: () => (signedIn ? user('STUDENT', signedIn) : problem(401)),
    'auth/logout': () => {
      signedIn = ''
      return none()
    },
    'auth/login': () => {
      signedIn = '2'
      return user('STUDENT', '2')
    },
  })
  await open()
  expect(joinLink()).not.toBeNull()

  // when A logs out and B logs in
  await press(screen.getByRole('button', { name: en.header.profile }))
  await press(screen.getByRole('menuitem', { name: en.header.logout }))
  expect(where()).toBe('/login')
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: 'b@example.com' },
  })
  fireEvent.change(
    screen.getByLabelText(en.login.password, { selector: 'input' }),
    { target: { value: 'password123' } },
  )
  await press(screen.getByRole('button', { name: en.login.submit }))

  // then B's read is sent at once, and nothing of A is shown before its answer
  expect(where()).toBe('/student')
  expect(reads()).toBe(2)
  expect(document.body.textContent).not.toContain(TITLE)
  expect(joinLink()).toBeNull()

  // and B's answer alone decides
  await second.release()
  expect(document.body.textContent).not.toContain(TITLE)
  expect(joinLink()).toBeNull()
})

test('[web-live-lesson/R4-S18] Another user in the same open frame starts from nothing', async () => {
  // given the bar of student A, and an answer that brings another user into the frame (no
  // real flow does this without leaving the frame: a profile save stands in for it)
  const second = pending(none)
  backend([running, second.route], {
    me: () => user('STUDENT', '1'),
    languages: () => Response.json([{ code: 'en', content: false }]),
  })
  const answer = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === 'PATCH'
      ? Promise.resolve(user('STUDENT', '2'))
      : answer(url, init),
  )
  await open('/profile')
  expect(joinLink()).not.toBeNull()

  // when
  await press(screen.getByRole('button', { name: en.profile.save }))

  // then
  expect(reads()).toBe(2)
  expect(document.body.textContent).not.toContain(TITLE)
  expect(joinLink()).toBeNull()
})

const lessonRoutes: Record<string, Route> = {
  languages: () => Response.json([{ code: 'en', content: false }]),
  'student/courses': () =>
    Response.json([
      {
        id: 'c1',
        title: 'Русский A2',
        instructionLanguage: 'en',
        targetLanguage: 'ru',
      },
    ]),
  'student/courses/c1/lessons/l1': () =>
    Response.json({
      id: 'l1',
      title: TITLE,
      parts: [
        {
          id: 'p1',
          title: 'Разминка',
          items: [
            {
              id: 'i1',
              type: 'free-text',
              title: 'Мой день',
              content: { prompt: 'Напишите.', maxLength: 100 },
            },
          ],
        },
      ],
    }),
  'student/courses/c1/lessons/l1/answers': () => Response.json([]),
}

// Whether the app itself cancelled the click; the browser's own navigation is stopped.
function pressAndSeeDefault(element: Element, init?: object) {
  let prevented: boolean | undefined
  const stop = (event: Event) => {
    prevented = event.defaultPrevented
    event.preventDefault()
  }
  document.addEventListener('click', stop)
  fireEvent.click(element, init)
  document.removeEventListener('click', stop)
  return prevented
}

test('[web-live-lesson/R4-S24] Join after the content opens the live page with no leave question', async () => {
  // given a lesson with typed text that is not sent
  backend([running], lessonRoutes)
  await open('/student/courses/c1/lessons/l1')
  const field = within(main()).getByRole('textbox')
  fireEvent.change(field, { target: { value: 'не отправлено' } })
  const link = joinLink()!
  expect(field.compareDocumentPosition(link)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
  expect(link.getAttribute('tabindex')).toBeNull()

  // a press with a modifier key is left to the browser, and this page stays
  for (const modifier of ['ctrlKey', 'metaKey', 'shiftKey']) {
    expect(pressAndSeeDefault(link, { [modifier]: true }), modifier).toBe(false)
  }
  await settle()
  expect(where()).toBe('/student/courses/c1/lessons/l1')
  expect((field as HTMLTextAreaElement).value).toBe('не отправлено')

  // when "Join" is activated as Enter does it
  act(() => link.focus())
  await press(link)

  // then
  expect(where()).toBe('/student/live')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(title())
  expect(bar()).toBeNull()
})

test('[web-live-lesson/R4-S25] Join after the lesson ended says there is none', async () => {
  // given the bar is shown and the lesson has ended since
  backend([running, none])
  await open()

  // when
  await press(joinLink()!)

  // then
  expect(where()).toBe('/student/live')
  expect(main().textContent).toContain(en.live.none)
  expect(
    screen.getByRole('link', { name: en.studentLessons.toHome }),
  ).toBeTruthy()
})

test('[web-live-lesson/R4-S26] The bar reads in Russian', async () => {
  // given
  await setUiLanguage('ru')
  backend([running])

  // when
  await open()

  // then
  expect(region().textContent).toBe(`Учитель начал онлайн-урок: ${TITLE}`)
  expect(screen.getByRole('link', { name: ru.live.join }).textContent).toBe(
    'Присоединиться',
  )
})

const squash = (text: string) =>
  text.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
const css = (name: string) =>
  squash(
    readFileSync(
      join(import.meta.dirname, '..', 'ui', `${name}.module.css`),
      'utf8',
    ),
  )

function Bars({ live }: { live: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <MemoryRouter>
      <HomeworkBar send="Send to Anna" onSend={() => {}} />
      <LiveSessionBottomBar
        ref={ref}
        text={live ? invite() : undefined}
        link={{ to: '/student/live', label: en.live.join }}
      />
    </MemoryRouter>
  )
}

test('[web-live-lesson/R4-S20] The bars stack, and what is reserved is their sum', () => {
  // given a homework bar 80px high and a live bar 60px high
  stubHeights(60, 80)

  for (const wide of [false, true]) {
    setWide(wide)
    const tabBar = (height: string) =>
      wide ? height : `calc(${height} + var(--tabbar-occupied-height))`
    const view = render(<Bars live={false} />)

    // when the live bar appears, then both are reserved
    view.rerender(<Bars live />)
    expect(reserved()).toBe(tabBar('140px'))
    expect(barHeight()).toBe('60px')

    // when it goes, then only the homework bar is, and nothing after that one goes
    view.rerender(<Bars live={false} />)
    expect(reserved()).toBe(tabBar('80px'))
    expect(barHeight()).toBe('')
    view.unmount()
    expect(reserved()).toBe('')
  }

  // and the homework bar and both rules of its panel stand above the live bar
  const homeworkBar = css('HomeworkBar')
  expect(homeworkBar).toContain('inset-block-end: var(--live-bar-height);')
  expect(homeworkBar).toContain(
    'inset-block-end: calc(var(--tabbar-occupied-height) + var(--live-bar-height));',
  )
  const panel = css('HomeworkLayout')
  expect(panel).toContain(
    'max-block-size: calc(100dvh - var(--live-bar-height));',
  )
  expect(panel).toContain(
    'max-block-size: calc(100dvh - var(--topbar-height) - var(--tabbar-occupied-height) - var(--live-bar-height));',
  )
})

// jsdom has no ResizeObserver: what is observed is reported when the test says so.
function stubResizeObserver() {
  const observers = new Set<() => void>()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      report: () => void
      constructor(report: () => void) {
        this.report = report
      }
      observe() {
        observers.add(this.report)
      }
      disconnect() {
        observers.delete(this.report)
      }
    },
  )
  return () => act(() => observers.forEach((report) => report()))
}

test('[web-live-lesson/R4-S20] What is set and reserved follows the height of the shown bar', () => {
  // given both bars, the live bar 60px high
  const resize = stubResizeObserver()
  stubHeights(60, 80)
  render(<Bars live />)
  expect(barHeight()).toBe('60px')

  // when the live bar grows, as with a longer title
  stubHeights(100, 80)
  resize()

  // then
  expect(barHeight()).toBe('100px')
  expect(reserved()).toBe('calc(180px + var(--tabbar-occupied-height))')
})

// jsdom has no layout: each bottom bar gets the box it is given (top and bottom in a window
// 768px high), and every other element the box `field`, so that only a guard keeps any
// focused element from being taken as covered.
type Box = [number, number]
const LIVE_BOX: Box = [708, 768]
const COVERED: Box = [720, 760]

function stubBoxes(field: Box, other: () => Box = () => [0, 0]) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const [top, bottom] = this.classList.contains(bannerStyles.bottom)
        ? LIVE_BOX
        : this.hasAttribute('data-bottom-bar')
          ? other()
          : field
      return { top, bottom, left: 0, right: 400 } as DOMRect
    },
  )
}

const scrolled = vi.mocked(Element.prototype.scrollIntoView)
const NEAREST = [{ block: 'nearest' }]

async function openLesson(answers: Route[]) {
  scrolled.mockReset()
  backend(answers, lessonRoutes)
  await open('/student/courses/c1/lessons/l1')
  return within(main()).getByRole<HTMLTextAreaElement>('textbox')
}

const focusOn = (element: HTMLElement) => act(() => element.focus())

const next = () =>
  Response.json(session({ id: 's2', lessonTitle: 'Будущее время' }))

test('[web-live-lesson/R4-S22] A covered focused field is scrolled into view once, as the bar appears', async () => {
  // given focus and the caret in a field where the bar will stand
  const first = pending(running)
  const field = await openLesson([first.route, running, next])
  fireEvent.change(field, { target: { value: 'черновик' } })
  focusOn(field)
  field.setSelectionRange(3, 3)
  stubHeights(60)
  stubBoxes(COVERED)
  const seen: string[][] = []
  scrolled.mockImplementation(() => seen.push([barHeight(), reserved()]))

  // when the bar appears
  await first.release()

  // then one scroll, made with the height set and reserved
  expect(scrolled.mock.calls).toEqual([NEAREST])
  expect(scrolled.mock.contexts).toEqual([field])
  expect(seen).toEqual([['60px', 'calc(60px + var(--tabbar-occupied-height))']])
  expect(document.activeElement).toBe(field)
  expect(field.selectionStart).toBe(3)

  // and the same session and then another one scroll nothing
  await pass(30_000)
  expect(reads()).toBe(3)
  expect(region().textContent).toBe(invite('Будущее время'))
  expect(scrolled).toHaveBeenCalledTimes(1)
})

test('[web-live-lesson/R4-S22] A field that the raised homework bar now covers is scrolled clear', async () => {
  // given a field clear of the live bar's place and just above another bar, which moves up
  // by the live bar's height as it does on a homework page
  const first = pending(running)
  const field = await openLesson([first.route])
  const homeworkBar = document.createElement('div')
  homeworkBar.setAttribute('data-bottom-bar', '')
  main().append(homeworkBar)
  focusOn(field)
  stubHeights(60, 80)
  stubBoxes([640, 680], () => (barHeight() ? [628, 708] : [688, 768]))

  // when
  await first.release()

  // then
  expect(scrolled.mock.calls).toEqual([NEAREST])
  expect(scrolled.mock.contexts).toEqual([field])
})

const notCovered: [string, Box, (field: HTMLElement) => void][] = [
  ['a field scrolled out below the window', [900, 940], () => {}],
  ['a field clear above the bar', [600, 640], () => {}],
  ['nothing', COVERED, (field) => field.blur()],
  ['main, as after the skip link', COVERED, () => main().focus()],
  [
    'a rail or tab bar item',
    COVERED,
    () => screen.getByRole('button', { name: en.header.profile }).focus(),
  ],
  [
    'a field in a sticky box',
    COVERED,
    (field) => (field.parentElement!.style.position = 'sticky'),
  ],
  [
    'a field in a fixed box',
    COVERED,
    (field) => (field.parentElement!.style.position = 'fixed'),
  ],
]

test.each(notCovered)(
  '[web-live-lesson/R4-S22] Nothing is scrolled when focus is on %s',
  async (_name, box, arrange) => {
    // given
    const first = pending(running)
    const field = await openLesson([first.route])
    focusOn(field)
    act(() => arrange(field))
    stubBoxes(box)

    // when the bar appears
    await first.release()

    // then
    expect(joinLink()).not.toBeNull()
    expect(scrolled).not.toHaveBeenCalled()
  },
)

test('[web-live-lesson/R4-S22] Nothing is scrolled under a modal dialog, and the bar is there when it closes', async () => {
  // given focus in a covered field while a dialog is open
  const first = pending(running)
  const field = await openLesson([first.route])
  focusOn(field)
  const dialog = document.createElement('dialog')
  dialog.setAttribute('open', '')
  document.body.append(dialog)
  stubBoxes(COVERED)

  // when
  await first.release()
  dialog.remove()
  await settle()

  // then
  expect(joinLink()).not.toBeNull()
  expect(scrolled).not.toHaveBeenCalled()
})

const LESSON = '/student/courses/c1/lessons/l1'

test('[web-live-lesson/R4-S23] A press that began before the bar appeared does not join', async () => {
  // given a finger down on the page
  const first = pending(running)
  const field = await openLesson([first.route])
  fireEvent.pointerDown(field)

  // when the bar appears and the press ends as a click on "Join"
  await first.release()
  await press(joinLink()!, { detail: 1 })

  // then
  expect(where()).toBe(LESSON)

  // and a press that begins now opens the live page
  fireEvent.pointerDown(joinLink()!)
  await press(joinLink()!, { detail: 1 })
  expect(where()).toBe('/student/live')
})

test.each([0, 1])(
  '[web-live-lesson/R4-S23] A click with no pointer press joins (detail %i)',
  async (detail) => {
    // given
    await openLesson([running])

    // when "Join" is activated by keyboard or assistive technology
    await press(joinLink()!, { detail })

    // then
    expect(where()).toBe('/student/live')
  },
)

// The bar appears while a finger is down on the page.
async function appearUnderAPress() {
  const first = pending(running)
  const field = await openLesson([first.route])
  fireEvent.pointerDown(field)
  await first.release()
  return field
}

test('[web-live-lesson/R4-S23] A keyboard activation joins while an earlier press is held', async () => {
  // given
  await appearUnderAPress()

  // when
  await press(joinLink()!, { detail: 0 })

  // then
  expect(where()).toBe('/student/live')
})

test('[web-live-lesson/R4-S23] Only the one click of the early press is stopped', async () => {
  // given the click of the early press was stopped
  await appearUnderAPress()
  await press(joinLink()!, { detail: 1 })
  expect(where()).toBe(LESSON)

  // when a click follows with no press of its own
  await press(joinLink()!, { detail: 1 })

  // then
  expect(where()).toBe('/student/live')
})

const releases: [string, (target: Element) => void][] = [
  ['a click elsewhere', (target) => fireEvent.click(target)],
  ['a cancelled pointer', (target) => fireEvent.pointerCancel(target)],
  ['a key', (target) => fireEvent.keyDown(target, { key: 'a' })],
]

test.each(releases)(
  '[web-live-lesson/R4-S23] A press that ended with %s before the bar appeared stops nothing',
  async (_name, release) => {
    // given
    const first = pending(running)
    const field = await openLesson([first.route])
    fireEvent.pointerDown(field)
    release(field)
    await first.release()

    // when a click arrives whose press was never seen
    await press(joinLink()!, { detail: 1 })

    // then
    expect(where()).toBe('/student/live')
  },
)

test.each(releases)(
  '[web-live-lesson/R4-S23] A press under way that ends with %s stops no later click',
  async (_name, release) => {
    // given the bar appeared under a press that then ended away from "Join"
    const field = await appearUnderAPress()
    release(field)

    // when
    await press(joinLink()!, { detail: 1 })

    // then
    expect(where()).toBe('/student/live')
  },
)

test.each([
  ['with Ctrl', { ctrlKey: true }],
  ['with Meta', { metaKey: true }],
  ['with Shift', { shiftKey: true }],
  ['with Alt', { altKey: true }],
  ['of the middle button', { button: 1 }],
])(
  '[web-live-lesson/R4-S23] A click %s is left to the browser, whenever its press began',
  async (_name, init) => {
    // given a press under way since before the bar appeared
    await appearUnderAPress()

    // when
    const prevented = pressAndSeeDefault(joinLink()!, { detail: 1, ...init })
    await settle()

    // then
    expect(prevented).toBe(false)
    expect(where()).toBe(LESSON)
  },
)

test('[web-live-lesson/R4-S23] A press still held when a later bar appears does not join', async () => {
  // given a press on "Join" that is held while the bar goes and comes back
  await openLesson([running, none, running])
  fireEvent.pointerDown(joinLink()!)
  await pass(15_000)
  expect(joinLink()).toBeNull()
  await pass(15_000)

  // when the press ends as a click on the new "Join"
  await press(joinLink()!, { detail: 1 })

  // then
  expect(where()).toBe(LESSON)
})

// A second field of the lesson page, the one focus moves to.
function addField() {
  const field = document.createElement('input')
  const box = document.createElement('div')
  box.append(field)
  main().append(box)
  return field
}

test('[web-live-lesson/R4-S29] Focus that moves under a shown bar is scrolled clear', async () => {
  // given the bar and focus in a field
  focusOn(await openLesson([running]))
  const other = addField()
  scrolled.mockClear()

  // when focus moves on, as by Tab or the keyboard's next-field control
  focusOn(other)

  // then
  expect(scrolled.mock.calls).toEqual([NEAREST])
  expect(scrolled.mock.contexts).toEqual([other])
  expect(document.activeElement).toBe(other)
})

test('[web-live-lesson/R4-S29] Only while the bar is shown a control stops short of it, with room for its ring', async () => {
  // given a lesson page before the answer
  const first = pending(running)
  await openLesson([first.route, none])
  const marked = () =>
    column().nextElementSibling === bar() &&
    bar()!.hasAttribute('data-bottom-bar')
  expect(marked()).toBe(false)

  // then the column's next sibling is marked as long as the bar is shown
  await first.release()
  expect(marked()).toBe(true)
  await pass(15_000)
  expect(marked()).toBe(false)

  // and the frame's rule hangs on that mark, for the same controls as the homework page's
  const rule =
    /\.column:has\(\+ \[data-bottom-bar\]\) :where\(([^{]*)\) \{ scroll-margin-block: var\(--space-adjacent\); \}/
  const framed = rule.exec(rules('AppFrame'))
  expect(framed).not.toBeNull()
  expect(rules('HomeworkLayout')).toContain(
    `.main :where(${framed![1]}) { scroll-margin-block: var(--space-adjacent); }`,
  )
})

test.each([
  ['before the first answer', [never], 0],
  ['with no live lesson', [none], 0],
  ['after the bar went', [running, none], 15_000],
])(
  '[web-live-lesson/R4-S29] With no bar (%s) the frame scrolls nothing',
  async (_name, answers, wait) => {
    // given
    focusOn(await openLesson(answers as Route[]))
    const other = addField()
    await pass(wait as number)
    expect(joinLink()).toBeNull()
    scrolled.mockClear()

    // when
    focusOn(other)

    // then
    expect(scrolled).not.toHaveBeenCalled()
  },
)

test('[web-live-lesson/R4-S29] A press under way scrolls nothing', async () => {
  // given the bar and a finger down on the page
  const field = await openLesson([running])
  const other = addField()
  scrolled.mockClear()
  fireEvent.pointerDown(field)

  // when the press gives a field the focus
  focusOn(other)

  // then
  expect(scrolled).not.toHaveBeenCalled()

  // and after its click a move of focus scrolls again
  fireEvent.click(other)
  focusOn(field)
  expect(scrolled.mock.contexts).toEqual([field])
})

test('[web-live-lesson/R4-S29] A press that began before the bar appeared scrolls nothing', async () => {
  // given a finger down before the answer
  const first = pending(running)
  const field = await openLesson([first.route])
  const other = addField()
  fireEvent.pointerDown(field)

  // when the bar appears and the press gives a field the focus
  await first.release()
  expect(joinLink()).not.toBeNull()
  scrolled.mockClear()
  focusOn(other)

  // then
  expect(scrolled).not.toHaveBeenCalled()
})

test.each(['sticky', 'fixed'])(
  '[web-live-lesson/R4-S29] A control in a %s box is not scrolled',
  async (position) => {
    // given
    await openLesson([running])
    const other = addField()
    other.parentElement!.style.position = position
    scrolled.mockClear()

    // when
    focusOn(other)

    // then
    expect(scrolled).not.toHaveBeenCalled()
  },
)

test('[web-live-lesson/R4-S29] On a homework page the field is scrolled clear with the bar too', async () => {
  // given a homework page with its homework bar, the live read not answered
  scrolled.mockReset()
  const first = pending(running)
  backend([first.route], {
    'student/homework/h1': () =>
      Response.json({
        id: 'h1',
        courseId: 'c1',
        courseTitle: 'English B1',
        teacherName: 'Anna',
        title: 'Week 1',
        instruction: null,
        dueDate: null,
        status: 'new',
        createdAt: '2026-03-01T12:00:00Z',
        sentAt: null,
        reviewComment: null,
        reviewCommentAt: null,
        items: [
          {
            id: 'i1',
            type: 'gap-fill',
            title: null,
            content: {
              segments: [{ type: 'text', text: 'I have ' }, { type: 'gap' }],
            },
            lessonId: 'l1',
            lessonTitle: TITLE,
            available: true,
            state: 'todo',
            locked: false,
            answer: null,
          },
        ],
      }),
  })
  await open('/student/homework/h1')
  expect(screen.getByRole('button', { name: /^Send/ })).toBeTruthy()
  const field = within(main()).getByRole('textbox')

  // without the live bar only the page scrolls it, as before
  focusOn(field)
  expect(scrolled.mock.contexts).toEqual([field])

  // when the bar is shown and focus comes to the field again
  await first.release()
  act(() => field.blur())
  scrolled.mockClear()
  focusOn(field)

  // then the frame does too; the second `nearest` scroll moves nothing
  expect(scrolled.mock.contexts).toEqual([field, field])
  expect(scrolled.mock.calls).toEqual([NEAREST, NEAREST])
})

// The rules of a CSS module without its comments.
const rules = (name: string) =>
  squash(css(name).replace(/\/\*.*?\*\//g, '')).trim()

const FIXED =
  '.bottom { position: fixed; inset-inline: 0; inset-block-end: var(--tabbar-occupied-height); box-sizing: border-box; }'
const FIXED_WIDE =
  '@media (min-width: 64rem) { .bottom { inset-inline-start: var(--rail-width); inset-block-end: 0; }'
const END_PADDING =
  '.column { container: main / inline-size; padding-block-end: var(--live-bar-height); }'
const RAIL_LAYOUT =
  '.withRail { display: grid; grid-template-columns: var(--rail-width) minmax(0, 1fr); min-height: 100vh; }'

const column = () => document.querySelector(`.${frameStyles.column}`)!

test('[web-live-lesson/R4-S19] The bar is fixed outside the page, which grows at its end only and is not scrolled', async () => {
  // given focus in a field that no bar covers
  const first = pending(running)
  const field = await openLesson([first.route, none])
  focusOn(field)
  stubBoxes([300, 340])
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  const content = column().innerHTML

  // when the bar appears, then it stands after the column and nothing inside changes
  await first.release()
  expect(joinLink()).not.toBeNull()
  expect(bar()!.previousElementSibling).toBe(column())
  expect(column().innerHTML).toBe(content)

  // and when it disappears
  await pass(15_000)
  expect(joinLink()).toBeNull()
  expect(column().innerHTML).toBe(content)

  // nothing was scrolled, and the CSS keeps the bar out of the page's flow
  for (const call of [scrolled, scrollTo, scrollBy]) {
    expect(call).not.toHaveBeenCalled()
  }
  expect(rules('LiveSessionBanner')).toContain(FIXED)
  expect(rules('LiveSessionBanner')).toContain(FIXED_WIDE)
  expect(rules('AppFrame')).toContain(END_PADDING)
})

test('[web-live-lesson/R4-S30] On a short page the bar stands at the bottom of the window and the rail grows no padding', async () => {
  // given Home below 64rem
  backend([running])
  await open()

  // then the bar is between the column and the tab bar, outside the column
  const tabs = bar()!.nextElementSibling!
  expect(bar()!.previousElementSibling).toBe(column())
  expect(tabs.contains(screen.getByRole('navigation'))).toBe(true)

  // and at 64rem and wider it follows the column beside the rail
  act(() => setWide(true))
  await settle()
  expect(bar()!.previousElementSibling).toBe(column())
  expect(bar()!.parentElement!.classList.contains(frameStyles.withRail)).toBe(
    true,
  )

  // fixed to the window, right of the rail from 64rem; the rail's layout has no padding
  expect(rules('LiveSessionBanner')).toContain(FIXED)
  expect(rules('LiveSessionBanner')).toContain(FIXED_WIDE)
  expect(rules('AppFrame')).toContain(END_PADDING)
  expect(rules('AppFrame')).toContain(RAIL_LAYOUT)
})

test('[web-live-lesson/R4-S30] A short lesson and homework page end where the bar begins', () => {
  // the pages that stretch to the window take the bar's height off, below and from 64rem
  const narrow =
    'min-block-size: calc(100dvh - var(--tabbar-occupied-height) - var(--live-bar-height));'
  const wide = 'min-block-size: calc(100dvh - var(--live-bar-height));'
  const lesson = rules('Page')
  expect(lesson).toContain(`.lesson { box-sizing: border-box; ${narrow}`)
  expect(lesson).toContain(`.lesson { ${wide} }`)
  const homework = rules('HomeworkLayout')
  expect(homework).toContain(`grid-template-rows: auto auto 1fr; ${narrow}`)
  expect(homework).toContain(`.main { ${wide} }`)
})

const STATIC =
  '@media (width < 40rem) and (max-height: 30rem) { .bottom { position: static; } }'

const nothingKept = () => {
  expect(barHeight()).toBe('')
  expect(reserved()).toBe('')
  expect(document.querySelector('[data-bottom-bar]')).toBeNull()
}

test('[web-live-lesson/R4-S31] In a very small window the bar is at the end of the page and nothing is kept for it', async () => {
  // given focus in a field that the bar would cover
  setShortNarrow(true)
  stubHeights(60)
  const first = pending(running)
  const field = await openLesson([first.route])
  focusOn(field)
  stubBoxes(COVERED)

  // when the bar appears
  await first.release()

  // then it is said, after the page's content, with nothing reserved or scrolled
  expect(region().textContent).toBe(invite())
  expect(bar()!.previousElementSibling).toBe(column())
  nothingKept()
  expect(scrolled).not.toHaveBeenCalled()

  // and focus that moves on is not scrolled by the frame
  focusOn(addField())
  expect(scrolled).not.toHaveBeenCalled()
  expect(rules('LiveSessionBanner')).toContain(STATIC)
})

test('[web-live-lesson/R4-S31] A resize or rotation switches the shown bar with no second announcement', async () => {
  // given the fixed bar and focus in a field
  stubHeights(60)
  const field = await openLesson([running])
  focusOn(field)
  stubBoxes(COVERED)
  const shown = bar()!
  const records: MutationRecord[] = []
  const changes = new MutationObserver((list) => records.push(...list))
  changes.observe(region(), {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  })
  expect(barHeight()).toBe('60px')
  scrolled.mockClear()

  // when the window becomes very small
  act(() => setShortNarrow(true))
  await settle()

  // then nothing is left reserved
  expect(bar()).toBe(shown)
  nothingKept()
  expect(scrolled).not.toHaveBeenCalled()

  // and when it is large again the bar is fixed, and the covered field scrolled once
  act(() => setShortNarrow(false))
  await settle()
  expect(bar()).toBe(shown)
  expect(barHeight()).toBe('60px')
  expect(reserved()).toBe('calc(60px + var(--tabbar-occupied-height))')
  expect(shown.hasAttribute('data-bottom-bar')).toBe(true)
  expect(scrolled.mock.contexts).toEqual([field])
  expect([...records, ...changes.takeRecords()]).toEqual([])
  expect(reads()).toBe(1)
  changes.disconnect()
})

test('[web-live-lesson/R4-S27] A title of 200 characters wraps in full, with Join under it or after it', async () => {
  // given the UI in Russian and a title with a word longer than a line
  await setUiLanguage('ru')
  const long = `${'Время '.repeat(10)}${'ы'.repeat(140)}`
  expect(long).toHaveLength(200)
  backend([() => Response.json(session({ lessonTitle: long }))])

  // when
  await open()

  // then the whole title is in the bar, and nothing cuts or clamps it
  expect(region().textContent).toBe(`Учитель начал онлайн-урок: ${long}`)
  expect(rules('StatusMessage')).toMatch(
    /\.status \{[^}]*overflow-wrap: anywhere;/,
  )
  const banner = rules('LiveSessionBanner')
  expect(banner.slice(banner.indexOf('.bottom'))).not.toMatch(
    /nowrap|clamp|text-overflow|overflow|[^-]height:|max-block-size/,
  )

  // below 64rem "Join" is under the text at full width
  expect(banner).toContain(
    '.filled { display: flex; flex-direction: column; align-items: stretch; gap: var(--space-inline); padding: var(--space-group);',
  )
  // in a short window from 40rem one row, and the homework bar too
  expect(banner).toContain(
    "@media (40rem <= width < 64rem) and (max-height: 30rem) { .filled { flex-direction: row; align-items: center; gap: var(--space-button-gap); } .filled > [role='status'] { flex: 1; min-inline-size: 0; } .filled > a { flex: none; } }",
  )
  expect(rules('HomeworkBar')).toContain(
    '@media (40rem <= width < 64rem) and (max-height: 30rem) { .bar { flex-direction: row; align-items: center; gap: var(--space-button-gap); } .send > * { flex: 0 1 auto; } }',
  )
  // from 64rem one row from the content's left edge, wrapping
  expect(banner).toContain(
    ".filled { flex-flow: row wrap; align-items: center; justify-content: flex-start; gap: var(--space-button-gap); padding-inline: var(--space-page); } .filled > [role='status'] { max-inline-size: var(--reading-width); min-inline-size: 0; } }",
  )
})
