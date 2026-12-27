import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { StrictMode, useLayoutEffect } from 'react'
import { useNavigate, BrowserRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { setUiLanguage } from './i18n'
import en from './i18n/en.json'
import ru from './i18n/ru.json'
import { setWide } from './test-viewport'
import { icons } from './ui/icons'
import titleBarStyles from './ui/TitleBar.module.css'
import { waitForFocus } from './test-focus'

// jsdom has no layout: the menu's placement would find its opener off screen and close
// it at once. Placement is checked in the browser (e2e/rail.spec.ts).
vi.mock('./ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

// The setup file answers the student's live read with "no session" and no request. A run of
// R36-S20 needs the request itself, for its 401.
const liveRead = vi.hoisted(() => ({ sent: false }))
vi.mock('./api/liveSessions', async (importActual) => {
  const actual = await importActual<typeof import('./api/liveSessions')>()
  return {
    ...actual,
    getStudentLiveSession: (signal?: AbortSignal) =>
      liveRead.sent
        ? actual.getStudentLiveSession(signal)
        : Promise.resolve(null),
  }
})

const fetchMock = vi.fn()
const router: { navigate?: (to: string | number) => void } = {}
const navigateTo = (to: string | number) => router.navigate!(to)

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  liveRead.sent = false
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Handler = () => Promise<Response> | Response

function userResponse(role: string, name = 'Anna Smith') {
  return Response.json({
    id: '1',
    name,
    email: 'a@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: role === 'ADMIN' ? undefined : 'en',
  })
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

// Answers each API path with its handler; anything else is a 401 problem.
function backend(
  role: string,
  routes: Record<string, Handler> = {},
  name?: string,
) {
  const all: Record<string, Handler> = {
    me: () => userResponse(role, name),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'admin/teachers': () => Response.json({ items: [], total: 0 }),
    'teacher/courses': () => Response.json({ items: [], total: 0 }),
    'teacher/students': () => Response.json({ items: [], total: 0 }),
    'student/courses': () => Response.json([]),
    'teacher/live-sessions/current': () => new Response(null, { status: 204 }),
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

// Test-only controls to move through the history like the browser's buttons.
function Probe() {
  const navigate = useNavigate()
  useLayoutEffect(() => {
    router.navigate = navigate as (to: string | number) => void
  }, [navigate])
  return (
    <>
      <button onClick={() => void navigateTo(-1)}>test-back</button>
      <button onClick={() => void navigateTo(1)}>test-forward</button>
    </>
  )
}

function open(path: string, wide = false) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
      <App />
    </MemoryRouter>,
  )
}

const profileButton = () =>
  screen.findByRole('button', { name: en.header.profile })

async function openMenu() {
  fireEvent.click(await profileButton())
  return screen.getByRole('menu')
}

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

function heading(name: string) {
  return screen.findByRole('heading', { name })
}

// Records whether a click was left to the browser, and stops jsdom from navigating.
function watchClicks() {
  const defaultPrevented: boolean[] = []
  const listener = (event: Event) => {
    if ((event.target as Element).closest('a')) {
      defaultPrevented.push(event.defaultPrevented)
    }
    event.preventDefault()
  }
  document.addEventListener('click', listener)
  return {
    defaultPrevented,
    stop: () => document.removeEventListener('click', listener),
  }
}

// The role item's label and the page h1 (the student's rail says Home, the h1 stays the cabinet).
const cabinets = [
  [
    'ADMIN',
    '/admin',
    en.rail.teachers,
    ru.rail.teachers,
    en.rail.teachers,
    ru.rail.teachers,
  ],
  [
    'TEACHER',
    '/teacher',
    en.rail.courses,
    ru.rail.courses,
    en.rail.courses,
    ru.rail.courses,
  ],
  [
    'STUDENT',
    '/student',
    en.rail.home,
    ru.rail.home,
    en.cabinet.student,
    ru.cabinet.student,
  ],
] as const

test('[web-client/R36-S1] The rail shows the wordmark, the role item and the Profile button', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    for (const [role, path, item] of cabinets) {
      // given
      backend(role)

      // when
      const view = open(path, true)
      const nav = await screen.findByRole('navigation', {
        name: copy.rail.label,
      })

      // then
      expect(screen.queryByRole('banner')).toBeNull()
      expect(
        screen.queryByRole('button', { name: /^(Back|Назад):/ }),
      ).toBeNull()
      const wordmark = screen.getByText('teachdash')
      expect(wordmark.getAttribute('translate')).toBe('no')
      expect(wordmark.closest('a')).toBeNull()
      const links = within(nav).getAllByRole('link')
      const first =
        language === 'en' ? item : cabinets.find((c) => c[0] === role)![3]
      expect(links.map((link) => link.textContent)).toEqual(
        role === 'TEACHER'
          ? [first, copy.rail.students]
          : role === 'STUDENT'
            ? [
                first,
                copy.rail.homework,
                copy.rail.teachers,
                copy.rail.dictionary,
              ]
            : [first],
      )
      expect(links[0].getAttribute('href')).toBe(path)
      if (role === 'TEACHER') {
        expect(links[1].getAttribute('href')).toBe('/teacher/students')
      }
      if (role === 'STUDENT') {
        expect(links[1].getAttribute('href')).toBe('/student/homework')
        expect(links[2].getAttribute('href')).toBe('/student/teachers')
        expect(links[3].getAttribute('href')).toBe('/student/vocabulary')
        const book = render(<icons.book />)
        expect(links[3].querySelector('svg')?.innerHTML).toBe(
          book.container.querySelector('svg')?.innerHTML,
        )
        book.unmount()
        const todo = render(<icons.todo />)
        expect(links[1].querySelector('svg')?.innerHTML).toBe(
          todo.container.querySelector('svg')?.innerHTML,
        )
        todo.unmount()
      }
      for (const link of links) expect(link.querySelector('svg')).toBeTruthy()
      const rail = nav.parentElement!
      expect(rail.dataset.frameLayout).toBe('rail')
      expect(nav.previousElementSibling).toBe(wordmark)
      expect(nav.contains(wordmark)).toBe(false)
      const buttons = within(rail).getAllByRole('button')
      expect(buttons.map((button) => button.textContent)).toEqual([
        copy.header.profile,
      ])
      expect(nav.contains(buttons[0])).toBe(true)
      expect(links.at(-1)!.nextElementSibling).toBe(buttons[0])
      expect(screen.getAllByRole('main')).toHaveLength(1)
      view.unmount()
    }
  }
})

test('[web-client/R36-S2] The tab bar follows main and changes to the rail at 64rem', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    for (const [role, path, enLabel, ruLabel, enTitle, ruTitle] of cabinets) {
      backend(role)
      const view = open(path)
      const label = language === 'en' ? enLabel : ruLabel
      const headingName = language === 'en' ? enTitle : ruTitle
      const title = await heading(headingName)
      const nav = screen.getByRole('navigation', { name: copy.rail.label })
      const main = screen.getByRole('main')

      expect(nav.dataset.frameLayout).toBe('tabs')
      expect(
        main.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      const link = within(nav).getByRole('link', { name: label })
      const menuButton = within(nav).getByRole('button', {
        name: copy.header.profile,
      })
      expect(link.querySelector('svg')).toBeTruthy()
      expect(menuButton.querySelector('svg')).toBeTruthy()
      expect(menuButton.getAttribute('aria-haspopup')).toBe('menu')
      const links = within(nav).getAllByRole('link')
      // The student's Teachers and Dictionary links are under "More".
      expect(links).toHaveLength({ ADMIN: 1, TEACHER: 2, STUDENT: 2 }[role])
      expect(links[0]).toBe(link)
      expect(nav.dataset.columns).toBe(
        { ADMIN: '2', TEACHER: '3', STUDENT: '4' }[role],
      )
      if (role === 'STUDENT') {
        expect(
          within(nav)
            .getByRole('link', { name: copy.rail.homework })
            .getAttribute('href'),
        ).toBe('/student/homework')
      }
      const buttons = within(nav).getAllByRole('button')
      if (role === 'STUDENT') {
        const more = within(nav).getByRole('button', { name: copy.rail.more })
        expect(buttons).toEqual([more, menuButton])
        expect(links.map((item) => item.textContent)).toEqual([
          label,
          copy.rail.homework,
        ])
        expect(
          screen.queryByRole('link', { name: copy.rail.teachers }),
        ).toBeNull()
        fireEvent.click(more)
        expect(
          within(screen.getByRole('menu'))
            .getAllByRole('menuitem')
            .map((item) => item.textContent),
        ).toEqual([copy.rail.teachers, copy.rail.dictionary])
        fireEvent.click(more)
      } else {
        expect(buttons).toEqual([menuButton])
      }
      expect(screen.queryByRole('banner')).toBeNull()
      expect(screen.queryByText('teachdash')).toBeNull()
      expect(
        screen.queryByRole('combobox', { name: copy.uiLanguage.label }),
      ).toBeNull()
      expect(screen.getAllByRole('main')).toEqual([main])

      act(() => setWide(true))
      const rail = screen.getByRole('navigation', { name: copy.rail.label })
      expect(rail.parentElement?.dataset.frameLayout).toBe('rail')
      expect(
        rail.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(screen.getByRole('heading', { name: headingName })).toBe(title)

      act(() => setWide(false))
      const tabs = screen.getByRole('navigation', { name: copy.rail.label })
      expect(tabs.dataset.frameLayout).toBe('tabs')
      expect(screen.getByRole('heading', { name: headingName })).toBe(title)
      view.unmount()
    }
  }
})

test('[web-client/R36-S3] The current item uses the matched route in both layouts', async () => {
  const cases = [
    ['/teacher', 'courses'],
    ['/teacher/students', 'students'],
    ['/teacher/courses/c1', 'courses'],
    ['/teacher/courses/c1/lessons/l1', 'courses'],
    ['/profile', 'profile'],
    ['/Profile/', 'profile'],
  ] as const
  for (const wide of [false, true]) {
    for (const [path, current] of cases) {
      backend('TEACHER', {
        'teacher/courses/c1': () => problem(404, 'NOT_FOUND'),
        'teacher/courses/c1/lessons': () => problem(404, 'NOT_FOUND'),
        'teacher/courses/c1/lessons/l1/parts': () => problem(404, 'NOT_FOUND'),
        'teacher/homework/waiting': () =>
          Response.json({ total: 0, students: [] }),
      })
      const view = open(path, wide)
      const profile = await profileButton()
      const nav = within(
        screen.getByRole('navigation', { name: en.rail.label }),
      )
      const courses = nav.getByRole('link', { name: en.rail.courses })
      const students = nav.getByRole('link', { name: en.rail.students })
      const states = () => ({
        courses: courses.getAttribute('aria-current'),
        students: students.getAttribute('aria-current'),
        profile: profile.getAttribute('aria-current'),
      })
      const expected = {
        courses: current === 'courses' ? 'page' : null,
        students: current === 'students' ? 'page' : null,
        profile: current === 'profile' ? 'page' : null,
      }
      expect(states(), path).toEqual(expected)
      fireEvent.click(profile)
      expect(profile.getAttribute('aria-expanded')).toBe('true')
      expect(states(), path).toEqual(expected)
      view.unmount()
    }
  }
})

test('[web-client/R36-S4] The open menu has its head, items and a labelled language group', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    // given
    backend('TEACHER')
    const view = open('/teacher', true)

    // when
    const trigger = await screen.findByRole('button', {
      name: copy.header.profile,
    })
    fireEvent.click(trigger)

    // then
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const menu = screen.getByRole('menu')
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id)
    const labelId = menu.getAttribute('aria-labelledby')!
    const head = document.getElementById(labelId)!
    expect(Array.from(head.children).map((part) => part.textContent)).toEqual([
      'Anna Smith',
      copy.roles.TEACHER,
    ])
    expect(head.getAttribute('role')).toBeNull()
    expect(
      Array.from(menu.children).map(
        (child) => child.getAttribute('role') ?? 'head',
      ),
    ).toEqual([
      'head',
      'separator',
      'menuitem',
      'separator',
      'group',
      'separator',
      'menuitem',
    ])
    const [, , profile, , group, , logout] = Array.from(menu.children)
    expect(profile.textContent).toBe(copy.header.profile)
    expect(profile.getAttribute('href')).toBe('/profile')
    expect(logout.textContent).toBe(copy.header.logout)
    const label = document.getElementById(
      group.getAttribute('aria-labelledby')!,
    )!
    expect(label.textContent).toBe(copy.uiLanguage.menuLabel)
    const radios = within(group as HTMLElement).getAllByRole('menuitemradio')
    expect(
      radios.map((radio) => [radio.textContent, radio.getAttribute('lang')]),
    ).toEqual([
      ['English', 'en'],
      ['Русский', 'ru'],
    ])
    expect(document.activeElement).toBe(profile)
    view.unmount()
  }
  expect(ru.roles.TEACHER).toBe(ru.roles.TEACHER.toLowerCase())
})

