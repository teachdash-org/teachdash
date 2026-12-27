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
import fieldStyles from '../ui/Field.module.css'
import liveStyles from '../ui/LiveStatus.module.css'
import statusStyles from '../ui/StatusMessage.module.css'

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
    kind: 'WORD',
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
    'teacher/live-sessions/current': () => new Response(null, { status: 204 }),
    ...routes,
  }
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const [path, query = ''] = url.replace('/api/', '').split('?')
    // A write is its own route, so a list handler never answers it.
    if (
      path.startsWith('student/vocabulary') &&
      init?.method &&
      init.method !== 'GET'
    ) {
      return Promise.resolve(all[`${init.method} ${path}`]())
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
    .filter(
      (call) =>
        ((call[1] as RequestInit | undefined)?.method ?? 'GET') === 'GET',
    )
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
  expect(row.textContent).toBe('word-1слово-1English – RussianEditDelete')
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

  // and at an end of the pager the other button takes the focus
  await go('/student/vocabulary?page=2')
  await screen.findByText('word-21')
  pagerButton('next').focus()
  fireEvent.click(pagerButton('next'))
  await screen.findByText('word-41')
  expect(pagerButton('next').disabled).toBe(true)
  await waitForFocus(pagerButton('previous'))
  fireEvent.click(pagerButton('previous'))
  await screen.findByText('word-21')
  fireEvent.click(pagerButton('previous'))
  await screen.findByText('word-01')
  expect(pagerButton('previous').disabled).toBe(true)
  await waitForFocus(pagerButton('next'))

  // and the bottom pager pages too, scrolling back to the top of the list
  const scrolled = vi.fn()
  Element.prototype.scrollIntoView = scrolled
  pagerButton('next', 1).focus()
  fireEvent.click(pagerButton('next', 1))
  await screen.findByText('word-21')
  expect(scrolled).toHaveBeenCalledExactlyOnceWith({
    behavior: 'auto',
    block: 'start',
  })
  expect(document.activeElement).toBe(pagerButton('next', 1))
  delete (Element.prototype as Partial<Element>).scrollIntoView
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

// Another load removes the pressed "Try again" and fails too.
test.each(['unmoved', 'moved'] as const)(
  '[web-vocabulary/R1-S18] A retry a view change replaces (focus %s)',
  async (run) => {
    // given the first load failed and the retry is held, as the next load is
    const gate = held()
    let calls = 0
    backend(() =>
      ++calls === 1
        ? problem(500, 'INTERNAL_ERROR')
        : gate.promise.then(() => problem(500, 'INTERNAL_ERROR')),
    )
    open()
    const pressed = await screen.findByRole('button', { name: en.ui.tryAgain })
    pressed.focus()
    fireEvent.click(pressed)

    // when the view changes while the retry is pending
    type('word')
    enter()
    await waitFor(() => expect(pressed.isConnected).toBe(false))
    expect(calls).toBe(3)
    const elsewhere = screen.getByRole('link', { name: en.rail.home })
    if (run === 'moved') {
      elsewhere.focus()
    }
    await act(async () => gate.release())

    // then
    const button = await screen.findByRole('button', { name: en.ui.tryAgain })
    expect(button).not.toBe(pressed)
    expect(document.activeElement).toBe(run === 'moved' ? elsewhere : button)
  },
)

// A list whose total follows the search text, answering after a moment.
function countedList(): ListHandler {
  const counts: Record<string, number> = { three: 3, one: 1, none: 0, five: 5 }
  return async (params) => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    const q = params.get('q')
    const all = entries(q ? counts[q] : 45)
    const start = Number(params.get('page')) * 20
    return Response.json({
      items: all.slice(start, start + 20),
      total: all.length,
    })
  }
}

test.each(['en', 'ru'] as const)(
  '[web-vocabulary/R1-S19] Searches and pages are announced (%s)',
  async (language) => {
    // given a loaded page with an empty region
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend(countedList())
    open()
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
  },
)

