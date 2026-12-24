import {
  act,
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

const lessonList = [
  { id: '1', title: 'Greetings', open: true },
  { id: '2', title: 'Numbers', open: false },
  { id: '3', title: 'Colours', open: true },
]
const lessons = () => Response.json(lessonList)
const none = () => Response.json([])
const failing = () => problem(500, 'INTERNAL_ERROR')
const courses = () =>
  Response.json([
    { id: '11', title: 'Basic English' },
    { id: '12', title: 'Russian for beginners' },
  ])

const LESSONS = 'student/courses/11/lessons'
const PROGRESS = 'student/courses/11/progress'

function counts(
  correct: number,
  wrong: number,
  unchecked: number,
  unanswered: number,
) {
  return {
    answerable: correct + wrong + unchecked + unanswered,
    correct,
    wrong,
    unchecked,
    unanswered,
  }
}

// A valid progress answer with nothing to show; the tests of the counts pass their own.
const noProgress = () =>
  Response.json({ lessons: [], total: counts(0, 0, 0, 0) })

// Answers each API path; anything else is a 401 problem.
function backend(
  lessonsHandler: Handler,
  routes: Record<string, Handler> = {},
  role = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': courses,
    [LESSONS]: lessonsHandler,
    [PROGRESS]: noProgress,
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
  entry: string | { pathname: string; state: unknown } = {
    pathname: '/student/courses/11',
    state: { title: 'Basic English', userId: '1' },
  },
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

const direct = '/student/courses/11'
const heading = (name: string) => screen.findByRole('heading', { name })
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement

test('[web-student-content/R2-S1] Open and closed lessons are marked', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(lessons)

    // when
    const view = open()

    // then
    await heading('Basic English')
    const list = await screen.findByRole('list', {
      name: copy.studentLessons.listLabel,
    })
    const rows = within(list).getAllByRole('listitem')
    // an open row is a link whose name holds the word (a space between), a closed row is not
    expect(rows.map((row) => row.textContent)).toEqual([
      `Greetings ${copy.lessonAccess.state.open}`,
      `Numbers${copy.lessonAccess.state.closed}`,
      `Colours ${copy.lessonAccess.state.open}`,
    ])
    const links = within(list).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/student/courses/11/lessons/1',
      '/student/courses/11/lessons/3',
    ])
    expect(
      within(list).getByRole('link', {
        name: `Greetings ${copy.lessonAccess.state.open}`,
      }),
    ).toBeTruthy()
    expect(within(rows[1]).queryByRole('link')).toBeNull()
    expect(within(list).queryByRole('button')).toBeNull()
    expect(rows[0].querySelector('svg')).toBeNull()
    expect(rows[1].querySelector('svg')).not.toBeNull()
    expect(rows[2].querySelector('svg')).toBeNull()
    // the closed row alone is muted (the row element is the one holding the state word)
    const muted = rows.map((row) =>
      row.firstElementChild!.className.includes('muted'),
    )
    expect(muted).toEqual([false, true, false])
    view.unmount()
    fetchMock.mockReset()
  }

  // and the style rules: state words at --text-base, regular weight, muted closed row
  const css = readFileSync(
    join(import.meta.dirname, '../ui/ShortLinkList.module.css'),
    'utf8',
  )
  const state = /\n\.state \{([^}]*)\}/.exec(css)![1]
  expect(state).not.toContain('--text-small')
  expect(css).not.toContain('--text-small')
  expect(state).not.toContain('--weight-strong')
  const row = /\n\.row \{([^}]*)\}/.exec(css)![1]
  expect(row).not.toContain('--weight-strong')
  expect(css).toMatch(/\.muted[^{]*\{[^}]*--color-text-muted/)
  // the link row: accent, weight 600 and the underline on the name, the word regular
  const link = /\n\.link \{([^}]*)\}/.exec(css)![1]
  expect(link).toContain('--color-accent')
  expect(link).toContain('--weight-strong')
  expect(/\n\.link \.name \{([^}]*)\}/.exec(css)![1]).toContain('underline')
  expect(/\n\.link \.state \{([^}]*)\}/.exec(css)![1]).toContain(
    '--weight-regular',
  )
})

test('[web-student-content/R2-S2] A closed row is not a tab stop and an open row is one (a link, no button or tabindex)', async () => {
  // given
  backend(lessons)
  open()
  const list = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })

  // then the only focusable things are the two open rows, in the list order, one stop each
  const focusable = list.querySelectorAll(
    'a, button, input, select, textarea, [tabindex]',
  )
  expect(Array.from(focusable).map((node) => node.textContent)).toEqual([
    `Greetings ${en.lessonAccess.state.open}`,
    `Colours ${en.lessonAccess.state.open}`,
  ])
  expect(list.querySelectorAll('[tabindex], button')).toHaveLength(0)

  // and the closed row reads as its title followed by its word, with nothing focusable
  const closed = within(list).getAllByRole('listitem')[1]
  expect(closed.textContent).toBe(`Numbers${en.lessonAccess.state.closed}`)
  expect(closed.querySelectorAll('a, button, [tabindex]')).toHaveLength(0)
})

