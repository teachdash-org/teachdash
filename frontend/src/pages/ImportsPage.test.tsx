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
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../App'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import badgeStyles from '../ui/StatusBadge.module.css'
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  // jsdom has no layout: the bottom pager scrolls the list into view.
  HTMLElement.prototype.scrollIntoView = vi.fn()
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.history.pushState({}, '', '/')
})

const teacher = {
  id: '1',
  name: 'Tina Teacher',
  email: 'tina@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

const LIMITS = {
  types: [{ contentType: 'image/jpeg', maxBytes: 10_000_000 }],
  quotaBytes: 500_000_000,
  usedBytes: 0,
  maxImports: 100,
  usedImports: 0,
  retentionDays: 30,
}

type Item = ReturnType<typeof item>

function item(n: number, over: Record<string, unknown> = {}) {
  return {
    id: `i${n}`,
    contentType: 'image/jpeg',
    status: 'ready',
    pageCount: 1,
    createdAt: new Date(Date.UTC(2026, 2, 1, 10, 0, n)).toISOString(),
    expiresAt: '2026-03-31T10:00:00Z',
    ...over,
  }
}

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

function held() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

type Answer = Response | Promise<Response>

type Backend = {
  list: (page: number) => Answer
  remove?: () => Answer
  limits?: () => Answer
}

function backend({ list, remove, limits }: Backend) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const [path, search] = url.replace('/api/', '').split('?')
    const method = init?.method ?? 'GET'
    if (path === 'me') return Promise.resolve(json(teacher))
    if (path === 'teacher/imports/limits') {
      return Promise.resolve(limits ? limits() : json(LIMITS))
    }
    if (path === 'teacher/imports' && method === 'GET') {
      const page = Number(new URLSearchParams(search).get('page'))
      return Promise.resolve(list(page))
    }
    if (method === 'DELETE' && remove) return Promise.resolve(remove())
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

const page = (items: Item[], total = items.length) => json({ items, total })

function requests(method: string, pattern: RegExp) {
  return fetchMock.mock.calls
    .filter(
      (call) =>
        ((call[1] as RequestInit | undefined)?.method ?? 'GET') === method &&
        pattern.test(String(call[0])),
    )
    .map((call) => String(call[0]))
}
const listReads = () => requests('GET', /\/teacher\/imports\?/)
const limitReads = () => requests('GET', /\/imports\/limits$/)
const deletes = () => requests('DELETE', /./)

function open(path = '/teacher/imports') {
  window.history.pushState({}, '', path)
  return render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
}

const heading = () => screen.getByRole('heading', { level: 1 })
// Where focus goes when its place is gone. "Choose file" comes with the upload part; while
// there is no such button the h1 takes its place.
const home = heading

function time(iso: string, language = 'en') {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(iso))
}
const longDate = (iso: string, language = 'en') =>
  new Intl.DateTimeFormat(language, { dateStyle: 'long' }).format(new Date(iso))

const plain = (text: string | null | undefined) =>
  (text ?? '').replace(/\s+/g, ' ')

const linkOf = (row: Item) =>
  screen.getByRole<HTMLAnchorElement>('link', { name: time(row.createdAt) })
const queryLinkOf = (row: Item) =>
  screen.queryByRole('link', { name: time(row.createdAt) })
const findLinkOf = (row: Item) =>
  screen.findByRole<HTMLAnchorElement>('link', { name: time(row.createdAt) })
const deleteName = (row: Item) =>
  en.imports.delete.actionFor.replace('{{date}}', time(row.createdAt))
const deleteOf = (row: Item) =>
  screen.getByRole('button', { name: deleteName(row) })

