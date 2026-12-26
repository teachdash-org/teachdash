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
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import {
  ITEM_TYPES,
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../items/registry'
import { theoryEntry } from '../items/theory/entry'
import { setWide } from '../test-viewport'
import textStyles from '../ui/Text.module.css'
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

type Route = () => Response | Promise<Response>

function problem(status: number, code = 'X') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function user(role: string) {
  return Response.json({
    id: '1',
    name: 'Tess Teacher',
    email: 't@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })
}

function gate(answer: () => Response) {
  let release: () => void = () => undefined
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    route: async () => {
      await wait
      return answer()
    },
    release: () => act(() => release()),
  }
}

const failing = () => problem(500, 'INTERNAL_ERROR')

const course = (target: string | null = 'en', title = 'English B1') => ({
  id: 'c1',
  title,
  instructionLanguage: 'ru',
  targetLanguage: target,
})
const lessons = [{ id: 'l1', title: 'Present Simple', position: 1 }]
const part = (id: string, title: string, position: number) => ({
  id,
  title,
  position,
  createdAt: '',
  updatedAt: '',
})
const item = (
  id: string,
  type: string,
  title: string | null,
  payload: unknown,
) => ({
  id,
  type,
  title,
  payload,
  position: 1,
  version: 1,
  createdAt: '',
  updatedAt: '',
})
const gapPayload = (gaps: number) => ({
  segments: [
    { type: 'text', text: 'I have a ' },
    ...Array.from({ length: gaps }, () => ({
      type: 'gap',
      acceptedAnswers: ['cat'],
    })),
    { type: 'text', text: '.' },
  ],
})
const theory = item('i1', 'theory', 'Hello', { text: 'Say **hello**.' })
const gap = (id: string, gaps = 1, title: string | null = null) =>
  item(id, 'gap-fill', title, gapPayload(gaps))

const P = 'teacher/courses/c1/lessons/l1/parts'
const paths = {
  course: 'teacher/courses/c1',
  lessons: 'teacher/courses/c1/lessons',
  parts: P,
  items: (id: string) => `${P}/${id}/items`,
}
const oneAndTwo = () => [part('p1', 'One', 1), part('p2', 'Two', 2)]
const ADDRESS = '/teacher/courses/c1/lessons/l1/preview'
const LESSON_ADDRESS = '/teacher/courses/c1/lessons/l1'

// Every route answers its default unless the test replaces it.
function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
  const all: Record<string, Route> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    [paths.course]: () => Response.json(course()),
    [paths.lessons]: () => Response.json(lessons),
    [paths.parts]: () =>
      Response.json([part('p1', 'Warm-up', 1), part('p2', 'Practice', 2)]),
    [paths.items('p1')]: () => Response.json([theory]),
    [paths.items('p2')]: () => Response.json([gap('i2')]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[String(url).replace('/api/', '').split('?')[0]]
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
  return <p data-testid="where">{location.pathname + location.search}</p>
}

const fromLink = {
  pathname: ADDRESS,
  state: { title: 'Present Simple', courseTitle: 'English B1', userId: '1' },
}

function open(
  entry: string | { pathname: string; state: unknown } = fromLink,
  { wide = true, types }: { wide?: boolean; types?: AnyItemTypeEntry[] } = {},
) {
  setWide(wide)
  const app = (
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <Where />
    </MemoryRouter>
  )
  return render(
    types ? <ItemTypesContext value={types}>{app}</ItemTypesContext> : app,
    { onCaughtError },
  )
}

const h1 = (name: string) => screen.findByRole('heading', { level: 1, name })
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement
const main = () => screen.getByRole('main')

// ---------------------------------------------------------------- R21

test('[web-content-items/R21-S7] The student, the admin and the visitor never reach the preview', async () => {
  for (const [role, landing] of [
    ['STUDENT', '/student'],
    ['ADMIN', '/admin'],
  ] as const) {
    backend({}, role)
    const view = open(ADDRESS)
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toMatch(
        new RegExp(`^${landing}`),
      ),
    )
    expect(screen.queryByText(en.lessonPreview.notice)).toBeNull()
    for (const path of [paths.course, paths.lessons, paths.parts]) {
      expect(calls(path)).toHaveLength(0)
    }
    view.unmount()
    fetchMock.mockReset()
  }

  // a signed-out visitor goes to the login page
  backend({ me: () => problem(401, 'UNAUTHENTICATED') })
  open(ADDRESS)
  await h1(en.login.title)
  expect(calls(paths.lessons)).toHaveLength(0)
  expect(calls(paths.parts)).toHaveLength(0)
})

test('[web-content-items/R21-S7] A 401 on "Try again" shows the login page and the session-ended message, with no lesson left', async () => {
  backend({ [paths.parts]: failing })
  open()
  await screen.findByRole('alert')
  backend({
    me: () => problem(401, 'UNAUTHENTICATED'),
    [paths.parts]: () => problem(401, 'UNAUTHENTICATED'),
  })
  fireEvent.click(tryAgain())
  await h1(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.queryByText('Present Simple')).toBeNull()
})

test('[web-content-items/R21-S7] A 401 on the first request shows the login page and no lesson title', async () => {
  backend({
    me: () => problem(401, 'UNAUTHENTICATED'),
    [paths.course]: () => problem(401, 'UNAUTHENTICATED'),
    [paths.lessons]: () => problem(401, 'UNAUTHENTICATED'),
    [paths.parts]: () => problem(401, 'UNAUTHENTICATED'),
  })
  open()
  await h1(en.login.title)
  expect(screen.queryByText('Present Simple')).toBeNull()
  expect(screen.queryByText(en.lessonPreview.notice)).toBeNull()
})

test('[web-content-items/R21-S8] A wide screen shows the back link above the heading and no title-bar button', async () => {
  backend()
  open({
    pathname: ADDRESS,
    state: { title: 'Present Simple', courseTitle: 'English B1', userId: '1' },
  })
  await screen.findByText('Warm-up')

  const back = screen.getByRole('link', { name: 'Back: Present Simple' })
  expect(back.getAttribute('href')).toBe(LESSON_ADDRESS)
  const heading = screen.getByRole('heading', { level: 1 })
  expect(
    back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Back/ })).toBeNull()

  // pressing it opens the lesson page's address with no `?item`
  fireEvent.click(back)
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(LESSON_ADDRESS),
  )
})

