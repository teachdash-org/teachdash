import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function person(role: string) {
  return Response.json({
    id: '1',
    name: 'Anna',
    email: 'anna@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: role === 'ADMIN' ? undefined : 'en',
  })
}

type Handler = () => Response | Promise<Response>

// The visitor is anonymous until `session` is set by a login.
const world: { session?: string; role: string } = { role: 'STUDENT' }
let routes: Record<string, Handler> = {}

function backend(custom: Record<string, Handler> = {}, role = 'STUDENT') {
  world.session = undefined
  world.role = role
  routes = {
    me: () =>
      world.session ? person(world.session) : problem(401, 'UNAUTHENTICATED'),
    'auth/login': () => {
      world.session = world.role
      return person(world.role)
    },
    'auth/logout': () => {
      world.session = undefined
      return new Response(null, { status: 204 })
    },
    languages: () => Response.json([{ code: 'en', content: false }]),
    'join-links/preview': () => Response.json({ teacherName: 'Мария' }),
    'join-links/join': () => Response.json({ id: '1' }),
    'student/courses': () => Response.json([]),
    ...custom,
  }
  fetchMock.mockImplementation((url: string) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const handler = routes[path]
    return Promise.resolve(handler ? handler() : problem(404, 'NOT_FOUND'))
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    ([url]) => String(url).replace('/api/', '').split('?')[0] === path,
  )
}

// `JoinPage` reads `window.location`, so the tests need the real history.
function open(path = '/join#token=abc') {
  window.history.replaceState(null, '', path)
  return start()
}

// Renders the app on the current history entry, as a reload does.
function start() {
  return render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
}