test('[web-student-content/R2-S13] An open row opens the lesson page', async () => {
  // given the lesson list, the lesson held and the courses lookup held
  const lessonHeld = pending()
  const lookupHeld = pending()
  backend(lessons, {
    'student/courses': () => lookupHeld.promise,
    'student/courses/11/lessons/1': () => lessonHeld.promise,
    'student/courses/11/lessons/1/answers': () => Response.json([]),
  })
  open()
  const list = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })
  const link = within(list).getByRole('link', { name: /^Greetings/ })

  // when a click with Cmd, Ctrl or the middle button comes, the app does not intercept it:
  // the browser's default is left alone (a document listener sees it and then stops jsdom's
  // unimplemented navigation)
  const left: boolean[] = []
  const observe = (event: Event) => {
    left.push(!event.defaultPrevented)
    event.preventDefault()
  }
  document.addEventListener('click', observe)
  fireEvent.click(link, { ctrlKey: true })
  fireEvent.click(link, { metaKey: true })
  fireEvent(
    link,
    new MouseEvent('click', { bubbles: true, cancelable: true, button: 1 }),
  )
  document.removeEventListener('click', observe)
  expect(left).toEqual([true, true, true])
  expect(screen.getByTestId('where').textContent).toBe(direct)

  // when a plain click comes
  fireEvent.click(link)

  // then the lesson page is shown with its h1 focused and the titles of the link's state
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(
      '/student/courses/11/lessons/1',
    ),
  )
  const title = await heading('Greetings')
  expect(document.activeElement).toBe(title)
  expect(screen.getByRole('link', { name: 'Back: Basic English' })).toBeTruthy()

  // and the closed row stays as it was: not a link
  cleanup()
  backend(lessons)
  open()
  const again = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })
  fireEvent.click(within(again).getByText('Numbers'))
  expect(screen.getByTestId('where').textContent).toBe(direct)
})

test('[web-student-content/R2-S14] A link row has a visible focus ring and a hover fill', () => {
  // the styles of the row: the fill only where a pointer can hover, on the link row alone
  const css = readFileSync(
    join(import.meta.dirname, '../ui/ShortLinkList.module.css'),
    'utf8',
  )
  const hover = /@media \(hover: hover\) \{([\s\S]*?)\n\}/.exec(css)![1]
  expect(hover).toContain('.link:hover')
  expect(hover).toContain('background: var(--color-surface-sunken)')
  expect(css).not.toMatch(/\.muted:hover/)
  // from 64rem the row has the radius, and a row is at least a control high
  expect(
    /@media \(min-width: 64rem\) \{[\s\S]*border-radius: var\(--radius\)/.test(
      css,
    ),
  ).toBe(true)
  expect(/\n\.row \{([^}]*)\}/.exec(css)![1]).toContain(
    'min-block-size: var(--control-height)',
  )
  // the focus ring is the global one, kept whole inside the row (no overflow clipping)
  expect(css).not.toContain('overflow: hidden')
  expect(/\n\.link:focus-visible \{([^}]*)\}/.exec(css)![1]).toContain(
    'outline-offset',
  )
  const base = readFileSync(
    join(import.meta.dirname, '../styles/base.css'),
    'utf8',
  )
  expect(/:focus-visible \{([^}]*)\}/.exec(base)![1]).toMatch(
    /--border-width-strong[\s\S]*--color-focus-ring[\s\S]*--focus-offset/,
  )
})

test('[web-student-content/R2-S3] The title comes from the router state', async () => {
  // given a link state with a title
  backend(lessons)
  open({ pathname: direct, state: { title: 'From the link', userId: '1' } })
  await heading('From the link')
  await screen.findByRole('list', { name: en.studentLessons.listLabel })
  // then no lookup is sent
  expect(calls('student/courses')).toHaveLength(0)
  cleanup()
  fetchMock.mockReset()

  // given states without a non-empty string title
  for (const state of [
    { title: '', userId: '1' },
    { title: 5, userId: '1' },
    { userId: '1' },
    null,
  ]) {
    backend(lessons)
    const view = open({ pathname: direct, state })
    // then they are ignored and the lookup runs
    await heading('Basic English')
    expect(calls('student/courses')).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R2-S4] A direct open takes the title from a lookup', async () => {
  // given the lookup is held
  const held = pending()
  backend(lessons, { 'student/courses': () => held.promise })

  // when the page is opened without state
  open(direct)

  // then the list is shown at once with the fallback h1
  await screen.findByRole('list', { name: en.studentLessons.listLabel })
  expect(
    screen.getByRole('heading', { name: en.lessons.pageTitleFallback }),
  ).toBeTruthy()
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expect(calls('student/courses')).toHaveLength(1)

  // when the lookup answers
  held.finish(courses())

  // then the h1 is the course title
  await heading('Basic English')
})

test('[web-student-content/R2-S5] The title falls back to "Course"', async () => {
  for (const lookup of [
    failing,
    () => Response.json([{ id: '99', title: 'X' }]),
    // a malformed entry fails the lookup, though the opened course is well formed
    () => Response.json([{ id: '11', title: 'Basic English' }, { id: '12' }]),
  ]) {
    // given a lookup that is held, then answers with a failure or without the id
    const held = pending()
    backend(lessons, { 'student/courses': () => held.promise })

    // when
    const view = open(direct)
    await screen.findByRole('list', { name: en.studentLessons.listLabel })
    const answer = lookup()
    held.finish(answer)
    await answer.clone().text()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    // then
    expect(
      screen.getByRole('heading', { name: en.lessons.pageTitleFallback }),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-student-content/R2-S6] A course that is not the student one is not found', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given a 404 and a title from the link
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(() => problem(404, 'COURSE_NOT_FOUND'))

    // when
    const view = open()

    // then
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.studentLessons.notFound)
    expect(
      screen.getByRole('heading', { name: copy.lessons.pageTitleFallback }),
    ).toBeTruthy()
    expect(screen.queryByText('Basic English')).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
    const home = screen.getByRole('link', { name: copy.studentLessons.toHome })
    expect(home.getAttribute('href')).toBe('/student')
    view.unmount()
    fetchMock.mockReset()
  }

  // and a retry that answers 404 shows the same state with focus on the h1
  await setUiLanguage('en')
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(() => problem(404, 'COURSE_NOT_FOUND'))
  fireEvent.click(tryAgain())
  await screen.findByText(en.studentLessons.notFound)
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: en.lessons.pageTitleFallback }),
  )
})

