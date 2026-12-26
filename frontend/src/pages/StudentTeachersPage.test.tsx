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
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'
import { waitForFocus } from '../test-focus'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Handler = () => Promise<Response> | Response

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function user(role: string) {
  return Response.json({
    id: '1',
    name: 'Sam Student',
    email: 's@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })
}

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

const anna = () => Response.json([{ id: '5', name: 'Anna Smith' }])
const none = () => Response.json([])
const failing = () => problem(500, 'INTERNAL_ERROR')

// Answers each API path; anything else is a 401 problem.
function backend(
  teachers: Handler,
  routes: Record<string, Handler> = {},
  role = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/teachers': teachers,
    'student/courses': none,
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function calls(path: string) {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === `/api/${path}`,
  )
}

function open(path = '/student/teachers', wide = true) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const heading = (name: string) => screen.findByRole('heading', { name })
// The frame's live lesson bar has a status region outside `main`.
const status = () => within(screen.getByRole('main')).getByRole('status')
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement

test('[web-student-teachers/R1-S1] The student teacher is shown', async () => {
  for (const wide of [true, false]) {
    for (const language of ['en', 'ru'] as const) {
      // given
      const copy = language === 'en' ? en : ru
      await setUiLanguage(language)
      backend(anna)
      const view = open('/student', wide)
      await heading(copy.cabinet.student)

      // when
      const nav = screen.getByRole('navigation', { name: copy.rail.label })
      const more = () =>
        within(nav).getByRole('button', { name: copy.rail.more })
      if (wide) {
        fireEvent.click(
          within(nav).getByRole('link', { name: copy.rail.teachers }),
        )
      } else {
        fireEvent.click(more())
        fireEvent.click(
          within(screen.getByRole('menu')).getByRole('menuitem', {
            name: copy.rail.teachers,
          }),
        )
      }

      // then
      const title = await heading(copy.rail.teachers)
      const main = screen.getByRole('main')
      const name = await within(main).findByText('Anna Smith')
      expect(name.tagName).toBe('P')
      expect(main.querySelectorAll('h1')).toHaveLength(1)
      expect(main.querySelector('ul, ol, li, button, a')).toBeNull()
      expect(within(main).queryByText(/@/)).toBeNull()
      expect(document.activeElement).toBe(title)
      expect(calls('student/teachers')).toHaveLength(1)
      if (wide) {
        const current = within(nav)
          .getAllByRole('link')
          .filter((link) => link.getAttribute('aria-current') === 'page')
        expect(current.map((link) => link.textContent)).toEqual([
          copy.rail.teachers,
        ])
      } else {
        expect(more().getAttribute('aria-current')).toBe('page')
        fireEvent.click(more())
        const current = within(screen.getByRole('menu'))
          .getAllByRole('menuitem')
          .filter((item) => item.getAttribute('aria-current') === 'page')
        expect(current.map((item) => item.textContent)).toEqual([
          copy.rail.teachers,
        ])
      }
      view.unmount()
      fetchMock.mockReset()
    }
  }

  // and a first load of the URL does not focus the h1
  await setUiLanguage('en')
  backend(anna)
  open()
  const title = await heading(en.rail.teachers)
  await screen.findByText('Anna Smith')
  expect(document.activeElement).not.toBe(title)
})

test('[web-student-teachers/R1-S2] The student has no teacher', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(none)

    // when
    const view = open()

    // then
    await screen.findByText(copy.studentTeachers.empty, {
      selector: 'p',
    })
    const main = screen.getByRole('main')
    expect(within(main).queryByRole('button')).toBeNull()
    expect(main.textContent).not.toMatch(/\byet\b|пока/i)
    await waitFor(() =>
      expect(status().textContent).toBe(copy.studentTeachers.empty),
    )
    view.unmount()
  }
})

test('[web-student-teachers/R1-S3] The teacher is loading', async () => {
  // given
  const held = pending()
  backend(() => held.promise)

  // when
  open()

  // then
  await heading(en.rail.teachers)
  expect(await screen.findByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByText(en.studentTeachers.empty)).toBeNull()
  expect(screen.queryByText('Anna Smith')).toBeNull()
  expect(status().textContent).toBe('')
  held.finish(none())
  expect(
    await screen.findByText(en.studentTeachers.empty, { selector: 'p' }),
  ).toBeTruthy()
  expect(screen.queryByText(en.ui.loading)).toBeNull()
})

