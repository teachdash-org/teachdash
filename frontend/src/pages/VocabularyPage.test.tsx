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
import { setWide } from '../test-viewport'
import { icons } from '../ui/icons'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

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

function backend(
  list: ListHandler,
  routes: Record<string, Handler> = {},
  role: string | null = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () =>
      role === null
        ? problem(401, 'UNAUTHENTICATED')
        : Response.json({
            id: '1',
            name: 'Sam Student',
            email: 's@example.com',
            role,
            timeZone: 'UTC',
            nativeLanguage: 'ru',
          }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () => Response.json([]),
    'admin/teachers': () => Response.json({ items: [], total: 0 }),
    'teacher/courses': () => Response.json({ items: [], total: 0 }),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const [path, query = ''] = url.replace('/api/', '').split('?')
    if (path === 'student/vocabulary') {
      return Promise.resolve(list(new URLSearchParams(query)))
    }
    const handler = all[path]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function listRequests() {
  return fetchMock.mock.calls
    .map((call) => String(call[0]))
    .filter((url) => url.startsWith('/api/student/vocabulary'))
    .map((url) => new URLSearchParams(url.split('?')[1] ?? ''))
}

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

function open(path = '/student/vocabulary', wide = true) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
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
  return { promise, release }
}

const pause = (ms = 400) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

const main = () => screen.getByRole('main')
const searchBox = (name = en.vocabulary.search.label) =>
  screen.getByRole<HTMLInputElement>('searchbox', { name })
const type = (text: string) =>
  fireEvent.change(searchBox(), { target: { value: text } })
const enter = () => fireEvent.submit(searchBox().closest('form')!)
const tables = () => screen.queryAllByRole('table')
const pagers = () =>
  screen.queryAllByRole('navigation', { name: en.adminTeachers.pager.label })
const pagerButton = (which: 'previous' | 'next', bar = 0) =>
  within(pagers()[bar]).getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.pager[which],
  })
// The one status region of the page's own announcements.
const region = () => {
  const regions = within(main()).getAllByRole('status')
  expect(regions).toHaveLength(1)
  return regions[0]
}
const h2s = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent)
// The course line under each group heading, or null.
const courseLines = () =>
  screen
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.nextElementSibling?.textContent ?? null)
const wordsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('[lang]')!.textContent)
const listArea = () =>
  main().querySelector<HTMLElement>('[aria-busy="true"]') ?? undefined

test('[web-vocabulary/R1-S1] Only a student reaches the page', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
    [null, en.login.title],
  ] as const) {
    // given
    backend(searchable(entries(1)), {}, role)

    // when
    const view = open()

    // then
    expect(
      await screen.findByRole('heading', { level: 1, name: landing }),
    ).toBeTruthy()
    await act(async () => {})
    expect(listRequests()).toHaveLength(0)
    expect(
      fetchMock.mock.calls.filter((call) =>
        String(call[0]).includes('student/courses'),
      ),
    ).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R1-S3] Lessons with the same title and entries without a lesson', async () => {
  // given two "Food" lessons of two courses and two entries with no lesson
  backend(
    searchable([
      entry('1'),
      entry('2', { lesson: { id: 'l9', title: 'Food' }, course: A2 }),
      entry('3', { lesson: null }),
      entry('4', { lesson: null, course: null }),
    ]),
  )

  // when
  const view = open()
  await screen.findByText('word-1')

  // then
  expect(h2s()).toEqual(['Food', 'Food', en.vocabulary.group.other])
  expect(courseLines()).toEqual(['English B1', 'English A2', null])
  expect(tables().map(wordsOf)).toEqual([
    ['word-1'],
    ['word-2'],
    ['word-3', 'word-4'],
  ])
  view.unmount()

  // and one group of entries without a lesson still has its heading
  backend(searchable(entries(2, { lesson: null })))
  open()
  await screen.findByText('word-01')
  expect(h2s()).toEqual([en.vocabulary.group.other])
  expect(courseLines()).toEqual([null])
})

