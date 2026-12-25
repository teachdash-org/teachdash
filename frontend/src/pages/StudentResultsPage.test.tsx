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
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { onCaughtError } from '../caughtError'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { dropdownEntry } from '../items/dropdown/entry'
import { gapFillEntry } from '../items/gapFill/entry'
import { theoryEntry } from '../items/theory/entry'
import { setWide } from '../test-viewport'
import { waitForFocus } from '../test-focus'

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

const course = (target: string | null = 'en', instruction = 'ru') => ({
  id: 'c1',
  title: 'English B1',
  instructionLanguage: instruction,
  targetLanguage: target,
})

const gapPayload = {
  segments: [
    { type: 'text', text: 'The ' },
    { type: 'gap', answers: ['cat', 'kitty'] },
    { type: 'text', text: ' and the ' },
    { type: 'gap', answers: ['mat'] },
  ],
}

function entry(
  itemId: string,
  type: string,
  title: string | null,
  extra: Record<string, unknown> = {},
) {
  return {
    itemId,
    result: 'wrong',
    answer: ['kitty', 'dog'],
    submittedAt: '2026-12-02T10:00:00Z',
    itemChanged: false,
    acceptedAnswers: [[], ['mat']],
    marks: ['correct', 'wrong'],
    checkedAt: null,
    comment: null,
    commentedAt: null,
    previous: null,
    item: { type, title, payload: gapPayload },
    ...extra,
  }
}
const cats = entry('i1', 'gap-fill', 'Cats')

const paths = {
  course: 'teacher/courses/c1',
  answers: 'teacher/courses/c1/students/s1/lessons/l1/answers',
  list: 'teacher/courses/c1/students/s1/answers/unchecked',
}
const ADDRESS = '/teacher/courses/c1/students/s1/lessons/l1'
const STUDENT_ADDRESS = '/teacher/courses/c1/students/s1'

// Every route answers its default unless the test replaces it.
function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
  const all: Record<string, Route> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    [paths.course]: () => Response.json(course()),
    [paths.answers]: () => Response.json([cats]),
    [paths.list]: () => Response.json([]),
    // the student's lessons page's progress request; nothing to show
    'teacher/courses/c1/students/s1/progress': () =>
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
  state: {
    lessonTitle: 'Greetings',
    studentName: 'Anna Smith',
    userId: '1',
  },
}

