import { StrictMode } from 'react'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { setUiLanguage } from '../i18n'
import { App } from '../App'
import buttonStyles from '../ui/Button.module.css'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'

const fetchMock = vi.fn()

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

function teacher() {
  return new Response(
    JSON.stringify({
      id: '1',
      name: 'Tina Teacher',
      email: 't@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

function usable() {
  return new Response(null, { status: 204 })
}

// Answers /api/me as anonymous, the link check as usable and the password-link request with
// `linkAnswer`.
function backend(linkAnswer: () => Response) {
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.endsWith('/password-links/check')
        ? usable()
        : url.endsWith('/password-links')
          ? linkAnswer()
          : problem(401, 'UNAUTHENTICATED'),
    ),
  )
}

function checkCalls() {
  return fetchMock.mock.calls.filter(([url]) =>
    String(url).endsWith('/password-links/check'),
  )
}

function linkCalls() {
  return fetchMock.mock.calls.filter(([url]) =>
    String(url).endsWith('/password-links'),
  )
}

// Lets pending answers and effects run.
function flush() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))
}

function open(hash: string, strict = false) {
  window.history.replaceState(null, '', `/set-password${hash}`)
  const app = (
    <MemoryRouter initialEntries={['/set-password']}>
      <App />
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{app}</StrictMode> : app)
}

function description(field: HTMLElement) {
  return document.getElementById(field.getAttribute('aria-describedby') ?? '')
    ?.textContent
}

async function submit(first: string, second = first) {
  fireEvent.change(await screen.findByLabelText(en.setPassword.password), {
    target: { value: first },
  })
  fireEvent.change(screen.getByLabelText(en.setPassword.confirm), {
    target: { value: second },
  })
  fireEvent.click(screen.getByRole('button', { name: en.setPassword.submit }))
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

test('[web-auth/R5-S2] Token is removed from the address bar', async () => {
  // given
  backend(teacher)

  // when
  open('#token=abc', true)

  // then
  expect(window.location.pathname).toBe('/set-password')
  expect(window.location.hash).toBe('')
  await submit('long-enough-1')
  await waitFor(() => expect(linkCalls()).toHaveLength(1))
  const body = JSON.parse(String(linkCalls()[0][1].body)) as { token: string }
  expect(body.token).toBe('abc')
})

test('[web-auth/R5-S3] Passwords that differ are not sent', async () => {
  // given
  backend(teacher)
  open('#token=abc')

  // when
  await submit('long-enough-1', 'long-enough-2')

  // then
  expect(await screen.findByText(en.password.mismatch)).toBeTruthy()
  expect(linkCalls()).toHaveLength(0)
  const id = (
    screen.getByLabelText(en.setPassword.confirm) as HTMLElement
  ).getAttribute('aria-describedby')
  expect(document.getElementById(id ?? '')?.textContent).toBe(
    en.password.mismatch,
  )
})

test('[web-auth/R5-S4] A short password is not sent', async () => {
  // given
  backend(teacher)
  open('#token=abc')

  // when
  await submit('1234567')

  // then
  expect(await screen.findByText(en.password.tooShort)).toBeTruthy()
  expect(linkCalls()).toHaveLength(0)
  const id = (
    screen.getByLabelText(en.setPassword.password) as HTMLElement
  ).getAttribute('aria-describedby')
  expect(document.getElementById(id ?? '')?.textContent).toBe(
    en.password.tooShort,
  )
})

test('[web-auth/R5-S5] A used, expired or replaced link shows a clear message', async () => {
  // given
  backend(() => problem(410, 'LINK_INVALID'))
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect(await screen.findByText(en.errors.LINK_INVALID)).toBeTruthy()
})

test('[web-auth/R5-S6] A link without a token', async () => {
  // given
  backend(teacher)

  // when
  open('')

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.setPassword.incompleteLink)
  const heading = screen.getByRole('heading', { name: en.setPassword.title })
  expect(
    heading.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByLabelText(en.setPassword.password)).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.setPassword.submit }),
  ).toBeNull()
  await flush()
  expect(checkCalls()).toHaveLength(0)
})

test('A set-password answer that is not a user shows the generic banner', async () => {
  // given
  backend(() => Response.json({ id: '1', role: 'TEACHER' }))
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  const form = screen.getByLabelText(en.setPassword.password).closest('form')!
  expect((await within(form).findByRole('alert')).textContent).toBe(
    en.errors.generic,
  )
  expect(window.location.pathname).toBe('/set-password')
})

test('[web-client/R31-S3] A rejected password link shows an alert in its form', async () => {
  // given
  backend(() => problem(400, 'LINK_INVALID'))
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  const form = screen.getByLabelText(en.setPassword.password).closest('form')!
  expect((await within(form).findByRole('alert')).textContent).toBe(
    en.errors.LINK_INVALID,
  )
})

test('[web-auth/R5-S7] Link for a deactivated account', async () => {
  // given
  backend(() => problem(401, 'ACCOUNT_DEACTIVATED'))
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect(await screen.findByText(en.errors.ACCOUNT_DEACTIVATED)).toBeTruthy()
})