test('[web-content-items/R21-S9] A phone shows the title bar back button and the parent line', async () => {
  backend()
  open(fromLink, { wide: false })
  await screen.findByText('Warm-up')

  const back = screen.getByRole('button', { name: 'Back: Present Simple' })
  expect(within(main()).getByText('English B1')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Present Simple',
  )
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  fireEvent.click(back)
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(LESSON_ADDRESS),
  )
})

test('[web-content-items/R21-S9] Opened directly, the back button and the parent line read the generic names until the requests answer', async () => {
  const held = gate(() => Response.json(lessons))
  backend({ [paths.lessons]: held.route })
  open(ADDRESS, { wide: false })

  await screen.findByRole('button', { name: 'Back: Lesson' })
  expect(within(main()).getByText('Course')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lesson')

  await held.release()
  await screen.findByRole('button', { name: 'Back: Present Simple' })
  expect(within(main()).getByText('English B1')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Present Simple',
  )
})

test('[web-content-items/R21-S9] A failed course request leaves the parent line "Course"', async () => {
  backend({ [paths.course]: failing })
  open(fromLink, { wide: false })
  await screen.findByText('Warm-up')
  expect(within(main()).getByText('Course')).toBeTruthy()
  expect(within(main()).queryByText('English B1')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

// ---------------------------------------------------------------- R22

test('[web-content-items/R22-S1] The saved lesson is shown in order through the registry views, with the requests of the page only', async () => {
  backend()
  open()

  await h1('Present Simple')
  await screen.findByText('Warm-up')
  const headings = screen
    .getAllByRole('heading')
    .map((heading) => [heading.tagName, heading.textContent])
  expect(headings).toEqual([
    ['H1', 'Present Simple'],
    ['H2', 'Warm-up'],
    ['H3', 'Hello'],
    ['H2', 'Practice'],
  ])
  expect(screen.getByText('hello').tagName).toBe('STRONG')
  expect(screen.getAllByRole('textbox')).toHaveLength(1)
  expect(screen.getByRole('textbox').getAttribute('aria-label')).toBe('Gap 1')

  // no accepted answer anywhere in the page
  expect(document.body.innerHTML).not.toContain('cat')
  expect(
    Array.from(document.querySelectorAll('input')).map((input) => input.value),
  ).toEqual([''])

  // one request of each kind, nothing student-side
  expect(calls(paths.course)).toHaveLength(1)
  expect(calls(paths.lessons)).toHaveLength(1)
  expect(calls(paths.parts)).toHaveLength(1)
  expect(calls(paths.items('p1'))).toHaveLength(1)
  expect(calls(paths.items('p2'))).toHaveLength(1)
  const sent = fetchMock.mock.calls.map((call) => String(call[0]))
  expect(sent.filter((url) => url.includes('/api/student/'))).toEqual([])
  expect(sent.filter((url) => url.includes('answers'))).toEqual([])
})

test('[web-content-items/R22-S1] A Cyrillic lesson reads in Russian with «Пропуск 1» and no accepted answer', async () => {
  await setUiLanguage('ru')
  backend({
    [paths.lessons]: () =>
      Response.json([{ id: 'l1', title: 'Простое настоящее', position: 1 }]),
    [paths.items('p2')]: () =>
      Response.json([
        item('i2', 'gap-fill', null, {
          segments: [
            { type: 'text', text: 'У меня ' },
            { type: 'gap', acceptedAnswers: ['кот'] },
          ],
        }),
      ]),
  })
  open(ADDRESS)

  await h1('Простое настоящее')
  await screen.findByRole('textbox', { name: 'Пропуск 1' })
  expect(document.body.innerHTML).not.toContain('кот')
})

test('[web-content-items/R22-S2] The page is the reading column in the order back link, h1, notice, parts', async () => {
  backend()
  open()
  await screen.findByText('Warm-up')

  const css = readFileSync(
    join(import.meta.dirname, '../ui/Page.module.css'),
    'utf8',
  )
  const lesson = /\n\.lesson \{([^}]*)\}/.exec(css)![1]
  expect(lesson).toContain('background: var(--color-surface)')
  expect(lesson).toContain('var(--reading-width)')

  const order = [
    screen.getByRole('link', { name: 'Back: Present Simple' }),
    screen.getByRole('heading', { level: 1 }),
    screen.getByText(en.lessonPreview.notice),
    screen.getByRole('heading', { level: 2, name: 'Warm-up' }),
  ]
  for (let at = 1; at < order.length; at += 1) {
    expect(
      order[at - 1].compareDocumentPosition(order[at]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  }
  expect(screen.getAllByRole('main')).toHaveLength(1)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.queryByRole('tree')).toBeNull()
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(
    screen
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
})

test('[web-content-items/R22-S3] One neutral notice says what the preview is, in both languages and in every state', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)

    // loading
    const held = gate(() => Response.json(lessons))
    backend({ [paths.lessons]: held.route })
    let view = open(ADDRESS)
    const notice = await screen.findByText(copy.lessonPreview.notice)
    expect(notice.closest('[role="status"]')).not.toBeNull()
    expect(screen.getAllByRole('status')).toHaveLength(1)
    await held.release()
    await screen.findByText('Warm-up')
    expect(screen.getAllByText(copy.lessonPreview.notice)).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()

    // no part
    backend({ [paths.parts]: () => Response.json([]) })
    view = open(ADDRESS)
    await screen.findByText(copy.studentLesson.empty)
    expect(screen.getAllByText(copy.lessonPreview.notice)).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()

    // load error
    backend({ [paths.parts]: failing })
    view = open(ADDRESS)
    await screen.findByRole('alert')
    expect(screen.getAllByText(copy.lessonPreview.notice)).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
  expect(en.lessonPreview.notice).toBe(
    'Preview: this is how students see the lesson. What you enter here is not saved or sent.',
  )
})

test('[web-content-items/R22-S4] A typed answer stays local: no form, no Send, no request, empty after a reload', async () => {
  backend({
    [paths.items('p2')]: () => Response.json([gap('i2', 2)]),
  })
  const view = open()
  await screen.findByText('Practice')
  const before = fetchMock.mock.calls.length

  const first = screen.getByRole('textbox', { name: 'Gap 1' })
  fireEvent.change(first, { target: { value: 'cat' } })
  fireEvent.keyDown(first, { key: 'Enter' })
  const second = screen.getByRole('textbox', { name: 'Gap 2' })
  fireEvent.change(second, { target: { value: 'dog' } })

  expect((first as HTMLInputElement).value).toBe('cat')
  expect((second as HTMLInputElement).value).toBe('dog')
  expect(main().querySelector('form')).toBeNull()
  expect(
    within(main()).queryByRole('button', { name: /check|send/i }),
  ).toBeNull()
  expect(main().querySelector('[aria-live]')).toBeNull()
  expect(screen.getAllByRole('status')).toHaveLength(1)
  expect(screen.getByRole('status').textContent).toBe(en.lessonPreview.notice)
  expect(fetchMock.mock.calls.length).toBe(before)

  // a reload shows empty inputs
  view.unmount()
  open()
  await screen.findByRole('textbox', { name: 'Gap 2' })
  expect(
    (screen.getByRole('textbox', { name: 'Gap 1' }) as HTMLInputElement).value,
  ).toBe('')
})

test('[web-content-items/R32-S9] The lesson preview page shows no attempt line, no "Show hint" and no hint', async () => {
  const settings = { maxAttempts: 3, hint: 'Look at the verb' }
  backend({
    [paths.items('p1')]: () => Response.json([{ ...theory, ...settings }]),
    [paths.items('p2')]: () => Response.json([{ ...gap('i2'), ...settings }]),
  })
  open()

  // both items are shown, so what is absent below is not only late
  await screen.findByRole('textbox', { name: 'Gap 1' })
  expect(screen.getByText('hello')).toBeTruthy()
  expect(main().textContent).not.toContain('Attempt 1 of')
  expect(main().textContent).not.toContain('Look at the verb')
  expect(
    screen.queryByRole('button', { name: en.items.answering.showHint }),
  ).toBeNull()
})

test('[web-content-items/R22-S5] An empty lesson, an empty part and an untitled item', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)

    // a lesson with no part: the muted line, no list, no button
    backend({ [paths.parts]: () => Response.json([]) })
    let view = open(ADDRESS)
    await screen.findByText(copy.studentLesson.empty)
    expect(screen.queryByRole('list')).toBeNull()
    expect(within(main()).queryByRole('button')).toBeNull()
    view.unmount()
    fetchMock.mockReset()

    // an empty part and an untitled item
    backend({
      [paths.items('p1')]: () => Response.json([]),
      [paths.items('p2')]: () => Response.json([gap('i2', 1, '')]),
    })
    view = open(ADDRESS)
    await screen.findByText(copy.studentLesson.partEmpty)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Warm-up' }),
    ).toBeTruthy()
    await screen.findByRole('textbox')
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R22-S6] An item of an unregistered type is a muted line and the next item is shown', async () => {
  backend({
    [paths.items('p1')]: () =>
      Response.json([
        item('a', 'unregistered-type', 'Odd', {}),
        item('b', 'theory', 'Plain', { text: 'Hi' }),
      ]),
  })
  open()

  await screen.findByRole('heading', { level: 3, name: 'Odd' })
  expect(screen.getByText(en.studentLesson.unsupported)).toBeTruthy()
  expect(within(main()).queryByRole('button')).toBeNull()
  expect(screen.getByText('Hi')).toBeTruthy()
  expect(theoryEntry.AnswerResult).toBeUndefined()
})

