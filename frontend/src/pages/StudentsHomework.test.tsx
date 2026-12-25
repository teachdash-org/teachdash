import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setUiLanguage } from '../i18n'
import { App } from '../App'
import en from '../i18n/en.json'
import { statusTexts } from '../test-status'

// The homework counts on the Students page (web-homework R17).

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  await setUiLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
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

const teacherUser = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const student = (id: string, name: string) => ({
  id,
  name,
  email: `${name.split(' ')[0].toLowerCase()}@example.com`,
  timeZone: 'Europe/Berlin',
  active: true,
  nativeLanguage: 'en',
})

const anna = student('10', 'Anna Smith')
const boris = student('11', 'Boris Ivanov')
const carla = student('12', 'Carla Diaz')

const page = (items: unknown[]) => json({ items, total: items.length })

const course = (courseId: string, courseTitle: string, count: number) => ({
  courseId,
  courseTitle,
  count,
})

const entry = (studentId: string, ...courses: ReturnType<typeof course>[]) => ({
  studentId,
  count: courses.reduce((sum, item) => sum + item.count, 0),
  courses,
})

// Anna has `count` on review in one course.
const counts = (count: number, total = count) => ({
  total,
  students: [entry('10', course('c1', 'English B1', count))],
})

const LIST = 'GET teacher/students'
const COUNTS = 'GET teacher/homework/waiting'
const RESET = 'POST teacher/students/10/reset-link'
const FAILED = en.students.waiting.loadFailed

type Handler = () => Response | Promise<Response>