test('[web-student-content/R2-S7] A course with no lessons', async () => {
  // given
  backend(none)

  // when
  open()

  // then
  await screen.findByText(en.studentLessons.empty)
  expect(screen.queryByRole('list')).toBeNull()
  expect(
    within(screen.getByRole('main')).queryByRole('button', {
      name: en.ui.tryAgain,
    }),
  ).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-student-content/R2-S8] The lessons are loading', async () => {
  // given
  const held = pending()
  backend(() => held.promise)

  // when
  open()

  // then
  await screen.findByText(en.ui.loading)
  expect(screen.getByRole('heading', { name: 'Basic English' })).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()
  expect(screen.queryByText(en.studentLessons.empty)).toBeNull()
  expect(screen.queryByText(en.studentLessons.notFound)).toBeNull()
})

test('[web-student-content/R2-S9] The lessons fail to load and Try again works', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given a failed first load
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend(failing)
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(copy.studentLessons.loadFailed)
    expect(screen.queryByRole('list')).toBeNull()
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

    // then the error and the button stay, aria-disabled, focused, one request
    await waitFor(() =>
      expect(button().getAttribute('aria-disabled')).toBe('true'),
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(button().disabled).toBe(false)
    expect(document.activeElement).toBe(button())
    const sent = calls(LESSONS).length
    fireEvent.click(button())
    expect(calls(LESSONS)).toHaveLength(sent)

    // when the retry fails
    held.finish(failing())

    // then focus is on the button
    await waitFor(() =>
      expect(button().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(document.activeElement).toBe(button())

    // when the next retry works
    held = pending()
    backend(() => held.promise)
    fireEvent.click(button())
    held.finish(lessons())

    // then the list is shown and the h1 has focus
    await screen.findByText('Greetings')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Basic English' }),
    )
    view.unmount()
  }

  // a successful retry with no lessons also focuses the h1
  await setUiLanguage('en')
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(none)
  fireEvent.click(tryAgain())
  await screen.findByText(en.studentLessons.empty)
  await waitForFocus(() =>
    screen.getByRole('heading', { name: 'Basic English' }),
  )
  cleanup()

  // and a 200 that is not a list is the same load error
  for (const body of [{ items: [] }, null, 'x']) {
    backend(() => Response.json(body))
    const view = open()
    await screen.findByText(en.studentLessons.loadFailed)
    expect(screen.queryByText(en.studentLessons.empty)).toBeNull()
    view.unmount()
  }
})

test('[web-student-content/R2-S9] A list with a malformed lesson is the load error', async () => {
  // given two well-formed lessons and one without a title
  backend(() =>
    Response.json([lessonList[0], { id: '2', open: false }, lessonList[2]]),
  )

  // when
  open()

  // then
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.studentLessons.loadFailed)
  expect(tryAgain()).toBeTruthy()
  expect(screen.queryByText(lessonList[0].title)).toBeNull()
  expect(screen.queryByText(en.studentLessons.empty)).toBeNull()
  expect(screen.queryByRole('list')).toBeNull()
})