test('[web-vocabulary/R1-S19] Searches and pages are announced (a page change)', async () => {
  // and a page change
  await setUiLanguage('en')
  backend(countedList())
  open()
  await screen.findByText('word-01')
  const status = region()
  const seen: string[] = []
  new MutationObserver(() => seen.push(status.textContent ?? '')).observe(
    status,
    { childList: true, characterData: true, subtree: true },
  )
  fireEvent.click(pagerButton('next'))
  await waitFor(() => expect(region().textContent).toBe('Page 2 of 3'))
  await pause(50)
  expect(seen.filter((text) => text === 'Page 2 of 3')).toHaveLength(1)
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
        ? coursesAre(course('c9', 'Russian', 'ru'))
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
    'student/courses': coursesAre(ENGLISH, course('c9', 'Russian', 'ru')),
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

// The list with its row actions, and editing and deleting (R1-S2, S9, R2-S1, R3).

const plain = (text: string | null | undefined) =>
  (text ?? '').replaceAll('\u00a0', ' ')

const rowButton = (name: string) =>
  within(main()).getByRole<HTMLButtonElement>('button', { name })
const editOf = (word: string) => rowButton(`Edit: ${word}`)
const deleteOf = (word: string) => rowButton(`Delete: ${word}`)

function openRow(button: HTMLElement) {
  button.focus()
  fireEvent.click(button)
}

const editDialog = () =>
  screen.getByRole<HTMLDialogElement>('dialog', {
    name: en.vocabulary.edit.title,
  })
const saveButton = (name = en.vocabulary.edit.submit) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const confirmButton = (name = en.vocabulary.delete.confirm) =>
  inDialog().getByRole<HTMLButtonElement>('button', { name })
const keepButton = () =>
  inDialog().getByRole<HTMLButtonElement>('button', {
    name: en.vocabulary.delete.keep,
  })

// Sent with Enter from a field, for the reason of `sendWithEnter`.
function saveWithEnter() {
  field('translation').focus()
  fireEvent.submit(editDialog().querySelector('form')!)
}

const writes = (method: 'PATCH' | 'DELETE') =>
  fetchMock.mock.calls
    .filter((call) => (call[1] as RequestInit | undefined)?.method === method)
    .map((call) => ({
      url: String(call[0]),
      body: (call[1] as RequestInit).body
        ? JSON.parse(String((call[1] as RequestInit).body))
        : undefined,
    }))

// A dictionary that the writes change, as the backend does.
function dictionary(all: Entry[]) {
  const state = { all }
  const list: ListHandler = (params) => searchable(state.all)(params)
  const routes: Record<string, Handler> = {
    'student/courses': coursesAre(ENGLISH),
  }
  for (const item of all) {
    const path = `student/vocabulary/${item.id}`
    routes[`DELETE ${path}`] = () => {
      state.all = state.all.filter((other) => other.id !== item.id)
      return new Response(null, { status: 204 })
    }
    routes[`PATCH ${path}`] = () => {
      const [, init] = fetchMock.mock.calls.at(-1)!
      const body = JSON.parse(String((init as RequestInit).body))
      state.all = state.all.map((other) =>
        other.id === item.id ? { ...other, ...body } : other,
      )
      return Response.json(state.all.find((other) => other.id === item.id))
    }
  }
  return { state, list, routes }
}

const gone: Handler = () => problem(404, 'NOT_FOUND')

test('[web-vocabulary/R1-S2] The entries are listed in the order received', async () => {
  // given two "Food" entries and a "Travel" one, not in alphabetical order
  backend(
    searchable([
      entry('1', {
        text: 'pear',
        translation: 'груша',
        context: 'A ripe pear.',
      }),
      entry('2', { text: 'apple', translation: 'яблоко' }),
      entry('3', { text: 'map', translation: 'карта', lesson: TRAVEL }),
    ]),
    { 'student/courses': coursesAre(ENGLISH) },
  )

  // when
  open()
  await screen.findByText('pear')

  // then
  expect(listRequests()).toHaveLength(1)
  expect(listRequests()[0].toString()).toBe('kind=ALL&page=0&size=20')
  const h1 = screen.getByRole('heading', { level: 1 })
  expect(h1.textContent).toBe(en.rail.dictionary)
  expect(within(main()).getByText('3', { selector: 'span' })).toBeTruthy()
  expect(h2s()).toEqual(['Food', 'Travel'])
  expect(courseLines()).toEqual(['English B1', 'English B1'])
  expect(tables().map((table) => table.getAttribute('aria-label'))).toEqual([
    'Food',
    'Travel',
  ])
  for (const table of tables()) {
    expect(table.className).toContain('hideHead')
    expect(within(table).getAllByRole('columnheader')).toHaveLength(2)
  }
  const rows = tables().flatMap((table) =>
    within(table).getAllByRole('row').slice(1),
  )
  expect(rows.map((row) => row.textContent)).toEqual([
    'pearгрушаA ripe pear.English – RussianEditDelete',
    'appleяблокоEnglish – RussianEditDelete',
    'mapкартаEnglish – RussianEditDelete',
  ])
})

test('[web-vocabulary/R1-S9] The list reads in Russian', async () => {
  // given
  await setUiLanguage('ru')
  backend(
    searchable([
      entry('1', { addedBy: 'TEACHER', text: 'apple' }),
      entry('2', { text: 'pear', lesson: null }),
    ]),
    { 'student/courses': coursesAre(ENGLISH) },
  )

  // when
  open()
  await screen.findByText('apple')

  // then
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Словарь')
  expect(searchBox('Поиск по словарю')).toBeTruthy()
  expect(h2s()).toEqual(['Food', 'Другие слова'])
  expect(courseLines()).toEqual(['English B1', null])
  expect(screen.getAllByText('Английский – Русский')).toHaveLength(2)
  expect(screen.getByText('От учителя')).toBeTruthy()
  expect(rowButton('Изменить: apple').textContent).toBe('Изменить')
  expect(rowButton('Удалить: apple').textContent).toBe('Удалить')
  expect(rowButton('Добавить слово')).toBeTruthy()
  expect(screen.getByText('слово-1')).toBeTruthy()
})

test('[web-vocabulary/R2-S1] Without a suitable course the button is disabled with a hint', async () => {
  for (const [language, courses] of [
    ['en', []],
    ['ru', [course('c9', 'Russian', 'ru')]],
  ] as const) {
    // given
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    backend(searchable(entries(2)), {
      'student/courses': coursesAre(...courses),
    })

    // when
    const view = open()
    await screen.findByText('word-01')
    const hint = await screen.findByText(plain(copy.vocabulary.add.hint), {
      normalizer: plain,
    })

    // then
    const add = addButton(copy.vocabulary.add.action)
    expect(add.disabled).toBe(true)
    expect(description(add)).toBe(hint.textContent)
    // and the list, search and row buttons work
    const edit = rowButton(`${copy.vocabulary.edit.action}: word-01`)
    expect(edit.disabled).toBe(false)
    openRow(edit)
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(inDialog().getByText(copy.vocabulary.cancel))
    fireEvent.change(searchBox(copy.vocabulary.search.label), {
      target: { value: 'word-02' },
    })
    await waitFor(() => expect(screen.queryByText('word-01')).toBeNull())
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S1] The row buttons name their word and work by keyboard', async () => {
  for (const language of ['en', 'ru'] as const) {
    // given 21 entries, "apple" and "Ёлка" first
    await setUiLanguage(language)
    const copy = language === 'en' ? en : ru
    const all = entries(21)
    all[0] = entry('01', { text: 'apple' })
    all[1] = entry('02', { text: 'Ёлка' })
    backend(searchable(all), { 'student/courses': coursesAre(ENGLISH) })

    // when
    const view = open()
    await screen.findByText('apple')
    await waitFor(() =>
      expect(addButton(copy.vocabulary.add.action).disabled).toBe(false),
    )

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
    const words = all.slice(0, 20).map((item) => String(item.text))
    const next = copy.adminTeachers.pager.next
    expect(controls).toEqual([
      copy.vocabulary.practice.action,
      copy.vocabulary.import.action,
      copy.vocabulary.add.action,
      'search',
      next,
      ...words.flatMap((word) => [
        `${copy.vocabulary.edit.action}: ${word}`,
        `${copy.vocabulary.delete.action}: ${word}`,
      ]),
      next,
    ])
    expect(main().querySelector('[tabindex]:not([tabindex="-1"])')).toBeNull()

    // and each row button has its word, icon and no danger colour
    for (const [word, action, icon] of [
      ['apple', copy.vocabulary.edit.action, icons.pencil],
      ['Ёлка', copy.vocabulary.delete.action, icons.trash],
    ] as const) {
      const button = rowButton(`${action}: ${word}`)
      expect(button.textContent).toBe(action)
      expect(button.className).toContain('quiet')
      expect(button.className).not.toMatch(/danger/)
      const Icon = icon
      const sample = render(<Icon />)
      expect(button.querySelector('svg')!.innerHTML).toBe(
        sample.container.querySelector('svg')!.innerHTML,
      )
      sample.unmount()
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S2] The edit dialog shows what can and cannot change', async () => {
  for (const full of [true, false]) {
    // given
    backend(
      searchable([
        entry(
          '1',
          full
            ? { context: 'A word.' }
            : { context: null, course: null, lesson: null },
        ),
      ]),
      { 'student/courses': coursesAre(ENGLISH) },
    )
    const view = open()
    await screen.findByText('word-1')

    // when
    openRow(editOf('word-1'))

    // then
    expect(editDialog()).toBeTruthy()
    expect(field('word').value).toBe('word-1')
    expect(field('translation').value).toBe('слово-1')
    expect(field('context').value).toBe(full ? 'A word.' : '')
    expect(field('word').getAttribute('lang')).toBe('en')
    expect(field('context').getAttribute('lang')).toBe('en')
    expect(field('translation').getAttribute('lang')).toBe('ru')
    expect(document.activeElement).toBe(field('word'))
    const lines = Array.from(
      editDialog().querySelectorAll('form p'),
      (line) => line.textContent,
    )
    expect(lines).toEqual(
      full
        ? ['Course: English B1', 'Lesson: Food', 'Languages: English – Russian']
        : ['Languages: English – Russian'],
    )
    expect(
      editDialog().querySelectorAll('input, textarea, select'),
    ).toHaveLength(3)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S3] Saving sends only the changed fields', async () => {
  for (const [key, value, body] of [
    ['translation', 'ель', { translation: 'ель' }],
    ['context', '', { context: '' }],
    [undefined, '', {}],
  ] as const) {
    // given
    const data = dictionary([entry('1', { context: 'One\ntwo.' })])
    backend(data.list, data.routes)
    const view = open()
    await screen.findByText('word-1')
    openRow(editOf('word-1'))

    // when
    if (key) {
      fireEvent.change(field(key), { target: { value } })
    }
    press(saveButton())

    // then
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes('PATCH')).toEqual([
      { url: '/api/student/vocabulary/1', body },
    ])
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S4] A saved entry is updated in place', async () => {
  for (const nulls of [false, true]) {
    // given a search the new word no longer matches, and a held answer
    const gate = held()
    const saved = entry('2', {
      text: 'spruce',
      translation: 'ель',
      context: 'A spruce.',
      ...(nulls ? { course: null, lesson: null } : {}),
    })
    backend(searchable([entry('1'), entry('2'), entry('3')]), {
      'student/courses': coursesAre(ENGLISH),
      'PATCH student/vocabulary/2': () =>
        gate.promise.then(() => Response.json(saved)),
    })
    const view = open('/student/vocabulary?q=word')
    await screen.findByText('word-2')
    const opener = editOf('word-2')
    openRow(opener)
    fireEvent.change(field('word'), { target: { value: 'spruce' } })

    // when
    const save = saveButton()
    press(save)
    fireEvent.click(save)

    // then
    expect(writes('PATCH')).toHaveLength(1)
    expect(save.disabled).toBe(true)
    expect(save.textContent).toContain(en.vocabulary.edit.submitting)
    expect(screen.getByRole('dialog')).toBeTruthy()

    // and after the 200
    await act(async () => gate.release())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(wordsOf(tables()[0])).toEqual(['word-1', 'spruce', 'word-3'])
    expect(screen.getByText('ель')).toBeTruthy()
    expect(screen.getByText('A spruce.')).toBeTruthy()
    expect(listRequests()).toHaveLength(1)
    await waitForFocus(editOf('spruce'))
    expect(screen.getByText('“spruce” saved.')).toBeTruthy()
    expect(h2s()).toEqual(['Food'])
    expect(courseLines()).toEqual(['English B1'])
    expect(tables()).toHaveLength(1)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S5] A refused edit keeps the dialog', async () => {
  for (const [run, fail, message] of [
    ['400', () => invalid(['text', 'REQUIRED']), undefined],
    ['409', () => problem(409, 'DUPLICATE_ENTRY'), en.errors.DUPLICATE_ENTRY],
    ['network', networkError, en.errors.generic],
    ['500', serverError, en.errors.INTERNAL_ERROR],
  ] as const) {
    // given
    backend(searchable(entries(1)), {
      'student/courses': coursesAre(ENGLISH),
      'PATCH student/vocabulary/01': fail,
    })
    const view = open()
    await screen.findByText('word-01')
    openRow(editOf('word-01'))
    fireEvent.change(field('translation'), { target: { value: 'typed' } })

    // when
    saveWithEnter()

    // then
    if (run === '400') {
      await waitFor(() =>
        expect(field('word').getAttribute('aria-invalid')).toBe('true'),
      )
      expect(description(field('word'))).toBe(en.fieldErrors.REQUIRED)
      await waitForFocus(field('word'))
    } else {
      await inDialog().findByRole('alert')
      expect(dialogAlerts(), run).toEqual([message])
      expect(
        inDialog().getByRole('alert').compareDocumentPosition(saveButton()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      await waitForFocus(saveButton())
    }
    expect(field('translation').value).toBe('typed')
    expect(screen.getByText('слово-01')).toBeTruthy()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S6] Delete asks first', async () => {
  for (const how of ['keep', 'escape'] as const) {
    // given
    const data = dictionary([entry('1', { text: 'apple' })])
    backend(data.list, data.routes)
    const view = open()
    await screen.findByText('apple')
    const opener = deleteOf('apple')

    // when
    openRow(opener)

    // then
    const confirm = screen.getByRole('dialog', { name: 'Delete “apple”?' })
    expect(description(confirm)).toBe(en.vocabulary.delete.body)
    const buttons = [keepButton(), confirmButton()]
    expect(
      buttons[0].compareDocumentPosition(buttons[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(confirmButton().className).toContain('danger')
    expect(document.activeElement).toBe(keepButton())

    // and keeping sends nothing
    if (how === 'keep') {
      fireEvent.click(keepButton())
    } else {
      fireEvent(confirm, new Event('cancel', { cancelable: true }))
    }
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(writes('DELETE')).toHaveLength(0)
    await waitForFocus(opener)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S7] A confirmed delete removes the word and moves focus', async () => {
  for (const run of ['next', 'previous', 'only', 'no add'] as const) {
    // given
    const words = run === 'next' || run === 'previous' ? ['1', '2', '3'] : ['1']
    const target = run === 'next' ? '2' : run === 'previous' ? '3' : '1'
    const data = dictionary(words.map((id) => entry(id)))
    const gate = held()
    const remove = data.routes[`DELETE student/vocabulary/${target}`]
    backend(data.list, {
      ...data.routes,
      'student/courses': coursesAre(...(run === 'no add' ? [] : [ENGLISH])),
      [`DELETE student/vocabulary/${target}`]: () => gate.promise.then(remove),
    })
    const view = open()
    await screen.findByText(`word-${target}`)
    await waitFor(() => expect(addButton().disabled).toBe(run === 'no add'))
    openRow(deleteOf(`word-${target}`))
    const lists = listRequests().length

    // when
    const confirm = confirmButton()
    press(confirm)
    fireEvent.click(confirm)

    // then
    expect(writes('DELETE').map((write) => write.url)).toEqual([
      `/api/student/vocabulary/${target}`,
    ])
    expect(confirm.disabled).toBe(true)
    expect(confirm.textContent).toContain(en.vocabulary.delete.confirming)

    // and after the 204
    await act(async () => gate.release())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(`word-${target}`)).toBeNull()
    expect(listRequests()).toHaveLength(lists + 1)
    expect(screen.getByText(`“word-${target}” deleted.`)).toBeTruthy()
    await waitForFocus(
      run === 'next'
        ? editOf('word-3')
        : run === 'previous'
          ? editOf('word-2')
          : run === 'only'
            ? addButton()
            : searchBox(),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R3-S8] Deleting the last row of the last page', async () => {
  // given page 2 with its one row
  const data = dictionary(entries(21))
  backend(data.list, data.routes)
  open('/student/vocabulary?page=2')
  await screen.findByText('word-21')
  await waitFor(() => expect(addButton().disabled).toBe(false))
  openRow(deleteOf('word-21'))

  // when
  press(confirmButton())

  // then
  await screen.findByText('word-01')
  expect(here()).toBe('/student/vocabulary|REPLACE')
  expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
  expect(screen.getByText('“word-21” deleted.')).toBeTruthy()
  expect(document.activeElement).toBe(addButton())
})

test('[web-vocabulary/R3-S9] A failed delete keeps the word', async () => {
  for (const [run, fail, message] of [
    ['network', networkError, en.errors.generic],
    ['500', serverError, en.errors.INTERNAL_ERROR],
  ] as const) {
    // given
    backend(searchable(entries(1)), {
      'student/courses': coursesAre(ENGLISH),
      'DELETE student/vocabulary/01': fail,
    })
    const view = open()
    await screen.findByText('word-01')
    openRow(deleteOf('word-01'))

    // when
    press(confirmButton())

    // then
    await inDialog().findByRole('alert')
    expect(dialogAlerts(), run).toEqual([message])
    expect(
      confirmButton().compareDocumentPosition(inDialog().getByRole('alert')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(wordsOf(tables()[0])).toEqual(['word-01'])
    view.unmount()
    fetchMock.mockReset()
  }
})

async function goneOn(write: 'edit' | 'delete') {
  // given two rows, the first deleted elsewhere
  const data = dictionary([entry('1'), entry('2')])
  backend(data.list, {
    ...data.routes,
    'PATCH student/vocabulary/1': gone,
    'DELETE student/vocabulary/1': gone,
  })
  open()
  await screen.findByText('word-1')
  openRow(write === 'edit' ? editOf('word-1') : deleteOf('word-1'))
  data.state.all = data.state.all.slice(1)
  const lists = listRequests().length

  // when
  press(write === 'edit' ? saveButton() : confirmButton())

  // then
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.queryByText('word-1')).toBeNull()
  const alert = within(main()).getByRole('alert')
  expect(alert.textContent).toBe(en.vocabulary.errors.gone)
  expect(alert.className).toContain('danger')
  expect(listRequests()).toHaveLength(lists + 1)
  await waitForFocus(editOf('word-2'))
}

test('[web-vocabulary/R3-S10] Saving a word that is gone', async () => {
  await goneOn('edit')
})

test('[web-vocabulary/R3-S11] Deleting a word that is gone', async () => {
  await goneOn('delete')
})

test("[web-vocabulary/R3-S12] A teacher's word can be edited and deleted", async () => {
  // given
  const data = dictionary([entry('1', { addedBy: 'TEACHER' }), entry('2')])
  backend(data.list, data.routes)
  open()
  await screen.findByText('word-1')

  // when it is edited
  openRow(editOf('word-1'))
  fireEvent.change(field('translation'), { target: { value: 'ель' } })
  press(saveButton())
  await screen.findByText('ель')

  // then the row keeps the badge
  expect(writes('PATCH')).toEqual([
    { url: '/api/student/vocabulary/1', body: { translation: 'ель' } },
  ])
  const [, first] = within(tables()[0]).getAllByRole('row')
  expect(first.textContent).toContain(en.vocabulary.fromTeacher)

  // and deleted
  openRow(deleteOf('word-1'))
  press(confirmButton())
  await waitFor(() => expect(screen.queryByText('word-1')).toBeNull())
  expect(writes('DELETE').map((write) => write.url)).toEqual([
    '/api/student/vocabulary/1',
  ])
})

test('[web-vocabulary/R3-S13] The edit and delete dialogs read in Russian', async () => {
  // given
  await setUiLanguage('ru')
  const data = dictionary([entry('1', { text: 'apple' })])
  backend(data.list, data.routes)
  open()
  await screen.findByText('apple')

  // when it is edited
  openRow(rowButton('Изменить: apple'))

  // then
  expect(screen.getByRole('dialog', { name: 'Изменение слова' })).toBeTruthy()
  for (const line of [
    'Курс: English B1',
    'Урок: Food',
    'Языки: Английский – Русский',
  ]) {
    expect(inDialog().getByText(line)).toBeTruthy()
  }
  press(saveButton('Сохранить'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(plain(screen.getByText(/Сохранено/).textContent)).toBe(
    'Сохранено: «apple».',
  )

  // and deleted
  openRow(rowButton('Удалить: apple'))
  const confirm = screen.getByRole('dialog', { name: 'Удалить «apple»?' })
  expect(plain(description(confirm))).toBe(
    'Слово будет удалено из словаря. Отменить это нельзя.',
  )
  expect(
    inDialog().getByRole('button', { name: 'Оставить слово' }),
  ).toBeTruthy()
  press(confirmButton('Удалить слово'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(plain(screen.getByText(/Удалено/).textContent)).toBe(
    'Удалено: «apple».',
  )
})

// The three writes that remove a row, over a list of `count` rows with the list read that
// follows held, then failed.
const removals = ['delete', 'gone edit', 'gone delete'] as const

async function removing(run: (typeof removals)[number], count: number) {
  const data = dictionary(entries(count))
  const gate = held()
  let holding = false
  let failing = true
  backend(
    (params) =>
      holding && failing ? gate.promise.then(serverError) : data.list(params),
    {
      ...data.routes,
      ...(run === 'delete'
        ? {}
        : {
            'PATCH student/vocabulary/01': gone,
            'DELETE student/vocabulary/01': gone,
          }),
    },
  )
  const view = open()
  await screen.findByText('word-01')
  openRow(run === 'gone edit' ? editOf('word-01') : deleteOf('word-01'))
  if (run !== 'delete') {
    data.state.all = data.state.all.slice(1)
  }
  holding = true
  press(run === 'gone edit' ? saveButton() : confirmButton())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const message =
    run === 'delete' ? '“word-01” deleted.' : en.vocabulary.errors.gone
  return {
    view,
    message,
    fail: () => act(async () => gate.release()),
    recover: () => {
      failing = false
    },
  }
}

test('[web-vocabulary/R3-S15] A removed row is gone while the list loads', async () => {
  for (const run of removals) {
    for (const count of [3, 1]) {
      // when
      const { view, message } = await removing(run, count)

      // then
      expect(screen.queryByText('word-01'), run).toBeNull()
      expect(screen.getByText(message), run).toBeTruthy()
      if (count > 1) {
        expect(wordsOf(tables()[0])).toEqual(['word-02', 'word-03'])
        expect(screen.queryByText(en.ui.loading)).toBeNull()
      } else {
        expect(tables()).toHaveLength(0)
        expect(screen.getByText(en.ui.loading)).toBeTruthy()
      }
      expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
      expect(main().textContent).not.toMatch(/No words match/)
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R3-S16] The list fails to load after a removal', async () => {
  for (const run of removals) {
    for (const count of [3, 1]) {
      // given
      const { view, message, fail, recover } = await removing(run, count)

      // when
      await fail()

      // then
      expect(
        screen.getAllByRole('alert').map((alert) => alert.textContent),
        run,
      ).toEqual(
        run === 'delete'
          ? [en.vocabulary.loadFailed]
          : [en.vocabulary.errors.gone, en.vocabulary.loadFailed],
      )
      expect(screen.getByText(message)).toBeTruthy()
      expect(
        within(main()).getByText(String(count), { selector: 'span' }),
      ).toBeTruthy()
      if (count > 1) {
        expect(wordsOf(tables()[0])).toEqual(['word-02', 'word-03'])
      } else {
        expect(tables()).toHaveLength(0)
      }
      expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
      expect(screen.queryByText(en.ui.loading)).toBeNull()

      // and a successful retry shows the list as received
      recover()
      press(screen.getByRole('button', { name: en.ui.tryAgain }))
      if (count > 1) {
        await waitFor(() =>
          expect(
            within(main()).getByText('2', { selector: 'span' }),
          ).toBeTruthy(),
        )
      } else {
        await screen.findByText(en.vocabulary.empty)
      }
      expect(screen.queryByText(en.vocabulary.loadFailed)).toBeNull()
      expect(screen.getByText(message)).toBeTruthy()
      view.unmount()
      fetchMock.mockReset()
    }
  }

  // and a view change after the failure shows "Loading…", not the empty text
  const data = dictionary(entries(21))
  const gate = held()
  let reads = 0
  backend((params) => {
    reads += 1
    if (reads === 2) return serverError()
    return reads === 3
      ? gate.promise.then(() => data.list(params))
      : data.list(params)
  }, data.routes)
  open('/student/vocabulary?page=2')
  await screen.findByText('word-21')
  openRow(deleteOf('word-21'))
  press(confirmButton())
  await screen.findByText(en.vocabulary.loadFailed)
  fireEvent.click(pagerButton('previous'))
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByText(en.vocabulary.empty)).toBeNull()
  await act(async () => gate.release())
  await screen.findByText('word-01')
  expect(screen.queryByText(en.ui.loading)).toBeNull()
})

test.each(['saved', 'gone'] as const)(
  '[web-vocabulary/R3-S17] One message, until the view changes or a dialog opens (%s)',
  async (kind) => {
    // given more than 20 entries; the second row is gone for the banner runs
    const data = dictionary(entries(45))
    backend(data.list, {
      ...data.routes,
      'DELETE student/vocabulary/02': gone,
      'DELETE student/vocabulary/22': gone,
    })
    open()
    await screen.findByText('word-01')
    const message = () =>
      screen.queryByText(
        kind === 'saved' ? /” saved\.$/ : en.vocabulary.errors.gone,
      )
    // A write on the first rows of the page, which leaves its message.
    async function write() {
      const rows = within(tables()[0]).getAllByRole('row')
      const word = rows[1].querySelector('[lang]')!.textContent
      if (kind === 'saved') {
        openRow(editOf(word!))
        press(saveButton())
      } else {
        openRow(deleteOf(word === 'word-21' ? 'word-22' : 'word-02'))
        press(confirmButton())
      }
      await waitFor(() => expect(message()).not.toBeNull())
    }
    async function expectGone(after: string) {
      await waitFor(() => expect(message(), after).toBeNull())
    }

    // when a search is made
    await write()
    type('word')
    enter()
    await expectGone('search')

    // and "Next page" is pressed
    await screen.findByText('word-01')
    await write()
    fireEvent.click(pagerButton('next'))
    await expectGone('next page')

    // and Back
    await screen.findByText('word-21')
    await write()
    await go(-1)
    await expectGone('back')

    // and Forward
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
      openRow(opener())
      expect(message()).toBeNull()
      fireEvent.click(
        inDialog().getByRole('button', { name: en.ui.closeDialog }),
      )
    }
  },
)

test('[web-vocabulary/R3-S17] One message, until the view changes or a dialog opens (a later write)', async () => {
  // and after a later write only that write's message is shown
  const data = dictionary(entries(3))
  backend(data.list, { ...data.routes, 'DELETE student/vocabulary/02': gone })
  open()
  await screen.findByText('word-01')
  openRow(deleteOf('word-02'))
  press(confirmButton())
  await screen.findByText(en.vocabulary.errors.gone)
  openRow(editOf('word-01'))
  press(saveButton())
  await screen.findByText('“word-01” saved.')
  expect(screen.queryByText(en.vocabulary.errors.gone)).toBeNull()
  openRow(deleteOf('word-03'))
  press(confirmButton())
  await screen.findByText('“word-03” deleted.')
  expect(screen.queryByText('“word-01” saved.')).toBeNull()
})

// No scenario: a list read sent before a save may carry the old word.
test('a list still being read when an edit is saved does not bring the old word back', async () => {
  const data = dictionary(entries(1))
  const gate = held()
  let reads = 0
  backend(
    (params) => {
      reads += 1
      if (reads !== 2) return data.list(params)
      const stale = data.list(params) as Response
      return gate.promise.then(() => stale)
    },
    { ...data.routes, 'POST student/vocabulary': created },
  )
  open()
  await screen.findByText('word-01')
  await openDialog()
  press(submitButton())
  await waitFor(() => expect(reads).toBe(2))
  openRow(editOf('word-01'))
  fireEvent.change(field('word'), { target: { value: 'spruce' } })
  press(saveButton())
  await screen.findByText('spruce')
  await act(async () => gate.release())
  await pause(50)
  expect(screen.getByText('spruce')).toBeTruthy()
})

// No scenario: R3, "focus SHALL never fall to the body".
test('a dialog whose row left the list while it was open hands the focus to the search field', async () => {
  for (const run of ['edit cancel', 'edit save', 'delete keep'] as const) {
    // given the dialog is open over a row
    const data = dictionary(entries(2))
    backend(data.list, data.routes)
    const view = open()
    await screen.findByText('word-01')
    openRow(run === 'delete keep' ? deleteOf('word-01') : editOf('word-01'))

    // when the list changes under it and it closes
    await go('/student/vocabulary?q=word-02')
    await waitFor(() => expect(screen.queryByText('word-01')).toBeNull())
    if (run === 'edit save') {
      press(saveButton())
    } else {
      fireEvent.click(run === 'delete keep' ? keepButton() : cancelButton())
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // then
    expect(document.activeElement, run).toBe(searchBox())
    view.unmount()
    fetchMock.mockReset()
  }
})

// No scenario: a write that answers after the page was left reads no list.
test('a write answered after the student left the page sends no list request', async () => {
  for (const run of ['delete', 'edit'] as const) {
    // given a held write and, for the edit, a list read still pending
    const data = dictionary(entries(1))
    const write = held()
    const read = held()
    let reads = 0
    const route = `${run === 'delete' ? 'DELETE' : 'PATCH'} student/vocabulary/01`
    const answer = data.routes[route]
    backend(
      (params) => {
        reads += 1
        return reads === 1
          ? data.list(params)
          : read.promise.then(() => data.list(params))
      },
      {
        ...data.routes,
        // Answered at once, as the handler reads the request; delivered when released.
        [route]: () => {
          const response = answer()
          return write.promise.then(() => response)
        },
      },
    )
    const view = open()
    await screen.findByText('word-01')
    if (run === 'edit') {
      await go('/student/vocabulary?q=word')
    }
    openRow(run === 'delete' ? deleteOf('word-01') : editOf('word-01'))
    press(run === 'delete' ? confirmButton() : saveButton())
    const sent = listRequests().length

    // when the student leaves and the write answers
    await go('/student/teachers')
    await act(async () => write.release())
    await pause(50)

    // then
    expect(listRequests(), run).toHaveLength(sent)
    view.unmount()
    fetchMock.mockReset()
  }
})

// A list answered by `data`, whose answers after `hold()` wait for `release`.
function heldList(data: ListHandler) {
  const gate = held()
  let holding = false
  let failing = false
  const list: ListHandler = (params) =>
    holding
      ? gate.promise.then(() =>
          failing ? problem(500, 'INTERNAL_ERROR') : data(params),
        )
      : data(params)
  return {
    list,
    hold: () => {
      holding = true
    },
    fail: () => {
      failing = true
    },
    release: () => act(async () => gate.release()),
  }
}

const EMPTIED_RUNS = ['dialog', 'back', 'failed view', 'delete'] as const

test.each(EMPTIED_RUNS)(
  '[web-vocabulary/R3-S18] An answer that removes the focused row keeps the focus on the page (%s)',
  async (run) => {
    // given a shown list whose next answer is held, the focus on a button of its row
    const data = dictionary([entry('1'), entry('2'), entry('3')])
    const next = heldList(data.list)
    backend(next.list, data.routes)
    // Back returns to the first entry of the history: a search that shows one row
    const goesBack = run === 'back' || run === 'failed view'
    open(goesBack ? '/student/vocabulary?q=word-2' : '/student/vocabulary')
    await screen.findByText('word-2')
    let gone = 'word-1'
    if (goesBack) {
      await go('/student/vocabulary')
      await screen.findByText('word-1')
      editOf('word-1').focus()
      next.hold()
      if (run === 'failed view') {
        next.fail()
      }
      await go(-1)
    } else if (run === 'dialog') {
      next.hold()
      type('word-2')
      enter()
      openRow(editOf('word-1'))
      fireEvent.click(cancelButton())
      await waitForFocus(editOf('word-1'))
    } else {
      // the delete takes "word-1", then the re-read lacks the next row
      gone = 'word-2'
      openRow(deleteOf('word-1'))
      next.hold()
      press(confirmButton())
      await waitForFocus(editOf('word-2'))
      data.state.all = data.state.all.filter((item) => item.id !== '2')
    }
    expect(document.activeElement).toBe(editOf(gone))

    // when the answer arrives
    await next.release()

    // then the row is gone and the search field has the focus
    await waitFor(() => expect(screen.queryByText(gone)).toBeNull())
    if (run === 'failed view') {
      expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
    }
    await waitForFocus(searchBox())
  },
)

test('[web-vocabulary/R3-S18] Rows that replace the no-match text keep the focus on the page ("Clear search")', async () => {
  // given Back from a search with no match, held, the focus on "Clear search"
  const next = heldList(searchable(entries(3)))
  backend(next.list)
  open()
  await screen.findByText('word-01')
  await go('/student/vocabulary?q=zzz')
  await screen.findByText('No words match “zzz”.')
  const clear = screen.getByRole('button', { name: en.vocabulary.search.clear })
  clear.focus()
  next.hold()
  await go(-1)
  expect(document.activeElement).toBe(clear)

  // when
  await next.release()

  // then
  expect(await screen.findByText('word-01')).toBeTruthy()
  expect(clear.isConnected).toBe(false)
  await waitForFocus(searchBox())
})

test('[web-vocabulary/R3-S18] A failed re-read that takes "Clear search" away keeps the focus on the page', async () => {
  // given a search with no match, then Back and Forward before an answer: its view is
  // read again, held, to fail, the focus on "Clear search"
  const next = heldList(searchable(entries(3)))
  backend(next.list)
  open()
  await screen.findByText('word-01')
  await go('/student/vocabulary?q=zzz')
  await screen.findByText('No words match “zzz”.')
  next.hold()
  next.fail()
  await go(-1)
  await go(1)
  const clear = screen.getByRole('button', { name: en.vocabulary.search.clear })
  clear.focus()
  expect(document.activeElement).toBe(clear)

  // when
  await next.release()

  // then the alert has taken the place of the no-match text
  expect((await screen.findByRole('alert')).textContent).toBe(
    en.vocabulary.loadFailed,
  )
  expect(clear.isConnected).toBe(false)
  await waitForFocus(searchBox())
})

test('[web-vocabulary/R3-S18] A focus moved off the row before the answer stays', async () => {
  // given Back, held, sent while a row button has the focus
  const next = heldList(searchable(entries(3)))
  backend(next.list)
  open('/student/vocabulary?q=word-02')
  await screen.findByText('word-02')
  await go('/student/vocabulary')
  await screen.findByText('word-01')
  editOf('word-01').focus()
  next.hold()
  await go(-1)
  const elsewhere = screen.getByRole('link', { name: en.rail.home })
  elsewhere.focus()

  // when the answer without the row arrives
  await next.release()

  // then
  await waitFor(() => expect(screen.queryByText('word-01')).toBeNull())
  expect(document.activeElement).toBe(elsewhere)
})

// "Practise": a link when there is something to practise, else a disabled button.
const practiseLink = (copy = en) =>
  within(main()).queryByRole('link', { name: copy.vocabulary.practice.action })
const practiseButton = (copy = en) =>
  within(main()).queryByRole<HTMLButtonElement>('button', {
    name: copy.vocabulary.practice.action,
  })
const practiceHint = (copy = en) =>
  screen.queryByText(plain(copy.vocabulary.practice.hint), {
    normalizer: plain,
  })

test('[web-vocabulary/R6-S3] Practise is disabled for an empty dictionary', async () => {
  for (const language of ['en', 'ru'] as const) {
    for (const run of ['suitable', 'none', 'loading', 'failed'] as const) {
      // given
      await setUiLanguage(language)
      const copy = language === 'en' ? en : ru
      const gate = held()
      const courses: Handler = {
        suitable: coursesAre(ENGLISH),
        none: coursesAre(),
        loading: () => gate.promise.then(coursesAre(ENGLISH)),
        failed: serverError,
      }[run]
      backend(searchable([]), { 'student/courses': courses })

      // when
      const view = open()
      await screen.findByText(copy.vocabulary.empty)
      await act(async () => {})

      // then a disabled quiet button, no link, out of the Tab order
      const button = practiseButton(copy)!
      expect(button.disabled, run).toBe(true)
      expect(button.className).toContain('quiet')
      expect(practiseLink(copy)).toBeNull()
      // and the practising hint only beside an enabled "Add word"
      if (run === 'suitable') {
        const hint = await waitFor(() => {
          expect(practiceHint(copy)).not.toBeNull()
          return practiceHint(copy)!
        })
        expect(description(practiseButton(copy)!)).toBe(hint.textContent)
        expect(plain(hint.textContent!)).toBe(
          plain(copy.vocabulary.practice.hint),
        )
      } else {
        expect(practiceHint(copy), run).toBeNull()
        expect(button.getAttribute('aria-describedby')).toBeNull()
      }
      if (run === 'none') {
        expect(
          await screen.findByText(plain(copy.vocabulary.add.hint), {
            normalizer: plain,
          }),
        ).toBeTruthy()
        expect(practiceHint(copy)).toBeNull()
      }
      await act(async () => gate.release())
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R6-S4] Practise while the number of words is not the whole', async () => {
  for (const run of [
    'held',
    'failed',
    'search held',
    'search failed',
    'search empty',
  ] as const) {
    // given
    const gate = held()
    const answers: Record<typeof run, ListHandler> = {
      held: () => gate.promise.then(() => serverError()),
      failed: () => serverError(),
      'search held': () => gate.promise.then(() => serverError()),
      'search failed': () => serverError(),
      'search empty': () => Response.json({ items: [], total: 0 }),
    }
    backend(answers[run], { 'student/courses': coursesAre(ENGLISH) })

    // when
    const view = open(
      run.startsWith('search')
        ? '/student/vocabulary?q=a'
        : '/student/vocabulary',
    )
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(addButton().disabled).toBe(false))
    await act(async () => {})

    // then
    if (run.startsWith('search')) {
      expect(practiseLink()?.getAttribute('href'), run).toBe(
        '/student/vocabulary/practice',
      )
      expect(practiseButton()).toBeNull()
    } else {
      expect(practiseButton()?.disabled, run).toBe(true)
      expect(practiseLink()).toBeNull()
    }
    expect(practiceHint(), run).toBeNull()
    // and no other request decides it
    expect(listRequests(), run).toHaveLength(1)
    await act(async () => gate.release())
    view.unmount()
    fetchMock.mockReset()
  }

  // given a search with no match, the unsearched request held
  const gate = held()
  backend(
    (params) =>
      params.get('q')
        ? Response.json({ items: [], total: 0 })
        : gate.promise.then(() => Response.json({ items: [], total: 0 })),
    { 'student/courses': coursesAre(ENGLISH) },
  )
  const cleared = open('/student/vocabulary?q=zzz')
  const clear = await screen.findByRole('button', {
    name: en.vocabulary.search.clear,
  })
  await waitFor(() => expect(addButton().disabled).toBe(false))

  // when the search is cleared
  press(clear)
  await act(async () => {})

  // then it stays enabled with no hint until the unsearched answer arrives
  expect(listRequests()).toHaveLength(2)
  expect(practiseLink()).not.toBeNull()
  expect(practiceHint()).toBeNull()
  await act(async () => gate.release())
  await waitFor(() => expect(practiseButton()?.disabled).toBe(true))
  cleared.unmount()
  fetchMock.mockReset()

  // given one entry
  const data = dictionary(entries(1))
  backend(data.list, data.routes)
  open()
  await screen.findByText('word-01')
  expect(practiseLink()).not.toBeNull()

  // when it is deleted and the list is read again
  openRow(deleteOf('word-01'))
  press(confirmButton())
  await screen.findByText(en.vocabulary.empty)

  // then
  expect(practiseButton()?.disabled).toBe(true)
  expect(practiseLink()).toBeNull()
})

// The elements after the word on a row's name line: the badges and the progress.
const markersOf = (word: string) => {
  const name = screen.getByText(word).parentElement!
  return Array.from(name.parentElement!.children).slice(1) as HTMLElement[]
}

test('[web-vocabulary/R9-S1] Each row shows its marker', async () => {
  // given
  const practised = (streak: number, learned = false) => ({
    practice: { streak, learned },
  })
  backend(
    searchable([
      entry('01', practised(3, true)),
      entry('02', practised(1)),
      entry('03', practised(2)),
      entry('04', practised(0)),
      entry('05', { practice: null }),
      entry('06', { addedBy: 'TEACHER', ...practised(3, true) }),
    ]),
    { 'student/courses': coursesAre(ENGLISH) },
  )

  // when
  open()
  await screen.findByText('word-01')

  // then
  const shown = (word: string) =>
    markersOf(word).map((marker) => marker.textContent)
  const hidden = `${en.vocabulary.learnedPractice} `
  expect(shown('word-01')).toEqual([en.vocabulary.learned])
  expect(shown('word-02')).toEqual([`${hidden}1 of 3`])
  expect(shown('word-03')).toEqual([`${hidden}2 of 3`])
  expect(shown('word-04')).toEqual([])
  expect(shown('word-05')).toEqual([])
  expect(shown('word-06')).toEqual([
    en.vocabulary.fromTeacher,
    en.vocabulary.learned,
  ])
  const badge = markersOf('word-01')[0]
  expect(badge.className).toContain('success')
  const sample = render(<icons.check />)
  expect(badge.querySelector('svg')!.innerHTML).toBe(
    sample.container.querySelector('svg')!.innerHTML,
  )
  sample.unmount()
  for (const word of ['word-02', 'word-03']) {
    const prefix = markersOf(word)[0].firstElementChild!
    expect(prefix.textContent).toBe(hidden)
    expect(prefix.className).toContain('hidden')
  }
  expect(main().querySelector('[lang] ~ [aria-label]')).toBeNull()
  for (const word of ['word-01', 'word-02', 'word-03', 'word-06']) {
    for (const marker of markersOf(word)) {
      expect(marker.closest('[aria-label]:not(table)')).toBeNull()
      expect(marker.querySelector('[aria-label]')).toBeNull()
    }
  }
})

test('[web-vocabulary/R9-S3] An edit keeps the marker of the row', async () => {
  // given an entry with one right answer, and a PATCH answer with no practice
  const old = entry('01', { practice: { streak: 1, learned: false } })
  backend(searchable([old]), {
    'student/courses': coursesAre(ENGLISH),
    'PATCH student/vocabulary/01': () =>
      Response.json(entry('01', { translation: 'ель' })),
  })
  open()
  await screen.findByText('word-01')
  const marker = `${en.vocabulary.learnedPractice} 1 of 3`
  expect(markersOf('word-01').map((item) => item.textContent)).toEqual([marker])

  // when
  openRow(editOf('word-01'))
  fireEvent.change(field('translation'), { target: { value: 'ель' } })
  press(saveButton())

  // then
  await screen.findByText('ель')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(markersOf('word-01').map((item) => item.textContent)).toEqual([marker])
})

// Importing a pasted list (web-vocabulary R10).

const IMPORT = 'POST student/vocabulary/import'
const report: Handler = () =>
  Response.json({ added: [], skipped: [], rejected: [] })

// The page's "Import", which stands before the dialog's in the document.
const importButton = (name = en.vocabulary.import.action) =>
  screen.getAllByRole<HTMLButtonElement>('button', { name })[0]
const importPrimary = () =>
  dialog().querySelector<HTMLButtonElement>('button[type="submit"]')!
const importText = () =>
  inDialog().getByRole<HTMLTextAreaElement>('textbox', {
    name: en.vocabulary.import.text,
  })
const enterText = (value: string) =>
  fireEvent.change(importText(), { target: { value } })
const importPosts = () =>
  fetchMock.mock.calls.filter(
    (call) => call[0] === '/api/student/vocabulary/import',
  )
const counterOf = (lines: string, chars: string) =>
  `Lines: ${lines} of 300. Characters: ${chars} of 60,000.`

async function openImport() {
  await waitFor(() => expect(importButton().disabled).toBe(false))
  const button = importButton()
  button.focus()
  fireEvent.click(button)
  return button
}

const follows = (first: Node, second: Node) =>
  Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  )

test('[web-vocabulary/R10-S1] The Import button follows Add word', async () => {
  const never = new Promise<Response>(() => {})
  const runs: Array<[string, Handler]> = [
    ['suitable', coursesAre(ENGLISH)],
    ['none', coursesAre()],
    ['native target', coursesAre(course('c1', 'Russian', 'ru'))],
    ['held', () => never],
    ['failed', serverError],
  ]
  for (const [name, courses] of runs) {
    // given
    backend(searchable(entries(1)), { 'student/courses': courses })

    // when
    const view = open()
    await screen.findByText('word-01')
    await act(async () => {})

    // then a quiet "Import" with the plus, between "Practise" and "Add word"
    const button = importButton()
    const actions = Array.from(
      button.parentElement!.children,
      (child) => child.textContent,
    )
    expect(actions, name).toEqual(['Practise', 'Import', 'Add word'])
    expect(button.className, name).toContain('quiet')
    const sample = render(<icons.plus />)
    expect(button.querySelector('svg')!.innerHTML).toBe(
      sample.container.querySelector('svg')!.innerHTML,
    )
    sample.unmount()

    const suitable = name === 'suitable'
    expect(button.disabled, name).toBe(!suitable)
    expect(addButton().disabled, name).toBe(!suitable)
    const hinted = ['none', 'native target'].includes(name)
    if (hinted) {
      const hint = screen.getAllByText(en.vocabulary.add.hint)
      expect(hint, name).toHaveLength(1)
      expect(description(button), name).toBe(en.vocabulary.add.hint)
      expect(description(addButton()), name).toBe(en.vocabulary.add.hint)
    } else {
      expect(button.getAttribute('aria-describedby'), name).toBeNull()
      expect(addButton().getAttribute('aria-describedby'), name).toBeNull()
      expect(screen.queryByText(en.vocabulary.add.hint), name).toBeNull()
    }
    view.unmount()
    fetchMock.mockReset()
  }
})

test("[web-vocabulary/R10-S2] The dialog's content, order and first focus", async () => {
  // given one suitable course and a success message on the page
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH),
    'POST student/vocabulary': created,
  })
  let view = open()
  await openDialog()
  fill()
  press(submitButton())
  await screen.findByText(/“apple” added/)

  // when
  await openImport()

  // then
  expect(screen.queryByText(/“apple” added/)).toBeNull()
  expect(
    screen.getByRole('dialog', { name: 'Import words' }).textContent,
  ).toBeTruthy()
  const field = importText()
  const pair = inDialog().getByText('English – Russian')
  const hint = inDialog().getByText(
    /^One word per line: word — translation, with a dash that has a space on each side, or a tab\./,
  )
  const counter = inDialog().getByText(counterOf('0', '0'))
  const cancel = cancelButton()
  const parts = [
    courseSelect(),
    pair,
    field,
    hint,
    counter,
    cancel,
    importPrimary(),
  ]
  parts.slice(1).forEach((part, index) => {
    expect(follows(parts[index], part), String(index)).toBe(true)
  })
  expect(importPrimary().textContent).toBe('Import')
  expect(field.getAttribute('rows')).toBe('10')
  expect(field.getAttribute('spellcheck')).toBe('false')
  expect(document.activeElement).toBe(courseSelect())
  expect(chosenText()).toBe('English B1')
  const sample = (text: string) => within(hint).getByText(text)
  expect(sample('apple').getAttribute('lang')).toBe('en')
  expect(sample('яблоко').getAttribute('lang')).toBe('ru')
  expect(hint.textContent).toContain('apple — яблоко')
  view.unmount()
  fetchMock.mockReset()

  // and with two courses nothing is chosen and there is no pair and no example
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH, SECOND),
  })
  view = open()
  await openImport()
  expect(courseSelect().value).toBe('')
  expect(courseSelect().options[0].textContent).toBe('Choose a course…')
  expect(inDialog().queryByText('English – Russian')).toBeNull()
  expect(dialog().textContent).not.toContain('apple')
  fireEvent.change(courseSelect(), { target: { value: 'c2' } })
  expect(inDialog().getByText('English – Russian')).toBeTruthy()
  expect(dialog().textContent).toContain('apple — яблоко')
  view.unmount()
  fetchMock.mockReset()

  // and a language with no sample word has the hint and no example
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(course('c1', 'Dutch', 'nl')),
  })
  open()
  await openImport()
  expect(inDialog().getByText(en.vocabulary.import.hint)).toBeTruthy()
  expect(dialog().textContent).not.toContain('яблоко')
  expect(dialog().querySelector('[lang]')).toBeNull()
})

test('[web-vocabulary/R10-S3] The counter counts as the backend does', async () => {
  // given
  backend(searchable(entries(1)), { 'student/courses': coursesAre(ENGLISH) })
  open()
  await openImport()

  for (const [value, lines, chars] of [
    ['  \t \n\n \t', '0', '8'],
    ['apple - яблоко\n\n\u00a0', '1', '17'],
    ['a\r\nb\r\n', '2', '4'],
    ['a\nb\n', '2', '4'],
    ['\u0085', '0', '1'],
    ['\ufeff', '1', '1'],
    ['🍎', '1', '2'],
  ]) {
    // when
    enterText(value)

    // then
    const name = JSON.stringify(value)
    expect(inDialog().getByText(counterOf(lines, chars)), name).toBeTruthy()
    expect(importPrimary().disabled, name).toBe(lines === '0')
  }
})

test('[web-vocabulary/R10-S4] Over a limit the counter is an error and Import is disabled', async () => {
  // given
  backend(searchable(entries(1)), { 'student/courses': coursesAre(ENGLISH) })
  open()
  await openImport()
  const region = dialog().querySelector<HTMLElement>(`.${liveStyles.status}`)!
  expect(region.getAttribute('role')).toBe('status')
  const said: string[] = []
  const observer = new MutationObserver(() => {
    said.push(region.textContent ?? '')
  })
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  const lines = (count: number) => Array(count).fill('a').join('\n')
  const chars = (count: number) => 'a'.repeat(count)
  const within300 = async (value: string, counter: string) => {
    enterText(value)
    await act(async () => {})
    const muted = inDialog().getByText(counter)
    expect(muted.className).toContain(fieldStyles.limits)
    expect(muted.className).not.toContain(fieldStyles.error)
    expect(importText().hasAttribute('aria-invalid')).toBe(false)
    expect(description(importText())).toContain(counter)
    expect(importPrimary().disabled).toBe(false)
    expect(region.textContent).toBe('')
  }
  const over = async (value: string, counter: string) => {
    enterText(value)
    await act(async () => {})
    const message = `${counter} Import fewer lines at once.`
    const error = document.getElementById(
      importText().getAttribute('aria-describedby')!.split(' ')[0],
    )!
    expect(error.textContent).toBe(message)
    expect(error.className).toContain(fieldStyles.error)
    // the muted line is gone: the counter is the error
    expect(inDialog().queryByText(counter)).toBeNull()
    expect(importText().getAttribute('aria-invalid')).toBe('true')
    expect(importPrimary().disabled).toBe(true)
    return message
  }

  // when and then: the line limit
  await within300(lines(300), counterOf('300', '599'))
  const first = await over(lines(301), counterOf('301', '601'))
  expect(said).toEqual([first])

  // the character limit, over it more, back, and over again
  said.length = 0
  await within300(chars(60000), counterOf('1', '60,000'))
  expect(said).toEqual([''])
  said.length = 0
  const second = await over(chars(60001), counterOf('1', '60,001'))
  await over(chars(60010), counterOf('1', '60,010'))
  expect(said).toEqual([second])
  said.length = 0
  await within300(chars(10), counterOf('1', '10'))
  const third = await over(chars(60001), counterOf('1', '60,001'))
  expect(said).toEqual(['', third])
  observer.disconnect()
})

test('[web-vocabulary/R10-S5] The text is sent as pasted and once', async () => {
  // given
  const gate = held()
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH),
    [IMPORT]: () => gate.promise.then(report),
  })
  open()
  await openImport()
  const pasted = '  apple - яблоко  \n\n\tpear\tгруша\nplum \n\n'
  enterText(pasted)

  // when "Import" is pressed twice, and Escape
  const primary = importPrimary()
  press(primary)
  fireEvent.click(primary)
  fireEvent.submit(dialog().querySelector('form')!)
  const escape = fireEvent.keyDown(document.body, { key: 'Escape' })
  fireEvent(dialog(), new Event('cancel', { cancelable: true }))

  // then
  expect(importPosts()).toHaveLength(1)
  expect(importPosts()[0][1].method).toBe('POST')
  expect(JSON.parse(importPosts()[0][1].body as string)).toEqual({
    courseId: 'c1',
    text: pasted,
  })
  expect(importText().value).toBe(pasted)
  expect(primary.textContent).toContain('Importing…')
  expect(primary.disabled).toBe(true)
  expect(primary.getAttribute('aria-busy')).toBe('true')
  expect(courseSelect().disabled).toBe(true)
  expect(importText().disabled).toBe(true)
  expect(cancelButton().disabled).toBe(true)
  expect(
    inDialog().getByRole<HTMLButtonElement>('button', {
      name: en.ui.closeDialog,
    }).disabled,
  ).toBe(true)
  expect(escape).toBe(false)
  expect(dialog().open).toBe(true)
  await act(async () => gate.release())
})

