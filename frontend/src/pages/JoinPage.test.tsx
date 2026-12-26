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
import '../i18n'
import statusStyles from '../ui/StatusMessage.module.css'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import ruRaw from '../i18n/ru.json?raw'
import { defaultTimeZone } from '../timeZones'
import { waitForFocus } from '../test-focus'
import { expectLanguageRetry, languageRequests } from '../test-language-retry'
import { fewTimeZones } from '../test-timezones'

const fetchMock = vi.fn()
// Set by the tests that call `fewTimeZones()`.
let zoneList: ReturnType<typeof fewTimeZones> | undefined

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

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function person(role: string, name = 'Anna') {
  return json({
    id: '1',
    name,
    email: 'anna@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: role === 'ADMIN' ? undefined : 'en',
  })
}

type Handler = (init: RequestInit) => Response | Promise<Response>

// A visitor is anonymous until `session` is set. `join` sets it unless it is told not to.
const world: { session?: string } = {}
let routes: Record<string, Handler> = {}

function backend(custom: Record<string, Handler> = {}, session?: string) {
  world.session = session
  routes = {
    me: () =>
      world.session ? person(world.session) : problem(401, 'UNAUTHENTICATED'),
    languages: () =>
      json([
        { code: 'en', content: false },
        { code: 'ru', content: false },
      ]),
    'join-links/preview': () => json({ teacherName: 'Мария' }),
    'join-links/join': () => {
      world.session = 'STUDENT'
      return json({ id: '1' }, 201)
    },
    ...custom,
  }
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const handler = routes[path]
    return Promise.resolve(handler ? handler(init) : problem(404, 'NOT_FOUND'))
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    ([url]) => String(url).replace('/api/', '').split('?')[0] === path,
  )
}

function bodyOf(call: unknown[]) {
  return JSON.parse(String((call[1] as RequestInit).body)) as Record<
    string,
    string
  >
}

function open(path = '/join#token=abc', strict = false) {
  window.history.replaceState(null, '', path)
  const app = (
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{app}</StrictMode> : app)
}

function held() {
  let release: (response: Response | Promise<Response>) => void = () =>
    undefined
  const gate = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { gate, release }
}

const form = {
  name: () => screen.getByLabelText(en.join.name),
  email: () => screen.getByLabelText(en.join.email),
  zone: () => screen.getByLabelText(en.join.timeZone) as HTMLSelectElement,
  language: () =>
    screen.getByLabelText(en.join.nativeLanguage) as HTMLSelectElement,
  password: () => screen.getByLabelText(en.join.password),
  confirm: () => screen.getByLabelText(en.join.confirm),
  submit: () => screen.getByRole('button', { name: en.join.submit }),
}

async function waitForForm(listed = true) {
  await screen.findByLabelText(en.join.name)
  // the language list has arrived once an option beyond the placeholder exists
  if (listed) {
    await waitFor(() =>
      expect(form.language().options.length).toBeGreaterThan(1),
    )
  }
}

// What a browser does with the focus of a control that gets disabled: it goes to the page.
// jsdom keeps it, and its `blur()` does nothing on a disabled control.
function blur() {
  const other = document.body.appendChild(document.createElement('button'))
  other.focus()
  other.remove()
  expect(document.activeElement).toBe(document.body)
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } })
}

async function fill(options: { language?: string; password?: string } = {}) {
  await waitForForm(options.language !== '')
  type(form.name(), 'Anna Student')
  type(form.email(), 'Anna@Example.com')
  if (options.language !== '') {
    type(form.language(), options.language ?? 'en')
  }
  const password = options.password ?? 'student-pass-1'
  type(form.password(), password)
  type(form.confirm(), password)
}

// A form banner sits inside the form, before the submit.
function expectAboveSubmit(banner: HTMLElement) {
  const submit = form.submit()
  expect(banner.closest('form')).toBe(submit.closest('form'))
  expect(
    banner.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  zoneList?.mockRestore()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
  await setUiLanguage('en')
})

test('[web-auth/R7-S1] A visitor joins and lands in the student cabinet', async () => {
  // given: the session load that follows the join is held
  const me = held()
  let holding = true
  backend({
    me: () => {
      if (!world.session) return problem(401, 'UNAUTHENTICATED')
      if (!holding) return person(world.session)
      holding = false
      return me.gate
    },
    // a student signed in meanwhile in another tab: the join answers 200
    'join-links/join': () => {
      world.session = 'STUDENT'
      return json({ teacherId: '2' })
    },
  })
  const view = open()
  await fill()
  // every text added to the page from now on, so a view that flashed is caught
  const added: string[] = []
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => added.push(node.textContent ?? ''))
    }
  })
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  })

  // when
  fireEvent.click(form.submit())

  // then, while the session load is held, no signed-in student view
  await waitFor(() => expect(calls('me')).toHaveLength(2))
  expect(screen.queryByText(/You are signed in as/)).toBeNull()
  expect(screen.queryByRole('button', { name: /^Join / })).toBeNull()

  // when the session load answers
  me.release(person('STUDENT'))

  // then
  expect(
    await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  observer.disconnect()
  expect(added.some((text) => text.includes('You are signed in as'))).toBe(
    false,
  )
  expect(calls('join-links/join')).toHaveLength(1)
  expect(calls('join-links/preview')).toHaveLength(1)
  expect(bodyOf(calls('join-links/join')[0])).toEqual({
    token: 'abc',
    name: 'Anna Student',
    email: 'Anna@Example.com',
    timeZone: defaultTimeZone(),
    nativeLanguage: 'en',
    password: 'student-pass-1',
  })
  expect(screen.queryByText(/You are signed in as/)).toBeNull()
  expect(window.location.pathname).toBe('/join')
  // gone after a reload
  view.unmount()
  open('/student')
  await screen.findByRole('heading', { level: 1 })
  expect(screen.queryByText(/You joined/)).toBeNull()
})

test('[web-auth/R7-S2] The token stays in the address bar', async () => {
  // given
  backend()

  // when
  const view = open('/join#token=abc', true)
  await waitForForm()

  // then
  expect(window.location.hash).toBe('#token=abc')
  expect(calls('join-links/preview').length).toBeGreaterThan(0)
  for (const call of calls('join-links/preview')) {
    expect(bodyOf(call)).toEqual({ token: 'abc' })
  }

  // when the page is loaded again
  view.unmount()
  fetchMock.mockClear()
  open('/join#token=abc', true)
  await waitForForm()

  // then
  expect(window.location.hash).toBe('#token=abc')
  expect(bodyOf(calls('join-links/preview')[0])).toEqual({ token: 'abc' })
})

test('[web-auth/R7-S3] A link without a token', async () => {
  for (const path of ['/join', '/join#token=']) {
    // given a visitor
    backend()
    const view = open(path)

    // then
    expect(
      await screen.findByRole('heading', { name: en.join.title }),
    ).toBeTruthy()
    expect(await screen.findByText(en.join.linkIncomplete)).toBeTruthy()
    expect(
      screen.getByRole('link', { name: en.join.signIn }).getAttribute('href'),
    ).toBe('/login')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(calls('join-links/preview')).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // given a signed-in teacher
  backend({}, 'TEACHER')
  open('/join')

  // then
  expect(await screen.findByText(en.join.linkIncomplete)).toBeTruthy()
  expect(
    screen.getByRole('link', { name: en.join.cabinet }).getAttribute('href'),
  ).toBe('/teacher')
  expect(screen.queryByRole('link', { name: en.join.signIn })).toBeNull()
  expect(screen.queryByText(en.join.staff)).toBeNull()
  expect(calls('join-links/preview')).toHaveLength(0)
  expect(calls('join-links/join')).toHaveLength(0)
})

test('[web-auth/R7-S4] The check waits for the session check', async () => {
  // given
  const me = held()
  backend({ me: () => problem(401, 'UNAUTHENTICATED') })
  fetchMock.mockImplementationOnce(() => me.gate)

  // when
  open()

  // then
  expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(calls('join-links/preview')).toHaveLength(0)

  // when the session check ends
  me.release(problem(401, 'UNAUTHENTICATED'))

  // then
  await waitForForm()
  expect(calls('join-links/preview')).toHaveLength(1)
})

test('[web-auth/R7-S5] The form and its native-language hint', async () => {
  for (const [code, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    backend()
    await setUiLanguage(code)
    const view = open()

    // when
    await screen.findByLabelText(text.join.name)

    // then
    expect(screen.getByRole('heading', { name: text.join.title })).toBeTruthy()
    expect(
      screen.getByText(text.join.intro.replace('{{teacher}}', 'Мария')),
    ).toBeTruthy()
    const labels = [
      text.join.name,
      text.join.email,
      text.timeZone.search,
      text.join.timeZone,
      text.join.nativeLanguage,
      text.join.password,
      text.join.confirm,
    ]
    const controls = labels.map((label) => screen.getByLabelText(label))
    const all = Array.from(
      document.querySelectorAll('main input, main select'),
    ).filter((element) => (element as HTMLInputElement).type !== 'hidden')
    expect(all).toEqual(controls)
    const zone = controls[3] as HTMLSelectElement
    const language = controls[4] as HTMLSelectElement
    expect(zone.value).toBe(defaultTimeZone())
    expect(language.value).toBe('')
    expect(language.selectedOptions[0].textContent).toBe(text.languages.choose)
    const hint = document.getElementById(
      language.getAttribute('aria-describedby') ?? '',
    )
    expect(hint?.textContent).toBe(text.join.languageHint)
    expect(controls[5].getAttribute('autocomplete')).toBe('new-password')
    expect(controls[6].getAttribute('autocomplete')).toBe('new-password')
    // the full-width variant of web-client R27 (decision 29); widths in e2e/joinFrame.spec.ts
    expect(
      screen.getByRole('button', { name: text.join.submit }).className,
    ).toContain('fullWidth')
    view.unmount()
  }
})

test('[web-auth/R7-S6] No language chosen sends nothing', async () => {
  // given
  backend()
  open()
  await fill({ language: '' })

  // when
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.languages.required)).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(0)
  expect(document.activeElement).toBe(form.language())
})