test('[web-student-content/R2-S12] Only a student reaches the page, and a session end is handled', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
  ] as const) {
    backend(lessons, {}, role)
    const view = open()
    await heading(landing)
    expect(calls(LESSONS)).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // a signed-out visitor goes to the login page
  backend(lessons, { me: () => problem(401, 'UNAUTHENTICATED') })
  const visitor = open()
  await heading(en.login.title)
  expect(calls(LESSONS)).toHaveLength(0)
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

test("[web-client/R49-S3] The course page takes nothing from another student's state or a state without a user id", async () => {
  // given the state the course link of the student's home wrote for student A
  const probe: { state?: unknown } = {}
  function StateProbe() {
    const { pathname, state } = useLocation()
    useLayoutEffect(() => {
      if (pathname !== '/student') probe.state = state
    })
    return null
  }
  const mount = (entry: string | { pathname: string; state: unknown }) => {
    setWide(false)
    return render(
      <MemoryRouter initialEntries={[entry]}>
        <App />
        <StateProbe />
      </MemoryRouter>,
    )
  }
  backend(lessons, {
    'student/courses': () =>
      Response.json([{ id: '11', title: 'Old course title' }]),
  })
  mount('/student')
  fireEvent.click(await screen.findByRole('link', { name: 'Old course title' }))
  await waitFor(() =>
    expect(probe.state).toEqual({ title: 'Old course title', userId: '1' }),
  )
  const ofA = probe.state as Record<string, unknown>
  cleanup()
  const unstamped = { ...ofA }
  delete unstamped.userId
  const studentB = () =>
    Response.json({
      id: '2',
      name: 'Bella Student',
      email: 'b@example.com',
      role: 'STUDENT',
      timeZone: 'UTC',
      nativeLanguage: 'en',
    })

  for (const [state, me, status] of [
    [ofA, studentB, 404],
    [unstamped, undefined, 200],
  ] as const) {
    // when the page is mounted with it and its requests are held
    fetchMock.mockReset()
    const lessonsHeld = pending()
    const coursesHeld = pending()
    backend(() => lessonsHeld.promise, {
      ...(me ? { me } : {}),
      'student/courses': () => coursesHeld.promise,
    })
    const view = mount({ pathname: direct, state })
    await heading('Course')

    // then the title is nowhere and the courses are asked for
    expect(document.body.innerHTML).not.toContain('Old course title')
    await waitFor(() => expect(calls('student/courses')).toHaveLength(1))

    if (status === 404) {
      lessonsHeld.finish(problem(404, 'NOT_FOUND'))
      coursesHeld.finish(courses())
      await screen.findByRole('alert')
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        'Course',
      )
    } else {
      lessonsHeld.finish(lessons())
      coursesHeld.finish(courses())
      await heading('Basic English')
    }
    expect(document.body.innerHTML).not.toContain('Old course title')
    view.unmount()
  }

  // and with student B's courses read still held, B's lesson link passes no title of A on
  backend(lessons, {
    me: studentB,
    'student/courses': () => pending().promise,
    'student/courses/11/lessons/1': () => pending().promise,
    'student/courses/11/lessons/1/answers': () => pending().promise,
  })
  mount({ pathname: direct, state: ofA })
  fireEvent.click(await screen.findByRole('link', { name: /^Greetings/ }))
  await waitFor(() =>
    expect(probe.state).toEqual({
      title: 'Greetings',
      courseTitle: undefined,
      userId: '2',
    }),
  )
  expect(document.body.innerHTML).not.toContain('Old course title')
})

test('[web-client/R49-S4] A lesson link writes the user id, and the lesson page is named by that state', async () => {
  // given the course page of a signed-in student, the lesson page's requests held
  const probe: { state?: unknown } = {}
  function StateProbe() {
    const { pathname, state } = useLocation()
    useLayoutEffect(() => {
      if (pathname !== direct) probe.state = state
    })
    return null
  }
  const lesson = {
    'student/courses': () => pending().promise,
    'student/courses/11/lessons/1': () => pending().promise,
    'student/courses/11/lessons/1/answers': () => pending().promise,
  }
  backend(lessons, lesson)
  setWide(false)
  render(
    <MemoryRouter
      initialEntries={[
        { pathname: direct, state: { title: 'Basic English', userId: '1' } },
      ]}
    >
      <App />
      <StateProbe />
    </MemoryRouter>,
  )

  // when the lesson link is activated
  fireEvent.click(await screen.findByRole('link', { name: /^Greetings/ }))

  // then the state carries the titles and the user id, and the page shows them at once
  await heading('Greetings')
  expect(probe.state).toEqual({
    title: 'Greetings',
    courseTitle: 'Basic English',
    userId: '1',
  })
  const expectNamed = () =>
    expect(
      screen.getByRole('button', { name: 'Back: Basic English' }),
    ).toBeTruthy()
  expectNamed()
  cleanup()

  // and so on two remounts of the written state, as after a reload
  for (let run = 0; run < 2; run++) {
    backend(lessons, lesson)
    const view = open(
      { pathname: `${direct}/lessons/1`, state: probe.state },
      false,
    )
    await heading('Greetings')
    expectNamed()
    view.unmount()
  }
})

test.each([
  ['success', lessons],
  ['failure', failing],
  ['404', () => problem(404, 'COURSE_NOT_FOUND')],
] as const)(
  '[web-student-content/R2-S15] A retry of the lessons leaves focus where the student moved it (%s)',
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
      await screen.findByRole('list', { name: en.studentLessons.listLabel })
    } else if (outcome === 'failure') {
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toBe(
        en.studentLessons.loadFailed,
      )
    } else {
      await screen.findByText(en.studentLessons.notFound)
      expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    }
    expect(document.activeElement).toBe(link)
  },
)

// ---- Result counts (web-student-content R12 and R13-S1, student half) ----

type Entry = {
  id: string
  open: boolean
  counts?: ReturnType<typeof counts>
}

function progressOf(entries: Entry[], total: ReturnType<typeof counts>) {
  return {
    lessons: entries.map(({ id, open, counts: entryCounts }) => ({
      lessonId: Number(id),
      title: lessonList.find((item) => item.id === id)?.title ?? 'Removed',
      position: Number(id),
      open,
      ...entryCounts,
    })),
    total,
  }
}

const GREETINGS = counts(2, 1, 1, 1)
const COLOURS = counts(3, 0, 0, 0)
const TOTAL = counts(5, 1, 1, 1)
const shown = () =>
  progressOf(
    [
      { id: '1', open: true, counts: GREETINGS },
      { id: '2', open: false },
      { id: '3', open: true, counts: COLOURS },
    ],
    TOTAL,
  )
const progress = (body: unknown) => () => Response.json(body)

function itemTexts(list: HTMLElement) {
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent!.replace(/\s+/g, ' ').trim())
}

async function rowOf(title: string, label = en.studentLessons.listLabel) {
  const list = await screen.findByRole('list', { name: label })
  return within(list)
    .getAllByRole('listitem')
    .find((item) => item.textContent!.startsWith(title))!
}

