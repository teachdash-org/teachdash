import {
  act,
  cleanup,
  createEvent,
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
import uploadStyles from '../ui/ImportUpload.module.css'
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
// Where focus goes when its place is gone; while there is no such button, or it is
// disabled, the h1 takes its place.
const home = () =>
  screen.getByRole('button', { name: en.imports.upload.choose })

// Picks a PDF and leaves its upload unanswered.
async function startUpload() {
  const input = await waitFor(() => {
    const field = document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(field).toBeTruthy()
    return field!
  })
  fireEvent.change(input, {
    target: { files: [new File(['%PDF-1.7'], 'page.pdf')] },
  })
  await screen.findByRole('progressbar')
  expect((home() as HTMLButtonElement).disabled).toBe(true)
}

class HeldXhr {
  upload = {}
  open() {}
  setRequestHeader() {}
  send() {}
  abort() {}
}

const WITH_PDF = {
  ...LIMITS,
  types: [{ contentType: 'application/pdf', maxBytes: 10_000_000 }],
}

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
        if (language === 'en') {
          expect(plain(element.textContent)).toContain(
            plain(`Will be deleted on ${longDate(data.expiresAt, language)}`),
          )
        }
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
    // The limits are answered too: the upload part has a "Loading…" of its own.
    await screen.findByRole('button', { name: en.imports.upload.choose })
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await act(async () => answer.resolve(page([])))
    expect(await screen.findByText(en.imports.list.empty)).toBeTruthy()
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull()
  })

  test.each([
    ['a failed request', () => problem(500, 'INTERNAL_ERROR'), false],
    [
      'an unknown status',
      () => page([item(1, { status: 'queued' }) as Item]),
      false,
    ],
    [
      'a failed request with an upload running',
      () => problem(500, 'INTERNAL_ERROR'),
      true,
    ],
  ])(
    '[web-import/R2-S2] %s shows an alert whose "Try again" reads the list again and hands on the focus',
    async (_case, first, uploading) => {
      let answer: () => Response = first
      vi.stubGlobal('XMLHttpRequest', HeldXhr)
      backend({ list: () => answer(), limits: () => json(WITH_PDF) })
      open()
      if (uploading) await startUpload()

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
      await waitForFocus(uploading ? heading : home)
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

  test('[web-import/R2-S4] a delete answered after the page was left reads nothing', async () => {
    const answer = held()
    backend({ list: () => page(rows), remove: () => answer.promise })
    const view = open()
    await findLinkOf(rows[0])
    fireEvent.click(deleteOf(rows[0]))
    fireEvent.click(confirm())

    view.unmount()
    await act(async () => answer.resolve(new Response(null, { status: 204 })))

    expect(limitReads()).toHaveLength(1)
    expect(listReads()).toHaveLength(1)
  })

  test.each([
    ['the limits read', () => json(LIMITS), false, () => home()],
    ['the limits failed', () => problem(500, 'INTERNAL_ERROR'), false, heading],
    ['an upload running', () => json(WITH_PDF), true, heading],
  ])(
    '[web-import/R2-S4] after the only row is deleted, with %s, focus is not left on the body',
    async (_case, limits, uploading, target) => {
      vi.stubGlobal('XMLHttpRequest', HeldXhr)
      const remove = server([rows[0]], { limits })
      open()
      if (uploading) await startUpload()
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

  test.each([
    ['', false, () => home()],
    [' during an upload', true, heading],
  ])(
    '[web-import/R2-S7] deleting the last row of the last page%s shows page 1',
    async (_case, uploading, target) => {
      vi.stubGlobal('XMLHttpRequest', HeldXhr)
      let left = Array.from({ length: 21 }, (_, at) => item(at + 1))
      const last = left[20]
      backend({
        limits: () => json(WITH_PDF),
        list: (number) =>
          page(left.slice(number * 20, number * 20 + 20), left.length),
        remove: () => {
          left = left.slice(0, 20)
          return new Response(null, { status: 204 })
        },
      })
      open('/teacher/imports?courseId=c1&page=2')
      await findLinkOf(last)
      if (uploading) await startUpload()
      const entries = window.history.length
      fireEvent.click(deleteOf(last))
      fireEvent.click(confirm())

      await findLinkOf(left[0])
      expect(window.location.search).toBe('?courseId=c1')
      // Replaced, not pushed.
      expect(window.history.length).toBe(entries)
      expect(screen.queryByText(en.imports.list.empty)).toBeNull()
      expect(statusTexts()).toContain(en.imports.list.deleted)
      await waitForFocus(target)
    },
  )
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

  async function follow(list: () => Answer, limits?: () => Answer) {
    vi.useFakeTimers()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    backend({ list, limits })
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

  test('[web-import/R2-S8] no read is sent while another read of the list is running', async () => {
    let answer: () => Answer = () => page([waiting, done])
    vi.useFakeTimers()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    backend({
      list: () => answer(),
      remove: () => new Response(null, { status: 204 }),
    })
    open()
    await pass(0)

    // The read after a delete is held, over the time a poll is due.
    const slow = held()
    answer = () => slow.promise
    fireEvent.click(deleteOf(done))
    fireEvent.click(
      screen.getByRole('button', { name: en.imports.delete.confirm }),
    )
    await pass(0)
    expect(listReads()).toHaveLength(2)
    await pass(10_000)
    expect(listReads()).toHaveLength(2)

    answer = () => page([waiting])
    await act(async () => slow.resolve(page([waiting])))
    await pass(3000)
    expect(listReads()).toHaveLength(3)
  })

  test.each([
    ['to "Choose file"', undefined, () => home()],
    [
      'to the h1 without "Choose file"',
      () => problem(500, 'INTERNAL_ERROR'),
      () => heading(),
    ],
  ])(
    '[web-import/R2-S8] a read that drops the focused row hands the focus %s',
    async (_case, limits, target) => {
      let items = [waiting, done]
      await follow(() => page(items), limits)
      linkOf(done).focus()

      // A newer file pushes the focused row off the page.
      items = [item(3), waiting]
      await pass(3000)

      expect(queryLinkOf(done)).toBeNull()
      expect(document.activeElement).toBe(target())
    },
  )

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

describe('the upload', () => {
  const MB = 1024 * 1024
  const SERVER_LIMITS = {
    types: [
      { contentType: 'image/jpeg', maxBytes: 10 * MB },
      { contentType: 'image/png', maxBytes: 10 * MB },
    ],
    quotaBytes: 200 * MB,
    usedBytes: 12 * MB,
    maxImports: 100,
    usedImports: 3,
    retentionDays: 14,
  }
  const PDF_LIMITS = {
    ...SERVER_LIMITS,
    types: [
      ...SERVER_LIMITS.types,
      { contentType: 'application/pdf', maxBytes: 30 * MB },
      { contentType: 'image/x-unknown', maxBytes: MB },
    ],
  }
  const limitsAnswer = () => json(SERVER_LIMITS)
  const empty = () => page([])

  class FakeXhr {
    static sent: FakeXhr[] = []
    aborted = false
    status = 0
    responseText = ''
    contentType = 'application/json'
    body!: FormData
    upload = { onprogress: null as ((event: unknown) => void) | null }
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    onloadend: (() => void) | null = null
    open() {}
    setRequestHeader() {}
    getResponseHeader() {
      return this.contentType
    }
    send(body: FormData) {
      this.body = body
      FakeXhr.sent.push(this)
    }
    abort() {
      this.aborted = true
    }
    part() {
      return this.body.get('file') as File
    }
  }

  const answer = (xhr: FakeXhr, status: number, body: unknown, type = '') =>
    act(async () => {
      xhr.status = status
      xhr.contentType =
        type || (status < 300 ? 'application/json' : 'application/problem+json')
      xhr.responseText = typeof body === 'string' ? body : JSON.stringify(body)
      xhr.onload?.()
    })
  const stored = (xhr: FakeXhr, id = 'n1') =>
    answer(xhr, 201, { id, sizeBytes: 3 })

  // The browser's decoder and canvas, which jsdom does not have. A test may hold either
  // step or set the encoded size.
  const imaging = {
    decode: () => Promise.resolve({ width: 100, height: 100 }),
    encodedBytes: 3,
    hold: false,
    release: [] as (() => void)[],
  }

  beforeEach(() => {
    FakeXhr.sent = []
    imaging.decode = () => Promise.resolve({ width: 100, height: 100 })
    imaging.encodedBytes = 3
    imaging.hold = false
    imaging.release = []
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
    vi.stubGlobal('createImageBitmap', () => imaging.decode())
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
      fillRect: () => {},
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (done, type) => {
        const give = () =>
          done(new Blob([new Uint8Array(imaging.encodedBytes)], { type }))
        if (imaging.hold) imaging.release.push(give)
        else give()
      },
    )
  })

  const SIGNATURES = {
    jpeg: [0xff, 0xd8, 0xff, 0xd9],
    png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    gif: [...'GIF89a'].map((c) => c.charCodeAt(0)),
    webp: [...'RIFF0000WEBP'].map((c) => c.charCodeAt(0)),
    pdf: [...'%PDF-1.7'].map((c) => c.charCodeAt(0)),
    text: [...'hello'].map((c) => c.charCodeAt(0)),
  }

  function file(
    kind: keyof typeof SIGNATURES,
    name: string,
    size = 0,
    type = '',
  ) {
    const bytes = new Uint8Array(Math.max(size, SIGNATURES[kind].length))
    bytes.set(SIGNATURES[kind])
    return new File([bytes], name, { type })
  }
  const jpeg = (name = 'page.jpg') => file('jpeg', name, 0, 'image/jpeg')

  const t = (text: string, values: Record<string, string> = {}) =>
    Object.entries(values).reduce(
      (out, [key, value]) => out.replace(`{{${key}}}`, value),
      text,
    )
  const upload = en.imports.upload
  const errors = en.imports.errors
  const choose = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: upload.choose })
  const zone = () => choose().parentElement!
  const input = () =>
    document.querySelector<HTMLInputElement>('input[type="file"]')!
  const cancel = () => screen.getByRole('button', { name: upload.cancel })
  const statuses = () => statusTexts().map(plain)

  async function ready(path = '/teacher/imports') {
    const view = open(path)
    await screen.findByRole('button', { name: upload.choose })
    return view
  }

  const settle = () =>
    act(() => new Promise<void>((done) => setTimeout(done, 20)))

  async function pick(...files: File[]) {
    choose().focus()
    fireEvent.change(input(), { target: { files } })
    await settle()
  }

  async function paste(files: File[], target: Element = document.body) {
    const event = createEvent.paste(target, { clipboardData: { files } })
    fireEvent(target, event)
    await settle()
    return event
  }

  const transfer = (files: File[]) => ({
    types: ['Files'],
    files,
    dropEffect: 'uninitialized',
  })

  async function drop(files: File[], target: Element = zone()) {
    const data = transfer(files)
    const over = createEvent.dragOver(target, { dataTransfer: data })
    fireEvent(target, over)
    const effect = (over as DragEvent).dataTransfer!.dropEffect
    const dropped = createEvent.drop(target, { dataTransfer: data })
    fireEvent(target, dropped)
    await settle()
    return { over, dropped, effect }
  }

  const alertWrapper = (text: string) => {
    const alert = screen.getByRole('alert')
    expect(plain(alert.textContent)).toBe(plain(text))
    const wrapper = alert.closest('[tabindex="-1"]')!
    expect(document.activeElement).toBe(wrapper)
    return wrapper
  }
  const noRetry = () =>
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()

  test('[web-import/R1-S3] the page shows the upload area, the limits and the way back to the lesson', async () => {
    setWide(true)
    backend({ list: empty, limits: limitsAnswer })
    await ready('/teacher/imports?courseId=c1&lessonId=l1')

    expect(heading().textContent).toBe(en.imports.title)
    expect(choose().className).toContain('primary')
    expect(within(zone()).getByText(upload.hint)).toBeTruthy()
    const text = plain(screen.getByRole('main').textContent)
    expect(text).toContain('JPEG or PNG, up to 10 MB.')
    expect(text).toContain('Used: 12 MB of 200 MB, 3 of 100 files')
    expect(text).toContain('Files are deleted after 14 days.')
    expect(
      screen.getByRole('link', { name: en.imports.back }).getAttribute('href'),
    ).toBe('/teacher/courses/c1/lessons/l1')
    expect(document.querySelector('[aria-current="page"]')).toBeNull()
  })

  test('[web-import/R1-S3] at 360 px the title bar leads back to the lesson', async () => {
    backend({ list: empty, limits: limitsAnswer })
    await ready('/teacher/imports?courseId=c1&lessonId=l1')

    expect(screen.getByText(en.imports.backParent)).toBeTruthy()
    fireEvent.click(document.querySelector('[data-frame-back]')!)
    expect(window.location.pathname).toBe('/teacher/courses/c1/lessons/l1')
  })

  test.each(['/teacher/imports', '/teacher/imports?courseId=c1'])(
    '[web-import/R1-S3] %s has no way back',
    async (path) => {
      backend({ list: empty, limits: limitsAnswer })
      for (const wide of [true, false]) {
        setWide(wide)
        await ready(path)
        expect(screen.queryByRole('link', { name: en.imports.back })).toBeNull()
        expect(document.querySelector('[data-frame-back]')).toBeNull()
        cleanup()
      }
    },
  )

  test.each(['STUDENT', 'ADMIN', 'signed out'])(
    '[web-import/R1-S3] %s does not get the page',
    async (role) => {
      fetchMock.mockImplementation((url: string) =>
        Promise.resolve(
          url === '/api/me' && role !== 'signed out'
            ? json({ ...teacher, role })
            : problem(url === '/api/me' ? 401 : 404, 'X'),
        ),
      )
      open()
      await waitFor(() =>
        expect(window.location.pathname).not.toBe('/teacher/imports'),
      )
      expect(
        screen.queryByRole('heading', { name: en.imports.title }),
      ).toBeNull()
      expect(requests('GET', /imports/)).toHaveLength(0)
    },
  )

  test('[web-import/R1-S4] while the limits load or after they fail there is no control, and "Try again" shows it', async () => {
    const first = held()
    let limits: () => Answer = () => first.promise
    backend({ list: () => page([item(1)]), limits: () => limits() })
    open()
    await findLinkOf(item(1))

    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    expect(screen.queryByRole('button', { name: upload.choose })).toBeNull()

    await act(async () => first.resolve(problem(500, 'INTERNAL_ERROR')))
    expect(screen.getByRole('alert').textContent).toBe(upload.limitsFailed)
    expect(screen.queryByText(en.ui.loading)).toBeNull()
    expect(input()).toBeNull()
    expect(screen.getByRole('table')).toBeTruthy()
    await paste([jpeg()])
    await drop([jpeg()], screen.getByRole('alert'))
    expect(FakeXhr.sent).toHaveLength(0)

    // A retry that fails too keeps the alert and its button.
    limits = () => problem(500, 'INTERNAL_ERROR')
    const retry = screen.getByRole('button', { name: en.ui.tryAgain })
    retry.focus()
    fireEvent.click(retry)
    await settle()
    expect(screen.getByRole('alert').textContent).toBe(upload.limitsFailed)
    expect(document.activeElement).toBe(retry)

    limits = limitsAnswer
    fireEvent.click(retry)
    await screen.findByRole('button', { name: upload.choose })
    expect(screen.queryByRole('alert')).toBeNull()
    await waitForFocus(choose)
  })

  test.each([
    [
      'JPEG and PNG',
      SERVER_LIMITS,
      'image/jpeg,image/png',
      'JPEG or PNG, up to 10 MB.',
    ],
    [
      'PDF and an unknown type',
      PDF_LIMITS,
      'image/jpeg,image/png,application/pdf',
      'JPEG or PNG up to 10 MB, PDF up to 30 MB.',
    ],
  ])(
    '[web-import/R1-S5] with %s listed the picker offers the known types',
    async (_case, limits, accept, line) => {
      backend({ list: empty, limits: () => json(limits) })
      await ready()

      expect(input().accept).toBe(accept)
      expect(plain(screen.getByRole('main').textContent)).toContain(line)
    },
  )

  test('[web-import/R1-S7] the upload shows its preparing and progress states', async () => {
    backend({ list: empty, limits: limitsAnswer })
    await ready()
    imaging.hold = true
    imaging.encodedBytes = 2 * MB

    await pick(jpeg())
    const preparing = t(upload.preparing, { name: 'page.jpg' })
    const uploading = t(upload.uploading, { name: 'page.jpg' })
    expect(screen.getByText(preparing)).toBeTruthy()
    expect(choose().disabled).toBe(true)
    expect(document.activeElement).toBe(cancel())
    expect(statuses()).toEqual([uploading])

    await act(async () => imaging.release[0]())
    await settle()
    expect(screen.queryByText(preparing)).toBeNull()
    expect(screen.getByText('page.jpg')).toBeTruthy()
    expect(plain(screen.getByRole('main').textContent)).toContain('2 MB')
    act(() =>
      FakeXhr.sent[0].upload.onprogress!({
        lengthComputable: true,
        loaded: 1,
        total: 2,
      }),
    )
    const bar = screen.getByRole<HTMLProgressElement>('progressbar', {
      name: t(upload.progressName, { name: 'page.jpg' }),
    })
    expect(bar.value).toBe(50)
    expect(cancel()).toBeTruthy()
    expect(choose().disabled).toBe(true)
    expect(document.activeElement).toBe(cancel())
    expect(statuses()).toEqual([uploading])
  })

  const forty = Array.from({ length: 41 }, (_, at) => item(at + 1))
  const paged = (number: number) =>
    page(forty.slice(number * 20, number * 20 + 20), 41)

  test.each(['upload part', 'back link', 'row link'])(
    '[web-import/R1-S8] after a 201 the list shows page 1 with "Open", focus from the %s',
    async (from) => {
      setWide(true)
      backend({ list: paged, limits: limitsAnswer })
      await ready('/teacher/imports?courseId=c1&lessonId=l1&page=2')
      await findLinkOf(forty[20])
      await pick(jpeg())
      const elsewhere =
        from === 'back link'
          ? screen.getByRole('link', { name: en.imports.back })
          : from === 'row link'
            ? linkOf(forty[20])
            : undefined
      elsewhere?.focus()

      await stored(FakeXhr.sent[0])
      await findLinkOf(forty[0])

      expect(statuses()).toContain(
        `${t(upload.uploaded, { name: 'page.jpg' })} ${upload.open}`,
      )
      expect(
        screen.getByRole('link', { name: upload.open }).getAttribute('href'),
      ).toBe('/teacher/imports/n1?courseId=c1&lessonId=l1')
      expect(window.location.pathname).toBe('/teacher/imports')
      expect(window.location.search).toBe('?courseId=c1&lessonId=l1')
      expect(limitReads()).toHaveLength(2)
      await waitForFocus(
        from === 'back link'
          ? screen.getByRole('link', { name: en.imports.back })
          : choose(),
      )
    },
  )

  test.each(['preparing', 'sending'])(
    '[web-import/R1-S9] "Cancel" while %s stops the upload and reads page 1 again',
    async (step) => {
      backend({ list: paged, limits: limitsAnswer })
      await ready('/teacher/imports?page=2')
      await findLinkOf(forty[20])
      imaging.hold = step === 'preparing'
      await pick(jpeg())

      fireEvent.click(cancel())
      if (step === 'preparing') {
        await act(async () => imaging.release[0]())
        await settle()
        expect(FakeXhr.sent).toHaveLength(0)
      } else {
        expect(FakeXhr.sent[0].aborted).toBe(true)
        await stored(FakeXhr.sent[0])
      }

      await findLinkOf(forty[0])
      expect(statuses()).toContain(upload.canceled)
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('progressbar')).toBeNull()
      expect(screen.queryByRole('link', { name: upload.open })).toBeNull()
      expect(window.location.search).toBe('')
      expect(limitReads()).toHaveLength(2)
      await waitForFocus(choose)
    },
  )

  test('[web-import/R1-S9] "Cancel" while the limits are read after a 409 shows no error', async () => {
    let limits: () => Answer = limitsAnswer
    backend({ list: empty, limits: () => limits() })
    await ready()
    await pick(jpeg())
    const late = held()
    limits = () => late.promise
    await answer(FakeXhr.sent[0], 409, { code: 'IMPORT_QUOTA_EXCEEDED' })
    expect(choose().disabled).toBe(true)

    limits = limitsAnswer
    fireEvent.click(cancel())
    await act(async () => late.resolve(json(SERVER_LIMITS)))
    await settle()

    expect(screen.queryByRole('alert')).toBeNull()
    expect(statuses()).toContain(upload.canceled)
  })

  test.each(['preparing', 'sending', 'reading the limits after a 409'])(
    '[web-import/R1-S9] leaving while %s stops the upload and leaves nothing behind',
    async (step) => {
      setWide(true)
      let limits: () => Answer = limitsAnswer
      backend({ list: empty, limits: () => limits() })
      await ready('/teacher/imports?courseId=c1&lessonId=l1')
      imaging.hold = step === 'preparing'
      await pick(jpeg())
      const late = held()
      if (step.startsWith('reading')) {
        limits = () => late.promise
        await answer(FakeXhr.sent[0], 409, { code: 'IMPORT_QUOTA_EXCEEDED' })
      }

      fireEvent.click(screen.getByRole('link', { name: en.imports.back }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(window.location.pathname).toBe('/teacher/courses/c1/lessons/l1')
      const reads = [listReads().length, limitReads().length]

      if (step === 'preparing') {
        await act(async () => imaging.release[0]())
      } else if (step === 'sending') {
        expect(FakeXhr.sent[0].aborted).toBe(true)
        await stored(FakeXhr.sent[0])
      } else {
        await act(async () => late.resolve(json(SERVER_LIMITS)))
      }
      await settle()

      expect(FakeXhr.sent).toHaveLength(step === 'preparing' ? 0 : 1)
      expect([listReads().length, limitReads().length]).toEqual(reads)

      limits = limitsAnswer
      cleanup()
      await ready()
      expect(screen.queryByRole('progressbar')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(statuses()).not.toContain(upload.canceled)
    },
  )

  test.each([
    ['a screenshot', () => file('png', '', 0, 'image/png'), 'image/png'],
    ['a copied image', () => jpeg('copy.jpg'), 'image/jpeg'],
  ])(
    '[web-import/R1-S10] pasting %s uploads it at once',
    async (_case, make, type) => {
      backend({ list: empty, limits: limitsAnswer })
      await ready()

      const event = await paste([make()])

      expect(event.defaultPrevented).toBe(true)
      expect(FakeXhr.sent).toHaveLength(1)
      expect(FakeXhr.sent[0].part().type).toBe(type)
      expect(FakeXhr.sent[0].part().name).toBe('upload')
    },
  )

  test('[web-import/R1-S10] a pasted screenshot is called screenshot, and a text file is refused', async () => {
    backend({ list: empty, limits: limitsAnswer })
    await ready()

    await paste([file('png', '', 0, 'image/png')])
    expect(screen.getByText('screenshot.png')).toBeTruthy()
    await stored(FakeXhr.sent[0])

    await paste([file('text', 'notes.txt', 0, 'text/plain')])
    expect(screen.getByRole('alert').textContent).toBe(errors.type)
    expect(FakeXhr.sent).toHaveLength(1)
  })

  test.each(['plain text', 'in a text field', 'with a dialog open'])(
    '[web-import/R1-S10] a paste %s is left alone',
    async (where) => {
      backend({ list: () => page([item(1)]), limits: limitsAnswer })
      await ready()
      await findLinkOf(item(1))
      let target: Element = document.body
      const field = document.createElement('input')
      if (where === 'in a text field') {
        document.body.append(field)
        target = field
      }
      if (where === 'with a dialog open') {
        fireEvent.click(deleteOf(item(1)))
        target = screen.getByRole('dialog')
      }

      const event = await paste(where === 'plain text' ? [] : [jpeg()], target)
      field.remove()

      expect(event.defaultPrevented).toBe(false)
      expect(FakeXhr.sent).toHaveLength(0)
      expect(screen.queryByRole('progressbar')).toBeNull()
      expect(screen.queryByRole('alert')).toBeNull()
      expect(statuses()).toEqual([])
    },
  )

  test('[web-import/R1-S10] leaving the page removes the paste listener', async () => {
    backend({ list: empty, limits: limitsAnswer })
    const view = await ready()
    view.unmount()

    const event = await paste([jpeg()])

    expect(event.defaultPrevented).toBe(false)
    expect(FakeXhr.sent).toHaveLength(0)
  })

  test('[web-import/R1-S11] a file over the area highlights it and a drop uploads at once', async () => {
    backend({ list: empty, limits: limitsAnswer })
    await ready()
    const area = zone()

    fireEvent.dragEnter(area, { dataTransfer: transfer([]) })
    expect(area.className).toContain(uploadStyles.over)
    fireEvent.dragLeave(area, { dataTransfer: transfer([]) })
    expect(area.className).not.toContain(uploadStyles.over)
    fireEvent.dragEnter(area, { dataTransfer: transfer([]) })

    const { effect, dropped } = await drop([jpeg()])

    expect(effect).toBe('copy')
    expect(dropped.defaultPrevented).toBe(true)
    expect(area.className).not.toContain(uploadStyles.over)
    expect(FakeXhr.sent).toHaveLength(1)
  })

  test.each([
    ['shown', limitsAnswer],
    ['loading', () => new Promise<Response>(() => {})],
    ['failed', () => problem(500, 'INTERNAL_ERROR')],
  ])(
    '[web-import/R1-S11] a drop elsewhere, the limits %s, is cancelled and sends nothing',
    async (_case, limits) => {
      backend({ list: empty, limits })
      const view = open()
      await screen.findByText(en.imports.list.empty)

      const { over, dropped, effect } = await drop([jpeg()], heading())

      expect(over.defaultPrevented).toBe(true)
      expect(dropped.defaultPrevented).toBe(true)
      expect(effect).toBe('none')
      expect(FakeXhr.sent).toHaveLength(0)

      view.unmount()
      const after = await drop([jpeg()], document.body)
      expect(after.over.defaultPrevented).toBe(false)
      expect(after.dropped.defaultPrevented).toBe(false)
    },
  )

  test.each([
    ['dropped', (files: File[]) => drop(files)],
    ['pasted', (files: File[]) => paste(files)],
  ])(
    '[web-import/R1-S12] of two files %s together only the first is sent',
    async (_case, give) => {
      backend({ list: empty, limits: limitsAnswer })
      await ready()

      await give([jpeg('first.jpg'), file('png', 'second.png')])

      expect(FakeXhr.sent).toHaveLength(1)
      expect(screen.getByText('first.jpg')).toBeTruthy()
      expect(statuses()).toContain(upload.oneFile)

      await stored(FakeXhr.sent[0])
      expect(statuses()).toContain(upload.oneFile)
      await pick(jpeg())
      expect(statuses()).not.toContain(upload.oneFile)
    },
  )

  test.each([
    ['dropped', 'preparing', (files: File[]) => drop(files)],
    ['pasted', 'preparing', (files: File[]) => paste(files)],
    ['dropped', 'sending', (files: File[]) => drop(files)],
    ['pasted', 'sending', (files: File[]) => paste(files)],
  ])(
    '[web-import/R1-S12] a file %s while another is %s is not sent',
    async (_case, step, give) => {
      backend({ list: empty, limits: limitsAnswer })
      await ready()
      imaging.hold = step === 'preparing'
      await pick(jpeg('first.jpg'))

      await give([jpeg('second.jpg')])

      expect(statuses()).toContain(upload.oneFile)
      if (step === 'preparing') {
        expect(imaging.release).toHaveLength(1)
        await act(async () => imaging.release[0]())
        await settle()
      }
      expect(FakeXhr.sent).toHaveLength(1)
      expect(FakeXhr.sent[0].aborted).toBe(false)
      expect(screen.getByText('first.jpg')).toBeTruthy()
    },
  )

  test.each([
    ['a GIF', () => file('gif', 'a.gif'), SERVER_LIMITS, errors.type],
    ['a WebP', () => file('webp', 'a.webp'), SERVER_LIMITS, errors.type],
    ['a PDF', () => file('pdf', 'a.pdf'), SERVER_LIMITS, errors.type],
    ['a text .jpg', () => file('text', 'a.jpg'), SERVER_LIMITS, errors.type],
    ['a GIF', () => file('gif', 'a.gif'), PDF_LIMITS, errors.typePdf],
    ['a broken JPEG', jpeg, SERVER_LIMITS, errors.unreadable],
  ])(
    '[web-import/R1-S13] %s is refused before sending (%#)',
    async (_case, make, limits, text) => {
      backend({ list: empty, limits: () => json(limits) })
      await ready()
      imaging.decode = () => Promise.reject(new Error('cannot decode'))

      await pick(make())

      expect(FakeXhr.sent).toHaveLength(0)
      const wrapper = alertWrapper(text)
      expect(
        wrapper.compareDocumentPosition(zone()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      noRetry()

      imaging.decode = () => Promise.resolve({ width: 10, height: 10 })
      await pick(jpeg())
      expect(screen.queryByRole('alert')).toBeNull()
    },
  )

  test.each([
    ['a 12 MB JPEG re-encoded to 2 MB', 'jpeg', 12 * MB, 2 * MB, undefined],
    ['a PNG re-encoded to the limit', 'png', 0, 10_485_760, undefined],
    ['a PNG one byte above it', 'png', 0, 10_485_761, '10 MB'],
    ['a PDF of 31 MB', 'pdf', 31 * MB, 0, '30 MB'],
  ] as const)(
    '[web-import/R1-S14] the size of what would be sent is checked: %s',
    async (_case, kind, size, encoded, limit) => {
      backend({ list: empty, limits: () => json(PDF_LIMITS) })
      await ready()
      imaging.encodedBytes = encoded

      await pick(file(kind, `big.${kind}`, size))

      if (limit === undefined) {
        expect(FakeXhr.sent).toHaveLength(1)
        expect(screen.queryByRole('alert')).toBeNull()
      } else {
        expect(FakeXhr.sent).toHaveLength(0)
        alertWrapper(t(errors.tooLarge, { limit }))
      }
    },
  )

  test.each([
    ['415', 415, { code: 'UNSUPPORTED_FILE_TYPE' }, '', errors.type],
    [
      '413 with a limit',
      413,
      { code: 'FILE_TOO_LARGE', limitBytes: 5_242_880 },
      '',
      t(errors.tooLarge, { limit: '5 MB' }),
    ],
    [
      'a bare 413',
      413,
      '<html></html>',
      'text/html',
      t(errors.tooLarge, { limit: '10 MB' }),
    ],
  ])(
    '[web-import/R1-S15] %s from the server is said, with no "Try again"',
    async (_case, status, body, type, text) => {
      backend({ list: empty, limits: limitsAnswer })
      await ready()
      await pick(jpeg())

      await answer(FakeXhr.sent[0], status, body, type)

      alertWrapper(text)
      noRetry()
    },
  )

  test.each([
    [
      'the count is full',
      () => json({ ...SERVER_LIMITS, usedImports: 100 }),
      'You already have 100 of 100 files. Delete files you no longer need.',
    ],
    [
      'the space is full',
      () => json({ ...SERVER_LIMITS, usedBytes: 199 * MB, usedImports: 7 }),
      'No space left: 199 MB of 200 MB used. Delete files you no longer need.',
    ],
    [
      'the read fails',
      () => problem(500, 'INTERNAL_ERROR'),
      'No space left. The limit is 200 MB and 100 files. Delete files you no longer need.',
    ],
  ])(
    '[web-import/R1-S16] after a 409, when %s, the limits are read again and say so',
    async (_case, again, text) => {
      let limits: () => Answer = limitsAnswer
      backend({ list: empty, limits: () => limits() })
      await ready()
      await pick(jpeg())
      limits = again

      await answer(FakeXhr.sent[0], 409, {
        code: 'IMPORT_QUOTA_EXCEEDED',
        limitBytes: 209_715_200,
      })

      alertWrapper(text)
      noRetry()
      expect(limitReads()).toHaveLength(2)
    },
  )

  test('[web-import/R1-S16] a full quota in the limits refuses no pick', async () => {
    backend({
      list: empty,
      limits: () =>
        json({ ...SERVER_LIMITS, usedImports: 100, usedBytes: 200 * MB }),
    })
    await ready()

    await pick(jpeg())

    expect(FakeXhr.sent).toHaveLength(1)
  })

  test.each([
    ['a network error', (xhr: FakeXhr) => act(async () => xhr.onerror!())],
    ['a 500', (xhr: FakeXhr) => answer(xhr, 500, { code: 'INTERNAL_ERROR' })],
    [
      'a CSRF 403',
      (xhr: FakeXhr) => answer(xhr, 403, { code: 'CSRF_INVALID' }),
    ],
    ['a 201 that is no import', (xhr: FakeXhr) => answer(xhr, 201, 'ok')],
  ])(
    '[web-import/R1-S17] after %s page 1 is read again and "Try again" sends the same bytes',
    async (name, fail) => {
      backend({ list: paged, limits: limitsAnswer })
      await ready('/teacher/imports?page=2')
      await findLinkOf(forty[20])
      await pick(jpeg())

      await fail(FakeXhr.sent[0])

      alertWrapper(name === 'a network error' ? errors.network : errors.generic)
      await findLinkOf(forty[0])
      expect(window.location.search).toBe('')
      expect(limitReads()).toHaveLength(2)

      // Not prepared again.
      imaging.decode = () => Promise.reject(new Error('decoded twice'))
      const retry = screen.getByRole('button', { name: en.ui.tryAgain })
      // Further from the drop zone than from its banner.
      expect(retry.parentElement!.className).toContain('spaced')
      retry.focus()
      fireEvent.click(retry)
      await settle()

      expect(FakeXhr.sent).toHaveLength(2)
      const bytes = (xhr: FakeXhr) => xhr.part().arrayBuffer()
      expect(new Uint8Array(await bytes(FakeXhr.sent[1]))).toEqual(
        new Uint8Array(await bytes(FakeXhr.sent[0])),
      )
      expect(screen.getByRole('progressbar')).toBeTruthy()
      expect(document.activeElement).toBe(cancel())
      expect(screen.queryByRole('alert')).toBeNull()
    },
  )

  test.each([
    ['en', 'Used: 0 kB of 200 MB, 0 of 100 files'],
    ['ru', 'Занято: 0 кБ из 200 МБ, файлов: 0 из 100'],
  ])(
    '[web-import/R1-S3] a teacher without files reads that nothing is used (%s)',
    async (language, used) => {
      await i18next.changeLanguage(language)
      backend({
        list: empty,
        limits: () => json({ ...SERVER_LIMITS, usedBytes: 0, usedImports: 0 }),
      })
      open()

      await waitFor(() =>
        expect(plain(screen.getByRole('main').textContent)).toContain(used),
      )
    },
  )

  test('[web-import/R1-S8] a failed read of page 1 after a 201 does not drop the focus with the row', async () => {
    let failing = false
    backend({
      list: (number) =>
        failing ? problem(500, 'INTERNAL_ERROR') : paged(number),
      limits: limitsAnswer,
    })
    await ready('/teacher/imports?page=2')
    await findLinkOf(forty[20])
    await pick(jpeg())
    linkOf(forty[20]).focus()

    failing = true
    await stored(FakeXhr.sent[0])

    await screen.findByText(en.imports.list.loadFailed)
    expect(queryLinkOf(forty[20])).toBeNull()
    await waitForFocus(choose)
  })

  test('[web-import/R1-S18] the upload part reads in Russian', async () => {
    await i18next.changeLanguage('ru')
    backend({ list: empty, limits: limitsAnswer })
    open()
    const copy = ru.imports.upload
    const button = await screen.findByRole('button', { name: copy.choose })
    const main = () => plain(screen.getByRole('main').textContent)
    for (const text of [
      'Импорт из файла',
      'Выбрать файл',
      'Перетащите файл сюда или вставьте снимок экрана',
      'JPEG или PNG, до 10 МБ.',
      'Занято: 12 МБ из 200 МБ, файлов: 3 из 100',
      'Файлы удаляются через 14 дней.',
    ]) {
      expect(main()).toContain(text)
    }
    const give = async () => {
      button.focus()
      fireEvent.change(input(), { target: { files: [jpeg('стр.jpg')] } })
      await settle()
    }

    await give()
    await stored(FakeXhr.sent[0])
    expect(screen.getByRole('link', { name: 'Открыть' })).toBeTruthy()

    imaging.encodedBytes = 11 * MB
    await give()
    expect(plain(screen.getByRole('alert').textContent)).toBe(
      'Файл больше 10 МБ',
    )
    // No Latin word is left but the names of the formats.
    expect(main().replace(/JPEG|PNG|jpg/g, '')).not.toMatch(/[A-Za-z]/)
  })
})
