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
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const [path, query = ''] = url.replace('/api/', '').split('?')
    // A write is its own route, so a list handler never answers it.
    if (path === 'student/vocabulary' && init?.method === 'POST') {
      return Promise.resolve(all['POST student/vocabulary']())
    }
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
    .filter((call) => (call[1] as RequestInit | undefined)?.method !== 'POST')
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
// The status region of the page's own announcements (searches and pages).
const region = () => {
  const regions = within(main()).getAllByRole('status')
  // the first is the message region of a write, empty here
  expect(regions).toHaveLength(2)
  expect(regions[0].textContent).toBe('')
  return regions[1]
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

// Adding a word (web-vocabulary R2).

const course = (
  id: string,
  title: string,
  targetLanguage: string | null = 'en',
) => ({ id, title, instructionLanguage: 'ru', targetLanguage })

const ENGLISH = course('c1', 'English B1')
const SECOND = course('c2', 'English A2')

// Each call takes the next answer; the last one stays.
function inTurn(...answers: Handler[]): Handler {
  let index = 0
  return () => answers[Math.min(index++, answers.length - 1)]()
}

const coursesAre =
  (...list: unknown[]): Handler =>
  () =>
    Response.json(list)
const serverError: Handler = () => problem(500, 'INTERNAL_ERROR')
const networkError: Handler = () =>
  Promise.reject(new TypeError('Failed to fetch'))
const created: Handler = () => new Response(null, { status: 201 })

function invalid(...errors: [string, string][]) {
  return new Response(
    JSON.stringify({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: errors.map(([field, code]) => ({ field, code })),
    }),
    {
      status: 400,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )
}

const posts = () =>
  fetchMock.mock.calls
    .filter((call) => (call[1] as RequestInit | undefined)?.method === 'POST')
    .map((call) => JSON.parse(String((call[1] as RequestInit).body)))
const courseRequests = () =>
  fetchMock.mock.calls.filter((call) => call[0] === '/api/student/courses')
    .length

const addButton = (name = en.vocabulary.add.action) =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const dialog = () => screen.getByRole<HTMLDialogElement>('dialog')
const inDialog = () => within(dialog())
const courseSelect = (copy = en) =>
  inDialog().getByRole<HTMLSelectElement>('combobox', {
    name: copy.vocabulary.form.course,
  })
const field = (key: 'word' | 'translation' | 'context', copy = en) =>
  inDialog().getByRole<HTMLInputElement>('textbox', {
    name: copy.vocabulary.form[key],
  })
const submitButton = (name = en.vocabulary.add.submit) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const cancelButton = () =>
  inDialog().getByRole<HTMLButtonElement>('button', {
    name: en.vocabulary.cancel,
  })
const offeredTitles = () =>
  Array.from(courseSelect().options)
    .filter((option) => option.value !== '')
    .map((option) => option.textContent)
const chosenText = () =>
  courseSelect().selectedOptions[0]?.textContent ?? undefined

async function openDialog(name = en.vocabulary.add.action) {
  await waitFor(() => expect(addButton(name).disabled).toBe(false))
  const button = addButton(name)
  button.focus()
  fireEvent.click(button)
  return button
}

function fill(
  word = 'apple',
  translation = 'яблоко',
  context = 'An apple a day.',
  copy = en,
) {
  fireEvent.change(field('word', copy), { target: { value: word } })
  fireEvent.change(field('translation', copy), {
    target: { value: translation },
  })
  fireEvent.change(field('context', copy), { target: { value: context } })
}

const press = (button: HTMLElement) => {
  button.focus()
  fireEvent.click(button)
}

// Sent with Enter from a field: jsdom leaves focus on a button it disables, so only this
// shows that the dialog itself moves focus to "Add" after a refusal.
function sendWithEnter() {
  field('translation').focus()
  fireEvent.submit(dialog().querySelector('form')!)
}

// The page over one row, the dialog open and filled.
async function openFilled(routes: Record<string, Handler>) {
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH),
    ...routes,
  })
  const view = open()
  await openDialog()
  fill()
  return view
}

const description = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')

const textsStay = () => {
  expect(field('word').value).toBe('apple')
  expect(field('translation').value).toBe('яблоко')
  expect(field('context').value).toBe('An apple a day.')
}

const dialogAlerts = () =>
  inDialog()
    .queryAllByRole('alert')
    .map((alert) => alert.textContent)