test('[web-auth/R5-S8] A password over 72 bytes is not sent', async () => {
  // given
  backend(teacher)
  open('#token=abc')

  // when
  await submit('я'.repeat(40))

  // then
  expect(await screen.findByText(en.password.tooLong)).toBeTruthy()
  expect(linkCalls()).toHaveLength(0)
  const id = (
    screen.getByLabelText(en.setPassword.password) as HTMLElement
  ).getAttribute('aria-describedby')
  expect(document.getElementById(id ?? '')?.textContent).toBe(
    en.password.tooLong,
  )
})

test('[web-auth/R5-S9] A link used at the same moment elsewhere', async () => {
  // given
  backend(() => problem(409, 'LINK_CONFLICT'))
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect(await screen.findByText(en.errors.LINK_CONFLICT)).toBeTruthy()
  const button = screen.getByRole('button', { name: en.setPassword.submit })
  await waitFor(() => expect(button).toHaveProperty('disabled', false))
  fireEvent.click(button)
  await waitFor(() => expect(linkCalls()).toHaveLength(2))
})

test('[web-client/R17-S2] The set-password page places a password error under the new password', async () => {
  // given
  backend(() =>
    problem(400, 'VALIDATION_FAILED', [
      { field: 'password', code: 'TOO_SHORT' },
    ]),
  )
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect(await screen.findByText(en.fieldErrors.TOO_SHORT)).toBeTruthy()
  const field = screen.getByLabelText(en.setPassword.password)
  expect(field.getAttribute('aria-invalid')).toBe('true')
  expect(
    document.getElementById(field.getAttribute('aria-describedby') ?? '')
      ?.textContent,
  ).toBe(en.fieldErrors.TOO_SHORT)
  expect(
    screen.getByLabelText(en.setPassword.confirm).getAttribute('aria-invalid'),
  ).not.toBe('true')
  await waitFor(() => expect(document.activeElement).toBe(field))
  expect(
    field
      .closest('form')
      ?.querySelector('[role="status"]:not(:empty), [role="alert"]'),
  ).toBeNull()
})

test('[web-client/R17-S4] The set-password page keeps its form-level message when the token has an error', async () => {
  // given
  backend(() =>
    problem(400, 'VALIDATION_FAILED', [
      { field: 'password', code: 'TOO_SHORT' },
      { field: 'token', code: 'TOO_LONG' },
    ]),
  )
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect(await screen.findByText(en.errors.VALIDATION_FAILED)).toBeTruthy()
  expect(screen.queryByText(en.fieldErrors.TOO_SHORT)).toBeNull()
  expect(
    screen.getByLabelText(en.setPassword.password).getAttribute('aria-invalid'),
  ).not.toBe('true')
})

test.each([
  ['new password', en.setPassword.password],
  ['repeat', en.setPassword.confirm],
])(
  '[web-client/R18-S2] Editing the %s field removes the set-password form-level message',
  async (_name, label) => {
    // given
    backend(() => problem(409, 'LINK_CONFLICT'))
    open('#token=abc')
    await submit('long-enough-1')
    expect(await screen.findByText(en.errors.LINK_CONFLICT)).toBeTruthy()

    // when
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: 'long-enough-2' },
    })

    // then
    expect(screen.queryByText(en.errors.LINK_CONFLICT)).toBeNull()
    for (const [field, value] of [
      [
        en.setPassword.password,
        label === en.setPassword.password ? 'long-enough-2' : 'long-enough-1',
      ],
      [
        en.setPassword.confirm,
        label === en.setPassword.confirm ? 'long-enough-2' : 'long-enough-1',
      ],
    ]) {
      expect((screen.getByLabelText(field) as HTMLInputElement).value).toBe(
        value,
      )
    }
  },
)

test('[web-client/R29-S3] The set-password button shows its busy label while the request runs and its idle label after a failure', async () => {
  // given a password-link request that is held
  let release: (response: Response) => void = () => undefined
  fetchMock.mockImplementation((url: string) =>
    url.endsWith('/password-links')
      ? new Promise<Response>((resolve) => {
          release = resolve
        })
      : Promise.resolve(
          url.endsWith('/password-links/check')
            ? usable()
            : problem(401, 'UNAUTHENTICATED'),
        ),
  )
  open('#token=abc')
  const idle = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.setPassword.submit,
  })

  // when the form is submitted
  await submit('long-enough-1')

  // then the same button is found by its busy label, disabled and marked busy
  const busy = await screen.findByRole<HTMLButtonElement>('button', {
    name: en.setPassword.submitting,
  })
  expect(busy).toBe(idle)
  expect(busy.disabled).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')

  // and when the request fails it is found by its idle label again
  release(problem(410, 'LINK_INVALID'))
  expect(await screen.findByText(en.errors.LINK_INVALID)).toBeTruthy()
  const again = screen.getByRole<HTMLButtonElement>('button', {
    name: en.setPassword.submit,
  })
  expect(again.disabled).toBe(false)
  expect(again.getAttribute('aria-busy')).toBeNull()
})