test.each([false, true])(
  '[web-client/R36-S5] Arrow keys visit the radios and Escape returns to the Profile button (wide=%s)',
  async (wide) => {
    // given
    backend('TEACHER')
    open('/profile', wide)
    const trigger = await profileButton()
    const menu = await openMenu()
    const names = () => (document.activeElement as HTMLElement).textContent
    const press = (key: string) =>
      fireEvent.keyDown(document.activeElement!, { key })

    // when / then
    expect(names()).toBe(en.header.profile)
    const order = [] as (string | null)[]
    for (let i = 0; i < 5; i++) {
      press('ArrowDown')
      order.push(names())
    }
    expect(order).toEqual([
      'English',
      'Русский',
      en.header.logout,
      en.header.profile,
      'English',
    ])
    press('Home')
    expect(names()).toBe(en.header.profile)
    press('End')
    expect(names()).toBe(en.header.logout)
    press('ArrowUp')
    expect(names()).toBe('Русский')
    press('Escape')
    expect(menu.hidden).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger)
  },
)

test.each([false, true])(
  '[web-client/R36-S6] Choosing a language closes the menu and keeps the person on the page (wide=%s)',
  async (wide) => {
    // given
    backend('TEACHER')
    open('/teacher', wide)
    const menu = await openMenu()

    // when
    fireEvent.click(
      within(menu).getByRole('menuitemradio', { name: 'Русский' }),
    )

    // then
    expect(menu.hidden).toBe(true)
    expect(
      await screen.findByRole('heading', { name: ru.rail.courses }),
    ).toBeTruthy()
    const trigger = screen.getByRole('button', { name: ru.header.profile })
    expect(document.activeElement).toBe(trigger)
    expect(localStorage.getItem('teachdash.lang')).toBe('ru')
    expect(document.documentElement.lang).toBe('ru')

    // and the reopened menu marks only the chosen radio
    fireEvent.click(trigger)
    const english = within(menu).getByRole('menuitemradio', { name: 'English' })
    const russian = within(menu).getByRole('menuitemradio', { name: 'Русский' })
    expect(russian.getAttribute('aria-checked')).toBe('true')
    expect(english.getAttribute('aria-checked')).toBe('false')
    expect(russian.querySelector('svg')).toBeTruthy()
    expect(english.querySelector('svg')).toBeNull()

    // and the reverse
    fireEvent.click(english)
    expect(
      await screen.findByRole('heading', { name: en.rail.courses }),
    ).toBeTruthy()
    expect(localStorage.getItem('teachdash.lang')).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  },
)

test.each([false, true])(
  '[web-client/R36-S7] The interface language cannot be mistaken for the native language (wide=%s)',
  async (wide) => {
    // given
    backend('TEACHER')
    open('/profile', wide)

    // when
    await heading(en.profile.title)
    const menu = await openMenu()

    // then
    expect(screen.queryByRole('combobox', { name: 'Language' })).toBeNull()
    const native = screen.getByRole<HTMLSelectElement>('combobox', {
      name: en.profile.nativeLanguage,
    })
    expect(native.value).toBe('en')
    expect(native.selectedOptions[0]?.textContent).toBe('English')
    expect(within(menu).getByText(en.uiLanguage.menuLabel)).toBeTruthy()
    expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(2)
  },
)

test.each([false, true])(
  '[web-client/R36-S8] The Profile item is a link that keeps the app running (wide=%s)',
  async (wide) => {
    // given
    backend('TEACHER')
    open('/teacher', wide)
    await heading(en.rail.courses)
    const menu = await openMenu()
    const link = within(menu).getByRole('menuitem', { name: en.header.profile })
    const clicks = watchClicks()

    // when: modifier clicks and the middle button are left to the browser
    for (const init of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { button: 1 },
    ]) {
      fireEvent.click(await openMenuLink(), init)
    }

    // then
    expect(clicks.defaultPrevented).toEqual([false, false, false, false])
    expect(screen.getByRole('heading', { name: en.rail.courses })).toBeTruthy()

    // when: a plain click
    fireEvent.click(await openMenuLink())

    // then
    expect(link.getAttribute('href')).toBe('/profile')
    expect(await heading(en.profile.title)).toBe(document.activeElement)
    expect(menu.hidden).toBe(true)
    expect(calls('me')).toHaveLength(1)
    clicks.stop()
  },
)

async function openMenuLink() {
  const menu = screen.getByRole('menu', { hidden: true })
  if (menu.hidden) fireEvent.click(await profileButton())
  return within(menu).getByRole('menuitem', { name: en.header.profile })
}