test('[web-auth/R7-S7] Password checks are those of set-password', async () => {
  // given
  backend()
  open()
  await fill()

  // when a pair that differs
  type(form.password(), 'abc')
  type(form.confirm(), 'abd')
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.password.tooShort)).toBeTruthy()
  expect(screen.getByText(en.password.mismatch)).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(0)
  expect(form.submit().hasAttribute('disabled')).toBe(false)

  // when the password is too long in bytes
  const long = 'ж'.repeat(40)
  type(form.password(), long)
  type(form.confirm(), long)
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.password.tooLong)).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(0)
  expect(form.submit().hasAttribute('disabled')).toBe(false)
})

test('[web-auth/R7-S8] A field the backend rejects is marked', async () => {
  // given
  backend({
    'join-links/join': () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'email', code: 'INVALID_FORMAT' },
        { field: 'name', code: 'REQUIRED' },
      ]),
  })
  open()
  await fill()

  // when
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.fieldErrors.REQUIRED)).toBeTruthy()
  expect(screen.getByText(en.fieldErrors.INVALID_FORMAT)).toBeTruthy()
  await waitFor(() => expect(document.activeElement).toBe(form.name()))
  expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
  expect((form.email() as HTMLInputElement).value).toBe('Anna@Example.com')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-auth/R7-S9] An email that has an account', async () => {
  // given
  backend({ 'join-links/join': () => problem(409, 'EMAIL_TAKEN') })
  open()
  await fill()

  // when
  fireEvent.click(form.submit())

  // then
  const banner = await screen.findByRole('alert')
  expect(banner.textContent).toContain(
    'An account with this email already exists. Sign in to join Мария, or use another email.',
  )
  expect(
    within(banner)
      .getByRole('link', { name: en.join.signIn })
      .getAttribute('href'),
  ).toBe('/login')
  expectAboveSubmit(banner)
  await waitFor(() => expect(document.activeElement).toBe(form.email()))
  expect(form.email().getAttribute('aria-invalid')).toBe('true')
  expect(form.email().getAttribute('aria-describedby')).toBe(banner.id)
  expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
  expect((form.email() as HTMLInputElement).value).toBe('Anna@Example.com')

  // when the person types in the email field
  type(form.email(), 'other@example.com')

  // then the banner and the mark are gone, focus stays and the other values are kept
  expect(screen.queryByRole('alert')).toBeNull()
  expect(form.email().hasAttribute('aria-invalid')).toBe(false)
  expect(form.email().hasAttribute('aria-describedby')).toBe(false)
  expect(document.activeElement).toBe(form.email())
  expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
  expect((form.password() as HTMLInputElement).value).toBe('student-pass-1')

  // when a later submit, then a new request
  fireEvent.click(form.submit())
  await waitFor(() => expect(calls('join-links/join')).toHaveLength(2))

  // given the same in Russian
  cleanup()
  await setUiLanguage('ru')
  open()
  type(await screen.findByLabelText(ru.join.name), 'Anna Student')
  type(screen.getByLabelText(ru.join.email), 'anna@example.com')
  const language = screen.getByLabelText(
    ru.join.nativeLanguage,
  ) as HTMLSelectElement
  await waitFor(() => expect(language.options.length).toBeGreaterThan(1))
  type(language, 'en')
  type(screen.getByLabelText(ru.join.password), 'student-pass-1')
  type(screen.getByLabelText(ru.join.confirm), 'student-pass-1')

  // when
  fireEvent.click(screen.getByRole('button', { name: ru.join.submit }))

  // then the Russian text, shipped with a non-breaking space after «с» and «к»
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Учётная запись с этой электронной почтой уже существует. Войдите, чтобы присоединиться к учителю: Мария, или укажите другую почту.',
  )
  expect((JSON.parse(ruRaw) as typeof ru).join.emailTaken).toBe(
    'Учётная запись с\u00a0этой электронной почтой уже существует. Войдите, чтобы присоединиться к\u00a0учителю: {{teacher}}, или укажите другую почту.',
  )
})

test('[web-auth/R7-S9] Editing another field keeps the banner, and focus goes only to the email', async () => {
  // given a held join, with the focus lost as in a browser that disables a focused control
  const join = held()
  backend({ 'join-links/join': () => join.gate })
  open()
  await fill()
  form.submit().focus()
  fireEvent.click(form.submit())
  await screen.findByRole('button', { name: en.join.submitting })
  blur()
  const submit = screen.getByRole('button', { name: en.join.submitting })
  const focused: Element[] = []
  const record = (event: Event) => focused.push(event.target as Element)
  document.addEventListener('focusin', record)

  // when the email is refused
  join.release(problem(409, 'EMAIL_TAKEN'))
  const banner = await screen.findByRole('alert')

  // then focus goes to the email field, never back to the submit first
  await waitFor(() => expect(document.activeElement).toBe(form.email()))
  document.removeEventListener('focusin', record)
  expect(focused).not.toContain(submit)

  // when another field is edited
  type(form.name(), 'Anna')

  // then the banner and the mark stay
  expect(screen.getByRole('alert')).toBe(banner)
  expect(form.email().getAttribute('aria-invalid')).toBe('true')
  expect(form.email().getAttribute('aria-describedby')).toBe(banner.id)
})

test('[web-auth/R7-S10] An invalid, used or replaced link', async () => {
  // given a preview that answers 410
  backend({ 'join-links/preview': () => problem(410, 'LINK_INVALID') })
  const view = open()

  // then
  expect(await screen.findByText(en.errors.LINK_INVALID)).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain(
    en.errors.LINK_INVALID,
  )
  expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
  expect(screen.getByRole('link', { name: en.join.signIn })).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  view.unmount()

  // given a join that answers 410
  backend({ 'join-links/join': () => problem(410, 'LINK_INVALID') })
  open()
  await fill()

  // when
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.errors.LINK_INVALID)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
  expect(screen.getByRole('link', { name: en.join.signIn })).toBeTruthy()
  expect(screen.queryByLabelText(en.join.name)).toBeNull()
  // and the pressed submit is gone: focus is on the title
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: en.join.title }),
    ),
  )
})