test('[web-content-items/R22-S7] A project or a View that throws does not take the page down', async () => {
  const secret = 'a secret item text'
  const throwingView = {
    ...theoryEntry,
    code: 'boom-view',
    View: () => {
      throw new Error('broken view')
    },
  } as AnyItemTypeEntry
  const throwingProject = {
    ...theoryEntry,
    code: 'boom-project',
    project: () => {
      throw new Error('broken project')
    },
  } as AnyItemTypeEntry
  backend({
    [paths.items('p1')]: () =>
      Response.json([
        item('a', 'boom-view', 'Broken view', { text: secret }),
        item('b', 'boom-project', 'Broken project', { text: secret }),
        item('c', 'gap-fill', 'Null payload', null),
        item('d', 'theory', 'Fine', { text: 'Hi' }),
      ]),
  })
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

  open(fromLink, { types: [...ITEM_TYPES, throwingView, throwingProject] })

  await screen.findByRole('heading', { level: 3, name: 'Broken view' })
  expect(
    screen.getByRole('heading', { level: 3, name: 'Broken project' }),
  ).toBeTruthy()
  expect(screen.getByText('Hi')).toBeTruthy()
  expect(
    screen.getAllByText(en.studentLesson.unsupported).length,
  ).toBeGreaterThanOrEqual(2)
  // the h1, the notice and the back link stay
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Present Simple',
  )
  expect(screen.getByText(en.lessonPreview.notice)).toBeTruthy()
  expect(
    screen.getByRole('link', { name: 'Back: Present Simple' }),
  ).toBeTruthy()
  // nothing of the item is logged
  const text = logged.mock.calls
    .flat()
    .map((arg) =>
      arg instanceof Error ? `${arg.message}${arg.stack}` : String(arg),
    )
    .join('\n')
  expect(text).not.toContain(secret)
  logged.mockRestore()
})

test('[web-content-items/R22-S8] While held the page shows the h1, the notice and "Loading…" only', async () => {
  const held = gate(() => Response.json([part('p1', 'Warm-up', 1)]))
  backend({ [paths.parts]: held.route })
  open(ADDRESS)

  await screen.findByText(en.ui.loading)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lesson')
  expect(screen.getByText(en.lessonPreview.notice)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByText(en.studentLesson.empty)).toBeNull()
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()

  // with the router-state title the h1 names the lesson at once
  cleanup()
  open()
  await screen.findByText(en.ui.loading)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Present Simple',
  )
  await held.release()
})