test('[web-vocabulary/R1-S16] An empty dictionary', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend(searchable([]), { 'student/courses': coursesAre(ENGLISH) })

    // when
    const view = open()

    // then
    expect(await screen.findByText(copy.vocabulary.empty)).toBeTruthy()
    expect(searchBox(copy.vocabulary.search.label)).toBeTruthy()
    await waitFor(() =>
      expect(addButton(copy.vocabulary.add.action).disabled).toBe(false),
    )
    expect(tables()).toHaveLength(0)
    expect(pagers()).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S2] While the courses load the button is disabled without a hint', async () => {
  // given
  const gate = held()
  backend(searchable(entries(1)), {
    'student/courses': () => gate.promise.then(coursesAre(ENGLISH)),
  })

  // when
  open()
  await screen.findByText('word-01')

  // then
  expect(addButton().disabled).toBe(true)
  expect(addButton().getAttribute('aria-describedby')).toBeNull()
  expect(screen.queryByText(en.vocabulary.add.hint)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
  await act(async () => gate.release())
  await waitFor(() => expect(addButton().disabled).toBe(false))
})

test('[web-vocabulary/R2-S3] The courses fail to load', async () => {
  for (const run of ['suitable', 'none', 'failure', 'moved'] as const) {
    // given
    const gate = held()
    const retry: Handler =
      run === 'none'
        ? coursesAre(course('c9', 'History', null))
        : run === 'failure'
          ? serverError
          : coursesAre(ENGLISH)
    backend(searchable(entries(1)), {
      'student/courses': inTurn(serverError, () => gate.promise.then(retry)),
    })
    const view = open()
    const alert = await screen.findByRole('alert')
    await screen.findByText('word-01')

    // then before the press
    expect(alert.textContent).toBe(en.vocabulary.coursesFailed)
    expect(addButton().disabled).toBe(true)
    expect(screen.queryByText(en.vocabulary.add.hint)).toBeNull()

    // when
    const button = screen.getByRole('button', { name: en.ui.tryAgain })
    press(button)
    const home = screen.getByRole('link', { name: en.rail.home })
    if (run === 'moved') home.focus()
    await act(async () => gate.release())

    // then
    if (run === 'failure') {
      expect(screen.getByRole('alert').textContent).toBe(
        en.vocabulary.coursesFailed,
      )
      expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBe(button)
      expect(addButton().disabled).toBe(true)
    } else {
      expect(screen.queryByRole('alert')).toBeNull()
      expect(addButton().disabled).toBe(run === 'none')
      expect(screen.queryByText(en.vocabulary.add.hint) !== null).toBe(
        run === 'none',
      )
      await waitForFocus(
        run === 'suitable' ? addButton() : run === 'none' ? searchBox() : home,
      )
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S4] The dialog offers the suitable courses', async () => {
  // given one suitable course among three
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(
      ENGLISH,
      course('c8', 'History', null),
      course('c9', 'Russian', 'ru'),
    ),
  })
  const one = open()

  // when
  await openDialog()

  // then
  expect(
    screen.getByRole('dialog', { name: en.vocabulary.add.title }),
  ).toBeTruthy()
  const controls = Array.from(
    dialog().querySelectorAll('select, input, textarea, button'),
  ).filter((control) => !control.getAttribute('aria-label'))
  expect(controls).toEqual([
    courseSelect(),
    field('word'),
    field('translation'),
    field('context'),
    cancelButton(),
    submitButton(),
  ])
  expect(document.activeElement).toBe(courseSelect())
  expect(offeredTitles()).toEqual(['English B1'])
  expect(courseSelect().value).toBe('c1')
  expect(field('word').getAttribute('lang')).toBe('en')
  expect(field('context').getAttribute('lang')).toBe('en')
  expect(field('translation').getAttribute('lang')).toBe('ru')
  expect(field('word').getAttribute('autocomplete')).toBe('off')
  expect(field('translation').getAttribute('autocomplete')).toBe('off')
  for (const key of ['word', 'translation', 'context'] as const) {
    expect(field(key).getAttribute('maxlength')).toBeNull()
  }
  one.unmount()
  fetchMock.mockReset()

  // and with two the placeholder is chosen
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH, SECOND),
  })
  open()
  await openDialog()
  expect(courseSelect().value).toBe('')
  expect(chosenText()).toBe(en.vocabulary.form.coursePlaceholder)
  expect(offeredTitles()).toEqual(['English B1', 'English A2'])
})

