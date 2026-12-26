import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StrictMode } from 'react'
import { BrowserRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setUiLanguage } from './i18n'
import { App } from './App'
import en from './i18n/en.json'
import ru from './i18n/ru.json'
import { setWide } from './test-viewport'
import { waitForFocus } from './test-focus'
import buttonStyles from './ui/Button.module.css'

// jsdom has no layout: the menu's placement would find its opener off screen. Placement
// is checked in the browser (e2e/rail.spec.ts).
vi.mock('./ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function userResponse(role: string, name = 'Anna Smith') {
  return new Response(
    JSON.stringify({
      id: '1',
      name,
      email: 'a@example.com',
      role,
      timeZone: 'UTC',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

function problem(
  status: number,
  code: string,
  errors?: Array<{ field: string; code: string }>,
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

// `wide` is the layout: false below 64rem (the header), true at 64rem and wider (the rail).
function open(path: string, wide = false) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

test('[web-auth/R2-S1] Anonymous user opening a cabinet goes to login', async () => {
  // given
  fetchMock.mockResolvedValue(problem(401, 'UNAUTHENTICATED'))

  // when
  open('/teacher')

  // then
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()
  expect(screen.queryByText(en.rail.courses)).toBeNull()
})

test.each([true, false])(
  '[web-content-structure/R1-S2] The teacher lands on Courses at /teacher; the admin and the student have no Courses item (wide: %s)',
  async (wide) => {
    setWide(wide)
    fetchMock.mockResolvedValueOnce(userResponse('TEACHER'))
    const teacher = open('/', wide)
    const nav = await screen.findByRole('navigation', { name: en.rail.label })
    const link = within(nav).getByRole('link', { name: en.rail.courses })
    expect(link.getAttribute('href')).toBe('/teacher')
    expect(link.getAttribute('aria-current')).toBe('page')
    teacher.unmount()

    for (const role of ['ADMIN', 'STUDENT']) {
      fetchMock.mockResolvedValueOnce(userResponse(role))
      const view = open('/', wide)
      const rail = await screen.findByRole('navigation', {
        name: en.rail.label,
      })
      expect(
        within(rail).queryByRole('link', { name: en.rail.courses }),
        role,
      ).toBeNull()
      view.unmount()
    }
  },
)

test('[web-auth/R2-S2] Root path sends each role to its cabinet', async () => {
  const cases = [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
    ['STUDENT', en.cabinet.student],
  ]
  for (const [role, title] of cases) {
    // given
    fetchMock.mockResolvedValueOnce(userResponse(role))

    // when
    const view = open('/')

    // then
    const heading = await screen.findByRole('heading', { name: title })
    expect(heading, role).toBeTruthy()
    view.unmount()
  }
})

test('[web-auth/R2-S3] Root path sends an anonymous user to login', async () => {
  // given
  fetchMock.mockResolvedValue(problem(401, 'UNAUTHENTICATED'))

  // when
  open('/')

  // then
  expect(
    await screen.findByRole('heading', { name: en.login.title }),
  ).toBeTruthy()
})

test("[web-auth/R2-S4] Another role's cabinet sends the user to their own", async () => {
  // given
  fetchMock.mockResolvedValue(userResponse('TEACHER'))

  // when
  open('/admin')

  // then
  expect(
    await screen.findByRole('heading', { name: en.rail.courses }),
  ).toBeTruthy()
  expect(screen.queryByText(en.rail.teachers)).toBeNull()
})

test("[web-auth/R2-S4] A student on the lesson page's address is sent to the student cabinet", async () => {
  // given
  fetchMock.mockResolvedValue(userResponse('STUDENT'))

  // when
  open('/teacher/courses/c1/lessons/l1')

  // then
  expect(
    await screen.findByRole('heading', { name: en.cabinet.student }),
  ).toBeTruthy()
})

test('[web-auth/R2-S5] Logged-in user opening login goes to the cabinet', async () => {
  // given
  fetchMock.mockResolvedValue(userResponse('STUDENT'))

  // when
  open('/login')

  // then
  expect(
    await screen.findByRole('heading', { name: en.cabinet.student }),
  ).toBeTruthy()
  expect(screen.queryByRole('heading', { name: en.login.title })).toBeNull()
})

test('[web-auth/R2-S6] Nothing is shown before the user is known', async () => {
  // given
  fetchMock.mockReturnValue(new Promise(() => undefined))

  // when
  open('/teacher')

  // then
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByText(en.rail.courses)).toBeNull()
  expect(screen.queryByRole('heading', { name: en.login.title })).toBeNull()
})

test('[web-client/R31-S5] Each startup guard shows localized plain loading text', async () => {
  // given
  fetchMock.mockReturnValue(new Promise(() => undefined))

  try {
    for (const [language, copy] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      await setUiLanguage(language)
      for (const path of ['/teacher', '/profile', '/login', '/']) {
        // when
        const view = open(path)
        const main = screen.getByRole('main')

        // then
        const paragraph = main.firstElementChild
        expect(main.childNodes, path).toHaveLength(1)
        expect(paragraph?.tagName, path).toBe('P')
        expect(paragraph?.childNodes, path).toHaveLength(1)
        expect(paragraph?.firstChild?.nodeType, path).toBe(Node.TEXT_NODE)
        expect(paragraph?.textContent, path).toBe(copy.ui.loading)
        expect(within(main).queryByRole('status'), path).toBeNull()
        expect(within(main).queryByRole('alert'), path).toBeNull()
        view.unmount()
      }
    }
  } finally {
    cleanup()
    await setUiLanguage('en')
  }
})

test('[web-client/R31-S4] A startup retry stays outside its alert and repeats the check', async () => {
  // given
  fetchMock
    .mockResolvedValueOnce(problem(500, 'INTERNAL_ERROR'))
    .mockResolvedValueOnce(userResponse('TEACHER'))
    .mockResolvedValueOnce(Response.json({ items: [], total: 0 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))

  // when
  open('/teacher')
  const alert = await screen.findByRole('alert')
  const retry = screen.getByRole('button', { name: en.ui.tryAgain })

  // then
  expect(alert.textContent).toBe(en.startup.error)
  expect(alert.contains(retry)).toBe(false)
  fireEvent.click(retry)
  expect(
    await screen.findByRole('heading', { name: en.rail.courses }),
  ).toBeTruthy()
  // the check, then the Courses page's list and its live-session read
  expect(await screen.findByText(en.courses.empty)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(4)
})

test('[web-auth/R2-S7] Failure to load the user is not a logout', async () => {
  const failures: Array<[string, () => Promise<Response>]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', async () => problem(500, 'INTERNAL_ERROR')],
  ]
  for (const [name, fail] of failures) {
    // given
    fetchMock.mockImplementationOnce(fail)
    fetchMock.mockResolvedValueOnce(userResponse('TEACHER'))

    // when
    const view = open('/teacher')

    // then
    expect(await screen.findByText(en.startup.error), name).toBeTruthy()
    expect(screen.queryByRole('heading', { name: en.login.title })).toBeNull()

    // when the backend has recovered
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

    // then
    expect(
      await screen.findByRole('heading', { name: en.rail.courses }),
      name,
    ).toBeTruthy()
    view.unmount()
  }
})

test.each([
  ['no id', { name: 'Anna', role: 'TEACHER' }],
  ['an unknown role', { id: '1', name: 'Anna', role: 'GUEST' }],
  ['no name', { id: '1', role: 'TEACHER' }],
])(
  '[web-auth/R2-S7] A 200 that is not a user is the startup error (%s)',
  async (_, body) => {
    // given
    fetchMock.mockResolvedValueOnce(Response.json(body))
    fetchMock.mockResolvedValueOnce(userResponse('TEACHER'))

    // when
    open('/teacher')

    // then
    expect(await screen.findByText(en.startup.error)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: en.login.title })).toBeNull()

    // when the backend has recovered
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

    // then
    expect(
      await screen.findByRole('heading', { name: en.rail.courses }),
    ).toBeTruthy()
  },
)

// The first check fails; each retry is held until `answer` gives it a response.
function heldStartup() {
  const held: Array<(response: Response) => void> = []
  let checks = 0
  fetchMock.mockImplementation((url: string) => {
    if (!url.endsWith('/api/me')) {
      return Promise.resolve(Response.json({ items: [], total: 0 }))
    }
    checks += 1
    if (checks === 1) {
      return Promise.resolve(problem(500, 'INTERNAL_ERROR'))
    }
    return new Promise<Response>((resolve) => held.push(resolve))
  })
  return {
    checks: () => checks,
    answer: (response: Response) =>
      act(async () => {
        held.shift()!(response)
      }),
  }
}

async function startupError() {
  const retry = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.ui.tryAgain,
  })
  return { retry, alert: screen.getByRole('alert') }
}

function heading() {
  return within(screen.getByRole('main')).getByRole('heading', { level: 1 })
}

test.each(['/teacher', '/', '/login'])(
  '[web-auth/R2-S7] A pending and a failed startup retry keep the error and the button; a success focuses the h1 (%s)',
  async (path) => {
    // given
    const backend = heldStartup()
    open(path)
    const { retry, alert } = await startupError()
    expect(alert.textContent).toBe(en.startup.error)
    expect(retry.classList.contains(buttonStyles.secondary)).toBe(true)
    const expectPending = () => {
      expect(screen.getByRole('alert')).toBe(alert)
      expect(screen.queryByText(en.ui.loading)).toBeNull()
      expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(retry)
      expect(retry.getAttribute('aria-disabled')).toBe('true')
      expect(retry.disabled).toBe(false)
      expect(document.activeElement).toBe(retry)
    }

    // when: a press, and another one while it is pending
    retry.focus()
    fireEvent.click(retry)
    expectPending()
    fireEvent.click(retry)

    // then
    expect(backend.checks()).toBe(2)

    // when it fails too
    await backend.answer(problem(500, 'INTERNAL_ERROR'))

    // then
    expect(retry.getAttribute('aria-disabled')).toBeNull()
    expect(screen.getByRole('alert')).toBe(alert)
    expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(retry)
    expect(document.activeElement).toBe(retry)

    // when the next retry succeeds
    fireEvent.click(retry)
    expectPending()
    await backend.answer(userResponse('TEACHER'))

    // then the teacher's page has focus on its h1
    await screen.findByText(en.courses.empty)
    expect(heading().textContent).toBe(en.rail.courses)
    await waitForFocus(heading)
  },
)

test.each(['/login', '/', '/teacher'])(
  '[web-auth/R2-S7] A startup retry answered 401 opens the login page with focus on its h1 (%s)',
  async (path) => {
    // given
    const backend = heldStartup()
    open(path)
    const { retry } = await startupError()
    retry.focus()
    fireEvent.click(retry)

    // when
    await backend.answer(problem(401, 'UNAUTHENTICATED'))

    // then
    await screen.findByRole('heading', { name: en.login.title })
    await waitForFocus(heading)
  },
)

test('[web-auth/R2-S7] A startup retry keeps focus that the person moved meanwhile', async () => {
  // given a pending retry on the login page, whose header stays
  const backend = heldStartup()
  open('/login')
  const { retry } = await startupError()
  retry.focus()
  fireEvent.click(retry)
  const language = screen.getByRole('combobox', { name: en.uiLanguage.label })
  language.focus()

  // when
  await backend.answer(problem(401, 'UNAUTHENTICATED'))

  // then
  await screen.findByRole('heading', { name: en.login.title })
  expect(document.activeElement).toBe(language)
})

test('[web-auth/R2-S7] A startup retry moves no focus to the h1 when the person went Back meanwhile', async () => {
  // given a pending retry on a page with an earlier entry in the history; the path check
  // reads window.location, which MemoryRouter does not move
  window.history.pushState(null, '', '/teacher')
  window.history.pushState(null, '', '/teacher/students')
  try {
    const backend = heldStartup()
    setWide(false)
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    const { retry } = await startupError()
    retry.focus()
    fireEvent.click(retry)

    // when
    await act(async () => window.history.back())
    await waitFor(() => expect(window.location.pathname).toBe('/teacher'))
    await backend.answer(userResponse('TEACHER'))

    // then the earlier page opens and its h1 takes no focus
    await screen.findByText(en.courses.empty)
    expect(heading().textContent).toBe(en.rail.courses)
    expect(document.activeElement).not.toBe(heading())
  } finally {
    window.history.replaceState(null, '', '/')
  }
})

test('[web-auth/R2-S7] Under StrictMode a startup retry still focuses the h1, and only once', async () => {
  // given
  const backend = heldStartup()
  setWide(true)
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/teacher']}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  )
  // StrictMode sends the first check twice and drops the first answer
  await act(async () => undefined)
  await backend.answer(problem(500, 'INTERNAL_ERROR'))
  const { retry } = await startupError()
  retry.focus()
  fireEvent.click(retry)
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')

  // when
  await backend.answer(userResponse('TEACHER'))

  // then
  await screen.findByText(en.courses.empty)
  await waitForFocus(heading)
  expect(focus.mock.contexts.filter((item) => item === heading())).toHaveLength(
    1,
  )
  focus.mockRestore()
})

async function openProfileMenu() {
  const trigger = await screen.findByRole('button', { name: en.header.profile })
  fireEvent.click(trigger)
  return screen.getByRole('menu')
}

test("[web-auth/R3-S1] Cabinet shows the role and the user's name in the Profile menu", async () => {
  fetchMock.mockResolvedValue(userResponse('TEACHER', 'Anna Smith'))
  open('/teacher')

  expect(
    await screen.findByRole('heading', { level: 1, name: en.rail.courses }),
  ).toBeTruthy()
  const menu = await openProfileMenu()
  expect(menu.getAttribute('aria-labelledby')).toBeTruthy()
  expect(screen.getByText('Anna Smith')).toBeTruthy()
  expect(
    within(menu).getByRole('menuitem', { name: en.header.profile }),
  ).toBeTruthy()
  expect(
    within(menu).getByRole('menuitem', { name: en.header.logout }),
  ).toBeTruthy()
})

test('[web-auth/R3-S2] The Profile menu link opens the profile', async () => {
  fetchMock.mockResolvedValue(userResponse('ADMIN'))
  open('/admin')

  await openProfileMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.profile }))

  expect(
    await screen.findByRole('heading', { name: en.profile.title }),
  ).toBeTruthy()
})