test('[web-vocabulary/R1-S4] Missing sentence, course and lesson leave nothing in their place', async () => {
  // given
  backend(searchable([entry('1', { course: null, lesson: null })]))

  // when
  open()
  await screen.findByText('word-1')

  // then
  expect(h2s()).toEqual([en.vocabulary.group.other])
  const row = within(tables()[0]).getAllByRole('row')[1]
  expect(row.textContent).toBe('word-1слово-1English – Russian')
  expect(main().textContent).not.toContain('null')
  expect(main().textContent).not.toContain('English B1')
})

test('[web-vocabulary/R1-S5] A group cut by a page border repeats its heading', async () => {
  // given 21 entries, the 20th and 21st of "Travel"
  const all = entries(21).map((item, index) =>
    index >= 19 ? { ...item, lesson: TRAVEL } : item,
  )
  backend(searchable(all))

  // when page 1 is opened
  open()
  await screen.findByText('word-01')

  // then
  expect(h2s()).toEqual(['Food', 'Travel'])
  expect(courseLines()).toEqual(['English B1', 'English B1'])
  expect(wordsOf(tables()[1])).toEqual(['word-20'])

  // and page 2 repeats the heading over its own row, with no "continued"
  fireEvent.click(pagerButton('next'))
  await screen.findByText('word-21')
  expect(h2s()).toEqual(['Travel'])
  expect(courseLines()).toEqual(['English B1'])
  expect(wordsOf(tables()[0])).toEqual(['word-21'])
  expect(main().textContent).not.toMatch(/continued/i)
})

test('[web-vocabulary/R1-S6] Each part carries its language and is shown as sent', async () => {
  // given
  const markup = '<img src=x onerror=alert(1)>'
  const sentence = 'An apple\na day.'
  backend(
    searchable([
      entry('1', {
        text: '  apple ',
        translation: 'яблоко',
        context: sentence,
      }),
      entry('2', {
        text: 'Ёлка',
        translation: 'fir tree',
        sourceLanguage: 'ru',
        translationLanguage: 'en',
      }),
      entry('3', { text: markup }),
    ]),
  )

  // when
  open()
  await screen.findByText('Ёлка')

  // then each part is its own element with its language and the exact text
  const exact = (text: string) =>
    screen.getByText(text, {
      exact: true,
      normalizer: (value) => value,
    })
  expect(exact('  apple ').getAttribute('lang')).toBe('en')
  expect(exact('яблоко').getAttribute('lang')).toBe('ru')
  expect(exact(sentence).getAttribute('lang')).toBe('en')
  expect(exact('Ёлка').getAttribute('lang')).toBe('ru')
  expect(exact('fir tree').getAttribute('lang')).toBe('en')
  expect(exact(markup).textContent).toBe(markup)
  expect(main().querySelector('img')).toBeNull()
  // and titles have none
  expect(
    screen
      .getByRole('heading', { level: 2, name: 'Food' })
      .closest('[lang]:not(html)'),
  ).toBeNull()
  expect(screen.getByText('English B1').closest('[lang]:not(html)')).toBeNull()
})

test("[web-vocabulary/R1-S7] A teacher's entry carries the badge", async () => {
  // given
  backend(searchable([entry('1', { addedBy: 'TEACHER' }), entry('2')]))

  // when
  open()
  await screen.findByText('word-1')

  // then only the first row has the badge, with the hidden "people" icon
  const [, first, second] = within(tables()[0]).getAllByRole('row')
  const badge = within(first).getByText(en.vocabulary.fromTeacher)
  expect(badge.className).toContain('neutral')
  const people = render(<icons.people size="small" />)
  const icon = badge.querySelector('svg')!
  expect(icon.innerHTML).toBe(people.container.querySelector('svg')!.innerHTML)
  people.unmount()
  expect(icon.getAttribute('aria-hidden')).toBe('true')
  expect(second.textContent).not.toContain(en.vocabulary.fromTeacher)
})

