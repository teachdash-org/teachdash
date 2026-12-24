import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter, useLocation } from 'react-router'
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

const courseList = [
  {
    id: '11',
    title: 'Basic English',
    instructionLanguage: 'en',
    targetLanguage: null,
  },
  {
    id: '12',
    title: 'Russian for beginners',
    instructionLanguage: 'ru',
    targetLanguage: 'ru',
  },
  {
    id: '13',
    title: 'Advanced Chess',
    instructionLanguage: 'en',
    targetLanguage: null,
  },
]
const three = () => Response.json(courseList)
const none = () => Response.json([])
const failing = () => problem(500, 'INTERNAL_ERROR')

// Answers each API path; anything else is a 401 problem.
function backend(
  courses: Handler,
  routes: Record<string, Handler> = {},
  role = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': courses,
    // the course page's progress request; nothing to show
    'student/courses/11/progress': () =>
      Response.json({
        lessons: [],
        total: {
          answerable: 0,
          correct: 0,
          wrong: 0,
          unchecked: 0,
          unanswered: 0,
        },
      }),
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

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname}</p>
}

function open(
  entry: string | { pathname: string; state: unknown } = '/student',
  wide = true,
) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <Where />
    </MemoryRouter>,
  )
}

const heading = (name: string) => screen.findByRole('heading', { name })
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement

test('[web-student-content/R1-S1] The student courses are listed as links', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(three)

    // when
    const view = open()

    // then
    await heading(copy.cabinet.student)
    const list = await screen.findByRole('list', {
      name: copy.studentCourses.listLabel,
    })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual(
      courseList.map((course) => course.title),
    )
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/student/courses/11',
      '/student/courses/12',
      '/student/courses/13',
    ])
    for (const [index, link] of links.entries()) {
      expect(link.getAttribute('aria-label')).toBeNull()
      expect(link.textContent).toBe(courseList[index].title)
      expect(link.querySelector('svg, img')).toBeNull()
    }
    expect(within(list).queryByRole('button')).toBeNull()
    expect(calls('student/courses')).toHaveLength(1)
    const nav = screen.getByRole('navigation', { name: copy.rail.label })
    const current = within(nav)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual([copy.rail.home])
    view.unmount()
    fetchMock.mockReset()
  }

  // and the link rule: accent colour, weight 600, the underline offset
  const css = readFileSync(
    join(import.meta.dirname, '../ui/ShortLinkList.module.css'),
    'utf8',
  )
  const link = /\n\.link \{([^}]*)\}/.exec(css)![1]
  expect(link).toContain('color: var(--color-accent);')
  expect(link).toContain('font-weight: var(--weight-strong);')
  expect(css).toContain('text-underline-offset: var(--underline-offset);')
})

test('[web-student-content/R1-S2] A course link opens the lesson list', async () => {
  // given
  backend(three)
  open()
  const link = await screen.findByRole('link', {
    name: 'Russian for beginners',
  })

  // when the link is pressed with Cmd, Ctrl or the middle button
  for (const options of [{ metaKey: true }, { ctrlKey: true }, { button: 1 }]) {
    const notPrevented = fireEvent.click(link, options)
    // then the router does not take it over
    expect(notPrevented).toBe(true)
  }
  expect(screen.getByTestId('where').textContent).toBe('/student')

  // when it is pressed plainly
  const prevented = !fireEvent.click(link)

  // then the router navigates without a page load
  expect(prevented).toBe(true)
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe('/student/courses/12'),
  )
})

test('[web-student-content/R1-S3] The courses are loading', async () => {
  // given
  const held = pending()
  backend(() => held.promise)

  // when
  open()

  // then
  await heading(en.cabinet.student)
  expect(await screen.findByText(en.ui.loading)).toBeTruthy()
  expect(
    screen.queryByRole('list', { name: en.studentCourses.listLabel }),
  ).toBeNull()
  expect(screen.queryByText(en.studentCourses.empty)).toBeNull()
  held.finish(none())
  expect(await screen.findByText(en.studentCourses.empty)).toBeTruthy()
  expect(screen.queryByText(en.ui.loading)).toBeNull()
})

test('[web-student-content/R1-S4] A student with no courses sees a generic text', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(none)

    // when
    const view = open()

    // then
    const text = await screen.findByText(copy.studentCourses.empty)
    expect(text.tagName).toBe('P')
    const main = screen.getByRole('main')
    expect(within(main).queryByRole('list')).toBeNull()
    expect(within(main).queryByRole('button')).toBeNull()
    expect(within(main).queryByRole('link')).toBeNull()
    view.unmount()
  }
  expect(ru.studentCourses.empty).toBe(
    'Вам пока не назначены курсы. Курсы назначает учитель.',
  )
})

