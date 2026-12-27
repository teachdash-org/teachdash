import {
  act,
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
import '../../i18n'
import { App } from '../../App'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { FakeEventSource } from '../../test-eventsource'
import { setWide } from '../../test-viewport'

// A list of terms as the student and the teacher see it, and a course that is not known or
// answers late (web-item-wordlist R4), with the application's registry and the backend
// answered by `fetch` stubs.

// The real read, not the default of `test-setup.ts`.
vi.unmock('../../api/liveSessions')

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  FakeEventSource.instances = []
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('EventSource', FakeEventSource)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  setWide(true)
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type':
        status < 400 ? 'application/json' : 'application/problem+json',
    },
  })
const failing = () => json({ status: 500, code: 'INTERNAL_ERROR' }, 500)

type Route = (init?: RequestInit) => Response | Promise<Response>

// A request that stays unanswered until the test releases it.
function held() {
  let answer: (response: Response) => void = () => {}
  const wait = new Promise<Response>((resolve) => {
    answer = resolve
  })
  return {
    route: () => wait,
    release: (response: Response) => act(async () => answer(response)),
  }
}

const inTurn = (...routes: Route[]): Route => {
  let next = 0
  return (init) => routes[Math.min(next++, routes.length - 1)](init)
}

const word = (text: string, translation: string) => ({
  word: text,
  translation,
})
type Payload = {
  translationLanguage?: string
  words: ReturnType<typeof word>[]
}

const courseOfTerms = {
  id: 'c1',
  title: 'Physics 7',
  instructionLanguage: 'ru',
  targetLanguage: null as string | null,
}
const ITEMS = 'teacher/courses/c1/lessons/l1/parts/p1/items'
const STUDENT_LESSON = 'student/courses/c1/lessons/l1'
const VOCABULARY = `${STUDENT_LESSON}/items/w1/vocabulary`