test('[web-client/R29-S9] The set-password fields and both "Show" buttons are disabled while the request runs', async () => {
  // given a password-link request that is held
  let release: (response: Response) => void = () => undefined
  fetchMock.mockImplementation((url: string) =>
    url.endsWith('/password-links')
      ? new Promise<Response>((resolve) => {
          release = resolve
        })
      : Promise.resolve(
          url.endsWith('/password-links/check')
            ? usable()
            : problem(401, 'UNAUTHENTICATED'),
        ),
  )
  open('#token=abc')
  await screen.findByRole('button', { name: en.setPassword.submit })
  const controls = () => [
    screen.getByLabelText<HTMLInputElement>(en.setPassword.password),
    screen.getByLabelText<HTMLInputElement>(en.setPassword.confirm),
    ...screen.getAllByRole<HTMLButtonElement>('button', { name: /^Show / }),
  ]

  // when the form is submitted
  await submit('long-enough-1')
  await screen.findByRole('button', { name: en.setPassword.submitting })

  // then
  expect(controls().map((control) => control.disabled)).toEqual([
    true,
    true,
    true,
    true,
  ])

  // and after the failure they are enabled
  release(problem(500, 'INTERNAL_ERROR'))
  expect(await screen.findByText(en.errors.INTERNAL_ERROR)).toBeTruthy()
  expect(controls().map((control) => control.disabled)).toEqual([
    false,
    false,
    false,
    false,
  ])
})

// Holds /api/me until `release`; a time-limit abort rejects it, as `fetch` does.
function holdMe() {
  let release: (response: Response) => void = () => undefined
  fetchMock.mockImplementation((url: string, init: RequestInit) =>
    url.endsWith('/me')
      ? new Promise<Response>((resolve, reject) => {
          release = resolve
          init.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason as Error),
          )
        })
      : Promise.resolve(
          url.endsWith('/password-links/check') ? usable() : teacher(),
        ),
  )
  return (response: Response) => release(response)
}

function admin() {
  return new Response(
    JSON.stringify({
      id: '9',
      name: 'Ada Admin',
      email: 'a@example.com',
      role: 'ADMIN',
      timeZone: 'UTC',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

function expectNoForm() {
  expect(screen.queryByLabelText(en.setPassword.password)).toBeNull()
  expect(screen.queryByLabelText(en.setPassword.confirm)).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.setPassword.submit }),
  ).toBeNull()
}

function sentToken() {
  return (JSON.parse(String(linkCalls()[0][1].body)) as { token: string }).token
}

test.each([
  ['401', () => problem(401, 'UNAUTHENTICATED')],
  ['a signed-in admin', admin],
])(
  '[web-auth/R5-S11] The form waits for the current-user check, answered with %s',
  async (_name, answer) => {
    // given the current-user request is held
    const release = holdMe()

    // when
    open('#token=abc', true)

    // then the title and "Loading…", no field, no button, no fragment
    expect(
      screen.getByRole('heading', { name: en.setPassword.title }),
    ).toBeTruthy()
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    expectNoForm()
    expect(window.location.hash).toBe('')

    // and when the request answers
    release(answer())

    // then the form is shown, the app moves no focus, and the token is sent
    expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
    await submit('long-enough-1')
    await waitFor(() => expect(linkCalls()).toHaveLength(1))
    expect(sentToken()).toBe('abc')
  },
)

test('[web-auth/R5-S11] A link without a token says so while the current-user check is held', () => {
  // given
  holdMe()

  // when
  open('')

  // then the message is there at once, with no "Loading…"
  expect(screen.getByRole('alert').textContent).toBe(
    en.setPassword.incompleteLink,
  )
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expectNoForm()
})

test.each(['a network error', 'a 500', 'no answer in 10 seconds'])(
  '[web-auth/R5-S12] The current-user check fails with %s',
  async (failure) => {
    // given
    const timedOut = failure === 'no answer in 10 seconds'
    if (timedOut) {
      vi.useFakeTimers()
      holdMe()
    } else {
      fetchMock.mockImplementation(() =>
        failure === 'a 500'
          ? Promise.resolve(problem(500, 'INTERNAL_ERROR'))
          : Promise.reject(new TypeError('Failed to fetch')),
      )
    }

    // when
    open('#token=abc')
    if (timedOut) {
      await act(() => vi.advanceTimersByTimeAsync(10_000))
      vi.useRealTimers()
    }

    // then the title and the startup error with "Try again", and no form
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.startup.error)
    const heading = screen.getByRole('heading', { name: en.setPassword.title })
    const retry = screen.getByRole('button', { name: en.ui.tryAgain })
    expectNoForm()
    expect(checkCalls()).toHaveLength(0)

    // and after the backend recovers, "Try again" focuses the title, then shows the form
    const release = holdMe()
    fireEvent.click(retry)
    expect(document.activeElement).toBe(heading)
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    release(problem(401, 'UNAUTHENTICATED'))
    await submit('long-enough-1')
    expect(document.activeElement).toBe(heading)
    await waitFor(() => expect(linkCalls()).toHaveLength(1))
    expect(sentToken()).toBe('abc')
  },
)

