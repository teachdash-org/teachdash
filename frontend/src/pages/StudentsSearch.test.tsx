import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import {
  MemoryRouter,
  useLocation,
  useNavigate,
  useNavigationType,
  type NavigateFunction,
} from 'react-router'
import { useLayoutEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import liveStyles from '../ui/LiveStatus.module.css'
import toolbarStyles from '../ui/Toolbar.module.css'
import { waitForFocus } from '../test-focus'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  await i18n.changeLanguage('en')
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.history.pushState({}, '', '/')
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const failure = () => problem(500, 'INTERNAL_ERROR')

const teacherUser = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

type Student = ReturnType<typeof student>

function student(over: Record<string, unknown> = {}) {
  return {
    id: '10',
    name: 'Anna Smith',
    email: 'anna@example.com',
    timeZone: 'Europe/Berlin',
    active: true,
    nativeLanguage: 'en',
    ...over,
  }
}

// "Student 01" to "Student NN".
function people(count: number): Student[] {
  return Array.from({ length: count }, (_, index) =>
    student({
      id: String(100 + index),
      name: `Student ${String(index + 1).padStart(2, '0')}`,
      email: `student${index + 1}@example.com`,
    }),
  )
}

type ListHandler = (params: URLSearchParams) => Response | Promise<Response>
type Handler = () => Response | Promise<Response>

// Pages and filters `all` by `q` (a name or an email) as the backend does.
function searchable(all: Student[]): ListHandler {
  return (params) => {
    const q = (params.get('q') ?? '').toLowerCase()
    const matching = all.filter(
      (item) =>
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q),
    )
    const size = Number(params.get('size'))
    const from = Number(params.get('page')) * size
    return json({
      items: matching.slice(from, from + size),
      total: matching.length,
    })
  }
}

// Answers /api/me as the teacher, the list from `list` (by its query) and other requests from
// `others` (by "METHOD path"); the homework counts are none unless given.
function backend(list: ListHandler, others: Record<string, Handler> = {}) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const [path, query = ''] = url.replace('/api/', '').split('?')
    if (path === 'me') return Promise.resolve(json(teacherUser))
    const other = others[`${method} ${path}`]
    if (other) return Promise.resolve(other())
    if (path === 'teacher/students' && method === 'GET') {
      return Promise.resolve(list(new URLSearchParams(query)))
    }
    if (path === 'teacher/homework/waiting') {
      return Promise.resolve(json({ total: 0, students: [] }))
    }
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

function requests(path: string) {
  return fetchMock.mock.calls
    .filter(
      (call: unknown[]) =>
        ((call[1] as RequestInit | undefined)?.method ?? 'GET') === 'GET' &&
        String(call[0]).replace('/api/', '').split('?')[0] === path,
    )
    .map(
      (call: unknown[]) =>
        new URLSearchParams(String(call[0]).split('?')[1] ?? ''),
    )
}

const listRequests = () => requests('teacher/students')
const lastRequest = () => listRequests().at(-1)!

function held() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

let navigateTo: NavigateFunction

// Shows the location and how it was reached, and lets a test navigate (Back is `-1`).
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

function openAt(
  entries: string[] = ['/teacher/students'],
  index = entries.length - 1,
) {
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={index}>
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

const searchBox = () =>
  screen.getByRole<HTMLInputElement>('searchbox', {
    name: i18n.t('students.search.label'),
  })

function type(text: string) {
  fireEvent.change(searchBox(), { target: { value: text } })
}

const enter = () => fireEvent.submit(searchBox().closest('form')!)

const pause = (ms = 400) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

const heading = () => screen.getByRole('heading', { level: 1 })

function header() {
  return within(screen.getByRole('main').firstElementChild as HTMLElement)
}

// The count beside the title.
const count = () => header().queryByText(/^\d+$/)?.textContent ?? null

const names = () =>
  Array.from(document.querySelectorAll('tbody > tr'))
    .map((row) => row.textContent?.match(/Student \d\d/)?.[0])
    .filter(Boolean)

const listArea = () => searchBox().closest('form')!.parentElement!.nextSibling

// The page's two visually hidden regions: the mailed-link announcement, then the search's.
function statusRegion() {
  const regions = Array.from(
    screen.getByRole('main').querySelectorAll(`.${liveStyles.status}`),
  )
  expect(regions).toHaveLength(2)
  return regions[1]
}

const pagers = () =>
  screen.queryAllByRole('navigation', {
    name: i18n.t('adminTeachers.pager.label'),
  })

function pagerButton(bar: 0 | 1, which: 'previous' | 'next') {
  return within(pagers()[bar]).getByRole<HTMLButtonElement>('button', {
    name: i18n.t(`adminTeachers.pager.${which}`),
  })
}

function press(button: HTMLButtonElement, focused = true) {
  if (focused) button.focus()
  fireEvent.click(button)
}

const retryButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: en.ui.tryAgain })

const resetLink = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.students.resetLink.aria.replace('{{name}}', name),
  })

const LINK = () => json({ link: 'https://x.test/set#token=1' }, 201)

test.each([
  ['en', 'Search students by name or email'],
  ['ru', 'Поиск учеников по имени или электронной почте'],
])(
  '[web-teacher-students/R11-S1] The search field is labelled (%s)',
  async (language, label) => {
    // given
    await i18n.changeLanguage(language)
    backend(searchable(people(3)))

    // when
    openAt()
    await screen.findByText('Student 01')

    // then a search landmark holds the field, named by its visible label
    const field = screen.getByRole<HTMLInputElement>('searchbox', {
      name: label,
    })
    expect(screen.getByRole('search').contains(field)).toBe(true)
    expect(field.hasAttribute('placeholder')).toBe(false)
    expect(field.maxLength).toBe(200)
    const visible = screen.getByText(label, { selector: 'label' })
    expect(
      visible.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(visible.className).not.toBe(liveStyles.status)
    // the icon is inside the field's frame and decorative
    const icon = field.parentElement!.querySelector('svg')!
    expect(icon.closest('[aria-hidden="true"]')).toBeTruthy()
    expect(listRequests()).toHaveLength(1)
    expect(lastRequest().get('page')).toBe('0')
    expect(lastRequest().get('size')).toBe('20')
    expect(lastRequest().has('q')).toBe(false)
  },
)

test('[web-teacher-students/R11-S2] Typing searches after a pause', async () => {
  // given the list is shown
  backend(searchable(people(30)))
  openAt(['/teacher', '/teacher/students'])
  await screen.findByText('Student 01')

  // when the teacher types "ann" faster than 300 ms apart, then pauses
  // (the test moves the clock, so a slow machine cannot stretch the gaps)
  vi.useFakeTimers()
  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  type('a')
  await advance(250)
  type('an')
  await advance(250)
  type('ann')
  await advance(299)
  expect(listRequests()).toHaveLength(1)
  await advance(2)
  expect(listRequests()).toHaveLength(2)
  await advance(1000)
  vi.useRealTimers()

  // then one request, the URL holds the search and no history entry was added
  expect(listRequests()).toHaveLength(2)
  expect(lastRequest().get('q')).toBe('ann')
  expect(lastRequest().get('page')).toBe('0')
  expect(lastRequest().get('size')).toBe('20')
  expect(here()).toBe('/teacher/students?q=ann|REPLACE')
  await go(-1)
  expect(here()).toBe('/teacher|POP')
})

test.each(['reload', 'Back'])(
  '[web-teacher-students/R11-S3] The search is kept in the URL (%s)',
  async (how) => {
    // given a search for "student 1"
    backend(searchable(people(30)))

    // when the page is loaded with it, or returned to with Back
    if (how === 'reload') {
      openAt(['/teacher/students?q=student+1'])
    } else {
      openAt(['/teacher/students?q=student+1', '/teacher/students'])
      await screen.findByText('Student 02')
      await go(-1)
    }

    // then
    await screen.findByText('Student 10')
    await waitFor(() => expect(screen.queryByText('Student 02')).toBeNull())
    expect(searchBox().value).toBe('student 1')
    expect(lastRequest().get('q')).toBe('student 1')
    expect(names()).toHaveLength(10)
  },
)

test.each(
  (['held', 'empty', 'error'] as const).flatMap((state) =>
    (['en', 'ru'] as const).map((language) => [state, language] as const),
  ),
)(
  '[web-teacher-students/R11-S4] The field stays in the loading, empty and error states (%s, %s)',
  async (state, language) => {
    // given
    await i18n.changeLanguage(language)
    const gate = held()
    backend(() =>
      state === 'held'
        ? gate.promise.then(() => json({ items: [], total: 0 }))
        : state === 'empty'
          ? json({ items: [], total: 0 })
          : failure(),
    )

    // when
    openAt()
    await screen.findByRole('searchbox')

    // then
    expect(searchBox()).toBeTruthy()
    const empty =
      language === 'en'
        ? 'No students yet. Use “Add student” above to add the first one.'
        : 'Учеников пока нет. Добавьте первого с помощью кнопки «Добавить ученика» выше.'
    const noMatch = i18n.t('students.search.noMatch')
    if (state === 'empty') {
      await screen.findByText(empty)
      expect(count()).toBe('0')
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByText(noMatch)).toBeNull()
    } else if (state === 'error') {
      await screen.findByRole('alert')
      expect(screen.queryByText(i18n.t('students.empty'))).toBeNull()
      expect(screen.queryByText(i18n.t('ui.loading'))).toBeNull()
      expect(searchBox()).toBeTruthy()
    } else {
      expect(screen.getByText(i18n.t('ui.loading'))).toBeTruthy()
      expect(count()).toBeNull()
      await act(async () => gate.release())
    }
  },
)

test.each([
  ['en', 'Nothing found.', 'Clear search'],
  ['ru', 'Ничего не найдено.', 'Сбросить поиск'],
])(
  '[web-teacher-students/R11-S5] A search with no match (%s)',
  async (language, text, clear) => {
    // given a list with a homework total in the header
    await i18n.changeLanguage(language)
    backend(searchable(people(45)), {
      'GET teacher/homework/waiting': () => json({ total: 5, students: [] }),
    })
    openAt()
    const total = i18n.t('students.waiting.label', { number: '5' })
    await screen.findByText(total)

    // when
    type('zzz')

    // then
    // 300 ms of typing pause come before the request.
    await screen.findByText(text, undefined, { timeout: 3000 })
    const button = screen.getByRole('button', { name: clear })
    expect(button.className).toContain('secondary')
    expect(screen.queryByRole('table')).toBeNull()
    expect(pagers()).toHaveLength(0)
    expect(screen.queryByText(i18n.t('students.empty'))).toBeNull()
    expect(count()).toBe('0')
    expect(screen.queryByText(total)).toBeNull()
    expect(screen.queryByText(i18n.t('students.waiting.loadFailed'))).toBeNull()
  },
)