// Every request of both roles for one lesson that holds one list.
function backend(
  payload: Payload,
  role: 'STUDENT' | 'TEACHER',
  routes: Record<string, Route> = {},
  course = courseOfTerms,
) {
  const item = {
    id: 'w1',
    type: 'wordlist',
    title: 'Mechanics',
    position: 1,
    version: 1,
    createdAt: '',
    updatedAt: '',
  }
  const part = { id: 'p1', title: 'Vocabulary', position: 1 }
  const lesson = { id: 'l1', title: 'Forces', position: 1 }
  const session = {
    id: 's1',
    courseId: 'c1',
    lessonId: 'l1',
    lessonTitle: 'Forces',
    teacherName: 'Anna Smith',
    startedAt: '2026-03-02T09:00:00Z',
    endedAt: null,
    participants: [],
  }
  const all: Record<string, Route> = {
    'GET me': () =>
      json({
        id: '1',
        name: 'Anna Smith',
        email: 'anna@example.com',
        role,
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    'GET languages': () =>
      json([
        { code: 'en', content: true },
        { code: 'ru', content: true },
      ]),
    'GET student/courses': () => json([course]),
    'GET student/live-session': () => json(session),
    [`GET ${STUDENT_LESSON}`]: () =>
      json({ ...lesson, parts: [{ ...part, items: [contentOf()] }] }),
    [`GET ${STUDENT_LESSON}/answers`]: () => json([]),
    'GET teacher/courses/c1': () => json(course),
    'GET teacher/courses/c1/lessons': () => json([lesson]),
    'GET teacher/courses/c1/lessons/l1/parts': () => json([part]),
    [`GET ${ITEMS}`]: () => json([{ ...item, payload }]),
    'GET teacher/live-sessions/s1': () => json(session),
    ...routes,
  }
  function contentOf() {
    return { id: 'w1', type: 'wordlist', title: null, content: payload }
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/', '').split('?')[0]
    const route = all[`${init?.method ?? 'GET'} ${path}`]
    return Promise.resolve(route ? route(init) : json({ status: 404 }, 404))
  })
}

const sent = () =>
  (fetchMock.mock.calls as [string, RequestInit | undefined][])
    .filter(([, init]) => init?.method && init.method !== 'GET')
    .map(([url, init]) => ({
      request: `${init!.method} ${String(url).replace('/api/', '')}`,
      body: JSON.parse(String(init!.body)) as unknown,
    }))

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

const PAGES = {
  student: '/student/courses/c1/lessons/l1',
  studentLive: '/student/live',
  editor: '/teacher/courses/c1/lessons/l1?item=w1',
  preview: '/teacher/courses/c1/lessons/l1/preview',
  teacherLive: '/teacher/live/s1',
}

// The list of a View that shows `term`.
const listOf = async (term: string) =>
  (await screen.findByText(term, { selector: 'li span' })).closest('ul')!
const rowsOf = (list: HTMLElement) =>
  [...list.children].map((row) => ({
    term: row.children[0] as HTMLElement,
    definition: row.children[1] as HTMLElement,
  }))
const textsOf = (list: HTMLElement) =>
  rowsOf(list).map(({ term, definition }) => [
    term.textContent,
    definition.textContent,
  ])
const marks = (list: HTMLElement) =>
  rowsOf(list).map(({ term, definition }) => [
    term.hasAttribute('data-lines'),
    definition.hasAttribute('data-lines'),
  ])
const addButtons = () =>
  screen.queryAllByRole('button', { name: /^(Add(: .*| all)|Добавить.*)$/ })

// "How students see it", once the editor of the saved item is up.
async function howStudentsSeeIt() {
  const heading = await screen.findByRole('heading', {
    name: en.items.editor.preview.heading,
  })
  return heading.parentElement!.nextElementSibling as HTMLElement
}

const pane = () => screen.getByRole('region', { name: 'Item' })
const textbox = (name: string) =>
  screen.getByRole('textbox', { name }) as HTMLInputElement
const outlineRow = () => {
  const row = within(
    screen.getByRole('list', { name: 'Items in “Vocabulary”' }),
  ).getByRole('button')
  return row.getAttribute('aria-label') ?? row.textContent
}

const MARKUP = '**bold** <b>x</b> $x^2$ [link](https://example.com)'
const long = [
  word('Force', `${MARKUP}\nUnit: newton.`),
  word('Mass', 'matter and '.repeat(46).slice(0, 500)),
  word('Time', 'x'.repeat(500)),
]
const longTexts = long.map((row) => [row.word, row.translation])

test('[web-item-wordlist/R4-S6] A definition of 500 characters is whole in the Editor, "How students see it" and the outline row', async () => {
  expect(long[1].translation).toHaveLength(500)
  backend({ words: long }, 'TEACHER')
  open(PAGES.editor)
  const box = await howStudentsSeeIt()
  await screen.findByRole('group', { name: 'Terms' })

  for (const [index, row] of long.entries()) {
    const field = textbox(`Definition ${index + 1}`)
    expect(field.value).toBe(row.translation)
    expect(field.hasAttribute('maxlength')).toBe(false)
  }
  const list = within(box).getByRole('list')
  expect(textsOf(list)).toEqual(longTexts)
  expect(marks(list)).toEqual(long.map(() => [false, true]))
  expect(box.querySelector('b, strong, a, .katex, math')).toBeNull()
  expect(outlineRow()).toBe(`Terms, Force - ${MARKUP}`)
})

test.each([
  { run: 'the preview page', path: PAGES.preview, role: 'TEACHER' as const },
  { run: "the student's page", path: PAGES.student, role: 'STUDENT' as const },
])(
  '[web-item-wordlist/R4-S6] A definition of 500 characters is whole on $run',
  async ({ path, role }) => {
    backend({ words: long }, role)
    open(path)
    const list = await listOf('Force')
    await waitFor(() =>
      expect(marks(list)).toEqual(long.map(() => [false, true])),
    )
    expect(textsOf(list)).toEqual(longTexts)
    expect(list.querySelector('b, strong, a, .katex, math')).toBeNull()
  },
)

const physics = [
  word('Сила', 'Мера взаимодействия тел.\nЕдиница: ньютон.'),
  word('g', 'ускорение '.repeat(50)),
]

test.each([
  { ui: 'en', language: undefined, lang: 'ru' },
  { ui: 'ru', language: undefined, lang: 'ru' },
  { ui: 'en', language: 'en', lang: 'en' },
  { ui: 'ru', language: 'en', lang: 'en' },
])(
  '[web-item-wordlist/R4-S7] The student reads terms with their definitions: $ui, stored $language',
  async ({ ui, language, lang }) => {
    await i18next.changeLanguage(ui)
    const texts = ui === 'ru' ? ru : en
    backend(
      language
        ? { translationLanguage: language, words: physics }
        : { words: physics },
      'STUDENT',
    )
    open(PAGES.student)
    const list = await listOf('Сила')
    await waitFor(() =>
      expect(marks(list)).toEqual([
        [false, true],
        [false, true],
      ]),
    )

    expect(textsOf(list)).toEqual(
      physics.map((row) => [row.word, row.translation]),
    )
    for (const { definition } of rowsOf(list)) {
      expect(definition.querySelector('span')!.getAttribute('lang')).toBe(lang)
    }
    expect(document.body.textContent).not.toMatch(/Translation:|Перевод:/)
    const view = list.parentElement!
    expect(
      within(view)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([
      texts.items.wordlist.view.addAll,
      texts.items.wordlist.view.add,
      texts.items.wordlist.view.add,
    ])
    expect(sent()).toEqual([])
  },
)

const three = [
  word('Force', 'A push or a pull'),
  word('Mass', 'The amount of matter'),
  word('Time', 'What a clock reads'),
]
const answered = (added: string[], skipped: string[]) =>
  json({
    added: added.map((text) => ({ id: text, text })),
    skipped: skipped.map((skippedWord) => ({
      word: skippedWord,
      reason: 'DUPLICATE',
    })),
  })

test.each([
  { ui: 'en', texts: en, added: 'Added: 1. Already in your dictionary: 2.' },
  { ui: 'ru', texts: ru, added: 'Добавлено: 1. Уже в словаре: 2.' },
])(
  '[web-item-wordlist/R4-S8] The student adds terms to the dictionary, $ui',
  async ({ ui, texts, added }) => {
    await i18next.changeLanguage(ui)
    const all = held()
    backend({ words: three }, 'STUDENT', {
      [`POST ${VOCABULARY}`]: inTurn(() => answered(['Force'], []), all.route),
    })
    open(PAGES.student)
    const list = await listOf('Force')
    const copy = texts.items.wordlist.view
    const button = (name: string) =>
      screen.queryByRole('button', {
        name: copy.addName.replace('{{word}}', name),
      })
    const badges = () =>
      within(list)
        .queryAllByRole('listitem')
        .filter((row) => row.querySelector('[tabindex="-1"]') !== null).length

    fireEvent.click(button('Force')!)
    await waitFor(() => expect(badges()).toBe(1))
    fireEvent.click(screen.getByRole('button', { name: copy.addAll }))
    expect(button('Mass')).not.toBeNull()
    expect(badges()).toBe(1)

    await all.release(answered(['Time'], ['Force', 'Mass']))
    await waitFor(() => expect(badges()).toBe(3))
    const line = list.parentElement!.querySelector('[role="status"]')!
    expect(line.textContent!.replaceAll('\u00a0', ' ')).toBe(added)
    expect(sent().map(({ body }) => body)).toEqual([
      { words: ['Force'] },
      { all: true },
    ])
  },
)

test.each([
  {
    ui: 'en',
    run: 'a server error',
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'The terms could not be added. Try again.',
  },
  {
    ui: 'ru',
    run: 'a server error',
    status: 500,
    code: 'INTERNAL_ERROR',
    message: 'Не удалось добавить термины. Попробуйте ещё раз.',
  },
  {
    ui: 'en',
    run: 'a full dictionary',
    status: 409,
    code: 'VOCABULARY_LIMIT_REACHED',
    message: en.errors.VOCABULARY_LIMIT_REACHED,
  },
])(
  '[web-item-wordlist/R4-S8] A failed add of a term says so: $run, $ui',
  async ({ ui, status, code, message }) => {
    await i18next.changeLanguage(ui)
    backend({ words: three }, 'STUDENT', {
      [`POST ${VOCABULARY}`]: () => json({ status, code }, status),
    })
    open(PAGES.student)
    await listOf('Force')
    fireEvent.click(addButtons()[0])
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(message)
    expect(
      within(alert.parentElement!).queryByRole('button', {
        name: ui === 'ru' ? ru.ui.tryAgain : en.ui.tryAgain,
      }) !== null,
    ).toBe(status === 500)
  },
)

test.each([
  { run: 'the live lesson page', path: PAGES.teacherLive },
  { run: 'the lesson preview page', path: PAGES.preview },
  { run: '"How students see it"', path: PAGES.editor },
])(
  '[web-item-wordlist/R4-S9] The teacher sees a term list with no add action: $run',
  async ({ path }) => {
    backend({ translationLanguage: 'en', words: long.slice(0, 2) }, 'TEACHER')
    open(path)
    const scope =
      path === PAGES.editor ? await howStudentsSeeIt() : document.body
    const list = await waitFor(() => {
      const found = scope.querySelector<HTMLElement>('ul [data-lines]')
      expect(found).not.toBeNull()
      return found!.closest('ul')!
    })
    expect(textsOf(list)).toEqual(longTexts.slice(0, 2))
    expect(marks(list)).toEqual([
      [false, true],
      [false, true],
    ])
    // no translation line, also for a stored language, anywhere on the page
    expect(document.body.textContent).not.toMatch(/Translation:/)
    expect(within(list.parentElement!).queryAllByRole('button')).toEqual([])
    expect(addButtons()).toEqual([])
    expect(sent()).toEqual([])
  },
)

// A course that is not known.

const unknown = [word('Force', `${'a'.repeat(200)}\n${'b'.repeat(49)}`)]

test('[web-item-wordlist/R4-S10] A failed course request leaves the lesson page a word list', async () => {
  expect(unknown[0].translation).toHaveLength(250)
  backend({ words: unknown }, 'TEACHER', { 'GET teacher/courses/c1': failing })
  open(PAGES.editor)
  await screen.findByRole('group', { name: 'Words' })
  const box = await howStudentsSeeIt()

  expect(outlineRow()).toMatch(/^Vocab, Force - a+/)
  expect(
    (
      screen.getByRole('combobox', {
        name: 'Translation language',
      }) as HTMLSelectElement
    ).value,
  ).toBe('')
  expect(screen.getByText(/a translation up to 200\./)).toBeTruthy()
  expect(screen.getByText('Characters: 250 of 200')).toBeTruthy()
  const list = within(box).getByRole('list')
  expect(marks(list)).toEqual([[false, false]])

  fireEvent.click(screen.getByRole('button', { name: en.items.add }))
  const picker = screen.getByRole('list', { name: en.items.picker.label })
  for (const name of [
    en.items.types.wordlist.full,
    en.items.types.termList.full,
  ]) {
    expect(
      within(picker).queryByRole('button', { name: new RegExp(name) }),
    ).toBeNull()
  }
})

test.each([
  { run: 'the preview page', path: PAGES.preview },
  { run: 'the live page', path: PAGES.teacherLive },
])(
  '[web-item-wordlist/R4-S10] A failed course request leaves $run a word list',
  async ({ path }) => {
    backend({ words: unknown }, 'TEACHER', {
      'GET teacher/courses/c1': failing,
    })
    open(path)
    const list = await listOf('Force')
    expect(marks(list)).toEqual([[false, false]])
    expect(textsOf(list)).toEqual([['Force', unknown[0].translation]])
  },
)

test.each(
  [
    { page: 'lesson page', path: PAGES.student },
    { page: 'live page', path: PAGES.studentLive },
  ].flatMap((where) =>
    ['held', 'failed', 'missing'].map((course) => ({ ...where, course })),
  ),
)(
  "[web-item-wordlist/R4-S10] The student's $page stays a word list: the course list is $course",
  async ({ path, course }) => {
    const route: Route =
      course === 'held'
        ? held().route
        : course === 'failed'
          ? failing
          : () => json([{ ...courseOfTerms, id: 'other' }])
    backend({ words: unknown }, 'STUDENT', {
      'GET student/courses': route,
      [`POST ${VOCABULARY}`]: failing,
    })
    open(path)
    const list = await listOf('Force')
    // the answer of the course list, when there is one, has been read
    await act(async () => {})
    expect(marks(list)).toEqual([[false, false]])
    expect(addButtons().map((button) => button.textContent)).toEqual([
      'Add all',
      'Add',
    ])
    fireEvent.click(addButtons()[0])
    expect((await screen.findByRole('alert')).textContent).toContain(
      en.items.wordlist.view.failed,
    )
  },
)

// A course answer that arrives late.

test.each([
  { page: 'lesson page', path: PAGES.student },
  { page: 'live page', path: PAGES.studentLive },
])(
  "[web-item-wordlist/R4-S12] A late course answer keeps the state of the student's $page",
  async ({ path }) => {
    const course = held()
    const second = held()
    backend({ words: three }, 'STUDENT', {
      'GET student/courses': course.route,
      [`POST ${VOCABULARY}`]: inTurn(
        () => answered(['Force'], []),
        second.route,
      ),
    })
    open(path)
    const list = await listOf('Force')
    expect(marks(list)[0]).toEqual([false, false])
    const add = (name: string) =>
      screen.getByRole('button', { name: `Add: ${name}` })

    add('Force').focus()
    fireEvent.click(add('Force'))
    const badge = await waitFor(() => {
      const found = list.querySelector<HTMLElement>('li [tabindex="-1"]')
      expect(found).not.toBeNull()
      expect(document.activeElement).toBe(found)
      return found!
    })
    const busy = add('Mass')
    fireEvent.click(busy)
    expect(busy.getAttribute('aria-busy')).toBe('true')
    // the result line of the list
    const status = list.parentElement!.querySelector('[role="status"]')!
    await course.release(json([courseOfTerms]))
    await waitFor(() => expect(marks(list)[0]).toEqual([false, true]))
    expect(list.isConnected).toBe(true)
    expect(list.querySelector('li [tabindex="-1"]')).toBe(badge)
    expect(list.parentElement!.contains(status)).toBe(true)
    expect(busy.isConnected).toBe(true)
    expect(busy.getAttribute('aria-busy')).toBe('true')
    expect(document.activeElement).toBe(badge)

    await second.release(answered([], ['Mass']))
    await waitFor(() =>
      expect(status.textContent).toBe('Already in your dictionary: 1.'),
    )
    expect(list.querySelectorAll('li [tabindex="-1"]')).toHaveLength(2)
  },
)

const two = three.slice(0, 2)
const typed = 'The amount of matter here'

// The lesson page whose course and lessons requests failed, with the word list Editor of a
// stored list open; "Try again" reads both once more, the course held.
async function lessonWithUnknownCourse(
  routes: Record<string, Route> = {},
  words = two,
) {
  const course = held()
  const lesson = { id: 'l1', title: 'Forces', position: 1 }
  backend({ words }, 'TEACHER', {
    'GET teacher/courses/c1': inTurn(failing, course.route),
    'GET teacher/courses/c1/lessons': inTurn(failing, () => json([lesson])),
    [`PATCH ${ITEMS}/w1`]: (init) =>
      json({
        id: 'w1',
        type: 'wordlist',
        title: 'Mechanics',
        payload: (JSON.parse(String(init!.body)) as { payload: unknown })
          .payload,
        position: 1,
        version: 2,
        createdAt: '',
        updatedAt: '',
      }),
    ...routes,
  })
  open(PAGES.editor)
  await screen.findByRole('group', { name: 'Words' })
  return {
    // the course answers: no target language
    answer: async () => {
      await course.release(json(courseOfTerms))
      await screen.findByRole('group', { name: 'Terms' })
    },
    // the course answers: it has a target language
    answerWithLanguage: async () => {
      await course.release(json({ ...courseOfTerms, targetLanguage: 'en' }))
      await waitFor(() =>
        expect(
          screen
            .getAllByRole('button')
            .filter((b) => b.textContent === en.ui.tryAgain),
        ).toEqual([]),
      )
    },
  }
}

// The page's own "Try again", outside the editor pane.
function pressPageRetry() {
  const retry = screen
    .getAllByRole('button', { name: en.ui.tryAgain })
    .find((button) => !pane().contains(button))!
  retry.focus()
  fireEvent.click(retry)
}

const languageSelect = () =>
  screen.getByRole('combobox', {
    name: 'Translation language',
  }) as HTMLSelectElement

test.each([
  { run: 'a definition', language: false },
  { run: 'a definition, a language chosen', language: true },
])(
  '[web-item-wordlist/R4-S12] A late answer keeps the caret in $run, and Save sends what was typed',
  async ({ language }) => {
    const page = await lessonWithUnknownCourse()
    fireEvent.change(textbox('Translation 2'), {
      target: { value: 'The amount' },
    })
    if (language) {
      await within(languageSelect()).findByRole('option', { name: 'Russian' })
      fireEvent.change(languageSelect(), { target: { value: 'ru' } })
    }
    pressPageRetry()
    const input = textbox('Translation 2')
    input.focus()
    fireEvent.change(input, { target: { value: typed } })
    // "amount"
    input.setSelectionRange(4, 10)

    await page.answer()
    const definition = textbox('Definition 2')
    expect(definition.tagName).toBe('TEXTAREA')
    expect(document.activeElement).toBe(definition)
    expect(definition.value).toBe(typed)
    expect([definition.selectionStart, definition.selectionEnd]).toEqual([
      4, 10,
    ])

    let expected = typed
    if (language) {
      // the next typed character lands where the caret is
      const focused = document.activeElement as HTMLTextAreaElement
      fireEvent.change(focused, {
        target: {
          value:
            focused.value.slice(0, focused.selectionStart) +
            'X' +
            focused.value.slice(focused.selectionEnd),
        },
      })
      expected = 'The X of matter here'
      expect(textbox('Definition 2').value).toBe(expected)
    }
    expect(within(pane()).queryByRole('combobox')).toBeNull()
    fireEvent.click(within(pane()).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent()).toHaveLength(1))
    expect(sent()[0].body).toStrictEqual({
      version: 1,
      title: 'Mechanics',
      payload: {
        ...(language ? { translationLanguage: 'ru' } : {}),
        words: [two[0], word('Mass', expected)],
      },
    })
  },
)

// A line break of a stored definition while the course is not known.

const broken = word('Force', 'A push.\nUnit: newton.')

const echo: Route = (init) =>
  json({
    id: 'w1',
    type: 'wordlist',
    title: 'Mechanics',
    payload: (JSON.parse(String(init!.body)) as { payload: unknown }).payload,
    position: 1,
    version: 2,
    createdAt: '',
    updatedAt: '',
  })

const savedWords = async () => {
  fireEvent.click(within(pane()).getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(sent()).toHaveLength(1))
  return (sent()[0].body as { payload: Payload }).payload.words
}

// One typed character at the end of what the field holds.
const typeOne = (field: HTMLInputElement) =>
  fireEvent.change(field, { target: { value: `${field.value}!` } })

test.each([
  { run: 'a line feed', stored: '\n' },
  { run: 'a carriage return', stored: '\r' },
])(
  '[web-item-wordlist/R4-S10] An edit keeps the line break of a definition while the course is not known: $run',
  async ({ stored }) => {
    const words = [word('Force', `A push.${stored}Unit: newton.`), two[1]]
    backend({ words }, 'TEACHER', {
      'GET teacher/courses/c1': failing,
      [`PATCH ${ITEMS}/w1`]: echo,
    })
    open(PAGES.editor)
    await screen.findByRole('group', { name: 'Words' })
    expect(textbox('Translation 2').tagName).toBe('INPUT')

    typeOne(textbox('Translation 1'))
    expect(textbox('Translation 1').tagName).toBe('TEXTAREA')
    expect(await savedWords()).toEqual([
      word('Force', 'A push.\nUnit: newton.!'),
      two[1],
    ])
  },
)

test.each([
  { run: 'no target language', terms: true },
  { run: 'the target language en', terms: false },
])(
  '[web-item-wordlist/R4-S12] A late answer keeps the field of a definition with a line break: $run',
  async ({ terms }) => {
    const page = await lessonWithUnknownCourse({}, [broken, two[1]])
    pressPageRetry()
    const field = textbox('Translation 1')
    field.focus()
    typeOne(field)
    field.setSelectionRange(2, 6)

    await (terms ? page.answer() : page.answerWithLanguage())
    const after = textbox(terms ? 'Definition 1' : 'Translation 1')
    expect(after).toBe(field)
    expect(document.activeElement).toBe(field)
    expect([field.selectionStart, field.selectionEnd]).toEqual([2, 6])
    expect(field.value).toBe(`${broken.translation}!`)
    expect(await savedWords()).toEqual([
      word('Force', `${broken.translation}!`),
      two[1],
    ])
  },
)

test('[web-item-wordlist/R4-S10] "Discard changes" while the course is not known keeps the line break of the rows it makes', async () => {
  backend({ words: [two[1], broken] }, 'TEACHER', {
    'GET teacher/courses/c1': failing,
    [`PATCH ${ITEMS}/w1`]: echo,
  })
  open(PAGES.editor)
  await screen.findByRole('group', { name: 'Words' })
  fireEvent.click(screen.getByRole('button', { name: 'Remove word 1' }))
  fireEvent.click(within(pane()).getByRole('button', { name: /^Discard/ }))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.items.discard.confirm,
    }),
  )
  // the saved rows are back, in a new Editor
  const field = await waitFor(() => textbox('Translation 2'))

  expect(field.tagName).toBe('TEXTAREA')
  typeOne(field)
  expect(await savedWords()).toEqual([
    two[1],
    word('Force', `${broken.translation}!`),
  ])
})

