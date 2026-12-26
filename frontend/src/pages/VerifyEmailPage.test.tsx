import { StrictMode, useLayoutEffect } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import ruRaw from '../i18n/ru.json?raw'
import { waitForFocus } from '../test-focus'
import { unanswered } from '../test-unanswered'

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

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function person(role: string, name = `Anna ${role}`) {
  return json({
    id: role === 'STUDENT' ? '7' : '1',
    name,
    email: 'anna@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: role === 'ADMIN' ? undefined : 'en',
  })
}

type Handler = (init: RequestInit) => Response | Promise<Response>

// A visitor is anonymous until `session` is set; a 201 confirmation signs in a student.
const world: { session?: string; name?: string } = {}

const confirmed = () => {
  world.session = 'STUDENT'
  return json({ id: 7, teacherName: 'Мария' }, 201)
}

function backend(custom: Record<string, Handler> = {}, session?: string) {
  world.session = session
  world.name = undefined
  const routes: Record<string, Handler> = {
    me: () =>
      world.session
        ? person(world.session, world.name)
        : problem(401, 'UNAUTHENTICATED'),
    'student/courses': () => json([]),
    'teacher/courses': () => json({ items: [], total: 0 }),
    languages: () => json([{ code: 'en', content: false }]),
    'email-verifications': confirmed,
    ...custom,
  }
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const handler = routes[path]
    try {
      return Promise.resolve(
        handler ? handler(init) : problem(404, 'NOT_FOUND'),
      )
    } catch (failure) {
      return Promise.reject(failure)
    }
  })
}

const offline = () => {
  throw new TypeError('Failed to fetch')
}

// Answers the calls in order; the last answer repeats.
function inTurn(...answers: Handler[]): Handler {
  let next = 0
  return (init) => answers[Math.min(next++, answers.length - 1)](init)
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    ([url]) => String(url).replace('/api/', '').split('?')[0] === path,
  )
}

const sentTokens = () =>
  calls('email-verifications').map(
    (call) =>
      (
        JSON.parse(String((call[1] as RequestInit).body)) as {
          token: string
        }
      ).token,
  )

function held() {
  let release: (response: Response) => void = () => undefined
  const gate = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { gate, release }
}

// The router's current location and navigate, for the test to read and use.
const router = {} as {
  go: ReturnType<typeof useNavigate>
  location: ReturnType<typeof useLocation>
}
function Probe() {
  const go = useNavigate()
  const location = useLocation()
  useLayoutEffect(() => {
    Object.assign(router, { go, location })
  })
  return null
}

function open(path = '/verify-email#token=abc', strict = false) {
  window.history.replaceState(null, '', path)
  const app = (
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Probe />
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{app}</StrictMode> : app)
}

// Goes to another page in the same tab, the address bar included.
function visit(path: string) {
  window.history.replaceState(null, '', path)
  act(() => void router.go(path))
}