test('[web-vocabulary/R1-S10] Typing searches after a pause and Enter at once', async () => {
  for (const submit of [false, true]) {
    // given
    backend(searchable(entries(45, { text: 'app' })))
    const view = open('/student/vocabulary?page=3')
    await screen.findByText('слово-41')
    expect(searchBox().closest('[role="search"]')).toBeTruthy()
    expect(searchBox().maxLength).toBe(200)
    searchBox().focus()

    // when
    type('  a')
    await pause(100)
    type('  ap')
    await pause(100)
    type('  app ')
    expect(listRequests()).toHaveLength(1)
    if (submit) {
      expect(enter()).toBe(false)
      expect(listRequests()).toHaveLength(2)
    } else {
      await pause(200)
      expect(listRequests()).toHaveLength(1)
    }
    await waitFor(() => expect(listRequests()).toHaveLength(2))
    await pause()

    // then
    expect(listRequests()).toHaveLength(2)
    expect(listRequests()[1].get('q')).toBe('app')
    expect(listRequests()[1].get('page')).toBe('0')
    expect(here()).toBe('/student/vocabulary?q=app|REPLACE')
    expect(document.activeElement).toBe(searchBox())

    // and Enter with the URL's text sends nothing
    enter()
    await pause(100)
    expect(listRequests()).toHaveLength(2)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R1-S11] The view is read from the URL and bad values are cleaned', async () => {
  const long = 'a'.repeat(199)
  for (const [search, q, page, url] of [
    ['?q=app&page=2', 'app', '1', '?q=app&page=2|POP'],
    ['?page=abc', '', '0', '|REPLACE'],
    ['?page=0', '', '0', '|REPLACE'],
    ['?q=%20%20', '', '0', '|REPLACE'],
    [`?q=${long}%F0%9F%98%80zz`, long, '0', `?q=${long}|REPLACE`],
  ] as const) {
    // given
    backend(searchable(entries(45, { text: `app ${long}` })))

    // when
    const view = open(`/student/vocabulary${search}`)
    await waitFor(() => expect(tables()).not.toHaveLength(0))

    // then
    expect(searchBox().value, search).toBe(q)
    expect(listRequests().at(-1)!.get('q') ?? '', search).toBe(q)
    expect(listRequests().at(-1)!.get('page'), search).toBe(page)
    await waitFor(() => expect(here()).toBe(`/student/vocabulary${url}`))
    expect(screen.queryByRole('alert')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R1-S12] The pager and Back and Forward', async () => {
  // given 20 entries there is no pager
  backend(searchable(entries(20)))
  const twenty = open()
  await screen.findByText('word-20')
  expect(pagers()).toHaveLength(0)
  twenty.unmount()
  fetchMock.mockReset()

  // given 45 entries
  backend(searchable(entries(45)))
  open()
  await screen.findByText('word-01')
  expect(pagers()).toHaveLength(2)
  for (const pager of pagers()) {
    expect(pager.textContent).toContain('Page 1 of 3')
  }

  // when a search is pending and "Next page" is pressed
  searchBox().focus()
  type('word-4')
  pagerButton('next').focus()
  fireEvent.click(pagerButton('next'))

  // then the URL is pushed, the search is dropped and focus stays on a pager button
  await screen.findByText('word-21')
  await pause()
  expect(here()).toBe('/student/vocabulary?page=2|PUSH')
  expect(listRequests().map((params) => params.get('q'))).toEqual([null, null])
  expect(searchBox().value).toBe('')
  expect(document.activeElement).toBe(pagerButton('next'))

  // and Back and Forward restore rows and field, without focusing the h1
  const h1 = screen.getByRole('heading', { level: 1 })
  await go(-1)
  await screen.findByText('word-01')
  expect(screen.queryByText('word-21')).toBeNull()
  await go(1)
  await screen.findByText('word-21')
  expect(document.activeElement).not.toBe(h1)

  // and between two searches
  await go('/student/vocabulary?q=word-1')
  await screen.findByText('word-10')
  await go('/student/vocabulary?q=word-2')
  await screen.findByText('word-20')
  await go(-1)
  await screen.findByText('word-10')
  expect(searchBox().value).toBe('word-1')
  await go(1)
  await screen.findByText('word-20')
  expect(searchBox().value).toBe('word-2')
})

test('[web-vocabulary/R1-S13] Old rows stay while loading and a late answer is ignored', async () => {
  // given both searches are held
  const first = held()
  const second = held()
  const answer = searchable(entries(3))
  backend((params) => {
    if (params.get('q') === 'word-01') {
      return first.promise.then(() => answer(params))
    }
    if (params.get('q') === 'word-02') {
      return second.promise.then(() => answer(params))
    }
    return answer(params)
  })
  open()
  await screen.findByText('word-01')

  // when
  type('word-01')
  enter()
  type('word-02')
  enter()
  expect(listRequests()).toHaveLength(3)

  // then the old rows stay, busy
  expect(listArea()).toBeDefined()
  expect(wordsOf(tables()[0])).toHaveLength(3)

  // and the second answer is shown, the late first one changes nothing
  await act(async () => second.release())
  await waitFor(() => expect(wordsOf(tables()[0])).toEqual(['word-02']))
  expect(listArea()).toBeUndefined()
  await act(async () => first.release())
  await pause(50)
  expect(wordsOf(tables()[0])).toEqual(['word-02'])
})

test('[web-vocabulary/R1-S14] A page past the end goes to the last page', async () => {
  // given page 9 is held on its last page
  const gate = held()
  const answer = searchable(entries(45))
  backend((params) =>
    params.get('page') === '8'
      ? gate.promise.then(() => answer(params))
      : answer(params),
  )
  let emptyShown = false
  const watcher = new MutationObserver(() => {
    if (/No words/.test(document.body.textContent ?? '')) emptyShown = true
  })
  watcher.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  })

  // when
  open('/student/vocabulary?page=9')
  await waitFor(() => expect(listRequests()).toHaveLength(1))

  // then
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  await act(async () => gate.release())
  await screen.findByText('word-41')
  watcher.disconnect()
  expect(emptyShown).toBe(false)
  expect(here()).toBe('/student/vocabulary?page=3|REPLACE')
  expect(listRequests().map((params) => params.get('page'))).toEqual(['8', '2'])
  expect(pagers()[0].textContent).toContain('Page 3 of 3')
})