test.each([false, true])(
  '[web-client/R36-S9] A view change moves focus to the new page h1 (wide=%s)',
  async (wide) => {
    // given
    backend('STUDENT')
    open('/profile', wide)
    const profileTitle = await heading(en.profile.title)

    // then: a first load does not focus the h1, which is not a tab stop
    expect(document.activeElement).not.toBe(profileTitle)
    expect(profileTitle.getAttribute('tabindex')).toBe('-1')

    // when
    fireEvent.click(
      within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
        'link',
        { name: en.rail.home },
      ),
    )

    // then
    const student = await heading(en.cabinet.student)
    expect(document.activeElement).toBe(student)

    // when Back, then Forward
    fireEvent.click(screen.getByRole('button', { name: 'test-back' }))
    expect(document.activeElement).toBe(await heading(en.profile.title))
    fireEvent.click(screen.getByRole('button', { name: 'test-forward' }))
    expect(document.activeElement).toBe(await heading(en.cabinet.student))
  },
)

test('[web-client/R36-S9] Below 64rem the Profile menu link and Back button focus the new page h1', async () => {
  // given
  backend('STUDENT')
  open('/student')
  await heading(en.cabinet.student)
  expect(document.activeElement).toBe(document.body)

  // when
  fireEvent.click(await openMenuItem(en.header.profile))

  // then
  expect(document.activeElement).toBe(await heading(en.profile.title))

  // when
  fireEvent.click(screen.getByRole('button', { name: /^Back:/ }))

  // then
  expect(document.activeElement).toBe(await heading(en.cabinet.student))
})

test('[web-client/R36-S10] Log out from the menu ends the session and focuses the login h1', async () => {
  for (const wide of [true, false]) {
    for (const [name, answer] of [
      ['success', () => new Response(null, { status: 200 })],
      ['401', () => problem(401, 'UNAUTHENTICATED')],
    ] as const) {
      // given
      const held = pending()
      backend('STUDENT', { 'auth/logout': () => held.promise })
      const view = open('/student', wide)
      const trigger = await profileButton()
      const menu = await openMenu()

      // when
      fireEvent.click(
        within(menu).getByRole('menuitem', { name: en.header.logout }),
      )

      // then: while the request runs focus is on the Profile button
      expect(menu.hidden, name).toBe(true)
      expect(document.activeElement, name).toBe(trigger)

      // when the request ends
      held.finish(answer())

      // then
      const title = await heading(en.login.title)
      await waitFor(() => expect(document.activeElement).toBe(title))
      expect(title.getAttribute('tabindex')).toBe('-1')
      expect(
        screen.queryByRole('navigation', { name: en.rail.label }),
      ).toBeNull()
      expect(screen.queryByRole('menu', { hidden: true })).toBeNull()

      // and a later return to /login in the app follows web-auth R17
      ;(document.activeElement as HTMLElement).blur()
      act(() => void navigateTo('/set-password'))
      await waitFor(() =>
        expect(
          screen.queryByRole('heading', { name: en.login.title }),
        ).toBeNull(),
      )
      act(() => void navigateTo('/login'))
      const later = await heading(en.login.title)
      await waitForFocus(later)

      // and the Log out focus is not repeated on a login page shown by a redirect
      later.blur()
      act(() => void navigateTo('/student'))
      const redirected = await heading(en.login.title)
      expect(redirected).not.toBe(later)
      expect(document.activeElement).toBe(document.body)

      // nor on a login page shown by a session end
      backend('STUDENT', {
        'auth/login': () => userResponse('STUDENT'),
        'student/courses': () => problem(401, 'UNAUTHENTICATED'),
      })
      fireEvent.change(screen.getByLabelText(en.login.email), {
        target: { value: 'a@example.com' },
      })
      fireEvent.change(screen.getByLabelText(en.login.password), {
        target: { value: 'student-pass-1' },
      })
      fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
      await screen.findByText(en.login.sessionEnded)
      expect(document.activeElement).toBe(document.body)
      view.unmount()
    }
  }

  // the exception: a Log out that ends while the person is on /join
  for (const wide of [true, false]) {
    // given
    const held = pending()
    backend('STUDENT', { 'auth/logout': () => held.promise })
    const view = open('/student', wide)
    fireEvent.click(await openMenuItem(en.header.logout))
    act(() => void navigateTo('/join'))
    await heading(en.join.title)
    await act(async () => {
      held.finish(new Response(null, { status: 200 }))
    })

    // when Back onto the cabinet entry, which redirects
    fireEvent.click(screen.getByRole('button', { name: 'test-back' }))

    // then
    await waitForFocus(await heading(en.login.title))
    view.unmount()
  }
})