test('[web-vocabulary/R10-S18] An idle dialog is dismissed without a question', async () => {
  const dismissals = {
    escape: () =>
      fireEvent(dialog(), new Event('cancel', { cancelable: true })),
    cancel: () => fireEvent.click(cancelButton()),
    close: () =>
      fireEvent.click(
        inDialog().getByRole('button', { name: en.ui.closeDialog }),
      ),
  }
  for (const failed of [false, true]) {
    for (const [name, dismiss] of Object.entries(dismissals)) {
      // given typed text, with no request or after a failed one
      backend(searchable(entries(1)), {
        'student/courses': coursesAre(ENGLISH),
        [IMPORT]: serverError,
      })
      const view = open()
      const opener = await openImport()
      enterText('apple - яблоко')
      if (failed) {
        press(importPrimary())
        await inDialog().findByRole('alert')
      }
      const requests = fetchMock.mock.calls.length

      // when
      await act(async () => {
        dismiss()
      })

      // then
      expect(screen.queryByRole('dialog'), name).toBeNull()
      expect(screen.queryByText('Discard changes?'), name).toBeNull()
      expect(fetchMock.mock.calls.length, name).toBe(requests)
      expect(document.activeElement, name).toBe(opener)
      await openImport()
      expect(importText().value, name).toBe('')
      expect(inDialog().getByText(counterOf('0', '0')), name).toBeTruthy()
      expect(inDialog().queryByRole('alert'), name).toBeNull()
      expect(importPrimary().textContent, name).toBe('Import')
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

// An answer of the import: of `added` and `skipped` only the number is used.
const answer = (
  added: number,
  skipped = 0,
  rejected: { line: number; field: string; code: string }[] = [],
) =>
  Response.json({
    added: Array(added).fill({}),
    skipped: Array(skipped).fill({}),
    rejected,
  })
const bad = (line: number, field = 'line', code = 'INVALID_FORMAT') => ({
  line,
  field,
  code,
})
// Text as read, with the no-break spaces as spaces.
const flat = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\u00a0/g, ' ')
const banner = () => dialog().querySelector(`.${statusStyles.neutral}`)
const rejectedItems = () => inDialog().queryAllByRole('listitem').map(flat)
// The page's messages, outside the dialog.
const pageMessages = () =>
  Array.from(
    document.querySelectorAll(
      `.${statusStyles.success}, .${statusStyles.danger}`,
    ),
  )
    .filter((element) => !element.closest('dialog'))
    .map(flat)
const tryAgain = en.ui.tryAgain

// Sent from the text field, so that only the dialog moves the focus afterwards.
async function send() {
  const box = dialog().querySelector('textarea')!
  box.focus()
  await act(async () => {
    fireEvent.submit(dialog().querySelector('form')!)
  })
}

// Sent from the primary: jsdom leaves focus on a button it disables, so only the dialog
// takes it to the text field.
async function sendWithPrimary() {
  await act(async () => press(importPrimary()))
}

// The page over one row with the dialog open and two lines in it.
async function openFilledImport(
  routes: Record<string, Handler>,
  list: ListHandler = searchable(entries(1)),
) {
  backend(list, { 'student/courses': coursesAre(ENGLISH), ...routes })
  const view = open()
  await openImport()
  enterText('apple - яблоко\npear - груша')
  return view
}

test('[web-vocabulary/R10-S6] Nothing rejected closes the dialog and shows page 1', async () => {
  // given the page on a search and page 2, and two good lines
  const rows = Array.from({ length: 25 }, (_, index) =>
    entry(String(index), { text: `apple-${index}` }),
  )
  backend(searchable(rows), {
    'student/courses': coursesAre(ENGLISH),
    [IMPORT]: () => answer(2),
  })
  open('/student/vocabulary?q=a&page=2')
  await screen.findByText('apple-20')
  const opener = await openImport()
  enterText('apple - яблоко\npear - груша')
  const before = listRequests().length
  const said: string[] = []
  const observer = new MutationObserver(() => {
    said.push(
      ...(Array.from(
        main().querySelectorAll('[role="status"]'),
        flat,
      ) as string[]),
    )
  })
  observer.observe(main(), {
    childList: true,
    characterData: true,
    subtree: true,
  })

  // when
  await send()
  await screen.findByText('apple-0')

  // then
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(opener)
  const message =
    '2 words added. You can find the new words under “Other words”.'
  expect(pageMessages()).toEqual([message])
  expect(here()).toBe('/student/vocabulary?q=a|REPLACE')
  await pause()
  const sent = listRequests().slice(before)
  expect(sent.map((params) => [params.get('q'), params.get('page')])).toEqual([
    ['a', '0'],
  ])
  expect(said.join('|')).not.toContain('Page 1 of')
  expect(pageMessages()).toEqual([message])
  observer.disconnect()
})

test('[web-vocabulary/R10-S6] After a Back during the import, page 1 keeps the search of the URL', async () => {
  // given an import sent from page 2 of a search, its answer held
  const gate = held()
  const rows = Array.from({ length: 25 }, (_, index) =>
    entry(String(index), { text: `ab-${index}` }),
  )
  backend(searchable(rows), {
    'student/courses': coursesAre(ENGLISH),
    [IMPORT]: () => gate.promise.then(() => answer(2)),
  })
  open('/student/vocabulary?q=b&page=2')
  await screen.findByText('ab-20')
  await go('/student/vocabulary?q=a&page=2')
  await pause()
  await openImport()
  enterText('apple - яблоко')
  await send()

  // when Back is pressed and the answer arrives after it
  await go(-1)
  expect(here()).toBe('/student/vocabulary?q=b&page=2|POP')
  await act(async () => gate.release())

  // then
  await pause()
  expect(here()).toBe('/student/vocabulary?q=b|REPLACE')
  expect(searchBox().value).toBe('b')
  const last = listRequests().at(-1)!
  expect([last.get('q'), last.get('page')]).toEqual(['b', '0'])
})

test('[web-vocabulary/R10-S6] A page read still waiting is not announced as page 1', async () => {
  // given "Next page" pressed and its read held
  const gate = held()
  let holding = false
  const list = searchable(entries(45))
  backend(
    async (params) => {
      if (holding) {
        await gate.promise
      }
      return list(params)
    },
    {
      'student/courses': coursesAre(ENGLISH),
      [IMPORT]: () => answer(2),
    },
  )
  open()
  await screen.findByText('word-01')
  holding = true
  await act(async () => press(pagerButton('next')))
  await openImport()
  enterText('apple - яблоко')
  const said: string[] = []
  const observer = new MutationObserver(() => {
    said.push(
      ...(Array.from(
        main().querySelectorAll('[role="status"]'),
        flat,
      ) as string[]),
    )
  })
  observer.observe(main(), {
    childList: true,
    characterData: true,
    subtree: true,
  })

  // when
  await send()
  await act(async () => gate.release())
  await pause()

  // then
  expect(here()).toBe('/student/vocabulary|REPLACE')
  expect(listRequests().at(-1)!.get('page')).toBe('0')
  expect(screen.getByText('word-01')).toBeTruthy()
  expect(said.join('|')).toContain('2 words added.')
  expect(said.join('|')).not.toContain('Page 1 of')
  observer.disconnect()
})

test('[web-vocabulary/R10-S7] Zero counts and plural forms', async () => {
  const runs: Array<[number, number, number, string, string]> = [
    [
      0,
      3,
      0,
      '0 words added, 3 already in your dictionary.',
      'Добавлено 0 слов, 3 уже в словаре.',
    ],
    [
      1,
      0,
      1,
      '1 word added, 1 line not imported.',
      'Добавлено 1 слово, 1 строка не импортирована.',
    ],
    [
      0,
      2,
      2,
      '0 words added, 2 already in your dictionary, 2 lines not imported.',
      'Добавлено 0 слов, 2 уже в словаре, 2 строки не импортированы.',
    ],
    [
      5,
      1,
      5,
      '5 words added, 1 already in your dictionary, 5 lines not imported.',
      'Добавлено 5 слов, 1 уже в словаре, 5 строк не импортировано.',
    ],
    [
      21,
      0,
      21,
      '21 words added, 21 lines not imported.',
      'Добавлено 21 слово, 21 строка не импортирована.',
    ],
  ]
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    for (const [added, skipped, rejected, english, russian] of runs) {
      // given
      const expected = language === 'en' ? english : russian
      backend(searchable(entries(1)), {
        'student/courses': coursesAre(ENGLISH),
        [IMPORT]: () =>
          answer(
            added,
            skipped,
            Array.from({ length: rejected }, (_, index) => bad(index + 1)),
          ),
      })
      const view = open()
      await waitFor(() =>
        expect(importButton(copy.vocabulary.import.action).disabled).toBe(
          false,
        ),
      )
      fireEvent.click(importButton(copy.vocabulary.import.action))
      fireEvent.change(inDialog().getByRole('textbox'), {
        target: { value: Array(25).fill('a').join('\n') },
      })

      // when
      await send()

      // then
      if (rejected === 0) {
        expect(screen.queryByRole('dialog'), expected).toBeNull()
        expect(pageMessages(), expected).toEqual([expected])
      } else {
        expect(flat(banner()), expected).toBe(expected)
        expect(pageMessages(), expected).toEqual([])
      }
      view.unmount()
      fetchMock.mockReset()
    }
  }
})

test('[web-vocabulary/R10-S8] A partial result keeps only the rejected lines', async () => {
  // given
  await openFilledImport({
    [IMPORT]: () => answer(2, 0, [bad(3), bad(6, 'translation', 'REQUIRED')]),
  })
  enterText('apple - яблоко\n\npear -груша\n\nplum - слива\n  fig - ')
  const before = listRequests().length

  // when
  await sendWithPrimary()

  // then
  expect(dialog().open).toBe(true)
  expect(flat(banner())).toBe('2 words added, 2 lines not imported.')
  expect(banner()!.closest('[role="status"]')).not.toBeNull()
  expect(follows(banner()!, importText())).toBe(true)
  expect(importText().value).toBe('pear -груша\n  fig - ')
  expect(importText().getAttribute('aria-invalid')).toBe('true')
  expect(rejectedItems()).toEqual([
    'Line 3: No tab and no dash with spaces around it. “pear -груша”',
    'Line 6: The translation is missing. “  fig - ”',
  ])
  const list = inDialog().getByRole('list')
  expect(follows(inDialog().getByText(counterOf('2', '20')), list)).toBe(true)
  expect(document.activeElement).toBe(importText())
  const described = description(importText())
  expect(described).toContain(banner()!.textContent)
  expect(described).toContain(list.textContent)
  const sent = listRequests()
  expect(sent).toHaveLength(before + 1)
  expect(sent[before].toString()).toBe(sent[before - 1].toString())
  expect(pageMessages()).toEqual([])
})

test('[web-vocabulary/R10-S9] Each reason is said in plain words', async () => {
  const rejected = [
    bad(1, 'line', 'INVALID_FORMAT'),
    bad(2, 'text', 'REQUIRED'),
    bad(3, 'translation', 'REQUIRED'),
    bad(4, 'text', 'TOO_LONG'),
    bad(5, 'translation', 'TOO_LONG'),
    bad(6, 'translation', 'SOMETHING_NEW'),
  ]
  const reasons = {
    en: [
      'No tab and no dash with spaces around it.',
      'The word is missing.',
      'The translation is missing.',
      'The word is longer than 200 characters.',
      'The translation is longer than 500 characters.',
      'This line could not be imported.',
    ],
    ru: [
      'Нет табуляции или тире с пробелами вокруг.',
      'Нет слова.',
      'Нет перевода.',
      'Слово длиннее 200 символов.',
      'Перевод длиннее 500 символов.',
      'Эту строку не удалось импортировать.',
    ],
  }
  for (const language of ['en', 'ru'] as const) {
    const copy = language === 'en' ? en : ru
    await setUiLanguage(language)
    // given
    backend(searchable(entries(1)), {
      'student/courses': coursesAre(ENGLISH),
      [IMPORT]: () => answer(0, 0, rejected),
    })
    const view = open()
    await waitFor(() =>
      expect(importButton(copy.vocabulary.import.action).disabled).toBe(false),
    )
    fireEvent.click(importButton(copy.vocabulary.import.action))
    fireEvent.change(inDialog().getByRole('textbox'), {
      target: { value: 'a\nb\nc\nd\ne\nf' },
    })

    // when
    await send()

    // then
    expect(rejectedItems()).toEqual(
      reasons[language].map((reason, index) => {
        const quoted = 'abcdef'[index]
        return language === 'en'
          ? `Line ${index + 1}: ${reason} “${quoted}”`
          : `Строка ${index + 1}: ${reason} «${quoted}»`
      }),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R10-S10] The counts go on after a change to another language course', async () => {
  // given a first import that added 2, skipped 1 and rejected 2 lines, of two courses
  const imported = inTurn(
    () => answer(2, 1, [bad(1), bad(2)]),
    () => answer(1, 0, [bad(2)]),
    () => answer(1, 1),
  )
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH, SECOND),
    [IMPORT]: imported,
  })
  open()
  await openImport()
  fireEvent.change(courseSelect(), { target: { value: 'c1' } })
  enterText('a\nb\nc\nd\ne')
  await send()
  await pause()
  await send()
  await pause()

  // when the other course is chosen before the last import
  fireEvent.change(courseSelect(), { target: { value: 'c2' } })
  await send()
  await pause()

  // then the counts of all three, and no course change restarted them
  expect(pageMessages()).toEqual([
    '4 words added, 2 already in your dictionary. You can find the new words under “Other words”.',
  ])
})

