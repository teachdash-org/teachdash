import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { StrictMode } from 'react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import statusStyles from '../ui/StatusMessage.module.css'
import { dropFocus, waitForFocus } from '../test-focus'
import { unanswered } from '../test-unanswered'
import { emptyStatuses } from '../test-status'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
  await setUiLanguage('en')
})

const bundles = { en, ru }
const languages = ['en', 'ru'] as const

function problem(
  status: number,
  code: string,
  errors?: Array<{ field: string; code: string }>,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  })
}

function user(role: string) {
  return Response.json({
    id: '1',
    name: 'Anna Smith',
    email: 'a@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: role === 'ADMIN' ? undefined : 'en',
  })
}

const accepted = () => new Response(null, { status: 202 })

type Answer = () => Response | Promise<Response>

// `me` answers the session check (anonymous by default); `reset` the request under test.
function backend(reset: Answer = accepted, me?: Answer) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url === '/api/me') {
      return me ? me() : problem(401, 'UNAUTHENTICATED')
    }
    if (url === '/api/password-resets') return reset()
    // What a cabinet loads stays unanswered: a 401 would end the session.
    return new Promise<Response>(() => undefined)
  })
}

// A request that waits until the test answers it.
function held() {
  let answer: (response: Response) => void = () => undefined
  const promise = new Promise<Response>((resolve) => (answer = resolve))
  return { reply: () => promise, answer }
}

const resets = () =>
  fetchMock.mock.calls.filter(([url]) => url === '/api/password-resets')

function open(path = '/forgot-password', wide = false) {
  setWide(wide)
  window.history.replaceState(null, '', path)
  return render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )
}

async function openForm(code: 'en' | 'ru' = 'en') {
  const text = bundles[code]
  const view = open()
  const field = await screen.findByLabelText<HTMLInputElement>(text.login.email)
  const button = screen.getByRole('button', {
    name: text.forgotPassword.submit,
  })
  return { text, view, field, button }
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } })
}

const form = (field: HTMLInputElement) => field.form!

const title = (name = en.forgotPassword.title) =>
  screen.getByRole('heading', { name })

function description(field: HTMLElement) {
  const id = field.getAttribute('aria-describedby')
  return id ? document.getElementById(id)?.textContent : undefined
}

async function goBack(steps = -1) {
  await act(async () => {
    const popped = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    window.history.go(steps)
    await popped
  })
}

test('[web-auth/R9-S1] The page shows the form in both languages, in the Tab order select, field, button, link', async () => {
  for (const code of languages) {
    // given
    await setUiLanguage(code)
    backend()

    // when
    const { text, view, field, button } = await openForm(code)

    // then
    expect(title(text.forgotPassword.title)).toBeTruthy()
    expect(screen.getByText(text.forgotPassword.intro)).toBeTruthy()
    expect(field.value).toBe('')
    expect(field.required).toBe(true)
    expect(field.getAttribute('autocomplete')).toBe('username')
    expect(field.type).toBe('email')
    expect(field.getAttribute('spellcheck')).toBe('false')
    expect(button.getAttribute('type')).toBe('submit')
    const link = screen.getByRole('link', { name: text.join.signIn })
    expect(link.getAttribute('href')).toBe('/login')
    const stops = Array.from(
      document.querySelectorAll('a[href], button, input, select'),
    )
    expect(stops).toEqual([screen.getByRole('combobox'), field, button, link])
    view.unmount()
  }
})

test('[web-auth/R9-S2] An empty field, or only spaces, sends nothing and is marked', async () => {
  for (const code of languages) {
    for (const value of ['', '   ']) {
      // given
      await setUiLanguage(code)
      backend()
      const { text, view, field, button } = await openForm(code)
      type(field, value)

      // when
      button.focus()
      fireEvent.click(button)

      // then
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(description(field)).toBe(text.fieldErrors.REQUIRED)
      await waitForFocus(field)
      expect(resets()).toHaveLength(0)

      // and typing removes the message
      type(field, 'a')
      expect(field.getAttribute('aria-invalid')).toBeNull()
      expect(screen.queryByText(text.fieldErrors.REQUIRED)).toBeNull()
      view.unmount()
    }
  }
})