test('[web-auth/R5-S13] An empty submit marks both fields', async () => {
  for (const [language, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    await setUiLanguage(language)
    backend(teacher)
    open('#token=abc')
    const password = await screen.findByLabelText<HTMLInputElement>(
      text.setPassword.password,
    )
    const confirm = screen.getByLabelText<HTMLInputElement>(
      text.setPassword.confirm,
    )
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: text.setPassword.submit,
    })

    // when
    fireEvent.click(button)

    // then
    await waitFor(() => expect(document.activeElement).toBe(password))
    for (const field of [password, confirm]) {
      expect(field.required).toBe(true)
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(description(field)).toBe(text.fieldErrors.REQUIRED)
    }
    expect(password.closest('form')!.noValidate).toBe(true)
    expect(linkCalls()).toHaveLength(0)
    expect(screen.queryByText(text.password.tooShort)).toBeNull()
    expect(screen.queryByText(text.password.mismatch)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(button.disabled).toBe(false)

    // and typing removes that field's message
    fireEvent.change(confirm, { target: { value: 'x' } })
    expect(description(confirm)).toBe(text.password.mismatch)
    fireEvent.change(confirm, { target: { value: '' } })
    expect(confirm.hasAttribute('aria-invalid')).toBe(false)
    fireEvent.change(password, { target: { value: 'long-enough-1' } })
    expect(password.hasAttribute('aria-invalid')).toBe(false)
    cleanup()
    fetchMock.mockReset()
  }
  await setUiLanguage('en')
})

test('[web-auth/R5-S14] The empty check comes before the password rules', async () => {
  const runs = [
    {
      typed: ['long-enough-1', ''],
      focus: 1,
      shown: [undefined, en.fieldErrors.REQUIRED],
    },
    {
      typed: ['abc', ''],
      focus: 0,
      shown: [en.password.tooShort, en.fieldErrors.REQUIRED],
    },
    {
      typed: ['', 'long-enough-1'],
      focus: 0,
      shown: [en.fieldErrors.REQUIRED, en.password.mismatch],
    },
  ]
  for (const run of runs) {
    // given
    backend(teacher)
    open('#token=abc')

    // when
    await submit(run.typed[0], run.typed[1])

    // then
    const fields = [en.setPassword.password, en.setPassword.confirm].map(
      (label) => screen.getByLabelText<HTMLInputElement>(label),
    )
    await waitFor(() => expect(document.activeElement).toBe(fields[run.focus]))
    fields.forEach((field, index) => {
      expect(field.getAttribute('aria-invalid')).toBe(
        run.shown[index] === undefined ? null : 'true',
      )
      if (run.shown[index] !== undefined) {
        expect(description(field)).toBe(run.shown[index])
      }
    })
    expect(linkCalls()).toHaveLength(0)
    cleanup()
    fetchMock.mockReset()
  }
})

const visitor = () => problem(401, 'UNAUTHENTICATED')

// Answers /api/me with `me`, the link check with `check`, the submit with `submitAnswer`
// and what the teacher cabinet asks for.
function linkBackend({
  me = visitor,
  check = usable,
  submitAnswer = teacher,
}: {
  me?: () => Response | Promise<Response>
  check?: (init: RequestInit) => Response | Promise<Response>
  submitAnswer?: () => Response | Promise<Response>
}) {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/', '').split('?')[0]
    if (path === 'me') {
      return Promise.resolve(me())
    }
    if (path === 'password-links/check') {
      return Promise.resolve(check(init))
    }
    if (path === 'password-links') {
      return Promise.resolve(submitAnswer())
    }
    return Promise.resolve(
      new Response(
        JSON.stringify(
          path === 'teacher/courses' ? { items: [], total: 0 } : [],
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
  })
}

// A request held until `release`; like `fetch`, it rejects when its signal is aborted.
function heldChecks() {
  const releases: Array<(response: Response) => void> = []
  const answer = (init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      releases.push(resolve)
      init.signal?.addEventListener('abort', () =>
        reject(init.signal?.reason as Error),
      )
    })
  return { releases, answer }
}

function checkBody(index: number) {
  return JSON.parse(String(checkCalls()[index][1].body)) as unknown
}

function expectNoTokenInUrls(token: string) {
  for (const [url] of fetchMock.mock.calls) {
    expect(String(url)).not.toContain(token)
  }
}

test.each([
  ['a visitor', visitor],
  ['a signed-in admin', admin],
])(
  '[web-auth/R13-S1] A usable link is checked and shows the form, for %s',
  async (_name, me) => {
    // given
    linkBackend({ me })

    // when
    open('#token=abc')

    // then
    expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
    await flush()
    expect(checkCalls()).toHaveLength(1)
    expect(checkCalls()[0][0]).toBe('/api/password-links/check')
    expect(checkCalls()[0][1].method).toBe('POST')
    expect(checkBody(0)).toEqual({ token: 'abc' })
    expectNoTokenInUrls('abc')
    expect(window.location.pathname).toBe('/set-password')
    expect(window.location.hash).toBe('')
    expect(document.activeElement).toBe(document.body)
  },
)

test('[web-auth/R13-S1] In strict mode the token is only in the check body and one check stays', async () => {
  // given
  linkBackend({})

  // when
  open('#token=abc', true)

  // then
  expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
  await flush()
  const calls = checkCalls()
  calls.forEach((_call, index) =>
    expect(checkBody(index)).toEqual({ token: 'abc' }),
  )
  expectNoTokenInUrls('abc')
  expect(
    calls.filter(([, init]) => !(init as RequestInit).signal?.aborted),
  ).toHaveLength(1)
})