test('[web-vocabulary/R10-S11] Closing after a partial result', async () => {
  const dismissals = {
    escape: () =>
      fireEvent(dialog(), new Event('cancel', { cancelable: true })),
    cancel: () => fireEvent.click(cancelButton()),
    close: () =>
      fireEvent.click(
        inDialog().getByRole('button', { name: en.ui.closeDialog }),
      ),
  }
  for (const [name, dismiss] of Object.entries(dismissals)) {
    // given a partial result, after which the list holds one word more
    const rows = [entry('01')]
    await openFilledImport(
      {
        [IMPORT]: () => {
          rows.push(entry('02'))
          return answer(1, 0, [bad(2)])
        },
      },
      (params) => searchable(rows)(params),
    )
    await send()
    await screen.findByText('word-02')
    const requests = fetchMock.mock.calls.length

    // when
    await act(async () => {
      dismiss()
    })

    // then
    expect(screen.queryByRole('dialog'), name).toBeNull()
    expect(screen.queryByText('Discard changes?'), name).toBeNull()
    expect(fetchMock.mock.calls.length, name).toBe(requests)
    expect(document.activeElement, name).toBe(importButton())
    expect(screen.getByText('word-02'), name).toBeTruthy()
    expect(pageMessages(), name).toEqual([])
    await openImport()
    expect(importText().value, name).toBe('')
    expect(inDialog().getByText(counterOf('0', '0')), name).toBeTruthy()
    expect(banner(), name).toBeNull()
    expect(inDialog().queryByRole('list'), name).toBeNull()
    expect(importText().hasAttribute('aria-invalid'), name).toBe(false)
    cleanup()
    fetchMock.mockReset()
  }
})

