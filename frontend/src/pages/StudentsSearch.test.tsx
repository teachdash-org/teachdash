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
    await screen.findByText(text)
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
