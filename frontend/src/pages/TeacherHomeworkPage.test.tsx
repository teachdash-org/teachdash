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
import { useEffect } from 'react'
import { MemoryRouter, useLocation, type Location } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { setWide } from '../test-viewport'

// The teacher's list of a student's homework (web-homework R4, R6-S1). The link from the
// lessons page against the real backend, the zone of R4-S5 and the way back are also in
// e2e/teacherHomework.spec.ts.

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-10T12:00:00Z'))
  setWide(true)
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  await i18next.changeLanguage('en')
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'NOT_FOUND') {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function held() {
  let release: (response: Response) => void = () => undefined
  const response = new Promise<Response>((resolve) => {
    release = resolve
  })
  return {
    route: () => response,
    release: (answer: Response) => act(async () => release(answer)),
  }
}

const h = en.teacherHomework
const PATH = '/teacher/courses/c1/students/s1/homework'
const LESSONS_PATH = '/teacher/courses/c1/students/s1'
const HOMEWORK = 'GET teacher/courses/c1/students/s1/homework'
const STUDENTS = 'GET teacher/courses/c1/students'
const COURSE = 'GET teacher/courses/c1'
const LESSONS = 'GET teacher/courses/c1/students/s1/lessons'

function entry(
  id: string,
  title: string | null,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    title,
    dueDate: null,
    status: 'new',
    itemCount: 1,
    createdAt: '2026-12-03T10:00:00Z',
    ...extra,
  }
}

const list = [
  entry('h1', 'Week 2', { dueDate: '2026-03-20', itemCount: 3 }),
  entry('h2', 'Week 1'),
  entry('h3', 'Неделя 3', { itemCount: 2 }),
]

const students = [
  { id: 's1', name: 'Anna Smith', assignedAt: '2026-12-01T10:00:00Z' },
  { id: 's2', name: 'Boris Ivanov', assignedAt: '2026-12-03T10:00:00Z' },
]

type Route = () => Response | Promise<Response>

