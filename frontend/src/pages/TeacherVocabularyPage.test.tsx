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
  expect(listRequests().map(String)).toEqual(['page=0&size=20'])
  expect(reads('7')).toHaveLength(1)
  expect(reads('7/vocabulary/courses')).toHaveLength(1)
  expect(main().textContent).toContain('Dictionary for Anna Smith3Add word')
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
  for (const [code, name] of [
    ['ru', 'Russian'],
    ['en', 'English'],
  ]) {
    // given
    const read = held()
    backend({
      '7': {
        courses: () => read.then(() => courses(code)),
        list: searchable(entries(1)),
      },
    })

    // when
    const view = open()
    await screen.findByText('word-01')

    // then
    expect(languageLine()).toBeNull()
    await read.release()
    const line = await screen.findByText(
      `Translations are in ${name}, the student's native language.`,
    )
    expect(line.tagName).toBe('P')
    expect(line.className).not.toMatch(/strong|body/)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R4-S8] Search is kept in the URL and announced', async () => {
  for (const submit of [false, true]) {
    for (const found of [3, 1, 0]) {
      // given
      const list = searchable([
        ...entries(45),
        ...Array.from({ length: found }, (_, index) =>
          entry(`a${index}`, { text: `app-${index}` }),
        ),
      ])
      backend({ '7': { list } })
      const view = open(`${PAGE}?page=3`)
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
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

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
  expect(tables()).toHaveLength(0)
  expect(pagers()).toHaveLength(0)
  expect(main().textContent).not.toContain('No words')
})

test('[web-vocabulary/R4-S12] An empty dictionary', async () => {
  for (const [read, name] of [
    [undefined, 'Anna Smith'],
    [serverError, 'the student'],
  ] as const) {
    // given
    backend({ '7': { read } })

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
  expect(listRequests().at(-1)!.toString()).toBe('page=0&size=20')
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