// Answers by "METHOD path"; anything else is 404.
function backend(routes: Record<string, Handler>, user: unknown = teacherUser) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace('/api/', '').split('?')[0]}`
    if (key === 'GET me') {
      return Promise.resolve(
        user ? json(user) : problem(401, 'UNAUTHENTICATED'),
      )
    }
    const handler = routes[key]
    return Promise.resolve(handler ? handler() : problem(404, 'NOT_FOUND'))
  })
}

function calls(key: string) {
  return fetchMock.mock.calls.filter(
    (call: unknown[]) =>
      `${(call[1] as RequestInit | undefined)?.method ?? 'GET'} ${String(call[0]).replace('/api/', '').split('?')[0]}` ===
      key,
  )
}

// An answer that waits for `release`; each request of the route is held on its own.
function held() {
  const waiting: ((response: Response) => void)[] = []
  return {
    handler: () => new Promise<Response>((resolve) => waiting.push(resolve)),
    release: async (response: Response, index = 0) => {
      await waitFor(() => expect(waiting.length).toBeGreaterThan(index))
      waiting[index](response)
    },
  }
}

// Lets every answer already given reach the page.
const flush = () => new Promise((resolve) => setTimeout(resolve, 20))

function open(path = '/teacher/students') {
  window.history.pushState({}, '', path)
  return render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
}

const header = () =>
  within(screen.getByRole('main').firstElementChild as HTMLElement)

const headerTotal = () =>
  header().queryByText(/Homework waiting/)?.textContent ?? null

const row = (name: string) =>
  screen.getByText(name, { exact: true }).closest('tr') as HTMLElement

// The count links stand in the name cell; the actions hold the "Dictionary" link.
const nameCell = (name: string) =>
  within(row(name).querySelector('td') as HTMLElement)

const dictionaryLink = (name: string) =>
  within(row(name)).getByRole('link', {
    name: en.students.dictionary.aria.replace('{{name}}', name),
  })

const markers = () =>
  Array.from(document.querySelectorAll('tbody > tr')).filter((tr) =>
    tr.textContent?.includes('Homework waiting'),
  )

const linkName = (number: number, name = 'Anna Smith') =>
  `Homework waiting: ${number}, ${name}`

const resetAnna = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.students.resetLink.aria.replace('{{name}}', 'Anna Smith'),
  })

const newLink = () =>
  json({ link: 'https://x.test/set#token=anna', delivery: 'link' }, 201)

// Presses Anna's "Password reset link", which reloads the list and the counts.
async function reload() {
  const sent = calls(LIST).length
  await waitFor(() => expect(resetAnna().disabled).toBe(false))
  fireEvent.click(resetAnna())
  await waitFor(() => expect(calls(LIST)).toHaveLength(sent + 1))
}

const expectNoCounts = () => {
  expect(headerTotal()).toBeNull()
  expect(markers()).toHaveLength(0)
}

const failureLine = () => screen.queryByText(FAILED)

function expectClockIcon(element: Element) {
  expect(element.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  expect(element.querySelector('path')?.getAttribute('d')).toBe('M10 6v4l2.5 2')
}

test('[web-homework/R17-S2] Several courses: one link per course', async () => {
  // given
  backend({
    [LIST]: () => page([anna]),
    [COUNTS]: () =>
      json({
        total: 3,
        students: [
          entry(
            '10',
            course('c2', 'Speaking club', 1),
            course('c1', 'English B1', 2),
          ),
        ],
      }),
  })

  // when
  open()

  // then a lead line under the email that is not a link
  await screen.findByRole('link', {
    name: 'Speaking club: 1, homework waiting, Anna Smith',
  })
  const cell = within(row('Anna Smith'))
  const lead = cell.getByText('Homework waiting: 3').parentElement!
  expect(lead.closest('a')).toBeNull()
  expectClockIcon(lead)
  expect(
    cell.getByText('anna@example.com').compareDocumentPosition(lead) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  // and the course links in the order received
  const links = nameCell('Anna Smith').getAllByRole('link')
  expect(cell.getAllByRole('link')).toEqual([
    ...links,
    dictionaryLink('Anna Smith'),
  ])
  expect(links.map((link) => link.textContent)).toEqual([
    'Speaking club: 1',
    'English B1: 2',
  ])
  expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
    'Speaking club: 1, homework waiting, Anna Smith',
    'English B1: 2, homework waiting, Anna Smith',
  ])
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/teacher/courses/c2/students/10/homework',
    '/teacher/courses/c1/students/10/homework',
  ])
  expect(
    lead.compareDocumentPosition(links[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  // and the link carries the router state
  fireEvent.click(links[1])
  expect(window.location.pathname).toBe(
    '/teacher/courses/c1/students/10/homework',
  )
  expect((window.history.state as { usr: unknown }).usr).toEqual({
    studentName: 'Anna Smith',
    userId: '1',
  })
})

test('[web-homework/R17-S3] Nothing is shown for a count of 0', async () => {
  // given
  backend({
    [LIST]: () => page([anna, boris, carla]),
    [COUNTS]: () =>
      json({
        total: 2,
        students: [
          entry(
            '10',
            course('c1', 'English B1', 2),
            course('c2', 'Speaking club', 0),
          ),
          entry('11', course('c1', 'English B1', 0)),
        ],
      }),
  })

  // when
  open()

  // then only Anna has a marker, the one-course link to the course with 2
  const link = await screen.findByRole('link', { name: linkName(2) })
  expect(link.textContent).toBe('Homework waiting: 2')
  expect(link.getAttribute('href')).toBe(
    '/teacher/courses/c1/students/10/homework',
  )
  expectClockIcon(link)
  expect(markers()).toEqual([row('Anna Smith')])
  expect(nameCell('Anna Smith').getAllByRole('link')).toEqual([link])
  expect(within(row('Anna Smith')).getAllByRole('link')).toEqual([
    link,
    dictionaryLink('Anna Smith'),
  ])

  // and with nothing waiting there is nothing to show
  cleanup()
  fetchMock.mockReset()
  backend({
    [LIST]: () => page([anna, boris, carla]),
    [COUNTS]: () => json({ total: 0, students: [] }),
  })
  open()
  await screen.findByText('Anna Smith')
  await flush()
  expect(calls(COUNTS)).toHaveLength(1)
  expectNoCounts()
  expect(failureLine()).toBeNull()
})

test("[web-homework/R17-S4] The header shows the server's total", async () => {
  // given a listed student with 2 and one with 3 who is not in the list
  backend({
    [LIST]: () => page([anna, boris, carla]),
    [COUNTS]: () =>
      json({
        total: 5,
        students: [
          entry('10', course('c1', 'English B1', 2)),
          entry('99', course('c1', 'English B1', 3)),
        ],
      }),
  })

  // when
  open()

  // then
  await screen.findByRole('link', { name: linkName(2) })
  const students = header().getByText('3', { exact: true })
  const total = header().getByText('Homework waiting: 5').parentElement!
  expect(
    students.compareDocumentPosition(total) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expectClockIcon(total)
  expect(total.closest('a')).toBeNull()
  expect(header().queryByRole('link', { name: /Homework/ })).toBeNull()
  expect(markers()).toEqual([row('Anna Smith')])
})

test.each([
  ['answers', () => json(counts(2)), 'Homework waiting: 2'],
  ['fails', () => problem(500, 'INTERNAL_ERROR'), FAILED],
])(
  '[web-homework/R17-S6] No counts before the list has loaded: held list, the count request %s',
  async (_, answer, afterwards) => {
    // given
    const list = held()
    backend({ [LIST]: list.handler, [COUNTS]: answer })

    // when
    open()
    await screen.findByText(en.ui.loading)
    await waitFor(() => expect(calls(COUNTS)).toHaveLength(1))
    await flush()

    // then
    expectNoCounts()
    expect(failureLine()).toBeNull()
    await list.release(page([anna]))
    expect((await screen.findAllByText(afterwards)).length).toBeGreaterThan(0)
  },
)

test.each([
  ['answers', () => json(counts(2))],
  ['fails', () => problem(500, 'INTERNAL_ERROR')],
])(
  '[web-homework/R17-S6] No counts before the list has loaded: failed list, the count request %s first',
  async (_, first) => {
    // given
    let loads = 0
    let requests = 0
    backend({
      [LIST]: () =>
        loads++ === 0 ? problem(500, 'INTERNAL_ERROR') : page([anna]),
      [COUNTS]: () => (requests++ === 0 ? first() : json(counts(4))),
    })

    // when
    open()
    await screen.findByRole('alert')
    await flush()

    // then
    expectNoCounts()
    expect(failureLine()).toBeNull()

    // and after "Try again" the newest answer shows
    fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
    await screen.findByRole('link', { name: linkName(4) })
    expect(headerTotal()).toBe('Homework waiting: 4')
    expect(failureLine()).toBeNull()
  },
)

test.each([
  ['a 500', () => problem(500, 'INTERNAL_ERROR')],
  ['no response', () => Promise.reject(new TypeError('network'))],
])(
  '[web-homework/R17-S7] A failed count request leaves the list working (%s)',
  async (_, answer: Handler) => {
    // given a held count request
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    backend({
      [LIST]: () => page([anna, boris]),
      [COUNTS]: () => gate.then(answer),
    })
    const inserted: MutationRecord[] = []
    const observer = new MutationObserver((records) =>
      inserted.push(...records),
    )
    observer.observe(document.body, { childList: true, subtree: true })
    open()
    await screen.findByText('Anna Smith')
    const button = screen.getByRole('button', { name: en.students.add })
    button.focus()

    // when
    release()

    // then
    const text = await screen.findByText(FAILED)
    observer.disconnect()
    const region = text.closest('[role="status"]') as HTMLElement
    expect(region).toBeTruthy()
    expect(region.textContent).toBe(FAILED)
    expect(region.querySelector('svg, button, a')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(button)
    expectNoCounts()
    const table = screen.getByRole('table', { name: en.students.table })
    expect(
      region.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(table.querySelectorAll('tbody > tr')).toHaveLength(2)
    expect(resetAnna().disabled).toBe(false)
    // the region was in the page first, and the line went into it afterwards
    expect(
      inserted.some(
        (record) =>
          record.target === region &&
          Array.from(record.addedNodes).some(
            (node) => node.textContent === FAILED,
          ),
      ),
    ).toBe(true)
  },
)

const good = () => entry('10', course('c1', 'English B1', 2))
const wrong = (over: Record<string, unknown>) => ({
  total: 2,
  students: [good(), { ...entry('11', course('c1', 'B1', 1)), ...over }],
})
const wrongCourse = (over: Record<string, unknown>) =>
  wrong({ courses: [{ ...course('c1', 'B1', 1), ...over }] })
const BAD_NUMBERS = [undefined, -1, 1.5, '1']

test.each<[string, unknown]>([
  ['null', null],
  ['a list', []],
  ['a string', 'counts'],
  ...BAD_NUMBERS.flatMap((value): [string, unknown][] => [
    [`total ${String(value)}`, { total: value, students: [good()] }],
    [`a student count ${String(value)}`, wrong({ count: value })],
    [`a course count ${String(value)}`, wrongCourse({ count: value })],
  ]),
  ['students not a list', { total: 2, students: {} }],
  ['courses not a list', wrong({ courses: {} })],
  ['a studentId that is no id', wrong({ studentId: '' })],
  ['a courseId that is no id', wrongCourse({ courseId: null })],
  ['a courseTitle that is not a string', wrongCourse({ courseTitle: 7 })],
  ['a student that is not an object', { total: 2, students: [good(), 'x'] }],
  ['a course that is not an object', wrong({ courses: [null] })],
])(
  '[web-homework/R17-S8] A malformed answer is a count failure as a whole: %s',
  async (_, body) => {
    // given
    backend({
      [LIST]: () => page([anna, boris]),
      [COUNTS]: () => json(body),
    })

    // when
    open()

    // then
    expect(await screen.findByText(FAILED)).toBeTruthy()
    expect(screen.getByText('Anna Smith')).toBeTruthy()
    expectNoCounts()
  },
)

test('[web-homework/R17-S8] Sums that differ and students without courses are not malformed', async () => {
  // given
  backend({
    [LIST]: () => page([anna, boris, carla]),
    [COUNTS]: () =>
      json({
        total: 40,
        students: [
          { studentId: '10', count: 7, courses: [course('c1', 'B1', 2)] },
          { studentId: '11', count: 3, courses: [] },
          { studentId: '12', count: 3, courses: [course('c1', 'B1', 0)] },
        ],
      }),
  })

  // when
  open()

  // then
  await screen.findByRole('link', { name: linkName(7) })
  expect(headerTotal()).toBe('Homework waiting: 40')
  expect(markers()).toEqual([row('Anna Smith')])
  expect(failureLine()).toBeNull()
})

test.each([
  ['the count request fails', () => problem(500, 'INTERNAL_ERROR')],
  ['it answers total 5', () => json(counts(5))],
])(
  '[web-homework/R17-S9] An empty list has no total and no failure line: %s',
  async (_, answer) => {
    // given
    backend({ [LIST]: () => page([]), [COUNTS]: answer })

    // when
    open()
    await screen.findByText(en.students.empty)
    await flush()

    // then
    expect(calls(COUNTS)).toHaveLength(1)
    expect(headerTotal()).toBeNull()
    expect(failureLine()).toBeNull()
  },
)

test.each([
  ['fails', () => problem(500, 'INTERNAL_ERROR')],
  ['answers a malformed body', () => json({ total: 'x', students: [] })],
])(
  '[web-homework/R17-S10] A failed refresh keeps the last counts: the later request %s',
  async (_, later) => {
    // given the counts shown
    let requests = 0
    backend({
      [LIST]: () => page([anna]),
      [COUNTS]: () => (requests++ === 0 ? json(counts(2)) : later()),
      [RESET]: newLink,
    })
    open()
    await screen.findByRole('link', { name: linkName(2) })

    // when
    await reload()
    await flush()

    // then
    expect(calls(COUNTS)).toHaveLength(2)
    expect(screen.getByRole('link', { name: linkName(2) })).toBeTruthy()
    expect(headerTotal()).toBe('Homework waiting: 2')
    expect(failureLine()).toBeNull()
  },
)

test('[web-homework/R17-S10] With no counts yet the failure line stays until one succeeds', async () => {
  // given a first count request that failed
  const count = held()
  backend({
    [LIST]: () => page([anna]),
    [COUNTS]: count.handler,
    [RESET]: newLink,
  })
  open()
  await screen.findByText('Anna Smith')
  await count.release(problem(500, 'INTERNAL_ERROR'))
  await screen.findByText(FAILED)

  // when the next one is pending
  await reload()
  await flush()

  // then
  expect(calls(COUNTS)).toHaveLength(2)
  expect(failureLine()).toBeTruthy()

  // and it leaves when one succeeds
  await count.release(json(counts(2)), 1)
  await screen.findByRole('link', { name: linkName(2) })
  expect(failureLine()).toBeNull()
  expect(statusTexts()).not.toContain(FAILED)
})

// Each count answer is one higher than the last, so what is shown names its request.
function counting(routes: Record<string, Handler> = {}) {
  let requests = 0
  backend({
    [LIST]: () => page([anna, boris]),
    [COUNTS]: () => json(counts(++requests)),
    ...routes,
  })
}

const shows = async (number: number) => {
  await screen.findByRole('link', { name: linkName(number) })
  expect(calls(COUNTS)).toHaveLength(number)
  expect(headerTotal()).toBe(`Homework waiting: ${number}`)
}

test('[web-homework/R17-S11] The counts are requested again with the list: add, reset link, remove, back', async () => {
  // given
  counting({
    'GET languages': () => json([{ code: 'en', name: 'English' }]),
    'POST teacher/students': () =>
      json({ id: '30', setPasswordLink: 'https://x.test/set#token=z' }, 201),
    [RESET]: newLink,
    'DELETE teacher/students/11': () => new Response(null, { status: 204 }),
  })
  open()
  await shows(1)

  // add
  fireEvent.click(screen.getByRole('button', { name: en.students.add }))
  const dialog = within(await screen.findByRole('dialog'))
  const create = en.students.create
  fireEvent.change(dialog.getByLabelText(create.name), {
    target: { value: 'Zoe Young' },
  })
  fireEvent.change(dialog.getByLabelText(create.email), {
    target: { value: 'zoe@example.com' },
  })
  fireEvent.change(
    await dialog.findByLabelText(create.nativeLanguage, { selector: 'select' }),
    { target: { value: 'en' } },
  )
  fireEvent.click(dialog.getByRole('button', { name: create.submit }))
  await shows(2)

  // a password reset link
  await reload()
  await shows(3)

  // a removal
  fireEvent.click(
    screen.getByRole('button', {
      name: en.students.remove.actionFor.replace('{{name}}', 'Boris Ivanov'),
    }),
  )
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.students.remove.confirm,
    }),
  )
  await shows(4)

  // a count link, then the browser's Back
  fireEvent.click(screen.getByRole('link', { name: linkName(4) }))
  expect(window.location.pathname).toBe(
    '/teacher/courses/c1/students/10/homework',
  )
  window.history.back()
  await shows(5)

  // focusing the window or showing the tab asks for nothing
  fireEvent.focus(window)
  fireEvent(document, new Event('visibilitychange'))
  await flush()
  expect(calls(COUNTS)).toHaveLength(5)
})

test('[web-homework/R17-S11] "Try again" after a failed list request asks for the counts again', async () => {
  // given
  let loads = 0
  counting({
    [LIST]: () =>
      loads++ === 0 ? problem(500, 'INTERNAL_ERROR') : page([anna]),
  })
  open()
  const retry = await screen.findByRole('button', { name: en.ui.tryAgain })
  await waitFor(() => expect(calls(COUNTS)).toHaveLength(1))

  // when
  fireEvent.click(retry)

  // then
  await shows(2)
})

test.each([
  ['other numbers', () => json(counts(9))],
  ['a failure', () => problem(500, 'INTERNAL_ERROR')],
])(
  '[web-homework/R17-S12] Only the newest count answer counts: the older one brings %s',
  async (_, older) => {
    // given two pending count requests
    const count = held()
    backend({
      [LIST]: () => page([anna]),
      [COUNTS]: count.handler,
      [RESET]: newLink,
    })
    open()
    await screen.findByText('Anna Smith')
    await reload()

    // when
    await count.release(json(counts(2)), 1)
    await screen.findByRole('link', { name: linkName(2) })
    await count.release(older(), 0)
    await flush()

    // then
    expect(screen.getByRole('link', { name: linkName(2) })).toBeTruthy()
    expect(headerTotal()).toBe('Homework waiting: 2')
    expect(failureLine()).toBeNull()
  },
)

test('[web-homework/R17-S12] Only the newest count answer counts: with none yet, the older one fails first', async () => {
  // given two pending count requests and no counts yet
  const count = held()
  backend({
    [LIST]: () => page([anna]),
    [COUNTS]: count.handler,
    [RESET]: newLink,
  })
  open()
  await screen.findByText('Anna Smith')
  await reload()

  // when
  await count.release(problem(500, 'INTERNAL_ERROR'), 0)
  await flush()

  // then no line while the newer one is pending
  expect(failureLine()).toBeNull()
  await count.release(json(counts(2)), 1)
  await screen.findByRole('link', { name: linkName(2) })
  expect(headerTotal()).toBe('Homework waiting: 2')
  expect(failureLine()).toBeNull()
})

test('[web-homework/R17-S12] A count answer after the page is left changes nothing', async () => {
  // given a pending count request
  const count = held()
  backend({ [LIST]: () => page([anna]), [COUNTS]: count.handler })
  open()
  await screen.findByText('Anna Smith')
  fireEvent.click(
    within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
      'link',
      { name: en.rail.courses },
    ),
  )
  await screen.findByRole('heading', { level: 1, name: en.rail.courses })
  const before = screen.getByRole('main').textContent
  const errors = vi.spyOn(console, 'error')

  // when
  await count.release(json(counts(9)))
  await flush()

  // then
  expect(screen.getByRole('main').textContent).toBe(before)
  expect(screen.queryByText(/Homework waiting/)).toBeNull()
  expect(errors).not.toHaveBeenCalled()
  errors.mockRestore()
})

test.each([
  ['the removal succeeds', () => new Response(null, { status: 204 })],
  ['she was already gone', () => problem(404, 'NOT_FOUND')],
])(
  '[web-homework/R17-S13] A removed student leaves the total at once: %s',
  async (_, removal) => {
    // given total 5, Anna with 2, and the reloads after her removal held
    let loads = 0
    let requests = 0
    const list = held()
    const count = held()
    backend({
      [LIST]: () => (loads++ === 0 ? page([anna, boris]) : list.handler()),
      [COUNTS]: () => (requests++ === 0 ? json(counts(2, 5)) : count.handler()),
      'DELETE teacher/students/10': removal,
    })
    open()
    await screen.findByRole('link', { name: linkName(2) })
    expect(headerTotal()).toBe('Homework waiting: 5')

    // when
    await removeAnna()

    // then
    await waitFor(() =>
      expect(screen.queryByText('Anna Smith', { exact: true })).toBeNull(),
    )
    expect(markers()).toHaveLength(0)
    expect(headerTotal()).toBe('Homework waiting: 3')
    // and it stays when both reloads fail
    await list.release(problem(500, 'INTERNAL_ERROR'))
    await count.release(problem(500, 'INTERNAL_ERROR'))
    await screen.findByText(en.students.loadFailed)
    await flush()
    expect(headerTotal()).toBe('Homework waiting: 3')
    expect(failureLine()).toBeNull()
  },
)

async function removeAnna() {
  fireEvent.click(
    screen.getByRole('button', {
      name: en.students.remove.actionFor.replace('{{name}}', 'Anna Smith'),
    }),
  )
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', {
      name: en.students.remove.confirm,
    }),
  )
}

test('[web-homework/R17-S13] The total leaves the header with the student who held all of it', async () => {
  // given
  let requests = 0
  const count = held()
  backend({
    [LIST]: () => page([anna, boris]),
    [COUNTS]: () => (requests++ === 0 ? json(counts(2)) : count.handler()),
    'DELETE teacher/students/10': () => new Response(null, { status: 204 }),
  })
  open()
  await screen.findByRole('link', { name: linkName(2) })

  // when
  await removeAnna()

  // then
  await waitFor(() => expect(headerTotal()).toBeNull())
  expect(screen.getByText('Boris Ivanov')).toBeTruthy()
})

test('[web-homework/R17-S14] A 401 of the count request ends the session', async () => {
  // given
  const count = held()
  backend({ [LIST]: () => page([anna]), [COUNTS]: count.handler })
  open()
  await screen.findByText('Anna Smith')

  // when
  await count.release(problem(401, 'UNAUTHENTICATED'))

  // then
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
  expect(screen.queryByText('Anna Smith')).toBeNull()
})

test('[web-homework/R17-S14] A 403 of the count request checks who is signed in and keeps the list', async () => {
  // given
  backend({
    [LIST]: () => page([anna]),
    [COUNTS]: () => problem(403, 'FORBIDDEN'),
  })

  // when
  open()

  // then
  expect(await screen.findByText(FAILED)).toBeTruthy()
  expect(calls('GET me')).toHaveLength(2)
  expect(screen.getByText('Anna Smith')).toBeTruthy()
  expect(window.location.pathname).toBe('/teacher/students')
})

test.each([
  ['a visitor', null],
  ['a student', { ...teacherUser, role: 'STUDENT' }],
  ['an admin', { ...teacherUser, role: 'ADMIN' }],
])(
  '[web-homework/R17-S15] Only a teacher asks for the counts: %s',
  async (_, user) => {
    // given
    backend({}, user)

    // when
    open()
    await screen.findByRole('heading', { level: 1 })
    await flush()

    // then
    expect(calls(COUNTS)).toHaveLength(0)
    expect(calls(LIST)).toHaveLength(0)
  },
)

test('[web-homework/R17-S15] Only the Students page asks, and the rail has no marker', async () => {
  // given a teacher with homework waiting on another page of the rail
  backend({ [LIST]: () => page([anna]), [COUNTS]: () => json(counts(2)) })
  const rail = () =>
    within(screen.getByRole('navigation', { name: en.rail.label }))
  const items = () =>
    rail()
      .getAllByRole('link')
      .map((link) => link.textContent)

  // when
  open('/teacher')
  await screen.findByRole('heading', { level: 1, name: en.rail.courses })
  await flush()

  // then
  expect(calls(COUNTS)).toHaveLength(0)
  const before = items()

  // and on the Students page the items carry no count or marker
  fireEvent.click(rail().getByRole('link', { name: en.rail.students }))
  await screen.findByRole('link', { name: linkName(2) })
  expect(items()).toEqual(before)
  expect(items().join(' ')).not.toMatch(/\d|waiting/)
})

test('[web-homework/R18-S1] The counts read in Russian', async () => {
  // given the Russian UI, two students and 1000 homework in one course
  await setUiLanguage('ru')
  const russian = (value: number) => new Intl.NumberFormat('ru').format(value)
  expect(russian(1000)).not.toBe('1000')
  const students = [student('10', 'Анна Иванова'), student('11', 'Борис Орлов')]
  backend({
    [LIST]: () => page(students),
    [COUNTS]: () =>
      json({
        total: 1003,
        students: [
          entry('10', course('c1', 'Литература 9 класс', 1000)),
          entry(
            '11',
            course('c1', 'Литература 9 класс', 1),
            course('c2', 'English B1', 2),
          ),
        ],
      }),
  })

  // when
  open()

  // then Анна has one link
  const anna = await screen.findByRole('link', {
    name: `Задания на проверке: ${russian(1000)}, Анна Иванова`,
  })
  expect(anna.textContent).toBe(`Задания на проверке: ${russian(1000)}`)

  // and Борис has a line and one link per course, the titles unchanged
  const cell = within(row('Борис Орлов'))
  expect(cell.getByText('Задания на проверке: 3').closest('a')).toBeNull()
  const links = nameCell('Борис Орлов').getAllByRole('link')
  expect(cell.getAllByRole('link')).toEqual([
    ...links,
    cell.getByRole('link', { name: 'Словарь: Борис Орлов' }),
  ])
  expect(links.map((link) => link.textContent)).toEqual([
    'Литература 9 класс: 1',
    'English B1: 2',
  ])
  expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
    'Литература 9 класс: 1, задания на проверке, Борис Орлов',
    'English B1: 2, задания на проверке, Борис Орлов',
  ])

  // and the header reads the total
  const total = header().getByText(/Задания на проверке/)
  expect(total.textContent).toBe(`Задания на проверке: ${russian(1003)}`)

  // and in the second run the failure line is Russian
  cleanup()
  fetchMock.mockReset()
  backend({
    [LIST]: () => page(students),
    [COUNTS]: () => problem(500, 'INTERNAL_ERROR'),
  })
  open()
  expect(
    await screen.findByText('Не удалось загрузить число заданий на проверке.'),
  ).toBeTruthy()
})