function changeFragment(fragment: string) {
  act(() => {
    window.history.replaceState(null, '', `/verify-email${fragment}`)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

const title = () =>
  screen.getByRole('heading', { level: 1, name: en.verifyEmail.title })
const tryAgain = () => screen.getByRole('button', { name: en.ui.tryAgain })
const signInLink = () => screen.getByRole('link', { name: en.join.signIn })
const cabinetLink = () => screen.getByRole('link', { name: en.join.cabinet })
const joinedText = (name = 'Мария') =>
  en.join.joined.replace('{{teacher}}', name)

// The student cabinet of the new account, with its title focused.
async function expectStudentCabinet() {
  const heading = await screen.findByRole('heading', {
    level: 1,
    name: en.cabinet.student,
  })
  await waitForFocus(heading)
  expect(router.location.pathname).toBe('/student')
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
  await setUiLanguage('en')
})

test('[web-auth/R12-S1] A visitor confirms and lands in the student cabinet', async () => {
  for (const [code, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    await setUiLanguage(code)
    backend()

    // when
    const view = open()

    // then
    const status = text.join.joined.replace('{{teacher}}', 'Мария')
    expect(await screen.findByText(status)).toBeTruthy()
    const heading = screen.getByRole('heading', {
      level: 1,
      name: text.cabinet.student,
    })
    await waitForFocus(heading)
    expect(router.location.pathname).toBe('/student')
    expect(screen.getAllByText(status)).toHaveLength(1)
    expect(calls('me')).toHaveLength(2)
    // gone after a reload: the history entry holds no state
    await waitFor(() => expect(router.location.state).toBeNull())
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S2] The token is sent once and only in the body', async () => {
  // given a held request under strict mode
  const gate = held()
  backend({ 'email-verifications': () => gate.gate })
  const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
    (name) => vi.spyOn(console, name),
  )

  // when
  open('/verify-email#token=abc', true)
  await waitFor(() => expect(sentTokens()).toHaveLength(1))

  // then
  await act(async () => {})
  expect(sentTokens()).toEqual(['abc'])
  const init = calls('email-verifications')[0][1] as RequestInit
  expect(init.method).toBe('POST')
  expect(JSON.parse(String(init.body))).toEqual({ token: 'abc' })
  expect(init.signal?.aborted ?? false).toBe(false)
  expect(window.location.pathname).toBe('/verify-email')
  expect(window.location.hash).toBe('')
  for (const [url] of fetchMock.mock.calls) {
    expect(String(url)).not.toContain('abc')
  }

  // when it answers 201
  world.session = 'STUDENT'
  gate.release(json({ id: 7, teacherName: 'Мария' }, 201))

  // then
  await expectStudentCabinet()
  expect(sentTokens()).toEqual(['abc'])
  expect(JSON.stringify(logs.flatMap((spy) => spy.mock.calls))).not.toContain(
    'abc',
  )
})

test('[web-auth/R12-S3] The request waits for the session check', async () => {
  // given a held session check
  const me = held()
  const gate = held()
  backend({
    me: () => me.gate,
    'email-verifications': () => gate.gate,
  })

  // when
  open()

  // then
  expect(title()).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(window.location.hash).toBe('')
  await act(async () => {})
  expect(sentTokens()).toEqual([])

  // when the check answers 401
  me.release(problem(401, 'UNAUTHENTICATED'))

  // then
  await waitFor(() => expect(sentTokens()).toEqual(['abc']))
  await act(async () => {})
  expect(sentTokens()).toEqual(['abc'])
})

test('[web-auth/R12-S4] Loading has no time limit', async () => {
  // given
  vi.useFakeTimers()
  backend({ 'email-verifications': (init) => unanswered(init.signal) })

  // when the request is sent and more than 10 seconds pass, up to just before the limit
  open()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(sentTokens()).toEqual(['abc'])
  await act(() => vi.advanceTimersByTimeAsync(29_999))

  // then
  expect(screen.getByRole('main').textContent).toBe(
    `${en.verifyEmail.title}${en.ui.loading}`,
  )
  expect(document.activeElement).toBe(document.body)
  const init = calls('email-verifications')[0][1] as RequestInit
  expect(init.signal?.aborted ?? false).toBe(false)

  // when 30 seconds pass
  await act(() => vi.advanceTimersByTimeAsync(1))

  // then
  expect(init.signal?.aborted).toBe(true)
  expect(sentTokens()).toEqual(['abc'])
  expect(document.activeElement).toBe(title())
  expect(screen.getByRole('alert').textContent).toBe(en.errors.timeout)
  expect(tryAgain().className).toMatch(/secondary/)
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(sentTokens()).toEqual(['abc'])

  // when the language is switched
  const requests = fetchMock.mock.calls.length
  fireEvent.change(
    screen.getByRole('combobox', { name: en.uiLanguage.label }),
    { target: { value: 'ru' } },
  )
  await act(() => vi.advanceTimersByTimeAsync(0))

  // then
  expect(screen.getByRole('alert').textContent).toBe(ru.errors.timeout)
  expect(fetchMock.mock.calls).toHaveLength(requests)
})

test('[web-auth/R12-S5] A link without a token', async () => {
  for (const session of [undefined, 'TEACHER']) {
    for (const path of [
      '/verify-email',
      '/verify-email#token=',
      '/verify-email#x',
    ]) {
      // given / when
      backend({}, session)
      const view = open(path)

      // then
      expect((await screen.findByRole('alert')).textContent).toBe(
        en.verifyEmail.incompleteLink,
      )
      expect(sentTokens(), path).toEqual([])
      expect(document.activeElement).toBe(document.body)
      if (session) {
        expect(cabinetLink().getAttribute('href')).toBe('/teacher')
      } else {
        expect(signInLink().getAttribute('href')).toBe('/login')
      }
      view.unmount()
      fetchMock.mockClear()
    }
  }
  await setUiLanguage('ru')
  backend()
  open('/verify-email')
  expect((await screen.findByRole('alert')).textContent).toBe(
    ru.verifyEmail.incompleteLink,
  )
})

test('[web-auth/R12-S6] A signed-in person is switched to the new account', async () => {
  for (const session of ['TEACHER', 'STUDENT']) {
    // given
    const gate = held()
    backend({ 'email-verifications': () => gate.gate }, session)
    const paths: string[] = []

    // when
    const view = open()
    await waitFor(() => expect(sentTokens()).toEqual(['abc']))
    const observer = new MutationObserver(() =>
      paths.push(router.location.pathname),
    )
    observer.observe(document.body, { childList: true, subtree: true })
    world.session = 'STUDENT'
    world.name = 'Boris New'
    gate.release(json({ id: 7, teacherName: 'Мария' }, 201))

    // then
    expect(await screen.findByText(joinedText())).toBeTruthy()
    await expectStudentCabinet()
    expect(paths).not.toContain('/teacher')
    expect(sentTokens()).toEqual(['abc'])
    observer.disconnect()
    // the Profile menu names the new account, also when the role is unchanged
    fireEvent.click(screen.getByRole('button', { name: en.header.profile }))
    expect(screen.getByText('Boris New')).toBeTruthy()
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S7] A 201 without a usable teacherName', async () => {
  const bodies: Array<() => BodyInit> = [
    () => JSON.stringify({ id: 7 }),
    () => JSON.stringify({ id: 7, teacherName: '' }),
    () => JSON.stringify({ id: 7, teacherName: 5 }),
    () => 'not json',
    () =>
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"id":7,'))
          controller.error(new TypeError('network error'))
        },
      }),
  ]
  for (const body of bodies) {
    // given
    backend({
      'email-verifications': () => {
        world.session = 'STUDENT'
        return new Response(body(), { status: 201 })
      },
    })
    const view = open()

    // then
    await expectStudentCabinet()
    await act(async () => {})
    expect(screen.queryByText(/You joined/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(sentTokens()).toEqual(['abc'])
    // the entry was replaced: going back leaves no verification page behind
    act(() => void router.go(-1))
    expect(router.location.pathname).toBe('/student')
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S8] The session load fails after a 201', async () => {
  for (const recovered of ['STUDENT', undefined]) {
    // given: /me fails after the confirmation, then is held on retry
    const retry = held()
    backend({
      me: inTurn(
        () => problem(401, 'UNAUTHENTICATED'),
        () => problem(500, 'INTERNAL_ERROR'),
        () => retry.gate,
        () => (recovered ? person(recovered) : problem(401, 'UNAUTHENTICATED')),
      ),
    })

    // when
    const view = open()

    // then
    expect(await screen.findByText(en.startup.error)).toBeTruthy()
    await waitForFocus(title())

    // when the retry runs
    fireEvent.click(tryAgain())

    // then
    expect(screen.getByText(en.startup.error)).toBeTruthy()
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true')

    // when the backend answers
    retry.release(
      recovered ? person(recovered) : problem(401, 'UNAUTHENTICATED'),
    )

    // then
    if (recovered) {
      expect(await screen.findByText(joinedText())).toBeTruthy()
      await expectStudentCabinet()
    } else {
      expect(
        await screen.findByRole('heading', { name: en.login.title }),
      ).toBeTruthy()
      expect(router.location.pathname).toBe('/login')
    }
    expect(sentTokens()).toEqual(['abc'])
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S9] A dead link', async () => {
  for (const [status, code] of [
    [410, 'LINK_INVALID'],
    [400, 'VALIDATION_FAILED'],
  ] as const) {
    for (const [language, text] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      for (const session of [undefined, 'STUDENT']) {
        // given
        await setUiLanguage(language)
        backend({ 'email-verifications': () => problem(status, code) }, session)

        // when
        const view = open()

        // then
        const alert = await screen.findByRole('alert')
        expect(alert.textContent).toBe(
          session
            ? text.verifyEmail.linkInvalidSignedIn
            : text.verifyEmail.linkInvalid,
        )
        await waitForFocus(
          screen.getByRole('heading', { name: text.verifyEmail.title }),
        )
        expect(
          screen.queryByRole('button', { name: text.ui.tryAgain }),
        ).toBeNull()
        const link = screen.getByRole('link', {
          name: session ? text.join.cabinet : text.join.signIn,
        })
        expect(link.getAttribute('href')).toBe(session ? '/student' : '/login')
        expect(router.location.pathname).toBe('/verify-email')
        view.unmount()
        fetchMock.mockClear()
      }
    }
  }
  // the raw file holds the non-breaking space after «у»
  expect(ruRaw).toContain('Попросите у\\u00a0учителя')
  expect(en.verifyEmail.linkInvalidSignedIn).not.toContain('sign in')
  expect(ru.verifyEmail.linkInvalidSignedIn).not.toContain('войдите')
})

test('[web-auth/R12-S10] The email got an account meanwhile', async () => {
  for (const session of [undefined, 'TEACHER']) {
    // given
    backend(
      { 'email-verifications': () => problem(409, 'EMAIL_TAKEN') },
      session,
    )

    // when
    const view = open()

    // then
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.errors.EMAIL_TAKEN,
    )
    await waitForFocus(title())
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    expect((session ? cabinetLink() : signInLink()).getAttribute('href')).toBe(
      session ? '/teacher' : '/login',
    )
    view.unmount()
  }
})