test('[web-teacher-students/R11-S6] Clear search', async () => {
  // given the no-match state of a URL
  const gate = held()
  const answer = searchable(people(45))
  let holding = false
  backend((params) =>
    holding && !params.get('q')
      ? gate.promise.then(() => answer(params))
      : answer(params),
  )
  openAt(['/teacher/students?q=zzz'])
  const clear = await screen.findByRole('button', {
    name: en.students.search.clear,
  })
  holding = true

  // when
  fireEvent.click(clear)

  // then the field is empty and focused, the bare path and page 1 are asked for
  expect(searchBox().value).toBe('')
  expect(document.activeElement).toBe(searchBox())
  await waitFor(() => expect(listRequests()).toHaveLength(2))
  expect(here()).toBe('/teacher/students|REPLACE')
  expect(lastRequest().get('page')).toBe('0')
  expect(lastRequest().has('q')).toBe(false)
  expect(statusRegion().textContent).toBe('')

  // and when the answer arrives the button is gone and the whole list is announced
  await act(async () => gate.release())
  await screen.findByText('Student 01')
  expect(
    screen.queryByRole('button', { name: en.students.search.clear }),
  ).toBeNull()
  expect(statusRegion().textContent).toBe('45 students found')
})

test('[web-teacher-students/R11-S7] A search is announced once', async () => {
  // given searches that answer 1, 3, 5 and no students, one that fails
  const totals: Record<string, number> = {
    one: 1,
    three: 3,
    again: 3,
    five: 5,
    none: 0,
    bad: 2,
  }
  let failing = true
  backend(
    (params) => {
      const q = params.get('q')
      if (q === 'bad' && failing) return failure()
      const total = q ? totals[q] : 7
      return json({ items: people(total), total })
    },
    { 'POST teacher/students/100/reset-link': LINK },
  )
  openAt()
  await screen.findByText('Student 01')
  const region = statusRegion()
  expect(region.textContent).toBe('')

  // and it stays empty after a row action
  fireEvent.click(resetLink('Student 01'))
  await screen.findByDisplayValue('https://x.test/set#token=1')
  await waitFor(() => expect(listRequests()).toHaveLength(2))
  await pause(50)
  expect(region.textContent).toBe('')

  async function search(text: string, expected: string) {
    type(text)
    enter()
    await waitFor(() => expect(region.textContent).toBe(expected))
  }

  // when the teacher searches, the result is read
  await search('three', '3 students found')
  expect(region.contains(header().getByText('3', { exact: true }))).toBe(false)

  // and two equal results in a row are announced twice
  const seen: string[] = []
  const observer = new MutationObserver(() =>
    seen.push(region.textContent ?? ''),
  )
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  await search('again', '3 students found')
  observer.disconnect()
  expect(seen).toEqual(['', '3 students found'])
  await search('one', '1 student found')
  await search('five', '5 students found')
  await search('none', 'Nothing found')
  expect(region.contains(screen.getByText(en.students.search.noMatch))).toBe(
    false,
  )

  // and in Russian the plural forms follow
  await act(async () => {
    await i18n.changeLanguage('ru')
  })
  await search('one', 'Найден 1\u00a0ученик')
  await search('three', 'Найдено 3\u00a0ученика')
  await search('five', 'Найдено 5\u00a0учеников')
  await search('none', 'Ничего не найдено')
  await act(async () => {
    await i18n.changeLanguage('en')
  })

  // and a failed search leaves it empty, as does "Try again"
  type('bad')
  enter()
  await screen.findByRole('alert')
  expect(region.textContent).toBe('')
  const before = listRequests().length
  fireEvent.click(retryButton())
  await waitFor(() => expect(listRequests().length).toBe(before + 1))
  await waitFor(() =>
    expect(retryButton().getAttribute('aria-disabled')).toBeNull(),
  )
  expect(region.textContent).toBe('')
  failing = false
  fireEvent.click(retryButton())
  await screen.findByText('Student 01')
  expect(region.textContent).toBe('')
})

test.each(['search', 'pager', 'no match'] as const)(
  '[web-teacher-students/R11-S8] Old rows stay while a new view loads (%s)',
  async (run) => {
    // given the next answer is held
    const gate = held()
    const answer = searchable(people(45))
    let holding = false
    backend((params) =>
      holding ? gate.promise.then(() => answer(params)) : answer(params),
    )
    openAt(
      run === 'no match' ? ['/teacher/students?q=zzz'] : ['/teacher/students'],
    )
    if (run === 'no match') {
      await screen.findByText(en.students.search.noMatch)
    } else {
      await screen.findByText('Student 01')
    }
    holding = true

    // when a search or a pager press runs
    if (run === 'pager') {
      press(pagerButton(0, 'next'))
    } else {
      type('student 4')
      enter()
    }
    await waitFor(() => expect(listRequests()).toHaveLength(2))

    // then the old content stays, busy, with no loading text
    const area = listArea() as HTMLElement
    expect(area.getAttribute('aria-busy')).toBe('true')
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(area.querySelector('[class*="spinner"]')).toBeNull()
    expect(area.getAttribute('style')).toBeNull()
    if (run === 'no match') {
      expect(screen.getByText(en.students.search.noMatch)).toBeTruthy()
      expect(
        screen.getByRole('button', { name: en.students.search.clear }),
      ).toBeTruthy()
      expect(count()).toBe('0')
    } else {
      expect(screen.getByText('Student 01')).toBeTruthy()
      expect(count()).toBe('45')
    }

    // and the answer replaces them and ends the busy state
    await act(async () => gate.release())
    await screen.findByText(run === 'pager' ? 'Student 21' : 'Student 40')
    expect(screen.queryByText('Student 01')).toBeNull()
    expect(screen.queryByText(en.students.search.noMatch)).toBeNull()
    expect(count()).toBe(run === 'pager' ? '45' : '6')
    expect(area.hasAttribute('aria-busy')).toBe(false)
  },
)

test.each([false, true])(
  '[web-teacher-students/R11-S9] A failed search removes the stale rows (focus moved elsewhere: %s)',
  async (moved) => {
    // given the next search fails, and its retry is held
    const gate = held()
    const answer = searchable(people(45))
    let failing = false
    backend((params) => {
      if (!params.get('q')) return answer(params)
      if (failing) return failure()
      return gate.promise.then(() => answer(params))
    })
    openAt()
    await screen.findByText('Student 01')
    failing = true

    // when
    type('student 4')
    enter()

    // then the rows and count are gone and the alert stands with the field's text
    await screen.findByText(en.students.loadFailed)
    expect(screen.queryByText('Student 01')).toBeNull()
    expect(count()).toBeNull()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(searchBox().value).toBe('student 4')
    expect(screen.getByRole('button', { name: en.students.add })).toBeTruthy()
    expect(retryButton().className).toContain('secondary')

    // and "Try again" loads that search and hands focus to the h1
    failing = false
    press(retryButton())
    await waitFor(() => expect(listRequests()).toHaveLength(3))
    expect(lastRequest().get('q')).toBe('student 4')
    if (moved) searchBox().focus()
    await act(async () => gate.release())
    await screen.findByText('Student 40')
    expect(document.activeElement).toBe(moved ? searchBox() : heading())
  },
)

test('[web-teacher-students/R11-S10] The pager shows the page and is hidden for one page', async () => {
  // given 45 students
  backend(searchable(people(45)))

  // when
  openAt()
  await screen.findByText('Student 01')

  // then two pagers, the count is the total
  expect(pagers()).toHaveLength(2)
  for (const bar of [0, 1] as const) {
    expect(pagers()[bar].textContent).toContain('Page 1 of 3')
    expect(pagerButton(bar, 'previous').disabled).toBe(true)
    expect(pagerButton(bar, 'next').disabled).toBe(false)
  }
  const table = screen.getByRole('table')
  expect(
    pagers()[0].compareDocumentPosition(table) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    table.compareDocumentPosition(pagers()[1]) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(count()).toBe('45')

  // and a search with 3 results keeps no pager and no row for one
  type('student 4')
  enter()
  await waitFor(() => expect(count()).toBe('6'))
  type('student 41')
  enter()
  await waitFor(() => expect(names()).toEqual(['Student 41']))
  expect(pagers()).toHaveLength(0)
  expect(document.querySelectorAll(`.${toolbarStyles.end}`)).toHaveLength(0)
})

test('[web-teacher-students/R11-S11] Next shows the next page', async () => {
  // given 45 students and the answer for page 2 held
  const gate = held()
  const answer = searchable(people(45))
  backend((params) =>
    params.get('page') === '1'
      ? gate.promise.then(() => answer(params))
      : answer(params),
  )
  openAt()
  await screen.findByText('Student 01')

  // when Next is pressed in the top pager
  press(pagerButton(0, 'next'))

  // then the request, URL and pager follow at once, with the old rows busy
  await waitFor(() => expect(lastRequest().get('page')).toBe('1'))
  expect(lastRequest().get('size')).toBe('20')
  expect(here()).toBe('/teacher/students?page=2|PUSH')
  expect(pagers()[0].textContent).toContain('Page 2 of 3')
  expect((listArea() as HTMLElement).getAttribute('aria-busy')).toBe('true')
  expect(screen.getByText('Student 01')).toBeTruthy()
  await act(async () => gate.release())
  await screen.findByText('Student 21')
  expect(screen.queryByText('Student 01')).toBeNull()

  // and Back shows page 1 with a URL without page
  await go(-1)
  await screen.findByText('Student 01')
  expect(here()).toBe('/teacher/students|POP')
})

test('[web-teacher-students/R11-S12] A page past the end goes to the last page', async () => {
  // given page 9 answers with no rows and a total of 45, held
  const gate = held()
  const answer = searchable(people(45))
  backend((params) =>
    params.get('page') === '8'
      ? gate.promise.then(() => answer(params))
      : answer(params),
  )
  let emptyShown = false
  const watcher = new MutationObserver(() => {
    const text = document.body.textContent ?? ''
    if (/No students yet|Nothing found/.test(text)) emptyShown = true
  })
  watcher.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  })

  // when
  openAt(['/teacher/students?page=9'])
  await waitFor(() => expect(listRequests()).toHaveLength(1))

  // then
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  await act(async () => gate.release())
  await screen.findByText('Student 41')
  watcher.disconnect()
  expect(emptyShown).toBe(false)
  expect(here()).toBe('/teacher/students?page=3|REPLACE')
  expect(listRequests().map((params) => params.get('page'))).toEqual(['8', '2'])
  expect(pagers()[0].textContent).toContain('Page 3 of 3')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(statusRegion().textContent).toBe('')
})