test('[web-auth/R7-S11] A failed check can be retried', async () => {
  const failures: Array<[() => Promise<Response> | Response, string]> = [
    [() => Promise.reject(new TypeError('Failed to fetch')), en.errors.generic],
    [() => problem(429, 'RATE_LIMITED'), en.errors.RATE_LIMITED],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  ]
  const title = () => screen.getByRole('heading', { name: en.join.title })
  for (const [index, [fail, message]] of failures.entries()) {
    // given, in the first run a check that fails twice
    let failing = index === 0 ? 2 : 1
    backend({
      'join-links/preview': () =>
        failing-- > 0 ? (fail() as Response) : json({ teacherName: 'Мария' }),
    })
    const view = open()

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(message)
    expect(screen.queryByRole('textbox')).toBeNull()
    const retry = screen.getByRole('button', { name: en.ui.tryAgain })
    expect(retry.className).toContain('secondary')

    if (index === 0) {
      // when Try again is pressed and the check fails again
      fireEvent.click(retry)

      // then the new alert and Try again, and focus is on the title
      await waitFor(() => expect(calls('join-links/preview')).toHaveLength(2))
      expect((await screen.findByRole('alert')).textContent).toContain(message)
      await waitForFocus(() => title())
    }

    // when
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

    // then the form, and focus is on the title, not on the page
    await waitForForm()
    expect(calls('join-links/preview')).toHaveLength(index === 0 ? 3 : 2)
    expect(document.activeElement).toBe(title())
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R7-S12] A failed join keeps the entered values', async () => {
  for (const [answer, message] of [
    [() => problem(429, 'RATE_LIMITED'), en.errors.RATE_LIMITED],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
    [() => Promise.reject(new TypeError('Failed to fetch')), en.errors.generic],
  ] as const) {
    // given
    backend({ 'join-links/join': answer })
    const view = open()
    await fill()

    // when
    fireEvent.click(form.submit())

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(message)
    expectAboveSubmit(alert)
    expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
    expect((form.email() as HTMLInputElement).value).toBe('Anna@Example.com')
    expect(form.language().value).toBe('en')
    expect((form.password() as HTMLInputElement).value).toBe('student-pass-1')
    expect(form.submit().hasAttribute('disabled')).toBe(false)

    // when a second submit
    fireEvent.click(form.submit())

    // then
    await waitFor(() => expect(calls('join-links/join')).toHaveLength(2))
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R7-S12] After a failed join focus returns to the control that had it', async () => {
  zoneList = fewTimeZones()
  const failures = [
    () => problem(429, 'RATE_LIMITED'),
    () => problem(500, 'INTERNAL_ERROR'),
    () => Promise.reject(new TypeError('Failed to fetch')),
    // a failure that is not an `ApiError` (the client wraps network ones): no response at all
    () => undefined as unknown as Response,
  ]
  const presses = [
    // a click that focuses the button (Chromium), and one that does not (WebKit, touch)
    {
      press: () => {
        form.submit().focus()
        fireEvent.click(form.submit())
      },
      back: () => form.submit(),
    },
    { press: () => fireEvent.click(form.submit()), back: () => form.submit() },
    // Enter in a field
    {
      press: () => {
        form.password().focus()
        expect(fireEvent.submit(form.password().closest('form')!)).toBe(false)
      },
      back: () => form.password(),
    },
  ]
  for (const fail of failures) {
    for (const { press, back } of presses) {
      // given a held join
      const join = held()
      backend({ 'join-links/join': () => join.gate })
      const view = open()
      await fill()

      // when the form is submitted and, while the request runs, the focus is lost
      press()
      await screen.findByRole('button', { name: en.join.submitting })
      blur()
      join.release(fail())

      // then
      await screen.findByRole('alert')
      await waitForFocus(back)
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-auth/R7-S12] A control the person moved focus to keeps it, and a second submit changes nothing', async () => {
  // given a join submitted by Enter and held
  const join = held()
  backend({ 'join-links/join': () => join.gate })
  const view = open()
  await fill()
  form.password().focus()
  fireEvent.submit(form.password().closest('form')!)
  await screen.findByRole('button', { name: en.join.submitting })
  const link = screen.getByRole('link', { name: en.join.signIn })

  // when the person moves to the link and the join fails
  link.focus()
  join.release(problem(429, 'RATE_LIMITED'))

  // then the link keeps the focus
  await screen.findByRole('alert')
  expect(form.submit().hasAttribute('disabled')).toBe(false)
  expect(document.activeElement).toBe(link)
  view.unmount()

  // given the same, and a second submit while the request runs
  const again = held()
  backend({ 'join-links/join': () => again.gate })
  open()
  await fill()
  form.password().focus()
  fireEvent.submit(form.password().closest('form')!)
  await screen.findByRole('button', { name: en.join.submitting })
  blur()
  fireEvent.submit(form.name().closest('form')!)

  // when it fails, then focus returns to the field of the request that was sent
  again.release(problem(429, 'RATE_LIMITED'))
  await screen.findByRole('alert')
  await waitForFocus(() => form.password())
})

test('[web-auth/R7-S13] While the join runs', async () => {
  // given
  const join = held()
  backend({ 'join-links/join': () => join.gate as unknown as Response })
  open()
  await fill()

  // when
  fireEvent.click(form.submit())
  fireEvent.submit(form.name().closest('form') as HTMLFormElement)

  // then
  const busy = await screen.findByRole('button', {
    name: en.join.submitting,
  })
  expect(busy.hasAttribute('disabled')).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect(calls('join-links/join')).toHaveLength(1)
  world.session = 'STUDENT'
  join.release(json({ id: '1' }, 201))
  await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария'))
})

test('[web-auth/R7-S13] The fields are disabled while the join runs, and enabled after a failure', async () => {
  // given a held join
  const join = held()
  backend({ 'join-links/join': () => join.gate })
  open()
  await fill()
  const controls = () => [
    form.name(),
    form.email(),
    screen.getByLabelText(en.timeZone.search),
    form.zone(),
    form.language(),
    form.password(),
    form.confirm(),
    ...[en.join.password, en.join.confirm].map((label) =>
      screen.getByRole('button', {
        name: en.ui.showPassword.replace('{{label}}', label),
      }),
    ),
  ]
  const disabled = () =>
    controls().map((control) => (control as HTMLInputElement).disabled)
  expect(disabled()).not.toContain(true)

  // when
  fireEvent.click(form.submit())
  await screen.findByRole('button', { name: en.join.submitting })

  // then all are disabled and keep their values
  expect(disabled()).not.toContain(false)
  expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
  expect((form.password() as HTMLInputElement).value).toBe('student-pass-1')

  // and after the request fails they are enabled again
  join.release(problem(429, 'RATE_LIMITED'))
  await screen.findByRole('alert')
  expect(disabled()).not.toContain(true)
})

test('[web-auth/R7-S14] A visitor with an account is pointed to Sign in', async () => {
  // given
  backend()
  open()

  // when
  await waitForForm()

  // then
  const line = screen.getByText(en.join.haveAccount, { exact: false })
  const link = within(line).getByRole('link', { name: en.join.signIn })
  expect(link.getAttribute('href')).toBe('/login')
  expect(line.textContent).toBe(`${en.join.haveAccount} ${en.join.signIn}`)
})

test('[web-auth/R7-S15] The session check fails', async () => {
  for (const answer of [
    () => Promise.reject(new TypeError('Failed to fetch')),
    () => problem(500, 'INTERNAL_ERROR'),
  ]) {
    // given
    let failing = true
    backend({
      me: () =>
        failing ? (answer() as Response) : problem(401, 'UNAUTHENTICATED'),
    })
    const view = open()

    // then
    expect(await screen.findByText(en.startup.error)).toBeTruthy()
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText(/Мария/)).toBeNull()
    expect(calls('join-links/preview')).toHaveLength(0)
    expect(document.activeElement).toBe(document.body)

    // when the backend recovers
    failing = false
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

    // then the form, and focus is on the title, not on the page
    await waitForForm()
    expect(calls('join-links/preview')).toHaveLength(1)
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: en.join.title }),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R7-S16] A join that worked but the session load fails', async () => {
  // given: the join answers 200, because a student signed in meanwhile in another tab,
  // and the session load that follows fails
  let meFails = false
  backend({
    me: () =>
      meFails
        ? problem(500, 'INTERNAL_ERROR')
        : world.session
          ? person('STUDENT')
          : problem(401, 'UNAUTHENTICATED'),
    'join-links/join': () => {
      world.session = 'STUDENT'
      meFails = true
      return json({ teacherId: '2' })
    },
  })
  open()
  await fill()

  // when
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.startup.error)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
  expect(screen.queryByLabelText(en.join.name)).toBeNull()
  expect(calls('join-links/join')).toHaveLength(1)
  // the form is gone: focus is on the title
  await waitForFocus(() => screen.getByRole('heading', { name: en.join.title }))

  // when the backend recovers
  meFails = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then
  expect(
    await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(1)
  expect(screen.queryByLabelText(en.join.name)).toBeNull()
})

test('A join whose session load is not a user ends in the startup error', async () => {
  // given: the session load that follows the join answers 200 with a body that is no user
  let joined = false
  backend({
    me: () => (joined ? json({}) : problem(401, 'UNAUTHENTICATED')),
    'join-links/join': () => {
      joined = true
      return json({ id: '1' }, 201)
    },
  })
  open()
  await fill()

  // when
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.startup.error)).toBeTruthy()
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(1)
})

test('[web-auth/R7-S16] The same for a signed-in student: the retry opens the cabinet', async () => {
  // given a signed-in student; the join answers 200 and the session load that follows fails
  let meFails = false
  backend(
    {
      me: () => (meFails ? problem(500, 'INTERNAL_ERROR') : person('STUDENT')),
      'join-links/join': () => {
        meFails = true
        return json({ teacherId: '2' })
      },
    },
    'STUDENT',
  )
  open()

  // when
  fireEvent.click(await screen.findByRole('button', { name: joinButton() }))

  // then
  expect(await screen.findByText(en.startup.error)).toBeTruthy()
  expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()
  await waitForFocus(() => screen.getByRole('heading', { name: en.join.title }))

  // when the backend recovers
  meFails = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then the cabinet with the status, not the Join button again, and no second request
  expect(
    await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  expect(
    screen.getByRole('heading', { level: 1, name: en.cabinet.student }),
  ).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(1)
  expect(calls('join-links/preview')).toHaveLength(1)
})

test('[web-auth/R7-S17] The language list fails or is slow', async () => {
  // given a held list
  const list = held()
  backend({ languages: () => list.gate as unknown as Response })
  const view = open()

  // when
  const name = await screen.findByLabelText(en.join.name)

  // then only the first option, and the other fields work
  expect(form.language().options).toHaveLength(1)
  type(name, 'Anna')
  expect((name as HTMLInputElement).value).toBe('Anna')
  list.release(json([{ code: 'en', content: false }]))
  await waitFor(() => expect(form.language().options).toHaveLength(2))
  view.unmount()

  // given a failing list
  let failing = true
  backend({
    languages: () =>
      failing
        ? problem(500, 'INTERNAL_ERROR')
        : json([{ code: 'en', content: false }]),
  })
  open()
  await screen.findByText(en.languages.loadFailed)
  await fill({ language: '' })

  // when
  fireEvent.click(form.submit())

  // then
  expect(await screen.findByText(en.languages.required)).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(0)

  // when
  failing = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then
  await waitFor(() => expect(form.language().options).toHaveLength(2))
  expect(screen.queryByText(en.languages.loadFailed)).toBeNull()
})

const joinButton = (copy = en) =>
  copy.join.joinButton.replace('{{teacher}}', 'Мария')

test('[web-auth/R8-S1] A signed-in student joins only by pressing the button', async () => {
  // given a signed-in student with no teacher and a held join
  const join = held()
  backend({ 'join-links/join': () => join.gate }, 'STUDENT')
  open()

  // when the page is shown
  const button = await screen.findByRole('button', { name: joinButton() })

  // then the title, the signed-in line and the button, no form and no join yet
  expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
  expect(
    screen.getByText(en.join.signedInAs.replace('{{name}}', 'Anna')),
  ).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByLabelText(en.join.password)).toBeNull()
  expect(calls('join-links/join')).toHaveLength(0)

  // when the button is pressed, twice
  fireEvent.click(button)

  // then it is busy and disabled while the request runs
  const busy = await screen.findByRole('button', { name: en.join.joining })
  expect(busy.getAttribute('aria-busy')).toBe('true')
  expect((busy as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(busy)

  // when the join answers 200
  join.release(json({ teacherId: '2' }))

  // then exactly one join with the token only, and the cabinet with the status
  expect(
    await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  expect(
    screen.getByRole('heading', { level: 1, name: en.cabinet.student }),
  ).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(1)
  expect(bodyOf(calls('join-links/join')[0])).toEqual({ token: 'abc' })
  expect(calls('join-links/preview')).toHaveLength(1)
  cleanup()

  // given the same in Russian
  await setUiLanguage('ru')
  const ruJoin = held()
  backend({ 'join-links/join': () => ruJoin.gate }, 'STUDENT')
  open()

  // when
  fireEvent.click(await screen.findByRole('button', { name: joinButton(ru) }))

  // then
  const ruBusy = await screen.findByRole('button', { name: ru.join.joining })
  expect(ruBusy.getAttribute('aria-busy')).toBe('true')
  ruJoin.release(json({ teacherId: '2' }))
  expect(
    await screen.findByText(ru.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  // given a session load that fails after the join
  await setUiLanguage('en')
  let meFails = false
  backend(
    {
      me: () => (meFails ? problem(500, 'INTERNAL_ERROR') : person('STUDENT')),
      'join-links/join': () => {
        meFails = true
        return json({ teacherId: '2' })
      },
    },
    'STUDENT',
  )
  open()

  // when
  fireEvent.click(await screen.findByRole('button', { name: joinButton() }))

  // then the startup error replaces the button and focus is on the title
  await screen.findByText(en.startup.error)
  expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()
  await waitForFocus(() => screen.getByRole('heading', { name: en.join.title }))

  // and Try again opens the cabinet with the status, with no second join request
  meFails = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  expect(
    await screen.findByText(en.join.joined.replace('{{teacher}}', 'Мария')),
  ).toBeTruthy()
  expect(calls('join-links/join')).toHaveLength(1)
})

test('[web-auth/R8-S2] A student already with this teacher', async () => {
  // given
  backend(
    { 'join-links/join': () => problem(409, 'ALREADY_ENROLLED') },
    'STUDENT',
  )
  open()

  // when
  fireEvent.click(await screen.findByRole('button', { name: joinButton() }))

  // then the button gives way to a neutral status and the cabinet link
  const status = await screen.findByRole('status')
  expect(status.textContent).toBe(
    en.join.alreadyEnrolled.replace('{{teacher}}', 'Мария'),
  )
  expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()
  const link = screen.getByRole('link', { name: en.join.cabinet })
  expect(link.getAttribute('href')).toBe('/student')
  expect(
    status.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  // and focus is on the page title
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: en.join.title }),
    ),
  )
})

test('[web-auth/R8-S3] A student with another teacher', async () => {
  // given
  backend(
    { 'join-links/join': () => problem(409, 'STUDENT_EXISTS') },
    'STUDENT',
  )
  open()

  // when
  fireEvent.click(await screen.findByRole('button', { name: joinButton() }))

  // then a danger alert of the join page and the cabinet link
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.join.studentExists)
  expect(alert.textContent).not.toBe(en.errors.STUDENT_EXISTS)
  expect(screen.queryByText(en.errors.ALREADY_ENROLLED)).toBeNull()
  expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()
  const link = screen.getByRole('link', { name: en.join.cabinet })
  expect(link.getAttribute('href')).toBe('/student')
  expect(
    alert.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  // and focus is on the page title
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: en.join.title }),
    ),
  )
})