function open(
  entryPoint: string | { pathname: string; state: unknown } = fromLink,
  { wide = true, types }: { wide?: boolean; types?: AnyItemTypeEntry[] } = {},
) {
  setWide(wide)
  const app = (
    <MemoryRouter initialEntries={[entryPoint]}>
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
const h2s = () =>
  screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)

test('[web-course-students/R5-S4] A pasted address has no names: the h1 reads "Results" and the back link "Back: Lessons"', async () => {
  backend()
  open(ADDRESS)
  await h1('Results')
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  const back = screen.getByRole('link', { name: 'Back: Lessons' })
  expect(back.getAttribute('href')).toBe(STUDENT_ADDRESS)
  expect(calls(paths.answers)).toHaveLength(1)
  expect(calls(paths.course)).toHaveLength(1)
  expect(calls(paths.list)).toHaveLength(1)
  // a first load moves no focus
  expect(document.activeElement).not.toBe(
    screen.getByRole('heading', { level: 1 }),
  )
})

test('[web-course-students/R5-S4] The link state names the lesson and the student', async () => {
  backend()
  open()
  await h1('Results: Greetings')
  const back = screen.getByRole('link', { name: 'Back: Anna Smith' })
  expect(back.getAttribute('href')).toBe(STUDENT_ADDRESS)
  expect(screen.queryByRole('table')).toBeNull()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
})

test('[web-course-students/R5-S4] Each key of the state is read on its own: a missing, empty or non-string value is ignored', async () => {
  const cases: [unknown, string, string][] = [
    [{ studentName: 'Anna Smith' }, 'Results', 'Back: Anna Smith'],
    [{ lessonTitle: 'Greetings' }, 'Results: Greetings', 'Back: Lessons'],
    [{ lessonTitle: '', studentName: '' }, 'Results', 'Back: Lessons'],
    [{ lessonTitle: 7, studentName: ['Anna'] }, 'Results', 'Back: Lessons'],
    [
      { lessonTitle: null, studentName: 'Anna Smith' },
      'Results',
      'Back: Anna Smith',
    ],
    ['Greetings', 'Results', 'Back: Lessons'],
    [null, 'Results', 'Back: Lessons'],
  ]
  for (const [state, heading, back] of cases) {
    backend()
    const own =
      typeof state === 'object' && state !== null
        ? { ...state, userId: '1' }
        : state
    const view = open({ pathname: ADDRESS, state: own })
    await h1(heading)
    expect(screen.getByRole('link', { name: back })).toBeTruthy()
    view.unmount()
  }
})

test('[web-course-students/R5-S4] Below 64rem the title bar holds the back button and the parent line, and the page body no back link', async () => {
  backend()
  open({ pathname: ADDRESS, state: undefined }, { wide: false })
  await h1('Results')
  const back = screen.getByRole('button', { name: 'Back: Lessons' })
  expect(back).toBeTruthy()
  expect(screen.getByText(en.lessonAccess.titleFallback)).toBeTruthy()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  fireEvent.click(back)
  expect(screen.getByTestId('where').textContent).toBe(STUDENT_ADDRESS)
})

test('[web-course-students/R5-S5] While the answers load the h1, the back link and "Loading…" show and nothing else; the answer changes no title and moves no focus', async () => {
  const held = gate(() => Response.json([cats]))
  backend({ [paths.answers]: held.route })
  open()
  await h1('Results: Greetings')
  expect(screen.getByRole('link', { name: 'Back: Anna Smith' })).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByText(en.lessonResults.empty)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()

  await held.release()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  expect(screen.queryByText(en.ui.loading)).toBeNull()
  expect(
    screen.getByRole('heading', { level: 1, name: 'Results: Greetings' }),
  ).toBeTruthy()
  expect(document.activeElement).toBe(document.body)
})

test('[web-course-students/R5-S6] The load error shows the alert and a secondary "Try again"; a retry that works shows the items and focuses the h1', async () => {
  backend({ [paths.answers]: failing })
  open()
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessonResults.loadFailed,
  )
  expect(screen.getByRole('link', { name: 'Back: Anna Smith' })).toBeTruthy()
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()

  const retry = gate(() => Response.json([cats]))
  backend({ [paths.answers]: retry.route })
  const button = tryAgain()
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('true'))
  expect(button.disabled).toBe(false)
  expect(document.activeElement).toBe(button)

  await retry.release()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { level: 1, name: 'Results: Greetings' }),
  )
})

test('[web-course-students/R5-S6] A retry that fails again keeps the alert and focus on "Try again"', async () => {
  backend({ [paths.answers]: failing })
  open()
  await screen.findByRole('alert')
  const retry = gate(failing)
  backend({ [paths.answers]: retry.route })
  const button = tryAgain()
  button.focus()
  fireEvent.click(button)
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBe('true'))
  await retry.release()
  await waitFor(() => expect(button.getAttribute('aria-disabled')).toBeNull())
  expect(screen.getByRole('alert').textContent).toBe(
    en.lessonResults.loadFailed,
  )
  expect(document.activeElement).toBe(tryAgain())
})

test('[web-course-students/R5-S6] A retry answered 404 shows the not-found state and focuses the h1', async () => {
  backend({ [paths.answers]: failing })
  open()
  await screen.findByRole('alert')
  backend({ [paths.answers]: () => problem(404, 'NOT_FOUND') })
  fireEvent.click(tryAgain())
  await screen.findByText(en.lessonResults.notFound)
  await waitForFocus(() =>
    screen.getByRole('heading', { level: 1, name: 'Results' }),
  )
})

test('[web-course-students/R5-S7] A 404 of the answers is the not-found state: the alert, the link to the course, an "h1" "Results" even with a title in the state, no items', async () => {
  backend({ [paths.answers]: () => problem(404, 'NOT_FOUND') })
  open()
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessonResults.notFound,
  )
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Results')
  expect(
    screen
      .getByRole('link', { name: en.lessonAccess.toCourse })
      .getAttribute('href'),
  ).toBe('/teacher/courses/c1')
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(screen.queryByText(en.lessonResults.empty)).toBeNull()
  // no student's name, although the state holds one
  expect(screen.getByRole('link', { name: 'Back: Lessons' })).toBeTruthy()
  expect(document.body.textContent).not.toContain('Anna Smith')

  // and below 64rem the parent line and the back button
  cleanup()
  open(fromLink, { wide: false })
  await screen.findByRole('alert')
  expect(screen.getByRole('button', { name: 'Back: Lessons' })).toBeTruthy()
  expect(
    screen.getByRole('heading', { level: 1 }).previousElementSibling
      ?.textContent,
  ).toBe('Lessons')
  expect(document.body.textContent).not.toContain('Anna Smith')
})