test.each(['link press', 'add', 'removal', 'try again'] as const)(
  '[web-teacher-students/R11-S13] A reload of the shown view is not marked busy (%s)',
  async (how) => {
    // given rows of a view, with the answer to the reload held
    const gate = held()
    const answer = searchable(people(45))
    let calls = 0
    backend(
      (params) => {
        calls += 1
        if (calls === 1) return answer(params)
        if (how === 'try again' && calls === 2) return failure()
        return gate.promise.then(() => answer(params))
      },
      {
        'POST teacher/students/120/reset-link': LINK,
        'DELETE teacher/students/120': () =>
          new Response(null, { status: 204 }),
        'POST teacher/students': () =>
          json({ id: '999', setPasswordLink: 'https://x.test/s#t=1' }, 201),
        'GET languages': () => json([{ code: 'en', content: false }]),
      },
    )
    openAt(['/teacher/students?page=2'])
    await screen.findByText('Student 21')

    // when the page reloads the view after an action
    if (how === 'add') {
      fireEvent.click(screen.getByRole('button', { name: en.students.add }))
      const dialog = within(await screen.findByRole('dialog'))
      fireEvent.change(dialog.getByLabelText(en.students.create.name), {
        target: { value: 'Zoe Young' },
      })
      fireEvent.change(dialog.getByLabelText(en.students.create.email), {
        target: { value: 'zoe@example.com' },
      })
      await dialog.findByRole('option', { name: 'English' })
      fireEvent.change(
        dialog.getByLabelText(en.students.create.nativeLanguage),
        { target: { value: 'en' } },
      )
      fireEvent.click(
        dialog.getByRole('button', { name: en.students.create.submit }),
      )
    } else if (how === 'removal') {
      fireEvent.click(
        screen.getByRole('button', {
          name: en.students.remove.actionFor.replace('{{name}}', 'Student 21'),
        }),
      )
      fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: en.students.remove.confirm,
        }),
      )
    } else {
      fireEvent.click(resetLink('Student 21'))
    }
    if (how === 'try again') {
      await screen.findByText(en.students.loadFailed)
      fireEvent.click(retryButton())
    }
    await waitFor(() =>
      expect(listRequests()).toHaveLength(how === 'try again' ? 3 : 2),
    )
    if (how !== 'try again') await pause(50)

    // then the rows and count stay and nothing is busy
    expect(screen.getByText('Student 22')).toBeTruthy()
    expect(count()).toBe(how === 'removal' ? '44' : '45')
    expect((listArea() as HTMLElement).closest('[aria-busy]')).toBeNull()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    await act(async () => gate.release())
  },
)

test('[web-teacher-students/R11-S16] The search text is cleaned and may be Cyrillic', async () => {
  // given URLs with a blank, a long and a surrogate-cut search
  const cyrillic = 'б'.repeat(250)
  const short = 'б'.repeat(199)
  const rows = [student({ name: 'Семён Петров' })]
  backend(() => json({ items: rows, total: 1 }))
  for (const [query, sent] of [
    ['%20%20', ''],
    [encodeURIComponent(cyrillic), 'б'.repeat(200)],
    [`${encodeURIComponent(short)}%F0%9F%98%80`, short],
  ]) {
    fetchMock.mockClear()

    // when the page loads
    openAt([`/teacher/students?q=${query}`])
    await screen.findByText('Семён Петров')

    // then the sent text is the cleaned one and the URL is replaced
    expect(listRequests()).toHaveLength(1)
    expect(lastRequest().has('q')).toBe(sent !== '')
    expect(lastRequest().get('q') ?? '').toBe(sent)
    expect(searchBox().value).toBe(sent)
    const url =
      sent === ''
        ? '/teacher/students'
        : `/teacher/students?${new URLSearchParams({ q: sent }).toString()}`
    await waitFor(() => expect(here()).toBe(`${url}|REPLACE`))
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
  }

  // and "Семен" is sent as typed, and the rows of its answer are shown
  openAt()
  await screen.findByText('Семён Петров')
  type('Семен')
  enter()
  await waitFor(() => expect(lastRequest().get('q')).toBe('Семен'))
  expect(await screen.findByText('Семён Петров')).toBeTruthy()
})

test('[web-teacher-students/R11-S17] Typing, Enter and the URL', async () => {
  // Enter searches at once and keeps focus in the field (R6-S3, S12)
  backend(searchable(people(45)))
  openAt()
  await screen.findByText('Student 01')
  searchBox().focus()
  type('student 4')
  expect(enter()).toBe(false)
  // sent by Enter, before the typing pause could pass
  expect(listRequests()).toHaveLength(2)
  await pause()
  expect(listRequests()).toHaveLength(2)
  expect(document.activeElement).toBe(searchBox())
  expect(document.activeElement).not.toBe(heading())
  cleanup()

  // a pager press, Back or the rail link during the typing pause wins (R6-S26)
  fetchMock.mockClear()
  openAt(['/teacher/students?q=student', '/teacher/students'], 1)
  await screen.findByText('Student 01')
  type('ann')
  press(pagerButton(0, 'next'))
  await screen.findByText('Student 21')
  await pause()
  expect(here()).toBe('/teacher/students?page=2|PUSH')
  expect(searchBox().value).toBe('')
  type('bob')
  await go(-2)
  await pause()
  expect(here()).toBe('/teacher/students?q=student|POP')
  expect(searchBox().value).toBe('student')
  type('cid')
  fireEvent.click(
    within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
      'link',
      { name: en.rail.students },
    ),
  )
  await pause()
  expect(here()).toBe('/teacher/students|PUSH')
  expect(searchBox().value).toBe('')
  expect(
    listRequests().some((params) =>
      ['ann', 'bob', 'cid'].includes(params.get('q') ?? ''),
    ),
  ).toBe(false)
  cleanup()

  // the field follows the URL, and its own commit keeps the typed text (R6-S27)
  openAt(['/teacher/students', '/teacher/students?q=student'], 1)
  await waitFor(() => expect(searchBox().value).toBe('student'))
  await go(-1)
  await waitFor(() => expect(searchBox().value).toBe(''))
  await go(1)
  await waitFor(() => expect(searchBox().value).toBe('student'))
  fetchMock.mockClear()
  type('student ')
  await pause()
  expect(searchBox().value).toBe('student ')
  type('student 4')
  await pause()
  expect(searchBox().value).toBe('student 4')
  expect(lastRequest().get('q')).toBe('student 4')
  cleanup()

  // a search equal to the URL sends nothing and keeps the page (R6-S28)
  fetchMock.mockClear()
  openAt(['/teacher/students?q=student&page=3'])
  await screen.findByText('Student 41')
  enter()
  type('studentx')
  type('student')
  await pause()
  expect(listRequests()).toHaveLength(1)
  expect(here()).toBe('/teacher/students?q=student&page=3|POP')
})

test('[web-teacher-students/R11-S18] Pager focus', async () => {
  // a pressed or Back-disabled button passes focus to the other chevron (R6-S16, S25)
  backend(searchable(people(45)))
  openAt()
  await screen.findByText('Student 01')
  press(pagerButton(0, 'next'))
  await screen.findByText('Student 21')
  press(pagerButton(0, 'next'))
  expect(pagerButton(0, 'next').disabled).toBe(true)
  expect(document.activeElement).toBe(pagerButton(0, 'previous'))
  await screen.findByText('Student 41')
  const region = statusRegion()
  const seen: string[] = []
  new MutationObserver(() => seen.push(region.textContent ?? '')).observe(
    region,
    { childList: true, characterData: true, subtree: true },
  )
  await go(-1)
  await screen.findByText('Student 21')
  expect(document.activeElement).toBe(pagerButton(0, 'previous'))
  await waitFor(() => expect(region.textContent).toBe('Page 2 of 3'))
  await go(-1)
  await screen.findByText('Student 01')
  expect(pagerButton(0, 'previous').disabled).toBe(true)
  expect(document.activeElement).toBe(pagerButton(0, 'next'))
  await waitFor(() => expect(region.textContent).toBe('Page 1 of 3'))
  expect(seen.filter((text) => text !== '')).toEqual([
    'Page 2 of 3',
    'Page 1 of 3',
  ])

  // a mouse press that had no focus moves nothing
  ;(document.activeElement as HTMLElement).blur()
  press(pagerButton(0, 'next'), false)
  press(pagerButton(0, 'next'), false)
  await screen.findByText('Student 41')
  expect(document.activeElement).toBe(document.body)
  cleanup()

  // a bottom press scrolls to the list top without animation (R6-S17)
  const scroll = vi.fn()
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scroll,
  })
  try {
    openAt()
    await screen.findByText('Student 01')
    press(pagerButton(1, 'next'))
    expect(scroll).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
    expect(scroll.mock.contexts[0]).toBe(listArea())
    expect(document.activeElement).toBe(pagerButton(1, 'next'))
  } finally {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  }
  cleanup()

  // the pager that had focus goes: focus goes to the search field (R6-S30)
  const gate = held()
  let first = true
  backend((params) => {
    if (params.get('page') === '1') {
      return gate.promise.then(() => json({ items: [], total: 20 }))
    }
    const total = first ? 40 : 20
    first = false
    return json({ items: people(20), total })
  })
  openAt()
  await screen.findByText('Student 01')
  press(pagerButton(0, 'next'))
  await act(async () => gate.release())
  await waitFor(() => expect(pagers()).toHaveLength(0))
  expect(document.activeElement).toBe(searchBox())
})