test('[web-vocabulary/R2-S5] Adding sends the texts as typed and names where the word went', async () => {
  // given
  const gate = held()
  backend(searchable(entries(45, { text: 'apple' })), {
    'student/courses': coursesAre(ENGLISH),
    'POST student/vocabulary': () => gate.promise.then(created),
  })
  open('/student/vocabulary?q=a&page=2')
  await screen.findByText('слово-21')
  const opener = await openDialog()
  fill('  apple ', 'яблоко', 'An apple a day.')
  const lists = listRequests().length

  // when
  const submit = submitButton()
  press(submit)
  fireEvent.click(submit)
  const escape = fireEvent.keyDown(dialog(), { key: 'Escape' })
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))

  // then one request, busy, the dialog stays
  expect(escape).toBe(false)
  expect(posts()).toEqual([
    {
      courseId: 'c1',
      text: '  apple ',
      translation: 'яблоко',
      context: 'An apple a day.',
    },
  ])
  expect(submit.disabled).toBe(true)
  expect(submit.getAttribute('aria-busy')).toBe('true')
  expect(submit.textContent).toContain(en.vocabulary.add.submitting)
  expect(cancelButton().disabled).toBe(true)

  // and after the 201
  await act(async () => gate.release())
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitForFocus(opener)
  expect(
    within(main())
      .getAllByRole('status')
      .map((status) => status.textContent),
  ).toContain('“  apple ” added. You can find it under “Other words”.')
  await waitFor(() => expect(listRequests()).toHaveLength(lists + 1))
  expect(listRequests().at(-1)!.get('q')).toBe('a')
  expect(listRequests().at(-1)!.get('page')).toBe('1')
  expect(here()).toBe('/student/vocabulary?q=a&page=2|POP')
})

test('[web-vocabulary/R2-S6] Field errors stand under their fields', async () => {
  // given two courses, so none is chosen
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH, SECOND),
    'POST student/vocabulary': inTurn(
      () =>
        invalid(
          ['courseId', 'REQUIRED'],
          ['text', 'REQUIRED'],
          ['translation', 'REQUIRED'],
        ),
      () => invalid(['text', 'TOO_LONG'], ['context', 'TOO_LONG']),
    ),
  })
  open()
  await openDialog()

  // when
  press(submitButton())

  // then sent with no check in the browser and no courseId
  expect(posts()).toEqual([{ text: '', translation: '', context: '' }])
  await waitForFocus(courseSelect())
  for (const [control, message] of [
    [courseSelect(), en.vocabulary.errors.courseRequired],
    [field('word'), en.fieldErrors.REQUIRED],
    [field('translation'), en.fieldErrors.REQUIRED],
  ] as const) {
    expect(control.getAttribute('aria-invalid')).toBe('true')
    expect(description(control)).toBe(message)
  }
  expect(field('context').getAttribute('aria-invalid')).toBeNull()
  expect(dialogAlerts()).not.toContain(en.errors.VALIDATION_FAILED)

  // and editing a field removes its error only
  fireEvent.change(field('word'), { target: { value: 'a'.repeat(201) } })
  expect(field('word').getAttribute('aria-invalid')).toBeNull()
  expect(courseSelect().getAttribute('aria-invalid')).toBe('true')
  expect(field('translation').getAttribute('aria-invalid')).toBe('true')

  // and a second run: the topmost marked field has focus, the texts stay
  fireEvent.change(field('context'), { target: { value: 'b'.repeat(1001) } })
  press(submitButton())
  await waitForFocus(field('word'))
  expect(description(field('word'))).toBe(en.fieldErrors.TOO_LONG)
  expect(description(field('context'))).toBe(en.fieldErrors.TOO_LONG)
  expect(field('word').value).toBe('a'.repeat(201))
  expect(field('context').value).toBe('b'.repeat(1001))
  expect(inDialog().queryByText(en.errors.VALIDATION_FAILED)).toBeNull()
})