test('[web-course-students/R5-S7] A 404 of the course shows the not-found state and none of the answered items; a first load moves no focus', async () => {
  backend({ [paths.course]: () => problem(404, 'NOT_FOUND') })
  open(ADDRESS)
  await screen.findByText(en.lessonResults.notFound)
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(document.activeElement).toBe(document.body)
})

test('[web-course-students/R5-S10] A 401 on the first request shows the login page and no results', async () => {
  backend({
    me: () => problem(401, 'UNAUTHENTICATED'),
    [paths.course]: () => problem(401, 'UNAUTHENTICATED'),
    [paths.answers]: () => problem(401, 'UNAUTHENTICATED'),
    [paths.list]: () => problem(401, 'UNAUTHENTICATED'),
  })
  open()
  await h1(en.login.title)
  expect(screen.queryByText('Cats')).toBeNull()
  expect(screen.queryByText(en.lessonResults.loadFailed)).toBeNull()
})

test('[web-course-students/R5-S10] A 401 on "Try again" shows the login page and the session-ended message', async () => {
  backend({ [paths.answers]: failing })
  open()
  await screen.findByRole('alert')
  backend({
    me: () => problem(401, 'UNAUTHENTICATED'),
    [paths.course]: () => problem(401, 'UNAUTHENTICATED'),
    [paths.answers]: () => problem(401, 'UNAUTHENTICATED'),
    [paths.list]: () => problem(401, 'UNAUTHENTICATED'),
  })
  fireEvent.click(tryAgain())
  await h1(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-course-students/R5-S8] An empty list shows the plain text "No answers yet." with no role', async () => {
  backend({ [paths.answers]: () => Response.json([]) })
  open()
  const text = await screen.findByText(en.lessonResults.empty)
  expect(text.getAttribute('role')).toBeNull()
  expect(within(text).queryByRole('img')).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  // the section "To check" stands above the text, and nothing else has a heading
  expect(h2s()).toEqual(['To check'])
  expect(
    screen.getByRole('heading', { level: 2 }).compareDocumentPosition(text) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

test('[web-course-students/R5-S12] The page reads in Russian: the h1, the back link, the states', async () => {
  await setUiLanguage('ru')
  backend({
    languages: () => Response.json([{ code: 'ru', content: false }]),
    [paths.answers]: () => Response.json([]),
  })
  open({
    pathname: ADDRESS,
    state: {
      lessonTitle: 'Приветствия',
      studentName: 'Анна Иванова',
      userId: '1',
    },
  })
  await h1('Результаты: Приветствия')
  expect(screen.getByRole('link', { name: 'Назад: Анна Иванова' })).toBeTruthy()
  expect(await screen.findByText(ru.lessonResults.empty)).toBeTruthy()
})

test("[web-course-students/R6-S4] An item with no title takes the type's catalogue name", async () => {
  backend({
    [paths.answers]: () =>
      Response.json([
        entry('a', 'video', null, { result: 'unchecked' }),
        entry('b', 'free-text', '', { result: 'unchecked', answer: 'A text' }),
        entry('c', 'x-unknown', null, { result: 'unchecked' }),
        entry('d', 'free-text', 'Describe your room', {
          result: 'unchecked',
          answer: 'Line one\n  line two',
        }),
      ]),
  })
  open()
  await screen.findByRole('heading', { level: 2, name: 'Video' })
  expect(h2s()).toEqual([
    'To check',
    'Video',
    'Written answer',
    'Other item',
    'Describe your room',
  ])
  expect(screen.queryByRole('list', { name: 'Result per gap' })).toBeNull()
  // the two written answers show the label "Sent answer" and the box with the text
  const groups = screen.getAllByRole('group', { name: 'Sent answer' })
  expect(groups.map((group) => group.textContent)).toEqual([
    'Sent answerA text',
    'Sent answerLine one\n  line two',
  ])
})

test('[web-course-students/R6-S4] In Russian the catalogue names are Russian', async () => {
  await setUiLanguage('ru')
  backend({
    languages: () => Response.json([{ code: 'ru', content: false }]),
    [paths.answers]: () =>
      Response.json([
        entry('a', 'video', null, { result: 'unchecked' }),
        entry('b', 'free-text', '', { result: 'unchecked', answer: 'A text' }),
        entry('c', 'x-unknown', null, { result: 'unchecked' }),
      ]),
  })
  open()
  await screen.findByRole('heading', { level: 2, name: 'Видео' })
  expect(h2s()).toEqual([
    'На проверку',
    'Видео',
    'Письменный ответ',
    'Другой элемент',
  ])
  expect(
    screen.getByRole('group', { name: ru.items.freeText.result.sent })
      .textContent,
  ).toBe(`${ru.items.freeText.result.sent}A text`)
})

const boom = () => {
  throw new Error('boom')
}
const stubBase = {
  names: { short: 'x', full: 'x', description: 'x' },
  icon: 'tTheory',
  initialPayload: () => ({}),
  outlineText: () => '',
  Editor: () => null,
  View: () => null,
} as const
const projectThrows: ItemTypeEntry = {
  ...stubBase,
  code: 'projectThrows',
  project: boom,
  AnswerResult: () => <p>never shown</p>,
}
const resultThrows: ItemTypeEntry = {
  ...stubBase,
  code: 'resultThrows',
  project: (payload) => payload,
  AnswerResult: boom,
}
const noResult: ItemTypeEntry = {
  ...stubBase,
  code: 'noResult',
  project: (payload) => payload,
}

test('[web-course-students/R6-S7] A failing or malformed item keeps its heading and result line between two normal items', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  backend({
    [paths.answers]: () =>
      Response.json([
        cats,
        entry('p', 'projectThrows', 'Project throws'),
        entry('r', 'resultThrows', 'Result throws'),
        entry('n', 'noResult', 'No result'),
        entry('m', 'gap-fill', 'Marks null', { marks: null }),
        entry('l', 'gap-fill', 'Marks short', { marks: ['correct'] }),
        entry('a', 'gap-fill', 'Answer odd', { answer: 'kitty' }),
        entry('z', 'gap-fill', 'Dogs', {
          result: 'correct',
          answer: ['cat', 'mat'],
          marks: ['correct', 'correct'],
          acceptedAnswers: [[], []],
        }),
      ]),
  })
  open(fromLink, {
    types: [gapFillEntry, theoryEntry, projectThrows, resultThrows, noResult],
  })
  await screen.findByRole('heading', { level: 2, name: 'Dogs' })
  expect(h2s()).toEqual([
    'To check',
    'Cats',
    'Project throws',
    'Result throws',
    'No result',
    'Marks null',
    'Marks short',
    'Answer odd',
    'Dogs',
  ])
  for (const title of ['Project throws', 'Result throws', 'No result']) {
    const section = screen.getByRole('heading', { level: 2, name: title })
      .parentElement as HTMLElement
    expect(within(section).queryByRole('list')).toBeNull()
    expect(section.textContent).toBe(`${title}Not correctAdd comment`)
  }
  for (const title of ['Marks null', 'Answer odd']) {
    const section = screen.getByRole('heading', { level: 2, name: title })
      .parentElement as HTMLElement
    expect(within(section).queryByRole('list')).toBeNull()
  }
  expect(screen.queryByRole('alert')).toBeNull()
  // the normal items keep their rows, and the page's h1 and back link are unchanged
  expect(
    screen.getAllByRole('list', { name: 'Result per gap' }),
  ).not.toHaveLength(0)
  const catsSection = screen.getByRole('heading', { level: 2, name: 'Cats' })
    .parentElement as HTMLElement
  expect(
    within(catsSection).getByRole('list', { name: 'Result per gap' }),
  ).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Results: Greetings',
  )
  expect(screen.getByRole('link', { name: 'Back: Anna Smith' })).toBeTruthy()
  logged.mockRestore()
})

test('[web-course-students/R6-S8] The answers carry the course language, the page text the UI language', async () => {
  backend({ [paths.course]: () => Response.json(course(null, 'ru')) })
  open()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  expect(document.querySelector('main [lang="ru"]')).not.toBeNull()
  expect(document.querySelector('main [lang="en"]')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Results: Greetings',
  )
  cleanup()

  await setUiLanguage('ru')
  backend({
    languages: () => Response.json([{ code: 'ru', content: false }]),
  })
  open()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  expect(document.querySelector('main [lang="en"]')).not.toBeNull()
})

test('[web-course-students/R6-S8] A failing course read leaves the items shown in the UI language and no alert', async () => {
  backend({ [paths.course]: failing })
  open()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('list', { name: 'Result per gap' })).toBeTruthy()
  // D25: the items carry no `lang` of their own; the page is in the UI language
  expect(document.querySelectorAll('main [lang]')).toHaveLength(0)
  expect(document.documentElement.lang).toBe('en')
})

