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
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setUiLanguage } from '../i18n'
import { App } from '../App'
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

// Answers /api/me as anonymous and the password-link request with `linkAnswer`.
function backend(linkAnswer: () => Response) {
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.endsWith('/password-links')
        ? linkAnswer()
        : problem(401, 'UNAUTHENTICATED'),
    ),
  )
}

function linkCalls() {
  return fetchMock.mock.calls.filter(([url]) =>
    String(url).endsWith('/password-links'),
  )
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
      : Promise.resolve(problem(401, 'UNAUTHENTICATED')),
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
      : Promise.resolve(problem(401, 'UNAUTHENTICATED')),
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
      : Promise.resolve(teacher()),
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