test('[web-student-teachers/R1-S4] The teacher fails to load and Try again works', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given a failed first load
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(failing)
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.studentTeachers.loadFailed)
    const button = () =>
      screen.getByRole('button', {
        name: copy.ui.tryAgain,
      }) as HTMLButtonElement
    expect(button().className).toContain('secondary')

    // when the retry is pending
    let held = pending()
    backend(() => held.promise)
    button().focus()
    fireEvent.click(button())

    // then the error and the button stay: same label, aria-disabled, focused, one request
    await waitFor(() =>
      expect(button().getAttribute('aria-disabled')).toBe('true'),
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(button().getAttribute('aria-disabled')).toBe('true')
    expect(button().disabled).toBe(false)
    expect(button().getAttribute('aria-busy')).toBeNull()
    expect(document.activeElement).toBe(button())
    const sent = calls('student/teachers').length
    fireEvent.click(button())
    expect(calls('student/teachers')).toHaveLength(sent)
    expect(document.activeElement).toBe(button())

    // when the retry fails
    held.finish(failing())

    // then focus is on the button
    await waitFor(() =>
      expect(button().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(button().getAttribute('aria-disabled')).toBeNull()
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(document.activeElement).toBe(button())

    // when the next retry works
    held = pending()
    backend(() => held.promise)
    fireEvent.click(button())
    held.finish(anna())

    // then the name is shown and the h1 has focus
    await screen.findByText('Anna Smith')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.rail.teachers }),
    )
    view.unmount()
  }
})

test('[web-student-teachers/R1-S4] A successful retry with no teacher also focuses the h1', async () => {
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(none)
  fireEvent.click(tryAgain())
  await screen.findByText(en.studentTeachers.empty, { selector: 'p' })
  await waitForFocus(() =>
    screen.getByRole('heading', { name: en.rail.teachers }),
  )
})

test('[web-student-teachers/R1-S5] The result is announced', async () => {
  // with one teacher, in both languages
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(anna)
    const view = open()
    // `status` asks for `main` on each try: the loading one is replaced.
    await waitFor(status)
    await waitFor(() =>
      expect(status().textContent).toBe(
        copy.studentTeachers.announce.replace('{{name}}', 'Anna Smith'),
      ),
    )
    view.unmount()
  }

  // with none
  await setUiLanguage('en')
  backend(none)
  const view = open()
  await waitFor(() =>
    expect(status().textContent).toBe(en.studentTeachers.empty),
  )
  view.unmount()

  // a failed load announces nothing, a successful Try again announces once
  backend(failing)
  open()
  await screen.findByRole('alert')
  expect(status().textContent).toBe('')
  const texts: string[] = []
  const observer = new MutationObserver(() =>
    texts.push(status().textContent ?? ''),
  )
  observer.observe(status(), {
    childList: true,
    characterData: true,
    subtree: true,
  })
  backend(anna)
  fireEvent.click(tryAgain())
  await waitFor(() => expect(status().textContent).toBe('Teacher: Anna Smith'))
  await new Promise((resolve) => setTimeout(resolve, 50))
  observer.disconnect()
  expect(texts.filter((text) => text !== '')).toEqual(['Teacher: Anna Smith'])
})

test('[web-student-teachers/R1-S6] The name wraps inside its line', async () => {
  const long = 'N'.repeat(200)
  backend(() => Response.json([{ id: '5', name: long }]))
  open('/student/teachers', false)
  const name = await screen.findByText(long)
  // jsdom has no layout: the rule that wraps is read from the class
  expect(name.className).toContain('wrap')
  const nav = screen.getByRole('navigation', { name: en.rail.label })
  expect(nav.dataset.columns).toBe('4')
  expect(
    within(nav)
      .getByRole('link', { name: en.rail.homework })
      .getAttribute('href'),
  ).toBe('/student/homework')
})