const PAIR_REFUSAL =
  'Nothing was added. Words cannot be added for this course. It needs a target language other than the native language.'
const notApplicable: Handler = () => problem(409, 'TRANSLATION_NOT_APPLICABLE')

test('[web-vocabulary/R10-S12] The course gives no translation', async () => {
  const runs: Array<[string, Handler, string, () => HTMLElement]> = [
    ['still suitable', coursesAre(ENGLISH), 'c1', importPrimary],
    ['only another', coursesAre(SECOND), '', () => courseSelect()],
    ['none', coursesAre(), '', cancelButton],
    ['failed', serverError, 'c1', importPrimary],
  ]
  for (const [name, reread, chosen, focused] of runs) {
    // given
    await openFilledImport({
      'student/courses': inTurn(coursesAre(ENGLISH), reread),
      [IMPORT]: notApplicable,
    })

    // when
    await send()
    await act(async () => {})

    // then
    expect(courseRequests(), name).toBe(2)
    expect(dialogAlerts(), name).toEqual([PAIR_REFUSAL])
    expect(screen.getAllByRole('alert'), name).toHaveLength(1)
    expect(importText().value, name).toBe('apple - яблоко\npear - груша')
    expect(courseSelect().value, name).toBe(chosen)
    expect(document.activeElement, name).toBe(focused())
    if (name === 'none') {
      expect(dialog().querySelector('button[type="submit"]')).toBeNull()
      fireEvent.click(cancelButton())
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.activeElement).toBe(searchBox())
    }
    if (name === 'failed') {
      expect(offeredTitles()).toEqual(['English B1'])
    }
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R10-S13] The words would take the dictionary over its limit', async () => {
  // given
  await openFilledImport({
    [IMPORT]: () => problem(409, 'VOCABULARY_LIMIT_REACHED'),
  })

  // when
  await send()

  // then
  expect(dialogAlerts()).toEqual([
    'Nothing was added: these words would take the dictionary over its limit. Import fewer lines or delete words.',
  ])
  const alert = inDialog().getByRole('alert')
  expect(follows(alert, cancelButton())).toBe(true)
  expect(importText().value).toBe('apple - яблоко\npear - груша')
  expect(courseSelect().value).toBe('c1')
  expect(document.activeElement).toBe(importPrimary())
  expect(courseRequests()).toBe(1)
})