test('[web-content-items/R22-S8] A failed or malformed load shows the alert and "Try again"; a pending retry keeps label and focus, a success focuses the h1', async () => {
  for (const failedParts of [failing, () => Response.json({ not: 'a list' })]) {
    backend({ [paths.parts]: failedParts })
    const view = open()
    await screen.findByText(en.parts.loadFailed)
    expect(screen.getByRole('alert').textContent).toContain(en.parts.loadFailed)
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    expect(screen.getByText(en.lessonPreview.notice)).toBeTruthy()

    // a held retry: label kept, aria-disabled, one request, focus stays
    const held = gate(() => Response.json([part('p1', 'Warm-up', 1)]))
    backend({ [paths.parts]: held.route })
    const before = calls(paths.parts).length
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    fireEvent.click(tryAgain())
    expect(calls(paths.parts).length - before).toBe(1)
    expect(tryAgain().textContent).toBe(en.ui.tryAgain)
    expect(document.activeElement).toBe(tryAgain())

    // a failed retry keeps the alert and the focus on the button
    cleanup()
    fetchMock.mockReset()
    backend({ [paths.parts]: failedParts })
    open()
    await screen.findByText(en.parts.loadFailed)
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(document.activeElement).toBe(tryAgain())

    // a successful retry shows the lesson and focuses the h1
    backend()
    fireEvent.click(tryAgain())
    await screen.findByText('Warm-up')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1 }),
    )
    view.unmount()
    cleanup()
    fetchMock.mockReset()
  }
})

test("[web-content-items/R22-S8] A course request failing with a server error is tolerated: no alert, the item's text and inputs carry no lang", async () => {
  const freeText = item('i3', 'free-text', null, {
    prompt: 'Describe your day.',
  })
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    backend({
      [paths.course]: failing,
      [paths.items('p1')]: () => Response.json([theory, freeText]),
    })
    const view = open(ADDRESS)

    await screen.findByText('Warm-up')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('hello')).toBeTruthy()
    const gapInput = await screen.findByRole('textbox', {
      name: copy.items.gapFill.gapLabel.replace('{{number}}', '1'),
    })
    const answerField = await screen.findByRole('textbox', {
      name: copy.items.freeText.view.answerLabel,
    })
    // no content language: neither the element nor an ancestor below <html> has a `lang`
    const noLang = '[lang]:not(html)'
    expect(screen.getByText('hello').closest(noLang)).toBeNull()
    expect(screen.getByText('Describe your day.').closest(noLang)).toBeNull()
    expect(answerField.closest(noLang)).toBeNull()
    expect(screen.getByText(/I have a/).closest(noLang)).toBeNull()
    expect(gapInput.closest(noLang)).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R22-S9] A lesson missing from the list, a 404 of the parts or the course, is the not-found state', async () => {
  const cases: Record<string, Record<string, Route>> = {
    list: { [paths.lessons]: () => Response.json([]) },
    parts: { [paths.parts]: () => problem(404, 'NOT_FOUND') },
    course: { [paths.course]: () => problem(404, 'NOT_FOUND') },
  }
  for (const routes of Object.values(cases)) {
    backend(routes)
    const view = open()
    await screen.findByText(en.parts.lessonNotFound)
    expect(screen.getByRole('alert').textContent).toContain(
      en.parts.lessonNotFound,
    )
    // the h1 reads "Lesson" also when the state held a title
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lesson')
    expect(screen.queryByText('Present Simple')).toBeNull()
    expect(
      screen
        .getByRole('link', { name: en.parts.toCourse })
        .getAttribute('href'),
    ).toBe('/teacher/courses/c1')
    expect(screen.queryByText(en.lessonPreview.notice)).toBeNull()
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
    // the back link above the h1 stays on a wide screen
    expect(screen.getByRole('link', { name: /^Back:/ })).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R22-S9] A retry that answers 404 shows the not-found state with focus on the h1', async () => {
  backend({ [paths.parts]: failing })
  open()
  await screen.findByText(en.parts.loadFailed)
  backend({ [paths.parts]: () => problem(404, 'NOT_FOUND') })
  tryAgain().focus()
  fireEvent.click(tryAgain())
  await screen.findByText(en.parts.lessonNotFound)
  await waitForFocus(() => screen.getByRole('heading', { level: 1 }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lesson')
})

test('[web-content-items/R22-S10] One part loading shows its heading and "Loading…" while the others show', async () => {
  const held = gate(() => Response.json([theory]))
  backend({
    [paths.parts]: () =>
      Response.json([
        part('p1', 'One', 1),
        part('p2', 'Two', 2),
        part('p3', 'Three', 3),
      ]),
    [paths.items('p2')]: held.route,
    [paths.items('p3')]: () => Response.json([gap('i3')]),
  })
  open()

  await screen.findByRole('textbox')
  const two = screen.getByRole('heading', { level: 2, name: 'Two' })
  expect(within(two.closest('section')!).getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByText(en.parts.loadFailed)).toBeNull()
  await held.release()
  await waitFor(() =>
    expect(within(two.closest('section')!).getByText('Hello')).toBeTruthy(),
  )
})

test('[web-content-items/R22-S10] A failed part has its own "Try again": pending keeps label and focus, success focuses the part heading', async () => {
  const parts = () =>
    Response.json([part('p1', 'One', 1), part('p2', 'Two', 2)])
  backend({
    [paths.parts]: parts,
    [paths.items('p1')]: () => Response.json([theory]),
    [paths.items('p2')]: failing,
  })
  open()

  await screen.findByText(en.items.loadFailed)
  expect(screen.queryByText(en.parts.loadFailed)).toBeNull()
  expect(screen.getByText('Hello')).toBeTruthy()

  const held = gate(() => Response.json([gap('i2')]))
  backend({
    [paths.parts]: parts,
    [paths.items('p1')]: () => Response.json([theory]),
    [paths.items('p2')]: held.route,
  })
  const before = calls(paths.items('p2')).length
  tryAgain().focus()
  fireEvent.click(tryAgain())
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
  )
  fireEvent.click(tryAgain())
  expect(calls(paths.items('p2')).length - before).toBe(1)
  expect(tryAgain().textContent).toBe(en.ui.tryAgain)
  expect(document.activeElement).toBe(tryAgain())

  await held.release()
  await screen.findByRole('textbox')
  const two = screen.getByRole('heading', { level: 2, name: 'Two' })
  expect(two.getAttribute('tabindex')).toBe('-1')
  expect(document.activeElement).toBe(two)
  expect(document.activeElement).not.toBe(document.body)
})

