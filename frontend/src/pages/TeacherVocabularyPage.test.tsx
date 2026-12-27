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
import {
  MemoryRouter,
  useLocation,
  useNavigate,
  useNavigationType,
  type NavigateFunction,
} from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'
import { icons } from '../ui/icons'

const fetchMock = vi.fn()
let navigateTo: NavigateFunction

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
type ListHandler = (params: URLSearchParams) => Response | Promise<Response>
type Entry = Record<string, unknown>

const FOOD = { id: 'l1', title: 'Food' }
const TRAVEL = { id: 'l2', title: 'Travel' }
const B1 = { id: 'c1', title: 'English B1' }
const A2 = { id: 'c2', title: 'English A2' }

function entry(id: string, over: Entry = {}): Entry {
  return {
    id,
    kind: 'WORD',
    text: `word-${id}`,
    translation: `слово-${id}`,
    context: null,
    sourceLanguage: 'en',
    translationLanguage: 'ru',
    course: B1,
    lesson: FOOD,
    addedBy: 'STUDENT',
    practice: null,
    ...over,
  }
}

const entries = (count: number, over: Entry = {}) =>
  Array.from({ length: count }, (_, index) =>
    entry(String(index + 1).padStart(2, '0'), over),
  )

// Filters by `q` (a part of the word) and cuts pages, as the backend does.
function searchable(all: Entry[]): ListHandler {
  return (params) => {
    const q = (params.get('q') ?? '').toLowerCase()
    const matching = all.filter((item) =>
      String(item.text).toLowerCase().includes(q),
    )
    const size = Number(params.get('size'))
    const start = Number(params.get('page')) * size
    return Response.json({
      items: matching.slice(start, start + size),
      total: matching.length,
    })
  }
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}
const notFound = () => problem(404, 'NOT_FOUND')
const serverError = () => problem(500, 'INTERNAL_ERROR')

function student(id: string, over: Entry = {}) {
  return {
    id,
    name: 'Anna Smith',
    email: 'anna@example.com',
    timeZone: 'UTC',
    active: true,
    nativeLanguage: 'ru',
    hasPassword: true,
    ...over,
  }
}

const courses = (nativeLanguage = 'ru') =>
  Response.json({
    nativeLanguage,
    courses: [{ id: 'c1', title: 'English B1', targetLanguage: 'en' }],
  })

type Student = {
  list?: ListHandler
  read?: Handler
  courses?: Handler
  writes?: Record<string, Handler>
}

// One dictionary per student id; anything else under a student is not found.
function backend(
  students: Record<string, Student>,
  role: string | null = 'TEACHER',
) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const [path, query = ''] = url.replace('/api/', '').split('?')
    if (path === 'me') {
      return Promise.resolve(
        role === null
          ? problem(401, 'UNAUTHENTICATED')
          : Response.json({
              id: '1',
              name: 'Tess Teacher',
              email: 't@example.com',
              role,
              timeZone: 'UTC',
              // Not the student's: the page must not use it.
              nativeLanguage: 'de',
            }),
      )
    }
    const match = /^teacher\/students\/([^/]+)(\/.*)?$/.exec(path)
    if (match) {
      const one = students[match[1]]
      const rest = match[2] ?? ''
      const method = init?.method ?? 'GET'
      if (method !== 'GET') {
        return Promise.resolve(one!.writes![`${method} ${rest}`]())
      }
      if (!one) return Promise.resolve(notFound())
      if (rest === '') {
        return Promise.resolve(
          (one.read ?? (() => Response.json(student(match[1]))))(),
        )
      }
      if (rest === '/vocabulary/courses') {
        return Promise.resolve((one.courses ?? (() => courses()))())
      }
      return Promise.resolve(
        (one.list ?? searchable([]))(new URLSearchParams(query)),
      )
    }
    if (path === 'teacher/students') {
      return Promise.resolve(Response.json({ items: [], total: 0 }))
    }
    return Promise.resolve(notFound())
  })
}

const requests = () =>
  fetchMock.mock.calls.map((call) => ({
    method: (call[1] as RequestInit | undefined)?.method ?? 'GET',
    url: String(call[0]),
  }))
const studentRequests = () =>
  requests().filter((r) => r.url.startsWith('/api/teacher/students/'))
const listRequests = () =>
  studentRequests()
    .filter((r) => r.method === 'GET')
    .filter((r) => /\/vocabulary(\?|$)/.test(r.url))
    .map((r) => new URLSearchParams(r.url.split('?')[1] ?? ''))
const reads = (path: string) =>
  studentRequests().filter((r) => r.url === `/api/teacher/students/${path}`)

function Probe() {
  const location = useLocation()
  const type = useNavigationType()
  const navigate = useNavigate()
  useLayoutEffect(() => {
    navigateTo = navigate
  })
  return (
    <output data-testid="location">{`${location.pathname}${location.search}|${type}`}</output>
  )
}

const PAGE = '/teacher/students/7/vocabulary'

function open(path = PAGE, wide = true, state?: unknown) {
  setWide(wide)
  const [pathname, search] = path.split('?')
  return render(
    <MemoryRouter
      initialEntries={[{ pathname, search: search ? `?${search}` : '', state }]}
    >
      <App />
      <Probe />
    </MemoryRouter>,
  )
}

const here = () => screen.getByTestId('location').textContent

async function go(to: string | number) {
  await act(async () => {
    void (typeof to === 'number' ? navigateTo(to) : navigateTo(to))
  })
}

function held() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    release: () => act(async () => release()),
    then: (answer: () => Response) => promise.then(answer),
  }
}

const pause = (ms = 400) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

const main = () => screen.getByRole('main')
const h1 = () => screen.getByRole('heading', { level: 1 })
const title = (name: string) => screen.findByRole('heading', { level: 1, name })
const searchBox = () =>
  screen.getByRole<HTMLInputElement>('searchbox', {
    name: en.vocabulary.search.label,
  })
const type = (text: string) =>
  fireEvent.change(searchBox(), { target: { value: text } })
const enter = () => fireEvent.submit(searchBox().closest('form')!)
const addButton = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.vocabulary.add.action,
  })
const tables = () => screen.queryAllByRole('table')
const pagers = () =>
  screen.queryAllByRole('navigation', { name: en.adminTeachers.pager.label })
const pagerButton = (which: 'previous' | 'next', bar = 0) =>
  within(pagers()[bar]).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.pager[which],
  })
const h2s = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent)
const courseLines = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.nextElementSibling?.textContent ?? null)
const rows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1)
const wordsOf = (table: HTMLElement) =>
  rows(table).map((row) => row.querySelector('[lang]')!.textContent)
const alerts = () =>
  screen.queryAllByRole('alert').map((alert) => alert.textContent)
const tryAgain = () => screen.getByRole('button', { name: en.ui.tryAgain })
const languageLine = () => main().textContent!.match(/Translations are in \w+/)
// The blank lines, hidden from assistive technology, that hold a line's place.
const heldLines = () =>
  [...main().querySelectorAll('[aria-hidden="true"] > p')].filter(
    (line) => line.textContent === '\u00a0',
  )