test('[web-auth/R12-S11] A failure can be retried', async () => {
  const runs: Array<[Handler, string]> = [
    [() => problem(429, 'RATE_LIMITED'), en.errors.RATE_LIMITED],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
    [offline, en.errors.generic],
  ]
  for (const [failure, message] of runs) {
    // given
    const gate = held()
    backend({ 'email-verifications': inTurn(failure, () => gate.gate) })
    const view = open()
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    await waitForFocus(title())
    expect(tryAgain().className).toMatch(/secondary/)
    tryAgain().focus()

    // when
    fireEvent.click(tryAgain())

    // then
    expect(document.activeElement).toBe(title())
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await waitFor(() => expect(sentTokens()).toEqual(['abc', 'abc']))
    gate.release(problem(410, 'LINK_INVALID'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.verifyEmail.linkInvalid,
    )
    await waitForFocus(title())
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S12] A retry after a lost answer', async () => {
  // given
  backend({
    'email-verifications': inTurn(offline, () => problem(410, 'LINK_INVALID')),
  })
  open()
  await screen.findByRole('alert')

  // when
  fireEvent.click(tryAgain())

  // then
  expect(await screen.findByText(en.verifyEmail.linkInvalid)).toBeTruthy()
  expect(signInLink().getAttribute('href')).toBe('/login')
})

test('[web-auth/R12-S13] A new link on the open page', async () => {
  const runs: Array<[string, Handler, string]> = [
    [
      '#token=abc',
      () => problem(410, 'LINK_INVALID'),
      en.verifyEmail.linkInvalid,
    ],
    ['#token=abc', () => problem(409, 'EMAIL_TAKEN'), en.errors.EMAIL_TAKEN],
    [
      '#token=abc',
      () => problem(500, 'INTERNAL_ERROR'),
      en.errors.INTERNAL_ERROR,
    ],
    ['', () => problem(500, 'INTERNAL_ERROR'), en.verifyEmail.incompleteLink],
  ]
  for (const [fragment, first, message] of runs) {
    // given
    const gate = held()
    backend({
      'email-verifications': fragment
        ? inTurn(first, () => gate.gate)
        : () => gate.gate,
    })
    const view = open(`/verify-email${fragment}`)
    await screen.findByText(message)
    const before = sentTokens().length
    const run = `${fragment} ${message}`

    // when the same token comes again
    if (fragment) {
      changeFragment(fragment)
      // then
      expect(window.location.hash).toBe('')
      expect(screen.getByText(message), run).toBeTruthy()
      expect(sentTokens()).toHaveLength(before)
    }

    // when another token comes
    title().blur()
    changeFragment('#token=def')

    // then
    expect(window.location.hash).toBe('')
    expect(screen.queryByText(message), run).toBeNull()
    expect(screen.queryByRole('link'), run).toBeNull()
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await waitForFocus(title())
    await waitFor(() => expect(sentTokens()).toHaveLength(before + 1))
    expect(sentTokens().at(-1)).toBe('def')

    // when a fragment without a token comes to a settled view
    gate.release(problem(410, 'LINK_INVALID'))
    await screen.findByText(en.verifyEmail.linkInvalid)
    title().blur()
    changeFragment('#token=')

    // then
    expect(screen.getByRole('alert').textContent).toBe(
      en.verifyEmail.incompleteLink,
    )
    await waitForFocus(title())
    expect(sentTokens()).toHaveLength(before + 1)
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S14] A new link while a request runs', async () => {
  for (const [status, code] of [
    [410, 'LINK_INVALID'],
    [409, 'EMAIL_TAKEN'],
    [500, 'INTERNAL_ERROR'],
  ] as const) {
    // given the request of "abc" is held
    const first = held()
    const second = held()
    backend({
      'email-verifications': inTurn(
        () => first.gate,
        () => second.gate,
      ),
    })
    const view = open()
    await waitFor(() => expect(sentTokens()).toEqual(['abc']))

    // when
    changeFragment('#token=def')

    // then
    expect(window.location.hash).toBe('')
    await act(async () => {})
    expect(sentTokens()).toEqual(['abc'])
    expect(screen.getByText(en.ui.loading)).toBeTruthy()

    // when it fails
    first.release(problem(status, code))

    // then
    await waitFor(() => expect(sentTokens()).toEqual(['abc', 'def']))
    expect(screen.queryByRole('alert')).toBeNull()
    second.release(problem(429, 'RATE_LIMITED'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.errors.RATE_LIMITED,
    )
    view.unmount()
    fetchMock.mockClear()
  }

  for (const meFails of [false, true]) {
    // given a 201, in the second run with a failed session load
    const gate = held()
    backend({
      'email-verifications': () => gate.gate,
      me: inTurn(
        () => problem(401, 'UNAUTHENTICATED'),
        () => (meFails ? problem(500, 'INTERNAL_ERROR') : person('STUDENT')),
        () => person('STUDENT'),
      ),
    })
    const view = open()
    await waitFor(() => expect(sentTokens()).toEqual(['abc']))
    changeFragment('#token=def')

    // when
    gate.release(json({ id: 7, teacherName: 'Мария' }, 201))
    if (meFails) {
      await screen.findByText(en.startup.error)
      fireEvent.click(tryAgain())
    }

    // then
    expect(await screen.findByText(joinedText())).toBeTruthy()
    await expectStudentCabinet()
    expect(sentTokens()).toEqual(['abc'])
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S15] A language switch sends nothing', async () => {
  const runs: Array<[Handler, () => string, () => string]> = [
    [
      () => problem(429, 'RATE_LIMITED'),
      () => en.errors.RATE_LIMITED,
      () => ru.errors.RATE_LIMITED,
    ],
    [
      () => problem(410, 'LINK_INVALID'),
      () => en.verifyEmail.linkInvalid,
      () => ru.verifyEmail.linkInvalid,
    ],
    [
      () => new Promise<Response>(() => undefined),
      () => en.ui.loading,
      () => ru.ui.loading,
    ],
  ]
  for (const [answer, before, after] of runs) {
    // given
    await setUiLanguage('en')
    backend({ 'email-verifications': answer })
    const view = open()
    await screen.findByText(before())
    await waitFor(() => expect(sentTokens()).toEqual(['abc']))

    // when
    fireEvent.change(
      screen.getByRole('combobox', { name: en.uiLanguage.label }),
      { target: { value: 'ru' } },
    )

    // then
    expect(await screen.findByText(after())).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: ru.verifyEmail.title }),
    ).toBeTruthy()
    await act(async () => {})
    expect(sentTokens()).toEqual(['abc'])
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S16] The session check fails first', async () => {
  for (const failure of [offline, () => problem(500, 'INTERNAL_ERROR')]) {
    // given
    const retry = held()
    backend({
      me: inTurn(
        failure,
        () => retry.gate,
        () => person('STUDENT'),
      ),
      'email-verifications': () => new Promise<Response>(() => undefined),
    })
    const view = open()

    // then
    expect(await screen.findByText(en.startup.error)).toBeTruthy()
    expect(title()).toBeTruthy()
    expect(sentTokens()).toEqual([])

    // when the retry runs
    tryAgain().focus()
    fireEvent.click(tryAgain())

    // then
    expect(screen.getByText(en.startup.error)).toBeTruthy()
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true')
    expect(sentTokens()).toEqual([])

    // when the backend recovers
    retry.release(problem(401, 'UNAUTHENTICATED'))

    // then
    await waitFor(() => expect(sentTokens()).toEqual(['abc']))
    await waitForFocus(title())
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-auth/R12-S18] Leaving the page does not drop the session', async () => {
  // given
  const gate = held()
  backend({ 'email-verifications': () => gate.gate })
  open()
  await waitFor(() => expect(sentTokens()).toEqual(['abc']))

  // when the visitor leaves and the request then answers 201
  visit('/login')
  await screen.findByRole('heading', { name: en.login.title })
  world.session = 'STUDENT'
  gate.release(json({ id: 7, teacherName: 'Мария' }, 201))
  await waitFor(() => expect(calls('me')).toHaveLength(2))
  await act(async () => {})

  // then the request was not cancelled, and the login page stays
  const init = calls('email-verifications')[0][1] as RequestInit
  expect(init.signal?.aborted ?? false).toBe(false)
  expect(router.location.pathname).toBe('/login')

  // when
  visit('/')

  // then
  expect(
    await screen.findByRole('heading', { name: en.cabinet.student }),
  ).toBeTruthy()
  expect(router.location.pathname).toBe('/student')
})