test('[web-vocabulary/R10-S14] A refused field is marked by its code', async () => {
  const counter = counterOf('2', '27')
  for (const [code, message] of [
    ['TOO_LONG', `${counter} Import fewer lines at once.`],
    ['INVALID_FORMAT', 'This value is not valid. Check it.'],
    ['REQUIRED', 'Fill this in.'],
  ]) {
    // given
    await openFilledImport({ [IMPORT]: () => invalid(['text', code]) })

    // when
    await sendWithPrimary()

    // then
    expect(document.activeElement, code).toBe(importText())
    expect(importText().getAttribute('aria-invalid'), code).toBe('true')
    const error = document.getElementById(
      importText().getAttribute('aria-describedby')!.split(' ')[0],
    )!
    expect(error.textContent, code).toBe(message)
    expect(error.className, code).toContain(fieldStyles.error)
    expect(inDialog().queryByRole('alert'), code).toBeNull()
    expect(inDialog().queryByText(counter) === null, code).toBe(
      code === 'TOO_LONG',
    )
    expect(importText().value, code).toBe('apple - яблоко\npear - груша')
    expect(importPrimary().disabled, code).toBe(false)
    enterText('apple - яблоко')
    expect(importText().hasAttribute('aria-invalid'), code).toBe(false)
    expect(inDialog().queryByText(message), code).toBeNull()
    expect(inDialog().getByText(counterOf('1', '14')).className).toContain(
      fieldStyles.limits,
    )
    if (code === 'TOO_LONG') {
      // the browser's own count still applies
      enterText(Array(301).fill('a').join('\n'))
      expect(importText().getAttribute('aria-invalid')).toBe('true')
      expect(importPrimary().disabled).toBe(true)
    }
    cleanup()
    fetchMock.mockReset()
  }

  // and with no course chosen
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH, SECOND),
    [IMPORT]: () => invalid(['courseId', 'REQUIRED']),
  })
  open()
  await openImport()
  enterText('apple - яблоко')
  await send()
  expect(JSON.parse(importPosts()[0][1].body as string)).toEqual({
    text: 'apple - яблоко',
  })
  expect(document.activeElement).toBe(courseSelect())
  expect(courseSelect().getAttribute('aria-invalid')).toBe('true')
  expect(description(courseSelect())).toBe('Choose a course.')
  expect(inDialog().queryByRole('alert')).toBeNull()
  fireEvent.change(courseSelect(), { target: { value: 'c1' } })
  expect(inDialog().queryByText('Choose a course.')).toBeNull()
})