test('[web-vocabulary/R4-S1] Only a teacher reaches the page', async () => {
  for (const [role, landing] of [
    ['STUDENT', '/student'],
    ['ADMIN', '/admin'],
    [null, '/login'],
  ] as const) {
    // given
    backend({ '7': {} }, role)

    // when
    const view = open()

    // then
    await waitFor(() => expect(here()).toBe(`${landing}|REPLACE`))
    await act(async () => {})
    expect(studentRequests(), String(role)).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R4-S2] The entries are listed in the order received', async () => {
  // given
  backend({
    '7': {
      list: searchable([
        entry('1', { text: 'pear', context: 'A ripe pear.' }),
        entry('2', { text: 'apple' }),
        entry('3', { text: 'bus', lesson: TRAVEL }),
      ]),
    },
  })

  // when
  open()
  await screen.findByText('pear')

  // then
  await title('Dictionary for Anna Smith')
  expect(listRequests().map(String)).toEqual(['kind=ALL&page=0&size=20'])
  expect(reads('7')).toHaveLength(1)
  expect(reads('7/vocabulary/courses?kind=ALL')).toHaveLength(1)
  expect(main().textContent).toContain(
    'Dictionary for Anna Smith3ImportAdd word',
  )
  expect(h2s()).toEqual(['Food', 'Travel'])
  expect(courseLines()).toEqual(['English B1', 'English B1'])
  expect(screen.getByRole('table', { name: 'Food' })).toBe(tables()[0])
  expect(screen.getByRole('table', { name: 'Travel' })).toBe(tables()[1])
  expect(tables().map(wordsOf)).toEqual([['pear', 'apple'], ['bus']])
  const [first] = rows(tables()[0])
  expect(first.textContent).toContain('слово-1')
  expect(first.textContent).toContain('A ripe pear.')
  expect(first.textContent).toContain('English – Russian')
  expect(
    within(first)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Edit', 'Delete'])
  // column headers are there for assistive technology only
  for (const table of tables()) {
    expect(table.className).toContain('hideHead')
  }
  expect(screen.queryByText(en.vocabulary.practice.action)).toBeNull()
  expect(
    screen
      .getByRole('link', { name: en.rail.students })
      .getAttribute('aria-current'),
  ).toBe('page')
})

test('[web-vocabulary/R4-S3] Groups, missing values and texts as sent', async () => {
  // given two "Food" lessons, entries with nothing but the word, and "Travel" cut at 20
  const markup = '<img src=x onerror=alert(1)>'
  const all = [
    entry('01', {
      text: 'Ёлка',
      translation: 'fir tree',
      context: 'Ёлка\nв лесу.',
      sourceLanguage: 'ru',
      translationLanguage: 'en',
    }),
    entry('02', { text: markup, lesson: { id: 'l9', title: 'Food' } }),
    entry('03', { lesson: null, course: null }),
    entry('04', { lesson: null, course: null }),
    ...Array.from({ length: 17 }, (_, index) =>
      entry(String(index + 5).padStart(2, '0'), {
        lesson: TRAVEL,
        course: A2,
      }),
    ),
  ]
  backend({ '7': { list: searchable(all) } })

  // when
  open()
  await screen.findByText('Ёлка')

  // then
  expect(h2s()).toEqual(['Food', 'Food', en.vocabulary.group.other, 'Travel'])
  expect(courseLines()).toEqual([
    'English B1',
    'English B1',
    null,
    'English A2',
  ])
  const bare = rows(tables()[2])[0]
  expect(bare.textContent).toBe(
    'word-03Added by the studentслово-03English – RussianEditDelete',
  )
  expect(main().textContent).not.toContain('null')
  const exact = (text: string) =>
    screen.getByText(text, { exact: true, normalizer: (value) => value })
  expect(exact('Ёлка').getAttribute('lang')).toBe('ru')
  expect(exact('Ёлка\nв лесу.').getAttribute('lang')).toBe('ru')
  expect(exact('fir tree').getAttribute('lang')).toBe('en')
  expect(exact(markup).textContent).toBe(markup)
  expect(main().querySelector('img')).toBeNull()
  expect(exact('English A2').closest('[lang]:not(html)')).toBeNull()

  // and page 2 repeats "Travel" with its course line
  fireEvent.click(pagerButton('next'))
  await screen.findByText('word-21')
  expect(h2s()).toEqual(['Travel'])
  expect(courseLines()).toEqual(['English A2'])
})

test('[web-vocabulary/R4-S4] Who added a word and what is learned', async () => {
  // given
  const second = entry('2', { practice: { streak: 2, learned: false } })
  backend({
    '7': {
      list: searchable([
        entry('1', {
          addedBy: 'TEACHER',
          practice: { streak: 3, learned: true },
        }),
        second,
        entry('3'),
      ]),
      writes: {
        'PATCH /vocabulary/2': () => {
          const saved: Entry = { ...second }
          delete saved.practice
          return Response.json({ ...saved, text: 'changed' })
        },
      },
    },
  })

  // when
  open()
  await screen.findByText('word-1')

  // then
  const [one, two, three] = rows(tables()[0])
  const people = render(<icons.people size="small" />)
  const drawn = people.container.querySelector('svg')!.innerHTML
  people.unmount()
  for (const [row, label] of [
    [one, 'Added by you'],
    [two, 'Added by the student'],
    [three, 'Added by the student'],
  ] as const) {
    const badge = within(row).getByText(label)
    expect(badge.className).toContain('neutral')
    const icon = badge.querySelector('svg')!
    expect(icon.innerHTML).toBe(drawn)
    expect(icon.getAttribute('aria-hidden')).toBe('true')
  }
  const learned = within(one).getByText(en.vocabulary.learned)
  expect(learned.className).toContain('success')
  expect(one.textContent).toContain('Added by youLearned')
  expect(two.textContent).toContain('Added by the studentPractice: 2 of 3')
  expect(three.textContent).not.toMatch(/Learned|of 3/)
  expect(main().textContent).not.toContain(en.vocabulary.fromTeacher)

  // and after an edit the streak stays
  fireEvent.click(within(two).getByRole('button', { name: 'Edit: word-2' }))
  fireEvent.change(
    screen.getByRole('textbox', { name: en.vocabulary.form.word }),
    { target: { value: 'changed' } },
  )
  fireEvent.click(
    screen.getByRole('button', { name: en.vocabulary.edit.submit }),
  )
  await screen.findByText('changed')
  expect(rows(tables()[0])[1].textContent).toContain('2 of 3')
})

test("[web-vocabulary/R4-S5] The student's name in the title", async () => {
  // given the router state the students page passes, and the student read held
  const first = held()
  backend({ '7': { read: () => first.then(() => notFound()) } })

  // when
  const view = open(PAGE, true, { userId: '1', studentName: 'Anna Smith' })

  // then
  await title('Dictionary for Anna Smith')
  view.unmount()

  // given no state, or the state of another user
  for (const state of [
    undefined,
    { userId: '2', studentName: 'Someone Else' },
  ]) {
    const read = held()
    backend({
      '7': { read: () => read.then(() => Response.json(student('7'))) },
    })

    // when
    const run = open(PAGE, true, state)
    await title('Dictionary')
    await act(async () => {})

    // then
    expect(h1().textContent).toBe('Dictionary')
    await read.release()
    await title('Dictionary for Anna Smith')
    run.unmount()
  }

  // and with only the courses read held
  fetchMock.mockReset()
  const read = held()
  backend({ '7': { courses: () => read.then(() => courses()) } })
  open()
  await title('Dictionary')
  await act(async () => {})
  expect(reads('7')).toHaveLength(1)
  expect(h1().textContent).toBe('Dictionary')
  await read.release()
  await title('Dictionary for Anna Smith')
})

test('[web-vocabulary/R4-S6] The way back to Students', async () => {
  for (const wide of [true, false]) {
    // given
    backend({ '7': {} })
    const view = open(PAGE, wide)
    await title('Dictionary for Anna Smith')

    // when
    if (wide) {
      expect(main().querySelector('[data-frame-back]')).toBeNull()
      fireEvent.click(screen.getByRole('link', { name: 'Back: Students' }))
    } else {
      expect(screen.queryByRole('link', { name: 'Back: Students' })).toBeNull()
      expect(h1().previousElementSibling?.textContent).toBe('Students')
      fireEvent.click(main().querySelector('[data-frame-back]')!)
    }

    // then
    await title(en.rail.students)
    expect(here()).toBe('/teacher/students|PUSH')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R4-S7] The translation language is named', async () => {
  for (const [code, name, slow] of [
    ['ru', 'Russian', 'courses'],
    ['en', 'English', 'courses'],
    ['ru', 'Russian', 'student'],
  ]) {
    // given
    const read = held()
    backend({
      '7': {
        courses: () =>
          slow === 'courses' ? read.then(() => courses(code)) : courses(code),
        read: () =>
          slow === 'student'
            ? read.then(() => Response.json(student('7')))
            : Response.json(student('7')),
        list: searchable(entries(1)),
      },
    })

    // when
    const view = open()
    await screen.findByText('word-01')

    // then
    expect(languageLine()).toBeNull()
    expect(heldLines(), slow).toHaveLength(1)
    await read.release()
    const line = await screen.findByText(
      `Translations are in ${name}, the student's native language.`,
    )
    expect(line.tagName).toBe('P')
    expect(line.className).not.toMatch(/strong|body/)
    expect(heldLines()).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // and a read that brings no language holds nothing after it
  backend({
    '7': {
      courses: () => Response.json({ courses: [] }),
      list: searchable(entries(1)),
    },
  })
  open()
  await screen.findByText(NO_COURSE.en)
  expect(languageLine()).toBeNull()
  expect(heldLines()).toHaveLength(0)
})

test.each([
  [false, 3],
  [false, 1],
  [false, 0],
  [true, 3],
  [true, 1],
  [true, 0],
])(
  '[web-vocabulary/R4-S8] Search is kept in the URL and announced (Enter %s, %i found)',
  async (submit, found) => {
    // given
    const list = searchable([
      ...entries(45),
      ...Array.from({ length: found }, (_, index) =>
        entry(`a${index}`, { text: `app-${index}` }),
      ),
    ])
    backend({ '7': { list } })
    open(`${PAGE}?page=3`)
    await screen.findByText('word-41')
    expect(statusTexts(within(main()))).toEqual([])
    expect(searchBox().maxLength).toBe(200)
    expect(searchBox().closest('[role="search"]')).toBeTruthy()
    searchBox().focus()

    // when
    type('  app ')
    if (submit) {
      enter()
      expect(listRequests()).toHaveLength(2)
    } else {
      await pause(150)
      expect(listRequests()).toHaveLength(1)
    }
    await waitFor(() => expect(listRequests()).toHaveLength(2))
    await pause()

    // then
    expect(listRequests()).toHaveLength(2)
    expect(listRequests()[1].get('q')).toBe('app')
    expect(listRequests()[1].get('page')).toBe('0')
    expect(here()).toBe(`${PAGE}?q=app|REPLACE`)
    expect(document.activeElement).toBe(searchBox())
    expect(statusTexts(within(main()))).toEqual([
      found === 3
        ? '3\u00a0words found'
        : found === 1
          ? '1\u00a0word found'
          : 'No words match the search',
    ])
  },
)

test('[web-vocabulary/R4-S9] The view is read from the URL', async () => {
  const long = 'a'.repeat(199)
  for (const [search, q, page, url] of [
    ['?q=app&page=2', 'app', '1', '?q=app&page=2|POP'],
    ['?page=abc', '', '0', '|REPLACE'],
    ['?q=%20%20', '', '0', '|REPLACE'],
    [`?q=${long}%F0%9F%98%80`, long, '0', `?q=${long}|REPLACE`],
  ] as const) {
    // given
    backend({
      '7': { list: searchable(entries(45, { text: `app ${long}` })) },
    })

    // when
    const view = open(`${PAGE}${search}`)
    await waitFor(() => expect(tables()).not.toHaveLength(0))

    // then
    expect(searchBox().value, search).toBe(q)
    expect(listRequests().at(-1)!.get('q') ?? '', search).toBe(q)
    expect(listRequests().at(-1)!.get('page'), search).toBe(page)
    await waitFor(() => expect(here()).toBe(`${PAGE}${url}`))
    view.unmount()
    fetchMock.mockReset()
  }

  // and a page past the end, with the last page held
  const last = held()
  const list = searchable(entries(45))
  backend({
    '7': {
      list: (params) =>
        params.get('page') === '2'
          ? last.then(() => list(params) as Response)
          : list(params),
    },
  })
  open(`${PAGE}?page=9`)
  await waitFor(() => expect(here()).toBe(`${PAGE}?page=3|REPLACE`))
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(main().textContent).not.toContain('No words')
  await last.release()
  await screen.findByText('word-41')
})

test('[web-vocabulary/R4-S10] Pages, Back and Forward and late answers', async () => {
  // given 45 entries and two searches held
  const first = held()
  const second = held()
  const list = searchable(entries(45))
  backend({
    '7': {
      list: (params) => {
        const answer = () => list(params) as Response
        if (params.get('q') === 'word-1') return first.then(answer)
        if (params.get('q') === 'word-2') return second.then(answer)
        return answer()
      },
    },
  })
  open()
  await screen.findByText('word-01')
  expect(pagers()).toHaveLength(2)
  for (const pager of pagers()) {
    expect(pager.textContent).toContain('Page 1 of 3')
  }

  // when
  pagerButton('next').focus()
  fireEvent.click(pagerButton('next'))
  await screen.findByText('word-21')

  // then
  expect(here()).toBe(`${PAGE}?page=2|PUSH`)
  expect(document.activeElement).toBe(pagerButton('next'))
  expect(statusTexts(within(main()))).toEqual(['Page 2 of 3'])
  const heading = h1()
  await go(-1)
  await screen.findByText('word-01')
  expect(searchBox().value).toBe('')
  await go(1)
  await screen.findByText('word-21')
  expect(document.activeElement).not.toBe(heading)

  // and until an answer the old rows stay, and the late first answer changes nothing
  type('word-1')
  enter()
  type('word-2')
  enter()
  expect(screen.getByText('word-21')).toBeTruthy()
  expect(main().querySelector('[aria-busy="true"]')).toBeTruthy()
  await second.release()
  await screen.findByText('word-20')
  await first.release()
  await pause(50)
  expect(screen.getByText('word-20')).toBeTruthy()
  expect(screen.queryByText('word-10')).toBeNull()
  expect(main().querySelector('[aria-busy="true"]')).toBeNull()
})

test('[web-vocabulary/R4-S11] Loading', async () => {
  // given all three reads held
  const never = () => new Promise<Response>(() => {})
  backend({ '7': { list: never, read: never, courses: never } })

  // when
  open()
  await screen.findByText(en.ui.loading)

  // then
  expect(h1().textContent).toBe('Dictionary')
  expect(searchBox()).toBeTruthy()
  expect(addButton().disabled).toBe(true)
  expect(addButton().getAttribute('aria-describedby')).toBeNull()
  expect(languageLine()).toBeNull()
  expect(heldLines()).toHaveLength(1)
  expect(tables()).toHaveLength(0)
  expect(pagers()).toHaveLength(0)
  expect(main().textContent).not.toContain('No words')

  // and the student's own page holds no such line
  cleanup()
  fetchMock.mockReset()
  backend({}, 'STUDENT')
  const role = fetchMock.getMockImplementation()!
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    url.startsWith('/api/student/') ? never() : role(url, init),
  )
  open('/student/vocabulary')
  await screen.findByText(en.ui.loading)
  expect(heldLines()).toHaveLength(0)
})

test('[web-vocabulary/R4-S12] An empty dictionary', async () => {
  for (const [read, coursesRead, name] of [
    [undefined, undefined, 'Anna Smith'],
    [serverError, undefined, 'the student'],
    [undefined, serverError, 'the student'],
  ] as const) {
    // given
    backend({ '7': { read, courses: coursesRead } })

    // when
    const view = open()

    // then
    expect(
      await screen.findByText(
        `No words for your courses yet. Words you add, and words ${name} adds in your courses, appear here.`,
      ),
    ).toBeTruthy()
    expect(searchBox()).toBeTruthy()
    expect(addButton()).toBeTruthy()
    expect(tables()).toHaveLength(0)
    expect(pagers()).toHaveLength(0)
    expect(heldLines()).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R4-S13] A search with no match can be cleared', async () => {
  // given
  const list = searchable(entries(3))
  backend({ '7': { list } })
  open(`${PAGE}?q=zzz&page=2`)
  await screen.findByText('No words match “zzz”.')

  // when
  fireEvent.click(
    screen.getByRole('button', { name: en.vocabulary.search.clear }),
  )

  // then
  await screen.findByText('word-01')
  expect(searchBox().value).toBe('')
  expect(document.activeElement).toBe(searchBox())
  expect(here()).toBe(`${PAGE}|REPLACE`)
  expect(listRequests().at(-1)!.toString()).toBe('kind=ALL&page=0&size=20')
})

test('[web-vocabulary/R4-S14] A load error and Try again', async () => {
  const failures: Handler[] = [
    () => Promise.reject(new TypeError('offline')),
    serverError,
    () => Response.json({ items: 'no' }),
  ]
  for (const [index, failure] of failures.entries()) {
    // given a load that fails, a retry that fails and one that works
    const moved = index === 2
    const retried = held()
    const answers: ListHandler[] = [
      failure,
      failure,
      (params) =>
        retried.then(() => searchable(entries(1))(params) as Response),
    ]
    backend({ '7': { list: (params) => answers.shift()!(params) } })

    // when
    const view = open()
    await screen.findByRole('alert')

    // then
    expect(alerts()).toEqual(['The dictionary could not be loaded.'])
    expect(tryAgain().className).toContain('secondary')
    expect(searchBox()).toBeTruthy()
    expect(tables()).toHaveLength(0)
    expect(main().textContent).not.toContain('No words')

    // and a failed retry keeps the alert
    tryAgain().focus()
    fireEvent.click(tryAgain())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(listRequests()).toHaveLength(2)
    expect(alerts()).toHaveLength(1)

    // and a pending one keeps focus and is not sent twice
    tryAgain().focus()
    fireEvent.click(tryAgain())
    expect(tryAgain().getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(tryAgain())
    expect(document.activeElement).toBe(tryAgain())
    expect(listRequests()).toHaveLength(3)
    const link = screen.getByRole('link', { name: 'Back: Students' })
    if (moved) link.focus()
    await retried.release()
    await screen.findByText('word-01')
    expect(alerts()).toEqual([])
    await waitForFocus(moved ? link : searchBox())
    view.unmount()
    fetchMock.mockReset()
  }

  // and 401 ends the session
  backend({ '7': { list: () => problem(401, 'UNAUTHENTICATED') } })
  open()
  await screen.findByText(en.login.sessionEnded)
  expect(here()).toBe('/login|REPLACE')
})

async function expectNotFound() {
  const heading = await title(en.notFound.title)
  await waitForFocus(heading)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(screen.queryByRole('searchbox')).toBeNull()
  expect(tables()).toHaveLength(0)
  // the teacher's frame stays
  expect(screen.getByRole('link', { name: en.rail.students })).toBeTruthy()
}

test("[web-vocabulary/R4-S15] A student who is not the teacher's is not found", async () => {
  const list = searchable(entries(1))
  const runs: [string, Record<string, Student>][] = [
    // another teacher's, a removed, an unknown and a malformed id: every read is 404
    ['8', {}],
    ['00000000-0000-0000-0000-000000000000', {}],
    ['not-an-id', {}],
    ['7', { '7': { list: notFound } }],
    ['7', { '7': { list, read: notFound } }],
    ['7', { '7': { list, courses: notFound } }],
    // a 404 wins over another failure of the other read
    ['7', { '7': { list, read: serverError, courses: notFound } }],
  ]
  for (const [id, students] of runs) {
    // given
    backend(students)

    // when
    const view = open(`/teacher/students/${id}/vocabulary`)

    // then
    await expectNotFound()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R4-S16] A student removed while the page is open', async () => {
  for (const act_ of ['search', 'page', 'list retry', 'courses retry']) {
    // given the dictionary is shown
    let removed = false
    let listFails = false
    const list = searchable(entries(45))
    backend({
      '7': {
        list: (params) =>
          act_ !== 'courses retry' && removed
            ? notFound()
            : listFails
              ? serverError()
              : list(params),
        read: () => (removed ? notFound() : Response.json(student('7'))),
        courses:
          act_ === 'courses retry'
            ? () => (removed ? courses() : serverError())
            : undefined,
      },
    })
    const view = open()
    await screen.findByText('word-01')
    if (act_ === 'list retry') {
      listFails = true
      type('word')
      enter()
      await screen.findByRole('alert')
    }
    if (act_ === 'courses retry') await screen.findByRole('alert')

    // when
    removed = true
    if (act_ === 'search') {
      type('word')
      enter()
    } else if (act_ === 'page') {
      fireEvent.click(pagerButton('next'))
    } else {
      fireEvent.click(tryAgain())
    }

    // then
    await expectNotFound()
    view.unmount()
    fetchMock.mockReset()
  }
})

test("[web-vocabulary/R4-S17] Another student's dictionary starts fresh", async () => {
  // given the first student's page with a message, rows and two reads still out
  const lateList = held()
  const never = () => new Promise<Response>(() => {})
  const list = searchable(entries(1))
  backend({
    '7': {
      list: (params) =>
        params.get('q')
          ? lateList.then(() => list(params) as Response)
          : list(params),
      writes: {
        'PATCH /vocabulary/01': () => Response.json(entry('01')),
      },
    },
    '8': { list: never, read: never, courses: never },
  })
  open()
  await screen.findByText('word-01')
  await title('Dictionary for Anna Smith')
  fireEvent.click(screen.getByRole('button', { name: 'Edit: word-01' }))
  fireEvent.click(
    screen.getByRole('button', { name: en.vocabulary.edit.submit }),
  )
  await waitFor(() =>
    expect(statusTexts(within(main()))).toEqual(['“word-01” saved.']),
  )
  type('word')
  enter()

  // when
  await go('/teacher/students/8/vocabulary')

  // then
  const fresh = () => {
    expect(screen.queryByText('word-01')).toBeNull()
    expect(h1().textContent).toBe('Dictionary')
    expect(statusTexts(within(main()))).toEqual([])
    expect(languageLine()).toBeNull()
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
  }
  fresh()
  expect(reads('8')).toHaveLength(1)
  await lateList.release()
  await pause(50)
  fresh()
})

test('[web-vocabulary/R4-S18] The page reads in Russian', async () => {
  await setUiLanguage('ru')
  const read = () => Response.json(student('7', { name: 'Анна Иванова' }))

  // given entries of both authors
  backend({
    '7': {
      read,
      list: searchable([entry('1', { addedBy: 'TEACHER' }), entry('2')]),
    },
  })

  // when
  const view = open()
  await screen.findByText('word-1')

  // then
  await title('Словарь ученика: Анна Иванова')
  expect(screen.getByRole('link', { name: 'Назад: Ученики' })).toBeTruthy()
  expect(screen.getByText('Добавлено вами')).toBeTruthy()
  expect(screen.getByText('Добавлено учеником')).toBeTruthy()
  expect(
    screen.getByText('Перевод — на родной язык ученика: Русский.'),
  ).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Добавить слово' })).toBeTruthy()
  expect(
    screen.getByRole('searchbox', { name: 'Поиск по словарю' }),
  ).toBeTruthy()
  expect(h2s()).toEqual(['Food'])
  expect(courseLines()).toEqual(['English B1'])
  expect(screen.getByText('слово-1')).toBeTruthy()
  view.unmount()

  // and with no entries, the name known and then not
  for (const [answer, text] of [
    [
      read,
      'Слов для ваших курсов пока нет. Здесь появятся слова, которые добавите вы, и слова, которые на ваших курсах добавит ученик: Анна Иванова.',
    ],
    [
      serverError,
      'Слов для ваших курсов пока нет. Здесь появятся слова, которые добавите вы или ученик на ваших курсах.',
    ],
  ] as const) {
    backend({ '7': { read: answer } })
    const empty = open()
    expect(await screen.findByText(text)).toBeTruthy()
    empty.unmount()
  }
})

// Adding, editing and deleting a student's words (web-vocabulary R5).

const course = (id: string, title: string, targetLanguage = 'en') => ({
  id,
  title,
  targetLanguage,
})
const ENGLISH = course('c1', 'English B1')
const SECOND = course('c2', 'English A2')

const coursesAre =
  (list: unknown[] = [ENGLISH], nativeLanguage = 'ru'): Handler =>
  () =>
    Response.json({ nativeLanguage, courses: list })
const readAs =
  (over: Entry = {}): Handler =>
  () =>
    Response.json(student('7', over))

// Each call takes the next answer; the last one stays.
function inTurn(...answers: Handler[]): Handler {
  let index = 0
  return () => answers[Math.min(index++, answers.length - 1)]()
}

const networkError: Handler = () =>
  Promise.reject(new TypeError('Failed to fetch'))
const created: Handler = () => new Response(null, { status: 201 })
const gone: Handler = () => notFound()

function invalid(...errors: [string, string][]) {
  return new Response(
    JSON.stringify({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: errors.map(([field, code]) => ({ field, code })),
    }),
    { status: 400, headers: { 'Content-Type': 'application/problem+json' } },
  )
}

const sentBody = () => {
  const [, init] = fetchMock.mock.calls.at(-1)!
  return JSON.parse(String((init as RequestInit).body))
}

// The writes sent, each with its body.
const writes = (method: 'POST' | 'PATCH' | 'DELETE') =>
  fetchMock.mock.calls
    .filter((call) => (call[1] as RequestInit | undefined)?.method === method)
    .map((call) => ({
      url: String(call[0]),
      body: (call[1] as RequestInit).body
        ? JSON.parse(String((call[1] as RequestInit).body))
        : undefined,
    }))

// A dictionary of student 7 that the writes change, as the backend does.
function dictionary(all: Entry[], over: Student = {}) {
  const state = { all }
  const writes: Record<string, Handler> = { 'POST /vocabulary': created }
  for (const item of all) {
    const path = `/vocabulary/${item.id}`
    writes[`DELETE ${path}`] = () => {
      state.all = state.all.filter((other) => other.id !== item.id)
      return new Response(null, { status: 204 })
    }
    writes[`PATCH ${path}`] = () => {
      const body = sentBody()
      state.all = state.all.map((other) =>
        other.id === item.id ? { ...other, ...body } : other,
      )
      return Response.json(state.all.find((other) => other.id === item.id))
    }
  }
  const one: Student = {
    list: (params) => searchable(state.all)(params),
    courses: coursesAre(),
    ...over,
    writes: { ...writes, ...over.writes },
  }
  return { state, one }
}

const dialog = () => screen.getByRole<HTMLDialogElement>('dialog')
const inDialog = () => within(dialog())
const courseSelect = (copy = en) =>
  inDialog().getByRole<HTMLSelectElement>('combobox', {
    name: copy.vocabulary.form.course,
  })
const offeredTitles = () =>
  Array.from(courseSelect().options)
    .filter((option) => option.value !== '')
    .map((option) => option.textContent)
const wordField = () =>
  inDialog().getByRole<HTMLInputElement>('textbox', {
    name: en.vocabulary.form.word,
  })
const translationField = (name = 'Translation (Russian)') =>
  inDialog().getByRole<HTMLInputElement>('textbox', { name })
const contextField = () =>
  inDialog().getByRole<HTMLTextAreaElement>('textbox', {
    name: en.vocabulary.form.context,
  })
const textFields = () =>
  Array.from(
    dialog().querySelectorAll<HTMLInputElement>('input, textarea'),
    (field) => field,
  )
const submitButton = (name = en.vocabulary.add.submit) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const noSubmit = () =>
  inDialog().queryByRole('button', { name: en.vocabulary.add.submit })
const cancelButton = (name = en.vocabulary.cancel) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const dialogAlerts = () =>
  inDialog()
    .queryAllByRole('alert')
    .map((alert) => alert.textContent!.replaceAll('\u00a0', ' '))
const plain = (text: string | null | undefined) =>
  (text ?? '').replaceAll('\u00a0', ' ')
const description = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
const statuses = () => statusTexts(within(main())).map(plain)

const press = (button: HTMLElement) => {
  button.focus()
  fireEvent.click(button)
}

const rowButton = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>('button', { name })
const editOf = (word: string) => rowButton(`Edit: ${word}`)
const deleteOf = (word: string) => rowButton(`Delete: ${word}`)
const addByName = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name })