test('[web-course-students/R5-S11] A student never reaches the page and no answers request is made', async () => {
  backend({}, 'STUDENT')
  open()
  await waitFor(() =>
    expect(screen.getByTestId('where').textContent).toMatch(/^\/student/),
  )
  expect(calls(paths.answers)).toHaveLength(0)
  expect(calls(paths.course)).toHaveLength(0)
  expect(calls(paths.list)).toHaveLength(0)
})

const dropdownPayload = {
  segments: [
    { type: 'text', text: 'It ' },
    { type: 'gap', options: ['is', 'was'], correct: 0 },
    { type: 'text', text: ' a ' },
    { type: 'gap', options: ['dog', 'cat'], correct: 0 },
  ],
}

test('[web-item-dropdown/R6-S8] The teacher results page shows the dropdown rows, with no content language and then with en', async () => {
  const item = entry('d', 'dropdown', 'Pick', {
    answer: [1, 0],
    marks: ['wrong', 'correct'],
    acceptedAnswers: [['is'], ['dog']],
    item: { type: 'dropdown', title: 'Pick', payload: dropdownPayload },
  })
  backend({
    [paths.course]: failing,
    [paths.answers]: () => Response.json([item]),
  })
  open(fromLink, { types: [dropdownEntry, theoryEntry] })
  const heading = await screen.findByRole('heading', {
    level: 2,
    name: 'Pick',
  })
  const section = heading.parentElement as HTMLElement
  const list = within(section).getByRole('list', { name: 'Result per gap' })
  expect(section.textContent).toContain('Not correct')
  const rows = within(list).getAllByRole('listitem')
  expect(rows[0].textContent).toBe('Not correctGap 1 wasRight answer: is')
  expect(rows[1].textContent).toBe('CorrectGap 2 dog')
  expect(document.body.textContent).not.toContain('correct":')
  // no payload `correct` in the markup either (the visible "Not correct" is text, not markup)
  const leaks = [...document.querySelectorAll('main, main *')].filter((el) =>
    el.getAttributeNames().some((name) => name.includes('correct')),
  )
  expect(leaks).toHaveLength(0)
  expect(document.querySelectorAll('main [lang]')).toHaveLength(0)
  cleanup()

  backend({
    [paths.course]: () => Response.json(course('en', 'ru')),
    [paths.answers]: () => Response.json([item]),
  })
  open(fromLink, { types: [dropdownEntry, theoryEntry] })
  const again = await screen.findByRole('heading', { level: 2, name: 'Pick' })
  const spans = within(again.parentElement as HTMLElement)
    .getAllByRole('listitem')
    .flatMap((row) => [...row.querySelectorAll('span[lang]')])
  expect(spans.map((span) => span.textContent)).toEqual(['was', 'is', 'dog'])
  expect(spans.every((span) => span.getAttribute('lang') === 'en')).toBe(true)
})