test('[web-auth/R13-S1] In strict mode a cancelled check of a new link changes nothing', async () => {
  // given an open page in strict mode, with every check held
  const checks = heldChecks()
  linkBackend({ check: checks.answer })
  open('#token=abc', true)
  await waitFor(() => expect(checkCalls()).toHaveLength(1))

  // when the new view starts its check twice, and the first one is cancelled
  await follow('#token=def')
  await flush()

  // then
  expect(checkCalls()).toHaveLength(3)
  expect([checkBody(1), checkBody(2)]).toEqual([
    { token: 'def' },
    { token: 'def' },
  ])
  expect((checkCalls()[1][1] as RequestInit).signal!.aborted).toBe(true)
  expect((checkCalls()[2][1] as RequestInit).signal!.aborted).toBe(false)
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()

  // and when the live check answers 204, the form is shown
  checks.releases[2](usable())
  expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
})

test('[web-auth/R13-S2] The page shows loading until both checks answer', async () => {
  // given both requests are held
  let releaseMe: (response: Response) => void = () => undefined
  const checks = heldChecks()
  linkBackend({
    me: () =>
      new Promise<Response>((resolve) => {
        releaseMe = resolve
      }),
    check: checks.answer,
  })

  // when
  open('#token=abc')
  await flush()

  // then the title and "Loading…", and no link check
  const loading = screen.getByText(en.ui.loading)
  expect(
    screen.getByRole('heading', { name: en.setPassword.title }),
  ).toBeTruthy()
  expect(checkCalls()).toHaveLength(0)

  // and when the current-user request answers 401
  releaseMe(problem(401, 'UNAUTHENTICATED'))
  await waitFor(() => expect(checkCalls()).toHaveLength(1))
  await flush()
  expect(
    screen.getByRole('heading', { name: en.setPassword.title }),
  ).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBe(loading)
  expectNoForm()
  expect(checkCalls()).toHaveLength(1)

  checks.releases[0](usable())
  expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
})

const deadAnswers = [
  [410, 'LINK_INVALID', 'abc'],
  [400, 'VALIDATION_FAILED', 'a'.repeat(65)],
] as const
const deadTexts = [
  [
    'en',
    en,
    'This link is not valid or has expired. Please ask for a new one.',
  ],
  ['ru', ru, 'Эта ссылка недействительна или устарела. Запросите новую.'],
] as const
const people = [
  ['a visitor', visitor],
  ['a signed-in admin', admin],
] as const

test.each(
  deadAnswers.flatMap(([status, code, token]) =>
    deadTexts.flatMap(([language, text, message]) =>
      people.map(
        ([person, me]) =>
          [status, language, person, code, token, text, message, me] as const,
      ),
    ),
  ),
)(
  '[web-auth/R13-S3] A dead link shows one message instead of the form: %s, %s, %s',
  async (status, language, _person, code, token, text, message, me) => {
    // given
    await setUiLanguage(language)
    onTestFinished(() => setUiLanguage('en'))
    linkBackend({ me, check: () => problem(status, code) })

    // when
    open(`#token=${token}`)

    // then
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    expect(
      screen.getByRole('heading', { name: text.setPassword.title }),
    ).toBeTruthy()
    expect(screen.queryByLabelText(text.setPassword.password)).toBeNull()
    expect(screen.queryByLabelText(text.setPassword.confirm)).toBeNull()
    expect(
      screen.queryByRole('button', { name: text.setPassword.submit }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: text.ui.tryAgain })).toBeNull()
    expect(within(screen.getByRole('main')).queryByRole('link')).toBeNull()
    expect(document.activeElement).toBe(document.body)
  },
)