async function openAdd(name = en.vocabulary.add.action) {
  await waitFor(() => expect(addByName(name).disabled).toBe(false))
  press(addByName(name))
  return addByName(name)
}

// The three texts in the order of the fields.
function fill(
  word = 'apple',
  translation = 'яблоко',
  context = 'An apple a day.',
) {
  textFields().forEach((field, index) =>
    fireEvent.change(field, {
      target: { value: [word, translation, context][index] },
    }),
  )
}
const texts = () => textFields().map((field) => field.value)
const FILLED = ['apple', 'яблоко', 'An apple a day.']

// Sent with Enter from a field: jsdom leaves focus on a button it disables, so only this
// shows that the dialog itself moves focus after a refusal.
function sendWithEnter() {
  textFields()[1].focus()
  fireEvent.submit(dialog().querySelector('form')!)
}

// The page over one row, the dialog open and filled.
async function openFilled(over: Student) {
  const data = dictionary(entries(1), over)
  backend({ '7': data.one })
  const view = open()
  await screen.findByText('word-01')
  await openAdd()
  fill()
  return view
}

const courseReads = () => reads('7/vocabulary/courses?kind=ALL').length
const studentReads = () => reads('7').length

const NO_COURSE = {
  en: 'To add a word, this student needs one of your courses with a target language other than their native language.',
  ru: 'Чтобы добавить слово, ученику нужен ваш курс, изучаемый язык которого отличается от родного языка ученика.',
}
const DEACTIVATED = {
  en: "This student's account is deactivated, so words cannot be added.",
  ru: 'Учётная запись ученика деактивирована, поэтому добавлять слова нельзя.',
}
const COURSES_FAILED = "The student's courses could not be loaded."
const LOAD_FAILED = 'The dictionary could not be loaded.'