// Answers each API path with the given response factory; anything else is a 401 problem.
function backend(routes: Record<string, () => Promise<Response> | Response>) {
  fetchMock.mockImplementation((url: string) => {
    const handler = { 'student/courses': () => Response.json([]), ...routes }[
      url.replace('/api/', '')
    ]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function loginCalls() {
  return fetchMock.mock.calls.filter(([url]) => url === '/api/auth/login')
}

async function submitLogin(email = 'a@example.com', password = 'secret-pass') {
  fireEvent.change(await screen.findByLabelText(en.login.email), {
    target: { value: email },
  })
  fireEvent.change(screen.getByLabelText(en.login.password), {
    target: { value: password },
  })
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
}

function expectFormReset(email = 'a@example.com') {
  expect(
    (screen.getByLabelText(en.login.email) as HTMLInputElement).value,
  ).toBe(email)
  expect(
    (screen.getByLabelText(en.login.password) as HTMLInputElement).value,
  ).toBe('')
}

test('[web-auth/R1-S2] Wrong credentials show the translated message', async () => {
  // given
  backend({ 'auth/login': () => problem(401, 'INVALID_CREDENTIALS') })
  open('/login')

  // when
  await submitLogin()

  // then
  expect(await screen.findByText(en.errors.INVALID_CREDENTIALS)).toBeTruthy()
  expectFormReset()
})

test('[web-client/R31-S3] A login error appears as an alert in the login form', async () => {
  // given
  backend({ 'auth/login': () => problem(401, 'INVALID_CREDENTIALS') })
  open('/login')

  // when
  await submitLogin()

  // then
  const form = screen.getByLabelText(en.login.email).closest('form')!
  expect((await within(form).findByRole('alert')).textContent).toBe(
    en.errors.INVALID_CREDENTIALS,
  )
})

test('[web-auth/R1-S9] Too many login attempts', async () => {
  // given
  backend({
    'auth/login': () =>
      new Response(JSON.stringify({ status: 429, code: 'RATE_LIMITED' }), {
        status: 429,
        headers: {
          'Content-Type': 'application/problem+json',
          'Retry-After': '120',
        },
      }),
  })
  try {
    for (const [language, copy, banner] of [
      ['en', en, 'Too many requests. Try again in a few minutes.'],
      ['ru', ru, 'Слишком много запросов. Попробуйте через несколько минут.'],
    ] as const) {
      await setUiLanguage(language)
      fetchMock.mockClear()
      const view = open('/login')
      const email = await screen.findByLabelText<HTMLInputElement>(
        copy.login.email,
      )
      const password = screen.getByLabelText<HTMLInputElement>(
        copy.login.password,
      )
      fireEvent.change(email, { target: { value: 'a@example.com' } })
      fireEvent.change(password, { target: { value: 'secret-pass' } })

      // when
      fireEvent.click(screen.getByRole('button', { name: copy.login.submit }))

      // then
      expect((await screen.findByRole('alert')).textContent).toBe(banner)
      expect(email.value).toBe('a@example.com')
      expect(password.value).toBe('')
      const submit = screen.getByRole<HTMLButtonElement>('button', {
        name: copy.login.submit,
      })
      expect(submit.disabled).toBe(false)
      fireEvent.change(password, { target: { value: 'secret-pass' } })
      fireEvent.click(submit)
      await waitFor(() => expect(loginCalls()).toHaveLength(2))
      await screen.findByRole('button', { name: copy.login.submit })
      view.unmount()
    }
  } finally {
    cleanup()
    await setUiLanguage('en')
  }
})

test('[web-auth/R1-S3] Deactivated account shows its own message', async () => {
  // given
  backend({ 'auth/login': () => problem(401, 'ACCOUNT_DEACTIVATED') })
  open('/login')

  // when
  await submitLogin()

  // then
  expect(await screen.findByText(en.errors.ACCOUNT_DEACTIVATED)).toBeTruthy()
})

test('[web-auth/R1-S4] Form is not sent twice', async () => {
  // given
  backend({ 'auth/login': () => new Promise<Response>(() => undefined) })
  open('/login')
  await submitLogin()
  await waitFor(() => expect(loginCalls()).toHaveLength(1))

  // when the same button, now named by its busy label, is pressed again
  const busy = screen.getByRole<HTMLButtonElement>('button', {
    name: en.login.submitting,
  })
  fireEvent.click(busy)
  fireEvent.submit(busy)

  // then
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(loginCalls()).toHaveLength(1)
})

test('[web-auth/R1-S5] Page explains how to get a link', async () => {
  // given
  backend({})

  // when
  open('/login')

  // then
  const hint = await screen.findByText(en.login.linkHint)
  expect(hint.textContent).toMatch(/ask your teacher or administrator/i)
  expect(hint.textContent).toMatch(/link/i)
  expect(hint.textContent).toContain('Forgot password?')
  expect(hint.textContent).toMatch(
    /if the email does not arrive, ask your teacher or administrator/i,
  )
})

test('[web-auth/R1-S6] Network error or rejected CSRF check', async () => {
  const failures: Array<[string, () => Promise<Response> | Response, string]> =
    [
      [
        'network error',
        () => Promise.reject(new TypeError('Failed to fetch')),
        en.errors.generic,
      ],
      [
        'CSRF_INVALID',
        () => problem(403, 'CSRF_INVALID'),
        en.errors.CSRF_INVALID,
      ],
    ]
  for (const [name, fail, message] of failures) {
    // given
    backend({ 'auth/login': fail })
    const view = open('/login')

    // when
    await submitLogin()

    // then
    expect(await screen.findByText(message), name).toBeTruthy()
    expect(
      (
        screen.getByRole('button', {
          name: en.login.submit,
        }) as HTMLButtonElement
      ).disabled,
      name,
    ).toBe(false)
    view.unmount()
  }
})

test('[web-auth/R1-S6] A login answered 200 with a body that is not a user', async () => {
  // given
  backend({ 'auth/login': () => Response.json({ id: '1', role: 'TEACHER' }) })
  open('/login')

  // when
  await submitLogin()

  // then
  expect((await screen.findByRole('alert')).textContent).toBe(en.errors.generic)
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  expectFormReset()

  // and the form can be submitted again
  await submitLogin()
  await waitFor(() => expect(loginCalls()).toHaveLength(2))
})

test('[web-auth/R4-S2] Logout with an already ended session', async () => {
  // given
  backend({
    me: () => userResponse('STUDENT'),
    'auth/logout': () => problem(401, 'UNAUTHENTICATED'),
  })
  open('/student')
  await openProfileMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))

  // then
  const login = await screen.findByRole('heading', { name: en.login.title })
  await waitFor(() => expect(document.activeElement).toBe(login))
  expect(screen.queryByText(en.login.sessionEnded)).toBeNull()
  expect(screen.queryByText(en.header.logoutError)).toBeNull()
})

test('[web-auth/R4-S3] Logout that fails for another reason', async () => {
  const failures: Array<[string, () => Promise<Response> | Response]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', () => problem(500, 'INTERNAL_ERROR')],
  ]
  for (const [name, fail] of failures) {
    // given
    backend({ me: () => userResponse('STUDENT'), 'auth/logout': fail })
    const view = open('/student')

    // when
    await openProfileMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))

    // then
    expect(await screen.findByText(en.header.logoutError), name).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: en.cabinet.student }),
      name,
    ).toBeTruthy()
    view.unmount()
  }
})

