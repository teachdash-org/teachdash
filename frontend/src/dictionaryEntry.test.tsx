import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useLayoutEffect, useState } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import type { User } from './auth/AuthProvider'
import { setUiLanguage } from './i18n'
import en from './i18n/en.json'
import ru from './i18n/ru.json'
import { waitForFocus } from './test-focus'
import { setWide } from './test-viewport'
import { useDictionaryEntry } from './ui/useDictionaryEntry'

// The setup file answers "shown" without a request: these are the tests of the read itself.
vi.unmock('./api/dictionaryEntry')

// The student's cabinet reads the courses itself; a sign-in lands on it.
vi.mock('./pages/CabinetPage', () => ({
  CabinetPage: () => <h1 tabIndex={-1}>Cabinet</h1>,
}))

// jsdom has no layout: the menu's placement would close it at once.
vi.mock('./ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const COURSES = '/api/student/courses'
const VOCABULARY = '/api/student/vocabulary?kind=ALL&page=0&size=1'

type Handler = () => Response | Promise<Response>

const fetchMock = vi.fn()
const router: { navigate?: (to: string) => void } = {}
let routes: Record<string, Handler> = {}
// How many answers of each path have been read to the end of their body.
let read: Record<string, number> = {}

// An answer that is counted when its body has been parsed, so that a test can tell that the
// answer has arrived, late or not. `apiRequest` hands on a new response with the same headers.
function reply(path: string, body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'x-answer': path,
      ...(status !== 200 && { 'Content-Type': 'application/problem+json' }),
    },
  })
}

// Set once per test: over whatever `json` is then, the late one included.
function countAnswers() {
  const prototype = Response.prototype as { json: () => Promise<unknown> }
  const json = prototype.json
  vi.spyOn(prototype, 'json').mockImplementation(async function (
    this: Response,
  ) {
    const value = await json.call(this)
    const path = this.headers.get('x-answer')
    if (path) read[path] = (read[path] ?? 0) + 1
    return value
  })
}

const course = (targetLanguage: string | null) => ({
  id: '7',
  title: 'English B1',
  instructionLanguage: 'en',
  targetLanguage,
})

const courses =
  (...targets: (string | null)[]): Handler =>
  () =>
    reply('courses', targets.map(course))

const words =
  (total: number): Handler =>
  () =>
    reply('vocabulary', { items: [], total })

const problem =
  (path: string, status: number): Handler =>
  () =>
    reply(path, { status, code: 'UNAUTHENTICATED' }, status)

const network: Handler = () => Promise.reject(new TypeError('Failed to fetch'))

// Held answers ignore the abort signal of their request.
function held() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { handler: () => promise, finish }
}

const never: Handler = () => new Promise<Response>(() => {})

const user = (id: string, role = 'STUDENT') => ({
  id,
  name: `Person ${id}`,
  email: `p${id}@example.com`,
  role,
  timeZone: 'UTC',
  nativeLanguage: role === 'ADMIN' ? undefined : 'en',
})

function signedIn(id: string, role = 'STUDENT') {
  routes.me = () => Response.json(user(id, role))
}

beforeEach(() => {
  read = {}
  countAnswers()
  routes = {
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': courses(),
    'student/vocabulary': words(0),
    'student/vocabulary/courses': () => Response.json([]),
    'student/teachers': () => Response.json([]),
    'student/homework': () => Response.json([]),
    'teacher/courses': () => Response.json({ items: [], total: 0 }),
    'teacher/live-sessions/current': () => new Response(null, { status: 204 }),
    'admin/teachers': () => Response.json({ items: [], total: 0 }),
    'auth/logout': () => new Response(null, { status: 204 }),
  }
  signedIn('1')
  fetchMock.mockImplementation((url: string) => {
    const handler = routes[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : new Response(null, { status: 404 }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await setUiLanguage('en')
})

function Probe() {
  const navigate = useNavigate()
  useLayoutEffect(() => {
    router.navigate = (to) => void navigate(to)
  }, [navigate])
  return null
}

function open(path: string, wide = true) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
      <App />
    </MemoryRouter>,
  )
}

const go = (to: string) => act(async () => router.navigate!(to))

const sent = (url: string) =>
  fetchMock.mock.calls.filter((call) => call[0] === url).length

// Lets what follows an answer that has been read run to its end.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve))
  })

async function arrived(path: 'courses' | 'vocabulary', times = 1) {
  await waitFor(() => expect(read[path] ?? 0).toBe(times))
  await settle()
}

async function requested(url: string, times = 1) {
  await waitFor(() => expect(sent(url)).toBe(times))
  await settle()
}

