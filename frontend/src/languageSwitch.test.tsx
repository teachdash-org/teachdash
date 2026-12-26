import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import './i18n'
import { App } from './App'
import en from './i18n/en.json'
import ru from './i18n/ru.json'
import { setWide } from './test-viewport'
import { waitForFocus } from './test-focus'

vi.mock('./ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()
const realRu = structuredClone(ru)

// UiLanguageSelect drives the global instance, so a test bundle replaces the
// real `ru` there and afterEach puts the real one back.
function useTestRu(bundle: Record<string, unknown>) {
  i18next.removeResourceBundle('ru', 'translation')
  i18next.addResourceBundle('ru', 'translation', bundle)
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await i18next.changeLanguage('en')
  i18next.removeResourceBundle('ru', 'translation')
  i18next.addResourceBundle('ru', 'translation', realRu)
  localStorage.clear()
  document.documentElement.lang = 'en'
})

function json(body: unknown, status = 200, type = 'application/json') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': type },
  })
}

function problem(status: number, code: string) {
  return json({ status, code }, status, 'application/problem+json')
}

// Answers /api/me with the role's user (and an empty teacher list), or as anonymous
// when `role` is undefined.
function backend(role?: string, routes: Record<string, () => Response> = {}) {
  fetchMock.mockImplementation((url: string) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    if (routes[path]) {
      return Promise.resolve(routes[path]())
    }
    if (role && path === 'me') {
      return Promise.resolve(
        json({
          id: '1',
          name: 'Anna Smith',
          email: 'a@example.com',
          role,
          timeZone: 'UTC',
        }),
      )
    }
    // The admin cabinet loads its teacher list. A 401 here would end the session
    // and flip the page to the login form at a random moment.
    if (role && path === 'student/courses') return Promise.resolve(json([]))
    if (role && path === 'teacher/live-sessions/current') {
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    if (role && path === 'languages') {
      return Promise.resolve(json([{ code: 'en', content: false }]))
    }
    if (role && (path === 'admin/teachers' || path === 'teacher/courses')) {
      return Promise.resolve(json({ items: [], total: 0 }))
    }
    return Promise.resolve(problem(401, 'UNAUTHENTICATED'))
  })
}

// `wide` is the layout: false below 64rem (the header), true at 64rem and wider (the rail).
function open(path: string, wide = false) {
  setWide(wide)
  window.history.replaceState(null, '', path)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const selectName = /^(Language|Язык)$/

test('[web-client/R20-S1] Public pages have a select and signed-in pages offer language in the Profile menu', async () => {
  for (const wide of [false, true]) {
    for (const path of ['/login', '/set-password']) {
      backend()
      const view = open(path, wide)
      const select = await screen.findByRole('combobox', { name: selectName })
      expect(select.closest('header'), path).toBe(screen.getByRole('banner'))
      view.unmount()
    }

    for (const [role, path] of [
      ['ADMIN', '/admin'],
      ['TEACHER', '/teacher'],
      ['STUDENT', '/student'],
      ['ADMIN', '/profile'],
      ['TEACHER', '/profile'],
      ['STUDENT', '/profile'],
    ]) {
      backend(role)
      const view = open(path, wide)
      fireEvent.click(
        await screen.findByRole('button', { name: en.header.profile }),
      )
      const select = screen.queryByRole('combobox', { name: selectName })
      expect(select, path).toBeNull()
      expect(
        screen.getByRole('group', { name: en.uiLanguage.menuLabel }),
      ).toBeTruthy()
      expect(screen.getAllByRole('menuitemradio')).toHaveLength(2)
      view.unmount()
    }
  }
})

test('[web-client/R20-S2] The switch is absent where it should not be', async () => {
  // not-found route
  backend()
  let view = open('/no-such-page')
  await screen.findByRole('heading', { name: en.notFound.title })
  expect(screen.queryByRole('combobox')).toBeNull()
  view.unmount()

  // not-found route for a signed-in user, in the frame
  backend('TEACHER')
  view = open('/no-such-page')
  await screen.findByRole('heading', { name: en.notFound.title })
  await screen.findByRole('navigation', { name: en.rail.label })
  expect(screen.queryByRole('combobox')).toBeNull()
  view.unmount()

  // loading state of a guard
  fetchMock.mockReturnValue(new Promise(() => undefined))
  view = open('/teacher')
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('combobox')).toBeNull()
  view.unmount()

  // startup error state of a guard
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  view = open('/teacher')
  await screen.findByText(en.startup.error)
  expect(screen.queryByRole('combobox')).toBeNull()
  view.unmount()

  // HomeRedirect while the user is not known yet
  fetchMock.mockReturnValue(new Promise(() => undefined))
  open('/')
  expect(screen.queryByRole('combobox')).toBeNull()
})