test('[web-client/R31-S2] Logout failures are page alerts', async () => {
  for (const wide of [false, true]) {
    for (const [path, title] of [
      ['/student', en.cabinet.student],
      ['/profile', en.profile.title],
    ]) {
      // given
      backend({
        me: () => userResponse('STUDENT'),
        'auth/logout': () => problem(500, 'INTERNAL_ERROR'),
        languages: () => Response.json([{ code: 'en', content: false }]),
      })
      const view = open(path, wide)

      // when Log out is selected in the Profile menu
      await openProfileMenu()
      const logout = screen.getByRole('menuitem', { name: en.header.logout })
      fireEvent.click(logout)

      // then the alert is inside <main>, under the h1
      const main = screen.getByRole('main')
      const heading = within(main).getByRole('heading', { name: title })
      const alert = await within(main).findByRole('alert')
      expect(alert.textContent).toBe(en.header.logoutError)
      expect(
        heading.compareDocumentPosition(alert) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      view.unmount()
    }
  }
})

test('[web-client/R17-S2] The login form places an email error under the email field', async () => {
  // given
  backend({
    'auth/login': () =>
      problem(400, 'VALIDATION_FAILED', [{ field: 'email', code: 'TOO_LONG' }]),
  })
  open('/login')

  // when
  await submitLogin()

  // then
  expect(await screen.findByText(en.fieldErrors.TOO_LONG)).toBeTruthy()
  const email = screen.getByLabelText(en.login.email)
  expect(email.getAttribute('aria-invalid')).toBe('true')
  expect(
    document.getElementById(email.getAttribute('aria-describedby') ?? '')
      ?.textContent,
  ).toBe(en.fieldErrors.TOO_LONG)
  expect(
    email.closest('form')?.querySelector('[role="status"], [role="alert"]'),
  ).toBeNull()
})

test('[web-client/R17-S2] The login form places a password error under the emptied password field', async () => {
  // given
  backend({
    'auth/login': () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'password', code: 'REQUIRED' },
      ]),
  })
  open('/login')

  // when
  await submitLogin()

  // then
  expect(await screen.findByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  const password = screen.getByLabelText(en.login.password)
  expect(password.getAttribute('aria-invalid')).toBe('true')
  expect((password as HTMLInputElement).value).toBe('')
  await waitFor(() => expect(document.activeElement).toBe(password))
  expect(
    password.closest('form')?.querySelector('[role="status"], [role="alert"]'),
  ).toBeNull()
})