test('[web-vocabulary/R1-S15] Loading', async () => {
  // given
  const gate = held()
  backend(() =>
    gate.promise.then(() =>
      searchable(entries(30))(new URLSearchParams('page=0&size=20')),
    ),
  )

  // when
  open()

  // then
  expect(
    await screen.findByRole('heading', { level: 1, name: en.rail.dictionary }),
  ).toBeTruthy()
  expect(searchBox()).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(tables()).toHaveLength(0)
  expect(pagers()).toHaveLength(0)
  expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
  await act(async () => gate.release())
  await screen.findByText('word-01')
  expect(screen.queryByText(en.ui.loading)).toBeNull()
})

test('[web-vocabulary/R1-S17] A search with no match can be cleared', async () => {
  // given
  backend(searchable(entries(3)))

  // when
  open('/student/vocabulary?q=zzz&page=2')
  const text = await screen.findByText('No words match “zzz”.')

  // then there is no table and no pager
  expect(text).toBeTruthy()
  expect(tables()).toHaveLength(0)
  expect(pagers()).toHaveLength(0)

  // and "Clear search" empties the field, focuses it and loads page 1
  fireEvent.click(
    screen.getByRole('button', { name: en.vocabulary.search.clear }),
  )
  expect(document.activeElement).toBe(searchBox())
  await screen.findByText('word-01')
  expect(searchBox().value).toBe('')
  expect(here()).toBe('/student/vocabulary|REPLACE')
  expect(listRequests().at(-1)!.get('page')).toBe('0')
  expect(listRequests().at(-1)!.get('q')).toBeNull()
})