test('[web-item-wordlist/R4-S10] "Load saved version" while the course is not known keeps the line break it brings into a row', async () => {
  let saves = 0
  const stored = (translation: string, version: number) => () =>
    json([
      {
        id: 'w1',
        type: 'wordlist',
        title: 'Mechanics',
        payload: { words: [word('Force', translation)] },
        position: 1,
        version,
        createdAt: '',
        updatedAt: '',
      },
    ])
  backend({ words: [] }, 'TEACHER', {
    'GET teacher/courses/c1': failing,
    [`GET ${ITEMS}`]: inTurn(
      stored('A push.', 1),
      stored(broken.translation, 2),
    ),
    [`PATCH ${ITEMS}/w1`]: (init) =>
      ++saves === 1
        ? json({ status: 409, code: 'VERSION_CONFLICT' }, 409)
        : echo(init),
  })
  open(PAGES.editor)
  await screen.findByRole('group', { name: 'Words' })
  expect(textbox('Translation 1').tagName).toBe('INPUT')
  typeOne(textbox('Translation 1'))
  fireEvent.click(within(pane()).getByRole('button', { name: 'Save' }))
  const load = await screen.findByRole('button', {
    name: en.items.editor.conflict.load,
  })
  // a press is ignored until the list request of the conflict has answered
  const confirm = await waitFor(() => {
    fireEvent.click(load)
    return screen.getByRole('button', { name: en.items.discard.confirm })
  })
  fireEvent.click(confirm)

  await waitFor(() =>
    expect(textbox('Translation 1').value).toBe(broken.translation),
  )
  typeOne(textbox('Translation 1'))
  fireEvent.click(within(pane()).getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(sent()).toHaveLength(2))
  expect((sent()[1].body as { payload: Payload }).payload.words).toEqual([
    word('Force', `${broken.translation}!`),
  ])
})