test('[web-client/R29-S3] The login button shows its busy label while the request runs and its idle label after a failure', async () => {
  // given a login request that is held
  let release: (response: Response) => void = () => undefined
  backend({
    'auth/login': () =>
      new Promise<Response>((resolve) => {
        release = resolve
      }),
  })
  open('/login')
  const idle = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.login.submit,
  })
  expect(idle.disabled).toBe(false)
  expect(idle.getAttribute('aria-busy')).toBeNull()

  // when the form is submitted
  await submitLogin()

  // then the same button is found by its busy label, disabled and marked busy
  const busy = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.login.submitting,
  })
  expect(busy).toBe(idle)
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(screen.queryByRole('button', { name: en.login.submit })).toBeNull()

  // and when the request fails it is found by its idle label again
  release(problem(401, 'INVALID_CREDENTIALS'))
  expect(await screen.findByText(en.errors.INVALID_CREDENTIALS)).toBeTruthy()
  const again = screen.getByRole<HTMLButtonElement>('button', {
    name: en.login.submit,
  })
  expect(again.disabled).toBe(false)
  expect(again.getAttribute('aria-busy')).toBeNull()
})

test('[web-client/R29-S7] Starting a login announces nothing and moves no focus, and a field error then takes the focus', async () => {
  // given a login request that is held, submitted from the password field
  let release: (response: Response) => void = () => undefined
  backend({
    'auth/login': () =>
      new Promise<Response>((resolve) => {
        release = resolve
      }),
  })
  open('/login')
  fireEvent.change(await screen.findByLabelText(en.login.email), {
    target: { value: 'a@example.com' },
  })
  const password = screen.getByLabelText<HTMLInputElement>(en.login.password)
  fireEvent.change(password, { target: { value: 'secret-pass' } })
  password.focus()
  const announcers = () =>
    document.querySelectorAll('[role="status"],[role="alert"],[aria-live]')
  const before = announcers().length

  // when the form is submitted
  fireEvent.submit(password.closest('form')!)
  await waitFor(() => expect(loginCalls()).toHaveLength(1))
  await screen.findByRole('button', { name: en.login.submitting })

  // then nothing was announced, both fields are disabled and no other control has focus
  expect(announcers()).toHaveLength(before)
  const email = screen.getByLabelText<HTMLInputElement>(en.login.email)
  expect(email.disabled).toBe(true)
  expect(password.disabled).toBe(true)
  expect([password, document.body]).toContain(document.activeElement)

  // and a failure with a field error moves the focus to that field
  release(
    problem(400, 'VALIDATION_FAILED', [
      { field: 'password', code: 'REQUIRED' },
    ]),
  )
  expect(await screen.findByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(password))
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: en.login.submit })
      .disabled,
  ).toBe(false)
})