test.each([
  [
    'a network error',
    () => Promise.reject(new TypeError('Failed to fetch')),
    en.errors.generic,
  ],
  [
    '429',
    () => Promise.resolve(problem(429, 'RATE_LIMITED')),
    en.errors.RATE_LIMITED,
  ],
  [
    '500',
    () => Promise.resolve(problem(500, 'INTERNAL_ERROR')),
    en.errors.INTERNAL_ERROR,
  ],
  ['no answer in 10 seconds', undefined, en.errors.generic],
])(
  '[web-auth/R13-S4] A failed link check can be retried: %s',
  async (_name, failure, message) => {
    // given the first check fails; the later ones are held
    const checks = heldChecks()
    linkBackend({
      check: (init) =>
        failure && checkCalls().length === 1 ? failure() : checks.answer(init),
    })
    if (!failure) {
      vi.useFakeTimers()
    }

    // when
    open('#token=abc')
    if (!failure) {
      await act(() => vi.advanceTimersByTimeAsync(0))
      expect(checkCalls()).toHaveLength(1)
      const signal = (checkCalls()[0][1] as RequestInit).signal!
      await act(() => vi.advanceTimersByTimeAsync(9_999))
      expect(screen.getByText(en.ui.loading)).toBeTruthy()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(signal.aborted).toBe(false)
      await act(() => vi.advanceTimersByTimeAsync(1))
      expect(signal.aborted).toBe(true)
      vi.useRealTimers()
    }

    // then
    expect((await screen.findByRole('alert')).textContent).toBe(message)
    const heading = screen.getByRole('heading', { name: en.setPassword.title })
    const retry = screen.getByRole('button', { name: en.ui.tryAgain })
    expect(retry.classList.contains(buttonStyles.secondary)).toBe(true)
    expectNoForm()

    // and "Try again" focuses the title and sends one new check with the same token
    fireEvent.click(retry)
    expect(document.activeElement).toBe(heading)
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await waitFor(() => expect(checkCalls()).toHaveLength(2))
    expect(checkBody(1)).toEqual({ token: 'abc' })
    if (!failure) {
      // the given-up check answers late
      checks.releases[0](usable())
      await flush()
      expect(screen.getByText(en.ui.loading)).toBeTruthy()
      expectNoForm()
    }

    // a new failure shows the error again
    checks.releases.at(-1)!(problem(500, 'INTERNAL_ERROR'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.errors.INTERNAL_ERROR,
    )
    expect(document.activeElement).toBe(heading)
    expectNoForm()

    // and a 204 shows the form
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    await waitFor(() => expect(checkCalls()).toHaveLength(3))
    checks.releases.at(-1)!(usable())
    expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
    expect(document.activeElement).toBe(heading)
  },
)

function switchToRussian() {
  onTestFinished(() => setUiLanguage('en'))
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ru' } })
}

test('[web-auth/R13-S5] A language switch does not check again', async () => {
  // given a filled form
  linkBackend({})
  open('#token=abc')
  fireEvent.change(await screen.findByLabelText(en.setPassword.password), {
    target: { value: 'long-enough-1' },
  })
  fireEvent.change(screen.getByLabelText(en.setPassword.confirm), {
    target: { value: 'long-enough-2' },
  })

  // when
  switchToRussian()

  // then
  const password = await screen.findByLabelText<HTMLInputElement>(
    ru.setPassword.password,
  )
  await flush()
  expect(password.value).toBe('long-enough-1')
  expect(
    screen.getByLabelText<HTMLInputElement>(ru.setPassword.confirm).value,
  ).toBe('long-enough-2')
  expect(
    screen.getByRole('button', { name: ru.setPassword.submit }),
  ).toBeTruthy()
  expect(checkCalls()).toHaveLength(1)
})

test('[web-auth/R13-S5] A language switch retranslates a failed check without a new one', async () => {
  // given
  linkBackend({ check: () => problem(429, 'RATE_LIMITED') })
  open('#token=abc')
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.errors.RATE_LIMITED,
  )

  // when
  switchToRussian()

  // then
  await waitFor(() =>
    expect(screen.getByRole('alert').textContent).toBe(ru.errors.RATE_LIMITED),
  )
  await flush()
  expect(checkCalls()).toHaveLength(1)
})

test('[web-auth/R13-S6] A successful submit does not check again', async () => {
  // given a second check would answer 410
  linkBackend({
    check: () =>
      checkCalls().length === 1 ? usable() : problem(410, 'LINK_INVALID'),
  })
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect(
    await screen.findByRole('heading', { name: en.rail.courses }),
  ).toBeTruthy()
  await flush()
  expect(checkCalls()).toHaveLength(1)
  expect(screen.queryByText(en.errors.LINK_INVALID)).toBeNull()
})

test.each(['en', 'ru'] as const)(
  '[web-auth/R14-S1] A dead link at submit keeps the form, in %s',
  async (language) => {
    // given
    const text = language === 'en' ? en : ru
    await setUiLanguage(language)
    onTestFinished(() => setUiLanguage('en'))
    linkBackend({ submitAnswer: () => problem(410, 'LINK_INVALID') })
    open('#token=abc')

    // when
    fireEvent.change(await screen.findByLabelText(text.setPassword.password), {
      target: { value: 'long-enough-1' },
    })
    fireEvent.change(screen.getByLabelText(text.setPassword.confirm), {
      target: { value: 'long-enough-1' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: text.setPassword.submit }),
    )

    // then
    expect((await screen.findByRole('alert')).textContent).toBe(
      text.errors.LINK_INVALID,
    )
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: text.setPassword.submit,
    })
    await waitFor(() => expect(button.disabled).toBe(false))
    for (const label of [text.setPassword.password, text.setPassword.confirm]) {
      const field = screen.getByLabelText<HTMLInputElement>(label)
      expect(field.value).toBe('long-enough-1')
      expect(field.disabled).toBe(false)
    }
    expect(checkCalls()).toHaveLength(1)
    fireEvent.click(button)
    await waitFor(() => expect(linkCalls()).toHaveLength(2))
    expect(checkCalls()).toHaveLength(1)
  },
)