test('[web-content-items/R22-S10] A failed part retry whose part is gone from the list focuses the h1, and one that 404s while listed stays failed', async () => {
  // the part is dropped when the list no longer holds it (D20)
  const listed = vi.fn(() =>
    Response.json([part('p1', 'One', 1), part('p2', 'Two', 2)]),
  )
  backend({
    [paths.parts]: listed,
    [paths.items('p2')]: failing,
  })
  open()
  await screen.findByText(en.items.loadFailed)
  listed.mockImplementation(() => Response.json([part('p1', 'One', 1)]))
  backend({
    [paths.parts]: listed,
    [paths.items('p2')]: () => problem(404, 'NOT_FOUND'),
  })
  tryAgain().focus()
  fireEvent.click(tryAgain())
  await waitFor(() =>
    expect(screen.queryByRole('heading', { level: 2, name: 'Two' })).toBeNull(),
  )
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  expect(screen.getByText('Hello')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()

  // while the list still holds it, the part stays failed and focus stays (D21)
  cleanup()
  fetchMock.mockReset()
  backend({ [paths.items('p2')]: failing })
  open()
  await screen.findByText(en.items.loadFailed)
  backend({ [paths.items('p2')]: () => problem(404, 'NOT_FOUND') })
  tryAgain().focus()
  fireEvent.click(tryAgain())
  await waitFor(() =>
    expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
  )
  expect(screen.getByText(en.items.loadFailed)).toBeTruthy()
  expect(document.activeElement).toBe(tryAgain())
})

test('[web-content-items/R22-S10] An items 404 reads the parts again: the part is dropped, or the lesson is not found', async () => {
  const three = () =>
    Response.json([
      part('p1', 'One', 1),
      part('p2', 'Two', 2),
      part('p3', 'Three', 3),
    ])
  // the part is no longer in the list: dropped, no error
  let reads = 0
  backend({
    [paths.parts]: () => {
      reads += 1
      return reads === 1
        ? three()
        : Response.json([part('p1', 'One', 1), part('p2', 'Two', 2)])
    },
    [paths.items('p3')]: () => problem(404, 'NOT_FOUND'),
  })
  const view = open()
  await screen.findByRole('heading', { level: 2, name: 'Two' })
  await waitFor(() =>
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Three' }),
    ).toBeNull(),
  )
  expect(screen.getByRole('heading', { level: 2, name: 'One' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  view.unmount()
  fetchMock.mockReset()

  // the parts read answers 404: the lesson is gone
  reads = 0
  backend({
    [paths.parts]: () => {
      reads += 1
      return reads === 1 ? three() : problem(404, 'NOT_FOUND')
    },
    [paths.items('p3')]: () => problem(404, 'NOT_FOUND'),
  })
  open()
  await screen.findByText(en.parts.lessonNotFound)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lesson')
})

test('[web-content-items/R22-S11] The content language is the target language, else the instruction language; the UI text keeps the UI language', async () => {
  for (const [target, expected] of [
    ['en', 'en'],
    [null, 'ru'],
  ] as const) {
    backend({ [paths.course]: () => Response.json(course(target)) })
    const view = open()
    await screen.findByText('Warm-up')
    await screen.findByRole('textbox')
    expect(screen.getByRole('textbox').getAttribute('lang')).toBe(expected)
    expect(
      screen.getByText('hello').closest('[lang]')!.getAttribute('lang'),
    ).toBe(expected)
    for (const text of screen.getAllByText(/I have a/)) {
      expect(text.closest('[lang]')!.getAttribute('lang')).toBe(expected)
    }
    // the notice and the headings are in the UI language
    expect(
      screen
        .getByText(en.lessonPreview.notice)
        .closest('[lang]')
        ?.getAttribute('lang') ?? 'en',
    ).toBe('en')
    expect(
      screen.getByText('Warm-up').closest('[lang]')?.getAttribute('lang') ??
        'en',
    ).toBe('en')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-content-items/R22-S12] The title bar of a phone wraps a long title and nothing is clipped by CSS', async () => {
  // the 360 and 320 px measures are made in the browser (lessonPreview.spec.ts)
  const long = 'x'.repeat(200)
  backend({
    [paths.lessons]: () =>
      Response.json([{ id: 'l1', title: long, position: 1 }]),
  })
  open(ADDRESS, { wide: false })
  await screen.findByText('Warm-up')
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(long)
  expect(screen.getByRole('button', { name: `Back: ${long}` })).toBeTruthy()
})

// ---------------------------------------------------------------- review round 1

test('[web-content-items/R21-S4] Opened directly, reloaded, or with an empty or non-string title in the state, the h1 reads the generic name until the lesson list answers and no focus moves', async () => {
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    const entries = [
      ADDRESS,
      { pathname: ADDRESS, state: { title: '', courseTitle: '', userId: '1' } },
      { pathname: ADDRESS, state: { title: 42, courseTitle: 42, userId: '1' } },
    ]
    // the last entry, the same address opened again, is the reload
    for (const entry of [...entries, ADDRESS]) {
      const held = gate(() => Response.json(lessons))
      backend({ [paths.lessons]: held.route })
      const view = open(entry, { wide: false })
      await screen.findByText(copy.ui.loading)
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        copy.parts.pageTitleFallback,
      )
      await held.release()
      await screen.findByText('Warm-up')
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        'Present Simple',
      )
      // the load moved no focus
      expect(document.activeElement).toBe(document.body)
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-content-items/R21-S9] A page load failure keeps the lesson title and the course title in the back button and the parent line', async () => {
  backend({ [paths.parts]: failing })
  open(ADDRESS, { wide: false })
  await screen.findByText(en.parts.loadFailed)
  expect(
    screen.getByRole('button', { name: 'Back: Present Simple' }),
  ).toBeTruthy()
  expect(within(main()).getByText('English B1')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Present Simple',
  )
  cleanup()
  fetchMock.mockReset()

  // wide: the back link names the lesson
  backend({ [paths.parts]: failing })
  open(ADDRESS)
  await screen.findByText(en.parts.loadFailed)
  expect(
    screen.getByRole('link', { name: 'Back: Present Simple' }),
  ).toBeTruthy()
  cleanup()
  fetchMock.mockReset()

  // the lessons request failing leaves the generic lesson name, the course title stays
  backend({ [paths.lessons]: failing })
  open(ADDRESS, { wide: false })
  await screen.findByText(en.parts.loadFailed)
  expect(screen.getByRole('button', { name: 'Back: Lesson' })).toBeTruthy()
  expect(within(main()).getByText('English B1')).toBeTruthy()
})

// The lesson page is opened at `?item=i2`, the preview follows it in the history.
// `fromPreview` starts at the lesson page alone: the test presses "Preview" itself.
function openAfterLesson({
  wide = true,
  fromPreview = false,
}: { wide?: boolean; fromPreview?: boolean } = {}) {
  setWide(wide)
  // The browser's Back button: one step back in the memory history.
  function Back() {
    const navigate = useNavigate()
    return (
      <button
        type="button"
        data-testid="history-back"
        onClick={() => void navigate(-1)}
      />
    )
  }
  const view = render(
    <MemoryRouter
      initialEntries={
        fromPreview
          ? [`${LESSON_ADDRESS}?item=i2`]
          : [`${LESSON_ADDRESS}?item=i2`, fromLink]
      }
      initialIndex={fromPreview ? 0 : 1}
    >
      <App />
      <Where />
      <Back />
    </MemoryRouter>,
    { onCaughtError },
  )
  return {
    view,
    back: () => fireEvent.click(screen.getByTestId('history-back')),
  }
}

test('[web-content-items/R21-S8] The back link opens the lesson page with focus on its heading and no selection; the browser Back returns to ?item=i2', async () => {
  // run 1: the link
  backend()
  openAfterLesson()
  await screen.findByText('Warm-up')
  fireEvent.click(screen.getByRole('link', { name: 'Back: Present Simple' }))
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(LESSON_ADDRESS),
  )
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: 'Present Simple' }),
    ),
  )
  expect(screen.getByTestId('where').textContent).not.toContain('item=')
  cleanup()
  fetchMock.mockReset()

  // run 2: the browser's Back, after "Preview" was pressed on the lesson page at ?item=i2
  backend()
  const { back } = openAfterLesson({ fromPreview: true })
  fireEvent.click(
    await screen.findByRole('link', { name: 'Preview: Present Simple' }),
  )
  await screen.findByText('Warm-up')
  expect(screen.getByTestId('where').textContent).toBe(ADDRESS)
  back()
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(
      `${LESSON_ADDRESS}?item=i2`,
    ),
  )
})