// The counts list of a row, when it has one (the row's own list, not the page's).
async function rowCounts(title: string, label?: string) {
  return (await rowOf(title, label)).querySelector('ul') as HTMLElement | null
}

const totalList = (label: string = en.courseProgress.total.student) =>
  screen.getByRole('list', { name: label })

const noProgressText = () => {
  expect(screen.queryByText(en.courseProgress.loading)).toBeNull()
  expect(screen.queryByText(en.courseProgress.loadFailed)).toBeNull()
  expect(screen.queryByText(en.courseProgress.total.student)).toBeNull()
}

test('[web-student-content/R12-S1] An open row shows the four counts under its link', async () => {
  // given the lessons request is held while the progress answers
  const lessonsAnswer = pending()
  backend(() => lessonsAnswer.promise, { [PROGRESS]: progress(shown()) })
  open()

  // then the progress is asked for once, before the lessons are answered
  await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
  expect(calls(LESSONS)).toHaveLength(1)
  lessonsAnswer.finish(lessons())

  // and the open row lists the four counts in order, outside the link, with aria-hidden icons
  const row = await rowOf('Greetings')
  await waitFor(() => expect(row.querySelector('ul')).not.toBeNull())
  const list = row.querySelector('ul') as HTMLElement
  expect(itemTexts(list)).toEqual([
    'Correct 2',
    'Not correct 1',
    'Waiting for the teacher 1',
    'Not answered 1',
  ])
  const icons = list.querySelectorAll('svg')
  expect(icons).toHaveLength(4)
  icons.forEach((icon) => expect(icon.getAttribute('aria-hidden')).toBe('true'))
  const link = within(row).getByRole('link', {
    name: `Greetings ${en.lessonAccess.state.open}`,
  })
  expect(link.contains(list)).toBe(false)
  expect(
    link.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(calls(PROGRESS)).toHaveLength(1)
  cleanup()

  // and in Russian the words are Russian
  await setUiLanguage('ru')
  backend(lessons, { [PROGRESS]: progress(shown()) })
  open()
  await screen.findByRole('list', { name: ru.courseProgress.total.student })
  const russian = (await rowCounts('Greetings', ru.studentLessons.listLabel))!
  expect(itemTexts(russian)).toEqual(
    [
      ru.studentLesson.result.correct + ' 2',
      ru.studentLesson.result.wrong + ' 1',
      ru.studentLesson.result.unchecked + ' 1',
      ru.courseProgress.unanswered + ' 1',
    ].map((text) => text.replace(/\s+/g, ' ')),
  )
})

test('[web-student-content/R12-S2] A zero count is shown', async () => {
  // given "Colours" has wrong, unchecked and unanswered of 0
  backend(lessons, { [PROGRESS]: progress(shown()) })

  // when the student opens the course
  open()
  await screen.findByRole('list', { name: en.courseProgress.total.student })

  // then all four are shown in the look of the non-zero counts
  const list = (await rowCounts('Colours'))!
  expect(itemTexts(list)).toEqual([
    'Correct 3',
    'Not correct 0',
    'Waiting for the teacher 0',
    'Not answered 0',
  ])
  const numbers = list.querySelectorAll('li > span:last-child')
  expect(new Set([...numbers].map((node) => node.className)).size).toBe(1)
})

test('[web-student-content/R12-S3] A lesson with nothing to answer shows no counts', async () => {
  // given "Colours" has answerable 0
  backend(lessons, {
    [PROGRESS]: progress(
      progressOf(
        [
          { id: '1', open: true, counts: GREETINGS },
          { id: '3', open: true, counts: counts(0, 0, 0, 0) },
        ],
        TOTAL,
      ),
    ),
  })

  // when the student opens the course
  open()
  await screen.findByRole('list', { name: en.courseProgress.total.student })

  // then it shows only its link row
  expect(await rowCounts('Colours')).toBeNull()
  expect(await rowCounts('Greetings')).not.toBeNull()
  const row = await rowOf('Colours')
  expect(row.textContent).toBe(`Colours ${en.lessonAccess.state.open}`)
})

test('[web-student-content/R12-S4] The total for the open lessons stands above the list', async () => {
  // given a total of 8 answerable
  backend(lessons, { [PROGRESS]: progress(shown()) })

  // when the student opens the course
  open()
  const list = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })

  // then the label and the four counts stand in the intro before the list
  const total = await screen.findByRole('list', {
    name: en.courseProgress.total.student,
  })
  expect(itemTexts(total)).toEqual([
    'Correct 5',
    'Not correct 1',
    'Waiting for the teacher 1',
    'Not answered 1',
  ])
  expect(
    total.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.getByText(en.courseProgress.total.student)).toBeTruthy()
  // and no count of open lessons is shown
  expect(screen.queryByText(/\b2 open\b/i)).toBeNull()
  cleanup()

  // and with a total of 0 answerable no total is shown
  backend(lessons, {
    [PROGRESS]: progress(progressOf([], counts(0, 0, 0, 0))),
  })
  open()
  await screen.findByRole('list', { name: en.studentLessons.listLabel })
  await waitFor(() =>
    expect(screen.queryByText(en.courseProgress.loading)).toBeNull(),
  )
  expect(screen.queryByText(en.courseProgress.total.student)).toBeNull()
})