test('[web-client/R29-S9] The login fields and "Show" are disabled while the request runs and enabled after a failure', async () => {
  // given a login request that is held
  let release: (response: Response) => void = () => undefined
  backend({
    'auth/login': () =>
      new Promise<Response>((resolve) => {
        release = resolve
      }),
  })
  open('/login')
  await screen.findByRole('button', { name: en.login.submit })
  const controls = () => [
    screen.getByLabelText<HTMLInputElement>(en.login.email),
    screen.getByLabelText<HTMLInputElement>(en.login.password),
    screen.getByRole<HTMLButtonElement>('button', { name: /^Show / }),
  ]

  // when the form is submitted
  // no control has the focus, as after a click in a browser that does not focus a button
  ;(document.activeElement as HTMLElement).blur()
  await submitLogin()
  await screen.findByRole('button', { name: en.login.submitting })

  // then
  expect(controls().map((control) => control.disabled)).toEqual([
    true,
    true,
    true,
  ])

  // and after the failure they are enabled and focus is on the submit button
  release(problem(500, 'INTERNAL_ERROR'))
  expect(await screen.findByText(en.errors.INTERNAL_ERROR)).toBeTruthy()
  expect(controls().map((control) => control.disabled)).toEqual([
    false,
    false,
    false,
  ])
  await waitForFocus(screen.getByRole('button', { name: en.login.submit }))
})