test('[web-teacher-students/R11-S19] Page changes and the URL', async () => {
  // a page change focuses no heading and is announced (R6-S18, S19)
  backend(searchable(people(100)))
  openAt()
  await screen.findByText('Student 01')
  press(pagerButton(0, 'next'))
  await screen.findByText('Student 21')
  expect(document.activeElement).not.toBe(heading())
  await waitFor(() => expect(statusRegion().textContent).toBe('Page 2 of 5'))
  await act(async () => {
    await i18n.changeLanguage('ru')
  })
  press(pagerButton(0, 'next'))
  await waitFor(() =>
    expect(statusRegion().textContent).toBe('Страница 3 из 5'),
  )
  await act(async () => {
    await i18n.changeLanguage('en')
  })
  await go(-2)
  await screen.findByText('Student 01')
  expect(document.activeElement).not.toBe(heading())

  // a new search drops the page (R6-S20)
  await go('/teacher/students?page=3')
  await screen.findByText('Student 41')
  type('student 1')
  enter()
  await waitFor(() =>
    expect(here()).toBe('/teacher/students?q=student+1|REPLACE'),
  )
  expect(lastRequest().get('page')).toBe('0')

  // a navigation to another path still focuses that page's h1
  const students = heading()
  await go('/profile')
  await waitFor(() => expect(document.activeElement).toBe(heading()))
  expect(heading()).not.toBe(students)
  cleanup()

  // an invalid page reads as page 1, replaced, with no error (R6-S21)
  for (const query of [
    'abc',
    '0',
    '-1',
    '1.5',
    '%2B2',
    '02',
    '%202',
    '1e2',
    '1234567',
  ]) {
    fetchMock.mockClear()
    openAt([`/teacher/students?page=${query}`])
    await screen.findByText('Student 01')
    expect(listRequests()[0].get('page')).toBe('0')
    await waitFor(() => expect(here()).toBe('/teacher/students|REPLACE'))
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
  }
})

test('[web-teacher-students/R11-S20] Failed, empty-past-the-end and broken pages', async () => {
  // a failed pager press removes rows and count, with focus on "Try again" (R6-S23)
  let failing = true
  const answer = searchable(people(45))
  backend((params) =>
    failing && params.get('page') === '1' ? failure() : answer(params),
  )
  openAt()
  await screen.findByText('Student 01')
  press(pagerButton(0, 'next'))
  await screen.findByText(en.students.loadFailed)
  expect(screen.queryByText('Student 01')).toBeNull()
  expect(count()).toBeNull()
  expect(pagers()).toHaveLength(0)
  expect(document.activeElement).toBe(retryButton())
  failing = false
  fireEvent.click(retryButton())
  await screen.findByText('Student 21')
  await waitForFocus(() => heading())
  cleanup()

  // past the end with no total: page 1 with the empty state of its view (R6-S29)
  for (const [url, text, replaced] of [
    [
      '/teacher/students?page=3&q=zzz',
      en.students.search.noMatch,
      '/teacher/students?q=zzz',
    ],
    ['/teacher/students?page=3', en.students.empty, '/teacher/students'],
  ]) {
    fetchMock.mockClear()
    backend(() => json({ items: [], total: 0 }))
    openAt([url])
    expect(await screen.findByText(text)).toBeTruthy()
    expect(here()).toBe(`${replaced}|REPLACE`)
    expect(listRequests().map((params) => params.get('page'))).toEqual([
      '2',
      '0',
    ])
    cleanup()
  }

  // a page the total says exists with no rows is the load error (R6-S31)
  for (const url of ['/teacher/students?page=2', '/teacher/students']) {
    fetchMock.mockClear()
    backend(() => json({ items: [], total: url.includes('page') ? 45 : 3 }))
    openAt([url])
    await screen.findByText(en.students.loadFailed)
    expect(retryButton()).toBeTruthy()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(screen.queryByText(en.students.empty)).toBeNull()
    expect(screen.queryByText(en.students.search.noMatch)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(count()).toBeNull()
    expect(listRequests()).toHaveLength(1)
    cleanup()
  }
})

test('[web-teacher-students/R11-S31] Homework counts under a search', async () => {
  // given a count answer with a total of 5
  backend(searchable(people(45)), {
    'GET teacher/homework/waiting': () => json({ total: 5, students: [] }),
  })
  const total = en.students.waiting.label.replace('{{number}}', '5')
  openAt()
  await screen.findByText(total)
  expect(requests('teacher/homework/waiting')).toHaveLength(1)

  // when the teacher searches with results
  type('student 1')
  enter()
  await waitFor(() => expect(names()).toHaveLength(10))

  // then a count request went with the list request and the total stays
  expect(requests('teacher/homework/waiting')).toHaveLength(2)
  expect(listRequests()).toHaveLength(2)
  expect(screen.getByText(total)).toBeTruthy()

  // and with no results there is no total or failure line
  type('zzz')
  enter()
  await screen.findByText(en.students.search.noMatch)
  expect(requests('teacher/homework/waiting')).toHaveLength(3)
  expect(screen.queryByText(total)).toBeNull()
  expect(screen.queryByText(en.students.waiting.loadFailed)).toBeNull()
})

// ---- Tab order, the pin, removal and late row answers (R11-S15, S21 to S30, S32, S33) ----

const NEW_LINK = 'https://x.test/set#token=zoe'

const zoe = (over: Record<string, unknown> = {}) =>
  student({
    id: '999',
    name: 'Zoe Young',
    email: 'zoe@example.com',
    hasPassword: false,
    ...over,
  })

const addButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: en.students.add })

const named = (label: string, name: string) => label.replace('{{name}}', name)

// A button of a row, by its accessible name.
const rowButton = (label: string, name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name: named(label, name) })

const invite = (name = 'Zoe Young') =>
  rowButton(en.students.resendInvite.aria, name)

const dictionary = (name: string) =>
  screen.getByRole<HTMLAnchorElement>('link', {
    name: named(en.students.dictionary.aria, name),
  })

// The name of the person each table row is about, follow rows left out.
const rowNames = () =>
  Array.from(document.querySelectorAll('tbody > tr'))
    .filter((row) => row.querySelector('a[href$="/vocabulary"]'))
    .map(
      (row) =>
        row.textContent?.match(
          /Student \d\d|Zoe Young|Yan Young|Bulk (?:One|Two|Three)/,
        )?.[0],
    )
    .filter((name) => name !== undefined)

const rowOf = (name: string) =>
  dictionary(name).closest('tr') as HTMLTableRowElement

const justAdded = (name: string) =>
  within(rowOf(name)).queryByText(en.students.justAdded)

const linkField = (name = 'Zoe Young') =>
  screen.getByLabelText<HTMLInputElement>(named(en.issuedLink.label, name))

const ADD = 'POST teacher/students'
const LANGUAGES = 'GET languages'
const languages = () => json([{ code: 'en', content: false }])

// Opens the add dialog with every field filled.
async function fillAdd(name = 'Zoe Young', email = 'zoe@example.com') {
  fireEvent.click(addButton())
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(dialog.getByLabelText(en.students.create.name), {
    target: { value: name },
  })
  fireEvent.change(dialog.getByLabelText(en.students.create.email), {
    target: { value: email },
  })
  await dialog.findByRole('option', { name: 'English' })
  fireEvent.change(dialog.getByLabelText(en.students.create.nativeLanguage), {
    target: { value: 'en' },
  })
  return dialog
}

async function add(name?: string, email?: string) {
  const dialog = await fillAdd(name, email)
  fireEvent.click(
    dialog.getByRole('button', { name: en.students.create.submit }),
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

async function remove(name: string) {
  fireEvent.click(rowButton(en.students.remove.actionFor, name))
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.students.remove.confirm,
    }),
  )
}