test('[web-vocabulary/R5-S1] The controls by keyboard', async () => {
  // given a suitable course and 21 entries, "apple" first
  const all = entries(21)
  all[0] = entry('01', { text: 'apple' })
  backend({ '7': dictionary(all).one })

  // when
  open()
  await screen.findByText('apple')
  await waitFor(() => expect(addButton().disabled).toBe(false))

  // then the controls stand in the Tab order
  const controls = Array.from(
    main().querySelectorAll<HTMLElement>(
      'button:not(:disabled), input, a[href]',
    ),
    (control) =>
      control.tagName === 'INPUT'
        ? 'search'
        : (control.getAttribute('aria-label') ?? control.textContent),
  )
  const next = en.adminTeachers.pager.next
  expect(controls).toEqual([
    'Back: Students',
    'Import',
    'Add word',
    'search',
    next,
    ...all
      .slice(0, 20)
      .flatMap((item) => [`Edit: ${item.text}`, `Delete: ${item.text}`]),
    next,
  ])
  expect(main().querySelector('[tabindex]:not([tabindex="-1"])')).toBeNull()
  for (const [button, icon] of [
    [editOf('apple'), icons.pencil],
    [deleteOf('apple'), icons.trash],
  ] as const) {
    expect(button.className).toContain('quiet')
    expect(button.className).not.toMatch(/danger/)
    const Icon = icon
    const sample = render(<Icon />)
    expect(button.querySelector('svg')!.innerHTML).toBe(
      sample.container.querySelector('svg')!.innerHTML,
    )
    sample.unmount()
  }
})