test('[web-client/R12-S5] Opening the login page asks for the current user once', async () => {
  const meCalls = () =>
    fetchMock.mock.calls.filter(([url]) => String(url) === '/api/me').length
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10))

  // given a backend that answers
  fetchMock.mockImplementation(async () => problem(401, 'UNAUTHENTICATED'))

  // when
  const view = open('/login')

  // then
  expect(await screen.findByLabelText(en.login.email)).toBeTruthy()
  await act(settle)
  expect(meCalls()).toBe(1)
  expect(screen.queryByText(en.login.unreachable)).toBeNull()
  view.unmount()

  // given a backend that cannot be reached
  fetchMock.mockReset()
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

  // when
  open('/login')

  // then
  expect(await screen.findByText(en.startup.error)).toBeTruthy()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  await act(settle)
  expect(meCalls()).toBe(1)
  expect(screen.queryByLabelText(en.login.email)).toBeNull()
  expect(screen.queryByText(en.login.unreachable)).toBeNull()
})

test('[web-auth/R1-S7] An empty submit marks each empty field', async () => {
  const description = (field: HTMLElement) =>
    document.getElementById(field.getAttribute('aria-describedby') ?? '')
      ?.textContent
  for (const [language, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    await setUiLanguage(language)
    for (const run of ['both empty', 'password', 'email', 'after a failure']) {
      // given
      backend({ 'auth/login': () => problem(401, 'INVALID_CREDENTIALS') })
      open('/login')
      const email = await screen.findByLabelText<HTMLInputElement>(
        text.login.email,
      )
      const password = screen.getByLabelText<HTMLInputElement>(
        text.login.password,
      )
      const button = screen.getByRole<HTMLButtonElement>('button', {
        name: text.login.submit,
      })
      if (run === 'password') {
        fireEvent.change(password, { target: { value: 'secret-pass' } })
      }
      if (run === 'email') {
        fireEvent.change(email, { target: { value: 'a@example.com' } })
      }
      if (run === 'after a failure') {
        await submitLoginIn(text)
        await screen.findByRole('alert')
        fireEvent.change(email, { target: { value: '' } })
      }
      const sent = loginCalls().length
      const empty = [email, password].filter((field) => field.value === '')

      // when
      fireEvent.click(button)

      // then
      await waitFor(() => expect(document.activeElement).toBe(empty[0]))
      for (const field of [email, password]) {
        expect(field.required).toBe(true)
        if (empty.includes(field)) {
          expect(field.getAttribute('aria-invalid')).toBe('true')
          expect(description(field)).toBe(text.fieldErrors.REQUIRED)
        } else {
          expect(field.hasAttribute('aria-invalid')).toBe(false)
        }
      }
      expect(email.closest('form')!.noValidate).toBe(true)
      expect(loginCalls()).toHaveLength(sent)
      expect(screen.queryByRole('alert')).toBeNull()
      expect(button.disabled).toBe(false)

      // and typing removes that field's message only
      fireEvent.change(empty[0], { target: { value: 'x' } })
      expect(empty[0].hasAttribute('aria-invalid')).toBe(false)
      for (const other of empty.slice(1)) {
        expect(other.getAttribute('aria-invalid')).toBe('true')
      }
      cleanup()
      fetchMock.mockReset()
    }
  }
  await setUiLanguage('en')

  // a password of spaces only counts as filled
  backend({ 'auth/login': () => problem(401, 'INVALID_CREDENTIALS') })
  open('/login')
  await submitLogin('a@example.com', '   ')
  await screen.findByText(en.errors.INVALID_CREDENTIALS)
  expect(loginCalls()).toHaveLength(1)
  expect(JSON.parse(String(loginCalls()[0][1].body))).toMatchObject({
    password: '   ',
  })
  expect(screen.queryByText(en.fieldErrors.REQUIRED)).toBeNull()
})

async function submitLoginIn(text: typeof en) {
  fireEvent.change(screen.getByLabelText(text.login.email), {
    target: { value: 'a@example.com' },
  })
  fireEvent.change(screen.getByLabelText(text.login.password), {
    target: { value: 'secret-pass' },
  })
  fireEvent.click(screen.getByRole('button', { name: text.login.submit }))
}

test('[web-auth/R1-S8] A malformed email is sent as a failed login', async () => {
  // given
  backend({ 'auth/login': () => problem(401, 'INVALID_CREDENTIALS') })
  open('/login')

  // when
  await submitLogin('anna')

  // then
  expect(await screen.findByText(en.errors.INVALID_CREDENTIALS)).toBeTruthy()
  expect(loginCalls()).toHaveLength(1)
  expect(JSON.parse(String(loginCalls()[0][1].body))).toMatchObject({
    email: 'anna',
  })
  expectFormReset('anna')
  for (const label of [en.login.email, en.login.password]) {
    expect(screen.getByLabelText(label).hasAttribute('aria-invalid')).toBe(
      false,
    )
  }
})