test('[web-student-content/R12-S5] A closed lesson shows no counts', async () => {
  // given the closed "Numbers" with no count properties, and a closed entry with counts
  backend(lessons, {
    [PROGRESS]: progress(
      progressOf(
        [
          { id: '1', open: true, counts: GREETINGS },
          { id: '2', open: false, counts: counts(4, 0, 0, 0) },
          { id: '3', open: false, counts: COLOURS },
        ],
        TOTAL,
      ),
    ),
  })

  // when the student opens the course
  open()
  await screen.findByRole('list', { name: en.courseProgress.total.student })

  // then the closed row is the one of R2-S1 with no counts line
  const closed = await rowOf('Numbers')
  expect(closed.textContent).toBe(`Numbers${en.lessonAccess.state.closed}`)
  expect(closed.querySelector('ul')).toBeNull()
  expect(closed.querySelector('svg')).not.toBeNull()
  // and the list's own state decides: the open "Colours" shows its counts although its entry
  // says it is closed
  expect(itemTexts((await rowCounts('Colours'))!)[0]).toBe('Correct 3')
})

test('[web-student-content/R12-S6] A line says that progress is loading', async () => {
  // given the progress request is held
  const progressAnswer = pending()
  backend(lessons, { [PROGRESS]: () => progressAnswer.promise })

  // when the student opens the course
  open()
  const list = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })

  // then every row and link shows without counts, with the muted line and no spinner
  expect(screen.getByText(en.courseProgress.loading)).toBeTruthy()
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(list.querySelector('ul')).toBeNull()
  expect(within(list).getAllByRole('link')).toHaveLength(2)

  // when the answer arrives
  progressAnswer.finish(Response.json(shown()))

  // then the line is replaced by the total and the open rows gain counts
  await screen.findByRole('list', { name: en.courseProgress.total.student })
  expect(screen.queryByText(en.courseProgress.loading)).toBeNull()
  expect(await rowCounts('Greetings')).not.toBeNull()
  expect(within(list).getAllByRole('link')).toHaveLength(2)
})

test.each([
  ['500', () => problem(500, 'INTERNAL_ERROR')],
  ['404', () => problem(404, 'NOT_FOUND')],
])(
  '[web-student-content/R12-S7] A failed progress request (%s) shows an error and keeps the list usable',
  async (_name, answer) => {
    // given the progress request fails
    backend(lessons, { [PROGRESS]: answer })

    // when the student opens the course
    open()
    const list = await screen.findByRole('list', {
      name: en.studentLessons.listLabel,
    })
    const alert = await screen.findByRole('alert')

    // then the alert and "Try again" show, no counts, no other alert, no not-found state
    expect(alert.textContent).toContain(en.courseProgress.loadFailed)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(tryAgain().getAttribute('aria-disabled')).toBeNull()
    expect(list.querySelector('ul')).toBeNull()
    expect(screen.queryByText(en.studentLessons.notFound)).toBeNull()

    // and the open lessons stay links
    const link = within(list).getByRole('link', { name: /^Greetings/ })
    expect(link.getAttribute('href')).toBe('/student/courses/11/lessons/1')
    fireEvent.click(link)
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe(
        '/student/courses/11/lessons/1',
      ),
    )
  },
)