test("[web-client/R49-S2] The results page takes nothing from another teacher's state or a state without a user id", async () => {
  // given the state the "Results" link wrote for teacher A
  const lessons = 'teacher/courses/c1/students/s1/lessons'
  backend({
    [lessons]: () =>
      Response.json([
        {
          id: 'l1',
          title: 'Greetings',
          position: 1,
          open: true,
          openedAt: null,
        },
      ]),
  })
  const probe: { state?: unknown } = {}
  function StateProbe() {
    const { pathname, state } = useLocation()
    useLayoutEffect(() => {
      if (pathname === ADDRESS) probe.state = state
    })
    return null
  }
  setWide(false)
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: STUDENT_ADDRESS,
          state: { title: 'Anna Smith', userId: '1' },
        },
      ]}
    >
      <App />
      <StateProbe />
    </MemoryRouter>,
  )
  fireEvent.click(
    await screen.findByRole('link', { name: 'Results: Greetings' }),
  )
  await h1('Results: Greetings')
  expect(probe.state).toEqual(fromLink.state)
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

  for (const [state, me, status] of [
    [written, teacherB, 404],
    [unstamped, undefined, 200],
  ] as const) {
    // when the page is mounted with it and its requests are held
    const course_ = gate(() =>
      status === 404 ? problem(404, 'NOT_FOUND') : Response.json(course()),
    )
    const answers = gate(() =>
      status === 404 ? problem(404, 'NOT_FOUND') : Response.json([cats]),
    )
    backend({
      ...(me ? { me } : {}),
      [paths.course]: course_.route,
      [paths.answers]: answers.route,
    })
    const view = open({ pathname: ADDRESS, state }, { wide: false })
    await h1('Results')

    // then nothing of the state shows
    const expectGeneric = () => {
      expect(screen.getByRole('button', { name: 'Back: Lessons' })).toBeTruthy()
      expect(
        screen.getByRole('heading', { level: 1 }).previousElementSibling
          ?.textContent,
      ).toBe('Lessons')
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
        'Results',
      )
      expect(document.body.innerHTML).not.toContain('Anna Smith')
      expect(document.body.innerHTML).not.toContain('Greetings')
    }
    expectGeneric()

    // and so after the answer, as the page has no lookup
    course_.release()
    answers.release()
    if (status === 404) await screen.findByText(en.lessonResults.notFound)
    else await screen.findByRole('heading', { level: 2, name: 'Cats' })
    expectGeneric()
    view.unmount()
  }
})