test('[web-content-items/R21-S9] The phone back button opens the lesson page with focus on its heading and no selection; the browser Back returns to ?item=i2', async () => {
  backend()
  openAfterLesson({ wide: false })
  await screen.findByText('Warm-up')
  fireEvent.click(screen.getByRole('button', { name: 'Back: Present Simple' }))
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(LESSON_ADDRESS),
  )
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: 'Present Simple' }),
    ),
  )
  cleanup()
  fetchMock.mockReset()

  backend()
  // The phone's lesson page at ?item=i2 shows the editor, with no "Preview": press it wide,
  // then narrow the window, so the browser's Back lands on the phone layout.
  const { back } = openAfterLesson({ fromPreview: true })
  fireEvent.click(
    await screen.findByRole('link', { name: 'Preview: Present Simple' }),
  )
  await screen.findByText('Warm-up')
  expect(screen.getByTestId('where').textContent).toBe(ADDRESS)
  act(() => setWide(false))
  back()
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toBe(
      `${LESSON_ADDRESS}?item=i2`,
    ),
  )
})

test('[web-content-items/R22-S3] The notice carries the info icon, not another tone', async () => {
  backend()
  open(ADDRESS)
  const notice = (await screen.findByText(en.lessonPreview.notice)).closest(
    '[role="status"]',
  )!
  expect(
    notice.querySelector('svg path[d="M10 9v4.5M10 6.5v.01"]'),
  ).not.toBeNull()
  // the check mark of the success tone and the alert triangle are absent
  expect(notice.querySelectorAll('svg')).toHaveLength(1)
})

test("[web-client/R49-S2] The preview takes nothing from another teacher's state or a state without a user id", async () => {
  // given the state the "Preview" link of the lesson page wrote for teacher A
  backend()
  const probe: { state?: unknown } = {}
  function StateProbe() {
    const { pathname, state } = useLocation()
    useLayoutEffect(() => {
      if (pathname === ADDRESS) probe.state = state
    })
    return null
  }
  setWide(true)
  render(
    <MemoryRouter initialEntries={[LESSON_ADDRESS]}>
      <App />
      <StateProbe />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('link', {
      name: en.lessonPreview.actionFor.replace('{{title}}', 'Present Simple'),
    }),
  )
  await waitFor(() => expect(probe.state).toEqual(fromLink.state))
  cleanup()
  const written = probe.state as Record<string, unknown>
  const unstamped = { ...written }
  delete unstamped.userId
  const teacherB = () =>
    Response.json({
      id: '2',
      name: 'Boris Petrov',
      email: 'b@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
      nativeLanguage: 'en',
    })
  const heading = () => screen.getByRole('heading', { level: 1 })
  const parent = () => heading().previousElementSibling?.textContent

  for (const [state, me, status] of [
    [written, teacherB, 404],
    [unstamped, undefined, 200],
  ] as const) {
    // when the page is mounted with it and its requests are held
    const answer = (body: unknown) => () =>
      status === 404 ? problem(404, 'NOT_FOUND') : Response.json(body)
    const courseHeld = gate(answer(course()))
    const lessonsHeld = gate(answer(lessons))
    const partsHeld = gate(answer([part('p1', 'Warm-up', 1)]))
    backend({
      ...(me ? { me } : {}),
      [paths.course]: courseHeld.route,
      [paths.lessons]: lessonsHeld.route,
      [paths.parts]: partsHeld.route,
    })
    const view = open({ pathname: ADDRESS, state }, { wide: false })
    await h1('Lesson')

    // then nothing of the state shows
    const expectGeneric = () => {
      expect(heading().textContent).toBe('Lesson')
      expect(screen.getByRole('button', { name: 'Back: Lesson' })).toBeTruthy()
      expect(parent()).toBe('Course')
      expect(document.body.innerHTML).not.toContain('Present Simple')
      expect(document.body.innerHTML).not.toContain('English B1')
    }
    expectGeneric()

    courseHeld.release()
    lessonsHeld.release()
    partsHeld.release()
    if (status === 404) {
      await screen.findByRole('alert')
      expectGeneric()
    } else {
      await h1('Present Simple')
      await waitFor(() => expect(parent()).toBe('English B1'))
      expect(
        screen.getByRole('button', { name: 'Back: Present Simple' }),
      ).toBeTruthy()
    }
    view.unmount()
  }
})