test.each([['success'], ['failure']])(
  '[web-student-content/R12-S8] Try again on the progress error asks again (%s)',
  async (outcome) => {
    // given the progress error and a held second request
    backend(lessons, { [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
    open()
    await screen.findByRole('alert')
    const retry = pending()
    backend(lessons, { [PROGRESS]: () => retry.promise })

    // when "Try again" is pressed
    tryAgain().focus()
    fireEvent.click(tryAgain())

    // then it is aria-disabled, one request is sent and the lessons are not requested again
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    expect(calls(PROGRESS)).toHaveLength(2)
    expect(calls(LESSONS)).toHaveLength(1)
    retry.finish(
      outcome === 'success'
        ? Response.json(shown())
        : problem(500, 'INTERNAL_ERROR'),
    )

    if (outcome === 'success') {
      // then the total and the counts replace the error and focus goes to the h1
      await screen.findByRole('list', { name: en.courseProgress.total.student })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(await rowCounts('Greetings')).not.toBeNull()
      await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
    } else {
      // and on a failure the alert stays and focus stays on the button
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert').textContent).toContain(
        en.courseProgress.loadFailed,
      )
      await waitForFocus(() => tryAgain())
    }
  },
)

test('[web-student-content/R12-S8] Focus the student moved stays moved after the retry', async () => {
  // given the progress error and a held retry
  backend(lessons, { [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await screen.findByRole('alert')
  const retry = pending()
  backend(lessons, { [PROGRESS]: () => retry.promise })
  tryAgain().focus()
  fireEvent.click(tryAgain())
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
  )

  // when the student moves focus to another control and the answer arrives
  const link = within(
    screen.getByRole('navigation', { name: en.rail.label }),
  ).getByRole('link', { name: en.rail.home })
  link.focus()
  retry.finish(Response.json(shown()))
  await screen.findByRole('list', { name: en.courseProgress.total.student })

  // then focus stays there
  expect(document.activeElement).toBe(link)
})

test("[web-student-content/R12-S9] The list's Try again asks for progress again", async () => {
  // given the lessons request failed
  let failingList = true
  backend(() => (failingList ? failing() : lessons()), {
    [PROGRESS]: progress(shown()),
  })
  open()
  await screen.findByRole('alert')
  // then no progress state is shown
  noProgressText()

  // when "Try again" is pressed
  failingList = false
  fireEvent.click(tryAgain())

  // then both are requested again, the counts and the total show and focus is on the h1
  await screen.findByRole('list', { name: en.courseProgress.total.student })
  expect(await rowCounts('Greetings')).not.toBeNull()
  expect(calls(LESSONS)).toHaveLength(2)
  expect(calls(PROGRESS)).toHaveLength(2)
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  cleanup()

  // and an empty course shows no progress state
  backend(none, { [PROGRESS]: progress(shown()) })
  open()
  await screen.findByText(en.studentLessons.empty)
  noProgressText()
  cleanup()

  // and a retry that ends in the not-found state shows no total and no counts
  let first = true
  backend(
    () => {
      if (first) {
        first = false
        return failing()
      }
      return problem(404, 'NOT_FOUND')
    },
    { [PROGRESS]: progress(shown()) },
  )
  open()
  await screen.findByRole('alert')
  fireEvent.click(tryAgain())
  await screen.findByText(en.studentLessons.notFound)
  noProgressText()
  expect(screen.queryByRole('list')).toBeNull()
})

test('[web-student-content/R12-S10] A lesson that only one answer has gets no counts', async () => {
  // given the progress holds "Greetings" and "Removed", which the list lacks
  backend(lessons, {
    [PROGRESS]: progress(
      progressOf(
        [
          { id: '1', open: true, counts: GREETINGS },
          { id: '99', open: true, counts: counts(1, 0, 0, 0) },
        ],
        TOTAL,
      ),
    ),
  })

  // when the student opens the course
  open()
  await screen.findByRole('list', { name: en.courseProgress.total.student })

  // then "Greetings" has counts, "Colours" none, no row "Removed", and no error
  expect(await rowCounts('Greetings')).not.toBeNull()
  expect(await rowCounts('Colours')).toBeNull()
  expect(screen.queryByText('Removed')).toBeNull()
  const list = screen.getByRole('list', { name: en.studentLessons.listLabel })
  expect(within(list).getAllByRole('listitem')).toHaveLength(
    lessonList.length + 4,
  )
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-student-content/R12-S11] The counts do not rely on colour and leave the row as it was', async () => {
  // given the counts are shown
  backend(lessons, { [PROGRESS]: progress(shown()) })
  open()
  await screen.findByRole('list', { name: en.courseProgress.total.student })

  // then every item has word and number as text and the icons differ in shape
  const list = (await rowCounts('Greetings'))!
  list.querySelectorAll('li').forEach((item) => {
    expect(item.textContent).toMatch(/\S+\s\d+$/)
  })
  const shapes = [...list.querySelectorAll('svg')].map((icon) => icon.innerHTML)
  expect(new Set(shapes).size).toBe(4)

  // and the link keeps its name, the closed row its text, and counts are no tab stops
  const rows = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })
  expect(
    within(rows).getByRole('link', {
      name: `Greetings ${en.lessonAccess.state.open}`,
    }),
  ).toBeTruthy()
  expect((await rowOf('Numbers')).textContent).toBe(
    `Numbers${en.lessonAccess.state.closed}`,
  )
  expect(list.querySelectorAll('a, button, [tabindex]')).toHaveLength(0)
  expect(totalList().querySelectorAll('a, button, [tabindex]')).toHaveLength(0)
  const focusable = rows.querySelectorAll(
    'a, button, input, select, textarea, [tabindex]',
  )
  expect(Array.from(focusable).map((node) => node.textContent)).toEqual([
    `Greetings ${en.lessonAccess.state.open}`,
    `Colours ${en.lessonAccess.state.open}`,
  ])
})

test('[web-student-content/R12-S12] A progress answer that comes before the list shows nothing yet', async () => {
  // given the lessons request is held and the progress answers 200
  const lessonsAnswer = pending()
  backend(() => lessonsAnswer.promise, { [PROGRESS]: progress(shown()) })
  open()
  await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
  await new Promise((resolve) => setTimeout(resolve, 20))

  // then only the loading state is shown
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  noProgressText()
  expect(screen.queryByRole('list')).toBeNull()

  // when the list arrives the counts and the total show
  lessonsAnswer.finish(lessons())
  await screen.findByRole('list', { name: en.courseProgress.total.student })
  expect(await rowCounts('Greetings')).not.toBeNull()
  cleanup()

  // and with a failing progress the alert shows once the list arrives
  const later = pending()
  backend(() => later.promise, {
    [PROGRESS]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  await waitFor(() => expect(calls(PROGRESS)).toHaveLength(2))
  await new Promise((resolve) => setTimeout(resolve, 20))
  expect(screen.queryByRole('alert')).toBeNull()
  later.finish(lessons())
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courseProgress.loadFailed,
  )
  cleanup()

  // and a failed or missing list shows its own state alone, whatever the progress answered
  for (const [listAnswer, text] of [
    [failing, en.studentLessons.loadFailed],
    [() => problem(404, 'NOT_FOUND'), en.studentLessons.notFound],
  ] as const) {
    for (const answer of [
      progress(shown()),
      () => problem(500, 'INTERNAL_ERROR'),
    ]) {
      fetchMock.mockReset()
      backend(listAnswer, { [PROGRESS]: answer })
      const view = open()
      await screen.findByText(text)
      await waitFor(() => expect(calls(PROGRESS)).toHaveLength(1))
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(screen.queryByRole('list')).toBeNull()
      noProgressText()
      expect(screen.queryAllByRole('alert').length).toBeLessThanOrEqual(1)
      view.unmount()
    }
  }
})

test('[web-student-content/R12-S13] A session end or refusal on the progress request is handled as on the other requests', async () => {
  // given the progress answers 401
  backend(lessons, { [PROGRESS]: () => problem(401, 'UNAUTHENTICATED') })

  // when the student opens the course
  open()

  // then the login page shows with the session message and no progress alert
  await heading(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.queryByText(en.courseProgress.loadFailed)).toBeNull()
  cleanup()
  fetchMock.mockReset()

  // and a 403 shows the progress error with the links usable
  backend(lessons, { [PROGRESS]: () => problem(403, 'FORBIDDEN') })
  open()
  const list = await screen.findByRole('list', {
    name: en.studentLessons.listLabel,
  })
  expect((await screen.findByRole('alert')).textContent).toContain(
    en.courseProgress.loadFailed,
  )
  expect(within(list).getAllByRole('link')).toHaveLength(2)
  cleanup()
  fetchMock.mockReset()

  // and a 401 on the retry ends the session too
  backend(lessons, { [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  await screen.findByRole('alert')
  backend(lessons, { [PROGRESS]: () => problem(401, 'UNAUTHENTICATED') })
  fireEvent.click(tryAgain())
  await heading(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-student-content/R13-S1] The counts read in Russian on the student page', async () => {
  // given the UI language ru
  await setUiLanguage('ru')
  const norm = (text: string) => text.replace(/\s+/g, ' ').trim()
  backend(lessons, { [PROGRESS]: progress(shown()) })

  // when the page is opened
  open()

  // then the total label and the items are Russian
  const total = await screen.findByRole('list', {
    name: ru.courseProgress.total.student,
  })
  expect(itemTexts(total)).toEqual([
    norm(`${ru.studentLesson.result.correct} 5`),
    norm(`${ru.studentLesson.result.wrong} 1`),
    norm(`${ru.studentLesson.result.unchecked} 1`),
    norm(`${ru.courseProgress.unanswered} 1`),
  ])
  cleanup()

  // and the loading line and the error are Russian, with the Russian button
  const progressAnswer = pending()
  backend(lessons, { [PROGRESS]: () => progressAnswer.promise })
  open()
  expect(await screen.findByText(ru.courseProgress.loading)).toBeTruthy()
  cleanup()
  backend(lessons, { [PROGRESS]: () => problem(500, 'INTERNAL_ERROR') })
  open()
  expect((await screen.findByRole('alert')).textContent).toContain(
    ru.courseProgress.loadFailed,
  )
  expect(screen.getByRole('button', { name: ru.ui.tryAgain })).toBeTruthy()
})

// The look of the counts, read from the style files like the R2-S1 test of the course page.
function countsCss() {
  const read = (name: string) =>
    `\n${readFileSync(join(import.meta.dirname, '../ui', name), 'utf8')}`
  const rule = (css: string, selector: string) =>
    new RegExp(`\\n\\.${selector} \\{([^}]*)\\}`).exec(css)![1]
  const counts = read('ProgressCounts.module.css')
  const total = read('ProgressTotal.module.css')
  return { counts, total, rule }
}

test('[web-student-content/R12-S1] The counts line of a row is small, the words muted and the numbers strong', async () => {
  backend(lessons, { [PROGRESS]: progress(shown()) })
  open()
  const row = await rowOf('Greetings')
  await waitFor(() => expect(row.querySelector('ul')).not.toBeNull())
  const list = row.querySelector('ul') as HTMLElement
  const first = list.querySelector('li')!
  const word = first.querySelector('span:first-of-type')!
  const number = first.querySelector('span:last-of-type')!

  // then the line is the small one, the word is muted and the number is strong
  expect(list.className).toContain('small')
  expect(list.className).not.toContain('base')
  expect(word.textContent).toBe('Correct')
  expect(word.className).toContain('word')
  expect(number.className).toContain('number')
  const { counts, rule } = countsCss()
  expect(rule(counts, 'small')).toContain('font-size: var(--text-small)')
  expect(rule(counts, 'small')).toContain(
    'line-height: var(--line-height-small)',
  )
  expect(rule(counts, 'word')).toContain('color: var(--color-text-muted)')
  expect(rule(counts, 'number')).toContain('font-weight: var(--weight-strong)')
})

test('[web-student-content/R12-S4] The total is a plain base-size line before the list', async () => {
  backend(lessons, { [PROGRESS]: progress(shown()) })
  open()
  const row = await rowOf('Greetings')
  await waitFor(() => expect(row.querySelector('ul')).not.toBeNull())
  const total = await screen.findByRole('list', {
    name: en.courseProgress.total.student,
  })
  const label = screen.getByText(en.courseProgress.total.student)

  // then the list is the base one and the line has no box
  expect(total.className).toContain('base')
  expect(total.className).not.toContain('small')
  const { counts, total: totalCss, rule } = countsCss()
  expect(rule(counts, 'base')).toContain('font-size: var(--text-base)')
  for (const css of [rule(totalCss, 'total'), rule(totalCss, 'label')]) {
    expect(css).not.toMatch(/background|border|box-shadow|padding/)
  }
  expect(rule(totalCss, 'label')).toContain('font-size: var(--text-base)')
  // and it comes before the list
  const list = screen.getByRole('list', { name: en.studentLessons.listLabel })
  expect(
    label.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})