test('[web-client/R20-S3] The switch sits at its place on the page', async () => {
  // login and set-password: before the title, first tab stop, outside the form
  for (const [path, title, field] of [
    ['/login', en.login.title, en.login.email],
    ['/set-password#token=abc', en.setPassword.title, en.setPassword.password],
  ]) {
    backend(undefined, {
      'password-links/check': () => new Response(null, { status: 204 }),
    })
    const view = open(path)
    // the form is up, not the loading screen: the select is checked against it
    await screen.findByLabelText(field)
    const heading = screen.getByRole('heading', { name: title })
    const lang = screen.getByRole('combobox', { name: selectName })
    expect(
      lang.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
      path,
    ).toBeTruthy()
    const stops = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea',
      ),
    ).filter((el) => !el.hasAttribute('disabled'))
    expect(stops[0], path).toBe(lang)
    expect(lang.closest('form'), path).toBeNull()
    // the band is the banner landmark, before <main>; the select is outside <main>
    const band = screen.getByRole('banner')
    const main = screen.getByRole('main')
    expect(band.contains(lang), path).toBe(true)
    expect(
      band.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
      path,
    ).toBeTruthy()
    expect(main.contains(lang), path).toBe(false)
    view.unmount()
  }
})

test('[web-client/R43-S1] The band is a banner landmark before main with a plain wordmark', async () => {
  for (const code of ['en', 'ru']) {
    await i18next.changeLanguage(code)
    const bundle = code === 'en' ? en : ru
    for (const [path, title] of [
      ['/login', bundle.login.title],
      ['/set-password', bundle.setPassword.title],
    ]) {
      backend()
      const view = open(path)
      await screen.findByRole('heading', { name: title })
      const bands = screen.getAllByRole('banner')
      expect(bands, path).toHaveLength(1)
      const band = bands[0]
      const main = screen.getByRole('main')
      expect(band.parentElement, path).toBe(main.parentElement)
      expect(band.closest('main'), path).toBeNull()
      expect(
        band.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
        path,
      ).toBeTruthy()
      const wordmark = within(band).getByText(bundle.app.name)
      expect(wordmark.getAttribute('translate'), path).toBe('no')
      expect(wordmark.closest('a'), path).toBeNull()
      expect(within(band).queryByRole('heading'), path).toBeNull()
      expect(screen.getAllByRole('heading'), path).toHaveLength(1)
      view.unmount()
    }
  }
})

test('[web-client/R43-S1] The Tab order starts with the select on login', async () => {
  backend()
  open('/login')
  await screen.findByRole('heading', { name: en.login.title })
  const stops = Array.from(
    document.querySelectorAll<HTMLElement>('a[href], button, input, select'),
  ).filter((el) => !el.hasAttribute('disabled'))
  expect(
    stops.map((el) => el.tagName + (el.getAttribute('type') ?? '')),
  ).toEqual([
    'SELECT',
    'INPUTemail',
    'INPUTpassword',
    'BUTTONbutton',
    'BUTTONsubmit',
    'A',
  ])
})

test('[web-client/R20-S5] Choosing Russian changes the page at once', async () => {
  useTestRu({ uiLanguage: ru.uiLanguage })
  backend()
  open('/login')
  const select = await screen.findByRole('combobox', { name: 'Language' })
  select.focus()

  fireEvent.change(select, { target: { value: 'ru' } })

  const after = await screen.findByRole('combobox', { name: 'Язык' })
  await waitForFocus(() => after)
  expect(screen.getByRole('heading', { name: en.login.title })).toBeTruthy()
  expect(localStorage.getItem('teachdash.lang')).toBe('ru')
  expect(document.documentElement.lang).toBe('ru')
})

test('[web-client/R20-S7] A message on screen keeps its language until the next action', async () => {
  backend(undefined, {
    'auth/login': () => problem(401, 'INVALID_CREDENTIALS'),
  })
  open('/login')
  // the form labels follow the language active at the time of the call
  async function submit() {
    fireEvent.change(await screen.findByLabelText(i18next.t('login.email')), {
      target: { value: 'a@example.com' },
    })
    fireEvent.change(screen.getByLabelText(i18next.t('login.password')), {
      target: { value: 'secret-pass' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: i18next.t('login.submit') }),
    )
  }
  await submit()
  expect(await screen.findByText(en.errors.INVALID_CREDENTIALS)).toBeTruthy()

  fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), {
    target: { value: 'ru' },
  })
  await screen.findByRole('combobox', { name: 'Язык' })
  expect(screen.getByText(en.errors.INVALID_CREDENTIALS)).toBeTruthy()

  // the next failed login resolves its message in the language now active
  backend(undefined, {
    'auth/login': () => problem(401, 'TARGET_ACCOUNT_DEACTIVATED'),
  })
  await submit()
  await waitFor(() =>
    expect(screen.getByText(ru.errors.TARGET_ACCOUNT_DEACTIVATED)).toBeTruthy(),
  )
})