test.each([
  ['page success', 'page', () => Response.json(oneAndTwo())],
  ['page 404', 'page', () => problem(404, 'NOT_FOUND')],
  ['part success', 'part', () => Response.json([gap('i2')])],
  ['part gone', 'part', () => problem(404, 'NOT_FOUND')],
] as const)(
  '[web-content-items/R22-S13] A retry on the preview leaves focus where the teacher moved it (%s)',
  async (run, retried, answer) => {
    // given a failed page load or a failed part, and a held retry
    const path = retried === 'page' ? paths.parts : paths.items('p2')
    const parts = () => Response.json(oneAndTwo())
    backend({ [paths.parts]: parts, [path]: failing })
    open()
    await screen.findByRole('alert')
    const held = gate(answer)
    backend({
      [paths.parts]:
        run === 'part gone'
          ? () => Response.json(oneAndTwo().slice(0, 1))
          : parts,
      [path]: held.route,
    })

    // when the teacher moves to the back link before the answer
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    const back = screen.getByRole('link', { name: 'Back: Present Simple' })
    back.focus()
    await held.release()

    // then focus stays there and the answer is shown
    if (run === 'page success') {
      await screen.findByRole('heading', { level: 2, name: 'Two' })
    } else if (run === 'page 404') {
      await screen.findByText(en.parts.lessonNotFound)
    } else if (run === 'part success') {
      await screen.findByRole('textbox')
    } else {
      await waitFor(() =>
        expect(
          screen.queryByRole('heading', { level: 2, name: 'Two' }),
        ).toBeNull(),
      )
      expect(
        screen.getByRole('heading', { level: 2, name: 'One' }),
      ).toBeTruthy()
    }
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    expect(document.activeElement).toBe(back)
  },
)

// The router state still holds the title the lesson had when "Preview" was pressed.
const oldTitleEntry = {
  pathname: ADDRESS,
  state: { title: 'Old', courseTitle: 'English B1', userId: '1' },
}
const renamed = () => Response.json([{ id: 'l1', title: 'New', position: 1 }])
const headingText = () => screen.getByRole('heading', { level: 1 }).textContent

test.each([
  ['a wide screen', true, 'link'],
  ['a phone', false, 'button'],
] as const)(
  '[web-content-items/R21-S11] The loaded lesson title replaces the old title of the router state once the page has loaded: %s',
  async (_run, wide, back) => {
    // given the lesson renamed to "New" and the three requests held
    const held = [
      gate(() => Response.json(course())),
      gate(renamed),
      gate(() => Response.json([part('p1', 'Warm-up', 1)])),
    ]
    backend({
      [paths.course]: held[0].route,
      [paths.lessons]: held[1].route,
      [paths.parts]: held[2].route,
    })
    open(oldTitleEntry, { wide })
    await screen.findByText(en.ui.loading)
    expect(headingText()).toBe('Old')

    // when they answer
    for (const request of held) await request.release()
    await screen.findByText('Warm-up')

    // then the loaded title names the heading and the way back, silently
    expect(headingText()).toBe('New')
    expect(screen.getByRole(back, { name: 'Back: New' })).toBeTruthy()
    if (!wide) expect(within(main()).getByText('English B1')).toBeTruthy()
    expect(
      [
        ...screen.queryAllByRole('status'),
        ...screen.queryAllByRole('alert'),
      ].filter((region) => region.textContent?.includes('New')),
    ).toEqual([])
    expect(document.activeElement).toBe(document.body)
  },
)

test.each([
  ['the course request fails', paths.course, 'New', 'Warm-up'],
  ['the parts request fails', paths.parts, 'New', en.parts.loadFailed],
  ['the lessons request fails', paths.lessons, 'Old', en.parts.loadFailed],
])(
  '[web-content-items/R21-S11] With a failed load the heading takes the loaded title if the lesson list answered: %s',
  async (_run, path, expected, shown) => {
    // given one request answering 500
    backend({ [paths.lessons]: renamed, [path]: failing })

    // when the page has loaded
    open(oldTitleEntry)
    await screen.findByText(shown)

    // then
    expect(headingText()).toBe(expected)
  },
)

test('[web-content-items/R22-S14] Items hidden from students are left out of the preview, also after a part\'s "Try again"', async () => {
  const hidden = (id: string, title: string, text: string) => ({
    ...item(id, 'theory', title, { text }),
    teacherOnly: true,
  })
  const parts = () =>
    Response.json([
      part('p1', 'Warm-up', 1),
      part('p2', 'Notes', 2),
      part('p3', 'Practice', 3),
    ])
  const routes = {
    [paths.parts]: parts,
    [paths.items('p1')]: () =>
      Response.json([
        theory,
        hidden('h1', 'Teacher note', 'Do not read aloud.'),
      ]),
    [paths.items('p2')]: () =>
      Response.json([hidden('h2', 'Answers', 'Key: cat.')]),
    [paths.items('p3')]: () => Response.json([gap('i3')]),
  }
  backend(routes)
  const view = open()

  await screen.findByRole('textbox')
  // neither the hidden titles nor their texts are in the DOM, in text or in an attribute
  const absent = () => {
    for (const text of [
      'Teacher note',
      'Do not read aloud.',
      'Answers',
      'Key: cat.',
    ]) {
      expect(document.body.innerHTML).not.toContain(text)
    }
  }
  await screen.findByText('Hello')
  absent()
  const sections = screen
    .getAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent)
  expect(sections).toEqual(['Warm-up', 'Notes', 'Practice'])
  const notes = screen.getByRole('heading', { level: 2, name: 'Notes' })
  expect(
    within(notes.closest('section')!).getByText(en.studentLesson.partEmpty),
  ).toBeTruthy()
  // the requests are those of R22-S1: each once, nothing else
  expect(
    fetchMock.mock.calls
      .map((call) => String(call[0]).split('?')[0].replace('/api/', ''))
      .sort(),
  ).toEqual(
    [
      'me',
      paths.course,
      paths.lessons,
      paths.parts,
      ...['p1', 'p2', 'p3'].map(paths.items),
    ].sort(),
  )
  view.unmount()
  fetchMock.mockReset()

  // and a retried part shows only the item that is not hidden
  backend({ ...routes, [paths.items('p1')]: failing })
  open()
  await screen.findByText(en.items.loadFailed)
  backend(routes)
  fireEvent.click(tryAgain())
  await screen.findByText('Hello')
  absent()
})