test('[web-vocabulary/R5-S2] Without a suitable course the button is disabled with a hint', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given an active student with no course
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend({ '7': dictionary(entries(2), { courses: coursesAre([]) }).one })

    // when
    const view = open()
    await screen.findByText('word-01')
    const hint = await screen.findByText(NO_COURSE[language], {
      normalizer: plain,
    })

    // then
    const add = addByName(copy.vocabulary.add.action)
    expect(add.disabled).toBe(true)
    expect(description(add)).toBe(hint.textContent)
    // and the row buttons and the search work
    press(rowButton(`${copy.vocabulary.edit.action}: word-01`))
    expect(dialog()).toBeTruthy()
    fireEvent.click(cancelButton(copy.vocabulary.cancel))
    press(rowButton(`${copy.vocabulary.delete.action}: word-01`))
    fireEvent.click(cancelButton(copy.vocabulary.delete.keep))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.change(
      screen.getByRole('searchbox', { name: copy.vocabulary.search.label }),
      { target: { value: 'word-02' } },
    )
    await waitFor(() => expect(screen.queryByText('word-01')).toBeNull())
    expect(screen.getByText('word-02')).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S3] The courses or the student fail to load', async () => {
  for (const run of [
    'suitable',
    'none',
    'failure',
    'moved',
    'student',
  ] as const) {
    // given one of the two reads fails, and the retry is held
    const gate = held()
    const answer: Handler =
      run === 'none'
        ? coursesAre([])
        : run === 'failure'
          ? serverError
          : coursesAre()
    backend({
      '7': {
        list: searchable(entries(1)),
        read: run === 'student' ? inTurn(serverError, readAs()) : readAs(),
        courses:
          run === 'student'
            ? coursesAre()
            : inTurn(serverError, () => gate.then(() => answer() as Response)),
      },
    })
    const view = open()
    await screen.findByRole('alert')
    await screen.findByText('word-01')

    // then before the press
    expect(alerts()).toEqual([COURSES_FAILED])
    expect(addButton().disabled).toBe(true)
    expect(addButton().getAttribute('aria-describedby')).toBeNull()
    expect(screen.queryByText(NO_COURSE.en)).toBeNull()
    if (run === 'student') {
      expect(h1().textContent).toBe('Dictionary')
    }

    // when
    const button = tryAgain()
    press(button)
    const back = screen.getByRole('link', { name: 'Back: Students' })
    if (run === 'moved') back.focus()
    await gate.release()

    // then both are read again
    await waitFor(() => expect(courseReads()).toBe(2))
    expect(studentReads(), run).toBe(2)
    if (run === 'failure') {
      expect(alerts()).toEqual([COURSES_FAILED])
      expect(tryAgain()).toBe(button)
      expect(addButton().disabled).toBe(true)
      // and the button takes the next press
      await waitFor(() =>
        expect(button.getAttribute('aria-disabled')).toBeNull(),
      )
      press(button)
      await waitFor(() => expect(courseReads()).toBe(3))
    } else {
      await waitFor(() => expect(alerts(), run).toEqual([]))
      expect(addButton().disabled, run).toBe(run === 'none')
      expect(screen.queryByText(NO_COURSE.en) !== null).toBe(run === 'none')
      await waitForFocus(
        run === 'none' ? searchBox() : run === 'moved' ? back : addButton(),
      )
    }
    if (run === 'student') {
      expect(h1().textContent).toBe('Dictionary for Anna Smith')
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S4] Both reads of the page fail', async () => {
  for (const first of [true, false]) {
    // given
    let failing = true
    backend({
      '7': {
        list: (params) =>
          failing ? serverError() : searchable(entries(1))(params),
        courses: () => (failing ? serverError() : coursesAre()()),
      },
    })
    const view = open()
    await waitFor(() => expect(alerts()).toHaveLength(2))

    // then before the press
    expect(alerts()).toEqual([LOAD_FAILED, COURSES_FAILED])
    const buttons = screen.getAllByRole('button', { name: en.ui.tryAgain })
    expect(buttons).toHaveLength(2)

    // when
    failing = false
    const before = [listRequests().length, courseReads(), studentReads()]
    press(buttons[first ? 0 : 1])
    await waitFor(() => expect(alerts()).toHaveLength(1))

    // then only its own reads
    expect([
      listRequests().length - before[0],
      courseReads() - before[1],
      studentReads() - before[2],
    ]).toEqual(first ? [1, 0, 0] : [0, 1, 1])
    expect(alerts()).toEqual([first ? COURSES_FAILED : LOAD_FAILED])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S5] A deactivated student gets no new word', async () => {
  for (const language of ['en', 'ru'] as const) {
    for (const list of [[ENGLISH], []]) {
      // given
      await setUiLanguage(language)
      const copy = language === 'en' ? en : ru
      const data = dictionary(entries(2), {
        read: readAs({ active: false }),
        courses: coursesAre(list),
      })
      backend({ '7': data.one })

      // when
      const view = open()
      await screen.findByText('word-01')
      const hint = await screen.findByText(DEACTIVATED[language], {
        normalizer: plain,
      })

      // then
      const add = addByName(copy.vocabulary.add.action)
      expect(add.disabled).toBe(true)
      expect(description(add)).toBe(hint.textContent)
      expect(screen.queryByText(NO_COURSE[language])).toBeNull()

      // and editing and deleting work
      press(rowButton(`${copy.vocabulary.edit.action}: word-01`))
      press(submitButton(copy.vocabulary.edit.submit))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect(writes('PATCH')).toHaveLength(1)
      press(rowButton(`${copy.vocabulary.delete.action}: word-01`))
      press(submitButton(copy.vocabulary.delete.confirm))
      await waitFor(() => expect(screen.queryByText('word-01')).toBeNull())
      expect(writes('DELETE')).toHaveLength(1)
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R5-S6] The add dialog', async () => {
  for (const language of ['en', 'ru'] as const) {
    for (const list of [[ENGLISH], [ENGLISH, SECOND]]) {
      // given
      await setUiLanguage(language)
      const copy = language === 'en' ? en : ru
      backend({
        '7': dictionary(entries(1), { courses: coursesAre(list) }).one,
      })
      const view = open()
      await screen.findByText('word-01')

      // when
      await openAdd(copy.vocabulary.add.action)

      // then
      expect(
        screen.getByRole('dialog', { name: copy.vocabulary.add.title }),
      ).toBeTruthy()
      expect(
        Array.from(dialog().querySelectorAll('label'), (label) =>
          plain(label.textContent),
        ),
      ).toEqual(
        language === 'en'
          ? [
              'Course',
              'Word or phrase',
              'Translation (Russian)',
              'Sentence with the word (optional)',
            ]
          : [
              'Курс',
              'Слово или выражение',
              'Перевод (Русский)',
              'Предложение с этим словом (необязательно)',
            ],
      )
      expect(cancelButton(copy.vocabulary.cancel)).toBeTruthy()
      expect(submitButton(copy.vocabulary.add.submit)).toBeTruthy()
      const select = courseSelect(copy)
      expect(document.activeElement).toBe(select)
      expect(select.value).toBe(list.length === 1 ? 'c1' : '')
      expect(select.selectedOptions[0].textContent).toBe(
        list.length === 1
          ? 'English B1'
          : copy.vocabulary.form.coursePlaceholder,
      )
      if (list.length === 2) {
        fireEvent.change(select, { target: { value: 'c1' } })
      }
      const fields = textFields()
      expect(fields.map((field) => field.getAttribute('lang'))).toEqual([
        'en',
        'ru',
        'en',
      ])
      expect(
        fields.slice(0, 2).map((field) => field.getAttribute('autocomplete')),
      ).toEqual(['off', 'off'])
      for (const field of fields) {
        expect(field.getAttribute('maxlength')).toBeNull()
      }
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R5-S7] Adding sends the texts as typed and names the student', async () => {
  for (const [language, name, message] of [
    [
      'en',
      'Anna Smith',
      "“  apple ” added to Anna Smith's dictionary. You can find it under “Other words”.",
    ],
    [
      'ru',
      'Анна Иванова',
      'Слово «  apple » добавлено в словарь ученика: Анна Иванова. Ищите в разделе «Другие слова».',
    ],
  ] as const) {
    // given
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    const gate = held()
    const data = dictionary(entries(45, { text: 'apple' }), {
      read: readAs({ name }),
      writes: {
        'POST /vocabulary': () => gate.then(() => created() as Response),
      },
    })
    backend({ '7': data.one })
    open(`${PAGE}?q=a&page=2`)
    await screen.findByText('слово-21')
    const opener = await openAdd(copy.vocabulary.add.action)
    fill('  apple ', 'яблоко', 'An apple a day.')
    const lists = listRequests().length

    // when
    const submit = submitButton(copy.vocabulary.add.submit)
    press(submit)
    fireEvent.click(submit)
    const escape = fireEvent.keyDown(dialog(), { key: 'Escape' })
    fireEvent(dialog(), new Event('cancel', { cancelable: true }))

    // then one request, busy, the dialog stays
    expect(escape).toBe(false)
    expect(writes('POST')).toEqual([
      {
        url: '/api/teacher/students/7/vocabulary',
        body: {
          courseId: 'c1',
          text: '  apple ',
          translation: 'яблоко',
          context: 'An apple a day.',
        },
      },
    ])
    expect(submit.disabled).toBe(true)
    expect(submit.getAttribute('aria-busy')).toBe('true')
    expect(submit.textContent).toContain(copy.vocabulary.add.submitting)
    expect(cancelButton(copy.vocabulary.cancel).disabled).toBe(true)
    expect(screen.getByRole('dialog')).toBeTruthy()

    // and after the 201
    await gate.release()
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitForFocus(opener)
    expect(statuses()).toContain(message)
    await waitFor(() => expect(listRequests()).toHaveLength(lists + 1))
    expect(listRequests().at(-1)!.toString()).toBe(
      'kind=ALL&page=1&size=20&q=a',
    )
    expect(here()).toBe(`${PAGE}?q=a&page=2|POP`)
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S8] Field errors and failures keep the dialog', async () => {
  // given two courses, so none is chosen
  const data = dictionary(entries(1), {
    courses: coursesAre([ENGLISH, SECOND]),
    writes: {
      'POST /vocabulary': inTurn(
        () =>
          invalid(
            ['courseId', 'REQUIRED'],
            ['text', 'REQUIRED'],
            ['translation', 'REQUIRED'],
          ),
        () => invalid(['text', 'TOO_LONG'], ['context', 'TOO_LONG']),
      ),
    },
  })
  backend({ '7': data.one })
  const view = open()
  await screen.findByText('word-01')
  await openAdd()

  // when
  press(submitButton())

  // then
  await waitForFocus(courseSelect())
  for (const [control, message] of [
    [courseSelect(), 'Choose a course.'],
    [wordField(), en.fieldErrors.REQUIRED],
    [translationField(), en.fieldErrors.REQUIRED],
  ] as const) {
    expect(control.getAttribute('aria-invalid')).toBe('true')
    expect(description(control)).toBe(message)
  }
  expect(dialogAlerts()).not.toContain(en.errors.VALIDATION_FAILED)
  fireEvent.change(wordField(), { target: { value: 'a'.repeat(201) } })
  expect(wordField().getAttribute('aria-invalid')).toBeNull()
  expect(courseSelect().getAttribute('aria-invalid')).toBe('true')
  expect(translationField().getAttribute('aria-invalid')).toBe('true')

  fireEvent.change(contextField(), { target: { value: 'b'.repeat(1001) } })
  press(submitButton())
  await waitForFocus(wordField())
  expect(description(wordField())).toBe(en.fieldErrors.TOO_LONG)
  expect(description(contextField())).toBe(en.fieldErrors.TOO_LONG)
  expect(texts()).toEqual(['a'.repeat(201), '', 'b'.repeat(1001)])
  view.unmount()
  fetchMock.mockReset()

  // and a network or server failure is a message above the buttons
  for (const [fail, message] of [
    [networkError, en.errors.generic],
    [serverError, en.errors.INTERNAL_ERROR],
  ] as const) {
    const run = await openFilled({
      courses: coursesAre([ENGLISH, SECOND]),
      writes: { 'POST /vocabulary': fail },
    })
    fireEvent.change(courseSelect(), { target: { value: 'c2' } })
    sendWithEnter()
    await inDialog().findByRole('alert')
    expect(dialogAlerts()).toEqual([message])
    expect(
      inDialog().getByRole('alert').compareDocumentPosition(cancelButton()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(texts()).toEqual(FILLED)
    expect(courseSelect().value).toBe('c2')
    await waitForFocus(submitButton())
    fireEvent.click(submitButton())
    await waitFor(() => expect(writes('POST')).toHaveLength(2))
    await inDialog().findByRole('alert')
    run.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S9] A duplicate says what the teacher cannot see', async () => {
  for (const [language, message] of [
    [
      'en',
      "This student already has this word. If you don't see it in the list, it may belong to a course you don't teach.",
    ],
    [
      'ru',
      'У ученика уже есть это слово. Если его нет в списке, возможно, оно относится к курсу, который ведёте не вы.',
    ],
  ] as const) {
    for (const dialogKind of ['add', 'edit'] as const) {
      // given
      await setUiLanguage(language)
      const copy = language === 'en' ? en : ru
      const duplicate = () => problem(409, 'DUPLICATE_ENTRY')
      backend({
        '7': dictionary(entries(1), {
          writes: {
            'POST /vocabulary': duplicate,
            'PATCH /vocabulary/01': duplicate,
          },
        }).one,
      })
      const view = open()
      await screen.findByText('word-01')
      if (dialogKind === 'add') {
        await openAdd(copy.vocabulary.add.action)
      } else {
        press(rowButton(`${copy.vocabulary.edit.action}: word-01`))
      }
      fill('apple', 'яблоко', 'An apple a day.')
      const send = () =>
        submitButton(
          dialogKind === 'add'
            ? copy.vocabulary.add.submit
            : copy.vocabulary.edit.submit,
        )

      // when
      sendWithEnter()
      await inDialog().findByRole('alert')

      // then
      expect(dialogAlerts()).toEqual([message])
      expect(
        inDialog().getByRole('alert').compareDocumentPosition(send()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(texts()).toEqual(FILLED)
      expect(screen.getByText('слово-01')).toBeTruthy()
      await waitForFocus(send())
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R5-S10] A full dictionary', async () => {
  for (const [language, message] of [
    [
      'en',
      "The student's dictionary is full. Words need to be deleted before new ones can be added.",
    ],
    [
      'ru',
      'Словарь ученика заполнен. Чтобы добавить новые слова, нужно сначала удалить часть старых.',
    ],
  ] as const) {
    // given
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend({
      '7': dictionary(entries(1), {
        writes: {
          'POST /vocabulary': () => problem(409, 'VOCABULARY_LIMIT_REACHED'),
        },
      }).one,
    })
    const view = open()
    await screen.findByText('word-01')
    await openAdd(copy.vocabulary.add.action)
    fill()

    // when
    sendWithEnter()
    await inDialog().findByRole('alert')

    // then
    expect(dialogAlerts()).toEqual([message])
    expect(texts()).toEqual(FILLED)
    await waitForFocus(submitButton(copy.vocabulary.add.submit))
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S11] The course gives no translation', async () => {
  for (const [run, reread] of [
    ['still offered', coursesAre([ENGLISH, SECOND])],
    ['another', coursesAre([SECOND])],
    ['none', coursesAre([])],
    ['failure', serverError],
    ['native en', coursesAre([course('c3', 'Russian A1', 'ru')], 'en')],
  ] as const) {
    // given
    const view = await openFilled({
      courses: inTurn(coursesAre(), reread),
      writes: {
        'POST /vocabulary': () => problem(409, 'TRANSLATION_NOT_APPLICABLE'),
      },
    })

    // when
    sendWithEnter()
    await inDialog().findByRole('alert')

    // then
    expect([studentReads(), courseReads()], run).toEqual([2, 2])
    expect(dialogAlerts(), run).toEqual([en.errors.TRANSLATION_NOT_APPLICABLE])
    expect(screen.queryByText(COURSES_FAILED), run).toBeNull()
    expect(texts(), run).toEqual(FILLED)
    if (run === 'still offered' || run === 'failure') {
      expect(courseSelect().value, run).toBe('c1')
      expect(offeredTitles()).toEqual(
        run === 'failure' ? ['English B1'] : ['English B1', 'English A2'],
      )
      await waitForFocus(submitButton())
    } else if (run === 'none') {
      expect(noSubmit()).toBeNull()
      await waitForFocus(cancelButton())
      fireEvent.click(cancelButton())
      await waitForFocus(searchBox())
    } else {
      expect(courseSelect().value, run).toBe('')
      expect(offeredTitles()).toEqual(
        run === 'another' ? ['English A2'] : ['Russian A1'],
      )
      await waitForFocus(courseSelect())
    }
    if (run === 'native en') {
      expect(translationField('Translation (English)').lang).toBe('en')
      expect(languageLine()![0]).toBe('Translations are in English')
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S12] The course is no longer available', async () => {
  for (const [run, reread] of [
    ['another', coursesAre([SECOND])],
    ['none', coursesAre([])],
    ['failure', serverError],
  ] as const) {
    // given
    const view = await openFilled({
      courses: inTurn(coursesAre(), reread),
      writes: { 'POST /vocabulary': gone },
    })

    // when
    press(submitButton())
    await inDialog().findByRole('alert')

    // then
    expect([studentReads(), courseReads()], run).toEqual([2, 2])
    expect(dialogAlerts(), run).toEqual(['This course is no longer available.'])
    expect(texts()).toEqual(FILLED)
    expect(courseSelect().value, run).toBe('')
    if (run === 'none') {
      expect(noSubmit()).toBeNull()
      await waitForFocus(cancelButton())
    } else {
      expect(offeredTitles()).toEqual(
        run === 'another' ? ['English A2'] : ['English B1'],
      )
      await waitForFocus(courseSelect())
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S13] The student was deactivated while the dialog was open', async () => {
  for (const refusal of [
    gone,
    () => problem(409, 'TRANSLATION_NOT_APPLICABLE'),
  ]) {
    // given
    const view = await openFilled({
      read: inTurn(readAs(), readAs({ active: false })),
      writes: { 'POST /vocabulary': refusal },
    })

    // when
    press(submitButton())
    await inDialog().findByRole('alert')

    // then
    expect(dialogAlerts()).toEqual([DEACTIVATED.en])
    expect(noSubmit()).toBeNull()
    expect(offeredTitles()).toEqual([])
    await waitForFocus(cancelButton())
    fireEvent.click(cancelButton())
    await waitForFocus(searchBox())
    expect(addButton().disabled).toBe(true)
    expect(description(addButton())).toBe(DEACTIVATED.en)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S14] An add that finds the student gone', async () => {
  for (const which of ['read', 'courses'] as const) {
    // given
    let removed = false
    await openFilled({
      read: () => (removed && which === 'read' ? notFound() : readAs()()),
      courses: () =>
        removed && which === 'courses' ? notFound() : coursesAre()(),
      writes: {
        'POST /vocabulary': () => {
          removed = true
          return notFound()
        },
      },
    })

    // when
    press(submitButton())

    // then
    await expectNotFound()
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S15] An idle dialog is dismissed', async () => {
  for (const how of ['escape', 'cancel', 'close'] as const) {
    // given
    const view = await openFilled({})
    const sent = fetchMock.mock.calls.length

    // when
    if (how === 'escape') {
      fireEvent(dialog(), new Event('cancel', { cancelable: true }))
    } else if (how === 'cancel') {
      fireEvent.click(cancelButton())
    } else {
      fireEvent.click(
        inDialog().getByRole('button', { name: en.ui.closeDialog }),
      )
    }

    // then
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(fetchMock.mock.calls).toHaveLength(sent)
    await waitForFocus(addButton())
    await openAdd()
    expect(texts(), how).toEqual(['', '', ''])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S16] The list is slow or fails after an add', async () => {
  for (const count of [2, 0]) {
    // given the list read after the add is held, then fails
    const gate = held()
    let lists = 0
    backend({
      '7': dictionary(entries(count), {
        list: (params) => {
          lists += 1
          return lists === 2
            ? gate.then(() => serverError())
            : searchable(entries(count))(params)
        },
      }).one,
    })
    const view = open()
    await (count
      ? screen.findByText('word-01')
      : screen.findByText(/^No words for your courses yet/))
    await openAdd()
    fill()

    // when
    press(submitButton())
    const message =
      "“apple” added to Anna Smith's dictionary. You can find it under “Other words”."
    await screen.findByText(message)

    // then while it is held
    if (count) {
      expect(wordsOf(tables()[0])).toEqual(['word-01', 'word-02'])
      expect(screen.queryByText(en.ui.loading)).toBeNull()
    } else {
      expect(screen.getByText(en.ui.loading)).toBeTruthy()
    }
    expect(main().textContent).not.toContain('No words')

    // and after the failure
    await gate.release()
    expect(alerts()).toEqual([LOAD_FAILED])
    expect(tryAgain()).toBeTruthy()
    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(main().textContent).not.toContain('No words')
    expect(tables().flatMap(wordsOf)).toEqual(
      count ? ['word-01', 'word-02'] : [],
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S17] Editing a word', async () => {
  for (const [key, value, body] of [
    ['translation', 'ель', { translation: 'ель' }],
    ['context', '', { context: '' }],
    [undefined, '', {}],
  ] as const) {
    // given an entry of the student, the answer held
    const gate = held()
    const data = dictionary([
      entry('1'),
      entry('2', { context: 'One\ntwo.' }),
      entry('3'),
    ])
    const save = data.one.writes!['PATCH /vocabulary/2']
    data.one.writes!['PATCH /vocabulary/2'] = () => {
      const answer = save() as Response
      return gate.then(() => answer)
    }
    backend({ '7': data.one })
    const view = open()
    await screen.findByText('word-2')
    const lists = listRequests().length
    press(editOf('word-2'))

    // then the dialog
    expect(
      screen.getByRole('dialog', { name: en.vocabulary.edit.title }),
    ).toBeTruthy()
    expect(
      Array.from(dialog().querySelectorAll('form p'), (p) => p.textContent),
    ).toEqual([
      'Course: English B1',
      'Lesson: Food',
      'Languages: English – Russian',
    ])
    expect(document.activeElement).toBe(textFields()[0])

    // when
    if (key) {
      fireEvent.change(textFields()[key === 'translation' ? 1 : 2], {
        target: { value },
      })
    }
    const button = submitButton(en.vocabulary.edit.submit)
    press(button)

    // then
    expect(writes('PATCH')).toEqual([
      { url: '/api/teacher/students/7/vocabulary/2', body },
    ])
    expect(button.textContent).toContain('Saving…')
    await gate.release()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(wordsOf(tables()[0])).toEqual(['word-1', 'word-2', 'word-3'])
    const row = rows(tables()[0])[1]
    expect(row.textContent).toContain('Added by the student')
    expect(row.textContent).toContain(key === 'translation' ? 'ель' : 'слово-2')
    expect(row.textContent!.includes('One\ntwo.')).toBe(key !== 'context')
    expect(h2s()).toEqual(['Food'])
    expect(listRequests()).toHaveLength(lists)
    await waitForFocus(editOf('word-2'))
    expect(statuses()).toEqual(['“word-2” saved.'])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S18] A refused edit keeps the dialog', async () => {
  for (const [fail, message] of [
    [() => invalid(['text', 'REQUIRED']), undefined],
    [networkError, en.errors.generic],
    [serverError, en.errors.INTERNAL_ERROR],
  ] as const) {
    // given
    backend({
      '7': dictionary(entries(1), {
        writes: { 'PATCH /vocabulary/01': fail },
      }).one,
    })
    const view = open()
    await screen.findByText('word-01')
    press(editOf('word-01'))
    fireEvent.change(textFields()[1], { target: { value: 'typed' } })

    // when
    sendWithEnter()

    // then
    if (message === undefined) {
      await waitForFocus(wordField())
      expect(wordField().getAttribute('aria-invalid')).toBe('true')
      expect(description(wordField())).toBe(en.fieldErrors.REQUIRED)
    } else {
      await inDialog().findByRole('alert')
      expect(dialogAlerts()).toEqual([message])
      await waitForFocus(submitButton(en.vocabulary.edit.submit))
    }
    expect(textFields()[1].value).toBe('typed')
    expect(screen.getByText('слово-01')).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S19] Delete asks first', async () => {
  for (const [language, title, body, keep, confirm] of [
    [
      'en',
      'Delete “apple”?',
      "The word is removed from the student's dictionary. This cannot be undone.",
      'Keep word',
      'Delete word',
    ],
    [
      'ru',
      'Удалить «apple»?',
      'Слово будет удалено из словаря ученика. Отменить это нельзя.',
      'Оставить слово',
      'Удалить слово',
    ],
  ] as const) {
    for (const how of ['keep', 'escape'] as const) {
      // given
      await setUiLanguage(language)
      const copy = language === 'en' ? en : ru
      backend({ '7': dictionary([entry('1', { text: 'apple' })]).one })
      const view = open()
      await screen.findByText('apple')
      const opener = rowButton(`${copy.vocabulary.delete.action}: apple`)

      // when
      press(opener)

      // then
      const asked = screen.getByRole('dialog', { name: title })
      expect(plain(description(asked))).toBe(body)
      expect(
        cancelButton(keep).compareDocumentPosition(submitButton(confirm)) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(document.activeElement).toBe(cancelButton(keep))

      // and keeping sends nothing
      if (how === 'keep') {
        fireEvent.click(cancelButton(keep))
      } else {
        fireEvent(asked, new Event('cancel', { cancelable: true }))
      }
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(writes('DELETE')).toHaveLength(0)
      await waitForFocus(opener)
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R5-S20] A confirmed delete moves focus', async () => {
  for (const run of [
    'next',
    'previous',
    'only',
    'deactivated',
    'last page',
  ] as const) {
    // given the answer held
    const all =
      run === 'last page'
        ? entries(21)
        : run === 'next' || run === 'previous'
          ? entries(3)
          : entries(1)
    const target =
      run === 'next'
        ? '02'
        : run === 'previous'
          ? '03'
          : run === 'last page'
            ? '21'
            : '01'
    const gate = held()
    const data = dictionary(all, {
      read: readAs({ active: run !== 'deactivated' }),
    })
    const remove = data.one.writes![`DELETE /vocabulary/${target}`]
    data.one.writes![`DELETE /vocabulary/${target}`] = () =>
      gate.then(() => remove() as Response)
    backend({ '7': data.one })
    const view = open(run === 'last page' ? `${PAGE}?page=2` : PAGE)
    await screen.findByText(`word-${target}`)
    await waitFor(() =>
      expect(addButton().disabled).toBe(run === 'deactivated'),
    )
    press(deleteOf(`word-${target}`))
    const lists = listRequests().length

    // when
    const confirm = submitButton(en.vocabulary.delete.confirm)
    press(confirm)
    fireEvent.click(confirm)

    // then
    expect(writes('DELETE').map((write) => write.url)).toEqual([
      `/api/teacher/students/7/vocabulary/${target}`,
    ])
    expect(confirm.textContent).toContain('Deleting…')
    await gate.release()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(`word-${target}`)).toBeNull()
    expect(statuses()).toContain(`“word-${target}” deleted.`)
    if (run === 'last page') {
      await screen.findByText('word-01')
    }
    expect(listRequests().length).toBeGreaterThan(lists)
    await waitForFocus(
      run === 'next'
        ? editOf('word-03')
        : run === 'previous'
          ? editOf('word-02')
          : run === 'deactivated'
            ? searchBox()
            : addButton(),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S21] A failed delete keeps the word', async () => {
  for (const [fail, message] of [
    [networkError, en.errors.generic],
    [serverError, en.errors.INTERNAL_ERROR],
  ] as const) {
    // given
    backend({
      '7': dictionary(entries(1), {
        writes: { 'DELETE /vocabulary/01': fail },
      }).one,
    })
    const view = open()
    await screen.findByText('word-01')
    press(deleteOf('word-01'))

    // when
    const confirm = () => submitButton(en.vocabulary.delete.confirm)
    press(confirm())

    // then
    await inDialog().findByRole('alert')
    expect(dialogAlerts()).toEqual([message])
    expect(
      confirm().compareDocumentPosition(inDialog().getByRole('alert')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(wordsOf(tables()[0])).toEqual(['word-01'])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S22] A word that is gone', async () => {
  for (const write of ['edit', 'delete'] as const) {
    // given two rows, the first deleted elsewhere
    const data = dictionary(entries(2), {
      writes: {
        'PATCH /vocabulary/01': gone,
        'DELETE /vocabulary/01': gone,
      },
    })
    backend({ '7': data.one })
    const view = open()
    await screen.findByText('word-01')
    press(write === 'edit' ? editOf('word-01') : deleteOf('word-01'))
    data.state.all = data.state.all.slice(1)
    const lists = listRequests().length

    // when
    press(
      submitButton(
        write === 'edit'
          ? en.vocabulary.edit.submit
          : en.vocabulary.delete.confirm,
      ),
    )

    // then
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByText('word-01')).toBeNull()
    const banner = within(main()).getByRole('alert')
    expect(banner.textContent).toBe('This word no longer exists.')
    expect(banner.className).toContain('danger')
    expect(listRequests()).toHaveLength(lists + 1)
    await waitForFocus(editOf('word-02'))
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R5-S23] An edit or delete that finds the student gone', async () => {
  for (const write of ['edit', 'delete'] as const) {
    // given
    let removed = false
    const remove = () => {
      removed = true
      return notFound()
    }
    backend({
      '7': dictionary(entries(2), {
        list: (params) =>
          removed ? notFound() : searchable(entries(2))(params),
        writes: {
          'PATCH /vocabulary/01': remove,
          'DELETE /vocabulary/01': remove,
        },
      }).one,
    })
    const view = open()
    await screen.findByText('word-01')
    press(write === 'edit' ? editOf('word-01') : deleteOf('word-01'))

    // when
    press(
      submitButton(
        write === 'edit'
          ? en.vocabulary.edit.submit
          : en.vocabulary.delete.confirm,
      ),
    )

    // then
    await expectNotFound()
    expect(screen.queryByRole('dialog')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test.each(['saved', 'gone'] as const)(
  '[web-vocabulary/R5-S24] One message at a time (%s)',
  async (kind) => {
    // given more than 20 entries; the second row is gone for the banner runs
    const data = dictionary(entries(45), {
      writes: {
        'DELETE /vocabulary/02': gone,
        'DELETE /vocabulary/22': gone,
      },
    })
    backend({ '7': data.one })
    open()
    await screen.findByText('word-01')
    const message = () =>
      screen.queryByText(
        kind === 'saved' ? /” saved\.$/ : 'This word no longer exists.',
      )
    // A write on the first rows of the page, which leaves its message.
    async function write() {
      const word = wordsOf(tables()[0])[0]!
      if (kind === 'saved') {
        press(editOf(word))
        press(submitButton(en.vocabulary.edit.submit))
      } else {
        press(deleteOf(word === 'word-21' ? 'word-22' : 'word-02'))
        press(submitButton(en.vocabulary.delete.confirm))
      }
      await waitFor(() => expect(message()).not.toBeNull())
    }
    const expectGone = (after: string) =>
      waitFor(() => expect(message(), after).toBeNull())

    // when a search is made, the message goes
    await write()
    type('word')
    enter()
    await expectGone('search')

    await screen.findByText('word-01')
    await write()
    fireEvent.click(pagerButton('next'))
    await expectGone('next page')

    await screen.findByText('word-21')
    await write()
    await go(-1)
    await expectGone('back')

    await screen.findByText('word-01')
    await write()
    await go(1)
    await expectGone('forward')

    // and each dialog opens
    await screen.findByText('word-21')
    for (const opener of [
      () => addButton(),
      () => editOf('word-21'),
      () => deleteOf('word-21'),
    ]) {
      await write()
      await waitFor(() => expect(addButton().disabled).toBe(false))
      press(opener())
      expect(message()).toBeNull()
      fireEvent.click(
        inDialog().getByRole('button', { name: en.ui.closeDialog }),
      )
    }
  },
)

test('[web-vocabulary/R5-S24] One message at a time (a later write)', async () => {
  // and after a later write only that write's message is shown
  backend({
    '7': dictionary(entries(3), { writes: { 'DELETE /vocabulary/02': gone } })
      .one,
  })
  open()
  await screen.findByText('word-01')
  press(deleteOf('word-02'))
  press(submitButton(en.vocabulary.delete.confirm))
  await screen.findByText('This word no longer exists.')
  press(editOf('word-01'))
  press(submitButton(en.vocabulary.edit.submit))
  await screen.findByText('“word-01” saved.')
  expect(screen.queryByText('This word no longer exists.')).toBeNull()
  press(deleteOf('word-03'))
  press(submitButton(en.vocabulary.delete.confirm))
  await screen.findByText('“word-03” deleted.')
  expect(screen.queryByText('“word-01” saved.')).toBeNull()
})

test('[web-vocabulary/R5-S25] The dialogs read in Russian', async () => {
  // given
  await setUiLanguage('ru')
  backend({ '7': dictionary([entry('1', { text: 'apple' })]).one })
  open()
  await screen.findByText('apple')

  // when a word is added
  await openAdd('Добавить слово')
  expect(screen.getByRole('dialog', { name: 'Новое слово' })).toBeTruthy()
  expect(plain(dialog().querySelector('label')!.textContent)).toBe('Курс')
  fill('pear', 'груша', '')
  press(submitButton('Добавить'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  // and edited
  press(rowButton('Изменить: apple'))
  expect(screen.getByRole('dialog', { name: 'Изменение слова' })).toBeTruthy()
  press(submitButton('Сохранить'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(statuses()).toEqual(['Сохранено: «apple».'])

  // and deleted
  press(rowButton('Удалить: apple'))
  expect(screen.getByRole('dialog', { name: 'Удалить «apple»?' })).toBeTruthy()
  expect(cancelButton('Оставить слово')).toBeTruthy()
  press(submitButton('Удалить слово'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(statuses()).toEqual(['Удалено: «apple».'])
})

// A teacher imports words for a student (web-vocabulary R11).

const IMPORT = 'POST /vocabulary/import'
const PASTED = 'apple - яблоко\npear - груша'

// An answer of the import: of `added` and `skipped` only the number is used.
const report = (added: number, skipped = 0, rejected: number[] = []) =>
  Response.json({
    added: Array(added).fill({}),
    skipped: Array(skipped).fill({}),
    rejected: rejected.map((line) => ({
      line,
      field: 'line',
      code: 'INVALID_FORMAT',
    })),
  })

// The page's "Import", which stands before the dialog's in the document.
const importButton = (name = en.vocabulary.import.action) =>
  screen.getAllByRole<HTMLButtonElement>('button', { name })[0]
const importText = (copy = en) =>
  inDialog().getByRole<HTMLTextAreaElement>('textbox', {
    name: copy.vocabulary.import.text,
  })
const importPrimary = () =>
  dialog().querySelector<HTMLButtonElement>('button[type="submit"]')

async function openImport(copy = en) {
  const name = copy.vocabulary.import.action
  await waitFor(() => expect(importButton(name).disabled).toBe(false))
  press(importButton(name))
  return importButton(name)
}

// Sent from the text field, so that only the dialog moves the focus afterwards.
async function sendImport() {
  const box = dialog().querySelector('textarea')!
  box.focus()
  await act(async () => {
    fireEvent.submit(dialog().querySelector('form')!)
  })
}

// The page over one row, the import dialog open and filled.
async function openFilledImport(over: Student, copy = en) {
  const data = dictionary(entries(1), over)
  backend({ '7': data.one })
  const view = open()
  await screen.findByText('word-01')
  await openImport(copy)
  fireEvent.change(importText(copy), { target: { value: PASTED } })
  return view
}

test("[web-vocabulary/R11-S1] The teacher's Import button follows Add word", async () => {
  const never = new Promise<Response>(() => {})
  const runs: Array<[string, Student, string | undefined]> = [
    ['suitable', { courses: coursesAre() }, undefined],
    ['no course', { courses: coursesAre([]) }, NO_COURSE.en],
    [
      'deactivated',
      { read: readAs({ active: false }), courses: coursesAre() },
      DEACTIVATED.en,
    ],
    ['held', { courses: () => never }, undefined],
    ['failed', { courses: serverError }, undefined],
  ]
  for (const [name, over, hint] of runs) {
    // given
    backend({ '7': dictionary(entries(1), over).one })

    // when
    const view = open()
    await screen.findByText('word-01')
    await act(async () => {})

    // then
    const button = importButton()
    expect(
      Array.from(button.parentElement!.children, (child) => child.textContent),
      name,
    ).toEqual(['Import', 'Add word'])
    expect(button.disabled, name).toBe(name !== 'suitable')
    expect(addButton().disabled, name).toBe(name !== 'suitable')
    if (hint) {
      expect(screen.getAllByText(hint), name).toHaveLength(1)
      expect(description(button), name).toBe(hint)
      expect(description(addButton()), name).toBe(hint)
    } else {
      expect(button.getAttribute('aria-describedby'), name).toBeNull()
      expect(addButton().getAttribute('aria-describedby'), name).toBeNull()
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R11-S2] A teacher imports words for a student', async () => {
  const runs = [
    [
      'en',
      en,
      'Anna Smith',
      'English – Russian',
      "2 words added to Anna Smith's dictionary. You can find the new words under “Other words”.",
    ],
    [
      'ru',
      ru,
      'Анна Иванова',
      'Английский – Русский',
      'Словарь ученика: Анна Иванова. Добавлено 2 слова. Ищите в разделе «Другие слова».',
    ],
  ] as const
  for (const [language, copy, name, pair, message] of runs) {
    // given
    await setUiLanguage(language)
    const data = dictionary(entries(1), {
      read: readAs({ name }),
      courses: coursesAre([ENGLISH, SECOND]),
      writes: { [IMPORT]: () => report(2) },
    })
    backend({ '7': data.one })
    const view = open()
    await screen.findByText('word-01')

    // when
    const opener = await openImport(copy)
    expect(
      Array.from(courseSelect(copy).options)
        .filter((option) => option.value !== '')
        .map((option) => option.textContent),
    ).toEqual(['English B1', 'English A2'])
    fireEvent.change(courseSelect(copy), { target: { value: 'c1' } })
    expect(inDialog().getByText(pair)).toBeTruthy()
    const sample = inDialog().getByText('apple')
    expect(sample.getAttribute('lang')).toBe('en')
    expect(inDialog().getByText('яблоко').getAttribute('lang')).toBe('ru')
    fireEvent.change(importText(copy), { target: { value: PASTED } })
    const lists = listRequests().length
    await sendImport()

    // then
    expect(writes('POST'), language).toEqual([
      {
        url: '/api/teacher/students/7/vocabulary/import',
        body: { courseId: 'c1', text: PASTED },
      },
    ])
    expect(screen.queryByRole('dialog'), language).toBeNull()
    expect(document.activeElement, language).toBe(opener)
    await waitFor(() => expect(listRequests()).toHaveLength(lists + 1))
    expect(statuses()).toContain(message)
    view.unmount()
    fetchMock.mockReset()
  }
})

test("[web-vocabulary/R11-S3] The teacher's partial result and limit", async () => {
  const runs = [
    [
      'en',
      en,
      'Anna Smith',
      "1 word added to Anna Smith's dictionary, 1 already there, 1 line not imported.",
      "Nothing was added: these words would take the student's dictionary over its limit. Import fewer lines or delete words.",
    ],
    [
      'ru',
      ru,
      'Анна Иванова',
      'Словарь ученика: Анна Иванова. Добавлено 1 слово, 1 уже в словаре, 1 строка не импортирована.',
      'Ничего не добавлено: с этими словами словарь ученика превысил бы лимит. Импортируйте меньше строк или удалите слова.',
    ],
  ] as const
  for (const [language, copy, name, banner, limit] of runs) {
    // given
    await setUiLanguage(language)
    const view = await openFilledImport(
      {
        read: readAs({ name }),
        writes: {
          [IMPORT]: inTurn(
            () => report(1, 1, [2]),
            () => problem(409, 'VOCABULARY_LIMIT_REACHED'),
          ),
        },
      },
      copy,
    )

    // when
    await sendImport()

    // then
    expect(statusTexts(inDialog()).map(plain), language).toContain(banner)

    // and then
    await sendImport()
    expect(dialogAlerts(), language).toEqual([limit])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R11-S4] A refusal reads the student and the courses again', async () => {
  const notApplicable = () => problem(409, 'TRANSLATION_NOT_APPLICABLE')
  const runs = [
    ['another course', gone, true],
    ['deactivated after 404', gone, false],
    ['deactivated after 409', notApplicable, false],
  ] as const
  for (const [name, refusal, active] of runs) {
    // given
    const view = await openFilledImport({
      read: inTurn(readAs(), readAs({ active })),
      courses: inTurn(coursesAre(), coursesAre([SECOND])),
      writes: { [IMPORT]: refusal },
    })

    // when
    await sendImport()
    await inDialog().findByRole('alert')

    // then
    expect(studentReads(), name).toBe(2)
    expect(courseReads(), name).toBe(2)
    expect(importText().value, name).toBe(PASTED)
    if (active) {
      expect(dialogAlerts(), name).toEqual([
        'This course is no longer available.',
      ])
      expect(courseSelect().value, name).toBe('')
      await waitForFocus(courseSelect())
    } else {
      expect(dialogAlerts(), name).toEqual([DEACTIVATED.en])
      expect(importPrimary(), name).toBeNull()
      await waitForFocus(cancelButton())
      fireEvent.click(cancelButton())
      await waitForFocus(searchBox())
      expect(importButton().disabled, name).toBe(true)
      expect(description(importButton()), name).toBe(DEACTIVATED.en)
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R11-S5] An import that finds the student gone', async () => {
  // given
  let removed = false
  await openFilledImport({
    read: () => (removed ? notFound() : readAs()()),
    writes: {
      [IMPORT]: () => {
        removed = true
        return notFound()
      },
    },
  })

  // when
  await sendImport()

  // then
  await expectNotFound()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('[web-vocabulary/R3-S18] An answer that removes the focused row keeps the focus on the page', async () => {
  // given a search whose answer is held, and "Edit" then "Cancel" on a row before it
  const gate = held()
  const data = searchable(entries(3))
  backend({
    '7': {
      list: (params) =>
        params.get('q')
          ? gate.then(() => data(params) as Response)
          : data(params),
    },
  })
  open()
  await screen.findByText('word-01')
  type('word-02')
  enter()
  press(editOf('word-01'))
  fireEvent.click(cancelButton())
  await waitForFocus(editOf('word-01'))

  // when the answer arrives without that row
  await gate.release()

  // then
  await waitFor(() => expect(screen.queryByText('word-01')).toBeNull())
  await waitForFocus(searchBox())
})