test('[web-student-content/R1-S5] The courses fail to load and Try again works', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given a failed first load
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(failing)
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.studentCourses.loadFailed)
    expect(
      screen.queryByRole('list', { name: copy.studentCourses.listLabel }),
    ).toBeNull()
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
    expect(button().disabled).toBe(false)
    expect(document.activeElement).toBe(button())
    const sent = calls('student/courses').length
    fireEvent.click(button())
    expect(calls('student/courses')).toHaveLength(sent)
    expect(document.activeElement).toBe(button())

    // when the retry fails
    held.finish(failing())

    // then the alert and the button stay and focus is on the button
    await waitFor(() =>
      expect(button().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(document.activeElement).toBe(button())

    // when the next retry works
    held = pending()
    backend(() => held.promise)
    fireEvent.click(button())
    held.finish(three())

    // then the list is shown and the h1 has focus
    await screen.findByRole('link', { name: 'Basic English' })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.cabinet.student }),
    )
    view.unmount()
  }

  // a successful retry with no course also focuses the h1
  await setUiLanguage('en')
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(none)
  fireEvent.click(tryAgain())
  await screen.findByText(en.studentCourses.empty)
  await waitForFocus(() =>
    screen.getByRole('heading', { name: en.cabinet.student }),
  )
})

test('[web-student-content/R1-S6] A response that is not a list is a load error', async () => {
  for (const body of [{ items: [] }, null, 'x']) {
    backend(() => Response.json(body))
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(en.studentCourses.loadFailed)
    expect(tryAgain()).toBeTruthy()
    expect(screen.queryByText(en.studentCourses.empty)).toBeNull()
    expect(
      screen.queryByRole('list', { name: en.studentCourses.listLabel }),
    ).toBeNull()
    view.unmount()
  }
})

test('[web-student-content/R1-S6] A list with a malformed course is a load error', async () => {
  // given two well-formed courses and one without a title
  backend(() => Response.json([courseList[0], { id: '12' }, courseList[2]]))

  // when
  open()

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentCourses.loadFailed)
  expect(tryAgain()).toBeTruthy()
  expect(screen.queryByText(courseList[0].title)).toBeNull()
  expect(screen.queryByText(en.studentCourses.empty)).toBeNull()
  expect(
    screen.queryByRole('list', { name: en.studentCourses.listLabel }),
  ).toBeNull()
})

test('[web-student-content/R1-S7] The join status stays above the list', async () => {
  // given a student who has just joined, with two courses
  backend(() => Response.json(courseList.slice(0, 2)))

  // when
  open({ pathname: '/student', state: { joined: 'Tina Teacher' } })

  // then the h1 has focus, the status is under it and the list below the status
  const title = await heading(en.cabinet.student)
  const status = await screen.findByText(
    en.join.joined.replace('{{teacher}}', 'Tina Teacher'),
  )
  const list = await screen.findByRole('list', {
    name: en.studentCourses.listLabel,
  })
  await waitFor(() => expect(document.activeElement).toBe(title))
  expect(
    title.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    status.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('[web-student-content/R1-S9] Only a student reaches the list, and a session end is handled', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
  ] as const) {
    backend(three, {}, role)
    const view = open()
    await heading(landing)
    expect(calls('student/courses')).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // a signed-out visitor goes to the login page
  backend(three, { me: () => problem(401, 'UNAUTHENTICATED') })
  const visitor = open()
  await heading(en.login.title)
  expect(calls('student/courses')).toHaveLength(0)
  visitor.unmount()

  // the student's 401 on Try again shows the login page and its message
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

test("[web-client/R49-S4] The course link of the student's home writes the user id, and the course page is named by that state", async () => {
  // given the home of a signed-in student, the course page's lessons held
  const held = { 'student/courses/11/lessons': () => pending().promise }
  const probe: { state?: unknown } = {}
  function StateProbe() {
    const { pathname, state } = useLocation()
    useLayoutEffect(() => {
      if (pathname !== '/student') probe.state = state
    })
    return null
  }
  backend(three, held)
  setWide(true)
  render(
    <MemoryRouter initialEntries={['/student']}>
      <App />
      <StateProbe />
    </MemoryRouter>,
  )

  // when the course link is activated
  fireEvent.click(await screen.findByRole('link', { name: 'Basic English' }))

  // then the state carries the title and the user id, and the page shows it at once, with no
  // courses request of its own
  await heading('Basic English')
  expect(probe.state).toEqual({ title: 'Basic English', userId: '1' })
  expect(calls('student/courses')).toHaveLength(1)
  cleanup()

  // and so on two remounts of the written state, as after a reload
  for (let run = 0; run < 2; run++) {
    fetchMock.mockReset()
    backend(three, held)
    const view = open({ pathname: '/student/courses/11', state: probe.state })
    await heading('Basic English')
    await screen.findByText(en.ui.loading)
    expect(calls('student/courses')).toHaveLength(0)
    view.unmount()
  }
})

test.each([
  ['success', three],
  ['failure', failing],
] as const)(
  '[web-student-content/R1-S10] A retry of the courses leaves focus where the student moved it (%s)',
  async (outcome, answer) => {
    // given a failed load and a held retry
    backend(failing)
    open()
    await screen.findByRole('alert')
    const held = pending()
    backend(() => held.promise)

    // when the student moves to "Teachers" before the answer
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    const link = within(
      screen.getByRole('navigation', { name: en.rail.label }),
    ).getByRole('link', { name: en.rail.teachers })
    link.focus()
    held.finish(answer())

    // then focus stays there and the answer is shown
    if (outcome === 'success') {
      await screen.findByRole('list', { name: en.studentCourses.listLabel })
    } else {
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toBe(
        en.studentCourses.loadFailed,
      )
    }
    expect(document.activeElement).toBe(link)
  },
)