function backend(routes: Record<string, Route> = {}, role = 'TEACHER') {
  fetchMock.mockImplementation((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${String(url).replace('/api/', '')}`
    const route = routes[key]
    if (route) return Promise.resolve(route())
    const defaults: Record<string, Route> = {
      'GET me': () =>
        json({
          id: '1',
          name: 'Teacher',
          email: 't@example.com',
          role,
          timeZone: 'UTC',
          uiLanguage: null,
        }),
      [HOMEWORK]: () => json(list),
      [STUDENTS]: () => json(students),
      [COURSE]: () =>
        json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: 'en',
        }),
      [LESSONS]: () =>
        json([
          {
            id: 'l1',
            title: 'Greetings',
            position: 1,
            open: true,
            openedAt: '2026-12-02T10:00:00Z',
          },
        ]),
      'GET teacher/courses/c1/students/s1/progress': () =>
        json({
          lessons: [],
          total: {
            answerable: 0,
            correct: 0,
            wrong: 0,
            unchecked: 0,
            unanswered: 0,
          },
        }),
    }
    return Promise.resolve(defaults[key]?.() ?? problem(500, 'INTERNAL_ERROR'))
  })
}

function calls(key: string) {
  return fetchMock.mock.calls.filter((call: unknown[]) => {
    const init = (call[1] ?? {}) as RequestInit
    return (
      `${init.method ?? 'GET'} ${String(call[0]).replace('/api/', '')}` === key
    )
  })
}

const named = { studentName: 'Anna Smith', userId: '1' }

function open(state: unknown = named, path = PATH) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <App />
    </MemoryRouter>,
  )
}

const heading = (name: string) =>
  screen.findByRole('heading', { level: 1, name })
const h1 = () => screen.getByRole('heading', { level: 1 })
const table = () => screen.findByRole('table', { name: h.tableLabel })
const bodyRows = (element: HTMLElement) =>
  within(element).getAllByRole('row').slice(1)
const cells = (row: HTMLElement) => within(row).getAllByRole('cell')
const main = () => screen.getByRole('main')

test('[web-homework/R4-S1] The lessons page links to the homework list', async () => {
  // given the lessons page with its table shown
  backend()
  open(
    { title: 'Anna Smith', courseTitle: 'English B1', userId: '1' },
    LESSONS_PATH,
  )
  await screen.findByRole('table')

  // then the link stands alone at the top of the body, not in the header, with no icon
  const link = screen.getByRole('link', { name: h.link })
  expect(link.getAttribute('href')).toBe(PATH)
  expect(link.querySelector('svg')).toBeNull()
  expect(link.parentElement!.textContent).toBe(h.link)
  const closeAll = screen.getByRole('button', {
    name: en.lessonAccess.closeAll.action,
  })
  const stops = Array.from(
    main().querySelectorAll<HTMLElement>('a[href], button'),
  )
  expect(stops[stops.indexOf(closeAll) + 1]).toBe(link)

  // when the teacher activates it
  fireEvent.click(link)

  // then the homework page names the student from the state, with no students request
  const title = await heading('Homework for Anna Smith')
  await waitFor(() => expect(document.activeElement).toBe(title))
  await table()
  expect(calls(STUDENTS)).toHaveLength(0)
  expect(
    within(screen.getByRole('navigation', { name: en.rail.label }))
      .getByRole('link', { name: en.rail.courses })
      .getAttribute('aria-current'),
  ).toBe('page')
  cleanup()

  // and with the lessons held, failed, empty or not found there is no link
  const runs: [Route, string][] = [
    [held().route, en.ui.loading],
    [() => problem(500), en.lessonAccess.loadFailed],
    [() => json([]), en.lessonAccess.empty],
    [() => problem(404), en.lessonAccess.notAssigned],
  ]
  for (const [route, text] of runs) {
    backend({ [LESSONS]: route })
    const view = open({ title: 'Anna Smith', userId: '1' }, LESSONS_PATH)
    expect(await screen.findByText(text)).toBeTruthy()
    expect(screen.queryByRole('link', { name: h.link })).toBeNull()
    view.unmount()
  }
})

test("[web-homework/R4-S2] The homework is listed in the backend's order", async () => {
  backend()
  open()

  const element = await table()
  expect(
    within(element)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Homework', 'Status', 'Items', 'Actions'])
  const rows = bodyRows(element)
  expect(rows.map((row) => cells(row)[2].textContent)).toEqual([
    '3 items',
    '1 item',
    '2 items',
  ])
  expect(rows.map((row) => cells(row)[1].textContent)).toEqual([
    'New',
    'New',
    'New',
  ])
  expect(cells(rows[0])[0].textContent).toBe('Week 2Due March 20, 2026')
  expect(cells(rows[1])[0].textContent).toBe('Week 1')
  expect(cells(rows[2])[0].textContent).toBe('Неделя 3')
  for (const [index, title] of ['Week 2', 'Week 1', 'Неделя 3'].entries()) {
    const buttons = within(rows[index]).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Edit',
      'Delete',
    ])
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      `Edit: ${title}`,
      `Delete: ${title}`,
    ])
    expect(buttons.every((button) => button.className.includes('muted'))).toBe(
      true,
    )
    await waitFor(() =>
      expect(screen.getByText(title).getAttribute('lang')).toBe('en'),
    )
  }
  expect(
    within(main())
      .getAllByRole('button')
      .some((button) => button.className.includes('primary')),
  ).toBe(false)
  expect(calls(COURSE)).toHaveLength(1)
  expect(calls(HOMEWORK)).toHaveLength(1)
  expect(
    fetchMock.mock.calls.some((call: unknown[]) =>
      String(call[0]).includes('/homework/'),
    ),
  ).toBe(false)
  cleanup()

  // and a failed course read leaves the list, with no `lang` on any title
  fetchMock.mockReset()
  backend({ [COURSE]: () => problem(500) })
  open()
  await table()
  await waitFor(() => expect(calls(COURSE)).toHaveLength(1))
  expect(screen.getByText('Week 2').hasAttribute('lang')).toBe(false)
})

const four = [
  entry('h1', 'One', { status: 'new' }),
  entry('h2', 'Two', { status: 'on review' }),
  entry('h3', 'Three', { status: 'returned' }),
  entry('h4', 'Four', { status: 'completed' }),
]

test('[web-homework/R4-S3] Statuses have an icon and a word, and a locked row says why', async () => {
  backend({ [HOMEWORK]: () => json(four) })
  open()

  const rows = bodyRows(await table())
  const badges = rows.map(
    (row) => cells(row)[1].firstElementChild as HTMLElement,
  )
  expect(badges.map((badge) => badge.textContent)).toEqual([
    'New',
    'On review',
    'Returned',
    'Completed',
  ])
  expect(badges.map((badge) => badge.className.includes('success'))).toEqual([
    false,
    false,
    false,
    true,
  ])
  expect(badges.map((badge) => badge.className.includes('neutral'))).toEqual([
    true,
    true,
    true,
    false,
  ])
  const icons = badges.map((badge) => badge.querySelector('svg')!)
  expect(icons.map((icon) => icon.getAttribute('aria-hidden'))).toEqual(
    Array(4).fill('true'),
  )
  // `todo` for new and returned, `send` and `right` for the other two
  expect(icons[0].innerHTML).toBe(icons[2].innerHTML)
  expect(icons[0].innerHTML).toContain('stroke-dasharray')
  expect(new Set(icons.map((icon) => icon.innerHTML)).size).toBe(3)
  expect(within(rows[0]).getAllByRole('button')).toHaveLength(2)
  expect(within(rows[0]).queryByText(h.locked)).toBeNull()
  for (const row of rows.slice(1)) {
    expect(within(row).queryByRole('button')).toBeNull()
    expect(within(cells(row)[0]).getByText(h.locked)).toBeTruthy()
  }
})

test('[web-homework/R4-S4] Overdue is said only while the student still has to act', async () => {
  const dated = four.map((item) => ({ ...item, dueDate: '2026-03-20' }))
  backend({ [HOMEWORK]: () => json(dated) })

  vi.setSystemTime(new Date('2026-03-21T12:00:00Z'))
  open()
  let rows = bodyRows(await table())
  const late = 'Overdue: was due March 20, 2026'
  const due = 'Due March 20, 2026'
  expect(rows.map((row) => within(row).queryByText(late) !== null)).toEqual([
    true,
    false,
    true,
    false,
  ])
  expect(rows.map((row) => within(row).queryByText(due) !== null)).toEqual([
    false,
    true,
    false,
    true,
  ])
  cleanup()

  vi.setSystemTime(new Date('2026-03-20T12:00:00Z'))
  open()
  rows = bodyRows(await table())
  expect(rows.map((row) => within(row).queryByText(due) !== null)).toEqual(
    Array(4).fill(true),
  )
  expect(within(main()).queryByText(/Overdue/)).toBeNull()
})

test('[web-homework/R4-S6] Untitled and repeated titles are told apart', async () => {
  backend({
    [HOMEWORK]: () =>
      json([
        entry('h1', null),
        entry('h2', 'Week 1', { createdAt: '2026-12-03T10:15:01Z' }),
        entry('h3', 'Week 1', { createdAt: '2026-12-03T10:15:02Z' }),
        entry('h4', 'Week 4', { createdAt: '2026-12-03T10:15:00Z' }),
        entry('h5', 'Week 4', { createdAt: '2026-12-03T14:40:00Z' }),
      ]),
  })
  open()

  const element = await table()
  await waitFor(() => expect(calls(COURSE)).toHaveLength(1))
  const rows = bodyRows(element)
  // the machine's zone decides the clock time shown
  const stamp = (iso: string, timeStyle: 'short' | 'medium') =>
    `${new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date(iso))}, ${new Intl.DateTimeFormat('en', { timeStyle }).format(new Date(iso))}`
  const expected = [
    `Homework of ${new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date('2026-12-03T10:00:00Z'))}`,
    `Week 1 (${stamp('2026-12-03T10:15:01Z', 'medium')})`,
    `Week 1 (${stamp('2026-12-03T10:15:02Z', 'medium')})`,
    `Week 4 (${stamp('2026-12-03T10:15:00Z', 'short')})`,
    `Week 4 (${stamp('2026-12-03T14:40:00Z', 'short')})`,
  ]
  expect(rows.map((row) => cells(row)[0].textContent)).toEqual(expected)
  for (const [index, label] of expected.entries()) {
    expect(
      within(rows[index]).getByRole('button', { name: `Edit: ${label}` }),
    ).toBeTruthy()
    expect(
      within(rows[index]).getByRole('button', { name: `Delete: ${label}` }),
    ).toBeTruthy()
  }
  await waitFor(() =>
    expect(rows[1].querySelector('[lang]')?.textContent).toBe('Week 1'),
  )
  expect(rows[0].querySelector('[lang]')).toBeNull()

  // and the delete dialog's title uses the same label
  for (const [index, label] of expected.entries()) {
    fireEvent.click(
      within(rows[index]).getByRole('button', { name: `Delete: ${label}` }),
    )
    const dialog = screen.getByRole('dialog', { name: `Delete ${label}?` })
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: en.teacherHomework.deleteDialog.keep,
      }),
    )
  }
})

test('[web-homework/R4-S7] A row is not a link', async () => {
  // given homework of every status, an untitled one and two titled "Week 1"
  backend({
    [HOMEWORK]: () =>
      json([
        entry('h1', 'Week 1', { createdAt: '2026-12-03T10:15:01Z' }),
        entry('h2', 'Week 1', {
          status: 'on review',
          createdAt: '2026-12-03T10:15:02Z',
        }),
        entry('h3', null, { status: 'returned' }),
        entry('h4', 'Four', { status: 'completed' }),
      ]),
  })
  let location: Location | undefined
  function Where() {
    const current = useLocation()
    useEffect(() => {
      location = current
    })
    return null
  }
  render(
    <MemoryRouter initialEntries={[{ pathname: PATH, state: named }]}>
      <App />
      <Where />
    </MemoryRouter>,
  )
  const element = await table()
  const rows = bodyRows(element)
  await waitFor(() =>
    expect(rows[0].querySelector('[lang]')?.textContent).toBe('Week 1'),
  )

  // when the teacher clicks rows outside their titles, nothing changes
  for (const row of rows) {
    fireEvent.click(row)
    fireEvent.click(cells(row)[1])
    fireEvent.click(cells(row)[2])
  }
  expect(location!.pathname).toBe(PATH)
  expect(h1().textContent).toBe('Homework for Anna Smith')
  expect(screen.getByRole('table', { name: h.tableLabel })).toBe(element)
  expect(screen.queryByRole('dialog')).toBeNull()

  // then each row has one link, its title, named by its label, then its buttons; the rows
  // are no stops
  const at = (iso: string) =>
    `Week 1 (${new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date(iso))}, ${new Intl.DateTimeFormat('en', { timeStyle: 'medium' }).format(new Date(iso))})`
  const first = at('2026-12-03T10:15:01Z')
  const second = at('2026-12-03T10:15:02Z')
  const untitled = `Homework of ${new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date('2026-12-03T10:00:00Z'))}`
  const stops = Array.from(
    element.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex]'),
  )
  expect(
    stops.map((stop) => stop.getAttribute('aria-label') ?? stop.textContent),
  ).toEqual([
    first,
    `Edit: ${first}`,
    `Delete: ${first}`,
    second,
    untitled,
    'Four',
  ])
  const links = rows.map((row) => within(row).getAllByRole('link'))
  expect(links.map((own) => own.length)).toEqual([1, 1, 1, 1])
  for (const [index, label] of [first, second, untitled, 'Four'].entries()) {
    expect(within(rows[index]).getByRole('link', { name: label })).toBe(
      links[index][0],
    )
  }
  // and `lang` is on the teacher's own title only
  expect(
    rows.map((row) =>
      Array.from(row.querySelectorAll('[lang]'), (node) => [
        node.getAttribute('lang'),
        node.textContent,
      ]),
    ),
  ).toEqual([[['en', 'Week 1']], [['en', 'Week 1']], [], [['en', 'Four']]])

  // when a title link is followed, then it opens that homework in the same tab
  const link = links[1][0]
  expect(link.getAttribute('href')).toBe(`${PATH}/h2`)
  expect(link.getAttribute('target')).toBeNull()
  fireEvent.click(link)
  expect(location!.pathname).toBe(`${PATH}/h2`)
  expect(location!.state).toEqual({ studentName: 'Anna Smith', userId: '1' })
})

test('[web-homework/R4-S8] The way back to the lessons page', async () => {
  // given 64rem and wider
  backend()
  open()
  await table()

  // then the link stands above the h1 and leads to the lessons page, with no state
  const back = screen.getByRole('link', { name: 'Back: Anna Smith' })
  expect(
    back.compareDocumentPosition(h1()) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(back.getAttribute('href')).toBe(LESSONS_PATH)
  fireEvent.click(back)
  const title = await heading('Lessons for Anna Smith')
  await waitFor(() => expect(document.activeElement).toBe(title))
  // no state was passed: the lessons page looks the name up itself
  expect(calls(STUDENTS)).toHaveLength(1)
  cleanup()

  // and below 64rem the title bar's back button does it, with no link in the body
  setWide(false)
  fetchMock.mockReset()
  backend()
  open()
  await table()
  expect(screen.queryByRole('link', { name: /^Back/ })).toBeNull()
  const button = screen.getByRole('button', { name: 'Back: Anna Smith' })
  expect(button.parentElement!.textContent).toContain('Anna Smith')
  fireEvent.click(button)
  const lessons = await heading('Lessons for Anna Smith')
  await waitFor(() => expect(document.activeElement).toBe(lessons))
  expect(
    screen.getByRole('button', {
      name: `Back: ${en.lessons.pageTitleFallback}`,
    }),
  ).toBeTruthy()
  cleanup()

  // and while the name is not known the back control says "Lessons"
  fetchMock.mockReset()
  backend({ [STUDENTS]: held().route })
  setWide(true)
  open(null)
  expect(await screen.findByRole('link', { name: h.backFallback })).toBeTruthy()
  cleanup()
  setWide(false)
  open(null)
  expect(
    await screen.findByRole('button', { name: h.backFallback }),
  ).toBeTruthy()
})

test('[web-homework/R4-S9] A page opened without the link finds the name itself', async () => {
  for (const state of [null, { studentName: 'Boris', userId: '2' }]) {
    fetchMock.mockReset()
    const answer = held()
    backend({ [STUDENTS]: answer.route })
    const view = open(state)

    await waitFor(() => expect(calls(STUDENTS)).toHaveLength(1))
    expect(calls(HOMEWORK)).toHaveLength(1)
    await act(() => new Promise<void>((resolve) => setImmediate(resolve)))
    expect(h1().textContent).toBe(h.titleFallback)
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(document.body.textContent).not.toContain('Boris')

    await answer.release(json(students))

    expect(await heading('Homework for Anna Smith')).toBeTruthy()
    await table()
    expect(calls(STUDENTS)).toHaveLength(1)
    expect(calls(HOMEWORK)).toHaveLength(1)
    expect(document.body.textContent).not.toContain('Boris')
    view.unmount()
  }
})

test('[web-homework/R4-S10] The list is loading', async () => {
  backend({ [HOMEWORK]: held().route })
  open()

  expect(await heading('Homework for Anna Smith')).toBeTruthy()
  expect(screen.getByText(en.ui.loading)).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByText(h.empty)).toBeNull()
})

test('[web-homework/R4-S11] A student with no homework', async () => {
  backend({ [HOMEWORK]: () => json([]) })
  open()

  expect(await screen.findByText(h.empty)).toBeTruthy()
  expect(
    screen
      .getByRole('link', { name: en.lessonAccess.toCourse })
      .getAttribute('href'),
  ).toBe('/teacher/courses/c1')
  expect(screen.queryByRole('table')).toBeNull()
})

test('[web-homework/R4-S12] A failed or unusable response is a load error', async () => {
  const good = entry('h1', 'Good')
  const bodies: Route[] = [
    () => problem(500),
    () => json({ items: [] }),
    ...[
      null,
      entry('', 'x'),
      { ...good, title: 1 },
      { ...good, dueDate: '2026-02-30' },
      { ...good, status: 'lost' },
      { ...good, itemCount: -1 },
      { ...good, createdAt: null },
    ].map((bad) => () => json([good, bad])),
  ]
  for (const route of bodies) {
    fetchMock.mockReset()
    backend({ [HOMEWORK]: route })
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(h.loadFailed)
    const retry = screen.getByRole('button', { name: en.ui.tryAgain })
    expect(retry.className).toContain('secondary')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(h.empty)).toBeNull()
    expect(screen.queryByText('Good')).toBeNull()
    view.unmount()
  }

  // and a pending retry keeps focus and sends nothing more; after a success focus is on
  // the h1, after another failure on "Try again", and nowhere else when the teacher moved it
  for (const [answer, moved] of [
    [json([good]), false],
    [problem(500), false],
    [json([good]), true],
    [problem(500), true],
  ] as const) {
    fetchMock.mockReset()
    const retried = held()
    let first = true
    backend({
      [HOMEWORK]: () => {
        if (!first) return retried.route()
        first = false
        return problem(500)
      },
    })
    const view = open()
    const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
    retry.focus()
    fireEvent.click(retry)
    expect(retry.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(retry)
    fireEvent.click(retry)
    expect(calls(HOMEWORK)).toHaveLength(2)
    const elsewhere = screen.getByRole('link', { name: en.rail.courses })
    if (moved) elsewhere.focus()
    await retried.release(answer.clone())
    if (answer.ok) {
      await table()
      await waitFor(() =>
        expect(document.activeElement).toBe(moved ? elsewhere : h1()),
      )
    } else {
      await waitFor(() =>
        expect(retry.getAttribute('aria-disabled')).toBeNull(),
      )
      expect(document.activeElement).toBe(moved ? elsewhere : retry)
    }
    view.unmount()
  }
})

test('[web-homework/R4-S13] The student is not assigned', async () => {
  const runs: { routes: Record<string, Route>; state: unknown }[] = [
    { routes: { [HOMEWORK]: () => problem(404) }, state: null },
    { routes: { [STUDENTS]: () => json([students[1]]) }, state: null },
    { routes: { [STUDENTS]: () => problem(404) }, state: null },
    { routes: { [HOMEWORK]: () => problem(404) }, state: named },
  ]
  for (const wide of [true, false]) {
    setWide(wide)
    for (const { routes, state } of runs) {
      fetchMock.mockReset()
      backend(routes)
      const view = open(state)
      expect(await screen.findByText(en.lessonAccess.notAssigned)).toBeTruthy()
      expect(h1().textContent).toBe(h.titleFallback)
      expect(
        screen.getByRole('link', { name: en.lessonAccess.toCourse }),
      ).toBeTruthy()
      expect(screen.queryByRole('table')).toBeNull()
      expect(main().textContent).not.toContain('Anna Smith')
      expect(
        screen.getByRole(wide ? 'link' : 'button', { name: h.backFallback }),
      ).toBeTruthy()
      view.unmount()
    }
  }
})

test('[web-homework/R4-S14] Only a teacher gets the page', async () => {
  for (const [role, home] of [
    ['ADMIN', en.rail.teachers],
    ['STUDENT', en.cabinet.student],
  ]) {
    fetchMock.mockReset()
    backend({}, role)
    const view = open(null)
    await heading(home)
    expect(calls(HOMEWORK)).toHaveLength(0)
    view.unmount()
  }

  fetchMock.mockReset()
  backend({ 'GET me': () => problem(401, 'UNAUTHENTICATED') })
  const view = open(null)
  expect(await heading(en.login.title)).toBeTruthy()
  expect(calls(HOMEWORK)).toHaveLength(0)
  view.unmount()

  // and a 401 of the list runs the session-ended flow
  fetchMock.mockReset()
  backend({ [HOMEWORK]: () => problem(401, 'UNAUTHENTICATED') })
  open()
  expect(await heading(en.login.title)).toBeTruthy()
})

test('[web-homework/R6-S1] The list reads in Russian', async () => {
  vi.setSystemTime(new Date('2026-03-21T12:00:00Z'))
  await i18next.changeLanguage('ru')
  const r = ru.teacherHomework
  // the one-letter words are followed by a non-breaking space in the bundle
  const plain = (text: string | null) => text!.replaceAll('\u00a0', ' ')
  const russian = [
    entry('h1', 'Неделя', { dueDate: '2026-03-20' }),
    entry('h2', null, { itemCount: 2, status: 'on review' }),
    entry('h3', 'Две', { itemCount: 5, status: 'returned' }),
    entry('h4', 'Week 1', { itemCount: 21, status: 'completed' }),
  ]
  const anna = [{ ...students[0], name: 'Анна Иванова' }]
  backend({
    [HOMEWORK]: () => json(russian),
    [STUDENTS]: () => json(anna),
  })
  open({ studentName: 'Анна Иванова', userId: '1' })

  expect(await heading('Задания ученика: Анна Иванова')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Назад: Анна Иванова' })).toBeTruthy()
  const element = await screen.findByRole('table', { name: 'Задания ученика' })
  expect(
    within(element)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Задание', 'Статус', 'Элементы', 'Действия'])
  const rows = bodyRows(element)
  expect(rows.map((row) => cells(row)[1].textContent)).toEqual([
    'Новое',
    'На проверке',
    'Возвращено',
    'Выполнено',
  ])
  expect(rows.map((row) => cells(row)[2].textContent)).toEqual([
    '1 элемент',
    '2 элемента',
    '5 элементов',
    '21 элемент',
  ])
  expect(
    within(rows[0]).getByText('Просрочено. Срок: 20 марта 2026 г.'),
  ).toBeTruthy()
  expect(cells(rows[1])[0].textContent).toContain(
    'Задание от 3 декабря 2026 г.',
  )
  const buttons = within(rows[0]).getAllByRole('button')
  expect(buttons.map((button) => button.textContent)).toEqual([
    'Изменить',
    'Удалить',
  ])
  expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
    'Изменить: Неделя',
    'Удалить: Неделя',
  ])
  expect(
    within(rows[1]).getByText(
      'Изменить или удалить можно только новое задание.',
    ),
  ).toBeTruthy()
  expect(within(rows[3]).getByText('Week 1')).toBeTruthy()
  // the only Latin text is the homework's own title
  expect(main().textContent!.replace('Week 1', '')).not.toMatch(/[A-Za-z]/)
  cleanup()

  // and the name from the link «Задания» of the lessons page
  fetchMock.mockReset()
  backend({ [STUDENTS]: held().route, [HOMEWORK]: () => json(russian) })
  open(null)
  expect(await heading('Задания')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Назад: Уроки' })).toBeTruthy()
  expect(screen.getByText('Загрузка…')).toBeTruthy()
  cleanup()

  fetchMock.mockReset()
  backend()
  open({ title: 'Анна Иванова', userId: '1' }, LESSONS_PATH)
  expect(await screen.findByRole('link', { name: 'Задания' })).toBeTruthy()
  cleanup()

  fetchMock.mockReset()
  backend({ [HOMEWORK]: () => json([]) })
  open()
  expect(plain((await screen.findByText(/пока нет заданий/)).textContent)).toBe(
    'У этого ученика пока нет заданий по этому курсу. Чтобы задать, откройте урок курса, нажмите «Выбрать», отметьте элементы и нажмите «Добавить в домашнее задание».',
  )
  expect(screen.getByRole('link', { name: 'К курсу' })).toBeTruthy()
  expect(r.empty).toContain('«Выбрать»')
  cleanup()

  fetchMock.mockReset()
  backend({ [HOMEWORK]: () => problem(500) })
  open()
  expect(
    await screen.findByText('Не удалось загрузить список заданий.'),
  ).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Повторить попытку' })).toBeTruthy()
  cleanup()

  fetchMock.mockReset()
  backend({ [HOMEWORK]: () => problem(404) })
  open()
  expect(
    await screen.findByText('Ученик больше не прикреплён к этому курсу.'),
  ).toBeTruthy()
})
