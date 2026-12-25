import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { waitForFocus } from '../test-focus'
import { setWide } from '../test-viewport'
import { icons, type IconName } from '../ui/icons'
import badgeStyles from '../ui/StatusBadge.module.css'

// jsdom has no layout: the menu's placement would find its opener off screen.
vi.mock('../ui/overlayPosition', async (importActual) => ({
  ...(await importActual<typeof import('../ui/overlayPosition')>()),
  watchOverlayPosition: () => () => {},
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  // only the clock of Date is faked, so `waitFor` and `findBy*` keep their timers
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-03-10T12:00:00Z'))
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

type Handler = () => Promise<Response> | Response

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function user(role: string) {
  return Response.json({
    id: '1',
    name: 'Sam Student',
    email: 's@example.com',
    role,
    timeZone: 'UTC',
    nativeLanguage: 'en',
  })
}

function pending() {
  let finish!: (response: Response) => void
  const promise = new Promise<Response>((resolve) => {
    finish = resolve
  })
  return { promise, finish }
}

let nextId = 0
function homework(fields: Record<string, unknown> = {}) {
  nextId += 1
  return {
    id: String(nextId),
    courseId: '7',
    courseTitle: 'Basic English',
    title: 'Week 1',
    dueDate: null,
    status: 'new',
    createdAt: '2026-03-09T12:00:00Z',
    itemCount: 5,
    answeredCount: 3,
    ...fields,
  }
}

const list =
  (...entries: unknown[]) =>
  () =>
    Response.json(entries)
const none = list()
const failing = () => problem(500, 'INTERNAL_ERROR')

// Answers each API path; anything else is a 401 problem.
function backend(
  answer: Handler,
  routes: Record<string, Handler> = {},
  role = 'STUDENT',
) {
  const all: Record<string, Handler> = {
    me: () => user(role),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/homework': answer,
    'student/courses': () => Response.json([]),
    'student/teachers': () => Response.json([]),
    ...routes,
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler ? handler() : problem(401, 'UNAUTHENTICATED'),
    )
  })
}

function calls() {
  return fetchMock.mock.calls.filter(
    (call) => String(call[0]).split('?')[0] === '/api/student/homework',
  )
}

function open(path = '/student/homework', wide = true) {
  setWide(wide)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const heading = (name: string) => screen.findByRole('heading', { name })
const tryAgain = () =>
  screen.getByRole('button', { name: en.ui.tryAgain }) as HTMLButtonElement
const main = () => screen.getByRole('main')
const rows = async (copy = en) =>
  within(
    await screen.findByRole('list', { name: copy.studentHomework.listLabel }),
  ).getAllByRole('listitem')

// The icon drawn in a badge, compared with the named icon of the set.
function iconMarkup(name: IconName) {
  const Icon = icons[name]
  const view = render(<Icon size="small" />)
  const markup = view.container.innerHTML
  view.unmount()
  return markup
}

test('[web-homework/R11-S1] The homework is listed in the order of the backend', async () => {
  for (const wide of [true, false]) {
    // given an order that is neither alphabetical nor by due date
    backend(
      list(
        homework({ title: 'Week 2', dueDate: '2026-04-01' }),
        homework({ title: 'Week 3', dueDate: '2026-05-01' }),
        homework({ title: 'Week 1', courseTitle: 'English B1' }),
      ),
    )
    const view = open('/student', wide)
    await heading(en.cabinet.student)

    // when
    fireEvent.click(
      within(screen.getByRole('navigation', { name: en.rail.label })).getByRole(
        'link',
        { name: en.rail.homework },
      ),
    )

    // then
    const title = await heading('Homework')
    const found = await rows()
    expect(document.activeElement).toBe(title)
    expect(found.map((row) => row.textContent)).toEqual([
      'Week 2Basic EnglishDue April 1, 2026New',
      'Week 3Basic EnglishDue May 1, 2026New',
      'Week 1English B1New',
    ])
    expect(calls()).toHaveLength(1)
    // the whole text of each row is asserted above: no item or answer count (5, 3)
    for (const row of found) {
      expect(within(row).getAllByRole('link')).toHaveLength(1)
    }
    expect(main().querySelectorAll('a')).toHaveLength(found.length)
    expect(main().querySelector('button, input, select, nav')).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R11-S2] Each status has its icon and word', async () => {
  backend(
    list(
      homework({ status: 'new' }),
      homework({ status: 'on review' }),
      homework({ status: 'returned' }),
      homework({ status: 'completed' }),
    ),
  )
  open()
  const found = await rows()
  const expected = [
    ['New', 'todo', 'neutral'],
    ['On review', 'send', 'neutral'],
    ['Returned', 'todo', 'neutral'],
    ['Completed', 'right', 'success'],
  ] as const
  expect(found).toHaveLength(expected.length)
  for (const [index, [word, icon, tone]] of expected.entries()) {
    const badge = within(found[index]).getByText(word)
    expect(badge.className, word).toContain(badgeStyles[tone])
    const svg = badge.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden'), word).toBe('true')
    expect(svg.outerHTML, word).toBe(iconMarkup(icon))
  }
})

test('[web-homework/R11-S3] A homework without a title is called by its created date', async () => {
  backend(list(homework({ title: null })))
  open()
  const [row] = await rows()
  expect(row.textContent).toBe('Homework of March 9, 2026Basic EnglishNew')
  expect(
    within(row).getByRole('link', { name: 'Homework of March 9, 2026' }),
  ).toBeTruthy()
})

test('[web-homework/R11-S4] The due date is shown as a long date, and only when there is one', async () => {
  backend(
    list(
      homework({ dueDate: '2026-03-20' }),
      homework({ title: 'Week 2', dueDate: null }),
    ),
  )
  open()
  const [first, second] = await rows()
  expect(within(first).getByText('Due March 20, 2026')).toBeTruthy()
  expect(second.textContent).toBe('Week 2Basic EnglishNew')
})

test('[web-homework/R11-S5] Overdue is said only while the student still has to act', async () => {
  vi.setSystemTime(new Date('2026-03-21T12:00:00Z'))
  backend(
    list(
      ...['new', 'returned', 'on review', 'completed'].map((status) =>
        homework({ status, dueDate: '2026-03-20' }),
      ),
    ),
  )
  open()
  const found = await rows()
  for (const row of found.slice(0, 2)) {
    expect(
      within(row).getByText('Overdue: was due March 20, 2026'),
    ).toBeTruthy()
    expect(within(row).queryByText('Due March 20, 2026')).toBeNull()
  }
  for (const row of found.slice(2)) {
    expect(within(row).getByText('Due March 20, 2026')).toBeTruthy()
    expect(row.textContent).not.toContain('Overdue')
  }
})

test('[web-homework/R11-S6] The due day itself is not overdue', async () => {
  vi.setSystemTime(new Date('2026-03-20T23:30:00Z'))
  backend(
    list(
      homework({ dueDate: '2026-03-20' }),
      homework({ status: 'returned', dueDate: '2026-03-20' }),
    ),
  )
  open()
  const found = await rows()
  expect(found).toHaveLength(2)
  for (const row of found) {
    expect(within(row).getByText('Due March 20, 2026')).toBeTruthy()
    expect(row.textContent).not.toContain('Overdue')
  }
})

test('[web-homework/R11-S8] A row holds one link, named by its title', async () => {
  const entries = ['new', 'on review', 'returned', 'completed'].map((status) =>
    homework({ status }),
  )
  const opened = entries[2]
  const detail = vi.fn(() =>
    Response.json({
      ...opened,
      teacherName: 'Anna',
      instruction: null,
      sentAt: '2026-03-09T13:00:00Z',
      reviewComment: null,
      reviewCommentAt: null,
      items: [],
    }),
  )
  backend(list(...entries), { [`student/homework/${opened.id}`]: detail })
  open()
  const found = await rows()
  expect(found).toHaveLength(entries.length)
  for (const [index, row] of found.entries()) {
    const link = within(row).getByRole('link', { name: 'Week 1' })
    expect(within(row).getAllByRole('link')).toHaveLength(1)
    expect(link.getAttribute('href')).toBe(
      `/student/homework/${entries[index].id}`,
    )
    expect(within(row).queryByRole('button')).toBeNull()
  }

  // the title opens its homework; the rest of the row is proven with layout (Playwright)
  fireEvent.click(within(found[2]).getByRole('link'))
  expect(await screen.findByText(en.homeworkPage.empty)).toBeTruthy()
  expect(detail).toHaveBeenCalledTimes(1)
})

test('[web-homework/R11-S9] A student with no homework sees a text', async () => {
  backend(none)
  open()
  const text = await screen.findByText(
    'You have no homework yet. Your teacher gives it.',
  )
  expect(text.tagName).toBe('P')
  expect(within(main()).queryByRole('list')).toBeNull()
  expect(within(main()).queryByRole('button')).toBeNull()
})

test('[web-homework/R11-S10] The homework is loading', async () => {
  const held = pending()
  backend(() => held.promise)
  open()
  await heading(en.rail.homework)
  expect(await within(main()).findByText('Loading…')).toBeTruthy()
  expect(within(main()).queryByRole('list')).toBeNull()
  expect(screen.queryByText(en.studentHomework.empty)).toBeNull()
  held.finish(none())
  expect(await screen.findByText(en.studentHomework.empty)).toBeTruthy()
  expect(screen.queryByText('Loading…')).toBeNull()
})

test('[web-homework/R11-S11] The homework fails to load and Try again works', async () => {
  for (const answer of [list(homework()), none]) {
    // given a failed first load
    backend(failing)
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Your homework could not be loaded.')
    expect(alert.contains(tryAgain())).toBe(false)
    expect(tryAgain().className).toContain('secondary')
    expect(within(main()).queryByRole('list')).toBeNull()

    // when the retry is pending
    let held = pending()
    backend(() => held.promise)
    tryAgain().focus()
    fireEvent.click(tryAgain())

    // then
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBe('true'),
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(tryAgain().disabled).toBe(false)
    expect(document.activeElement).toBe(tryAgain())
    const sent = calls().length
    fireEvent.click(tryAgain())
    expect(calls()).toHaveLength(sent)

    // when the retry fails
    held.finish(failing())
    await waitFor(() =>
      expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(document.activeElement).toBe(tryAgain())

    // when the next one succeeds
    held = pending()
    backend(() => held.promise)
    fireEvent.click(tryAgain())
    held.finish(answer())

    // then the list or the empty text, and focus on the h1
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(
      answer === none
        ? screen.queryByText(en.studentHomework.empty)
        : screen.queryByRole('list', {
            name: en.studentHomework.listLabel,
          }),
    ).toBeTruthy()
    await waitForFocus(() =>
      screen.getByRole('heading', { name: en.rail.homework }),
    )
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R11-S12] A retry leaves focus where the student moved it', async () => {
  for (const answer of [list(homework()), failing]) {
    // given a failed load and a held retry
    backend(failing)
    const view = open()
    await screen.findByRole('alert')
    const held = pending()
    backend(() => held.promise)
    tryAgain().focus()
    fireEvent.click(tryAgain())

    // when
    const teachers = within(
      screen.getByRole('navigation', { name: en.rail.label }),
    ).getByRole('link', { name: en.rail.teachers })
    teachers.focus()
    held.finish(answer())

    // then
    if (answer === failing) {
      await waitFor(() =>
        expect(tryAgain().getAttribute('aria-disabled')).toBeNull(),
      )
      expect(screen.getByRole('alert')).toBeTruthy()
    } else {
      await rows()
    }
    expect(document.activeElement).toBe(teachers)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R11-S13] An unusable response is a load error', async () => {
  const good = homework()
  const bodies: [string, unknown][] = [
    ['not a list', { items: [] }],
    ['a null entry', [good, null]],
    ['no id', [good, homework({ id: '' })]],
    ['a courseTitle', [good, homework({ courseTitle: 5 })]],
    ['a title', [good, homework({ title: 5 })]],
    ['a due date', [good, homework({ dueDate: 'soon' })]],
    ['month 13', [good, homework({ dueDate: '2026-13-01' })]],
    ['February 30', [good, homework({ dueDate: '2026-02-30' })]],
    ['a status', [good, homework({ status: 'done' })]],
    ['no createdAt', [good, homework({ createdAt: undefined })]],
    ['a createdAt', [good, homework({ createdAt: 'today' })]],
  ]
  for (const [name, body] of bodies) {
    backend(() => Response.json(body))
    const view = open()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent, name).toBe(en.studentHomework.loadFailed)
    expect(tryAgain()).toBeTruthy()
    expect(screen.queryByText(en.studentHomework.empty), name).toBeNull()
    expect(within(main()).queryByRole('list'), name).toBeNull()
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R11-S14] Only a student reaches the page, and a session end is handled', async () => {
  for (const [role, landing] of [
    ['ADMIN', en.rail.teachers],
    ['TEACHER', en.rail.courses],
  ] as const) {
    backend(none, {}, role)
    const view = open()
    await heading(landing)
    expect(calls(), role).toHaveLength(0)
    view.unmount()
    fetchMock.mockReset()
  }

  // a signed-out visitor goes to the login page
  backend(none, { me: () => problem(401, 'UNAUTHENTICATED') })
  const view = open()
  await heading(en.login.title)
  expect(calls()).toHaveLength(0)
  view.unmount()
  fetchMock.mockReset()

  // a student whose retry gets 401
  backend(failing)
  open()
  await screen.findByRole('alert')
  backend(() => problem(401, 'UNAUTHENTICATED'), {
    me: () => problem(401, 'UNAUTHENTICATED'),
  })
  fireEvent.click(tryAgain())
  await heading(en.login.title)
  expect(await screen.findByText(en.login.sessionEnded)).toBeTruthy()
})

test('[web-homework/R11-S15] A failed Log out shows the banner on the page', async () => {
  for (const wide of [true, false]) {
    backend(list(homework()), {
      'auth/logout': () => problem(500, 'INTERNAL_ERROR'),
    })
    const view = open('/student/homework', wide)
    const title = await heading(en.rail.homework)
    await rows()
    const trigger = await screen.findByRole('button', {
      name: en.header.profile,
    })

    fireEvent.click(trigger)
    fireEvent.click(
      within(screen.getByRole('menu')).getByRole('menuitem', {
        name: en.header.logout,
      }),
    )

    const alert = await within(main()).findByRole('alert')
    expect(alert.textContent).toBe(en.header.logoutError)
    expect(
      title.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    await waitForFocus(trigger)
    view.unmount()
    fetchMock.mockReset()
  }
})

test('[web-homework/R12-S1] The list reads in Russian', async () => {
  vi.setSystemTime(new Date('2026-03-21T12:00:00Z'))
  await setUiLanguage('ru')
  const title = 'Past Simple'
  const course = 'English for beginners'
  const entry = (fields: Record<string, unknown>) =>
    homework({ title, courseTitle: course, ...fields })
  backend(
    list(
      entry({ dueDate: '2026-03-20' }),
      entry({ status: 'on review' }),
      entry({ status: 'returned', title: null }),
      entry({ status: 'completed', dueDate: '2026-03-20' }),
    ),
  )
  open()
  await heading('Задания')
  const found = await rows(ru)
  expect(screen.getByRole('list', { name: 'Ваши задания' })).toBeTruthy()
  for (const [index, word] of [
    'Новое',
    'На проверке',
    'Возвращено',
    'Выполнено',
  ].entries()) {
    expect(within(found[index]).getByText(word)).toBeTruthy()
    expect(within(found[index]).getByText(course)).toBeTruthy()
  }
  expect(
    within(found[0]).getByText('Просрочено. Срок: 20 марта 2026 г.'),
  ).toBeTruthy()
  expect(within(found[3]).getByText('Срок: 20 марта 2026 г.')).toBeTruthy()
  expect(within(found[2]).getByText('Задание от 9 марта 2026 г.')).toBeTruthy()
  for (const index of [0, 1, 3]) {
    expect(within(found[index]).getByText(title)).toBeTruthy()
  }
})

test('[web-homework/R12-S2] The loading, empty and error states read in Russian', async () => {
  await setUiLanguage('ru')
  const held = pending()
  backend(() => held.promise)
  const view = open()
  expect(await screen.findByText('Загрузка…')).toBeTruthy()
  held.finish(none())
  expect(
    await screen.findByText('Заданий пока нет. Их даёт учитель.'),
  ).toBeTruthy()
  view.unmount()

  backend(failing)
  open()
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Не удалось загрузить задания.')
  expect(screen.getByRole('button', { name: 'Повторить попытку' })).toBeTruthy()
})