test('[web-auth/R14-S2] A conflict at submit keeps the form', async () => {
  // given
  linkBackend({ submitAnswer: () => problem(409, 'LINK_CONFLICT') })
  open('#token=abc')

  // when
  await submit('long-enough-1')

  // then
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.errors.LINK_CONFLICT,
  )
  const button = screen.getByRole<HTMLButtonElement>('button', {
    name: en.setPassword.submit,
  })
  await waitFor(() => expect(button.disabled).toBe(false))
  for (const label of [en.setPassword.password, en.setPassword.confirm]) {
    expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe(
      'long-enough-1',
    )
  }
  expect(checkCalls()).toHaveLength(1)
  fireEvent.click(button)
  await waitFor(() => expect(linkCalls()).toHaveLength(2))
  expect(checkCalls()).toHaveLength(1)
})

// A link pasted into the same tab changes only the fragment; jsdom fires `hashchange` later.
async function follow(hash: string) {
  await act(async () => {
    window.location.hash = hash
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

const title = () => screen.getByRole('heading', { name: en.setPassword.title })

const passwordField = () =>
  screen.getByLabelText<HTMLInputElement>(en.setPassword.password)

const confirmField = () =>
  screen.getByLabelText<HTMLInputElement>(en.setPassword.confirm)

async function fill(first: string, second = first) {
  fireEvent.change(await screen.findByLabelText(en.setPassword.password), {
    target: { value: first },
  })
  fireEvent.change(confirmField(), { target: { value: second } })
}

// A submit held until `release`.
function heldSubmit() {
  let release: (response: Response) => void = () => undefined
  const submitAnswer = () =>
    new Promise<Response>((resolve) => {
      release = resolve
    })
  return { submitAnswer, release: (response: Response) => release(response) }
}

function expectNothingOfOldLink() {
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(screen.queryByText(en.password.tooShort)).toBeNull()
  expect(screen.queryByText(en.password.mismatch)).toBeNull()
  expect(screen.queryByDisplayValue(/long-enough|short/)).toBeNull()
}

test.each([
  'the dead-link message',
  'a partly filled form',
  'a form with a password hint',
  'a form with a LINK_CONFLICT message',
  'the failed-check error',
  'no token',
])(
  '[web-auth/R13-S7] A new link in the same tab drops the old one: %s',
  async (before) => {
    // given the check of the first link ("abc") and then of "def", which is usable
    const checks: Record<string, () => Response> = {
      'the dead-link message': () => problem(410, 'LINK_INVALID'),
      'the failed-check error': () => problem(500, 'INTERNAL_ERROR'),
    }
    linkBackend({
      check: (init) => {
        const token = (JSON.parse(String(init.body)) as { token: string }).token
        return token === 'abc' && checks[before] ? checks[before]() : usable()
      },
      submitAnswer: () => problem(409, 'LINK_CONFLICT'),
    })
    open(before === 'no token' ? '' : '#token=abc')
    if (before === 'a partly filled form') {
      await fill('long-enough-1', '')
    } else if (before === 'a form with a password hint') {
      await submit('short')
      expect(await screen.findByText(en.password.tooShort)).toBeTruthy()
    } else if (before === 'a form with a LINK_CONFLICT message') {
      await submit('long-enough-1')
      expect(await screen.findByText(en.errors.LINK_CONFLICT)).toBeTruthy()
    } else {
      expect(await screen.findByRole('alert')).toBeTruthy()
    }
    const earlier = checkCalls().length

    // when
    await follow('#token=def')

    // then
    expect(window.location.hash).toBe('')
    expect(
      (await screen.findByLabelText(en.setPassword.password)).isConnected,
    ).toBe(true)
    expect(passwordField().value).toBe('')
    expect(confirmField().value).toBe('')
    expectNothingOfOldLink()
    expect(document.activeElement).toBe(title())
    await flush()
    expect(checkCalls()).toHaveLength(earlier + 1)
    expect(checkBody(earlier)).toEqual({ token: 'def' })
    expectNoTokenInUrls('def')
  },
)

test('[web-auth/R13-S7] A new link during a held current-user check is checked after it', async () => {
  // given
  let releaseMe: (response: Response) => void = () => undefined
  const me = new Promise<Response>((resolve) => {
    releaseMe = resolve
  })
  linkBackend({ me: () => me })
  open('#token=abc')

  // when
  await follow('#token=def')

  // then
  expect(window.location.hash).toBe('')
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expectNoForm()
  expect(document.activeElement).toBe(title())
  expect(checkCalls()).toHaveLength(0)
  releaseMe(problem(401, 'UNAUTHENTICATED'))
  expect(await screen.findByLabelText(en.setPassword.password)).toBeTruthy()
  await flush()
  expect(checkCalls()).toHaveLength(1)
  expect(checkBody(0)).toEqual({ token: 'def' })
  expectNoTokenInUrls('def')
  expect(passwordField().value).toBe('')
})

test.each([
  ['a partly filled form', usable],
  ['the dead-link message', () => problem(410, 'LINK_INVALID')],
  ['the failed-check error', () => problem(500, 'INTERNAL_ERROR')],
])(
  '[web-auth/R13-S8] The same token again keeps the page: %s',
  async (_name, check) => {
    // given
    linkBackend({ check })
    open('#token=abc')
    if (check === usable) {
      await fill('long-enough-1', '')
    } else {
      await screen.findByRole('alert')
    }
    await flush()
    const node = title()
    const page = screen.getByRole('main').innerHTML
    const requests = fetchMock.mock.calls.length

    // when
    await follow('#token=abc')

    // then
    expect(window.location.hash).toBe('')
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(title()).toBe(node)
    expect(screen.getByRole('main').innerHTML).toBe(page)
    expect(document.activeElement).toBe(document.body)
    if (check === usable) {
      expect(passwordField().value).toBe('long-enough-1')
    }
  },
)

test.each(['#token=', '#x'])(
  '[web-auth/R13-S9] A new fragment without a token: %s',
  async (hash) => {
    // given
    linkBackend({})
    open('#token=abc')
    await fill('long-enough-1', '')
    await flush()
    const requests = fetchMock.mock.calls.length

    // when
    await follow(hash)

    // then
    expect(screen.getByRole('alert').textContent).toBe(
      en.setPassword.incompleteLink,
    )
    expectNoForm()
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(window.location.hash).toBe('')
    expect(window.location.href.endsWith('/set-password')).toBe(true)
    expect(document.activeElement).toBe(title())
  },
)

test.each([
  ['204', usable],
  ['410', () => problem(410, 'LINK_INVALID')],
])(
  '[web-auth/R13-S10] A pending check of the old link is dropped, answering %s late',
  async (_name, late) => {
    // given the check of "abc" is held, and the one of "def" too
    const checks = heldChecks()
    linkBackend({ check: checks.answer })
    open('#token=abc')
    await waitFor(() => expect(checkCalls()).toHaveLength(1))
    const old = (checkCalls()[0][1] as RequestInit).signal!

    // when
    await follow('#token=def')
    checks.releases[0](late())
    await flush()

    // then
    expect(old.aborted).toBe(true)
    expect(checkCalls()).toHaveLength(2)
    expect(checkBody(1)).toEqual({ token: 'def' })
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    expectNoForm()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-auth/R13-S11] A new link is dropped when the running submit works', async () => {
  // given a held submit
  const held = heldSubmit()
  linkBackend({ submitAnswer: held.submitAnswer })
  open('#token=abc')
  await submit('long-enough-1')
  const busy = await screen.findByRole('button', {
    name: en.setPassword.submitting,
  })

  // when
  await follow('#token=def')

  // then
  expect(window.location.hash).toBe('')
  expect(checkCalls()).toHaveLength(1)
  expect(screen.getByRole('button', { name: en.setPassword.submitting })).toBe(
    busy,
  )
  expect(passwordField().value).toBe('long-enough-1')

  // and when the submit succeeds
  held.release(teacher())
  expect(
    await screen.findByRole('heading', { name: en.rail.courses }),
  ).toBeTruthy()
  await flush()
  expect(checkCalls()).toHaveLength(1)
  expect(sentToken()).toBe('abc')
})

test.each([
  [410, 'LINK_INVALID'],
  [409, 'LINK_CONFLICT'],
  [500, 'INTERNAL_ERROR'],
] as const)(
  '[web-auth/R13-S12] A new link is checked when the running submit fails with %s',
  async (status, code) => {
    // given
    const held = heldSubmit()
    linkBackend({ submitAnswer: held.submitAnswer })
    open('#token=abc')
    await submit('long-enough-1')
    await screen.findByRole('button', { name: en.setPassword.submitting })
    await follow('#token=def')

    // when
    held.release(problem(status, code))
    await flush()

    // then
    expect(checkCalls()).toHaveLength(2)
    expect(checkBody(1)).toEqual({ token: 'def' })
    expectNoTokenInUrls('def')
    expect(
      (await screen.findByLabelText<HTMLInputElement>(en.setPassword.password))
        .value,
    ).toBe('')
    expect(confirmField().value).toBe('')
    expectNothingOfOldLink()
    expect(screen.queryByText(en.errors[code])).toBeNull()
    expect(document.activeElement).toBe(title())
  },
)

test('[web-auth/R13-S12] Of two links during the submit only the last is checked', async () => {
  // given
  const held = heldSubmit()
  linkBackend({ submitAnswer: held.submitAnswer })
  open('#token=abc')
  await submit('long-enough-1')
  await screen.findByRole('button', { name: en.setPassword.submitting })
  await follow('#token=def')
  await follow('#token=ghi')

  // when
  held.release(problem(410, 'LINK_INVALID'))
  await flush()

  // then
  expect(checkCalls()).toHaveLength(2)
  expect(checkBody(1)).toEqual({ token: 'ghi' })
})

test('[web-auth/R13-S12] A return to the first link during the submit keeps the form and its failure', async () => {
  // given
  const held = heldSubmit()
  linkBackend({ submitAnswer: held.submitAnswer })
  open('#token=abc')
  await submit('long-enough-1')
  await screen.findByRole('button', { name: en.setPassword.submitting })
  await follow('#token=def')
  await follow('#token=abc')

  // when
  held.release(problem(410, 'LINK_INVALID'))

  // then
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.errors.LINK_INVALID,
  )
  expect(window.location.hash).toBe('')
  expect(passwordField().value).toBe('long-enough-1')
  expect(confirmField().value).toBe('long-enough-1')
  expect(checkCalls()).toHaveLength(1)
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: en.setPassword.submit }),
    ),
  )
})