test.each([
  ['success', () => Response.json([cats])],
  ['404', () => problem(404, 'NOT_FOUND')],
] as const)(
  '[web-course-students/R5-S16] A retry leaves focus where the teacher moved it (%s)',
  async (outcome, answer) => {
    // given a failed load and a held retry
    backend({ [paths.answers]: failing })
    open()
    await screen.findByRole('alert')
    const held = gate(answer)
    backend({ [paths.answers]: held.route })

    // when the teacher moves to the back link before the answer
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    const back = screen.getByRole('link', { name: 'Back: Anna Smith' })
    back.focus()
    await held.release()

    // then focus stays there and the answer is shown
    if (outcome === 'success') {
      await screen.findByRole('heading', { level: 2, name: 'Cats' })
    } else {
      await screen.findByText(en.lessonResults.notFound)
      expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
    }
    expect(document.activeElement).toBe(back)
  },
)

function unchecked(
  itemId: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    lessonId: 'l1',
    lessonTitle: 'Greetings',
    itemId,
    itemType: 'gap-fill',
    itemTitle: `Item ${itemId}`,
    submittedAt: '2026-12-02T10:00:00Z',
    ...extra,
  }
}
const many = (count: number) =>
  Array.from({ length: count }, (_, index) => unchecked(`u${index}`))
const toCheck = () =>
  screen.getByRole('heading', { level: 2, name: 'To check' })
const section = () => toCheck().parentElement as HTMLElement
const countLine = (count: number) => `Answers to check in this course: ${count}`

test.each([
  [199, countLine(199)],
  [
    200,
    'Answers to check in this course: 200 or more. The oldest 200 are shown.',
  ],
])(
  '[web-course-students/R9-S2] A list of %i entries: its count line, and every entry listed',
  async (count, line) => {
    backend({ [paths.list]: () => Response.json(many(count)) })
    open()
    expect(await screen.findByText(line)).toBeTruthy()
    expect(within(section()).getAllByRole('link')).toHaveLength(count)
  },
)

test.each([
  ['with answered items', [cats]],
  ['with no answered item', []],
])(
  '[web-course-students/R9-S3] An empty list says "Nothing to check." (%s)',
  async (_name, answers) => {
    backend({ [paths.answers]: () => Response.json(answers) })
    open()
    expect(await screen.findByText('Nothing to check.')).toBeTruthy()
    expect(screen.queryByText(/Answers to check/)).toBeNull()
    expect(within(section()).queryByRole('list')).toBeNull()
    expect(screen.queryByText(en.lessonResults.empty) === null).toBe(
      answers.length > 0,
    )
  },
)