// A move made by hand in the same tab, without a reload.
function go(path: string) {
  act(() => {
    window.history.pushState(null, '', path)
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
}

// jsdom moves in history later: wait for the move itself.
async function back() {
  await act(async () => {
    const moved = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    window.history.back()
    await moved
  })
}

function address() {
  const { pathname, search, hash } = window.location
  return pathname + search + hash
}

function stored() {
  return sessionStorage.getItem('returnTo')
}

function allowed() {
  sessionStorage.setItem(
    'returnTo',
    JSON.stringify({ path: '/join', token: 'abc' }),
  )
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function joinForm() {
  await screen.findByLabelText(en.join.name)
  await waitFor(() =>
    expect(
      (screen.getByLabelText(en.join.nativeLanguage) as HTMLSelectElement)
        .options.length,
    ).toBeGreaterThan(1),
  )
}

// The link of "Already have an account?", once the form is shown.
async function accountLink() {
  await joinForm()
  return screen.getByRole('link', { name: en.join.signIn })
}

async function onLogin() {
  await screen.findByRole('heading', { name: en.login.title })
}

async function submitLogin() {
  await onLogin()
  type(en.login.email, 'anna@example.com')
  type(en.login.password, 'fake-password')
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
}

async function followAndLogin(link: HTMLElement) {
  fireEvent.click(link)
  await submitLogin()
}

const signedInAs = en.join.signedInAs.replace('{{name}}', 'Anna')
const joinButton = en.join.joinButton.replace('{{teacher}}', 'Мария')

// The view of R8-S1 at the address the link had.
async function returned() {
  expect(await screen.findByRole('button', { name: joinButton })).toBeTruthy()
  expect(screen.getByText(signedInAs)).toBeTruthy()
  expect(address()).toBe('/join#token=abc')
}

async function studentCabinet() {
  expect(
    await screen.findByRole('heading', { level: 1, name: en.cabinet.student }),
  ).toBeTruthy()
  expect(window.location.pathname).toBe('/student')
}

function joinTitle() {
  return screen.getByRole('heading', { level: 1, name: en.join.title })
}

async function logOut() {
  fireEvent.click(screen.getByRole('button', { name: en.header.profile }))
  const menu = screen.getByRole('menu')
  fireEvent.click(
    within(menu).getByRole('menuitem', { name: en.header.logout }),
  )
}

// `sessionStorage` that throws on one operation.
function breakStorage(method: 'getItem' | 'setItem' | 'removeItem') {
  const real = Storage.prototype[method] as (...args: string[]) => unknown
  vi.spyOn(Storage.prototype, method).mockImplementation(function (
    this: Storage,
    ...args: string[]
  ) {
    if (this === window.sessionStorage) {
      throw new DOMException('blocked', 'SecurityError')
    }
    return real.apply(this, args) as never
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

test('[web-auth/R15-S1] A student returns from the email-taken banner', async () => {
  // given
  backend({
    'join-links/join': () =>
      world.session ? Response.json({ id: '1' }) : problem(409, 'EMAIL_TAKEN'),
  })
  open()
  await joinForm()
  type(en.join.name, 'Anna')
  type(en.join.email, 'anna@example.com')
  type(en.join.nativeLanguage, 'en')
  type(en.join.password, 'student-pass-1')
  type(en.join.confirm, 'student-pass-1')
  fireEvent.click(screen.getByRole('button', { name: en.join.submit }))
  const banner = await screen.findByRole('alert')

  // when
  fireEvent.click(within(banner).getByRole('link', { name: en.join.signIn }))
  await onLogin()

  // then
  expect(address()).toBe('/login')

  // when
  await submitLogin()

  // then
  await returned()
  expect(stored()).toBeNull()
  expect(calls('join-links/join')).toHaveLength(1)

  // when
  fireEvent.click(screen.getByRole('button', { name: joinButton }))

  // then
  expect(
    await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  expect(window.location.pathname).toBe('/student')
  expect(calls('join-links/join')).toHaveLength(2)
  const body = String((calls('join-links/join')[1][1] as RequestInit).body)
  expect(JSON.parse(body)).toEqual({ token: 'abc' })
  for (const [url] of fetchMock.mock.calls) {
    expect(String(url)).not.toContain('abc')
  }
})

test('[web-auth/R15-S2] The "Already have an account?" link by keyboard', async () => {
  // given
  backend()
  open()
  const link = await accountLink()

  // when: Enter on a focused link is a click without a pointer (detail 0)
  link.focus()
  fireEvent.keyDown(link, { key: 'Enter' })
  fireEvent.click(link, { detail: 0 })
  await submitLogin()

  // then
  await returned()

  // when
  await back()

  // then: the login entry was replaced
  expect(address()).toBe('/join#token=abc')
})

test('[web-auth/R15-S3] A failed login keeps the return', async () => {
  // given
  let failed = false
  backend({
    'auth/login': () => {
      if (!failed) {
        failed = true
        return problem(401, 'INVALID_CREDENTIALS')
      }
      world.session = 'STUDENT'
      return person('STUDENT')
    },
  })
  open()
  await followAndLogin(await accountLink())
  await screen.findByText(en.errors.INVALID_CREDENTIALS)

  // when
  await submitLogin()

  // then
  await returned()
})

test('[web-auth/R15-S4] A reload or Back to the login page keeps the return', async () => {
  for (const move of ['reload', 'back and forward'] as const) {
    // given
    backend()
    let view = open()
    fireEvent.click(await accountLink())
    await onLogin()

    // when
    if (move === 'reload') {
      view.unmount()
      view = start()
    } else {
      await back()
      await joinForm()
      await act(async () => window.history.forward())
    }
    await submitLogin()

    // then
    await returned()
    view.unmount()
    sessionStorage.clear()
  }
})

test('[web-auth/R15-S5] The return wins over the page that sent a 401', async () => {
  // given: the session ends on /profile
  backend()
  world.session = 'STUDENT'
  open('/profile')
  const save = await screen.findByRole('button', { name: en.profile.save })
  world.session = undefined
  fireEvent.click(save)
  await screen.findByText(en.login.sessionEnded)
  go('/join#token=abc')

  // when
  await followAndLogin(await accountLink())

  // then
  await returned()
})

test('[web-auth/R15-S6] A teacher or admin returns too', async () => {
  for (const role of ['TEACHER', 'ADMIN']) {
    // given
    backend({}, role)
    const view = open()

    // when
    await followAndLogin(await accountLink())

    // then
    expect(await screen.findByText(en.join.staff)).toBeTruthy()
    expect(address()).toBe('/join#token=abc')
    expect(screen.getByRole('link', { name: en.join.cabinet })).toBeTruthy()
    await waitForFocus(joinTitle)
    expect(calls('join-links/join')).toHaveLength(0)
    expect(calls('join-links/preview')).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R15-S7] Arriving focuses the page title once', async () => {
  // given: the preview after the login is held
  let release: (response: Response) => void = () => undefined
  const gate = new Promise<Response>((resolve) => {
    release = resolve
  })
  backend({
    'join-links/preview': () =>
      world.session ? gate : Response.json({ teacherName: 'Мария' }),
  })
  open()

  // when
  await followAndLogin(await accountLink())

  // then
  await waitFor(() => expect(calls('join-links/preview')).toHaveLength(2))
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  await waitForFocus(joinTitle)

  // when
  const language = screen.getByRole('combobox', { name: en.uiLanguage.label })
  language.focus()
  await act(async () => release(Response.json({ teacherName: 'Мария' })))

  // then
  await returned()
  expect(document.activeElement).toBe(language)
})

test('[web-auth/R15-S8] A later reload of the join page does not move focus', async () => {
  // given
  backend()
  const view = open()
  await followAndLogin(await accountLink())
  await returned()
  view.unmount()
  const previews = calls('join-links/preview').length

  // when
  start()

  // then
  await returned()
  expect(calls('join-links/preview')).toHaveLength(previews + 1)
  expect(document.activeElement).not.toBe(joinTitle())
})

test('[web-auth/R15-S9] A modified click stores nothing', async () => {
  // given
  backend()
  open()
  const link = await accountLink()
  // Registered after the app's handlers: it sees whether they took the click over, then
  // keeps jsdom from navigating.
  let replaced: boolean | undefined
  const watch = (event: Event) => {
    replaced = event.defaultPrevented
    event.preventDefault()
  }
  window.addEventListener('click', watch)

  try {
    for (const modifier of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      replaced = undefined

      // when
      fireEvent.click(link, modifier)

      // then
      expect(stored()).toBeNull()
      expect(replaced).toBe(false)
    }
  } finally {
    window.removeEventListener('click', watch)
  }
})

test('[web-auth/R15-S10] Other sign-in links do not return', async () => {
  const links: Array<[string, () => Promise<void>]> = [
    [
      '/join',
      async () => {
        await screen.findByText(en.join.linkIncomplete)
      },
    ],
    [
      '/join#token=abc',
      async () => {
        await screen.findByText(en.errors.LINK_INVALID)
      },
    ],
    [
      '/join#token=abc',
      async () => {
        await joinForm()
        type(en.join.name, 'Anna')
        type(en.join.email, 'anna@example.com')
        type(en.join.nativeLanguage, 'en')
        type(en.join.password, 'student-pass-1')
        type(en.join.confirm, 'student-pass-1')
        fireEvent.click(screen.getByRole('button', { name: en.join.submit }))
        fireEvent.click(
          await screen.findByRole('button', {
            name: en.mailedLink.sendAgain,
          }),
        )
        await screen.findByText(en.join.studentExists)
      },
    ],
  ]
  for (const [index, [path, reach]] of links.entries()) {
    // given
    let joins = 0
    backend({
      'join-links/preview': () =>
        index === 1
          ? problem(410, 'LINK_INVALID')
          : Response.json({ teacherName: 'Мария' }),
      'join-links/join': () =>
        joins++ === 0
          ? Response.json({ mailedTo: 'anna@example.com' }, { status: 202 })
          : problem(409, 'STUDENT_EXISTS'),
    })
    const view = open(path)
    await reach()
    const written = vi.spyOn(Storage.prototype, 'setItem')

    // when
    await followAndLogin(screen.getByRole('link', { name: en.join.signIn }))

    // then
    await studentCabinet()
    expect(written.mock.calls.map(([key]) => key)).not.toContain('returnTo')
    written.mockRestore()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R16-S1] What a link stores', async () => {
  // given
  backend()
  open()

  // when
  fireEvent.click(await accountLink())
  await onLogin()

  // then
  expect(stored()).toBe('{"path":"/join","token":"abc"}')
  expect(JSON.stringify({ ...localStorage })).not.toContain('abc')
  expect(window.history.state.usr).toStrictEqual({ fromJoin: true })
})

test('[web-auth/R16-S1] A token with URL characters comes back unchanged', async () => {
  // given
  backend()
  open('/join#token=a%26b%2Bc')

  // when
  await followAndLogin(await accountLink())

  // then
  expect(await screen.findByRole('button', { name: joinButton })).toBeTruthy()
  expect(address()).toBe('/join#token=a%26b%2Bc')
  const body = String((calls('join-links/preview')[1][1] as RequestInit).body)
  expect(JSON.parse(body)).toEqual({ token: 'a&b+c' })
})

test('[web-auth/R16-S2] A value that is not allowed is dropped', async () => {
  for (const value of [
    '{"path":"/profile","token":"abc"}',
    '{"path":"//evil.example","token":"abc"}',
    '{"path":"https://evil.example","token":"abc"}',
    'not json',
    'null',
    '{"path":"/join"}',
    '{"path":"/join","token":""}',
    '{"path":"/join","token":5}',
  ]) {
    // given
    backend()
    const view = open()
    fireEvent.click(await accountLink())
    await onLogin()
    sessionStorage.setItem('returnTo', value)

    // when
    await submitLogin()

    // then
    await studentCabinet()
    expect(screen.queryByRole('alert'), value).toBeNull()
    expect(stored(), value).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R16-S3] A login page opened another way drops the value', async () => {
  const ways: Array<[string, () => Promise<void>, string]> = [
    [
      'a typed URL',
      async () => {
        allowed()
        open('/login')
      },
      '/student',
    ],
    [
      '"Forgot password?" and its "Sign in" link',
      async () => {
        open('/forgot-password')
        const link = await screen.findByRole('link', {
          name: en.join.signIn,
        })
        allowed()
        fireEvent.click(link)
      },
      '/student',
    ],
    [
      'a session end',
      async () => {
        world.session = 'STUDENT'
        routes['student/homework'] = () => {
          allowed()
          world.session = undefined
          return problem(401, 'UNAUTHENTICATED')
        }
        open('/student/homework')
      },
      // The sending page of R6.
      '/student/homework',
    ],
    [
      'a guard redirect',
      async () => {
        allowed()
        open('/student')
      },
      '/student',
    ],
  ]
  for (const [way, reach, target] of ways) {
    // given
    backend()

    // when
    await reach()
    await onLogin()

    // then
    await waitFor(() => expect(stored(), way).toBeNull())

    // when
    routes['student/homework'] = () => Response.json([])
    await submitLogin()

    // then
    await waitFor(() => expect(address(), way).toBe(target))
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-auth/R16-S5] Other sign-ins remove the value and keep their destination', async () => {
  // given
  backend({
    'password-links/check': () => new Response(null, { status: 204 }),
    'password-links': () => {
      world.session = 'TEACHER'
      return person('TEACHER')
    },
    'email-verifications': () => {
      world.session = 'STUDENT'
      return Response.json({ teacherName: 'Мария' }, { status: 201 })
    },
  })
  allowed()
  const first = open('/set-password#token=fake-token')
  await screen.findByLabelText(en.setPassword.password)
  type(en.setPassword.password, 'teacher-pass-1')
  type(en.setPassword.confirm, 'teacher-pass-1')

  // when
  fireEvent.click(screen.getByRole('button', { name: en.setPassword.submit }))

  // then
  await waitFor(() => expect(window.location.pathname).toBe('/teacher'))
  expect(stored()).toBeNull()
  first.unmount()

  // given
  world.session = undefined
  allowed()

  // when
  open('/verify-email#token=fake-token')

  // then
  await studentCabinet()
  expect(stored()).toBeNull()
})

test('[web-auth/R16-S6] Storage that throws changes nothing else', async () => {
  for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
    // given
    backend()
    const view = open()
    const link = await accountLink()
    // The failed write must not leave the value of an older link behind.
    if (method === 'setItem') {
      sessionStorage.setItem(
        'returnTo',
        JSON.stringify({ path: '/join', token: 'older-fake-token' }),
      )
    }
    if (method !== 'removeItem') breakStorage(method)

    // when
    fireEvent.click(link)
    // Remove throws only from the moment the value is stored.
    if (method === 'removeItem') {
      expect(stored()).not.toBeNull()
      breakStorage(method)
    }
    await onLogin()

    // then
    expect(address(), method).toBe('/login')

    // when
    await submitLogin()

    // then
    await studentCabinet()
    expect(screen.queryByRole('alert'), method).toBeNull()

    // when
    await logOut()

    // then
    await onLogin()
    expect(screen.queryByRole('alert'), method).toBeNull()

    vi.restoreAllMocks()
    view.unmount()
    sessionStorage.clear()
    fetchMock.mockReset()
  }
})

test('[web-auth/R16-S7] The token is not written to the console', async () => {
  const spies = (
    ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const
  ).map((name) => vi.spyOn(console, name).mockImplementation(() => {}))
  const output = () =>
    spies
      .flatMap((spy) => spy.mock.calls)
      .flat()
      .map((part) =>
        part instanceof Error ? `${part.message} ${part.stack}` : part,
      )
      .map((part) => JSON.stringify(part) ?? String(part))
      .join('\n')

  // given a full return flow
  backend()
  const first = open()
  await followAndLogin(await accountLink())
  await returned()

  // then
  expect(output()).not.toContain('abc')
  first.unmount()
  fetchMock.mockReset()

  // given a run where storage throws
  backend()
  open()
  const link = await accountLink()
  for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
    const real = Storage.prototype[method] as (...args: string[]) => unknown
    vi.spyOn(Storage.prototype, method).mockImplementation(function (
      this: Storage,
      ...args: string[]
    ) {
      if (this === window.sessionStorage) {
        // As a browser might, the message repeats what was being written: logging the
        // error would show the token.
        throw new DOMException('no room for abc', 'QuotaExceededError')
      }
      return real.apply(this, args) as never
    })
  }

  // when: the login, then a Log out, which removes the value again
  await followAndLogin(link)
  await studentCabinet()
  await logOut()

  // then
  await onLogin()
  expect(output()).not.toContain('abc')
})