// ---------------------------------------------------------------- hidden parts

const hiddenLine = () => screen.queryByText(en.lessonPreview.hiddenParts)
const headingNames = () =>
  screen.getAllByRole('heading').map((heading) => heading.textContent)

test.each([
  ['en', false],
  ['en', true],
  ['ru', false],
  ['ru', true],
] as const)(
  '[web-content-items/R22-S15] Hidden parts are left out with one line (%s, items of the hidden part failing: %s)',
  async (language, fails) => {
    // given a visible "Warm-up", a hidden "Page 1" with items and a visible empty "Notes"
    await setUiLanguage(language)
    const copy = language === 'ru' ? ru : en
    backend({
      [paths.parts]: () =>
        Response.json([
          part('p1', 'Warm-up', 1),
          { ...part('p2', 'Page 1', 2), hidden: true },
          { ...part('p3', 'Notes', 3), hidden: false },
        ]),
      [paths.items('p2')]: fails
        ? failing
        : () =>
            Response.json([item('i9', 'theory', 'Secret', { text: 'Zzz.' })]),
      [paths.items('p3')]: () => Response.json([]),
    })

    // when the preview page is shown
    open()
    await screen.findByText(copy.studentLesson.partEmpty)
    await screen.findByText('hello')
    await act(async () => undefined)

    // then one muted line stands under the notice, with no live region role
    const lines = screen.getAllByText(copy.lessonPreview.hiddenParts)
    expect(lines).toHaveLength(1)
    const line = lines[0]
    expect(line.closest('[role="status"], [role="alert"]')).toBeNull()
    expect(line.classList.contains(textStyles.text)).toBe(true)
    expect(line.classList.contains(textStyles.body)).toBe(false)
    const notice = screen.getByText(copy.lessonPreview.notice)
    expect(
      notice.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      line.compareDocumentPosition(
        screen.getByRole('heading', { level: 2, name: 'Warm-up' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // and nothing of "Page 1" is in the DOM, the others keep their order
    expect(document.body.innerHTML).not.toContain('Page 1')
    expect(document.body.innerHTML).not.toContain('Secret')
    expect(document.body.innerHTML).not.toContain('Zzz')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      headingNames().filter((name) => name === 'Warm-up' || name === 'Notes'),
    ).toEqual(['Warm-up', 'Notes'])
    // and the requests are those of R22-S1: one of each kind, a hidden part included
    for (const path of [
      paths.course,
      paths.lessons,
      paths.parts,
      paths.items('p1'),
      paths.items('p2'),
      paths.items('p3'),
    ]) {
      expect(calls(path), path).toHaveLength(1)
    }
  },
)

test('[web-content-items/R22-S16] All parts hidden shows the line and then the empty text', async () => {
  // given every part hidden
  backend({
    [paths.parts]: () =>
      Response.json(oneAndTwo().map((p) => ({ ...p, hidden: true }))),
    [paths.items('p1')]: () => Response.json([theory]),
    [paths.items('p2')]: () => Response.json([gap('i2')]),
  })

  // when the preview page is shown
  open()
  const empty = await screen.findByText(en.studentLesson.empty)

  // then the line comes first and no part is shown
  const line = screen.getByText(en.lessonPreview.hiddenParts)
  expect(
    line.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryAllByRole('heading', { level: 2 })).toEqual([])
})

test('[web-content-items/R22-S16] With no hidden part there is no line, also while loading and on error', async () => {
  // given a lesson with no hidden part, its parts request held
  const held = gate(() => Response.json(oneAndTwo()))
  backend({
    [paths.parts]: held.route,
    [paths.items('p1')]: () => Response.json([theory]),
    [paths.items('p2')]: () => Response.json([]),
  })
  open()

  // when it loads and then is shown
  await screen.findByText(en.ui.loading)
  // then no line
  expect(hiddenLine()).toBeNull()
  held.release()
  await screen.findByText('hello')
  expect(hiddenLine()).toBeNull()
  cleanup()

  // and none with the load error
  backend({ [paths.parts]: failing })
  open()
  await screen.findByText(en.parts.loadFailed)
  expect(hiddenLine()).toBeNull()
})

test('[web-content-items/R22-S17] A part shown elsewhere appears after a reload', async () => {
  // given the preview loaded with a hidden part
  let hidden = true
  backend({
    [paths.parts]: () =>
      Response.json([
        part('p1', 'Warm-up', 1),
        { ...part('p2', 'Practice', 2), hidden },
      ]),
  })
  const view = open()
  await screen.findByText('hello')
  expect(hiddenLine()).toBeTruthy()

  // when another tab shows it and the page stays open
  hidden = false
  await act(async () => undefined)

  // then it is still left out and the parts were read once
  expect(screen.queryByRole('heading', { name: 'Practice' })).toBeNull()
  expect(calls(paths.parts)).toHaveLength(1)

  // and after a reload the part and its items are shown and the line is gone
  view.unmount()
  open()
  await screen.findByRole('heading', { level: 2, name: 'Practice' })
  await screen.findByRole('textbox', { name: 'Gap 1' })
  expect(hiddenLine()).toBeNull()
})