test('[web-auth/R8-S4] A link that does not work for a student', async () => {
  const runs: Array<Record<string, Handler>> = [
    { 'join-links/preview': () => problem(410, 'LINK_INVALID') },
    { 'join-links/join': () => problem(410, 'LINK_INVALID') },
  ]
  for (const [index, custom] of runs.entries()) {
    // given a signed-in student with no teacher
    backend(custom, 'STUDENT')
    const view = open()

    // when the preview answers 410, or the join does after the press
    if (index === 1) {
      fireEvent.click(await screen.findByRole('button', { name: joinButton() }))
    }

    // then the invalid banner and the cabinet link, no button and no Sign in link
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.errors.LINK_INVALID,
    )
    expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()
    expect(screen.queryByRole('link', { name: en.join.signIn })).toBeNull()
    expect(
      screen.getByRole('link', { name: en.join.cabinet }).getAttribute('href'),
    ).toBe('/student')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R8-S5] A failed join of a signed-in student can be repeated', async () => {
  const runs = [
    { status: 429, code: 'RATE_LIMITED', text: en.errors.RATE_LIMITED },
    { status: 500, code: 'INTERNAL_ERROR', text: en.errors.INTERNAL_ERROR },
  ]
  for (const run of runs) {
    // given a join that fails
    backend(
      { 'join-links/join': () => problem(run.status, run.code) },
      'STUDENT',
    )
    const view = open()

    // when the student presses the button
    fireEvent.click(await screen.findByRole('button', { name: joinButton() }))

    // then a danger alert above the button, which is enabled again
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(run.text)
    const button = await screen.findByRole('button', { name: joinButton() })
    expect((button as HTMLButtonElement).disabled).toBe(false)
    expect(
      alert.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // when it is pressed again, then a new request is sent
    fireEvent.click(button)
    await waitFor(() => expect(calls('join-links/join')).toHaveLength(2))
    view.unmount()
    fetchMock.mockReset()
  }

  // given a failed preview
  let failing = true
  backend(
    {
      'join-links/preview': () =>
        failing ? problem(429, 'RATE_LIMITED') : json({ teacherName: 'Мария' }),
    },
    'STUDENT',
  )
  open()

  // then the alert and Try again of R7-S11, no button
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.errors.RATE_LIMITED,
  )
  expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()

  // when Try again is pressed and the check answers
  failing = false
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then the button follows, and focus is on the title
  expect(await screen.findByRole('button', { name: joinButton() })).toBeTruthy()
  await waitForFocus(() => screen.getByRole('heading', { name: en.join.title }))
})

test('[web-auth/R8-S5] After a failed join focus returns to the Join button', async () => {
  for (const fail of [
    () => problem(429, 'RATE_LIMITED'),
    () => problem(500, 'INTERNAL_ERROR'),
    // a failure that is not an `ApiError` (the client wraps network ones): no response at all
    () => undefined as unknown as Response,
  ]) {
    // a click that focuses the button (Chromium), and one that does not (WebKit, touch)
    for (const focusFirst of [true, false]) {
      // given a held join
      const join = held()
      backend({ 'join-links/join': () => join.gate }, 'STUDENT')
      const view = open()
      const button = await screen.findByRole('button', { name: joinButton() })

      // when the button is pressed and the focus is lost while the request runs
      if (focusFirst) button.focus()
      fireEvent.click(button)
      await screen.findByRole('button', { name: en.join.joining })
      blur()
      join.release(fail())

      // then
      await screen.findByRole('alert')
      await waitForFocus(() =>
        screen.getByRole('button', { name: joinButton() }),
      )
      view.unmount()
      fetchMock.mockReset()
    }
  }

  // and the form's own submission never leaves the page
  backend(
    { 'join-links/join': () => problem(500, 'INTERNAL_ERROR') },
    'STUDENT',
  )
  open()
  const button = await screen.findByRole('button', { name: joinButton() })
  expect(fireEvent.submit(button.closest('form')!)).toBe(false)
  await screen.findByRole('alert')
})

test('[web-auth/R8-S6] A teacher or admin on the join page', async () => {
  for (const [role, cabinet] of [
    ['TEACHER', '/teacher'],
    ['ADMIN', '/admin'],
  ] as const) {
    for (const [language, copy] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      // given
      await setUiLanguage(language)
      backend({}, role)

      // when the page is shown
      const view = open()

      // then the title, the neutral staff status and the person's own cabinet link
      expect(
        await screen.findByRole('heading', { name: copy.join.title }),
      ).toBeTruthy()
      expect((await screen.findByRole('status')).textContent).toBe(
        copy.join.staff,
      )
      const link = screen.getByRole('link', { name: copy.join.cabinet })
      expect(link.getAttribute('href')).toBe(cabinet)

      // and no form, no button (so no Log out) and no preview or join request
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryAllByRole('button')).toHaveLength(0)
      expect(calls('join-links/preview')).toHaveLength(0)
      expect(calls('join-links/join')).toHaveLength(0)
      view.unmount()
      fetchMock.mockReset()
    }
  }

  // and with no token the incomplete-link message of R7-S3 instead
  await setUiLanguage('en')
  backend({}, 'ADMIN')
  open('/join')
  expect(await screen.findByText(en.join.linkIncomplete)).toBeTruthy()
  expect(screen.queryByText(en.join.staff)).toBeNull()
  expect(
    screen.getByRole('link', { name: en.join.cabinet }).getAttribute('href'),
  ).toBe('/admin')
})

test.each(['TEACHER', 'ADMIN'])(
  '[web-auth/R2-S13] A join page whose signed-in student became staff (%s)',
  async (role) => {
    // given a signed-in student, and the session has meanwhile become a staff one
    backend({ 'join-links/join': () => problem(403, 'FORBIDDEN') }, 'STUDENT')
    open()
    const button = await screen.findByRole('button', { name: joinButton() })
    world.session = role

    // when
    fireEvent.click(button)

    // then the staff message and the cabinet link, with no error and focus on the title
    expect((await screen.findByRole('status')).textContent).toBe(en.join.staff)
    expect(
      screen.getByRole('link', { name: en.join.cabinet }).getAttribute('href'),
    ).toBe(role === 'TEACHER' ? '/teacher' : '/admin')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: joinButton() })).toBeNull()
    await waitForFocus(screen.getByRole('heading', { name: en.join.title }))
    expect(calls('me')).toHaveLength(2)
  },
)

// Every element the field's `aria-describedby` names, in its order.
function descriptions(field: HTMLElement) {
  return (field.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
}

function fieldsIn(text: typeof en) {
  const byLabel = (label: string) =>
    screen.getByLabelText<HTMLInputElement>(label)
  return {
    name: byLabel(text.join.name),
    email: byLabel(text.join.email),
    language: byLabel(text.join.nativeLanguage),
    password: byLabel(text.join.password),
    confirm: byLabel(text.join.confirm),
    submit: screen.getByRole<HTMLButtonElement>('button', {
      name: text.join.submit,
    }),
  }
}

test('[web-auth/R7-S18] An empty join submit marks each empty field', async () => {
  for (const [language, text, languageRequired] of [
    ['en', en, 'Choose a native language.'],
    ['ru', ru, ru.languages.required],
  ] as const) {
    // given
    await setUiLanguage(language)
    backend()
    const view = open()
    await screen.findByLabelText(text.join.name)
    const fields = fieldsIn(text)
    const marked = [
      fields.name,
      fields.email,
      fields.language,
      fields.password,
      fields.confirm,
    ]

    // when
    fireEvent.click(fields.submit)

    // then
    await waitFor(() => expect(document.activeElement).toBe(fields.name))
    for (const field of marked) {
      const message =
        field === fields.language ? languageRequired : text.fieldErrors.REQUIRED
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(descriptions(field)).toContain(message)
    }
    expect(descriptions(fields.language)).toContain(text.join.languageHint)
    expect(fields.name.closest('form')!.noValidate).toBe(true)
    expect(calls('join-links/join')).toHaveLength(0)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fields.submit.disabled).toBe(false)

    // and editing a marked field removes its message
    type(fields.name, 'Anna')
    expect(fields.name.hasAttribute('aria-invalid')).toBe(false)
    expect(fields.email.getAttribute('aria-invalid')).toBe('true')
    type(fields.confirm, 'x')
    type(fields.confirm, '')
    expect(fields.confirm.hasAttribute('aria-invalid')).toBe(false)
    type(fields.email, 'anna@example.com')
    expect(fields.email.hasAttribute('aria-invalid')).toBe(false)
    type(fields.language, 'en')
    expect(fields.language.hasAttribute('aria-invalid')).toBe(false)
    type(fields.password, 'student-pass-1')
    expect(fields.password.hasAttribute('aria-invalid')).toBe(false)
    view.unmount()
    fetchMock.mockReset()
  }
  await setUiLanguage('en')

  // the banner of a refused join goes with a submit of an emptied field
  backend({ 'join-links/join': () => problem(429, 'RATE_LIMITED') })
  open()
  await fill()
  fireEvent.click(form.submit())
  await screen.findByRole('alert')
  type(form.name(), '')
  fireEvent.click(form.submit())
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(calls('join-links/join')).toHaveLength(1)

  // a name of spaces is empty, a password of spaces is filled
  type(form.name(), '   ')
  type(form.password(), '        ')
  type(form.confirm(), '        ')
  fireEvent.click(form.submit())
  await waitFor(() => expect(document.activeElement).toBe(form.name()))
  expect(descriptions(form.name())).toEqual([en.fieldErrors.REQUIRED])
  for (const field of [
    form.email(),
    form.language(),
    form.password(),
    form.confirm(),
  ]) {
    expect(field.hasAttribute('aria-invalid')).toBe(false)
  }

  // only the repeat field is empty
  type(form.name(), 'Anna')
  type(form.password(), 'student-pass-1')
  type(form.confirm(), '')
  fireEvent.click(form.submit())
  await waitFor(() => expect(document.activeElement).toBe(form.confirm()))
  expect(descriptions(form.confirm())).toEqual([en.fieldErrors.REQUIRED])
  for (const field of [
    form.name(),
    form.email(),
    form.language(),
    form.password(),
  ]) {
    expect(field.hasAttribute('aria-invalid')).toBe(false)
  }
  expect(screen.queryByText(en.password.mismatch)).toBeNull()

  // a short password beside an empty repeat
  type(form.password(), 'abc')
  fireEvent.click(form.submit())
  await waitFor(() => expect(document.activeElement).toBe(form.password()))
  expect(descriptions(form.password())).toEqual([en.password.tooShort])
  expect(descriptions(form.confirm())).toEqual([en.fieldErrors.REQUIRED])
  expect(calls('join-links/join')).toHaveLength(1)
})

