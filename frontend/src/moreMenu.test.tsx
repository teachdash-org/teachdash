import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { setUiLanguage } from './i18n'
import en from './i18n/en.json'
import { setWide } from './test-viewport'
import type { RoleItem } from './ui/Rail'

// The app gets the real `Rail` with the links set here, or with the role's own when none are
// set: the stand-in links do not move when a role's list does. `unsaved` turns the stand-in course
// page into a page with unsaved changes.
const app = vi.hoisted(() => ({
  links: undefined as RoleItem[] | undefined,
  unsaved: false,
}))

vi.mock('./ui/Rail', async (importActual) => {
  const actual = await importActual<typeof import('./ui/Rail')>()
  return {
    ...actual,
    Rail: (props: Parameters<typeof actual.Rail>[0]) => (
      <actual.Rail {...props} links={app.links} />
    ),
  }
})

// The nested route of the hidden "Home" link. It asks about unsaved changes with the real
// dialog, and leaves once that has closed, as the lesson page does.
vi.mock('./pages/StudentCoursePage', async () => {
  const { useEffect, useRef, useState } = await import('react')
  const { DiscardChangesDialog } = await import('./ui/DiscardChangesDialog')
  const { useLeaveGuardRegistration } = await import('./ui/LeaveGuard')
  return {
    StudentCoursePage: function StandInCoursePage() {
      const [asked, setAsked] = useState<{
        proceed: () => void
        opener: HTMLElement | null
      }>()
      const confirmed = useRef<() => void>(undefined)
      useLeaveGuardRegistration(app.unsaved, (proceed, opener) =>
        setAsked({ proceed, opener }),
      )
      useEffect(() => {
        const proceed = confirmed.current
        if (asked || !proceed) return
        confirmed.current = undefined
        proceed()
      })
      return (
        <>
          <h1 tabIndex={-1}>Course</h1>
          {asked && (
            <DiscardChangesDialog
              opener={asked.opener}
              onCancel={() => setAsked(undefined)}
              onConfirm={() => {
                confirmed.current = asked.proceed
                setAsked(undefined)
              }}
            />
          )}
        </>
      )
    },
  }
})

// jsdom has no layout: the menu's placement would close it at once. Placement is checked in
// the browser (e2e).
vi.mock('./ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('./ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const link = (
  to: string,
  label: string,
  current: RoleItem['current'] = [{ path: to, end: false }],
): RoleItem => ({ to, icon: 'book', label, current })

// Five links; the third, fourth and fifth are under "More", and the third is a real route.
const five = [
  link('/student/teachers', 'rail.teachers'),
  link('/one', 'rail.courses'),
  link('/student', 'rail.home', [
    { path: '/student', end: true },
    { path: '/student/courses', end: false },
  ]),
  link('/four', 'rail.students'),
  link('/five', 'header.logout'),
]
const fiveLabels = [
  en.rail.teachers,
  en.rail.courses,
  en.rail.home,
  en.rail.students,
  en.header.logout,
]

const fetchMock = vi.fn()

function backend(role: string) {
  const routes: Record<string, () => Response> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Anna Smith',
        email: 'a@example.com',
        role,
        timeZone: 'UTC',
        nativeLanguage: role === 'ADMIN' ? undefined : 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'admin/teachers': () => Response.json({ items: [], total: 0 }),
    'teacher/courses': () => Response.json({ items: [], total: 0 }),
    'student/courses': () => Response.json([]),
    'student/teachers': () => Response.json([]),
    'teacher/live-sessions/current': () => new Response(null, { status: 204 }),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = routes[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : new Response(null, { status: 401 }),
    )
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  app.links = undefined
  app.unsaved = false
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

function Path() {
  return <output data-testid="path">{useLocation().pathname}</output>
}

function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Path />
    </MemoryRouter>,
  )
}

const path = () => screen.getByTestId('path').textContent
const heading = (name: string) => screen.findByRole('heading', { name })
const nav = () => screen.getByRole('navigation', { name: en.rail.label })
const more = () => screen.getByRole('button', { name: en.rail.more })
const profile = () =>
  within(nav()).getByRole('button', { name: en.header.profile })

async function openMore() {
  fireEvent.click(await screen.findByRole('button', { name: en.rail.more }))
  return screen.getByRole('menu')
}