async function changeAddress(opener: HTMLElement, address: string) {
  fireEvent.click(opener)
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(dialog.getByLabelText(en.emailCorrect.field), {
    target: { value: address },
  })
  fireEvent.click(dialog.getByRole('button', { name: en.emailCorrect.save }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

const notice = (email: string) =>
  screen.getByText(
    (_, element) =>
      element?.textContent === en.mailedLink.text.replace('{{email}}', email) &&
      element.children.length === 0,
  )

const noContent = () => new Response(null, { status: 204 })

// The students the backend holds; the list pages and filters them.
function world(
  all: Student[],
  others: Record<string, Handler> = {},
  list?: (answer: ListHandler) => ListHandler,
) {
  const state = { all }
  const answer: ListHandler = (params) => searchable(state.all)(params)
  backend(list ? list(answer) : answer, {
    [LANGUAGES]: languages,
    ...others,
  })
  return state
}

// Adds Zoe on page 2 of 45: she sorts last, so the shown page does not list her. `lookups`
// answers the reads of her, one per call, the last one for the rest.
async function openWithPinnedZoe({
  lookups = [() => json(zoe())],
  others = {},
  list,
  entries = ['/teacher/students?page=2'],
  index,
  mode = 'link',
}: {
  lookups?: Handler[]
  others?: Record<string, Handler>
  list?: (answer: ListHandler) => ListHandler
  entries?: string[]
  index?: number
  mode?: 'link' | 'mail'
} = {}) {
  let reads = 0
  const state = world(
    people(45),
    {
      [ADD]: () => {
        state.all = [...state.all, zoe()]
        return json(
          mode === 'link'
            ? { id: '999', setPasswordLink: NEW_LINK }
            : { id: '999', mailedTo: 'zoe@example.com' },
          201,
        )
      },
      'GET teacher/students/999': () =>
        lookups[Math.min(reads++, lookups.length - 1)](),
      ...others,
    },
    list,
  )
  openAt(entries, index)
  await screen.findByRole('table')
  await add()
  return state
}

const lookupsSent = () => requests('teacher/students/999').length

test('[web-teacher-students/R11-S15] Tab order with the field and the pagers', async () => {
  // given 45 students on page 2, focus on "Add student"
  world(people(45))
  openAt(['/teacher/students?page=2'])
  await screen.findByText('Student 21')
  const stops = () =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        'main a[href], main input, main button:not(:disabled)',
      ),
    )
  const after = () => stops().slice(stops().indexOf(addButton()) + 1)

  // then the field, the top pager, the rows and the bottom pager come in this order
  const rows = stops().filter((stop) => stop.closest('tbody'))
  expect(rows.length).toBeGreaterThan(20)
  expect(after()).toEqual([
    searchBox(),
    pagerButton(0, 'previous'),
    pagerButton(0, 'next'),
    ...rows,
    pagerButton(1, 'previous'),
    pagerButton(1, 'next'),
  ])
  for (const stop of after()) {
    expect(stop.tabIndex).toBe(0)
  }

  // and a disabled pager button is no stop
  cleanup()
  openAt()
  await screen.findByText('Student 01')
  expect(pagerButton(0, 'previous').disabled).toBe(true)
  expect(after()[1]).toBe(pagerButton(0, 'next'))

  // and with one page there are no pager stops
  cleanup()
  world(people(3))
  openAt()
  await screen.findByText('Student 01')
  expect(after()).toEqual([
    searchBox(),
    ...stops().filter((stop) => stop.closest('tbody')),
  ])
})

test('[web-teacher-students/R11-S21] A new student who is not on the page is shown first', async () => {
  // given 45 students on page 2, with the lookup held
  const gate = held()
  await openWithPinnedZoe({
    lookups: [() => gate.promise.then(() => json(zoe()))],
  })

  // when the list answers
  await waitFor(() => expect(lookupsSent()).toBe(1))

  // then the page's rows are shown and the link box is above the list
  expect(rowNames()).toHaveLength(20)
  expect(rowNames()[0]).toBe('Student 21')
  expect(linkField().value).toBe(NEW_LINK)
  expect(linkField().closest('table')).toBeNull()

  // and when the lookup answers, her row is first and the box follows it
  await act(async () => gate.release())
  await screen.findByRole('link', {
    name: named(en.students.dictionary.aria, 'Zoe Young'),
  })
  expect(rowNames()[0]).toBe('Zoe Young')
  expect(rowNames()).toHaveLength(21)
  expect(justAdded('Zoe Young')).toBeTruthy()
  expect(linkField().closest('tr')!.previousElementSibling).toBe(
    rowOf('Zoe Young'),
  )
  expect(lookupsSent()).toBe(1)
  expect(here()).toBe('/teacher/students?page=2|POP')
  expect(searchBox().value).toBe('')
  expect(count()).toBe('46')
})

test('[web-teacher-students/R11-S22] A bulk add looks up only the missing students', async () => {
  // given a page of 20; the reload will list only the second of three new students
  const made = (id: string, name: string) =>
    student({ id, name, hasPassword: false })
  const state = world(people(25), {
    'POST teacher/students/bulk': () => {
      state.all = [
        ...state.all.slice(0, 19),
        made('902', 'Bulk Two'),
        ...state.all.slice(19),
      ]
      return json({
        results: ['901', '902', '903'].map((id, index) => ({
          index,
          status: 'created',
          id,
        })),
      })
    },
    'GET teacher/students/901': () => json(made('901', 'Bulk One')),
    'GET teacher/students/903': () => json(made('903', 'Bulk Three')),
  })
  openAt()
  await screen.findByText('Student 01')

  // when the three are added and the list and the lookups answer
  fireEvent.click(screen.getByRole('button', { name: en.students.bulk.open }))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(
    dialog.getByRole('textbox', { name: en.students.bulk.lines }),
    {
      target: {
        value: 'Bulk One, o@x.test\nBulk Two, t@x.test\nBulk Three, r@x.test',
      },
    },
  )
  await dialog.findByRole('option', { name: 'English' })
  fireEvent.change(dialog.getByLabelText(en.students.create.nativeLanguage), {
    target: { value: 'en' },
  })
  fireEvent.click(dialog.getByRole('button', { name: en.students.bulk.submit }))
  await waitFor(() => expect(rowNames()).toContain('Bulk Three'))

  // then two lookups, and the three first in paste order, each "Just added"
  expect(requests('teacher/students/901')).toHaveLength(1)
  expect(requests('teacher/students/902')).toHaveLength(0)
  expect(requests('teacher/students/903')).toHaveLength(1)
  expect(rowNames().slice(0, 4)).toEqual([
    'Bulk One',
    'Bulk Two',
    'Bulk Three',
    'Student 01',
  ])
  for (const name of ['Bulk One', 'Bulk Two', 'Bulk Three']) {
    expect(justAdded(name)).toBeTruthy()
  }
  expect(rowNames()).toHaveLength(22)
  expect(count()).toBe('26')
})

test('[web-teacher-students/R11-S23] The lookups are repeated while the pin lasts', async () => {
  // given a looked-up pinned row, with the next lookup held
  const gate = held()
  const last = held()
  const state = await openWithPinnedZoe({
    lookups: [
      () => json(zoe()),
      () => gate.promise.then(() => json(zoe({ email: 'later@example.com' }))),
      () => last.promise.then(() => json(zoe())),
    ],
    others: { 'POST teacher/students/999/reset-link': LINK },
  })
  await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
  const button = invite()
  button.focus()

  // when she is sent a new link and the list reloads without her
  fireEvent.click(button)
  await waitFor(() => expect(lookupsSent()).toBe(2))

  // then her row stays first meanwhile, with focus on the pressed button
  expect(rowNames()[0]).toBe('Zoe Young')
  expect(invite()).toBe(button)
  expect(document.activeElement).toBe(button)
  expect(rowOf('Zoe Young').textContent).toContain('zoe@example.com')

  // and the new answer replaces her data
  await act(async () => gate.release())
  await waitFor(() =>
    expect(rowOf('Zoe Young').textContent).toContain('later@example.com'),
  )

  // and a reload that lists her sends no lookup
  const listedZoe = zoe({ email: 'listed@example.com' })
  state.all = [...people(20), listedZoe, ...people(45).slice(20)]
  const lists = listRequests().length
  await waitFor(() => expect(invite().disabled).toBe(false))
  fireEvent.click(invite())
  await waitFor(() => expect(listRequests()).toHaveLength(lists + 1))
  await pause(50)
  expect(lookupsSent()).toBe(2)
  expect(rowNames()[0]).toBe('Zoe Young')

  // and a row the list had stays too while its lookup runs, once the list drops her
  state.all = [...people(45), listedZoe]
  await waitFor(() => expect(invite().disabled).toBe(false))
  invite().focus()
  fireEvent.click(invite())
  await waitFor(() => expect(lookupsSent()).toBe(3))
  expect(rowNames()[0]).toBe('Zoe Young')
  expect(rowOf('Zoe Young').textContent).toContain('listed@example.com')
  expect(document.activeElement).toBe(invite())
  await act(async () => last.release())
})

test.each([
  ['a server error', failure, 'link'],
  ['a 404', () => problem(404, 'NOT_FOUND'), 'link'],
  ['a malformed body', () => json({ id: '999' }), 'link'],
  ['a server error, the notice', failure, 'mail'],
] as const)(
  '[web-teacher-students/R11-S24] A failed lookup only leaves out its own student (%s)',
  async (_name, answer, mode) => {
    // given a single add whose lookup fails
    await openWithPinnedZoe({ lookups: [answer], mode })
    await waitFor(() => expect(lookupsSent()).toBe(1))
    await pause(50)

    // then the list is shown with no alert and no row of hers, the box above the list
    expect(rowNames()).toHaveLength(20)
    expect(rowNames()).not.toContain('Zoe Young')
    expect(screen.queryByRole('alert')).toBeNull()
    const shown = mode === 'link' ? linkField() : notice('zoe@example.com')
    expect(shown.closest('table')).toBeNull()
    expect(screen.queryByText(en.students.justAdded)).toBeNull()
  },
)

test('[web-teacher-students/R11-S24] A failed lookup only leaves out its own student (bulk, repeat, 401)', async () => {
  // a bulk add of two missing students, one of whose lookups fails
  const made = (id: string, name: string) => student({ id, name })
  world(people(20), {
    'POST teacher/students/bulk': () =>
      json({
        results: ['901', '902'].map((id, index) => ({
          index,
          status: 'created',
          id,
        })),
      }),
    'GET teacher/students/901': failure,
    'GET teacher/students/902': () => json(made('902', 'Bulk Two')),
  })
  openAt()
  await screen.findByText('Student 01')
  fireEvent.click(screen.getByRole('button', { name: en.students.bulk.open }))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.change(
    dialog.getByRole('textbox', { name: en.students.bulk.lines }),
    { target: { value: 'Bulk One, o@x.test\nBulk Two, t@x.test' } },
  )
  await dialog.findByRole('option', { name: 'English' })
  fireEvent.change(dialog.getByLabelText(en.students.create.nativeLanguage), {
    target: { value: 'en' },
  })
  fireEvent.click(dialog.getByRole('button', { name: en.students.bulk.submit }))
  await waitFor(() => expect(rowNames()[0]).toBe('Bulk Two'))
  expect(rowNames()).toHaveLength(21)
  expect(justAdded('Bulk Two')).toBeTruthy()
  cleanup()
  fetchMock.mockClear()

  // a repeated lookup fails while the row that goes holds the focus
  await openWithPinnedZoe({
    lookups: [() => json(zoe()), failure],
    others: { 'POST teacher/students/999/reset-link': LINK },
  })
  await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
  invite().focus()
  fireEvent.click(invite())
  await waitFor(() => expect(rowNames()).not.toContain('Zoe Young'))
  await waitForFocus(() => addButton())
  cleanup()
  fetchMock.mockClear()

  // a lookup that answers 401 ends the session
  await openWithPinnedZoe({
    lookups: [() => problem(401, 'UNAUTHENTICATED')],
  })
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test.each([
  'a search',
  'a pager press',
  'Back',
  'Forward',
  'the rail link',
] as const)(
  '[web-teacher-students/R11-S25] A search or a page change ends the pin (%s)',
  async (how) => {
    // given a pinned student, shown, and a second run below with the lookup held
    for (const heldLookup of [false, true]) {
      const gate = held()
      await openWithPinnedZoe({
        lookups: [
          heldLookup
            ? () => gate.promise.then(() => json(zoe()))
            : () => json(zoe()),
        ],
        entries:
          how === 'Back'
            ? ['/teacher/students', '/teacher/students?page=2']
            : how === 'Forward'
              ? ['/teacher/students?page=2', '/teacher/students']
              : ['/teacher/students?page=2'],
        index: how === 'Back' ? 1 : 0,
      })
      await waitFor(() => expect(lookupsSent()).toBe(1))
      if (!heldLookup) {
        await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
      }

      // when the view changes
      if (how === 'a search') {
        type('student 1')
        enter()
      } else if (how === 'a pager press') {
        press(pagerButton(0, 'previous'))
      } else if (how === 'Back') {
        await go(-1)
      } else if (how === 'Forward') {
        await go(1)
      } else {
        fireEvent.click(screen.getByRole('link', { name: en.rail.students }))
      }
      await waitFor(() => expect(rowNames()[0]).not.toBe('Student 21'))
      await waitFor(() => expect(rowNames()).not.toContain('Zoe Young'))
      await act(async () => gate.release())
      await pause(20)

      // then nobody is pinned, also back in the earlier view
      expect(rowNames()).not.toContain('Zoe Young')
      expect(screen.queryByText(en.students.justAdded)).toBeNull()
      await go('/teacher/students?page=2')
      await screen.findByText('Student 21')
      expect(rowNames()).not.toContain('Zoe Young')
      expect(screen.queryByText(en.students.justAdded)).toBeNull()
      expect(lookupsSent()).toBe(1)
      cleanup()
      fetchMock.mockClear()
    }
  },
)

test('[web-teacher-students/R11-S25] A search or a page change ends the pin (a view that lists the student)', async () => {
  // given a pinned student
  await openWithPinnedZoe()
  await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))

  // when a search lists her too
  type('zoe')
  enter()
  await waitFor(() => expect(lastRequest().get('q')).toBe('zoe'))
  await waitFor(() => expect(rowNames()).toEqual(['Zoe Young']))

  // then she stands in its order with no "Just added"
  expect(justAdded('Zoe Young')).toBeNull()
})

test('[web-teacher-students/R11-S26] Removing the only row of the last page', async () => {
  for (const run of ['plain', 'pinned', 'failed reload'] as const) {
    // given 21 students on page 2, the reload answering no items with `total` 20
    const gate = held()
    const past = held()
    let removed = false
    let failing = true
    const state = world(
      people(21),
      {
        [ADD]: () =>
          json({ id: '999', setPasswordLink: 'https://x.test/s#t=1' }, 201),
        'GET teacher/students/999': () => json(zoe()),
        'DELETE teacher/students/120': () => {
          removed = true
          state.all = state.all.slice(0, 20)
          return noContent()
        },
      },
      (answer) => (params) => {
        if (!removed) return answer(params)
        if (run === 'failed reload' && failing) return failure()
        const wait = params.get('page') === '1' ? past : gate
        return wait.promise.then(() => answer(params))
      },
    )
    openAt(['/teacher/students?page=2'])
    await screen.findByText('Student 21')
    if (run === 'pinned') {
      await add()
      await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
    }
    let emptyShown = false
    const observer = new MutationObserver(() => {
      if (document.body.textContent?.includes(en.students.empty)) {
        emptyShown = true
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })

    // when the removal is confirmed
    await remove('Student 21')
    if (run === 'pinned') {
      // the neighbour that takes the focus is the pinned row
      await waitForFocus(() =>
        rowButton(en.students.remove.actionFor, 'Zoe Young'),
      )
    }

    if (run === 'failed reload') {
      // then the load error alone
      await screen.findByText(en.students.loadFailed)
      expect(retryButton()).toBeTruthy()
      expect(screen.queryByText(en.ui.loading)).toBeNull()
      // when the retry is answered past the end, then page 1 with the focus on the h1
      failing = false
      retryButton().focus()
      fireEvent.click(retryButton())
      await act(async () => past.release())
      // the button leaves while page 1 is still asked for
      await waitFor(() =>
        expect(screen.queryByText(en.students.loadFailed)).toBeNull(),
      )
      await act(async () => gate.release())
      await screen.findByText('Student 01')
      expect(here()).toBe('/teacher/students|REPLACE')
      expect(document.activeElement).toBe(heading())
    } else {
      // then "Loading…" while the last page is still asked for
      await waitFor(() => expect(rowNames()).not.toContain('Student 21'))
      if (run === 'plain') {
        expect(screen.getByText(en.ui.loading)).toBeTruthy()
      }
      await act(async () => past.release())
      // then the bare path, page 1, the message and the focus
      await waitFor(() => expect(here()).toBe('/teacher/students|REPLACE'))
      if (run === 'plain') {
        expect(screen.getByText(en.ui.loading)).toBeTruthy()
      }
      // also in the pinned run, whose focused row left with the table
      expect(document.activeElement).toBe(addButton())
      await act(async () => gate.release())
      await screen.findByText('Student 01')
      expect(lastRequest().get('page')).toBe('0')
      expect(
        screen.getByText(named(en.students.remove.done, 'Student 21')),
      ).toBeTruthy()
      if (run === 'pinned') {
        await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
        expect(justAdded('Zoe Young')).toBeTruthy()
      } else {
        expect(document.activeElement).toBe(addButton())
      }
    }
    observer.disconnect()
    expect(emptyShown).toBe(false)
    cleanup()
    fetchMock.mockClear()
  }
})

test.each([204, 404])(
  '[web-teacher-students/R11-S27] The count after a removal (%s)',
  async (status) => {
    const gone = () =>
      status === 204 ? noContent() : problem(404, 'NOT_FOUND')
    const message = (name: string) =>
      status === 204
        ? named(en.students.remove.done, name)
        : en.students.remove.alreadyRemoved
    for (const run of ['only match', 'pinned', 'failed reload'] as const) {
      // given the reload after the removal held, or failing
      const gate = held()
      let removed = false
      const answerDelete = (id: string) => () => {
        removed = true
        state.all = state.all.filter((item) => item.id !== id)
        return gone()
      }
      const state = world(
        people(45),
        {
          [ADD]: () => {
            state.all = [...state.all, zoe()]
            return json({ id: '999', setPasswordLink: NEW_LINK }, 201)
          },
          'GET teacher/students/999': () => json(zoe()),
          'DELETE teacher/students/999': answerDelete('999'),
          'DELETE teacher/students/106': answerDelete('106'),
        },
        (answer) => (params) => {
          if (!removed) return answer(params)
          if (run === 'failed reload') return failure()
          return gate.promise.then(() => answer(params))
        },
      )
      const name = run === 'pinned' ? 'Zoe Young' : 'Student 07'
      openAt([
        run === 'pinned'
          ? '/teacher/students?page=2'
          : '/teacher/students?q=student+07',
      ])
      await screen.findByRole('table')
      if (run === 'pinned') {
        await add()
        await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
        expect(count()).toBe('46')
      } else {
        expect(count()).toBe('1')
      }

      // when the student is removed
      await remove(name)

      if (run === 'failed reload') {
        await screen.findByText(en.students.loadFailed)
        expect(retryButton()).toBeTruthy()
        expect(screen.queryByText(en.ui.loading)).toBeNull()
        expect(screen.queryByText(en.students.search.noMatch)).toBeNull()
        expect(screen.queryByText(en.students.empty)).toBeNull()
      } else {
        // then before the reload: one less only for a listed row
        await waitFor(() => expect(rowNames()).not.toContain(name))
        expect(count()).toBe(run === 'pinned' ? '46' : '0')
        if (run === 'only match') {
          expect(screen.getByText(message(name))).toBeTruthy()
          expect(screen.getByText(en.students.search.noMatch)).toBeTruthy()
          expect(document.activeElement).toBe(addButton())
        }
        await act(async () => gate.release())
        await waitFor(() => expect(count()).toBe(run === 'pinned' ? '45' : '0'))
      }
      cleanup()
      fetchMock.mockClear()
    }
  },
)

test.each([
  ['a row alert', 500, 'box', 'search'],
  ['a row alert', 500, 'notice', 'Next'],
  ['an alert above the list', 404, 'box', 'Next'],
  ['an alert above the list', 404, 'notice', 'search'],
  ['a removal message', 0, 'box', 'search'],
  ['a removal message', 0, 'notice', 'Next'],
] as const)(
  '[web-teacher-students/R11-S28] A search or page change drops messages, not the box (%s, %s, %s, %s)',
  async (kind, status, shape, how) => {
    // given the box or notice of Student 02 and the message
    world(people(45), {
      'POST teacher/students/101/reset-link': () =>
        shape === 'box'
          ? LINK()
          : json({ mailedTo: 'student2@example.com' }, 202),
      'POST teacher/students/100/reset-link': () =>
        problem(status, status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR'),
      'DELETE teacher/students/102': noContent,
    })
    openAt()
    await screen.findByText('Student 01')
    const shown = () =>
      shape === 'box' ? linkField('Student 02') : notice('student2@example.com')
    fireEvent.click(resetLink('Student 02'))
    await waitFor(() => expect(shown()).toBeTruthy())
    await waitFor(() => expect(resetLink('Student 01').disabled).toBe(false))
    if (kind === 'a removal message') {
      await remove('Student 03')
    } else {
      fireEvent.click(resetLink('Student 01'))
    }
    const message = () =>
      kind === 'a removal message'
        ? screen.queryByText(named(en.students.remove.done, 'Student 03'))
        : screen.queryByRole('alert')
    await waitFor(() => expect(message()).toBeTruthy())
    await waitFor(() => expect(resetLink('Student 01').disabled).toBe(false))

    // when the view no longer lists the student
    if (how === 'search') {
      type('student 4')
      enter()
    } else {
      press(pagerButton(0, 'next'))
    }
    await waitFor(() => expect(rowNames()).not.toContain('Student 02'))

    // then the message is gone and the box or notice stands above the list
    expect(message()).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    await waitFor(() => expect(shown().closest('table')).toBeNull())

    // and when the student is listed again it is back after their row
    await go('/teacher/students')
    await screen.findByText('Student 01')
    await waitFor(() =>
      expect(
        shown().closest('tr')!.previousElementSibling!.textContent,
      ).toContain('Student 02'),
    )
    expect(message()).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  },
)

test('[web-teacher-students/R11-S29] A pinned row over a search without a match', async () => {
  // given a search with no match
  const gate = held()
  let removed = false
  const state = world(
    people(5),
    {
      [ADD]: () => {
        state.all = [...state.all, zoe()]
        return json({ id: '999', setPasswordLink: NEW_LINK }, 201)
      },
      'GET teacher/students/999': () => json(zoe()),
      'DELETE teacher/students/999': () => {
        removed = true
        return noContent()
      },
    },
    (answer) => (params) =>
      removed ? gate.promise.then(() => answer(params)) : answer(params),
  )
  openAt(['/teacher/students?q=zzz'])
  await screen.findByText(en.students.search.noMatch)

  // when a student is added and the lookup answers
  await add()
  await waitFor(() => expect(rowNames()).toEqual(['Zoe Young']))

  // then her row, no no-match text, and the count stays 0
  expect(justAdded('Zoe Young')).toBeTruthy()
  expect(screen.queryByText(en.students.search.noMatch)).toBeNull()
  expect(
    screen.queryByRole('button', { name: en.students.search.clear }),
  ).toBeNull()
  expect(count()).toBe('0')

  // and after removing her, with the next list answer held, the no-match state is back
  await remove('Zoe Young')
  await waitFor(() => expect(rowNames()).toEqual([]))
  expect(count()).toBe('0')
  expect(screen.getByText(en.students.search.noMatch)).toBeTruthy()
  expect(
    screen.getByRole('button', { name: en.students.search.clear }),
  ).toBeTruthy()
  expect(document.activeElement).toBe(addButton())
  await act(async () => gate.release())
})

test.each(['rows', 'a failure'])(
  '[web-teacher-students/R11-S6] Back that answers with %s takes the focused "Clear search" to the field',
  async (outcome) => {
    // given Back from a search with no match, held, the focus on "Clear search"
    const gate = held()
    const answer = searchable(people(5))
    backend((params) =>
      params.get('q')
        ? answer(params)
        : gate.promise.then(() =>
            outcome === 'rows' ? answer(params) : failure(),
          ),
    )
    openAt(['/teacher/students', '/teacher/students?q=zzz'])
    const clear = await screen.findByRole('button', {
      name: en.students.search.clear,
    })
    await go(-1)
    clear.focus()
    expect(document.activeElement).toBe(clear)

    // when
    await act(async () => gate.release())

    // then
    await screen.findByText(
      outcome === 'rows' ? 'Student 01' : en.students.loadFailed,
    )
    expect(clear.isConnected).toBe(false)
    await waitForFocus(searchBox)
  },
)

test('[web-teacher-students/R11-S6] A "Clear search" that leaves without the focus moves nothing', async () => {
  // given Back from a search with no match, held, the focus on "Add student"
  const gate = held()
  const answer = searchable(people(5))
  backend((params) =>
    params.get('q') ? answer(params) : gate.promise.then(() => answer(params)),
  )
  openAt(['/teacher/students', '/teacher/students?q=zzz'])
  await screen.findByText(en.students.search.noMatch)
  await go(-1)
  addButton().focus()

  // when
  await act(async () => gate.release())

  // then
  await screen.findByText('Student 01')
  expect(document.activeElement).toBe(addButton())
})

test.each(['rows', 'a failure'])(
  '[web-teacher-students/R11-S6] A re-read that ends in %s takes the focused "Clear search" to the field',
  async (outcome) => {
    // given a search with no match, a student added, and what the re-read brings still held
    const gate = held()
    let added = false
    const state = world(
      people(5),
      {
        [ADD]: () => {
          added = true
          state.all = [...state.all, zoe()]
          return json({ id: '999', setPasswordLink: NEW_LINK }, 201)
        },
        'GET teacher/students/999': () => gate.promise.then(() => json(zoe())),
      },
      (answer) => (params) =>
        added && outcome === 'a failure'
          ? gate.promise.then(failure)
          : answer(params),
    )
    openAt(['/teacher/students?q=zzz'])
    await screen.findByText(en.students.search.noMatch)
    await add()
    const clear = screen.getByRole('button', {
      name: en.students.search.clear,
    })
    clear.focus()
    expect(document.activeElement).toBe(clear)

    // when
    await act(async () => gate.release())

    // then
    if (outcome === 'rows') {
      await waitFor(() => expect(rowNames()).toEqual(['Zoe Young']))
    } else {
      await screen.findByText(en.students.loadFailed)
    }
    expect(clear.isConnected).toBe(false)
    await waitForFocus(searchBox)
  },
)

test.each(['rows', 'a failure'])(
  '[web-teacher-students/R11-S20] Back that answers with %s: a focused "Try again" goes to the field',
  async (outcome) => {
    // given a failed Next with the focus on "Try again"
    const gate = held()
    const answer = searchable(people(45))
    let back = false
    let shrunk = false
    backend((params) => {
      if (shrunk) {
        return params.get('page') === '0'
          ? searchable(people(5))(params)
          : json({ items: [], total: 5 })
      }
      if (params.get('page') === '1') return failure()
      return back
        ? gate.promise.then(() =>
            outcome === 'rows' ? answer(params) : failure(),
          )
        : answer(params)
    })
    openAt()
    await screen.findByText('Student 01')
    press(pagerButton(0, 'next'))
    await screen.findByText(en.students.loadFailed)
    await waitForFocus(retryButton)
    const retry = retryButton()

    // when Back is pressed and its answer is held
    back = true
    await go(-1)

    // then the button is gone and the field has the focus, also after the answer
    expect(retry.isConnected).toBe(false)
    await waitForFocus(searchBox)
    await act(async () => gate.release())
    await screen.findByText(
      outcome === 'rows' ? 'Student 01' : en.students.loadFailed,
    )
    expect(document.activeElement).toBe(searchBox())

    // and a pager that is gone later does not hand the focus to the old "Try again"
    if (outcome === 'rows') {
      shrunk = true
      press(pagerButton(0, 'next'))
      await waitFor(() => expect(rowNames()).toHaveLength(5))
      expect(pagers()).toHaveLength(0)
      expect(document.activeElement).toBe(searchBox())
    }
  },
)

test('[web-teacher-students/R11-S20] A "Try again" that leaves without the focus moves nothing', async () => {
  // given a failed Next with the focus on "Add student"
  const gate = held()
  const answer = searchable(people(45))
  let back = false
  backend((params) => {
    if (params.get('page') === '1') return failure()
    return back ? gate.promise.then(() => answer(params)) : answer(params)
  })
  openAt()
  await screen.findByText('Student 01')
  press(pagerButton(0, 'next'))
  await screen.findByText(en.students.loadFailed)
  await waitForFocus(retryButton)
  addButton().focus()

  // when
  back = true
  await go(-1)
  await act(async () => gate.release())

  // then
  await screen.findByText('Student 01')
  expect(document.activeElement).toBe(addButton())
})

test('[web-teacher-students/R11-S20] A "Try again" that leaves as its row button takes the focus back keeps it there', async () => {
  // given a failed refresh that keeps the rows, then a second link request held
  const gate = held()
  let failing = false
  let holding = false
  world(
    people(3),
    {
      'POST teacher/students/100/reset-link': () =>
        holding ? gate.promise.then(LINK) : LINK(),
    },
    (answer) => (params) => (failing ? failure() : answer(params)),
  )
  openAt()
  await screen.findByText('Student 01')
  failing = true
  fireEvent.click(resetLink('Student 01'))
  await screen.findByText(en.students.loadFailed)
  await waitFor(() => expect(resetLink('Student 01').disabled).toBe(false))
  holding = true
  failing = false
  fireEvent.click(resetLink('Student 01'))
  const retry = retryButton()
  retry.focus()
  expect(document.activeElement).toBe(retry)

  // when the answer and the start of the re-read render together
  await act(async () => gate.release())

  // then
  await waitFor(() => expect(retry.isConnected).toBe(false))
  await pause(20)
  expect(document.activeElement).toBe(resetLink('Student 01'))
})

test('[web-teacher-students/R3-S20] A re-read that drops another row with the focus hands it to "Add student"', async () => {
  // given a link request of one student, the list read after it held
  const gate = held()
  let linked = false
  const state = world(
    people(3),
    {
      'POST teacher/students/100/reset-link': () => {
        linked = true
        return LINK()
      },
    },
    (answer) => (params) =>
      linked ? gate.promise.then(() => answer(params)) : answer(params),
  )
  openAt()
  await screen.findByText('Student 01')
  resetLink('Student 01').focus()
  fireEvent.click(resetLink('Student 01'))
  await waitFor(() => expect(linkField('Student 01')).toBeTruthy())
  // and the focus on a control of another row
  const other = dictionary('Student 02')
  other.focus()
  expect(document.activeElement).toBe(other)

  // when the list no longer has that student
  state.all = state.all.filter((item) => item.id !== '101')
  await act(async () => gate.release())

  // then
  await waitFor(() => expect(other.isConnected).toBe(false))
  await waitForFocus(addButton)
})

test('[web-teacher-students/R11-S30] A corrected address and a pinned or searched row', async () => {
  // a pinned student outside the page, with the notice: the new address shows at once
  const gate = held()
  let saved = false
  await openWithPinnedZoe({
    mode: 'mail',
    others: {
      'POST teacher/students/999/email': () => {
        saved = true
        return json({ mailedTo: 'new@example.com' }, 202)
      },
    },
    list: (answer) => (params) =>
      saved ? gate.promise.then(() => answer(params)) : answer(params),
  })
  await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
  await changeAddress(
    screen.getByRole('button', { name: en.emailCorrect.open }),
    'new@example.com',
  )
  await waitFor(() =>
    expect(rowOf('Zoe Young').textContent).toContain('new@example.com'),
  )
  await act(async () => gate.release())
  cleanup()
  fetchMock.mockClear()

  // a student found by the old address: the reload no longer lists her
  const state = world([zoe({ email: 'old@example.com' })], {
    'POST teacher/students/999/email': () => {
      state.all = [zoe({ email: 'new@example.com' })]
      return json({ mailedTo: 'new@example.com' }, 202)
    },
  })
  openAt(['/teacher/students?q=old@'])
  await screen.findByRole('table')
  await changeAddress(
    rowButton(en.students.changeEmail.aria, 'Zoe Young'),
    'new@example.com',
  )
  await screen.findByText(en.students.search.noMatch)
  expect(notice('new@example.com').closest('table')).toBeNull()
  await waitForFocus(() =>
    screen.getByRole('button', { name: en.emailCorrect.open }),
  )
})

test.each([
  'removed',
  'a new address, before the next lookup',
  'a new address, after the next lookup',
  'a newer reload',
  'a newer add',
] as const)(
  '[web-teacher-students/R11-S32] Only the newest lookup of a still-pinned student counts (%s)',
  async (how) => {
    // given a looked-up pinned row with a repeated lookup held
    const old = held()
    const next = held()
    let saved = false
    const state = await openWithPinnedZoe({
      lookups: [
        () => json(zoe()),
        () => old.promise.then(() => json(zoe({ email: 'stale@example.com' }))),
        () => json(zoe({ email: 'new@example.com' })),
      ],
      others: {
        'POST teacher/students/999/reset-link': LINK,
        'POST teacher/students/999/email': () => {
          saved = true
          return json({ mailedTo: 'new@example.com' }, 202)
        },
        'DELETE teacher/students/999': () => {
          state.all = state.all.filter((item) => item.id !== '999')
          return noContent()
        },
      },
      list: (answer) => (params) =>
        saved && how === 'a new address, before the next lookup'
          ? next.promise.then(() => answer(params))
          : answer(params),
    })
    await waitFor(() => expect(rowNames()[0]).toBe('Zoe Young'))
    fireEvent.click(invite())
    await waitFor(() => expect(lookupsSent()).toBe(2))
    await waitFor(() => expect(invite().disabled).toBe(false))

    // when something newer happens and then the old lookup answers
    if (how === 'removed') {
      await remove('Zoe Young')
      await waitFor(() => expect(rowNames()).not.toContain('Zoe Young'))
    } else if (how.startsWith('a new address')) {
      await changeAddress(
        rowButton(en.students.changeEmail.aria, 'Zoe Young'),
        'new@example.com',
      )
      if (how === 'a new address, after the next lookup') {
        await waitFor(() => expect(lookupsSent()).toBe(3))
      }
    } else if (how === 'a newer reload') {
      fireEvent.click(invite())
      await waitFor(() => expect(lookupsSent()).toBe(3))
    } else {
      state.all = people(45)
      fetchMock.mockImplementation(
        ((previous) => (url: string, init?: RequestInit) =>
          url === '/api/teacher/students' && init?.method === 'POST'
            ? Promise.resolve(
                json(
                  { id: '998', setPasswordLink: 'https://x.test/s#t=2' },
                  201,
                ),
              )
            : url === '/api/teacher/students/998'
              ? Promise.resolve(json(zoe({ id: '998', name: 'Yan Young' })))
              : previous(url, init))(fetchMock.getMockImplementation()!),
      )
      await add('Yan Young', 'yan@example.com')
      await waitFor(() => expect(rowNames()[0]).toBe('Yan Young'))
    }
    if (how === 'a newer reload' || how.startsWith('a new address')) {
      await waitFor(() =>
        expect(rowOf('Zoe Young').textContent).toContain('new@example.com'),
      )
    }
    await act(async () => old.release())
    await pause(20)

    // then the late answer changes nothing
    if (how === 'removed' || how === 'a newer add') {
      expect(rowNames()).not.toContain('Zoe Young')
    } else {
      expect(rowOf('Zoe Young').textContent).toContain('new@example.com')
      expect(rowOf('Zoe Young').textContent).not.toContain('stale@')
    }
    await act(async () => next.release())
  },
)

// A browser takes the focus off a button that becomes disabled; jsdom leaves it there.
function dropFocus(button: HTMLButtonElement) {
  button.disabled = false
  button.blur()
  button.disabled = true
}

type LateRun =
  | 'a search without the student'
  | 'a search with the student'
  | 'a search with the student, focus on body'
  | 'Next'
  | 'Back, focus on body'
  | 'Back, focus on a row control'
  | 'Back, focus on "Change email"'

test.each(
  (
    [
      'a search without the student',
      'a search with the student',
      'a search with the student, focus on body',
      'Next',
      'Back, focus on body',
      'Back, focus on a row control',
      'Back, focus on "Change email"',
    ] as const
  ).flatMap((how) => [500, 404].map((status) => [how, status] as const)),
)(
  '[web-teacher-students/R11-S33] A row action that fails after the view changed is silent (%s, %s)',
  async (how: LateRun, status) => {
    // given the link press of Student 21 on page 2, held
    const answer = held()
    const rows = held()
    let holdRows = false
    // Student 22 is invited, so their row has "Change email".
    const all = people(45)
    if (how === 'Back, focus on "Change email"') {
      all[21] = student({ ...all[21], hasPassword: false })
    }
    world(
      all,
      {
        'POST teacher/students/120/reset-link': () =>
          answer.promise.then(() =>
            problem(status, status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR'),
          ),
      },
      (list) => (params) =>
        holdRows ? rows.promise.then(() => list(params)) : list(params),
    )
    openAt(['/teacher/students', '/teacher/students?page=2'])
    await screen.findByText('Student 21')
    const button = resetLink('Student 21')
    button.focus()
    fireEvent.click(button)

    // when the view changes and then the request fails
    if (how === 'a search without the student') {
      searchBox().focus()
      type('student 0')
      enter()
    } else if (how === 'a search with the student') {
      searchBox().focus()
      type('student 2')
      enter()
    } else if (how === 'a search with the student, focus on body') {
      dropFocus(button)
      type('student 2')
      enter()
    } else if (how === 'Next') {
      press(pagerButton(0, 'next'))
    } else {
      holdRows = how !== 'Back, focus on body'
      if (how === 'Back, focus on a row control') {
        dictionary('Student 22').focus()
      } else {
        dropFocus(button)
      }
      await go(-1)
    }
    const control = document.activeElement as HTMLElement
    const lists = listRequests().length
    await act(async () => answer.release())
    await waitFor(() => expect(listRequests()).toHaveLength(lists + 1))
    await pause(20)

    // then no alert, the list is read again, and the focus is on a named control
    expect(screen.queryByRole('alert')).toBeNull()
    if (
      how === 'Back, focus on a row control' ||
      how === 'Back, focus on "Change email"'
    ) {
      if (how === 'Back, focus on a row control') {
        expect(document.activeElement).toBe(control)
      } else {
        // the old rows are still shown and their buttons enabled again
        const change = rowButton(en.students.changeEmail.aria, 'Student 22')
        change.focus()
        expect(document.activeElement).toBe(change)
      }
      holdRows = false
      await act(async () => rows.release())
      await screen.findByText('Student 01')
      await waitForFocus(() => searchBox())
    } else if (how.endsWith('focus on body')) {
      expect(document.activeElement).toBe(searchBox())
    } else {
      expect(document.activeElement).toBe(control)
      expect(control).not.toBe(document.body)
    }

    // and a later view that lists the student shows no alert and takes no focus
    await go('/teacher/students?page=2')
    await screen.findByText('Student 21')
    await pause(20)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).not.toBe(resetLink('Student 21'))
  },
)

test.each(['add', 'Change email'] as const)(
  '[web-teacher-students/R11-S33] A row action that fails after the view changed is silent (in the %s dialog)',
  async (which) => {
    // given the dialog open on page 2, where Student 21 is invited
    const all = people(45)
    all[20] = student({ ...all[20], hasPassword: false })
    world(all, {
      [ADD]: failure,
      'POST teacher/students/120/email': failure,
    })
    openAt(['/teacher/students', '/teacher/students?page=2'])
    await screen.findByText('Student 21')
    let submit: () => void
    if (which === 'add') {
      const form = await fillAdd()
      submit = () =>
        fireEvent.click(
          form.getByRole('button', { name: en.students.create.submit }),
        )
    } else {
      fireEvent.click(rowButton(en.students.changeEmail.aria, 'Student 21'))
      const form = within(await screen.findByRole('dialog'))
      fireEvent.change(form.getByLabelText(en.emailCorrect.field), {
        target: { value: 'other@example.com' },
      })
      submit = () =>
        fireEvent.click(
          form.getByRole('button', { name: en.emailCorrect.save }),
        )
    }

    // when the teacher goes Back and then the submit fails
    await go(-1)
    await screen.findByText('Student 01')
    submit()

    // then the failure is in the dialog, which stays, and nowhere on the page
    const dialog = screen.getByRole('dialog')
    const alert = await within(dialog).findByRole('alert')
    expect(screen.getAllByRole('alert')).toEqual([alert])
  },
)

test('[web-teacher-students/R11-S33] A row action that fails after the view changed is silent (a late success, Send again, 401)', async () => {
  // a success that answers late still shows its box, above the list
  let gate = held()
  let reply: () => Response = LINK
  world(people(45), {
    'POST teacher/students/100/reset-link': () => gate.promise.then(reply),
  })
  openAt()
  await screen.findByText('Student 01')
  resetLink('Student 01').focus()
  fireEvent.click(resetLink('Student 01'))
  dropFocus(document.activeElement as HTMLButtonElement)
  press(pagerButton(0, 'next'), false)
  await screen.findByText('Student 21')
  await act(async () => gate.release())
  await waitFor(() => expect(linkField('Student 01')).toBeTruthy())
  expect(linkField('Student 01').closest('table')).toBeNull()
  expect(document.activeElement).toBe(searchBox())
  press(pagerButton(0, 'previous'))
  await screen.findByText('Student 01')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(document.activeElement).not.toBe(resetLink('Student 01'))
  cleanup()
  fetchMock.mockClear()

  // a failed "Send again" stays in its notice
  gate = held()
  gate.release()
  reply = () => json({ mailedTo: 'student1@example.com' }, 202)
  openAt()
  await screen.findByText('Student 01')
  fireEvent.click(resetLink('Student 01'))
  await screen.findByRole('button', { name: en.mailedLink.sendAgain })
  await waitFor(() => expect(resetLink('Student 01').disabled).toBe(false))
  gate = held()
  reply = failure
  fireEvent.click(screen.getByRole('button', { name: en.mailedLink.sendAgain }))
  press(pagerButton(0, 'next'))
  await screen.findByText('Student 21')
  await act(async () => gate.release())
  const alert = await screen.findByRole('alert')
  expect(alert.closest('table')).toBeNull()
  expect(
    notice('student1@example.com').closest('section')!.contains(alert),
  ).toBe(true)
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  cleanup()
  fetchMock.mockClear()

  // and a 401 goes to the session-ended flow
  gate = held()
  reply = () => problem(401, 'UNAUTHENTICATED')
  openAt()
  await screen.findByText('Student 01')
  fireEvent.click(resetLink('Student 01'))
  press(pagerButton(0, 'next'))
  await screen.findByText('Student 21')
  await act(async () => gate.release())
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})