const nav = (copy = en) =>
  screen.getByRole('navigation', { name: copy.rail.label })
const findNav = () => screen.findByRole('navigation', { name: en.rail.label })
const dictionary = () =>
  within(nav()).queryByRole('link', { name: en.rail.dictionary })
const findDictionary = () =>
  screen.findByRole('link', { name: en.rail.dictionary })
const link = (name: string) => within(nav()).getByRole('link', { name })
const button = (name: string, copy = en) =>
  within(nav(copy)).getByRole('button', { name })
const moreButton = () =>
  within(nav()).queryByRole('button', { name: en.rail.more })
// Everything the navigation draws: its links and buttons, not the closed menus.
const texts = (copy = en) =>
  Array.from(nav(copy).children)
    .filter((child) => child.getAttribute('role') !== 'menu')
    .map((child) => child.textContent)

test('[web-client/R36-S35] The entry is hidden without a language course and without words', async () => {
  for (const [wide, language] of [
    [true, 'en'],
    [false, 'en'],
    [false, 'ru'],
  ] as const) {
    // given
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    read = {}
    routes['student/courses'] = courses()
    open('/profile', wide)

    // when
    await arrived('vocabulary')
    expect(sent(VOCABULARY), language).toBe(1)
    fetchMock.mockClear()

    // then: the three links and Profile, with nothing between them
    expect(texts(copy)).toEqual([
      copy.rail.home,
      copy.rail.homework,
      copy.rail.teachers,
      copy.header.profile,
    ])
    expect(
      within(nav(copy)).getByRole('link', { name: copy.rail.teachers })
        .nextElementSibling,
    ).toBe(button(copy.header.profile, copy))
    if (!wide) {
      expect(nav(copy).getAttribute('data-columns')).toBe('4')
      expect(
        within(nav(copy)).queryByRole('button', { name: copy.rail.more }),
      ).toBeNull()
    }
    cleanup()
  }
})

test('[web-client/R36-S36] The dictionary page opens by its address without the entry', async () => {
  for (const wide of [true, false]) {
    // given
    read = {}
    open('/student/vocabulary', wide)
    const heading = { name: en.rail.dictionary }
    await screen.findByRole('heading', heading)

    // when: both reads are answered; the page's own reads are counted with them
    await arrived('courses', 2)
    await arrived('vocabulary', 2)

    // then
    expect(screen.getByRole('heading', heading)).toBeTruthy()
    expect(texts()).toEqual([
      en.rail.home,
      en.rail.homework,
      en.rail.teachers,
      en.header.profile,
    ])
    expect(nav().querySelector('[aria-current]')).toBeNull()
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-client/R36-S37] A course with a target language shows the entry and it stays', async () => {
  // given
  routes['student/courses'] = courses('en')
  open('/profile')

  // when
  await arrived('courses')

  // then
  expect((await findDictionary()).previousElementSibling).toBe(
    link(en.rail.teachers),
  )
  expect(sent(VOCABULARY)).toBe(0)

  // and it stays, whatever a later read would answer
  routes['student/courses'] = never
  fireEvent.click(link(en.rail.homework))
  await screen.findByRole('heading', { name: en.rail.homework })
  expect(dictionary()).toBeTruthy()
  fireEvent.click(link(en.rail.teachers))
  await screen.findByRole('heading', { name: en.rail.teachers })
  expect(dictionary()).toBeTruthy()
  await go('/profile')
  expect(dictionary()).toBeTruthy()
  act(() => setWide(false))
  expect(moreButton()).toBeTruthy()
  act(() => setWide(true))
  expect(dictionary()).toBeTruthy()

  routes['student/courses'] = courses()
  await go('/join')
  await screen.findByRole('heading', { name: en.join.title })
  expect(screen.queryByRole('navigation')).toBeNull()
  await go('/profile')
  expect(dictionary()).toBeTruthy()
  await settle()
  expect(dictionary()).toBeTruthy()
  expect(sent(COURSES)).toBe(1)
  expect(sent(VOCABULARY)).toBe(0)
})

test('[web-client/R36-S38] A saved word shows the entry', async () => {
  // given
  routes['student/courses'] = courses()
  routes['student/vocabulary'] = words(1)
  open('/profile')

  // when
  await arrived('courses')
  await arrived('vocabulary')

  // then
  expect(
    fetchMock.mock.calls
      .map((call) => String(call[0]))
      .filter((url) => url.startsWith('/api/student/vocabulary')),
  ).toEqual([VOCABULARY])
  expect(dictionary()).toBeTruthy()
})