test('[web-student-teachers/R1-S7] Only a student reaches the page', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
  ] as const) {
    backend(anna, {}, role)
    const view = open()
    await heading(landing)
    expect(calls('student/teachers')).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // a signed-out visitor goes to the login page
  backend(anna, { me: () => problem(401, 'UNAUTHENTICATED') })
  open()
  await heading(en.login.title)
  expect(calls('student/teachers')).toHaveLength(0)
})

test('[web-student-teachers/R1-S8] The session ends on the page', async () => {
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(() => problem(401, 'UNAUTHENTICATED'), {
    me: () => problem(401, 'UNAUTHENTICATED'),
  })
  fireEvent.click(tryAgain())
  await heading(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-student-teachers/R1-S9] A response that is not a list is a load error', async () => {
  for (const body of [{ items: [] }, null, 'x']) {
    backend(() => Response.json(body))
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.studentTeachers.loadFailed)
    expect(tryAgain()).toBeTruthy()
    expect(screen.queryByText(en.studentTeachers.empty)).toBeNull()
    view.unmount()
  }
})

test('[web-student-teachers/R1-S9] A list with a malformed teacher is a load error', async () => {
  // given a teacher without a name
  backend(() => Response.json([{ id: '5' }]))

  // when
  open()

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentTeachers.loadFailed)
  expect(tryAgain()).toBeTruthy()
  expect(within(screen.getByRole('main')).queryByText('undefined')).toBeNull()
  expect(screen.queryByText(en.studentTeachers.empty)).toBeNull()
})

test('[web-student-teachers/R1-S10] A failed Log out shows the banner on the page', async () => {
  for (const wide of [true, false]) {
    // given
    backend(anna, { 'auth/logout': () => problem(500, 'INTERNAL_ERROR') })
    const view = open('/student/teachers', wide)
    const title = await heading(en.rail.teachers)
    const trigger = await screen.findByRole('button', {
      name: en.header.profile,
    })

    // when
    fireEvent.click(trigger)
    fireEvent.click(
      within(screen.getByRole('menu')).getByRole('menuitem', {
        name: en.header.logout,
      }),
    )

    // then
    const alert = await within(screen.getByRole('main')).findByRole('alert')
    expect(alert.textContent).toBe(en.header.logoutError)
    expect(
      title.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(document.activeElement).toBe(trigger)
    await act(async () => {})
    view.unmount()
  }
})

test('[web-client/R36-S11] A failed Log out shows an error on the student Teachers page', async () => {
  const failures: Array<[string, Handler]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', failing],
  ]
  for (const wide of [true, false]) {
    for (const [name, fail] of failures) {
      // given
      backend(anna, { 'auth/logout': fail })
      const view = open('/student/teachers', wide)
      await screen.findByText('Anna Smith')
      const trigger = await screen.findByRole('button', {
        name: en.header.profile,
      })
      fireEvent.click(trigger)
      const menu = screen.getByRole('menu')

      // when
      fireEvent.click(
        within(menu).getByRole('menuitem', { name: en.header.logout }),
      )

      // then
      const main = screen.getByRole('main')
      const alert = await within(main).findByRole('alert')
      expect(alert.textContent, name).toBe(en.header.logoutError)
      const h1 = within(main).getByRole('heading', { level: 1 })
      expect(
        h1.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(menu.hidden).toBe(true)
      expect(document.activeElement).toBe(trigger)
      view.unmount()
    }
  }
})

test.each([
  ['success', anna],
  ['failure', failing],
] as const)(
  '[web-student-teachers/R1-S11] A retry leaves focus where the student moved it (%s)',
  async (outcome, answer) => {
    // given a failed load and a held retry
    backend(failing)
    open()
    await screen.findByRole('alert')
    const held = pending()
    backend(() => held.promise)

    // when the student moves to "Home" before the answer
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    const link = within(
      screen.getByRole('navigation', { name: en.rail.label }),
    ).getByRole('link', { name: en.rail.home })
    link.focus()
    held.finish(answer())

    // then focus stays there and the answer is shown
    if (outcome === 'success') {
      await within(screen.getByRole('main')).findByText('Anna Smith')
    } else {
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toBe(
        en.studentTeachers.loadFailed,
      )
    }
    expect(document.activeElement).toBe(link)
  },
)