async function chooseInMore(name: string) {
  const menu = await openMore()
  return within(menu).getByRole('menuitem', { name })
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

const meCalls = () =>
  fetchMock.mock.calls.filter((call) => call[0] === '/api/me')

test('[web-client/R48-S3] A link in the menu is opened in the app, by click, Enter or Space', async () => {
  // jsdom turns no Enter press into a click: the menu has to leave the key to the browser,
  // and the browser's click is then sent.
  const choose = {
    click: (item: HTMLElement) => fireEvent.click(item),
    Enter: (item: HTMLElement) => {
      expect(fireEvent.keyDown(item, { key: 'Enter' })).toBe(true)
      fireEvent.click(item, { detail: 0 })
    },
    Space: (item: HTMLElement) => fireEvent.keyDown(item, { key: ' ' }),
  }
  for (const [how, act] of Object.entries(choose)) {
    // given the open "More" menu on a page that is not the chosen link's
    app.links = five
    backend('STUDENT')
    const view = open('/student/teachers')
    await heading(en.rail.teachers)
    const item = await chooseInMore(en.rail.home)
    const clicks = watchClicks()
    const before = meCalls().length

    // when the link is chosen
    act(item)

    // then its page is shown with no reload, the menu is closed and focus is on its h1
    expect(document.activeElement, how).toBe(await heading(en.cabinet.student))
    expect(path()).toBe('/student')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(clicks.defaultPrevented).toEqual([true])
    expect(meCalls()).toHaveLength(before)
    clicks.stop()
    view.unmount()
  }

  // and a click with Cmd, Ctrl or the middle button is left to the browser
  app.links = five
  backend('STUDENT')
  open('/student/teachers')
  const title = await heading(en.rail.teachers)
  const clicks = watchClicks()
  for (const init of [{ metaKey: true }, { ctrlKey: true }, { button: 1 }]) {
    fireEvent.click(await chooseInMore(en.rail.home), init)
  }
  expect(clicks.defaultPrevented).toEqual([false, false, false])
  expect(path()).toBe('/student/teachers')
  expect(title.isConnected).toBe(true)
  clicks.stop()
})

test('[web-client/R48-S4] Choosing the link that is already current shows its page and focuses the h1', async () => {
  for (const from of ['/student', '/student/courses/c1']) {
    // given the "More" menu open on the link's page or on a nested route of it
    app.links = five
    backend('STUDENT')
    const view = open(from)
    await heading(from === '/student' ? en.cabinet.student : 'Course')
    const item = await chooseInMore(en.rail.home)
    expect(item.getAttribute('aria-current')).toBe('page')
    const clicks = watchClicks()
    const before = meCalls().length

    // when that link is chosen
    fireEvent.click(item)

    // then the link's own page is shown with no reload, with focus on its h1
    expect(document.activeElement, from).toBe(await heading(en.cabinet.student))
    expect(path()).toBe('/student')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(clicks.defaultPrevented).toEqual([true])
    expect(meCalls()).toHaveLength(before)
    clicks.stop()
    view.unmount()
  }
})

test('[web-client/R48-S5] Discard changes opens the link’s page with focus on its h1', async () => {
  // given a page with unsaved changes and the "More" menu open
  app.links = five
  app.unsaved = true
  backend('STUDENT')
  open('/student/courses/c1')
  await heading('Course')

  // when a link is chosen
  fireEvent.click(await chooseInMore(en.rail.home))

  // then "Discard changes?" opens and the address does not change
  const dialog = screen.getByRole('dialog', { name: en.items.discard.title })
  expect(path()).toBe('/student/courses/c1')

  // when "Discard changes" is pressed
  fireEvent.click(
    within(dialog).getByRole('button', { name: en.items.discard.confirm }),
  )

  // then the link's page is shown with focus on its h1
  expect(document.activeElement).toBe(await heading(en.cabinet.student))
  expect(path()).toBe('/student')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-client/R48-S9] Crossing 64rem closes the More menu and keeps focus on Profile', async () => {
  for (const from of ['button', 'menu'] as const) {
    // given five links below 64rem, with focus on "More" or on a link in its menu
    app.links = five
    backend('STUDENT')
    const view = open('/student/teachers')
    await heading(en.rail.teachers)
    if (from === 'menu') await openMore()
    else more().focus()
    const focused =
      from === 'menu'
        ? screen.getByRole('menuitem', { name: en.rail.home })
        : more()
    expect(document.activeElement).toBe(focused)

    // when the viewport reaches 64rem
    act(() => setWide(true))

    // then the menu is closed and the rail shows every link and no "More"
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.queryByRole('button', { name: en.rail.more })).toBeNull()
    expect(
      within(nav())
        .getAllByRole('link')
        .map((item) => item.textContent),
    ).toEqual(fiveLabels)

    // and focus is on the rail's Profile button, not on <body>
    expect(nav().parentElement?.dataset.frameLayout).toBe('rail')
    expect(document.activeElement, from).toBe(profile())

    // and going back below 64rem shows "More" with its menu closed
    act(() => setWide(false))
    expect(more().getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('menu')).toBeNull()
    view.unmount()
    setWide(false)
  }
})

test("[web-client/R47-S4] Only the student's role list shows More", async () => {
  for (const [role, landing, title, links] of [
    ['ADMIN', '/admin', en.rail.teachers, [en.rail.teachers]],
    [
      'TEACHER',
      '/teacher',
      en.rail.courses,
      [en.rail.courses, en.rail.students],
    ],
    [
      'STUDENT',
      '/student',
      en.cabinet.student,
      [en.rail.home, en.rail.homework, en.rail.more],
    ],
  ] as const) {
    // given a narrow page with the role's own links
    backend(role)

    // when the landing page is rendered
    const view = open(landing)
    await heading(title)

    // then the bar shows every link and then Profile, one column each, and no "More";
    // the student's four links show the first two and "More"
    expect(nav().dataset.frameLayout).toBe('tabs')
    expect(
      Array.from(
        nav().querySelectorAll(':scope > a, :scope > button'),
        (item) => item.textContent,
      ),
    ).toEqual([...links, en.header.profile])
    expect(nav().dataset.columns).toBe(String(links.length + 1))
    if (role === 'STUDENT') {
      fireEvent.click(screen.getByRole('button', { name: en.rail.more }))
      expect(
        within(screen.getByRole('menu'))
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual([en.rail.teachers, en.rail.dictionary])
    } else {
      expect(screen.queryByRole('button', { name: en.rail.more })).toBeNull()
    }
    view.unmount()
  }
})