test('[web-auth/R12-S19] Late answers of the replaced session change nothing', async () => {
  for (const pending of ['request', 'logout'] as const) {
    // given a signed-in teacher with a held request
    const gate = held()
    backend(
      pending === 'request'
        ? { 'teacher/courses': () => gate.gate }
        : { 'auth/logout': () => gate.gate },
      'TEACHER',
    )
    const view = open('/teacher')
    await screen.findByRole('button', { name: en.header.profile })
    if (pending === 'logout') {
      fireEvent.click(screen.getByRole('button', { name: en.header.profile }))
      fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
      await waitFor(() => expect(calls('auth/logout')).toHaveLength(1))
    } else {
      await waitFor(() => expect(calls('teacher/courses')).toHaveLength(1))
    }

    // when the link is opened in the same tab, then the old answer arrives
    visit('/verify-email#token=abc')
    await expectStudentCabinet()
    gate.release(
      pending === 'request'
        ? problem(401, 'UNAUTHENTICATED')
        : new Response(null, { status: 204 }),
    )
    await act(async () => {})
    await act(async () => {})

    // then
    expect(router.location.pathname).toBe('/student')
    expect(screen.queryByText(en.login.sessionEnded)).toBeNull()
    expect(screen.queryByText(en.header.logoutError)).toBeNull()
    expect(
      screen.getByRole('heading', { name: en.cabinet.student }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: en.header.profile })).toBeTruthy()
    view.unmount()
    fetchMock.mockClear()
  }
})