test('[web-client/R36-S10] A session that ended elsewhere does not focus the login h1, and Log out from the tab bar menu does', async () => {
  // given: an admin whose teacher list answers 401
  backend('ADMIN', { 'admin/teachers': () => problem(401, 'UNAUTHENTICATED') })
  const first = open('/admin', true)

  // then
  const title = await heading(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(document.activeElement).not.toBe(title)
  first.unmount()

  // given: below 64rem the tab bar menu Log out, after success and after 401
  for (const answer of [
    () => new Response(null, { status: 200 }),
    () => problem(401, 'UNAUTHENTICATED'),
  ]) {
    backend('STUDENT', { 'auth/logout': answer })
    const view = open('/student')
    fireEvent.click(await openMenuItem(en.header.logout))
    const login = await heading(en.login.title)
    await waitFor(() => expect(document.activeElement).toBe(login))
    view.unmount()
  }
})

test('[web-client/R36-S11] A failed Log out shows an error and keeps the person in place', async () => {
  const failures: Array<[string, Handler]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', () => problem(500, 'INTERNAL_ERROR')],
  ]
  for (const wide of [true, false]) {
    for (const [path, title] of [
      ['/teacher', en.rail.courses],
      ['/profile', en.profile.title],
      ['/admin', en.rail.teachers],
    ]) {
      for (const [name, fail] of failures) {
        // given
        const role = path === '/admin' ? 'ADMIN' : 'TEACHER'
        backend(role, { 'auth/logout': fail })
        const view = open(path, wide)
        const trigger = await profileButton()
        const menu = await openMenu()

        // when
        fireEvent.click(
          within(menu).getByRole('menuitem', { name: en.header.logout }),
        )

        // then
        const main = screen.getByRole('main')
        const alert = await within(main).findByRole('alert')
        expect(alert.textContent, name).toBe(en.header.logoutError)
        const h1 = within(main).getByRole('heading', { name: title })
        expect(
          h1.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(menu.hidden).toBe(true)
        expect(document.activeElement).toBe(trigger)

        // when a second attempt starts, the banner is hidden first and success shows login
        const held = pending()
        backend(role, { 'auth/logout': () => held.promise })
        fireEvent.click(await openMenuItem(en.header.logout))
        expect(within(main).queryByRole('alert')).toBeNull()
        held.finish(new Response(null, { status: 200 }))
        expect(await heading(en.login.title)).toBeTruthy()
        view.unmount()
      }
    }
  }
})

async function openMenuItem(name: string) {
  fireEvent.click(await profileButton())
  return within(screen.getByRole('menu')).getByRole('menuitem', { name })
}

test.each([false, true])(
  '[web-client/R36-S15] Space opens the Profile link (wide=%s)',
  async (wide) => {
    // given
    backend('TEACHER')
    open('/teacher', wide)
    await heading(en.rail.courses)
    const menu = await openMenu()
    const link = within(menu).getByRole('menuitem', { name: en.header.profile })
    expect(document.activeElement).toBe(link)
    const clicks = watchClicks()

    // when
    fireEvent.keyDown(link, { key: ' ' })

    // then
    expect(await heading(en.profile.title)).toBe(document.activeElement)
    expect(menu.hidden).toBe(true)
    expect(calls('me')).toHaveLength(1)
    expect(clicks.defaultPrevented).toEqual([true])
    clicks.stop()
  },
)

test.each([false, true])(
  '[web-client/R36-S16] A failed Log out banner does not outlive its view (wide=%s)',
  async (wide) => {
    // given: the banner on /teacher
    backend('TEACHER', { 'auth/logout': () => problem(500, 'INTERNAL_ERROR') })
    const view = open('/teacher', wide)
    fireEvent.click(await openMenuItem(en.header.logout))
    expect(await screen.findByRole('alert')).toBeTruthy()

    // when Profile is chosen from the menu
    fireEvent.click(await openMenuItem(en.header.profile))

    // then
    await heading(en.profile.title)
    expect(screen.queryByRole('alert')).toBeNull()
    view.unmount()

    // given: the banner again
    backend('TEACHER', { 'auth/logout': () => problem(500, 'INTERNAL_ERROR') })
    open('/teacher', wide)
    fireEvent.click(await openMenuItem(en.header.logout))
    expect(await screen.findByRole('alert')).toBeTruthy()

    // when the viewport crosses 64rem
    act(() => setWide(!wide))

    // then
    expect(screen.queryByRole('alert')).toBeNull()
    act(() => setWide(wide))
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test.each([false, true])(
  '[web-client/R36-S17] Redirects and first load do not move focus, and the page mounts once (wide=%s)',
  async (wide) => {
    for (const path of ['/admin', '/teacher', '/student', '/profile']) {
      // given
      backend('STUDENT')
      fetchMock.mockClear()
      const view = open(path, wide)

      // then
      await screen.findByRole('navigation', { name: en.rail.label })
      const title = await screen.findByRole('heading', {
        name: path === '/profile' ? en.profile.title : en.cabinet.student,
      })
      expect(document.activeElement, path).toBe(document.body)
      expect(document.activeElement).not.toBe(title)
      expect(calls('me'), path).toHaveLength(1)
      view.unmount()
    }
  },
)

test.each([false, true])(
  '[web-client/R36-S17] A page sends each request once although navigation appears after the startup check (wide=%s)',
  async (wide) => {
    // given
    backend('ADMIN')

    // when
    open('/admin', wide)
    await screen.findByRole('navigation', { name: en.rail.label })
    await screen.findByRole('button', { name: en.adminTeachers.add })

    // then
    expect(calls('me')).toHaveLength(1)
    expect(calls('admin/teachers')).toHaveLength(1)
  },
)

test('[web-client/R36-S17] StrictMode does not move focus on first load, and Log out still focuses the login h1', async () => {
  // given
  backend('STUDENT')
  setWide(true)
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/profile']}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  )

  // then: first load
  const title = await heading(en.profile.title)
  expect(document.activeElement).toBe(document.body)

  // when
  fireEvent.click(await openMenuItem(en.header.logout))

  // then
  const login = await heading(en.login.title)
  await waitFor(() => expect(document.activeElement).toBe(login))
  expect(title.isConnected).toBe(false)
})

test('[web-client/R36-S18] Resizing across 64rem closes an open menu and keeps focus on Profile', async () => {
  for (const wide of [false, true]) {
    backend('TEACHER')
    const view = open('/teacher', wide)
    await openMenu()
    expect(document.activeElement).toBe(
      screen.getByRole('menuitem', { name: en.header.profile }),
    )

    act(() => setWide(!wide))

    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(railProfile())
    expect(railProfile().getAttribute('aria-expanded')).toBe('false')
    view.unmount()
  }
})

const railProfile = () =>
  within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
    'button',
    { name: en.header.profile },
  )

test('[web-client/R36-S18] Focus on another frame control moves to the Profile button of the new layout', async () => {
  for (const wide of [false, true]) {
    for (const name of [en.rail.courses, en.header.profile]) {
      backend('TEACHER')
      const view = open('/teacher', wide)
      await heading(en.rail.courses)
      const nav = screen.getByRole('navigation', { name: en.rail.label })
      const control = within(nav).getByRole(
        name === en.header.profile ? 'button' : 'link',
        { name },
      )
      control.focus()
      expect(document.activeElement).toBe(control)

      act(() => setWide(!wide))

      expect(document.activeElement).toBe(railProfile())
      expect(railProfile()).not.toBe(control)
      view.unmount()
    }
  }

  backend('TEACHER')
  open('/profile')
  const back = await screen.findByRole('button', { name: /^Back:/ })
  back.focus()
  act(() => setWide(true))
  expect(document.activeElement).toBe(railProfile())
  expect(screen.queryByRole('button', { name: /^Back:/ })).toBeNull()
})

test('[web-client/R36-S18] Resizing the open Add teacher dialog preserves its focus and opener', async () => {
  for (const [from, closeDialog] of [
    [
      false,
      (dialog: HTMLElement) =>
        fireEvent.click(
          within(dialog).getByRole('button', {
            name: en.adminTeachers.create.cancel,
          }),
        ),
    ],
    [
      true,
      (dialog: HTMLElement) =>
        fireEvent(dialog, new Event('cancel', { cancelable: true })),
    ],
  ] as const) {
    // given: the dialog is open
    backend('ADMIN')
    const view = open('/admin', from)
    const opener = await screen.findByRole('button', {
      name: en.adminTeachers.add,
    })
    fireEvent.click(opener)
    const dialog = await screen.findByRole('dialog')

    const email = within(dialog).getByLabelText(en.adminTeachers.create.email)
    email.focus()

    // when the layout switches, the same dialog and control keep focus
    act(() => setWide(!from))
    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(document.activeElement).toBe(email)
    expect(opener.isConnected).toBe(true)

    // then dismissal returns to the same opener
    closeDialog(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitForFocus(opener)
    expect(document.activeElement).toBe(opener)
    view.unmount()
  }
})

test('[web-client/R36-S18] The focused Add teacher button stays focused across layouts', async () => {
  for (const from of [false, true]) {
    // given: focus is on the Add teacher button
    backend('ADMIN')
    const view = open('/admin', from)
    const opener = await screen.findByRole('button', {
      name: en.adminTeachers.add,
    })
    opener.focus()
    expect(document.activeElement).toBe(opener)

    // when the layout switches
    act(() => setWide(!from))

    // then focus stays on the same connected button
    expect(screen.getByRole('button', { name: en.adminTeachers.add })).toBe(
      opener,
    )
    expect(opener.isConnected).toBe(true)
    expect(document.activeElement).toBe(opener)
    view.unmount()
  }
})

test('[web-client/R36-S1] The Profile button has a chevron right of its icon, hidden from assistive technology', async () => {
  // given
  backend('TEACHER')
  open('/teacher', true)

  // then: the icon row holds the profile icon, then the chevron; the word follows
  const trigger = await profileButton()
  const svgs = trigger.querySelectorAll('svg')
  expect(svgs).toHaveLength(2)
  for (const svg of svgs) expect(svg.getAttribute('aria-hidden')).toBe('true')
  const row = svgs[0].parentElement!
  expect(svgs[1].parentElement).toBe(row)
  expect(row.nextElementSibling?.textContent).toBe(en.header.profile)
  expect(trigger.textContent).toBe(en.header.profile)
  expect(screen.getByRole('button', { name: en.header.profile })).toBe(trigger)
})

test('[web-client/R20-S7] A failed Log out banner keeps its language when the language changes', async () => {
  for (const wide of [true, false]) {
    // given: the banner is on screen in English
    backend('TEACHER', { 'auth/logout': () => problem(500, 'INTERNAL_ERROR') })
    const view = open('/teacher', wide)
    fireEvent.click(await openMenuItem(en.header.logout))
    expect((await screen.findByRole('alert')).textContent).toBe(
      en.header.logoutError,
    )

    // when the language changes
    await act(() => setUiLanguage('ru'))
    await heading(ru.rail.courses)

    // then the banner is unchanged
    expect(screen.getByRole('alert').textContent).toBe(en.header.logoutError)
    view.unmount()
    await setUiLanguage('en')
  }
})

test('[web-client/R36-S19] The Add teacher action stays in the admin page', async () => {
  for (const wide of [true, false]) {
    backend('ADMIN')
    const view = open('/admin', wide)

    const action = await screen.findByRole('button', {
      name: en.adminTeachers.add,
    })
    const main = within(screen.getByRole('main'))
    const title = main.getByRole('heading', { name: en.rail.teachers })
    expect(
      within(title.closest('main')!).getByRole('button', {
        name: en.adminTeachers.add,
      }),
    ).toBe(action)

    fireEvent.click(action)
    expect(
      await screen.findByRole('dialog', {
        name: en.adminTeachers.create.title,
      }),
    ).toBeTruthy()
    view.unmount()
  }
})

// A sign-in of R36-S20 and the page it opens. The page's `data` request answers 401 while
// the person who opened `from` is still the old session, and is held after the sign-in.
type SignInRun = {
  name: string
  from: string
  before?: string
  account: string
  data: string
  answer: () => Response
  shows: () => unknown
  title: string
  lands: string
  strict?: boolean
}

const coursesPage = {
  account: 'TEACHER',
  data: 'teacher/courses',
  answer: () => Response.json({ items: [], total: 0 }),
  shows: () => screen.getByText(en.courses.empty),
  title: en.rail.courses,
  lands: '/teacher',
}

const signInRuns: SignInRun[] = [
  {
    ...coursesPage,
    name: 'a login to the cabinet',
    from: '/login',
    strict: true,
  },
  {
    ...coursesPage,
    name: 'a login to a cabinet whose data fails to load',
    from: '/login',
    answer: () => problem(500, 'INTERNAL_ERROR'),
    shows: () => screen.getByText(en.courses.loadFailed),
  },
  {
    name: 'a login after a session end on a page of the cabinet',
    from: '/teacher/students',
    before: 'TEACHER',
    account: 'TEACHER',
    data: 'teacher/students',
    answer: () => Response.json({ items: [], total: 0 }),
    shows: () => screen.getByText(en.students.empty),
    title: en.rail.students,
    lands: '/teacher/students',
  },
  {
    name: 'a login after a session end on a signed-in not-found page',
    from: '/student/nowhere',
    before: 'STUDENT',
    account: 'STUDENT',
    data: 'student/live-session',
    answer: () => new Response(null, { status: 204 }),
    shows: () => screen.getByText(en.notFound.message),
    title: en.notFound.title,
    lands: '/student/nowhere',
  },
  {
    ...coursesPage,
    name: 'a set-password submit by an anonymous person',
    from: '/set-password#token=abc',
  },
  {
    ...coursesPage,
    name: 'a set-password submit by a signed-in person',
    from: '/set-password#token=abc',
    before: 'ADMIN',
  },
  {
    name: 'a login after a session end on /profile',
    from: '/profile',
    before: 'TEACHER',
    account: 'TEACHER',
    data: 'languages',
    answer: () =>
      Response.json([
        { code: 'en', content: false },
        { code: 'de', content: false },
      ]),
    shows: () => screen.getByRole('option', { name: /German|Deutsch/ }),
    title: en.profile.title,
    lands: '/profile',
  },
]

// The app on the browser's own history entry, so a second call is a reload of it.
function openOnHistory(strict = false) {
  const app = (
    <BrowserRouter>
      <Probe />
      <App />
    </BrowserRouter>
  )
  return render(strict ? <StrictMode>{app}</StrictMode> : app)
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), {
    target: { value },
  })
}

async function logIn() {
  await screen.findByLabelText(en.login.email)
  fill(en.login.email, 'anna@example.com')
  fill(en.login.password, 'secret-pass-1')
  fireEvent.click(screen.getByRole('button', { name: en.login.submit }))
}

async function submitNewPassword() {
  await screen.findByLabelText(en.setPassword.password, { exact: true })
  fill(en.setPassword.password, 'secret-pass-123')
  fill(en.setPassword.confirm, 'secret-pass-123')
  fireEvent.click(screen.getByRole('button', { name: en.setPassword.submit }))
}

test("[web-client/R36-S20] Signing in moves focus to the new page's h1", async () => {
  for (const wide of [true, false]) {
    for (const run of signInRuns) {
      const at = `${run.name}, wide=${wide}`
      // given
      fetchMock.mockClear()
      liveRead.sent = run.data === 'student/live-session'
      let session = run.before
      let signedIn = false
      const data = pending()
      const signIn = () => {
        signedIn = true
        session = run.account
        return userResponse(run.account)
      }
      backend(run.account, {
        me: () =>
          session ? userResponse(session) : problem(401, 'UNAUTHENTICATED'),
        'auth/login': signIn,
        'password-links/check': () => new Response(null, { status: 204 }),
        'password-links': signIn,
        'teacher/homework/waiting': () =>
          Response.json({ total: 0, students: [] }),
        [run.data]: () => {
          if (signedIn) return data.promise.then((answer) => answer.clone())
          session = undefined
          return problem(401, 'UNAUTHENTICATED')
        },
      })
      window.history.replaceState(null, '', run.from)
      setWide(wide)
      const view = openOnHistory(run.strict)

      // when
      if (run.from.startsWith('/set-password')) {
        await submitNewPassword()
      } else {
        await logIn()
      }

      // then: focus is on the h1 while the page's data is held
      const title = await heading(run.title)
      await waitFor(() => expect(document.activeElement, at).toBe(title))
      expect(window.location.pathname, at).toBe(run.lands)

      // and after it is answered
      await act(async () => data.finish(run.answer()))
      await waitFor(run.shows)
      expect(document.activeElement, at).toBe(title)

      // and a reload of the entry the sign-in left moves no focus
      view.unmount()
      const reloaded = openOnHistory(run.strict)
      await heading(run.title)
      await waitFor(run.shows)
      expect(document.activeElement, at).toBe(document.body)
      reloaded.unmount()
    }
  }
})

test('[web-client/R36-S20] Signing in from /join leaves no focus for a later page', async () => {
  for (const wide of [true, false]) {
    // given
    let session: string | undefined
    backend('STUDENT', {
      me: () =>
        session ? userResponse(session) : problem(401, 'UNAUTHENTICATED'),
      'auth/login': () => {
        session = 'STUDENT'
        return userResponse(session)
      },
      'join-links/preview': () => Response.json({ teacherName: 'Мария' }),
    })
    window.history.replaceState(null, '', '/join#token=abc')
    setWide(wide)
    const view = openOnHistory()
    fireEvent.click(await screen.findByRole('link', { name: en.join.signIn }))
    await logIn()
    await waitFor(() => expect(window.location.pathname).toBe('/join'))
    await waitForFocus(await heading(en.join.title))

    // when
    act(() => void navigateTo('/admin'))

    // then
    await waitFor(() => expect(window.location.pathname).toBe('/student'))
    await screen.findByRole('navigation', { name: en.rail.label })
    const title = within(screen.getByRole('main')).getByRole('heading', {
      level: 1,
    })
    expect(document.activeElement).not.toBe(title)
    view.unmount()
    sessionStorage.clear()
  }
})

test('[web-client/R36-S21] The menu head shows the Russian name and role on separate lines', async () => {
  await setUiLanguage('ru')
  for (const wide of [false, true]) {
    backend('TEACHER', {}, 'Анна')
    const view = open('/teacher', wide)
    fireEvent.click(
      await screen.findByRole('button', { name: ru.header.profile }),
    )

    const menu = screen.getByRole('menu')
    const labelId = menu.getAttribute('aria-labelledby')!
    const head = document.getElementById(labelId)!
    expect(Array.from(head.children).map((part) => part.textContent)).toEqual([
      'Анна',
      'учитель',
    ])
    view.unmount()
  }
})

test('[web-client/R36-S27] Public and unresolved pages omit signed-in navigation', async () => {
  for (const [path, title] of [
    ['/login', en.login.title],
    ['/set-password', en.setPassword.title],
    ['/missing', en.notFound.title],
  ]) {
    fetchMock.mockResolvedValue(problem(401, 'UNAUTHENTICATED'))
    const view = open(path)
    await heading(title)
    expect(screen.queryByRole('navigation', { name: en.rail.label })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Back:/ })).toBeNull()
    if (path !== '/missing') {
      expect(
        screen.getByRole('combobox', { name: en.uiLanguage.label }),
      ).toBeTruthy()
    }
    view.unmount()
  }

  // the not-found page for a signed-in user is not in this list (R44-S1)
  backend('TEACHER')
  const signedIn = open('/missing')
  await heading(en.notFound.title)
  expect(
    await screen.findByRole('navigation', { name: en.rail.label }),
  ).toBeTruthy()
  // its title bar has no Back button, so the join page is checked by the bar's class
  const titleBar = `.${titleBarStyles.bar}`
  expect(document.querySelector(titleBar)).toBeTruthy()
  signedIn.unmount()

  // the join page, for every visitor at both widths, has only its band
  for (const wide of [false, true]) {
    for (const role of [undefined, 'STUDENT', 'TEACHER', 'ADMIN']) {
      backend(role ?? '', {
        ...(role ? {} : { me: () => problem(401, 'UNAUTHENTICATED') }),
        'join-links/preview': () => Response.json({ teacherName: 'Мария' }),
      })
      window.history.replaceState(null, '', '/join#token=abc')
      const join = open('/join', wide)
      const run = `${role ?? 'anonymous'}, wide: ${wide}`
      // the text of this visitor's view, so the session is resolved
      const view = {
        anonymous: en.join.intro.replace('{{teacher}}', 'Мария'),
        STUDENT: en.join.signedInAs.replace('{{name}}', 'Anna Smith'),
        TEACHER: en.join.staff,
        ADMIN: en.join.staff,
      }[role ?? 'anonymous']!
      expect(await screen.findByText(view), run).toBeTruthy()

      // no rail or tab bar, no title bar, no Profile menu
      expect(
        screen.queryByRole('navigation', { name: en.rail.label }),
        run,
      ).toBeNull()
      expect(document.querySelector(titleBar), run).toBeNull()
      expect(screen.queryByRole('button', { name: /^Back:/ }), run).toBeNull()
      expect(
        screen.queryByRole('button', { name: en.header.profile }),
        run,
      ).toBeNull()
      expect(
        screen
          .getByRole('combobox', { name: en.uiLanguage.label })
          .closest('header'),
        run,
      ).toBe(screen.getByRole('banner'))
      join.unmount()
    }
  }
  window.history.replaceState(null, '', '/')

  fetchMock.mockReturnValue(new Promise(() => undefined))
  const loading = open('/teacher')
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('navigation', { name: en.rail.label })).toBeNull()
  loading.unmount()

  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  open('/teacher')
  expect(await screen.findByText(en.startup.error)).toBeTruthy()
  expect(screen.queryByRole('navigation', { name: en.rail.label })).toBeNull()
})