describe('the list', () => {
  const rows = [
    item(10, {
      contentType: 'application/pdf',
      status: 'processing',
      pageCount: null,
      createdAt: '2026-03-02T09:15:05Z',
    }),
    item(11, {
      contentType: 'application/pdf',
      pageCount: 12,
      createdAt: '2026-03-02T09:15:40Z',
    }),
    item(2),
    item(1, {
      contentType: 'application/pdf',
      status: 'failed',
      pageCount: null,
    }),
  ]

  test.each([
    ['en', en, ['PDF', 'PDF, 12 pages', 'Image, 1 page', 'PDF']],
    ['ru', ru, ['PDF', 'PDF, 12 страниц', 'Изображение, 1 страница', 'PDF']],
  ])(
    '[web-import/R2-S1] the rows show date, contents, status, expiry and "Delete" (%s)',
    async (language, copy, contents) => {
      await i18next.changeLanguage(language)
      setWide(true)
      backend({ list: () => page(rows) })
      open('/teacher/imports?courseId=c1&lessonId=l1')

      const table = await screen.findByRole('table', {
        name: copy.imports.list.label,
      })
      const shown = within(table).getAllByRole('row').slice(1)
      expect(shown).toHaveLength(4)

      const statuses = ['processing', 'ready', 'ready', 'failed'] as const
      shown.forEach((element, at) => {
        const row = within(element)
        const data = rows[at]
        const date = time(data.createdAt, language)
        const link = row.getByRole('link', { name: date })
        expect(link.getAttribute('href')).toBe(
          `/teacher/imports/${data.id}?courseId=c1&lessonId=l1`,
        )
        expect(row.getByText(contents[at], { exact: true })).toBeTruthy()
        const badge = row.getByText(copy.imports.status[statuses[at]], {
          exact: true,
        })
        const box = badge.closest(`.${badgeStyles.badge}`)
        expect(box?.querySelector('svg')).toBeTruthy()
        expect(plain(element.textContent)).toContain(
          plain(
            copy.imports.list.expires.replace(
              '{{date}}',
              longDate(data.expiresAt, language),
            ),
          ),
        )
        expect(
          row.getByRole('button', {
            name: copy.imports.delete.actionFor.replace('{{date}}', date),
          }),
        ).toBeTruthy()
      })
      // Two files of one minute are told apart by the seconds.
      expect(time(rows[0].createdAt, language)).not.toBe(
        time(rows[1].createdAt, language),
      )
      // The way back to the lesson the teacher came from.
      expect(
        screen
          .getByRole('link', { name: copy.imports.back })
          .getAttribute('href'),
      ).toBe('/teacher/courses/c1/lessons/l1')
    },
  )

  test('[web-import/R2-S2] "Loading…" while the list is read, then the empty text with no table and no pager', async () => {
    const answer = held()
    backend({ list: () => answer.promise })
    open()

    // The page's own "Loading…", not the one of the session read before it.
    await screen.findByRole('heading', { name: en.imports.title })
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await act(async () => answer.resolve(page([])))
    expect(await screen.findByText(en.imports.list.empty)).toBeTruthy()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull()
  })

  test.each([
    ['a failed request', () => problem(500, 'INTERNAL_ERROR')],
    ['an unknown status', () => page([item(1, { status: 'queued' }) as Item])],
  ])(
    '[web-import/R2-S2] %s shows an alert whose "Try again" reads the list again and hands on the focus',
    async (_case, first) => {
      let answer: () => Response = first
      backend({ list: () => answer() })
      open()

      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toBe(en.imports.list.loadFailed)
      expect(screen.queryByRole('table')).toBeNull()

      answer = () => page([item(1)])
      const retry = screen.getByRole('button', { name: en.ui.tryAgain })
      retry.focus()
      fireEvent.click(retry)
      expect(await findLinkOf(item(1))).toBeTruthy()
      expect(listReads()).toHaveLength(2)
      expect(screen.queryByRole('alert')).toBeNull()
      await waitForFocus(home)
    },
  )

  const many = Array.from({ length: 41 }, (_, at) => item(at + 1))
  const paged = (number: number) =>
    page(many.slice(number * 20, number * 20 + 20), 41)

  const pagers = () => screen.getAllByRole('navigation', { name: 'Pages' })
  const pagerButton = (at: number, name: 'previous' | 'next') =>
    within(pagers()[at]).getByRole('button', {
      name: en.adminTeachers.pager[name],
    })
  const params = () =>
    Object.fromEntries(new URLSearchParams(window.location.search))

  test('[web-import/R2-S3] the pager and Back read pages of 20, announced, with the query parameters kept', async () => {
    backend({ list: paged })
    open('/teacher/imports?courseId=c1&lessonId=l1')
    await findLinkOf(many[0])
    expect(listReads()[0]).toContain('page=0&size=20')

    const table = screen.getByRole('table')
    expect(pagers()).toHaveLength(2)
    expect(
      pagers()[0].compareDocumentPosition(table) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      table.compareDocumentPosition(pagers()[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // No count beside the h1.
    const header = screen.getByRole('main').firstElementChild!
    expect(header.contains(heading())).toBe(true)
    expect(header.textContent).toContain(en.imports.title)
    expect(header.textContent).not.toContain('41')

    fireEvent.click(pagerButton(0, 'next'))
    await findLinkOf(many[20])
    expect(listReads()[1]).toContain('page=1&size=20')
    expect(params()).toEqual({ courseId: 'c1', lessonId: 'l1', page: '2' })
    expect(statusTexts()).toContain('Page 2 of 3')

    act(() => window.history.back())
    await findLinkOf(many[0])
    expect(params()).toEqual({ courseId: 'c1', lessonId: 'l1' })
    expect(queryLinkOf(many[20])).toBeNull()
  })

  test('[web-import/R2-S3] a page past the end shows the last one, and a disabled pager button hands on the focus', async () => {
    backend({ list: paged })
    open('/teacher/imports?courseId=c1&page=9')
    await findLinkOf(many[40])
    expect(params()).toEqual({ courseId: 'c1', page: '3' })

    fireEvent.click(pagerButton(0, 'previous'))
    await findLinkOf(many[20])
    const next = pagerButton(0, 'next')
    next.focus()
    fireEvent.click(next)
    await findLinkOf(many[40])
    await waitForFocus(() => pagerButton(0, 'previous'))
  })

  test.each([
    ['a failed read', () => problem(500, 'INTERNAL_ERROR'), 'retry'],
    ['a read with one page', () => page([many[0]]), 'home'],
  ])(
    '[web-import/R2-S3] a focused pager that disappears after %s hands on the focus',
    async (_case, after, target) => {
      let failing = false
      backend({ list: (number) => (failing ? after() : paged(number)) })
      open('/teacher/imports?page=2')
      await findLinkOf(many[20])

      failing = true
      const previous = pagerButton(1, 'previous')
      previous.focus()
      fireEvent.click(previous)

      await waitFor(() =>
        expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull(),
      )
      await waitForFocus(
        target === 'retry'
          ? () => screen.getByRole('button', { name: en.ui.tryAgain })
          : home,
      )
    },
  )
})

describe('delete', () => {
  const rows = [item(1), item(2), item(3)]
  const dialog = () =>
    screen.getByRole('dialog', { name: en.imports.delete.title })
  const confirm = () =>
    within(dialog()).getByRole('button', { name: en.imports.delete.confirm })

  // The list as the server has it: a deleted row is gone from the next read.
  function server(items: Item[], options: Partial<Backend> = {}) {
    let left = items
    let deleting: Item | undefined
    backend({
      list: () => page(left),
      remove: () => {
        left = left.filter((row) => row !== deleting)
        return new Response(null, { status: 204 })
      },
      ...options,
    })
    return async (row: Item) => {
      deleting = row
      await findLinkOf(row)
      fireEvent.click(deleteOf(row))
    }
  }

  test('[web-import/R2-S4] "Delete" asks first, then sends one request and removes the row', async () => {
    const answer = held()
    let left = rows
    backend({ list: () => page(left), remove: () => answer.promise })
    open()
    await findLinkOf(rows[1])
    const opener = deleteOf(rows[1])
    opener.focus()
    fireEvent.click(opener)

    expect(within(dialog()).getByText(en.imports.delete.body)).toBeTruthy()
    const keep = within(dialog()).getByRole('button', {
      name: en.imports.delete.keep,
    })
    const buttons = within(dialog()).getAllByRole('button')
    expect(buttons.indexOf(keep)).toBeLessThan(buttons.indexOf(confirm()))
    await waitForFocus(keep)
    fireEvent.click(keep)
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitForFocus(opener)
    expect(deletes()).toHaveLength(0)

    fireEvent.click(opener)
    const button = confirm()
    fireEvent.click(button)
    expect(button.textContent).toContain(en.imports.delete.confirming)
    fireEvent.click(button)
    expect(deletes()).toEqual(['/api/teacher/imports/i2'])
    expect(limitReads()).toHaveLength(1)

    left = [rows[0], rows[2]]
    await act(async () => answer.resolve(new Response(null, { status: 204 })))
    await waitFor(() => expect(queryLinkOf(rows[1])).toBeNull())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(statusTexts()).toContain(en.imports.list.deleted)
    await waitFor(() => expect(listReads()).toHaveLength(2))
    expect(limitReads()).toHaveLength(2)
    await waitForFocus(() => linkOf(rows[2]))
  })

  test('[web-import/R2-S4] after the last row is deleted, focus is on the previous row’s link', async () => {
    const remove = server(rows)
    open()
    await remove(rows[2])
    fireEvent.click(confirm())
    await waitFor(() => expect(queryLinkOf(rows[2])).toBeNull())
    await waitForFocus(() => linkOf(rows[1]))
  })

  test.each([
    ['the limits read', () => json(LIMITS), () => home()],
    ['the limits failed', () => problem(500, 'INTERNAL_ERROR'), heading],
  ])(
    '[web-import/R2-S4] after the only row is deleted, with %s, focus is not left on the body',
    async (_case, limits, target) => {
      const remove = server([rows[0]], { limits })
      open()
      await remove(rows[0])
      fireEvent.click(confirm())
      expect(await screen.findByText(en.imports.list.empty)).toBeTruthy()
      await waitForFocus(target)
    },
  )

  test('[web-import/R2-S5] a file that is already gone leaves the list with a banner', async () => {
    let left = rows
    backend({
      list: () => page(left),
      remove: () => {
        left = rows.slice(1)
        return problem(404, 'NOT_FOUND')
      },
    })
    open()
    await findLinkOf(rows[0])
    fireEvent.click(deleteOf(rows[0]))
    fireEvent.click(confirm())

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(queryLinkOf(rows[0])).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe(en.imports.list.gone)
    await waitFor(() => expect(listReads()).toHaveLength(2))
    await waitForFocus(() => linkOf(rows[1]))
  })

  test.each([
    [
      'a network error',
      () => Promise.reject(new TypeError('offline')),
      en.errors.generic,
    ],
    ['a 500', () => problem(500, 'INTERNAL_ERROR'), en.errors.INTERNAL_ERROR],
  ])(
    '[web-import/R2-S6] %s is shown in the dialog, which stays open, and the row stays',
    async (_case, fail, text) => {
      backend({ list: () => page(rows), remove: fail })
      open()
      await findLinkOf(rows[0])
      fireEvent.click(deleteOf(rows[0]))
      fireEvent.click(confirm())

      const alert = await within(dialog()).findByRole('alert')
      expect(alert.textContent).toBe(text)
      expect(linkOf(rows[0])).toBeTruthy()
      expect(listReads()).toHaveLength(1)
    },
  )

  test('[web-import/R2-S7] deleting the last row of the last page shows page 1', async () => {
    let left = Array.from({ length: 21 }, (_, at) => item(at + 1))
    const last = left[20]
    backend({
      list: (number) =>
        page(left.slice(number * 20, number * 20 + 20), left.length),
      remove: () => {
        left = left.slice(0, 20)
        return new Response(null, { status: 204 })
      },
    })
    open('/teacher/imports?courseId=c1&page=2')
    await findLinkOf(last)
    const entries = window.history.length
    fireEvent.click(deleteOf(last))
    fireEvent.click(confirm())

    await findLinkOf(left[0])
    expect(window.location.search).toBe('?courseId=c1')
    // Replaced, not pushed.
    expect(window.history.length).toBe(entries)
    expect(screen.queryByText(en.imports.list.empty)).toBeNull()
    expect(statusTexts()).toContain(en.imports.list.deleted)
    await waitForFocus(home)
  })
})

describe('following a processing row', () => {
  const waiting = item(1, {
    contentType: 'application/pdf',
    status: 'processing',
    pageCount: null,
  })
  const done = item(2)

  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

  let hidden = false

  function setHidden(value: boolean) {
    hidden = value
    return act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    })
  }

  async function follow(list: () => Answer) {
    vi.useFakeTimers()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    backend({ list })
    const view = open()
    await pass(0)
    expect(linkOf(waiting)).toBeTruthy()
    expect(listReads()).toHaveLength(1)
    return view
  }

  const announced = (status: string) =>
    plain(
      en.imports.list.statusChanged
        .replace('{{date}}', time(waiting.createdAt))
        .replace('{{status}}', status),
    )

  test.each([
    ['ready', en.imports.status.ready],
    ['failed', en.imports.status.failed],
  ])(
    '[web-import/R2-S8] the page is read 3 s after each answer until the row is %s, which is announced once',
    async (status, name) => {
      let answer: () => Answer = () => page([waiting, done])
      await follow(() => answer())

      await pass(2999)
      expect(listReads()).toHaveLength(1)
      await pass(1)
      expect(listReads()).toHaveLength(2)
      expect(listReads()[1]).toBe(listReads()[0])

      const slow = held()
      answer = () => slow.promise
      await pass(3000)
      await pass(10_000)
      expect(listReads()).toHaveLength(3)
      expect(screen.queryByText(en.ui.loading)).toBeNull()
      expect(statusTexts()).toEqual([])

      await act(async () => slow.resolve(page([waiting, done])))
      expect(statusTexts()).toEqual([])
      answer = () => page([{ ...waiting, status }, done])
      await pass(3000)
      expect(listReads()).toHaveLength(4)
      expect(statusTexts().map(plain)).toEqual([announced(name)])

      await pass(20_000)
      expect(listReads()).toHaveLength(4)
    },
  )

  test('[web-import/R2-S8] a read that drops the focused row hands the focus on', async () => {
    let items = [waiting, done]
    await follow(() => page(items))
    linkOf(done).focus()

    // A newer file pushes the focused row off the page.
    items = [item(3), waiting]
    await pass(3000)

    expect(queryLinkOf(done)).toBeNull()
    expect(document.activeElement).toBe(home())
  })

  test('[web-import/R2-S8] focus on a row that stays is left where it is', async () => {
    let items = [waiting, done]
    await follow(() => page(items))
    deleteOf(done).focus()

    items = [item(3), waiting, done]
    await pass(3000)

    expect(linkOf(items[0])).toBeTruthy()
    expect(document.activeElement).toBe(deleteOf(done))
  })

  test('[web-import/R2-S9] nothing is read while the tab is hidden, and at once on return', async () => {
    await follow(() => page([waiting]))

    await setHidden(true)
    await pass(10_000)
    expect(listReads()).toHaveLength(1)

    await setHidden(false)
    expect(listReads()).toHaveLength(2)
    await pass(3000)
    expect(listReads()).toHaveLength(3)
  })

  test('[web-import/R2-S9] a tab hidden and shown during a read starts no second one', async () => {
    let answer: () => Answer = () => page([waiting])
    await follow(() => answer())
    const slow = held()
    answer = () => slow.promise
    await pass(3000)
    expect(listReads()).toHaveLength(2)

    await setHidden(true)
    await setHidden(false)
    await pass(10_000)
    expect(listReads()).toHaveLength(2)

    await act(async () => slow.resolve(page([waiting])))
    answer = () => page([waiting])
    await pass(3000)
    expect(listReads()).toHaveLength(3)
  })

  test('[web-import/R2-S9] after a failed read nothing more is read until a "Try again" succeeds', async () => {
    let answer: () => Answer = () => page([waiting])
    await follow(() => answer())
    answer = () => problem(500, 'INTERNAL_ERROR')
    await pass(3000)

    expect(screen.getByRole('alert').textContent).toBe(
      en.imports.list.loadFailed,
    )
    await pass(10_000)
    await setHidden(true)
    await setHidden(false)
    expect(listReads()).toHaveLength(2)

    const retry = () => screen.getByRole('button', { name: en.ui.tryAgain })
    fireEvent.click(retry())
    await pass(10_000)
    expect(listReads()).toHaveLength(3)

    answer = () => page([waiting])
    fireEvent.click(retry())
    await pass(0)
    expect(listReads()).toHaveLength(4)
    expect(screen.queryByRole('alert')).toBeNull()
    await pass(3000)
    expect(listReads()).toHaveLength(5)
  })

  test('[web-import/R2-S9] after the page is left, no request is sent', async () => {
    const view = await follow(() => page([waiting]))

    view.unmount()
    await pass(10_000)
    await setHidden(false)

    expect(listReads()).toHaveLength(1)
  })
})