test('[web-client/R36-S39] A failed read shows the entry', async () => {
  const runs: [string, Handler, Handler, number][] = [
    ['courses network', network, words(1), 0],
    ['courses 500', problem('courses', 500), words(1), 0],
    ['dictionary network', courses(), network, 1],
    ['dictionary 500', courses(), problem('vocabulary', 500), 1],
  ]
  for (const [name, coursesRead, dictionaryRead, dictionaryReads] of runs) {
    // given
    routes['student/courses'] = coursesRead
    routes['student/vocabulary'] = dictionaryRead
    open('/profile')

    // when, then
    expect(await findDictionary(), name).toBeTruthy()
    await settle()
    expect(sent(VOCABULARY), name).toBe(dictionaryReads)
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-client/R36-S40] A 401 at the entry’s reads ends the session', async () => {
  for (const path of ['courses', 'vocabulary'] as const) {
    // given
    read = {}
    routes['student/courses'] = courses()
    routes['student/vocabulary'] = words(0)
    routes[`student/${path}`] = problem(path, 401)

    // when
    open('/profile')

    // then
    expect(await screen.findByText(en.login.sessionEnded), path).toBeTruthy()
    expect(screen.queryByRole('navigation'), path).toBeNull()
    cleanup()
  }
})

const tick = () => new Promise((resolve) => setTimeout(resolve))

// Tab in the navigation: to the control that follows the focused one.
function tabOn() {
  const controls = Array.from(nav().children).filter(
    (child) => child.getAttribute('role') !== 'menu',
  )
  const next = controls[controls.indexOf(document.activeElement!) + 1]
  ;(next as HTMLElement).focus()
}

test('[web-client/R36-S41] The entry arrives without losing focus', async () => {
  const runs: [string, boolean, () => HTMLElement, boolean][] = [
    ['"Teachers" on the rail', true, () => link(en.rail.teachers), false],
    ['"Teachers" on the bar', false, () => link(en.rail.teachers), true],
    ['"Home" on the bar', false, () => link(en.rail.home), false],
    ['Profile on the bar', false, () => button(en.header.profile), false],
    [
      'a field of the page',
      false,
      () => screen.getByLabelText(en.profile.name),
      false,
    ],
  ]
  for (const [name, wide, control, movesToMore] of runs) {
    // given
    read = {}
    const answer = held()
    routes['student/courses'] = answer.handler
    open('/profile', wide)
    await screen.findByLabelText(en.profile.name)
    await requested(COURSES)
    expect(texts(), name).toEqual([
      en.rail.home,
      en.rail.homework,
      en.rail.teachers,
      en.header.profile,
    ])
    const focused = control()
    act(() => focused.focus())
    expect(document.activeElement, name).toBe(focused)

    // when
    await act(async () => answer.finish(reply('courses', [course('en')])))
    await arrived('courses')

    // then
    if (wide) {
      expect(dictionary(), name).toBeTruthy()
    } else {
      expect(moreButton(), name).toBeTruthy()
    }
    if (movesToMore) {
      await waitForFocus(() => moreButton())
    } else {
      expect(document.activeElement, name).toBe(focused)
    }
    cleanup()
    fetchMock.mockClear()
  }

  // A key pressed between the answer and the commit acts on the navigation of that moment.
  const presses: [string, () => HTMLElement, () => HTMLElement][] = [
    ['Tab from "Homework"', () => link(en.rail.homework), () => moreButton()!],
    [
      'Tab from "Teachers"',
      () => link(en.rail.teachers),
      () => button(en.header.profile),
    ],
  ]
  for (const [name, control, target] of presses) {
    // given
    read = {}
    const answer = held()
    routes['student/courses'] = answer.handler
    open('/profile', false)
    await screen.findByLabelText(en.profile.name)
    await requested(COURSES)
    act(() => control().focus())

    // when: `act` holds back what React has only scheduled, so the key comes before it
    await act(async () => {
      answer.finish(reply('courses', [course('en')]))
      while (!read.courses) await tick()
      await tick()
      tabOn()
    })

    // then
    expect(document.activeElement, name).toBe(target())
    cleanup()
    fetchMock.mockClear()
  }
})

async function logOut() {
  fireEvent.click(button(en.header.profile))
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
  await screen.findByLabelText(en.login.email)
}

async function signIn(id: string) {
  routes['auth/login'] = () => Response.json(user(id))
  fireEvent.change(screen.getByLabelText(en.login.email), {
    target: { value: `p${id}@example.com` },
  })
  fireEvent.change(screen.getByLabelText(en.login.password), {
    target: { value: 'secret-pass' },
  })
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
  await findNav()
}