test('[web-item-wordlist/R4-S10] A course known to have a target language keeps a one-line translation', async () => {
  backend(
    { translationLanguage: 'ru', words: [broken] },
    'TEACHER',
    {},
    {
      ...courseOfTerms,
      targetLanguage: 'en',
    },
  )
  open(PAGES.editor)
  await screen.findByRole('group', { name: 'Words' })
  expect(textbox('Translation 1').tagName).toBe('INPUT')
})

test('[web-item-wordlist/R4-S10] A live session of another course whose course list fails is a word list', async () => {
  const session = (id: string, courseId: string, lessonId: string) => () =>
    json({
      id,
      courseId,
      lessonId,
      lessonTitle: 'Forces',
      teacherName: 'Anna Smith',
      startedAt: '2026-03-02T09:00:00Z',
      endedAt: null,
      participants: [],
    })
  const next = 'student/courses/c2/lessons/l2'
  backend({ words: two }, 'STUDENT', {
    'GET student/live-session': inTurn(
      session('s1', 'c1', 'l1'),
      session('s2', 'c2', 'l2'),
    ),
    'GET student/courses': inTurn(() => json([courseOfTerms]), failing),
    [`GET ${next}`]: () =>
      json({
        id: 'l2',
        title: 'Verbs',
        position: 1,
        parts: [
          {
            id: 'p2',
            title: 'Vocabulary',
            position: 1,
            items: [
              {
                id: 'w2',
                type: 'wordlist',
                title: null,
                content: { words: [word('run', 'бежать')] },
              },
            ],
          },
        ],
      }),
    [`GET ${next}/answers`]: () => json([]),
  })
  open(PAGES.studentLive)
  const first = await listOf('Force')
  await waitFor(() => expect(marks(first)[0]).toEqual([false, true]))

  await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
  await act(async () =>
    FakeEventSource.instances[0].emit('state', {
      sessionId: 's2',
      lessonId: 'l2',
      endedAt: null,
      partId: null,
      itemId: null,
      presence: { teacherConnected: true, participants: [] },
    }),
  )
  const list = await listOf('run')
  // the failed course list has been read
  await act(async () => {})
  expect(marks(list)).toEqual([[false, false]])
})

