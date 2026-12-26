import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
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
  window.history.replaceState(null, '', '/')
})

type Handler = () => Response | Promise<Response>

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const student = () =>
  Response.json({
    id: '1',
    name: 'Anna',
    email: 'anna@example.com',
    role: 'STUDENT',
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })

// The visitor is anonymous unless a route says otherwise.
function backend(custom: Record<string, Handler> = {}) {
  const routes: Record<string, Handler> = {
    me: () => problem(401, 'UNAUTHENTICATED'),
    'auth/logout': () => new Response(null, { status: 204 }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'join-links/preview': () => Response.json({ teacherName: 'Maria' }),
    'student/courses': () => Response.json([]),
    ...custom,
  }
  fetchMock.mockImplementation(async (url: string) => {
    const handler = routes[String(url).replace('/api/', '').split('?')[0]]
    return handler ? handler() : problem(404, 'NOT_FOUND')
  })
}

// Renders the app on the current history entry, as a reload does.
function start() {
  setWide(false)
  return render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>,
  )
}

// A first load by URL.
function open(path: string) {
  window.history.replaceState(null, '', path)
  return start()
}

// jsdom moves in history later: wait for the move itself.
async function go(steps: number) {
  await act(async () => {
    const moved = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    window.history.go(steps)
    await moved
  })
}

const loginTitle = () => screen.findByRole('heading', { name: en.login.title })

const forgotTitle = () =>
  screen.findByRole('heading', { name: en.forgotPassword.title })

async function follow(name: string) {
  fireEvent.click(await screen.findByRole('link', { name }))
}

const forgot = () => follow(en.login.forgotPassword)
const signIn = () => follow(en.join.signIn)

async function expectArrival() {
  const title = await loginTitle()
  expect(window.location.pathname).toBe('/login')
  await waitForFocus(title)
}

async function expectNoFocus() {
  await loginTitle()
  expect(window.location.pathname).toBe('/login')
  expect(document.activeElement).toBe(document.body)
}

test('[web-auth/R17-S1] A "Sign in" link of a public page focuses the title', async () => {
  for (const path of ['/forgot-password', '/join#token=abc', '/verify-email']) {
    // given
    backend()
    const view = open(path)

    // when
    await signIn()

    // then
    await expectArrival()
    view.unmount()
  }
})

test('[web-auth/R17-S2] Back and Forward focus the title', async () => {
  // given: from /login to /forgot-password
  backend()
  const first = open('/login')
  await forgot()
  await forgotTitle()

  // when
  await go(-1)

  // then
  await expectArrival()
  first.unmount()

  // given: from /forgot-password to /login by "Sign in", then Back
  open('/forgot-password')
  await signIn()
  await loginTitle()
  await go(-1)
  await forgotTitle()

  // when
  await go(1)

  // then
  await expectArrival()
})

test('[web-auth/R17-S3] A first load and a reload move no focus', async () => {
  // given, when: opened by its URL
  backend()
  const first = open('/login')

  // then
  await expectNoFocus()
  first.unmount()

  // given: reached by "Sign in"
  const second = open('/forgot-password')
  await signIn()
  await loginTitle()
  second.unmount()

  // when: reloaded
  start()

  // then
  await expectNoFocus()
})

test('[web-auth/R17-S4] Back after a reload elsewhere focuses the title', async () => {
  // given
  backend()
  const view = open('/login')
  await forgot()
  await forgotTitle()
  view.unmount()
  start()
  await forgotTitle()
  expect(document.activeElement).toBe(document.body)

  // when
  await go(-1)

  // then
  await expectArrival()
})

test('[web-auth/R17-S5] A redirect to the login page moves no focus', async () => {
  // given, when: a guarded route or / by URL
  for (const path of ['/teacher', '/']) {
    backend()
    const view = open(path)

    // then
    await expectNoFocus()
    view.unmount()
  }

  // given: the not-found page
  backend()
  const notFound = open('/nowhere')

  // when
  await follow(en.notFound.home)

  // then
  await expectNoFocus()
  notFound.unmount()

  // given: after a Log out, with focus moved off the title
  backend({ me: student })
  open('/student')
  fireEvent.click(
    await screen.findByRole('button', { name: en.header.profile }),
  )
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.profile }))
  await screen.findByRole('heading', { name: en.profile.title })
  fireEvent.click(screen.getByRole('button', { name: en.header.profile }))
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
  const loggedOut = await loginTitle()
  await waitForFocus(loggedOut)
  loggedOut.blur()

  // when: Back onto a cabinet entry
  await go(-1)

  // then
  await expectNoFocus()
  expect(await loginTitle()).not.toBe(loggedOut)
})

async function endSession() {
  backend({
    me: student,
    'student/courses': () => problem(401, 'UNAUTHENTICATED'),
  })
  const view = open('/student')
  await screen.findByText(en.login.sessionEnded)
  return view
}

test('[web-auth/R17-S6] A session end moves no focus', async () => {
  // given, when
  await endSession()

  // then
  expect(document.activeElement).not.toBe(await loginTitle())
  await expectNoFocus()
})

test('[web-auth/R17-S7] An arrival after a session end focuses the title', async () => {
  for (const arrive of [signIn, () => go(-1)]) {
    // given
    const view = await endSession()
    await forgot()
    await forgotTitle()

    // when
    await arrive()

    // then
    await expectArrival()
    expect(screen.getByText(en.login.sessionEnded)).toBeTruthy()
    view.unmount()
  }
})

test('[web-auth/R17-S8] A later return after a Log out focuses the title', async () => {
  // given
  backend({ me: student })
  open('/student')
  fireEvent.click(
    await screen.findByRole('button', { name: en.header.profile }),
  )
  fireEvent.click(screen.getByRole('menuitem', { name: en.header.logout }))
  const loggedOut = await loginTitle()
  await waitForFocus(loggedOut)
  loggedOut.blur()

  // when
  await forgot()
  await forgotTitle()
  await signIn()

  // then
  await expectArrival()
})

test('[web-auth/R17-S9] The title is focused once the startup check answers', async () => {
  // given: /forgot-password, reached from /login, reloaded with the check held
  backend()
  const view = open('/login')
  await forgot()
  await forgotTitle()
  view.unmount()
  let answer!: (response: Response) => void
  const held = new Promise<Response>((resolve) => (answer = resolve))
  backend({ me: () => held.then((response) => response.clone()) })
  start()

  // when
  await go(-1)
  const language = screen.getByRole('combobox')
  language.focus()
  expect(document.activeElement).toBe(language)
  expect(screen.queryByRole('heading', { name: en.login.title })).toBeNull()
  await act(async () => answer(problem(401, 'UNAUTHENTICATED')))

  // then
  await expectArrival()
})

test('[web-auth/R17-S10] Focus is not taken back after the arrival', async () => {
  // given
  backend()
  open('/forgot-password')
  await signIn()
  await expectArrival()
  const email = screen.getByLabelText<HTMLInputElement>(en.login.email)
  email.focus()

  // when
  fireEvent.change(email, { target: { value: 'anna@example.com' } })

  // then
  expect(email.value).toBe('anna@example.com')
  expect(document.activeElement).toBe(email)
})