test('[web-course-students/R9-S3] There is no section while the page is loading, failed or not found', async () => {
  const none = () =>
    expect(screen.queryByRole('heading', { name: 'To check' })).toBeNull()

  const held = gate(() => Response.json(many(1)))
  backend({ [paths.list]: held.route })
  open()
  expect(await screen.findByText(en.ui.loading)).toBeTruthy()
  await waitFor(() => expect(calls(paths.answers)).toHaveLength(1))
  none()
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  await held.release()
  await screen.findByText(countLine(1))
  cleanup()

  for (const [route, text] of [
    [failing, en.lessonResults.loadFailed],
    [() => problem(404, 'NOT_FOUND'), en.lessonResults.notFound],
  ] as const) {
    backend({ [paths.answers]: route })
    open()
    await screen.findByText(text)
    none()
    cleanup()
  }
})

test.each([
  ['fails again', failing],
  ['succeeds', () => Response.json(many(2))],
] as const)(
  '[web-course-students/R9-S4] The list cannot be loaded and its retry %s',
  async (outcome, answer) => {
    backend({ [paths.list]: failing })
    open()
    await screen.findByRole('heading', { level: 2, name: 'Cats' })
    expect(within(section()).getByRole('alert').textContent).toBe(
      'The list to check could not be loaded.',
    )
    const held = gate(answer)
    backend({ [paths.list]: held.route })
    const before = [calls(paths.answers).length, calls(paths.course).length]
    const listBefore = calls(paths.list).length
    const button = tryAgain()
    button.focus()
    fireEvent.click(button)
    await waitFor(() =>
      expect(button.getAttribute('aria-disabled')).toBe('true'),
    )
    expect(button.disabled).toBe(false)
    expect(document.activeElement).toBe(button)
    fireEvent.click(button)
    expect(calls(paths.list)).toHaveLength(listBefore + 1)
    expect([calls(paths.answers).length, calls(paths.course).length]).toEqual(
      before,
    )

    await held.release()
    if (outcome === 'fails again') {
      await waitFor(() =>
        expect(button.getAttribute('aria-disabled')).toBeNull(),
      )
      expect(within(section()).getByRole('alert')).toBeTruthy()
      expect(document.activeElement).toBe(button)
    } else {
      await screen.findByText(countLine(2))
      expect(screen.queryByRole('alert')).toBeNull()
      await waitForFocus(toCheck)
    }
  },
)

test('[web-course-students/R9-S4] A retry that succeeds leaves focus where the teacher moved it', async () => {
  backend({ [paths.list]: failing })
  open()
  await screen.findByRole('heading', { level: 2, name: 'Cats' })
  const held = gate(() => Response.json(many(1)))
  backend({ [paths.list]: held.route })
  tryAgain().focus()
  fireEvent.click(tryAgain())
  const back = screen.getByRole('link', { name: 'Back: Anna Smith' })
  back.focus()
  await held.release()
  await screen.findByText(countLine(1))
  expect(document.activeElement).toBe(back)
})

test('[web-course-students/R9-S5] A list answered 404 is the not-found state with its one alert and no items', async () => {
  backend({ [paths.list]: () => problem(404, 'NOT_FOUND') })
  open()
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.lessonResults.notFound,
  )
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
})

test('[web-course-students/R9-S5] A list answered 401 runs the session-ended flow', async () => {
  let ended = false
  backend({
    me: () => (ended ? problem(401, 'UNAUTHENTICATED') : user('TEACHER')),
    [paths.list]: () => {
      ended = true
      return problem(401, 'UNAUTHENTICATED')
    },
  })
  open()
  await h1(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-course-students/R9-S6] A link of this lesson whose item is not on the page does nothing', async () => {
  backend({ [paths.list]: () => Response.json([unchecked('gone')]) })
  open()
  const link = await screen.findByRole('link', {
    name: 'Item gone: Greetings',
  })
  link.focus()
  const requests = fetchMock.mock.calls.length
  fireEvent.click(link)
  expect(document.activeElement).toBe(link)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByTestId('where').textContent).toBe(ADDRESS)
  expect(fetchMock.mock.calls).toHaveLength(requests)
})