test('[web-auth/R9-S3] A running request is not repeated, and the button says Sending…', async () => {
  for (const code of languages) {
    // given
    await setUiLanguage(code)
    const request = held()
    backend(request.reply)
    const { text, view, field, button } = await openForm(code)
    type(field, 'anna@example.com')

    // when
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.submit(form(field))

    // then
    const busy = screen.getByRole('button', {
      name: text.forgotPassword.submitting,
    })
    expect(busy).toBe(button)
    expect(busy.getAttribute('aria-busy')).toBe('true')
    expect((busy as HTMLButtonElement).disabled).toBe(true)
    expect(field.disabled).toBe(true)
    expect(resets()).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R9-S4] Spaces around the address are removed', async () => {
  // The input strips plain spaces itself, not non-breaking ones.
  for (const value of [
    '  Anna@Example.com  ',
    '\u00a0Anna@Example.com\u00a0',
  ]) {
    // given
    backend()
    const { view, field, button } = await openForm()
    type(field, value)

    // when
    fireEvent.click(button)

    // then
    await screen.findByText('Address: Anna@Example.com')
    expect(JSON.parse(resets()[0][1].body as string)).toEqual({
      email: 'Anna@Example.com',
    })
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R9-S5] A 202 shows the confirmation under the same title', async () => {
  for (const code of languages) {
    // given
    await setUiLanguage(code)
    const request = held()
    backend(request.reply)
    const { text, view, field, button } = await openForm(code)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    type(field, 'anna@example.com')
    button.focus()
    fireEvent.click(button)

    // when
    await act(async () => request.answer(accepted()))

    // then the region that was there before holds the text
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toBe(
      text.forgotPassword.sent +
        text.forgotPassword.sentTo.replace('{{email}}', 'anna@example.com'),
    )
    const banner = screen
      .getByText(text.forgotPassword.sent)
      .closest(`.${statusStyles.status}`)
    expect(banner?.classList.contains(statusStyles.neutral)).toBe(true)
    expect(title(text.forgotPassword.title)).toBeTruthy()
    await waitForFocus(title(text.forgotPassword.title))
    const link = screen.getByRole('link', { name: text.join.signIn })
    expect(link.getAttribute('href')).toBe('/login')
    expect(
      region.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // and nothing of the form is left
    expect(screen.queryByText(text.forgotPassword.intro)).toBeNull()
    expect(document.querySelector('form')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    view.unmount()
  }
})

test('[web-auth/R9-S6] Nothing from the response body is shown', async () => {
  const bodies = [
    null,
    JSON.stringify({ link: 'http://localhost:8081/set-password#token=xyz' }),
    JSON.stringify({ hint: 'no account' }),
    'not json {',
  ]
  const contents: string[] = []
  for (const body of bodies) {
    // given
    backend(() => new Response(body, { status: 202 }))
    const { view, field, button } = await openForm()
    type(field, 'anna@example.com')

    // when
    fireEvent.click(button)
    await screen.findByText('Address: anna@example.com')

    // then
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([en.join.signIn])
    contents.push(screen.getByRole('main').innerHTML)
    view.unmount()
  }
  expect(new Set(contents).size).toBe(1)
  expect(contents[0]).not.toMatch(/token|xyz|no account|not json/)
})

test('[web-auth/R9-S7] A refused address is marked at the field', async () => {
  for (const code of ['INVALID_FORMAT', 'TOO_LONG', 'REQUIRED'] as const) {
    // given
    let request = held()
    backend(() => request.reply())
    const { view, field, button } = await openForm()
    type(field, 'anna')
    button.focus()
    fireEvent.click(button)

    // when
    const refused = () =>
      problem(400, 'VALIDATION_FAILED', [{ field: 'email', code }])
    await act(async () => request.answer(refused()))

    // then
    expect(resets()).toHaveLength(1)
    expect(field.value).toBe('anna')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(description(field)).toBe(en.fieldErrors[code])
    await waitForFocus(field)
    expect(screen.queryByRole('alert'), 'no banner').toBeNull()

    // and typing removes the message
    type(field, 'anna@')
    expect(field.getAttribute('aria-invalid')).toBeNull()
    expect(screen.queryByText(en.fieldErrors[code])).toBeNull()

    // and a new submit removes it while the request runs
    request = held()
    fireEvent.click(button)
    await act(async () => request.answer(refused()))
    expect(screen.getByText(en.fieldErrors[code])).toBeTruthy()
    request = held()
    fireEvent.click(button)
    expect(screen.queryByText(en.fieldErrors[code])).toBeNull()
    expect(field.getAttribute('aria-invalid')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }

  for (const errors of [undefined, [{ field: 'name', code: 'REQUIRED' }]]) {
    // given
    backend(() => problem(400, 'VALIDATION_FAILED', errors))
    const { view, field, button } = await openForm()
    type(field, 'anna')

    // when
    fireEvent.click(button)

    // then
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
    expect(field.getAttribute('aria-invalid')).toBeNull()
    view.unmount()
  }
})

const failures: Array<
  [string, () => Response | Promise<Response>, keyof typeof en.errors]
> = [
  ['400', () => problem(400, 'MALFORMED_REQUEST'), 'MALFORMED_REQUEST'],
  ['403', () => problem(403, 'CSRF_INVALID'), 'CSRF_INVALID'],
  [
    '429',
    () => problem(429, 'RATE_LIMITED', undefined, { 'Retry-After': '120' }),
    'RATE_LIMITED',
  ],
  ['500', () => problem(500, 'INTERNAL_ERROR'), 'INTERNAL_ERROR'],
  ['502', () => new Response('Bad gateway', { status: 502 }), 'generic'],
  [
    '200',
    () =>
      new Response('<html></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    'generic',
  ],
  [
    'network',
    () => Promise.reject(new TypeError('Failed to fetch')),
    'generic',
  ],
]

test('[web-auth/R9-S8] A failed request keeps the form, says why and returns the focus', async () => {
  for (const code of languages) {
    for (const [name, answer, key] of failures) {
      for (const by of ['button', 'Enter']) {
        // given
        await setUiLanguage(code)
        const request = held()
        backend(async () => {
          await request.reply()
          return answer()
        })
        const { text, view, field, button } = await openForm(code)
        type(field, 'anna@example.com')
        const control = by === 'button' ? button : field
        const run = `${code} ${name} ${by}`

        // when; a browser takes the focus from a control that gets disabled
        control.focus()
        if (by === 'button') fireEvent.click(button)
        else fireEvent.submit(form(field))
        control.blur()
        await act(async () => request.answer(accepted()))

        // then
        const alert = await screen.findByRole('alert')
        expect(alert.textContent, run).toBe(text.errors[key])
        if (name === '429') {
          expect(alert.textContent).toBe(
            code === 'en'
              ? 'Too many requests. Try again in a few minutes.'
              : 'Слишком много запросов. Попробуйте через несколько минут.',
          )
        }
        expect(
          alert.compareDocumentPosition(button) &
            Node.DOCUMENT_POSITION_FOLLOWING,
          run,
        ).toBeTruthy()
        expect(screen.queryByText(text.forgotPassword.sent), run).toBeNull()
        expect(field.value, run).toBe('anna@example.com')
        expect(field.disabled, run).toBe(false)
        expect((button as HTMLButtonElement).disabled, run).toBe(false)
        await waitForFocus(control)
        view.unmount()
      }
    }
  }
})

test('[web-auth/R9-S9] A retry after an error sends one request and shows the confirmation', async () => {
  // given
  let answer: () => Response = () => problem(500, 'INTERNAL_ERROR')
  backend(() => answer())
  const { field, button } = await openForm()
  type(field, 'anna@example.com')
  fireEvent.click(button)
  await screen.findByRole('alert')

  // when
  answer = accepted
  fireEvent.click(button)

  // then
  await screen.findByText(en.forgotPassword.sent)
  expect(resets()).toHaveLength(2)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-auth/R9-S10] A request that does not answer stays busy', async () => {
  // given
  backend(() => unanswered(resets()[0][1].signal))
  const { field, button } = await openForm()
  type(field, 'anna@example.com')

  // when more than 10 seconds pass, up to just before the limit
  vi.useFakeTimers()
  button.focus()
  fireEvent.click(button)
  dropFocus()
  expect(document.activeElement).not.toBe(button)
  await act(() => vi.advanceTimersByTimeAsync(29_999))

  // then
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(resets()).toHaveLength(1)
  expect(resets()[0][1].signal?.aborted ?? false).toBe(false)

  // when 30 seconds pass
  await act(() => vi.advanceTimersByTimeAsync(1))

  // then
  expect(resets()[0][1].signal?.aborted).toBe(true)
  expect(resets()).toHaveLength(1)
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe(en.errors.timeout)
  expect(
    alert.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(field.value).toBe('anna@example.com')
  expect(field.disabled).toBe(false)
  expect((button as HTMLButtonElement).disabled).toBe(false)
  expect(document.activeElement).toBe(button)
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(resets()).toHaveLength(1)
})

test('[web-auth/R9-S11] A first load by URL moves focus nowhere; Back to it focuses the title', async () => {
  // given
  backend()

  // when the page is opened by its URL
  await openForm()

  // then
  expect(document.activeElement).toBe(document.body)

  // when "Sign in" is activated, then Back
  fireEvent.click(screen.getByRole('link', { name: en.join.signIn }))
  await screen.findByRole('heading', { name: en.login.title })
  await goBack()

  // then
  await screen.findByRole('heading', { name: en.forgotPassword.title })
  await waitForFocus(() => title())
})

async function comeByLink() {
  const view = open('/login')
  fireEvent.click(
    await screen.findByRole('link', { name: en.login.forgotPassword }),
  )
  await screen.findByRole('heading', { name: en.forgotPassword.title })
  return view
}

test('[web-auth/R9-S11] The link on /login, and Forward after Back, focus the title; a reload moves focus nowhere', async () => {
  // given
  backend()

  // when the visitor comes by the link
  const view = await comeByLink()

  // then
  await waitForFocus(() => title())

  // when Back, then Forward
  await goBack()
  await screen.findByRole('heading', { name: en.login.title })
  await goBack(1)

  // then
  await screen.findByRole('heading', { name: en.forgotPassword.title })
  await waitForFocus(() => title())

  // when the page is reloaded, on the same history entry
  view.unmount()
  render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )

  // then
  await screen.findByLabelText(en.login.email)
  expect(window.location.pathname).toBe('/forgot-password')
  expect(document.activeElement).toBe(document.body)
})

test('[web-auth/R10-S1] The login page has the link after the submit button, then the help text', async () => {
  const words = {
    en: {
      submit: 'Sign in',
      link: 'Forgot password?',
      help: 'Use “Forgot password?” to get a link by email. If the email does not arrive, ask your teacher or administrator for a new link.',
    },
    ru: {
      submit: 'Войти',
      link: 'Забыли пароль?',
      help: 'Ссылку по почте можно получить через «Забыли пароль?». Если письмо не приходит, попросите у\u00a0учителя или администратора новую ссылку.',
    },
  }
  const shipped = {
    en,
    ru: JSON.parse(
      readFileSync(`${import.meta.dirname}/../i18n/ru.json`, 'utf8'),
    ) as typeof ru,
  }
  for (const code of languages) {
    for (const failed of [false, true]) {
      // given
      await setUiLanguage(code)
      fetchMock.mockImplementation(async (url: string) =>
        url === '/api/auth/login'
          ? problem(401, 'INVALID_CREDENTIALS')
          : problem(401, 'UNAUTHENTICATED'),
      )
      const view = open('/login')
      const button = await screen.findByRole('button', {
        name: words[code].submit,
      })
      if (failed) {
        type(screen.getByLabelText(bundles[code].login.email), 'a@example.com')
        type(screen.getByLabelText(bundles[code].login.password), 'wrong')
        fireEvent.click(button)
        await screen.findByRole('alert')
      }

      // when
      const link = screen.getByRole('link', { name: words[code].link })
      // the shipped file holds U+00A0, which the Vitest setup reads as a space
      const help = screen.getByText(words[code].help.replaceAll('\u00a0', ' '))
      expect(shipped[code].login.linkHint).toBe(words[code].help)

      // then
      expect(link.getAttribute('href')).toBe('/forgot-password')
      for (const [before, after] of [
        [button, link],
        [link, help],
      ]) {
        expect(
          before.compareDocumentPosition(after) &
            Node.DOCUMENT_POSITION_FOLLOWING,
          `${code} ${failed}`,
        ).toBeTruthy()
      }
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-auth/R9-S12] A signed-in person is sent to the cabinet and no request is sent', async () => {
  for (const [role, path] of [
    ['ADMIN', '/admin'],
    ['TEACHER', '/teacher'],
    ['STUDENT', '/student'],
  ]) {
    // given
    backend(accepted, () => user(role))

    // when
    const view = open()

    // then
    await vi.waitFor(() => expect(window.location.pathname).toBe(path))
    expect(
      screen.queryByRole('heading', { name: en.forgotPassword.title }),
    ).toBeNull()
    expect(resets()).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R9-S13] The session check comes first, then the form', async () => {
  // given the current-user request is held
  const first = held()
  backend(accepted, first.reply)

  // when
  const view = open()

  // then the loading text is in the public frame, with no form
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.getByRole('banner')).toBeTruthy()
  expect(document.querySelector('form')).toBeNull()

  // and after a 401 the form is shown
  await act(async () => first.answer(problem(401, 'UNAUTHENTICATED')))
  expect(await screen.findByLabelText(en.login.email)).toBeTruthy()
  expect(resets()).toHaveLength(0)
  view.unmount()

  // given the current-user request fails
  let me: Answer = () => Promise.reject(new TypeError('Failed to fetch'))
  backend(accepted, () => me())
  open()
  await screen.findByText(en.startup.error)
  expect(screen.getByRole('banner')).toBeTruthy()
  expect(document.querySelector('form')).toBeNull()

  // when "Try again" finds nobody
  me = () => problem(401, 'UNAUTHENTICATED')
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then
  expect(await screen.findByLabelText(en.login.email)).toBeTruthy()
  await waitForFocus(() => title())
  expect(resets()).toHaveLength(0)
})

test('[web-auth/R9-S14] A reload or Back keeps nothing', async () => {
  // given a visitor came from /login and sees the confirmation
  backend()
  const view = await comeByLink()
  type(screen.getByLabelText(en.login.email), 'anna@example.com')
  const entries = window.history.length
  fireEvent.click(
    screen.getByRole('button', { name: en.forgotPassword.submit }),
  )
  await screen.findByText(en.forgotPassword.sent)
  expect(window.history.length, 'no new history entry').toBe(entries)

  // when the page is reloaded
  view.unmount()
  const reloaded = render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )

  // then the form is empty
  const field = await screen.findByLabelText<HTMLInputElement>(en.login.email)
  expect(field.value).toBe('')
  expect(screen.queryByText(en.forgotPassword.sent)).toBeNull()

  // and Back from the confirmation shows /login
  type(field, 'anna@example.com')
  fireEvent.click(
    screen.getByRole('button', { name: en.forgotPassword.submit }),
  )
  await screen.findByText(en.forgotPassword.sent)
  await goBack()
  await screen.findByRole('heading', { name: en.login.title })
  expect(window.location.pathname).toBe('/login')

  // and opening the page again shows the empty form
  await goBack(1)
  const again = await screen.findByLabelText<HTMLInputElement>(en.login.email)
  expect(again.value).toBe('')
  expect(screen.queryByText(en.forgotPassword.sent)).toBeNull()
  reloaded.unmount()
})

test('[web-auth/R9-S15] The address stays out of URLs and the console', async () => {
  const methods = ['log', 'info', 'warn', 'error', 'debug'] as const
  for (const answer of [accepted, () => problem(500, 'INTERNAL_ERROR')]) {
    // given
    const spies = methods.map((method) => vi.spyOn(console, method))
    backend(answer)
    const { view, field, button } = await openForm()
    type(field, 'anna@example.com')

    // when
    fireEvent.click(button)
    await vi.waitFor(() =>
      expect(
        screen.queryByRole('alert') ??
          screen.queryByText(en.forgotPassword.sent),
      ).toBeTruthy(),
    )

    // then
    const seen = [
      window.location.href,
      ...fetchMock.mock.calls.map(([url]) => String(url)),
      // As text for strings and errors, as JSON for what an object holds.
      ...spies.flatMap((spy) =>
        spy.mock.calls.flatMap((call) => [String(call), JSON.stringify(call)]),
      ),
    ]
    for (const text of seen) {
      expect(text).not.toMatch(/anna|example\.com/)
    }
    expect(resets()[0][1].body).toContain('anna@example.com')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-client/R20-S1] The forgot-password page shows the language select in the band at every width', async () => {
  for (const wide of [false, true]) {
    // given
    backend()

    // when
    const view = open('/forgot-password', wide)
    await screen.findByLabelText(en.login.email)

    // then
    const select = screen.getByRole('combobox', { name: en.uiLanguage.label })
    expect(select.closest('header'), `${wide}`).toBe(screen.getByRole('banner'))
    expect(emptyStatuses(), 'only the page region waits').toHaveLength(1)
    view.unmount()
  }
})

test('[web-client/R20-S3] The forgot-password page has the select in the band as its first tab stop', async () => {
  // given
  backend()

  // when
  const { field } = await openForm()

  // then
  const select = screen.getByRole('combobox', { name: en.uiLanguage.label })
  const band = screen.getByRole('banner')
  const main = screen.getByRole('main')
  expect(band.contains(select)).toBe(true)
  expect(main.contains(select)).toBe(false)
  expect(select.closest('form')).toBeNull()
  expect(form(field).contains(select)).toBe(false)
  expect(
    band.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    select.compareDocumentPosition(title()) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    document.querySelector('a[href], button, input, select, textarea'),
  ).toBe(select)
})