test('[web-profile/R1-S8] The rail item replaces Back to cabinet at 64rem and wider', async () => {
  for (const [role, target, label, title] of [
    ['STUDENT', '/student', en.rail.home, en.cabinet.student],
    ['ADMIN', '/admin', en.rail.teachers, en.rail.teachers],
  ] as const) {
    // given
    backend(role)
    const view = open('/profile', true)
    const nav = await screen.findByRole('navigation', { name: en.rail.label })

    // then
    expect(screen.queryByRole('banner')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Back:/ })).toBeNull()
    const item = within(nav).getByRole('link', { name: label })
    expect(item.getAttribute('href')).toBe(target)

    // when
    fireEvent.click(item)

    // then
    expect(await heading(title)).toBeTruthy()
    view.unmount()
  }
})

test('[web-auth/R3-S1] At 64rem and wider the Profile menu shows the name, Profile and Log out', async () => {
  // given
  backend('TEACHER')
  open('/teacher', true)

  // when
  await heading(en.rail.courses)
  const menu = await openMenu()

  // then
  const head = document.getElementById(menu.getAttribute('aria-labelledby')!)!
  expect(head.textContent).toContain('Anna Smith')
  expect(
    within(menu).getByRole('menuitem', { name: en.header.profile }),
  ).toBeTruthy()
  expect(
    within(menu).getByRole('menuitem', { name: en.header.logout }),
  ).toBeTruthy()
})