test('[web-client/R36-S42] A new sign-in starts anew after a shown entry', async () => {
  for (const [name, next] of [
    ['the second student', '2'],
    ['the first student again', '1'],
  ]) {
    // given
    read = {}
    signedIn('1')
    routes['student/courses'] = courses('en')
    open('/profile')
    await findDictionary()
    await logOut()
    const answer = held()
    routes['student/courses'] = answer.handler

    // when
    await signIn(next)

    // then: hidden from the start, while the new reads are held, and after "none"
    expect(dictionary(), name).toBeNull()
    await requested(COURSES, 2)
    expect(dictionary(), name).toBeNull()
    await act(async () => answer.finish(reply('courses', [])))
    await arrived('vocabulary')
    expect(dictionary(), name).toBeNull()
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-client/R36-S42] A late answer of the first account does not show the second one’s entry', async () => {
  for (const secondAnswered of [false, true]) {
    // given: the first student's courses read is held over Log out
    const name = secondAnswered ? 'answered "none"' : 'held'
    read = {}
    signedIn('1')
    const first = held()
    routes['student/courses'] = first.handler
    open('/profile')
    await findNav()
    await requested(COURSES)
    expect(dictionary(), name).toBeNull()
    await logOut()
    routes['student/courses'] = secondAnswered ? courses() : never
    await signIn('2')
    await requested(COURSES, 2)
    if (secondAnswered) await arrived('vocabulary')
    if (secondAnswered) expect(sent(VOCABULARY)).toBe(1)
    const coursesRead = read.courses ?? 0

    // when
    await act(async () => first.finish(reply('courses', [course('en')])))
    await arrived('courses', coursesRead + 1)

    // then
    expect(dictionary(), name).toBeNull()
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-client/R36-S42] A late answer of the first account does not take back the second one’s entry', async () => {
  // given
  const first = held()
  routes['student/courses'] = first.handler
  open('/profile')
  await findNav()
  await requested(COURSES)
  await logOut()
  routes['student/courses'] = courses('en')
  await signIn('2')
  await findDictionary()
  routes['student/courses'] = never

  // when
  await act(async () => first.finish(reply('courses', [course('en')])))
  await arrived('courses', 2)

  // then
  expect(dictionary()).toBeTruthy()
  expect(sent(COURSES)).toBe(2)
})

test('[web-client/R36-S42] The entry of one account is not another’s within one session epoch', async () => {
  // given: no page reaches this, so the hook alone
  routes['student/courses'] = courses('en')
  const results: boolean[] = []
  const hook = renderHook(
    ({ id }) => {
      const state = useState<string>()
      const shown = useDictionaryEntry(user(id) as User, state, () => {})
      results.push(shown)
      return shown
    },
    { initialProps: { id: '1' } },
  )
  await waitFor(() => expect(hook.result.current).toBe(true))
  routes['student/courses'] = never
  results.length = 0

  // when
  hook.rerender({ id: '2' })

  // then
  expect(results).toEqual([false])
})

test('[web-client/R36-S43] Teachers, admins and public pages send no read', async () => {
  const runs: [string | undefined, string, string][] = [
    ['TEACHER', '/teacher', en.rail.courses],
    ['TEACHER', '/profile', en.profile.title],
    ['ADMIN', '/admin', en.rail.teachers],
    ['ADMIN', '/profile', en.profile.title],
    ['STUDENT', '/join', en.join.title],
    ['STUDENT', '/verify-email', en.verifyEmail.title],
    [undefined, '/login', en.login.title],
  ]
  for (const [role, path, title] of runs) {
    // given
    const name = `${role ?? 'anonymous'} ${path}`
    if (role) signedIn('1', role)
    else routes.me = () => new Response(null, { status: 401 })

    // when
    open(path)
    await screen.findByRole('heading', { level: 1, name: title })
    await settle()

    // then
    expect(
      fetchMock.mock.calls
        .map((call) => String(call[0]))
        .filter(
          (url) =>
            url.startsWith(COURSES) ||
            url.startsWith('/api/student/vocabulary'),
        ),
      name,
    ).toEqual([])
    cleanup()
    fetchMock.mockClear()
  }
})

test('[web-client/R36-S44] A course of any kind shows the entry', async () => {
  // the student's native language is "en"
  for (const target of [null, 'en']) {
    // given
    read = {}
    routes['student/courses'] = courses(target)
    open('/profile')

    // when
    await arrived('courses')

    // then
    expect(dictionary(), String(target)).toBeTruthy()
    expect(sent(VOCABULARY), String(target)).toBe(0)
    cleanup()
    fetchMock.mockClear()
  }
})