test('[web-vocabulary/R10-S15] The course is no longer available', async () => {
  const runs: Array<[string, Handler, string[], () => HTMLElement]> = [
    ['another', coursesAre(SECOND), ['English A2'], () => courseSelect()],
    ['none', coursesAre(), [], cancelButton],
    ['failed', serverError, ['English B1'], () => courseSelect()],
  ]
  for (const [name, reread, offered, focused] of runs) {
    // given
    await openFilledImport({
      'student/courses': inTurn(coursesAre(ENGLISH), reread),
      [IMPORT]: () => problem(404, 'NOT_FOUND'),
    })

    // when
    await send()
    await act(async () => {})

    // then
    expect(courseRequests(), name).toBe(2)
    expect(importText().value, name).toBe('apple - яблоко\npear - груша')
    expect(courseSelect().value, name).toBe('')
    expect(offeredTitles(), name).toEqual(offered)
    expect(dialogAlerts(), name).toEqual([
      'This course is no longer available.',
    ])
    expect(document.activeElement, name).toBe(focused())
    if (name === 'none') {
      expect(dialog().querySelector('button[type="submit"]')).toBeNull()
      fireEvent.click(cancelButton())
      expect(document.activeElement).toBe(searchBox())
    }
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R10-S16] A failed request offers Try again', async () => {
  const notAReport: Handler = () => Response.json({ added: 2 })
  const runs: Array<[string, Handler, string, string]> = [
    ['network', networkError, en.errors.generic, tryAgain],
    ['500', serverError, en.errors.INTERNAL_ERROR, tryAgain],
    [
      '403',
      () => problem(403, 'CSRF_INVALID'),
      en.errors.CSRF_INVALID,
      'Import',
    ],
    ['bad 200', notAReport, en.errors.generic, 'Import'],
  ]
  for (const [name, failure, message, label] of runs) {
    // given
    const gate = held()
    await openFilledImport({
      [IMPORT]: inTurn(failure, () => gate.promise.then(() => answer(2))),
    })
    const before = listRequests().length

    // when
    await send()

    // then
    expect(dialogAlerts(), name).toEqual([message])
    expect(follows(inDialog().getByRole('alert'), cancelButton())).toBe(true)
    expect(importText().value, name).toBe('apple - яблоко\npear - груша')
    expect(courseSelect().value, name).toBe('c1')
    expect(document.activeElement, name).toBe(importPrimary())
    expect(importPrimary().textContent, name).toBe(label)
    enterText('apple - яблоко')
    expect(importPrimary().textContent, name).toBe(label)
    expect(listRequests(), name).toHaveLength(before)

    // and pressing it sends again
    await send()
    expect(importPosts(), name).toHaveLength(2)
    expect(importPrimary().textContent, name).toContain('Importing…')
    expect(importPrimary().textContent, name).not.toContain(tryAgain)
    await act(async () => gate.release())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(listRequests(), name).toHaveLength(before + 1))
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R10-S17] The list is slow or fails to load after an import', async () => {
  const runs = [
    { name: 'page 1', path: '', count: 1, partial: false, row: 'word-01' },
    {
      name: 'page 2',
      path: '?page=2',
      count: 21,
      partial: false,
      row: 'word-21',
    },
    { name: 'empty', path: '', count: 0, partial: false, row: undefined },
    { name: 'partial', path: '', count: 1, partial: true, row: 'word-01' },
  ]
  for (const { name, path, count, partial, row } of runs) {
    // given an import over a list whose next read is held
    const gate = held()
    let holding = false
    backend(
      async (params) => {
        if (holding) {
          await gate.promise
          return problem(500, 'INTERNAL_ERROR')
        }
        return searchable(entries(count))(params)
      },
      {
        'student/courses': coursesAre(ENGLISH),
        [IMPORT]: () => {
          holding = true
          return answer(1, 0, partial ? [bad(2)] : [])
        },
      },
    )
    open(`/student/vocabulary${path}`)
    await screen.findByText(row ?? en.vocabulary.empty)
    await openImport()
    enterText('apple - яблоко\npear')
    const result = () => (partial ? flat(banner()) : pageMessages()[0])
    const expected = partial
      ? '1 word added, 1 line not imported.'
      : '1 word added. You can find the new words under “Other words”.'

    // when the 200 arrives
    await send()

    // then
    expect(result(), name).toBe(expected)
    expect(screen.queryByText(en.vocabulary.empty), name).toBeNull()
    expect(screen.queryByText(en.ui.loading) !== null, name).toBe(!row)
    if (row) {
      expect(screen.getByText(row), name).toBeTruthy()
    }

    // and the held read fails
    await act(async () => gate.release())
    await screen.findByText(en.vocabulary.loadFailed)
    expect(
      screen.getByRole('button', { name: tryAgain, hidden: true }),
      name,
    ).toBeTruthy()
    expect(screen.queryByText(en.vocabulary.empty), name).toBeNull()
    expect(screen.queryByText(en.ui.loading), name).toBeNull()
    if (row) {
      // the rows of another view are dropped
      expect(screen.queryByText(row) !== null, name).toBe(name !== 'page 2')
    }
    expect(result(), name).toBe(expected)
    if (partial) {
      expect(rejectedItems()).toHaveLength(1)
    }
    cleanup()
    fetchMock.mockReset()
  }
})