test('[web-auth/R3-S2] At 64rem and wider the Profile menu opens the profile', async () => {
  // given
  backend('ADMIN')
  open('/admin', true)
  await heading(en.rail.teachers)

  // when
  fireEvent.click(await openMenuItem(en.header.profile))

  // then
  expect(await heading(en.profile.title)).toBeTruthy()
})

test('[web-auth/R4-S1] Log out in the Profile menu ends the session', async () => {
  // given
  let loggedOut = false
  backend('STUDENT', {
    me: () =>
      loggedOut ? problem(401, 'UNAUTHENTICATED') : userResponse('STUDENT'),
    'auth/logout': () => {
      loggedOut = true
      return new Response(null, { status: 200 })
    },
  })
  const view = open('/student', true)
  await heading(en.cabinet.student)

  // when
  fireEvent.click(await openMenuItem(en.header.logout))

  // then
  expect(await heading(en.login.title)).toBeTruthy()
  view.unmount()
  open('/student', true)
  expect(await heading(en.login.title)).toBeTruthy()
})

test('[web-auth/R4-S2] Log out with an ended session from the Profile menu', async () => {
  // given
  backend('STUDENT', { 'auth/logout': () => problem(401, 'UNAUTHENTICATED') })
  open('/student', true)
  await heading(en.cabinet.student)

  // when
  fireEvent.click(await openMenuItem(en.header.logout))

  // then
  const title = await heading(en.login.title)
  expect(screen.queryByText(en.login.sessionEnded)).toBeNull()
  expect(screen.queryByText(en.header.logoutError)).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(title))
})

test('[web-auth/R4-S3] Log out that fails for another reason, from the Profile menu', async () => {
  // given
  backend('STUDENT', { 'auth/logout': () => problem(500, 'INTERNAL_ERROR') })
  open('/student', true)
  await heading(en.cabinet.student)

  // when
  fireEvent.click(await openMenuItem(en.header.logout))

  // then
  expect(await screen.findByText(en.header.logoutError)).toBeTruthy()
  expect(screen.getByRole('heading', { name: en.cabinet.student })).toBeTruthy()
})

const deadPath = '/no-such-page'

// No in-app link leads to an unknown path, so the test pushes the dead path through the router.
async function goToDeadPath(title = en.notFound.title) {
  act(() => void navigateTo(deadPath))
  return heading(title)
}

test.each([false, true])(
  '[web-client/R44-S1] A signed-in user sees not found inside the frame (wide=%s)',
  async (wide) => {
    for (const language of ['en', 'ru'] as const) {
      const text = language === 'en' ? en : ru
      await setUiLanguage(language)

      // direct open: the frame, the h1, the message and the link, no select
      backend('TEACHER')
      const direct = open(deadPath, wide)
      const title = await heading(text.notFound.title)
      expect(
        await screen.findByRole('navigation', { name: text.rail.label }),
      ).toBeTruthy()
      const main = screen.getByRole('main')
      expect(within(main).getAllByRole('heading')).toEqual([title])
      expect(within(main).getByText(text.notFound.message)).toBeTruthy()
      expect(
        within(main)
          .getByRole('link', { name: text.notFound.home })
          .getAttribute('href'),
      ).toBe('/')
      expect(screen.queryByRole('combobox')).toBeNull()
      expect(screen.queryByRole('banner')).toBeNull()
      expect(document.activeElement).toBe(document.body)
      direct.unmount()

      // in-app navigation: focus lands on the h1
      backend('TEACHER')
      const inApp = open('/teacher', wide)
      await heading(text.rail.courses)
      const dead = await goToDeadPath(text.notFound.title)
      await waitFor(() => expect(document.activeElement).toBe(dead))
      expect(dead.getAttribute('tabindex')).toBe('-1')
      inApp.unmount()
    }
  },
)

test.each([false, true])(
  '[web-client/R44-S2] A failed Log out shows an alert on the signed-in not-found page (wide=%s)',
  async (wide) => {
    // given
    backend('TEACHER', { 'auth/logout': () => problem(500, 'INTERNAL_ERROR') })
    open(deadPath, wide)
    const title = await heading(en.notFound.title)

    // when
    fireEvent.click(await openMenuItem(en.header.logout))

    // then
    const alert = await within(screen.getByRole('main')).findByRole('alert')
    expect(alert.textContent).toBe(en.header.logoutError)
    expect(
      title.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.getByRole('heading', { name: en.notFound.title })).toBe(title)
  },
)

test.each([false, true])(
  '[web-client/R44-S3] An anonymous user and a failed session check see the bare page (wide=%s)',
  async (wide) => {
    for (const language of ['en', 'ru'] as const) {
      const text = language === 'en' ? en : ru
      await setUiLanguage(language)
      for (const answer of [
        () => Promise.resolve(problem(401, 'UNAUTHENTICATED')),
        () => Promise.reject(new TypeError('Failed to fetch')),
      ]) {
        fetchMock.mockReset()
        fetchMock.mockImplementation(answer)
        const view = open(deadPath, wide)
        await heading(text.notFound.title)
        const main = screen.getByRole('main')
        expect(within(main).getByText(text.notFound.message)).toBeTruthy()
        expect(
          within(main)
            .getByRole('link', { name: text.notFound.home })
            .getAttribute('href'),
        ).toBe('/')
        expect(screen.queryByRole('banner')).toBeNull()
        expect(screen.queryByRole('navigation')).toBeNull()
        expect(screen.queryByRole('combobox')).toBeNull()
        expect(
          screen.queryByRole('link', { name: text.frame.skipToMain }),
        ).toBeNull()
        // only the session check was asked
        expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
          '/api/me',
        ])
        view.unmount()
      }
    }
  },
)

test.each(['en', 'ru'] as const)(
  '[web-client/R44-S4] Not found waits for the session check (%s)',
  async (language) => {
    const text = language === 'en' ? en : ru
    await setUiLanguage(language)

    // given a held current-user request
    const held = pending()
    fetchMock.mockReturnValue(held.promise)
    open(deadPath)

    // then plain loading text and nothing else
    const loading = screen.getByText(text.ui.loading)
    expect(loading.closest('[role="status"], [role="alert"]')).toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByText(text.notFound.message)).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('banner')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(
      screen.queryByRole('link', { name: text.frame.skipToMain }),
    ).toBeNull()

    // when the request returns, the signed-in version replaces it
    held.finish(userResponse('TEACHER'))
    await heading(text.notFound.title)
    expect(
      await screen.findByRole('navigation', { name: text.rail.label }),
    ).toBeTruthy()
    expect(screen.queryByText(text.ui.loading)).toBeNull()
  },
)

test.each([false, true])(
  '[web-client/R44-S5] Log out success or session end leaves the signed-in not-found page (wide=%s)',
  async (wide) => {
    for (const answer of [
      () => new Response(null, { status: 200 }),
      () => problem(401, 'UNAUTHENTICATED'),
    ]) {
      // given a page reached after /teacher, so Back has somewhere to go
      backend('TEACHER', { 'auth/logout': answer })
      const view = open('/teacher', wide)
      await heading(en.rail.courses)
      await goToDeadPath()

      // when
      fireEvent.click(await openMenuItem(en.header.logout))

      // then
      const login = await heading(en.login.title)
      await waitFor(() => expect(document.activeElement).toBe(login))
      expect(
        screen.queryByRole('navigation', { name: en.rail.label }),
      ).toBeNull()
      expect(
        screen.queryByRole('heading', { name: en.notFound.title }),
      ).toBeNull()

      // and the entry of the dead path was replaced: Back does not return to it
      fireEvent.click(screen.getByRole('button', { name: 'test-back' }))
      await waitFor(() =>
        expect(
          screen.queryByRole('heading', { name: en.notFound.title }),
        ).toBeNull(),
      )
      view.unmount()
    }
  },
)