async function refusedWith(
  code: 'DUPLICATE_ENTRY' | 'VOCABULARY_LIMIT_REACHED',
) {
  // given
  await openFilled({
    'POST student/vocabulary': () => problem(409, code),
  })

  // when
  sendWithEnter()

  // then
  await inDialog().findByRole('alert')
  expect(dialogAlerts()).toEqual([en.errors[code]])
  expect(
    inDialog().getByRole('alert').compareDocumentPosition(cancelButton()) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  textsStay()
  await waitForFocus(submitButton())
}

test('[web-vocabulary/R2-S7] A duplicate', async () => {
  await refusedWith('DUPLICATE_ENTRY')
})

test('[web-vocabulary/R2-S8] The dictionary is full', async () => {
  await refusedWith('VOCABULARY_LIMIT_REACHED')
})

test('[web-vocabulary/R2-S9] The course gives no translation', async () => {
  for (const [run, reread] of [
    ['still offered', coursesAre(ENGLISH, SECOND)],
    ['another', coursesAre(SECOND)],
    ['none', coursesAre(course('c1', 'English B1', 'ru'))],
    ['failure', serverError],
  ] as const) {
    // given
    const view = await openFilled({
      'student/courses': inTurn(coursesAre(ENGLISH), reread),
      'POST student/vocabulary': () =>
        problem(409, 'TRANSLATION_NOT_APPLICABLE'),
    })

    // when
    sendWithEnter()
    await inDialog().findByRole('alert')

    // then
    expect(courseRequests(), run).toBe(2)
    expect(dialogAlerts(), run).toEqual([en.errors.TRANSLATION_NOT_APPLICABLE])
    expect(screen.queryByText(en.vocabulary.coursesFailed), run).toBeNull()
    textsStay()
    if (run === 'still offered' || run === 'failure') {
      expect(courseSelect().value, run).toBe('c1')
      expect(offeredTitles(), run).toEqual(
        run === 'failure' ? ['English B1'] : ['English B1', 'English A2'],
      )
      await waitForFocus(submitButton())
    } else if (run === 'another') {
      expect(courseSelect().value).toBe('')
      expect(offeredTitles()).toEqual(['English A2'])
      await waitForFocus(courseSelect())
    } else {
      expect(
        inDialog().queryByRole('button', { name: en.vocabulary.add.submit }),
      ).toBeNull()
      await waitForFocus(cancelButton())
      fireEvent.click(cancelButton())
      expect(screen.queryByRole('dialog')).toBeNull()
      await waitForFocus(searchBox())
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S10] The course is no longer available', async () => {
  for (const [run, reread] of [
    ['another', coursesAre(SECOND)],
    ['none', coursesAre()],
    ['failure', serverError],
  ] as const) {
    // given
    const view = await openFilled({
      'student/courses': inTurn(coursesAre(ENGLISH), reread),
      'POST student/vocabulary': () => problem(404, 'NOT_FOUND'),
    })

    // when
    press(submitButton())
    await inDialog().findByRole('alert')

    // then
    expect(courseRequests(), run).toBe(2)
    expect(dialogAlerts(), run).toEqual([en.vocabulary.errors.courseGone])
    expect(screen.queryByText(en.vocabulary.coursesFailed), run).toBeNull()
    textsStay()
    expect(courseSelect().value, run).toBe('')
    if (run === 'none') {
      expect(
        inDialog().queryByRole('button', { name: en.vocabulary.add.submit }),
      ).toBeNull()
      await waitForFocus(cancelButton())
      expect(dialogAlerts()).toEqual([en.vocabulary.errors.courseGone])
      fireEvent.click(cancelButton())
      await waitForFocus(searchBox())
    } else {
      expect(offeredTitles(), run).toEqual(
        run === 'another' ? ['English A2'] : ['English B1'],
      )
      await waitForFocus(courseSelect())
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S11] A network or server failure', async () => {
  for (const [run, fail] of [
    ['network', networkError],
    ['500', serverError],
  ] as const) {
    // given two courses, one chosen
    const view = await openFilled({
      'student/courses': coursesAre(ENGLISH, SECOND),
      'POST student/vocabulary': fail,
    })
    fireEvent.change(courseSelect(), { target: { value: 'c2' } })

    // when
    sendWithEnter()
    await inDialog().findByRole('alert')

    // then
    expect(dialogAlerts(), run).toEqual([
      run === 'network' ? en.errors.generic : en.errors.INTERNAL_ERROR,
    ])
    textsStay()
    expect(courseSelect().value).toBe('c2')
    await waitForFocus(submitButton())
    fireEvent.click(submitButton())
    await waitFor(() => expect(posts()).toHaveLength(2))
    expect(posts()[1]).toEqual(posts()[0])
    await inDialog().findByRole('alert')
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S12] An idle dialog is dismissed without a question', async () => {
  for (const how of ['escape', 'cancel', 'close'] as const) {
    // given
    const view = await openFilled({})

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
    expect(posts()).toHaveLength(0)
    await waitForFocus(addButton())
    await openDialog()
    for (const key of ['word', 'translation', 'context'] as const) {
      expect(field(key).value, how).toBe('')
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S13] The add dialog reads in Russian', async () => {
  // given
  await setUiLanguage('ru')
  const gate = held()
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH),
    'POST student/vocabulary': inTurn(
      () => problem(409, 'DUPLICATE_ENTRY'),
      () => gate.promise.then(created),
    ),
  })
  open()

  // when
  await openDialog('Добавить слово')

  // then
  expect(screen.getByRole('dialog', { name: 'Новое слово' })).toBeTruthy()
  const plain = (text: string | null) => text!.replaceAll('\u00a0', ' ')
  expect(
    Array.from(dialog().querySelectorAll('label'), (label) =>
      plain(label.textContent),
    ),
  ).toEqual([
    'Курс',
    'Слово или выражение',
    'Перевод',
    'Предложение с этим словом (необязательно)',
  ])
  expect(inDialog().getByRole('button', { name: 'Отмена' })).toBeTruthy()
  fill('apple', 'яблоко', '', ru)
  press(submitButton('Добавить'))
  const alert = await inDialog().findByRole('alert')
  expect(alert.textContent!.replaceAll('\u00a0', ' ')).toBe(
    'Это слово уже есть в словаре.',
  )

  // and in a second run it is accepted
  press(submitButton('Добавить'))
  expect(submitButton('Добавление…').disabled).toBe(true)
  await act(async () => gate.release())
  expect(
    within(main())
      .getAllByRole('status')
      .map((status) => status.textContent!.replaceAll('\u00a0', ' ')),
  ).toContain('Добавлено: «apple». Ищите в разделе «Другие слова».')
})

test('[web-vocabulary/R2-S14] The list is slow or fails to load after an add', async () => {
  for (const count of [2, 0]) {
    // given the list read after the add is held, then fails, then answers
    const gate = held()
    const all = entries(count)
    let reads = 0
    let added = false
    backend(
      (params) => {
        reads += 1
        if (reads === 2) {
          return gate.promise.then(serverError)
        }
        return searchable(added ? [entry('new'), ...all] : all)(params)
      },
      {
        'student/courses': coursesAre(ENGLISH),
        'POST student/vocabulary': () => {
          added = true
          return created()
        },
      },
    )
    const view = open()
    await (count
      ? screen.findByText('word-01')
      : screen.findByText(en.vocabulary.empty))
    await openDialog()
    fill()

    // when
    press(submitButton())
    const message = '“apple” added. You can find it under “Other words”.'
    await screen.findByText(message)

    // then while it is held
    if (count) {
      expect(wordsOf(tables()[0])).toEqual(['word-01', 'word-02'])
      expect(screen.queryByText(en.ui.loading)).toBeNull()
    } else {
      expect(screen.getByText(en.ui.loading)).toBeTruthy()
    }
    expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
    expect(main().textContent).not.toMatch(/No words match/)

    // and after the failure
    await act(async () => gate.release())
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe(en.vocabulary.loadFailed)
    expect(screen.getByText(message)).toBeTruthy()
    expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(
      within(main()).getByText(String(count), { selector: 'span' }),
    ).toBeTruthy()
    if (count) {
      expect(wordsOf(tables()[0])).toEqual(['word-01', 'word-02'])
    } else {
      expect(tables()).toHaveLength(0)
    }

    // and a successful retry shows the list with the added word
    press(screen.getByRole('button', { name: en.ui.tryAgain }))
    await screen.findByText('word-new')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText(message)).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R2-S15] Both reads fail', async () => {
  for (const first of [true, false]) {
    // given
    let failing = true
    backend(
      (params) =>
        failing
          ? problem(500, 'INTERNAL_ERROR')
          : searchable(entries(1))(params),
      {
        'student/courses': () =>
          failing ? serverError() : Response.json([ENGLISH]),
      },
    )
    const view = open()
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))

    // then before the press
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      en.vocabulary.loadFailed,
      en.vocabulary.coursesFailed,
    ])
    const buttons = screen.getAllByRole('button', { name: en.ui.tryAgain })
    expect(buttons).toHaveLength(2)

    // when
    failing = false
    const lists = listRequests().length
    const courseReads = courseRequests()
    press(buttons[first ? 0 : 1])
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1))

    // then only its own read, and its own focus rule
    expect(listRequests().length - lists).toBe(first ? 1 : 0)
    expect(courseRequests() - courseReads).toBe(first ? 0 : 1)
    expect(screen.getByRole('alert').textContent).toBe(
      first ? en.vocabulary.coursesFailed : en.vocabulary.loadFailed,
    )
    await waitForFocus(first ? searchBox() : addButton())
    view.unmount()
    fetchMock.mockReset()
  }
})