test('[web-vocabulary/R10-S19] The import reads in Russian', async () => {
  await setUiLanguage('ru')
  // given
  const gate = held()
  backend(searchable(entries(1)), {
    'student/courses': coursesAre(ENGLISH),
    [IMPORT]: inTurn(
      () => gate.promise.then(networkError),
      notApplicable,
      () => problem(409, 'VOCABULARY_LIMIT_REACHED'),
      () => answer(1),
    ),
  })
  open()
  await waitFor(() =>
    expect(importButton('Импортировать').disabled).toBe(false),
  )

  // when the dialog is opened and filled
  fireEvent.click(importButton('Импортировать'))
  const box = inDialog().getByRole<HTMLTextAreaElement>('textbox', {
    name: 'Слова',
  })
  fireEvent.change(box, { target: { value: 'apple - яблоко' } })

  // then
  expect(screen.getByRole('dialog', { name: 'Импорт слов' })).toBeTruthy()
  const has = (text: string) => expect(flat(dialog())).toContain(text)
  has('Курс')
  has('Английский – Русский')
  has(
    'По одному слову в строке: слово — перевод. Тире с пробелами вокруг или табуляция.',
  )
  has('Строк: 1 из 300. Символов: 14 из 60 000.')
  expect(inDialog().getByRole('button', { name: 'Отмена' })).toBeTruthy()
  expect(importPrimary().textContent).toBe('Импортировать')
  fireEvent.change(box, { target: { value: Array(301).fill('a').join('\n') } })
  has('Импортируйте меньше строк за раз.')
  fireEvent.change(box, { target: { value: 'apple - яблоко' } })
  expect(flat(dialog())).not.toContain('Импортируйте меньше')

  await send()
  expect(flat(importPrimary())).toContain('Импорт…')
  await act(async () => gate.release())
  expect(importPrimary().textContent).toBe('Повторить попытку')
  await send()
  expect(flat(inDialog().getByRole('alert'))).toBe(
    'Ничего не добавлено. Для этого курса нельзя добавлять слова: изучаемый язык должен отличаться от родного.',
  )
  await send()
  expect(flat(inDialog().getByRole('alert'))).toBe(
    'Ничего не добавлено: с этими словами словарь превысил бы лимит. Импортируйте меньше строк или удалите слова.',
  )
  await send()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(pageMessages()).toEqual([
    'Добавлено 1 слово. Ищите в разделе «Другие слова».',
  ])
})