test('[web-client/R44-S5] A session that ends elsewhere leaves the signed-in not-found page without moving focus', async () => {
  // given the dead path reached after /teacher; the session ends through a request that answers 401
  backend('TEACHER')
  open('/teacher')
  await heading(en.rail.courses)
  await goToDeadPath()
  await heading(en.notFound.title)
  // when the unauthorized handler fires (any request of the frame answering 401)
  fetchMock.mockImplementation(() =>
    Promise.resolve(problem(401, 'UNAUTHENTICATED')),
  )
  const { apiRequest } = await import('./api/client')
  await act(async () => {
    await apiRequest('languages').catch(() => undefined)
  })

  // then
  const login = await heading(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(document.activeElement).not.toBe(login)
  expect(screen.queryByRole('heading', { name: en.notFound.title })).toBeNull()

  // and the entry of the dead path was replaced: Back does not return to it
  fireEvent.click(screen.getByRole('button', { name: 'test-back' }))
  await waitFor(() =>
    expect(
      screen.queryByRole('heading', { name: en.notFound.title }),
    ).toBeNull(),
  )
})

test('[web-content-structure/R4-S3] The skip link is the first focusable element and targets main', async () => {
  backend('TEACHER')
  open('/teacher', true)
  await screen.findByRole('heading', { level: 1 })
  const main = screen.getByRole('main')
  const link = screen.getByRole('link', { name: en.frame.skipToMain })
  expect(link.getAttribute('href')).toBe(`#${main.id}`)
  expect(main.getAttribute('tabindex')).toBe('-1')
  const rail = screen.getByRole('navigation', { name: en.rail.label })
  const following = Node.DOCUMENT_POSITION_FOLLOWING
  expect(link.compareDocumentPosition(rail) & following).toBeTruthy()
  expect(link.compareDocumentPosition(main) & following).toBeTruthy()
  fireEvent.click(link)
  expect(document.activeElement).toBe(main)
  await act(() => setUiLanguage('ru'))
  expect(screen.getByRole('link', { name: ru.frame.skipToMain })).toBeTruthy()
})

// A backend with 60 teachers that answers every page with 20 rows.
function sixtyTeachers() {
  return backend('ADMIN', {
    'admin/teachers': () =>
      Response.json({
        items: Array.from({ length: 20 }, (_, index) => ({
          id: String(100 + index),
          name: `Person ${index + 1}`,
          email: `person${index + 1}@example.com`,
          role: 'TEACHER',
          timeZone: 'UTC',
          active: true,
          hasPassword: true,
        })),
        total: 60,
      }),
  })
}

const pagerNext = async () =>
  within(
    (
      await screen.findAllByRole('navigation', {
        name: en.adminTeachers.pager.label,
      })
    )[0],
  ).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.pager.next,
  })

test.each([true, false])(
  '[web-client/R36-S9] A query-only change by a page control, and Back or Forward between such states, does not move focus (wide=%s)',
  async (wide) => {
    // given an admin on /admin with the pager's Next focused
    sixtyTeachers()
    open('/admin', wide)
    const title = await heading(en.rail.teachers)
    const next = await pagerNext()
    next.focus()

    // when Next is pressed
    fireEvent.click(next)

    // then the h1 does not take focus and the button keeps it
    await screen.findAllByText('Page 2 of 3', { exact: false })
    expect(document.activeElement).not.toBe(title)
    expect(document.activeElement).toBe(await pagerNext())

    // when Back, then Forward
    fireEvent.click(screen.getByRole('button', { name: 'test-back' }))
    await screen.findAllByText('Page 1 of 3', { exact: false })
    expect(document.activeElement).not.toBe(title)
    fireEvent.click(screen.getByRole('button', { name: 'test-forward' }))
    await screen.findAllByText('Page 2 of 3', { exact: false })

    // then still no h1 focus
    expect(document.activeElement).not.toBe(title)
  },
)

test('[web-client/R36-S28] A link to the same path with a different query focuses the h1', async () => {
  // given an admin on /admin?page=3 reached by the pager, with focus on Next
  sixtyTeachers()
  open('/admin', true)
  const title = await heading(en.rail.teachers)
  let next = await pagerNext()
  next.focus()
  fireEvent.click(next)
  await screen.findAllByText('Page 2 of 3', { exact: false })
  next = await pagerNext()
  fireEvent.click(next)
  await screen.findAllByText('Page 3 of 3', { exact: false })
  expect(document.activeElement).not.toBe(title)

  // when the rail link "Teachers" opens /admin
  fireEvent.click(
    within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
      'link',
      { name: en.rail.teachers },
    ),
  )

  // then the h1 is focused and page 1 shows
  await screen.findAllByText('Page 1 of 3', { exact: false })
  await waitForFocus(() => title)

  // and a pager press from there leaves focus on the pager button
  next = await pagerNext()
  next.focus()
  fireEvent.click(next)
  await screen.findAllByText('Page 2 of 3', { exact: false })
  await waitForFocus(await pagerNext())
})

test('[web-client/R36-S9] A path change, Back to another path and a replace follow the old rule', async () => {
  // given an admin on /admin?page=2 (a replace-free entry) and then /profile
  sixtyTeachers()
  open('/admin?page=2', true)
  const title = await heading(en.rail.teachers)
  await screen.findAllByText('Page 2 of 3', { exact: false })
  expect(document.activeElement).not.toBe(title)

  // when the Profile page is opened and the person goes Back
  fireEvent.click(await openMenuItem(en.header.profile))
  expect(document.activeElement).toBe(await heading(en.profile.title))
  fireEvent.click(screen.getByRole('button', { name: 'test-back' }))

  // then the path changed, so /admin's h1 is focused
  expect(document.activeElement).toBe(await heading(en.rail.teachers))
})

function logoutItem(name: string) {
  return within(screen.getByRole('menu')).getByRole('menuitem', { name })
}

// Holds the Log out request; every other route of `backend` answers as usual.
function heldLogout(role = 'TEACHER', routes: Record<string, Handler> = {}) {
  const held = pending()
  backend(role, { ...routes, 'auth/logout': () => held.promise })
  return {
    fail: () =>
      act(async () => {
        held.finish(problem(500, 'INTERNAL_ERROR'))
      }),
    succeed: () =>
      act(async () => {
        held.finish(new Response(null, { status: 204 }))
      }),
  }
}

test.each([
  [false, 'en'],
  [true, 'en'],
  [false, 'ru'],
  [true, 'ru'],
] as const)(
  '[web-client/R36-S30] A Log out in progress is shown busy and is not sent twice (wide=%s, %s)',
  async (wide, language) => {
    // given: the Log out request is held
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    const busyName = copy.header.loggingOut
    const logout = heldLogout()
    open('/teacher', wide)
    await screen.findByRole('heading', { name: copy.rail.courses })
    const openProfile = () =>
      fireEvent.click(screen.getByRole('button', { name: copy.header.profile }))

    // when Log out is pressed twice in one tick
    openProfile()
    const first = logoutItem(copy.header.logout)
    act(() => {
      first.click()
      first.click()
    })

    // then one request is sent
    expect(calls('auth/logout')).toHaveLength(1)

    // when the menu is reopened
    openProfile()
    const busy = logoutItem(busyName)

    // then the item is busy, not natively disabled, and in the arrow key order
    expect(busy.textContent).toBe(busyName)
    expect(busy.getAttribute('aria-disabled')).toBe('true')
    expect(busy.getAttribute('aria-busy')).toBe('true')
    expect((busy as HTMLButtonElement).disabled).toBe(false)
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'End' })
    expect(document.activeElement).toBe(busy)

    // and a press sends nothing and keeps the menu open
    fireEvent.click(busy)
    expect(calls('auth/logout')).toHaveLength(1)
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(document.activeElement).toBe(busy)
    expect(screen.queryByRole('dialog')).toBeNull()

    // and Escape, Tab and an outside press close the menu
    for (const close of [
      () => fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' }),
      () => fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' }),
      () => fireEvent.pointerDown(document.body),
    ]) {
      close()
      expect(screen.queryByRole('menu')).toBeNull()
      openProfile()
    }

    // and the other items work
    const other = language === 'en' ? 'Русский' : 'English'
    const otherCopy = language === 'en' ? ru : en
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('menu')).getByRole('menuitemradio', {
          name: other,
        }),
      )
    })
    await screen.findByRole('heading', { name: otherCopy.rail.courses })
    await act(() => setUiLanguage(language))

    // and after the viewport crossed 64rem the new menu's item is still busy
    act(() => setWide(!wide))
    openProfile()
    const after = logoutItem(busyName)
    expect(after.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(after)
    expect(calls('auth/logout')).toHaveLength(1)

    // when the request fails with the menu open
    act(() => after.focus())
    await logout.fail()

    // then the item is idle again in the open menu, with focus, and the banner shows
    const idle = logoutItem(copy.header.logout)
    expect(idle).toBe(after)
    expect(idle.hasAttribute('aria-disabled')).toBe(false)
    expect(idle.hasAttribute('aria-busy')).toBe(false)
    expect(document.activeElement).toBe(idle)
    expect(screen.getByRole('alert').textContent).toBe(copy.header.logoutError)

    // and the next press sends a new request
    fireEvent.click(idle)
    expect(calls('auth/logout')).toHaveLength(2)
  },
)