test('[web-item-wordlist/R4-S12] A late answer sends the focus of the language select to the first term', async () => {
  const page = await lessonWithUnknownCourse()
  fireEvent.change(textbox('Translation 2'), { target: { value: typed } })
  pressPageRetry()
  languageSelect().focus()
  expect(document.activeElement).toBe(languageSelect())

  await page.answer()
  expect(document.activeElement).toBe(textbox('Term 1'))
  expect(textbox('Definition 2').value).toBe(typed)
})

test('[web-item-wordlist/R4-S12] A late answer sends the focus of the failed language list to the first term', async () => {
  const page = await lessonWithUnknownCourse({ 'GET languages': failing })
  await within(pane()).findByText(en.languages.loadFailed)
  pressPageRetry()
  const retry = within(pane()).getByRole('button', { name: en.ui.tryAgain })
  retry.focus()
  expect(document.activeElement).toBe(retry)

  await page.answer()
  expect(document.activeElement).toBe(textbox('Term 1'))
})

test('[web-item-wordlist/R4-S12] A late answer leaves the focus on a term input', async () => {
  const page = await lessonWithUnknownCourse()
  fireEvent.change(textbox('Translation 2'), { target: { value: typed } })
  pressPageRetry()
  const input = textbox('Word 2')
  input.focus()

  await page.answer()
  expect(textbox('Term 2')).toBe(input)
  expect(document.activeElement).toBe(input)
  expect(textbox('Definition 2').value).toBe(typed)
})