test('[web-auth/R7-S19] A malformed email is checked by the backend', async () => {
  for (const [language, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    backend({
      'join-links/join': () =>
        problem(400, 'VALIDATION_FAILED', [
          { field: 'email', code: 'INVALID_FORMAT' },
        ]),
    })
    const view = open()
    await fill()
    type(form.email(), 'anna')
    await setUiLanguage(language)
    const fields = fieldsIn(text)

    // when
    fireEvent.click(fields.submit)

    // then
    await waitFor(() => expect(document.activeElement).toBe(fields.email))
    expect(calls('join-links/join')).toHaveLength(1)
    expect(bodyOf(calls('join-links/join')[0]).email).toBe('anna')
    expect(descriptions(fields.email)).toEqual([
      text.fieldErrors.INVALID_FORMAT,
    ])
    expect(fields.name.value).toBe('Anna Student')
    expect(fields.email.value).toBe('anna')
    expect(fields.password.value).toBe('student-pass-1')
    view.unmount()
    fetchMock.mockReset()
    await setUiLanguage('en')
  }
})

test('[web-auth/R7-S20] Native language options follow the shown names', async () => {
  // given
  zoneList = fewTimeZones()
  backend({
    languages: () =>
      json(
        ['de', 'en', 'es', 'fr', 'ru'].map((code) => ({
          code,
          content: false,
        })),
      ),
  })
  open()
  // Looked up inside the select: a role query over the whole form is slow.
  await waitFor(() =>
    within(form.language()).getByRole('option', { name: 'German' }),
  )
  const select = form.language()
  const texts = () => Array.from(select.options, (option) => option.textContent)

  // then
  expect(texts()).toEqual([
    en.languages.choose,
    'English',
    'French',
    'German',
    'Russian',
    'Spanish',
  ])

  // and when a language is chosen and the UI language switches
  fireEvent.change(select, { target: { value: 'de' } })
  try {
    await act(() => setUiLanguage('ru'))

    // then
    expect(texts()).toEqual([
      'Английский',
      'Испанский',
      'Немецкий',
      'Русский',
      'Французский',
    ])
    expect(select.selectedOptions[0].textContent).toBe('Немецкий')
  } finally {
    await act(() => setUiLanguage('en'))
  }
})

// A changed fragment, as when a second link is pasted into the same tab.
async function follow(hash: string) {
  await act(async () => {
    window.location.hash = hash
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

async function goBack() {
  await act(async () => {
    window.history.back()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
}

const title = () => screen.getByRole('heading', { name: en.join.title })

const intro = (teacher: string) => en.join.intro.replace('{{teacher}}', teacher)

const tokenOf = (init: RequestInit) =>
  (JSON.parse(String(init.body)) as { token: string }).token

const previewed = () =>
  calls('join-links/preview').map((call) => bodyOf(call).token)

// The link "abc" is Мария's, every other link is Ольга's.
const byLink = (init: RequestInit) =>
  json({ teacherName: tokenOf(init) === 'abc' ? 'Мария' : 'Ольга' })

function expectEmptyForm() {
  for (const field of [
    form.name(),
    form.email(),
    form.password(),
    form.confirm(),
  ]) {
    expect((field as HTMLInputElement).value).toBe('')
    expect(field.hasAttribute('aria-invalid')).toBe(false)
  }
  expect(form.language().value).toBe('')
  expect(form.zone().value).toBe(defaultTimeZone())
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
}

test('[web-auth/R7-S21] A new link in the same tab drops the old one', async () => {
  const runs: Array<{
    custom: Record<string, Handler>
    before: () => Promise<void>
  }> = [
    // the invalid-link banner
    {
      custom: {
        'join-links/preview': (init) =>
          tokenOf(init) === 'abc' ? problem(410, 'LINK_INVALID') : byLink(init),
      },
      before: async () => {
        await screen.findByText(en.errors.LINK_INVALID)
      },
    },
    // a partly filled form
    {
      custom: {},
      before: async () => {
        await waitForForm()
        type(form.name(), 'Anna')
        type(form.password(), 'student-pass-1')
      },
    },
    // the EMAIL_TAKEN banner
    {
      custom: { 'join-links/join': () => problem(409, 'EMAIL_TAKEN') },
      before: async () => {
        await fill()
        fireEvent.click(form.submit())
        await screen.findByRole('alert')
      },
    },
    // a 429 banner
    {
      custom: { 'join-links/join': () => problem(429, 'RATE_LIMITED') },
      before: async () => {
        await fill()
        fireEvent.click(form.submit())
        await screen.findByRole('alert')
      },
    },
    // "Try again"
    {
      custom: {
        'join-links/preview': (init) =>
          tokenOf(init) === 'abc'
            ? problem(500, 'INTERNAL_ERROR')
            : byLink(init),
      },
      before: async () => {
        await screen.findByRole('button', { name: en.ui.tryAgain })
      },
    },
  ]
  for (const { custom, before } of runs) {
    // given
    backend({ 'join-links/preview': byLink, ...custom })
    const view = open()
    await before()
    // a first opening takes no focus
    expect(document.activeElement).not.toBe(title())

    // when
    await follow('#token=def')

    // then the new teacher's empty form, one preview of it and focus on the title
    await screen.findByText(intro('Ольга'))
    await waitForForm()
    expectEmptyForm()
    expect(screen.queryByText(intro('Мария'))).toBeNull()
    expect(screen.queryByText(en.errors.LINK_INVALID)).toBeNull()
    expect(previewed()).toEqual(['abc', 'def'])
    expect(
      fetchMock.mock.calls.map(([url]) => String(url)).join(),
    ).not.toContain('def')
    expect(document.activeElement).toBe(title())
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R7-S21] The page stops listening when it goes', async () => {
  // given
  backend()
  const added = vi.spyOn(window, 'addEventListener')
  const removed = vi.spyOn(window, 'removeEventListener')
  const view = open('/join#token=abc', true)
  await waitForForm()
  const of = (spy: typeof added) =>
    spy.mock.calls
      .filter(([name]) => name === 'hashchange')
      .map(([, listener]) => listener)

  // when
  view.unmount()

  // then every listener it added is removed
  expect(of(added).length).toBeGreaterThan(0)
  expect(of(removed)).toEqual(of(added))
  added.mockRestore()
  removed.mockRestore()
})

test('[web-auth/R7-S22] The same token, no token and Back', async () => {
  // given a partly filled form
  backend({ 'join-links/preview': byLink })
  open()
  await waitForForm()
  type(form.name(), 'Anna')
  const name = form.name()

  // when the fragment holds the same token
  await follow('#token=abc&again')

  // then nothing changes
  expect(previewed()).toEqual(['abc'])
  expect(form.name()).toBe(name)
  expect((name as HTMLInputElement).value).toBe('Anna')

  // when the fragment has no token
  await follow('#other')

  // then
  expect(screen.getByText(en.join.linkIncomplete)).toBeTruthy()
  expect(screen.getByRole('link', { name: en.join.signIn })).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(previewed()).toEqual(['abc'])
  expect(document.activeElement).toBe(title())

  // when the visitor goes Back
  await goBack()

  // then the first link is checked again, with an empty form
  await waitForForm()
  expect(window.location.hash).toBe('#token=abc&again')
  expectEmptyForm()
  expect(previewed()).toEqual(['abc', 'abc'])
  expect(document.activeElement).toBe(title())
})

test('[web-auth/R7-S23] A pending check of the old link is dropped', async () => {
  for (const late of [
    () => json({ teacherName: 'Мария' }),
    () => problem(410, 'LINK_INVALID'),
  ]) {
    // given a held preview of "abc"
    const preview = held()
    backend({
      'join-links/preview': (init) =>
        tokenOf(init) === 'abc' ? preview.gate : byLink(init),
    })
    const view = open()
    await waitFor(() => expect(previewed()).toEqual(['abc']))

    // when the fragment changes, and the old answer comes later
    await follow('#token=def')
    await screen.findByText(intro('Ольга'))
    const [old] = calls('join-links/preview')
    expect((old[1] as RequestInit).signal?.aborted).toBe(true)
    await act(async () => {
      preview.release(late())
    })

    // then it changes nothing
    expect(previewed()).toEqual(['abc', 'def'])
    expect(screen.getByText(intro('Ольга'))).toBeTruthy()
    expect(screen.queryByText(intro('Мария'))).toBeNull()
    expect(screen.queryByText(en.errors.LINK_INVALID)).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

// A visitor's join of "abc", submitted and held.
async function heldSubmit(custom: Record<string, Handler> = {}) {
  const join = held()
  backend({
    'join-links/preview': byLink,
    'join-links/join': () => join.gate,
    ...custom,
  })
  const view = open()
  await fill()
  fireEvent.click(form.submit())
  await screen.findByRole('button', { name: en.join.submitting })
  return { join, view }
}

function joinWorked(join: ReturnType<typeof held>) {
  world.session = 'STUDENT'
  join.release(json({ teacherId: '2' }))
}

const joinedText = en.join.joined.replace('{{teacher}}', 'Мария')

test('[web-auth/R7-S24] A new link waits for a join that works', async () => {
  // given a held join
  const { join } = await heldSubmit()
  const titles: Element[] = []
  const heading = title()
  const record = (event: Event) => titles.push(event.target as Element)
  document.addEventListener('focusin', record)

  // when the fragment changes
  await follow('#token=def')

  // then the page stays as it is
  expect(previewed()).toEqual(['abc'])
  expect(screen.getByText(intro('Мария'))).toBeTruthy()
  expect(
    screen
      .getByRole('button', { name: en.join.submitting })
      .hasAttribute('disabled'),
  ).toBe(true)

  // when the join answers 200, because a student signed in meanwhile in another tab
  joinWorked(join)

  // then the cabinet, and "def" is never checked
  await screen.findByText(joinedText)
  expect(previewed()).toEqual(['abc'])
  // a join that worked never moves focus to the join title
  document.removeEventListener('focusin', record)
  expect(titles).not.toContain(heading)
})

test('[web-auth/R7-S24] A new link waits also while the session load is retried', async () => {
  for (const retried of ['session', 'none'] as const) {
    // given a held join whose session load fails
    let meFails = false
    let ended = false
    const { join, view } = await heldSubmit({
      me: () =>
        meFails
          ? problem(500, 'INTERNAL_ERROR')
          : world.session && !ended
            ? person('STUDENT')
            : problem(401, 'UNAUTHENTICATED'),
    })
    await follow('#token=def')
    meFails = true
    joinWorked(join)
    await screen.findByText(en.startup.error)

    if (retried === 'session') {
      // a further change there sends no preview
      await follow('#token=ghi')
      expect(previewed()).toEqual(['abc'])
      expect(screen.getByText(en.startup.error)).toBeTruthy()
    }

    // when "Try again" finds the session, or none
    meFails = false
    ended = retried === 'none'
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

    if (retried === 'session') {
      await screen.findByText(joinedText)
      expect(previewed()).toEqual(['abc'])
    } else {
      // then the new link is checked for a visitor
      await screen.findByText(intro('Ольга'))
      await waitForForm()
      expectEmptyForm()
      expect(previewed()).toEqual(['abc', 'def'])
      expect(document.activeElement).toBe(title())
    }
    view.unmount()
    fetchMock.mockReset()
    window.history.replaceState(null, '', '/')
  }
})

test('[web-auth/R7-S25] A new link is checked when the pending join fails', async () => {
  for (const [status, code] of [
    [409, 'EMAIL_TAKEN'],
    [410, 'LINK_INVALID'],
    [429, 'RATE_LIMITED'],
    [500, 'INTERNAL_ERROR'],
  ] as const) {
    // given a held join and a new link
    const { join, view } = await heldSubmit()
    await follow('#token=def')

    // when the join fails
    join.release(problem(status, code))

    // then the new link, and nothing of the old failure
    await screen.findByText(intro('Ольга'))
    await waitForForm()
    expectEmptyForm()
    expect(screen.queryByText(en.errors.LINK_INVALID)).toBeNull()
    expect(previewed()).toEqual(['abc', 'def'])
    expect(document.activeElement).toBe(title())
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R7-S25] With two changes the last link wins, and a return changes nothing', async () => {
  // given a held join and two changes
  const first = await heldSubmit()
  await follow('#token=def')
  await follow('#token=ghi')

  // when the join fails
  first.join.release(problem(429, 'RATE_LIMITED'))

  // then only the last link is checked
  await screen.findByText(intro('Ольга'))
  expect(previewed()).toEqual(['abc', 'ghi'])
  first.view.unmount()
  fetchMock.mockReset()

  // given a last change that returns to "abc"
  const back = await heldSubmit()
  await follow('#token=def')
  await follow('#token=abc')

  // when
  back.join.release(problem(429, 'RATE_LIMITED'))

  // then the failure is shown as without a change
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.errors.RATE_LIMITED,
  )
  expect(previewed()).toEqual(['abc'])
  expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
})

const buttonFor = (teacher: string) =>
  en.join.joinButton.replace('{{teacher}}', teacher)

test('[web-auth/R8-S8] A new link while a signed-in student is on the page', async () => {
  // given a student who sees the message of a refused join
  backend(
    {
      'join-links/preview': byLink,
      'join-links/join': () => problem(409, 'ALREADY_ENROLLED'),
    },
    'STUDENT',
  )
  open()
  fireEvent.click(await screen.findByRole('button', { name: joinButton() }))
  await screen.findByRole('status')

  // when
  await follow('#token=def')

  // then
  await screen.findByRole('button', { name: buttonFor('Ольга') })
  expect(screen.queryByRole('status')).toBeNull()
  expect(previewed()).toEqual(['abc', 'def'])
  expect(calls('join-links/join')).toHaveLength(1)
  expect(document.activeElement).toBe(title())
})

test('[web-auth/R8-S8] A held join of a signed-in student holds the new link', async () => {
  for (const answer of [
    () => json({ teacherId: '2' }),
    () => problem(409, 'ALREADY_ENROLLED'),
    () => problem(500, 'INTERNAL_ERROR'),
  ]) {
    // given a pressed button and a held join
    const join = held()
    backend(
      { 'join-links/preview': byLink, 'join-links/join': () => join.gate },
      'STUDENT',
    )
    const view = open()
    fireEvent.click(await screen.findByRole('button', { name: joinButton() }))
    await screen.findByRole('button', { name: en.join.joining })

    // when the fragment changes
    await follow('#token=def')

    // then the page stays as it is
    expect(previewed()).toEqual(['abc'])
    expect(screen.getByRole('button', { name: en.join.joining })).toBeTruthy()

    // when the join answers
    const response = answer()
    const worked = response.status === 200
    join.release(response)

    if (worked) {
      await screen.findByText(joinedText)
      expect(previewed()).toEqual(['abc'])
    } else {
      await screen.findByRole('button', { name: buttonFor('Ольга') })
      expect(previewed()).toEqual(['abc', 'def'])
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
      expect(document.activeElement).toBe(title())
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R8-S8] A join that worked, then a retried load with no session', async () => {
  // given a held join whose session load fails
  let meFails = false
  let ended = false
  const join = held()
  backend(
    {
      'join-links/preview': byLink,
      'join-links/join': () => join.gate,
      me: () =>
        meFails
          ? problem(500, 'INTERNAL_ERROR')
          : ended
            ? problem(401, 'UNAUTHENTICATED')
            : person('STUDENT'),
    },
    'STUDENT',
  )
  open()
  fireEvent.click(await screen.findByRole('button', { name: joinButton() }))
  await screen.findByRole('button', { name: en.join.joining })
  await follow('#token=def')
  meFails = true
  join.release(json({ teacherId: '2' }))
  await screen.findByText(en.startup.error)

  // when "Try again" finds no session
  meFails = false
  ended = true
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))

  // then "def" is checked for a visitor
  await screen.findByText(intro('Ольга'))
  await waitForForm()
  expect(previewed()).toEqual(['abc', 'def'])
})

test.each([false, true])(
  '[web-admin-teachers/R2-S13] Join: the language retry keeps the error while pending; the success goes to the select (focus moved: %s)',
  async (moved) => {
    const requests = languageRequests(
      () => json([{ code: 'en', content: false }]),
      () => problem(500, 'INTERNAL_ERROR'),
    )
    backend({ languages: requests.handler })
    open()
    await waitForForm(false)

    await expectLanguageRetry(requests, {
      select: form.language,
      other: moved ? form.name : undefined,
    })
  },
)

// The notice of a join answered 202.

const LINK = 'http://localhost:8081/verify-email#token=xyz'

const mailedTo = (email = 'anna@example.com', verifyLink?: unknown) =>
  json({ mailedTo: email, verifyLink }, 202)

const sentence = (text: typeof en = en, email = 'anna@example.com') =>
  text.join.mailSent.replace('{{email}}', email).replace('{{teacher}}', 'Мария')

const sendAgain = () =>
  screen.getByRole('button', { name: en.mailedLink.sendAgain })

const noticeShown = () => screen.findByText(sentence())

const noNotice = () => {
  expect(screen.queryByText(sentence())).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.mailedLink.sendAgain }),
  ).toBeNull()
}

// Each join takes the next answer.
function joins(...answers: Array<() => Response | Promise<Response>>) {
  let next = 0
  return { 'join-links/join': () => answers[next++]() }
}

// The form is submitted and answered 202; the answers that follow are those of the resends.
async function openNotice(
  ...resends: Array<() => Response | Promise<Response>>
) {
  backend(joins(() => mailedTo(undefined, LINK), ...resends))
  const view = open()
  await fill()
  fireEvent.click(form.submit())
  await noticeShown()
  return view
}

function pressSendAgain() {
  sendAgain().focus()
  fireEvent.click(sendAgain())
}

// The alert above "Send again", in the notice's own form.
function expectAboveSendAgain(banner: HTMLElement) {
  expect(banner.closest('form')).toBe(sendAgain().closest('form'))
  expect(
    banner.compareDocumentPosition(sendAgain()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
}

function expectKeptValues() {
  expect((form.name() as HTMLInputElement).value).toBe('Anna Student')
  expect((form.email() as HTMLInputElement).value).toBe('Anna@Example.com')
  expect(form.language().value).toBe('en')
  expect((form.password() as HTMLInputElement).value).toBe('student-pass-1')
  expect((form.confirm() as HTMLInputElement).value).toBe('student-pass-1')
}

test('[web-auth/R7-S26] A join answered 202 starts no session', async () => {
  // given
  backend(joins(() => mailedTo()))
  open()
  await fill()
  const before = calls('me').length

  // when
  fireEvent.click(form.submit())

  // then
  await noticeShown()
  expect(calls('me')).toHaveLength(before)
  expect(window.location.pathname + window.location.hash).toBe(
    '/join#token=abc',
  )
  expect(screen.getByRole('heading', { name: en.join.title })).toBeTruthy()
  expect(screen.queryByText(joinedText)).toBeNull()
})

test('[web-auth/R7-S27] A new link is checked when the pending join is answered 202', async () => {
  // given a held join and a new link
  const { join } = await heldSubmit()
  await follow('#token=def')

  // when
  join.release(mailedTo())

  // then
  await screen.findByText(intro('Ольга'))
  await waitForForm()
  expectEmptyForm()
  noNotice()
  expect(previewed()).toEqual(['abc', 'def'])
  expect(document.activeElement).toBe(title())
})

const switchToRussian = () => act(() => setUiLanguage('ru'))

const ruText = (text: string) => text.replace('{{teacher}}', 'Мария')

test('[web-auth/R7-S28] A language switch keeps the form', async () => {
  // given a filled form, and a second preview that would fail
  zoneList = fewTimeZones()
  zoneList.mockReturnValue(['Asia/Tokyo', 'Europe/Berlin'])
  const zone =
    defaultTimeZone() === 'Asia/Tokyo' ? 'Europe/Berlin' : 'Asia/Tokyo'
  let asked = 0
  const onlyOnce = () =>
    ++asked === 1
      ? json({ teacherName: 'Мария' })
      : problem(429, 'RATE_LIMITED')
  backend({ 'join-links/preview': onlyOnce })
  let view = open()
  await fill()
  type(form.zone(), zone)

  // when
  await switchToRussian()

  // then
  await screen.findByRole('heading', { name: ru.join.title })
  expect(calls('join-links/preview')).toHaveLength(1)
  expect(document.querySelector('form')?.previousSibling?.textContent).toBe(
    ruText(ru.join.intro),
  )
  const value = (label: string) =>
    screen.getByLabelText<HTMLInputElement>(label).value
  expect(value(ru.join.name)).toBe('Anna Student')
  expect(value(ru.join.email)).toBe('Anna@Example.com')
  expect(value(ru.join.timeZone)).toBe(zone)
  expect(value(ru.join.nativeLanguage)).toBe('en')
  expect(value(ru.join.password)).toBe('student-pass-1')
  expect(value(ru.join.confirm)).toBe('student-pass-1')
  view.unmount()
  fetchMock.mockReset()
  await setUiLanguage('en')

  // given the only preview held during the switch
  const preview = held()
  backend({ 'join-links/preview': () => preview.gate })
  view = open()
  await waitFor(() => expect(calls('join-links/preview')).toHaveLength(1))

  // when
  await switchToRussian()

  // then it is neither cancelled nor repeated
  await screen.findByText(ru.ui.loading)
  const { signal } = calls('join-links/preview')[0][1] as RequestInit
  expect(signal?.aborted).toBe(false)
  expect(calls('join-links/preview')).toHaveLength(1)
  await act(async () => preview.release(json({ teacherName: 'Мария' })))
  await screen.findByRole('button', { name: ru.join.submit })
  expect(document.querySelector('form')?.previousSibling?.textContent).toBe(
    ruText(ru.join.intro),
  )
  expect(calls('join-links/preview')).toHaveLength(1)
  view.unmount()
  fetchMock.mockReset()
  await setUiLanguage('en')

  // given a signed-in student
  asked = 0
  backend({ 'join-links/preview': onlyOnce }, 'STUDENT')
  open()
  await screen.findByRole('button', { name: joinButton() })

  // when
  await switchToRussian()

  // then
  await screen.findByRole('heading', { name: ru.join.title })
  expect(calls('join-links/preview')).toHaveLength(1)
  expect(
    screen.getByRole('button', { name: ruText(ru.join.joinButton) }),
  ).toBeTruthy()
})

test('[web-auth/R7-S29] The failed check follows the language', async () => {
  const runs: Array<{ preview: Handler; english: string; russian: string }> = [
    {
      preview: () => problem(429, 'RATE_LIMITED'),
      english: en.errors.RATE_LIMITED,
      russian: ru.errors.RATE_LIMITED,
    },
    {
      preview: () => Promise.reject(new TypeError('Failed to fetch')),
      english: en.errors.generic,
      russian: ru.errors.generic,
    },
    {
      preview: () => problem(410, 'LINK_INVALID'),
      english: en.errors.LINK_INVALID,
      russian: ru.errors.LINK_INVALID,
    },
  ]
  for (const { preview, english, russian } of runs) {
    // given a failed check
    backend({ 'join-links/preview': preview })
    const view = open()
    expect((await screen.findByRole('alert')).textContent).toBe(english)

    // when
    await switchToRussian()

    // then
    await screen.findByRole('heading', { name: ru.join.title })
    expect(calls('join-links/preview')).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toBe(russian)
    if (english !== en.errors.LINK_INVALID) {
      expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBeTruthy()
    }
    view.unmount()
    fetchMock.mockReset()
    await setUiLanguage('en')
  }
})

// Whether the banner that holds the text has this tone.
const toneOf = (text: Element, tone: 'neutral' | 'success' | 'danger') =>
  text
    .closest(`.${statusStyles.status}`)
    ?.classList.contains(statusStyles[tone])

test('[web-auth/R11-S1] The notice replaces the form', async () => {
  for (const [language, text] of [
    ['en', en],
    ['ru', ru],
  ] as const) {
    // given
    await act(() => setUiLanguage('en'))
    backend(joins(() => mailedTo()))
    const view = open()
    await fill()
    await act(() => setUiLanguage(language))

    // when
    fireEvent.click(screen.getByRole('button', { name: text.join.submit }))

    // then
    const status = await screen.findByText(sentence(text))
    expect(status.closest('[role="status"]')).toBeTruthy()
    expect(toneOf(status, 'neutral')).toBe(true)
    if (language === 'ru') {
      // unit tests read a plain space there (vite.config): the shipped copy is read raw
      expect(JSON.parse(ruRaw).join.mailSent).toContain('к\u00a0учителю:')
    }
    const heading = screen.getByRole('heading', { name: text.join.title })
    expect(document.activeElement).toBe(heading)
    expect(screen.queryByLabelText(text.join.name)).toBeNull()
    expect(
      screen.queryByText(text.join.intro.replace('{{teacher}}', 'Мария')),
    ).toBeNull()
    expect(screen.queryByText(text.join.haveAccount)).toBeNull()
    const buttons = screen.getAllByRole('button', {
      name: text.mailedLink.sendAgain,
    })
    expect(buttons).toHaveLength(1)
    expect(buttons[0].className).toContain('secondary')
    expect(screen.queryByText(text.join.devLink)).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R11-S2] The notice is announced', async () => {
  // given the status region before the intro, empty
  backend(joins(() => mailedTo()))
  open()
  await fill()
  const region = screen.getByText(intro('Мария')).previousElementSibling!
  expect(region.getAttribute('role')).toBe('status')
  expect(region.textContent).toBe('')

  // when
  fireEvent.click(form.submit())
  await noticeShown()

  // then
  expect(region.isConnected).toBe(true)
  expect(region.textContent).toBe(sentence())
})

test('[web-auth/R11-S3] The development link is plain text', async () => {
  for (const verifyLink of [LINK, undefined, '', 7]) {
    // given
    backend(joins(() => mailedTo(undefined, verifyLink)))
    const view = open()
    await fill()

    // when
    fireEvent.click(form.submit())
    await noticeShown()

    // then
    if (verifyLink === LINK) {
      const label = screen.getByText(en.join.devLink)
      const link = screen.getByText(LINK)
      expect(
        label.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(link.closest('a')).toBeNull()
    } else {
      expect(screen.queryByText(en.join.devLink)).toBeNull()
      expect(document.body.textContent).not.toContain('verify-email')
    }
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.querySelector('a[href*="verify-email"]')).toBeNull()
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('verify-email'),
      ),
    ).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R11-S4] A 202 without a usable mailedTo is a failure', async () => {
  for (const email of [undefined, '', 7]) {
    const bad = () => json({ mailedTo: email }, 202)
    // given the form
    backend(joins(bad))
    const view = open()
    await fill()
    const before = calls('me').length

    // when
    fireEvent.click(form.submit())

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.errors.generic)
    expectAboveSubmit(alert)
    noNotice()
    expectKeptValues()
    expect(calls('me')).toHaveLength(before)
    view.unmount()
    fetchMock.mockReset()

    // given the notice
    const second = await openNotice(bad)
    const loads = calls('me').length

    // when
    pressSendAgain()

    // then
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toBe(en.errors.generic)
    expectAboveSendAgain(banner)
    expect(screen.getByText(sentence())).toBeTruthy()
    expect(screen.getByText(LINK)).toBeTruthy()
    expect(calls('me')).toHaveLength(loads)
    second.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R11-S5] Send again repeats the request once', async () => {
  // given a notice and a held resend
  const resend = held()
  await openNotice(() => resend.gate)
  const idle = sendAgain()

  // when pressed twice
  pressSendAgain()
  fireEvent.click(idle)
  fireEvent.submit(idle.closest('form')!)

  // then
  const busy = await screen.findByRole('button', {
    name: en.mailedLink.sending,
  })
  expect(busy).toBe(idle)
  expect(busy.hasAttribute('disabled')).toBe(true)
  expect(busy.getAttribute('aria-busy')).toBe('true')
  // the idle label stays in the button, so the width does not change
  expect(busy.textContent).toContain(en.mailedLink.sendAgain)
  expect(screen.getByText(sentence())).toBeTruthy()
  const sent = calls('join-links/join')
  expect(sent).toHaveLength(2)
  expect(bodyOf(sent[1])).toEqual(bodyOf(sent[0]))
  expect(bodyOf(sent[1])).toMatchObject({
    token: 'abc',
    name: 'Anna Student',
    email: 'Anna@Example.com',
    password: 'student-pass-1',
    nativeLanguage: 'en',
  })
  expect(bodyOf(sent[1]).timeZone).toBeTruthy()
  resend.release(mailedTo())
})

test('[web-auth/R11-S6] A repeated success is said again', async () => {
  // given
  const first = held()
  const second = held()
  await openNotice(
    () => first.gate,
    () => second.gate,
  )

  for (const [gate, email, link] of [
    [first, 'anna@example.com', LINK],
    [second, 'anna2@example.com', `${LINK}-2`],
  ] as const) {
    // when
    pressSendAgain()
    await screen.findByRole('button', { name: en.mailedLink.sending })
    // the earlier "sent again" is cleared at the press
    expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
    blur()
    gate.release(mailedTo(email, link))

    // then
    const status = await screen.findByText(en.mailedLink.sentAgain)
    expect(status.closest('[role="status"]')).toBeTruthy()
    expect(toneOf(status, 'success')).toBe(true)
    expect(
      status.compareDocumentPosition(sendAgain()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.getByText(sentence(en, email))).toBeTruthy()
    expect(screen.getByText(link)).toBeTruthy()
    await waitForFocus(sendAgain)
  }
})

test('[web-auth/R11-S7] A resend that can be repeated', async () => {
  const failures = [
    [() => problem(429, 'RATE_LIMITED'), en.errors.RATE_LIMITED],
    [() => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
    [() => problem(403, 'FORBIDDEN'), en.errors.FORBIDDEN],
    [() => Promise.reject(new TypeError('Failed to fetch')), en.errors.generic],
  ] as const
  for (const [fail, message] of failures) {
    // given one successful resend
    const failing = held()
    const next = held()
    const view = await openNotice(
      () => mailedTo(),
      () => failing.gate,
      () => next.gate,
    )
    pressSendAgain()
    await screen.findByText(en.mailedLink.sentAgain)

    // when
    pressSendAgain()
    await screen.findByRole('button', { name: en.mailedLink.sending })
    blur()
    failing.release(fail())

    // then
    const banner = await screen.findByRole('alert')
    expect(banner.textContent).toBe(message)
    expectAboveSendAgain(banner)
    expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
    expect(screen.getByText(sentence())).toBeTruthy()
    expect(sendAgain().hasAttribute('disabled')).toBe(false)
    await waitForFocus(sendAgain)

    // when pressed again
    pressSendAgain()

    // then
    await screen.findByRole('button', { name: en.mailedLink.sending })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(calls('join-links/join')).toHaveLength(4)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R11-S8] A link that died before the resend', async () => {
  // given
  await openNotice(() => problem(410, 'LINK_INVALID'))

  // when
  pressSendAgain()

  // then
  expect(await screen.findByText(en.errors.LINK_INVALID)).toBeTruthy()
  expect(screen.getByRole('link', { name: en.join.signIn })).toBeTruthy()
  noNotice()
  await waitForFocus(title)
})

test('[web-auth/R11-S9] A resend that finds the email taken', async () => {
  // given a notice after one successful resend
  await openNotice(
    () => mailedTo(),
    () => problem(409, 'EMAIL_TAKEN'),
    () => mailedTo(),
  )
  pressSendAgain()
  await screen.findByText(en.mailedLink.sentAgain)

  // when
  pressSendAgain()

  // then
  const banner = await screen.findByRole('alert')
  expect(banner.textContent).toContain(
    en.join.emailTaken.replace('{{teacher}}', 'Мария'),
  )
  expectAboveSubmit(banner)
  expectKeptValues()
  noNotice()
  await waitForFocus(form.email)

  // when submitted again
  fireEvent.click(form.submit())

  // then
  await noticeShown()
  expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-auth/R11-S10] A resend refused as invalid input', async () => {
  // given field errors for the name and the password
  const view = await openNotice(() =>
    problem(400, 'VALIDATION_FAILED', [
      { field: 'password', code: 'TOO_SHORT' },
      { field: 'name', code: 'REQUIRED' },
    ]),
  )

  // when
  pressSendAgain()

  // then
  await screen.findByText(en.fieldErrors.REQUIRED)
  noNotice()
  expectKeptValues()
  for (const [field, message] of [
    [form.name(), en.fieldErrors.REQUIRED],
    [form.password(), en.fieldErrors.TOO_SHORT],
  ] as const) {
    expect(descriptions(field)).toContain(message)
  }
  await waitForFocus(form.name)
  view.unmount()
  fetchMock.mockReset()

  // given no field errors
  await openNotice(() => problem(400, 'VALIDATION_FAILED'))

  // when
  pressSendAgain()

  // then
  const banner = await screen.findByRole('alert')
  expect(banner.textContent).toBe(en.errors.VALIDATION_FAILED)
  expectAboveSendAgain(banner)
  expect(screen.getByText(sentence())).toBeTruthy()
})

test('[web-auth/R11-S11] A resend by someone who has a student account', async () => {
  for (const [code, message] of [
    [
      'ALREADY_ENROLLED',
      en.join.alreadyEnrolled.replace('{{teacher}}', 'Мария'),
    ],
    ['STUDENT_EXISTS', en.join.studentExists],
  ] as const) {
    // given
    const view = await openNotice(() => problem(409, code))

    // when
    pressSendAgain()

    // then
    const banner = await screen.findByText(message)
    expect(banner.closest('[role="alert"]') !== null).toBe(
      code === 'STUDENT_EXISTS',
    )
    expect(
      toneOf(banner, code === 'STUDENT_EXISTS' ? 'danger' : 'neutral'),
    ).toBe(true)
    expect(
      screen.getByRole('link', { name: en.join.signIn }).getAttribute('href'),
    ).toBe('/login')
    noNotice()
    await waitForFocus(title)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-auth/R11-S12] A resend answered 200', async () => {
  for (const meFails of [false, true]) {
    // given a notice; the resend signs the person in
    let failing = false
    let asked = 0
    backend({
      me: () =>
        failing
          ? problem(500, 'INTERNAL_ERROR')
          : world.session
            ? person(world.session)
            : problem(401, 'UNAUTHENTICATED'),
      'join-links/join': () => {
        if (asked++ === 0) return mailedTo()
        world.session = 'STUDENT'
        failing = meFails
        return json({ teacherId: '2' })
      },
    })
    const view = open()
    await fill()
    fireEvent.click(form.submit())
    await noticeShown()
    const before = calls('me').length

    // when
    pressSendAgain()

    // then
    if (meFails) {
      await screen.findByText(en.startup.error)
      failing = false
      fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    }
    expect(await screen.findByText(joinedText)).toBeTruthy()
    expect(
      screen.getByRole('heading', { level: 1, name: en.cabinet.student }),
    ).toBeTruthy()
    expect(calls('me').length).toBeGreaterThan(before)
    expect(calls('join-links/join')).toHaveLength(2)
    view.unmount()
    fetchMock.mockReset()
    window.history.replaceState(null, '', '/')
  }
})

test('[web-auth/R11-S13] A changed fragment on the notice', async () => {
  // given the notice of "abc"
  backend({ 'join-links/preview': byLink, ...joins(() => mailedTo()) })
  const view = open()
  await fill()
  fireEvent.click(form.submit())
  await noticeShown()

  // when the fragment holds "abc" again
  await follow('#token=abc')

  // then
  expect(screen.getByText(sentence())).toBeTruthy()
  expect(previewed()).toEqual(['abc'])
  expect(calls('join-links/join')).toHaveLength(1)

  // when it changes
  await follow('#token=def')

  // then
  await screen.findByText(intro('Ольга'))
  await waitForForm()
  noNotice()
  expectEmptyForm()
  expect(previewed()).toEqual(['abc', 'def'])
  expect(document.activeElement).toBe(title())
  view.unmount()
  fetchMock.mockReset()
  window.history.replaceState(null, '', '/')

  // given another notice, when the fragment loses its token
  await openNotice()
  await follow('#x')

  // then
  expect(screen.getByText(en.join.linkIncomplete)).toBeTruthy()
  noNotice()
})

test('[web-auth/R11-S14] A new link while a resend runs', async () => {
  const answers = [
    () => mailedTo(),
    () => problem(409, 'EMAIL_TAKEN'),
    () => problem(410, 'LINK_INVALID'),
    () => problem(429, 'RATE_LIMITED'),
    () => problem(500, 'INTERNAL_ERROR'),
    () => {
      world.session = 'STUDENT'
      return json({ teacherId: '2' })
    },
  ]
  for (const [index, answer] of answers.entries()) {
    // given a held resend and a new link
    const resend = held()
    let asked = 0
    backend({
      'join-links/preview': byLink,
      'join-links/join': () => (asked++ === 0 ? mailedTo() : resend.gate),
    })
    const view = open()
    await fill()
    fireEvent.click(form.submit())
    await noticeShown()
    pressSendAgain()
    await screen.findByRole('button', { name: en.mailedLink.sending })
    await follow('#token=def')
    expect(previewed()).toEqual(['abc'])

    // when
    resend.release(answer())

    // then
    if (index === answers.length - 1) {
      await screen.findByText(joinedText)
      expect(previewed()).toEqual(['abc'])
    } else {
      await screen.findByText(intro('Ольга'))
      await waitForForm()
      expectEmptyForm()
      noNotice()
      expect(screen.queryByText(en.errors.LINK_INVALID)).toBeNull()
      expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
      expect(previewed()).toEqual(['abc', 'def'])
      expect(document.activeElement).toBe(title())
    }
    view.unmount()
    fetchMock.mockReset()
    window.history.replaceState(null, '', '/')
  }
})

test('[web-auth/R11-S15] A reload keeps nothing', async () => {
  // given
  const view = await openNotice()

  // when the storages are read
  const stored = [localStorage, sessionStorage]
    .flatMap((storage) =>
      Object.keys(storage).map((key) => `${key}=${storage.getItem(key)}`),
    )
    .join('\n')
    .toLowerCase()

  // then
  for (const secret of [
    'anna student',
    'anna@example.com',
    'student-pass-1',
    'verify-email',
  ]) {
    expect(stored).not.toContain(secret)
  }

  // when reloaded
  view.unmount()
  open()

  // then the link is checked again, with an empty form
  await waitForForm()
  expect(calls('join-links/preview')).toHaveLength(2)
  expectEmptyForm()
  noNotice()
})