test('[web-vocabulary/R1-S18] A load error and Try again', async () => {
  const failures: Array<[string, () => Response | Promise<Response>]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', () => problem(500, 'INTERNAL_ERROR')],
    ['no items', () => Response.json({ total: 0 })],
    ['a malformed entry', () => Response.json({ items: [{}], total: 1 })],
  ]
  for (const [name, fail] of failures) {
    // given
    const retry = held()
    let calls = 0
    let failing = true
    backend((params) => {
      calls += 1
      if (calls === 1) return fail()
      return retry.promise.then(() =>
        failing ? fail() : searchable(entries(1))(params),
      )
    })
    const view = open()

    // then before the press: the alert and a secondary button under the header
    const alert = await screen.findByRole('alert')
    expect(alert.textContent, name).toBe(en.vocabulary.loadFailed)
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: en.ui.tryAgain,
    })
    expect(button.className).toContain('secondary')
    expect(
      alert.compareDocumentPosition(searchBox()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(tables()).toHaveLength(0)
    expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
    expect(screen.queryByText(en.ui.loading)).toBeNull()

    // when pressed twice while pending
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)

    // then one request, aria-disabled, focus kept
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button)
    expect(calls, name).toBe(2)

    // and a failed retry keeps the alert and the button
    await act(async () => retry.release())
    expect(screen.getByRole('alert').textContent).toBe(en.vocabulary.loadFailed)
    expect(document.activeElement).toBe(button)

    // and a successful one moves focus to the search field
    failing = false
    fireEvent.click(button)
    await screen.findByText('word-01')
    expect(screen.queryByRole('alert')).toBeNull()
    await waitForFocus(searchBox())
    view.unmount()
    fetchMock.mockReset()
  }

  // and focus stays where the student moved it meanwhile
  const gate = held()
  let calls = 0
  backend((params) =>
    ++calls === 1
      ? problem(500, 'INTERNAL_ERROR')
      : gate.promise.then(() => searchable(entries(1))(params)),
  )
  open()
  const button = await screen.findByRole('button', { name: en.ui.tryAgain })
  button.focus()
  fireEvent.click(button)
  const elsewhere = screen.getByRole('link', { name: en.rail.home })
  elsewhere.focus()
  await act(async () => gate.release())
  await screen.findByText('word-01')
  expect(document.activeElement).toBe(elsewhere)
})

test('[web-vocabulary/R1-S19] Searches and pages are announced', async () => {
  const counts: Record<string, number> = { three: 3, one: 1, none: 0, five: 5 }
  const list: ListHandler = async (params) => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    const q = params.get('q')
    const all = entries(q ? counts[q] : 45)
    const start = Number(params.get('page')) * 20
    return Response.json({
      items: all.slice(start, start + 20),
      total: all.length,
    })
  }
  for (const language of ['en', 'ru'] as const) {
    // given a loaded page with an empty region
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend(list)
    const view = open()
    await screen.findByText('word-01')
    const status = region()
    expect(status.textContent).toBe('')
    const seen: string[] = []
    new MutationObserver(() => seen.push(status.textContent ?? '')).observe(
      status,
      { childList: true, characterData: true, subtree: true },
    )

    // when
    const messages =
      language === 'en'
        ? [
            ['three', '3\u00a0words found'],
            ['one', '1\u00a0word found'],
            ['none', 'No words match the search'],
          ]
        : [
            ['three', 'Найдено 3\u00a0слова'],
            ['one', 'Найдено 1\u00a0слово'],
            ['five', 'Найдено 5\u00a0слов'],
            ['none', 'По запросу слов не найдено'],
          ]
    for (const [q, message] of messages) {
      fireEvent.change(searchBox(copy.vocabulary.search.label), {
        target: { value: q },
      })
      await waitFor(() => expect(status.textContent).toBe(message))
    }

    // then each was said once
    for (const [, message] of messages) {
      expect(seen.filter((text) => text === message)).toHaveLength(1)
    }
    view.unmount()
    fetchMock.mockReset()
  }

  // and a page change
  await setUiLanguage('en')
  backend(list)
  open()
  await screen.findByText('word-01')
  fireEvent.click(pagerButton('next'))
  await waitFor(() => expect(region().textContent).toBe('Page 2 of 3'))
})

test('[web-client/R36-S11] A failed Log out shows an error on the student dictionary page', async () => {
  const failures: Array<[string, Handler]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['500', () => problem(500, 'INTERNAL_ERROR')],
  ]
  for (const wide of [true, false]) {
    for (const [name, fail] of failures) {
      // given
      backend(searchable(entries(1)), { 'auth/logout': fail })
      const view = open('/student/vocabulary', wide)
      await screen.findByText('word-01')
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
      const alert = await within(main()).findByRole('alert')
      expect(alert.textContent, name).toBe(en.header.logoutError)
      const h1 = within(main()).getByRole('heading', { level: 1 })
      expect(
        h1.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(menu.hidden).toBe(true)
      expect(document.activeElement).toBe(trigger)
      view.unmount()
    }
  }
})