const outsideTheFrame = [
  ['/join', en.join.title],
  ['/set-password', en.setPassword.title],
] as const

test.each(
  outsideTheFrame.flatMap(([path, title]) => [
    [path, title, false] as const,
    [path, title, true] as const,
  ]),
)(
  '[web-client/R36-S30] A held Log out is still busy after leaving the frame and returning (%s "%s", wide=%s)',
  async (path, title, wide) => {
    // given: the request is held and the teacher left for a page outside the frame
    const logout = heldLogout()
    open('/teacher', wide)
    await heading(en.rail.courses)
    fireEvent.click(await openMenuItem(en.header.logout))
    act(() => navigateTo(path))
    await heading(title)
    expect(screen.queryByRole('button', { name: en.header.profile })).toBeNull()

    // when they return and press the item
    act(() => navigateTo(-1))
    await heading(en.rail.courses)
    await openMenu()
    const busy = logoutItem(en.header.loggingOut)
    fireEvent.click(busy)

    // then it is busy and no second request is sent
    expect(busy.getAttribute('aria-busy')).toBe('true')
    expect(calls('auth/logout')).toHaveLength(1)

    // when the request fails, with another language active by now
    await act(() => setUiLanguage('ru'))
    await logout.fail()

    // then the banner is on the open view, in that language, and the item is idle
    expect(screen.getByRole('alert').textContent).toBe(ru.header.logoutError)
    expect(
      logoutItem(ru.header.logout).hasAttribute('aria-disabled'),
    ).toBeFalsy()
  },
)

test.each(outsideTheFrame)(
  '[web-client/R36-S30] A Log out that failed outside the frame leaves the item idle and no banner (%s)',
  async (path, title) => {
    // given: the request is held and the teacher left the frame
    const logout = heldLogout()
    open('/teacher', true)
    await heading(en.rail.courses)
    fireEvent.click(await openMenuItem(en.header.logout))
    act(() => navigateTo(path))
    await heading(title)

    // when it fails there and the teacher returns
    await logout.fail()
    act(() => navigateTo(-1))
    await heading(en.rail.courses)
    await openMenu()

    // then
    expect(screen.queryByRole('alert')).toBeNull()
    const item = logoutItem(en.header.logout)
    expect(item.hasAttribute('aria-disabled')).toBe(false)
    expect(item.hasAttribute('aria-busy')).toBe(false)
    fireEvent.click(item)
    expect(calls('auth/logout')).toHaveLength(2)
  },
)

// The routes of the lesson preview and of one student's results.
const teacherPages: Record<string, Handler> = {
  'teacher/courses/c1': () =>
    Response.json({
      id: 'c1',
      title: 'English B1',
      instructionLanguage: 'en',
      targetLanguage: null,
    }),
  'teacher/courses/c1/lessons': () =>
    Response.json([{ id: 'l1', title: 'Greetings', position: 1 }]),
  'teacher/courses/c1/lessons/l1/parts': () => Response.json([]),
  'teacher/courses/c1/students/s1/lessons/l1/answers': () => Response.json([]),
  'teacher/courses/c1/students/s1/answers/unchecked': () => Response.json([]),
}
const newBannerPages = [
  ['/teacher/courses/c1/lessons/l1/preview', 'Greetings'],
  [
    '/teacher/courses/c1/students/s1/lessons/l1',
    en.lessonResults.titleFallback,
  ],
] as const

test.each([false, true])(
  '[web-client/R36-S11] A failed Log out shows an error on lesson preview and student results (wide=%s)',
  async (wide) => {
    for (const [path, title] of newBannerPages) {
      // given
      backend('TEACHER', {
        ...teacherPages,
        'auth/logout': () => Promise.reject(new TypeError('Failed to fetch')),
      })
      const view = open(path, wide)
      await heading(title)
      const trigger = await profileButton()

      // when
      fireEvent.click(await openMenuItem(en.header.logout))

      // then
      const main = screen.getByRole('main')
      const alert = await within(main).findByRole('alert')
      expect(alert.textContent).toBe(en.header.logoutError)
      const h1 = within(main).getByRole('heading', { level: 1, name: title })
      expect(
        h1.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(screen.queryByRole('menu')).toBeNull()
      expect(document.activeElement).toBe(trigger)

      // and a second attempt hides it first; success shows the login page
      const logout = heldLogout('TEACHER', teacherPages)
      fireEvent.click(await openMenuItem(en.header.logout))
      expect(within(main).queryByRole('alert')).toBeNull()
      await logout.succeed()
      expect(await heading(en.login.title)).toBeTruthy()
      view.unmount()
    }
  },
)

test.each([false, true])(
  '[web-client/R36-S31] A Log out failure after the view changed is shown where the user is (wide=%s)',
  async (wide) => {
    const moves = [
      ['/profile', en.profile.title],
      ...newBannerPages,
      ['layout', en.rail.courses],
    ] as const
    for (const [to, title] of moves) {
      // given: the request is held
      const logout = heldLogout('TEACHER', teacherPages)
      const view = open('/teacher', wide)
      await heading(en.rail.courses)
      fireEvent.click(await openMenuItem(en.header.logout))

      // when the teacher moves on, or the viewport crosses 64rem, and then it fails
      if (to === 'layout') act(() => setWide(!wide))
      else act(() => navigateTo(to))
      await heading(title)
      const h1 = screen.getByRole('heading', { level: 1 })
      const focused = document.activeElement
      await logout.fail()

      // then the banner is under the h1 of the page now open, and focus stays
      const main = screen.getByRole('main')
      const alert = within(main).getByRole('alert')
      expect(alert.textContent, to).toBe(en.header.logoutError)
      expect(
        h1.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
        to,
      ).toBeTruthy()
      expect(document.activeElement, to).toBe(focused)
      view.unmount()
    }
  },
)

test.each([false, true])(
  '[web-client/R36-S32] A query change and Back or Forward keep the failure banner (held=%s)',
  async (held) => {
    // given: the banner on the teacher list, or the request still held
    const teachers = () =>
      Response.json({
        items: [
          {
            id: '10',
            name: 'Anna',
            email: 'a@example.com',
            timeZone: 'UTC',
            active: true,
            hasPassword: true,
          },
        ],
        total: 60,
      })
    const logout = heldLogout('ADMIN', { 'admin/teachers': teachers })
    open('/admin', true)
    const title = await heading(en.rail.teachers)
    const next = () =>
      screen.getAllByRole('button', { name: en.adminTeachers.pager.next })[0]
    await waitFor(() => expect(next()).toBeTruthy())
    fireEvent.click(await openMenuItem(en.header.logout))
    if (!held) await logout.fail()

    // when a pager press changes only the query, then Back and Forward
    const steps = [
      next(),
      screen.getByText('test-back'),
      screen.getByText('test-forward'),
    ]
    for (const [index, control] of steps.entries()) {
      await act(async () => {
        fireEvent.click(control)
      })
      if (held && index === 0) await logout.fail()

      // then the banner is there, under the same h1
      const alert = screen.getByRole('alert')
      expect(alert.textContent, `${index}`).toBe(en.header.logoutError)
      expect(screen.getByRole('heading', { level: 1 })).toBe(title)
      expect(
        title.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
    expect(calls('admin/teachers').length).toBeGreaterThan(1)
  },
)

test.each([false, true])(
  '[web-client/R36-S33] The Log out banner uses the language active when the request failed (wide=%s)',
  async (wide) => {
    // given: the request is held in English
    const logout = heldLogout()
    open('/teacher', wide)
    await heading(en.rail.courses)
    fireEvent.click(await openMenuItem(en.header.logout))

    // when Russian is chosen and then the request fails
    fireEvent.click(await profileButton())
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('menu')).getByRole('menuitemradio', {
          name: 'Русский',
        }),
      )
    })
    await heading(ru.rail.courses)
    await logout.fail()

    // then the banner is Russian, and a later choice leaves it
    expect(screen.getByRole('alert').textContent).toBe(ru.header.logoutError)
    await act(() => setUiLanguage('en'))
    await heading(en.rail.courses)
    expect(screen.getByRole('alert').textContent).toBe(ru.header.logoutError)
  },
)
