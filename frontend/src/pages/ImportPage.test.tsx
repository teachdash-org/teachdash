import { readFileSync } from 'node:fs'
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
import { waitForFocus } from '../test-focus'
import { statusTexts } from '../test-status'
import { unanswered } from '../test-unanswered'
import { setWide } from '../test-viewport'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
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

const EXPIRES = '2026-03-31T10:00:00Z'

const pageInfo = (n: number) => ({ n, width: 1240, height: 1754 })

function detail(count = 3, over: Record<string, unknown> = {}) {
  return {
    id: 'i1',
    status: 'ready',
    pageCount: count,
    pages: Array.from({ length: count }, (_, at) => pageInfo(at + 1)),
    createdAt: '2026-03-01T10:00:00Z',
    expiresAt: EXPIRES,
    ...over,
  }
}
const processing = (over: Record<string, unknown> = {}) =>
  detail(0, { status: 'processing', pageCount: null, pages: [], ...over })

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(status: number, code = 'X') {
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

// Answers the session and the import read; everything else is not found.
function backend(read: () => Answer, user: Record<string, unknown> = teacher) {
  fetchMock.mockImplementation((url: string) => {
    const path = url.replace('/api/', '')
    if (path === 'me') return Promise.resolve(json(user))
    if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
      return Promise.resolve(json({ drafts: [], draftedPages: [] }))
    }
    if (/^teacher\/imports\/[^/]+$/.test(path)) return Promise.resolve(read())
    return Promise.resolve(problem(404, 'NOT_FOUND'))
  })
}

const reads = () =>
  fetchMock.mock.calls.filter((call) =>
    /\/teacher\/imports\/[^/?]+$/.test(String(call[0])),
  )

function open(path = '/teacher/imports/i1') {
  window.history.pushState({}, '', path)
  return render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
}

const heading = () => screen.getByRole('heading', { level: 1 })
const pageName = (page: number, pages = 3) =>
  en.imports.viewer.pageOf
    .replace('{{page, number}}', String(page))
    .replace('{{pages, number}}', String(pages))
const image = () =>
  screen.getByRole<HTMLImageElement>('img', { name: /^Page \d+ of \d+$/ })
const area = () => image().closest<HTMLElement>('[role="group"]')!
const thumbnailName = (n: number) =>
  en.imports.viewer.page.replace('{{number, number}}', String(n))
const thumbnail = (n: number) =>
  screen.getByRole('button', { name: thumbnailName(n) })
const previous = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.pager.previous,
  })
const next = () =>
  screen.getByRole<HTMLButtonElement>('button', {
    name: en.adminTeachers.pager.next,
  })
const retryButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: en.ui.tryAgain })

const ready = (name = pageName(1)) => screen.findByRole('img', { name })

// The viewer shows page `page` of 3 in every control.
function expectPage(page: number) {
  expect(image().getAttribute('alt')).toBe(pageName(page))
  expect(image().getAttribute('src')).toBe(
    `/api/teacher/imports/i1/pages/${page}/image`,
  )
  expect(area().getAttribute('aria-label')).toBe(pageName(page))
  expect(
    screen.getByRole('navigation', { name: en.adminTeachers.pager.label })
      .textContent,
  ).toContain(`Page ${page} of 3`)
  for (const n of [1, 2, 3]) {
    expect(thumbnail(n).getAttribute('aria-current')).toBe(
      n === page ? 'true' : null,
    )
  }
}

const css = (name: string) =>
  readFileSync(`src/ui/${name}.module.css`, 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )

describe('a ready import', () => {
  test('[web-import/R3-S1] shows its pages, the expiry and the way back to the list', async () => {
    setWide(true)
    backend(() => json(detail()))
    open()
    await ready()

    expect(heading().textContent).toBe(en.imports.viewer.title)
    expect(
      screen
        .getByRole('link', { name: en.imports.backToList })
        .getAttribute('href'),
    ).toBe('/teacher/imports')
    const date = new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(
      new Date(EXPIRES),
    )
    expect(
      screen.getByText(en.imports.list.expires.replace('{{date}}', date)),
    ).toBeTruthy()
    expect(screen.getByText(`Will be deleted on ${date}`)).toBeTruthy()
    const strip = screen.getByRole('list', {
      name: en.imports.viewer.thumbnails,
    })
    expect(within(strip).getAllByRole('button')).toHaveLength(3)
    expectPage(1)
    expect(image().getAttribute('width')).toBe('1240')
    expect(image().getAttribute('height')).toBe('1754')
    for (const thumb of strip.querySelectorAll('img')) {
      expect(thumb.getAttribute('loading')).toBe('lazy')
      expect(thumb.getAttribute('width')).toBe('1240')
      expect(thumb.getAttribute('height')).toBe('1754')
    }
    expect(image().getAttribute('loading')).toBeNull()

    const rule = /\.image \{[^}]*\}/.exec(css('PageImage'))![0]
    expect(rule).toContain('image-orientation: none')
    expect(rule).toContain('max-width: 100%')
    expect(rule).toContain('height: auto')
    expect(rule).not.toMatch(/[^-]width: 100%/)
    expect(css('PageThumbnails')).toContain('image-orientation: none')
  })

  test('[web-import/R3-S1] the box of the image is loading until the image is there', async () => {
    backend(() => json(detail()))
    open()
    await ready()

    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    fireEvent.load(image())
    expect(screen.queryByText(en.ui.loading)).toBeNull()
  })

  test('[web-import/R3-S2] one page has no thumbnails, no pager and no keys', async () => {
    backend(() => json(detail(1)))
    open()
    await ready(pageName(1, 1))

    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button', { name: thumbnailName(1) })).toBeNull()
    expect(
      screen.queryByRole('button', { name: en.adminTeachers.pager.next }),
    ).toBeNull()
    area().focus()
    for (const key of ['ArrowRight', 'ArrowLeft']) {
      expect(fireEvent.keyDown(area(), { key })).toBe(true)
    }
    expect(image().getAttribute('src')).toContain('/pages/1/image')
    expect(window.location.search).toBe('')
  })

  test('[web-import/R3-S3] a thumbnail and the pager change the page, the URL and the announcement', async () => {
    backend(() => json(detail()))
    open('/teacher/imports/i1?courseId=c1')
    await ready()
    const entries = window.history.length

    thumbnail(2).focus()
    fireEvent.click(thumbnail(2))
    expectPage(2)
    expect(window.location.search).toBe('?courseId=c1&n=2')
    expect(statusTexts()).toContain(pageName(2))
    expect(document.activeElement).toBe(thumbnail(2))

    next().focus()
    fireEvent.click(next())
    expectPage(3)
    expect(next().disabled).toBe(true)
    expect(document.activeElement).toBe(previous())

    fireEvent.click(previous())
    expectPage(2)
    expect(document.activeElement).toBe(previous())
    fireEvent.click(previous())
    expectPage(1)
    expect(window.location.search).toBe('?courseId=c1')
    expect(previous().disabled).toBe(true)
    expect(document.activeElement).toBe(next())
    expect(window.history.length).toBe(entries)
  })

  test.each(['0', 'abc', '-1', '4', '99999999'])(
    '[web-import/R3-S4] n=%s shows page 1 and is removed by replace',
    async (n) => {
      backend(() => json(detail()))
      window.history.pushState({}, '', `/teacher/imports/i1?courseId=c1&n=${n}`)
      const entries = window.history.length
      render(
        <BrowserRouter>
          <App />
        </BrowserRouter>,
      )
      await ready()

      await waitFor(() => expect(window.location.search).toBe('?courseId=c1'))
      expectPage(1)
      expect(window.history.length).toBe(entries)
    },
  )

  test('[web-import/R3-S4] n=3 shows page 3 and stays', async () => {
    backend(() => json(detail()))
    open('/teacher/imports/i1?n=3')
    await ready(pageName(3))

    expectPage(3)
    expect(window.location.search).toBe('?n=3')
  })

  test('[web-import/R3-S5] Left and Right change the page from inside the viewer only', async () => {
    backend(() => json(detail()))
    open()
    await ready()
    const press = (target: Element, key: string, init = {}) =>
      fireEvent.keyDown(target, { key, ...init })

    area().focus()
    expect(press(area(), 'ArrowLeft')).toBe(false)
    expectPage(1)
    press(area(), 'ArrowRight')
    expectPage(2)
    expect(document.activeElement).toBe(area())

    thumbnail(2).focus()
    press(thumbnail(2), 'ArrowRight')
    expectPage(3)
    expect(document.activeElement).toBe(thumbnail(2))
    press(thumbnail(2), 'ArrowRight')
    expectPage(3)

    previous().focus()
    press(previous(), 'ArrowLeft')
    expectPage(2)
    expect(document.activeElement).toBe(previous())
    press(previous(), 'ArrowLeft')
    expectPage(1)
    expect(document.activeElement).toBe(next())
    press(next(), 'ArrowRight')
    press(next(), 'ArrowRight')
    expectPage(3)
    expect(document.activeElement).toBe(previous())

    area().focus()
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
      expect(press(area(), 'ArrowLeft', { [modifier]: true })).toBe(true)
    }
    expect(press(heading(), 'ArrowLeft')).toBe(true)
    expect(press(document.body, 'ArrowLeft')).toBe(true)
    expectPage(3)
  })

  test('[web-import/R3-S5] a clicked button takes focus, so Left and Right work after it', async () => {
    // jsdom, as Safari, gives a clicked button no focus of its own.
    backend(() => json(detail()))
    open()
    await ready()

    fireEvent.click(thumbnail(2))
    expect(document.activeElement).toBe(thumbnail(2))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    expectPage(3)

    fireEvent.click(previous())
    expect(document.activeElement).toBe(previous())
    // The press disables "Previous": the other button takes its focus.
    fireEvent.click(previous())
    expectPage(1)
    expect(document.activeElement).toBe(next())
  })

  test('[web-import/R3-S13] the order is the way back, the thumbnails, the pager, the mode button, the pages button, the image area', async () => {
    setWide(true)
    backend(() => json(detail()))
    open('/teacher/imports/i1?n=2')
    await ready(pageName(2))

    const stops = [
      ...screen
        .getByRole('main')
        .querySelectorAll<HTMLElement>('a, button, [tabindex="0"]'),
    ].map(
      (stop) => stop.getAttribute('aria-label') ?? (stop.textContent as string),
    )
    expect(stops).toEqual([
      en.imports.backToList,
      thumbnailName(1),
      thumbnailName(2),
      thumbnailName(3),
      en.adminTeachers.pager.previous,
      en.adminTeachers.pager.next,
      en.imports.region.start,
      en.imports.pages.start,
      pageName(2),
    ])
    expect(area().tabIndex).toBe(0)
    expect(thumbnail(2).getAttribute('aria-current')).toBe('true')
    expect(
      document.querySelector(
        '[tabindex]:not([tabindex="-1"]):not([tabindex="0"])',
      ),
    ).toBeNull()
  })
})

describe('the thumbnail column', () => {
  const rect = (top: number, bottom: number, left = 0, right = 100): DOMRect =>
    ({ top, bottom, left, right }) as DOMRect

  // jsdom has no layout: the viewer's place and the slots are stubbed.
  function layout(places: {
    viewer: () => number
    slot?: (n: number) => DOMRect
  }) {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const strip = this.querySelector(':scope > ul')
        if (strip) return rect(0, 100)
        if (this.tagName === 'LI' && places.slot) {
          const at = [...this.parentElement!.children].indexOf(this)
          return places.slot(at + 1)
        }
        if (this.querySelector(':scope > div > ul')) {
          return rect(places.viewer(), 900)
        }
        return rect(0, 0)
      },
    )
  }
  const column = () =>
    screen.getByRole('list', { name: en.imports.viewer.thumbnails })
      .parentElement as HTMLDivElement

  test('[web-import/R3-S1] from 64rem the column is as high as the window leaves under the page header', async () => {
    let top = 180
    layout({ viewer: () => top })
    setWide(true)
    backend(() => json(detail()))
    open()
    await ready()

    expect(column().style.maxHeight).toBe(
      'calc(100dvh - 180px - var(--space-page))',
    )
    // A title that wraps moves the viewer down.
    top = 240
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(column().style.maxHeight).toBe(
      'calc(100dvh - 240px - var(--space-page))',
    )
    act(() => setWide(false))
    expect(column().style.maxHeight).toBe('')

    const rules = css('PageThumbnails')
    const wide = rules.slice(rules.indexOf('@media (min-width: 64rem)'))
    expect(wide).toContain('position: sticky')
    expect(wide).toContain('overflow: hidden auto')
    expect(rules).toContain('overflow-x: auto')
  })

  test('[web-import/R3-S1] the column is refitted when what is above it changes height without a window resize', async () => {
    let top = 180
    let resized = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe() {
          resized = this.callback
        }
        disconnect() {}
      },
    )
    layout({ viewer: () => top })
    setWide(true)
    backend(() => json(detail()))
    open()
    await ready()

    top = 240
    act(() => resized())
    expect(column().style.maxHeight).toBe(
      'calc(100dvh - 240px - var(--space-page))',
    )
  })

  test('the hover of a thumbnail is for pointers that hover only', () => {
    const rules = css('PageThumbnails')
    expect(rules.match(/:hover/g)).toHaveLength(1)
    expect(rules).toMatch(/@media \(hover: hover\) \{\s*\.button:hover/)
    // The selected fill comes later, so it wins.
    expect(rules.indexOf('@media (hover: hover)')).toBeLessThan(
      rules.indexOf("[aria-current='true']"),
    )
  })

  test('the selection bar of the column starts on the page’s edge', () => {
    expect(/\.box \{[^}]*\}/.exec(css('PageThumbnails'))![0]).toContain(
      'margin-inline-start: calc(-1 * var(--space-adjacent))',
    )
  })

  test('[web-import/R3-S3] the current thumbnail is scrolled into view inside the strip only', async () => {
    layout({
      viewer: () => 0,
      slot: (n) => rect((n - 1) * 150, n * 150, (n - 1) * 150, n * 150),
    })
    const moved = vi.fn()
    window.scrollTo = moved
    backend(() => json(detail()))
    open('/teacher/imports/i1?n=3')
    await ready(pageName(3))

    // Slot 3 ends at 450, the strip at 100.
    expect(column().scrollTop).toBe(350)
    expect(column().scrollLeft).toBe(350)
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled()
    expect(moved).not.toHaveBeenCalled()

    fireEvent.click(thumbnail(1))
    // Slot 1 starts at 0: nothing above or left of the strip, but it ends below it.
    expect(column().scrollTop).toBe(400)
  })
})

describe('the states of the viewer', () => {
  test('[web-import/R3-S7] while the import is read it says so', async () => {
    const first = held()
    backend(() => first.promise)
    open()

    // Not the session's own "Loading…": the read is on its way.
    await waitFor(() => expect(reads()).toHaveLength(1))
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await act(async () => first.resolve(json(detail())))
    await ready()
  })

  test.each([
    ['a 500', () => problem(500)],
    ['an unknown status', () => json(detail(3, { status: 'lost' }))],
  ])(
    '[web-import/R3-S7] %s is an alert with a retry that gives the h1 focus',
    async (_name, failure) => {
      let answer: () => Answer = failure
      backend(() => answer())
      open()

      expect((await screen.findByRole('alert')).textContent).toBe(
        en.imports.viewer.loadFailed,
      )
      expect(screen.queryByText(en.ui.loading)).toBeNull()

      const again = held()
      answer = () => again.promise
      retryButton().focus()
      fireEvent.click(retryButton())
      fireEvent.click(retryButton())
      expect(reads()).toHaveLength(2)
      expect(document.activeElement).toBe(retryButton())
      await act(async () => again.resolve(json(detail())))
      await ready()
      expect(document.activeElement).toBe(heading())
    },
  )

  test('[web-import/R3-S7] a retry that fails again keeps focus on "Try again"', async () => {
    backend(() => problem(500))
    open()
    await screen.findByRole('alert')

    retryButton().focus()
    await act(async () => fireEvent.click(retryButton()))
    expect(reads()).toHaveLength(2)
    expect(document.activeElement).toBe(retryButton())
  })

  test('[web-import/R3-S7] a retry answered with 404 shows the file is gone, focus on the h1', async () => {
    let answer: () => Answer = () => problem(500)
    backend(() => answer())
    open()
    await screen.findByRole('alert')

    answer = () => problem(404, 'NOT_FOUND')
    retryButton().focus()
    fireEvent.click(retryButton())
    await screen.findByText(en.imports.viewer.notAvailable)
    await waitForFocus(heading())
  })

  test('[web-import/R3-S7] a 404 on a retry gives the h1 focus also when focus went to <body> while the read ran', async () => {
    let answer: () => Answer = () => problem(500)
    backend(() => answer())
    open()
    await screen.findByRole('alert')

    const again = held()
    answer = () => again.promise
    fireEvent.click(retryButton())
    // Focus may have gone to <body> while the read ran.
    retryButton().blur()
    expect(document.activeElement).toBe(document.body)
    await act(async () => again.resolve(problem(404, 'NOT_FOUND')))
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(document.activeElement).toBe(heading())
  })

  test.each([false, true])(
    '[web-import/R3-S8] a 404 says the file is not available and links to the list (wide %s)',
    async (wide) => {
      vi.useFakeTimers()
      setWide(wide)
      backend(() => problem(404, 'NOT_FOUND'))
      open('/teacher/imports/nope?courseId=c1&lessonId=l1')
      await act(() => vi.advanceTimersByTimeAsync(0))

      expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
      const link = screen.getByRole('link', { name: en.imports.backToList })
      expect(link.getAttribute('href')).toBe(
        '/teacher/imports?courseId=c1&lessonId=l1',
      )
      expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
      expect(screen.queryByRole('img', { name: /Page/ })).toBeNull()
      expect(document.activeElement).toBe(document.body)
      await act(() => vi.advanceTimersByTimeAsync(30_000))
      expect(reads()).toHaveLength(1)
    },
  )

  test.each(['STUDENT', 'ADMIN', 'signed out'])(
    '[web-import/R3-S8] %s does not get the viewer',
    async (role) => {
      fetchMock.mockImplementation((url: string) =>
        Promise.resolve(
          url === '/api/me' && role !== 'signed out'
            ? json({ ...teacher, role })
            : problem(url === '/api/me' ? 401 : 404),
        ),
      )
      open()
      await waitFor(() =>
        expect(window.location.pathname).not.toBe('/teacher/imports/i1'),
      )
      expect(
        screen.queryByRole('heading', { name: en.imports.viewer.title }),
      ).toBeNull()
      expect(reads()).toHaveLength(0)
    },
  )
})

describe('a processing import', () => {
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  let hidden = false

  function setHidden(value: boolean) {
    hidden = value
    return act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    })
  }

  async function follow(answer: () => Answer) {
    vi.useFakeTimers()
    hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    backend(answer)
    const view = open()
    await pass(0)
    expect(reads()).toHaveLength(1)
    return view
  }

  const statuses = () => statusTexts().map((text) => text.replace(/\s+/g, ' '))
  const noViewer = () => {
    expect(screen.queryByRole('img', { name: /Page/ })).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
    expect(
      screen.queryByRole('button', { name: en.adminTeachers.pager.next }),
    ).toBeNull()
  }

  test('[web-import/R3-S9] is read 3 s after each answer until ready, announcing start and end only', async () => {
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())

    expect(statuses()).toEqual([en.imports.viewer.processing])
    expect(screen.queryByText(/so far/)).toBeNull()
    noViewer()

    answer = () => json(processing({ pagesRendered: 4 }))
    await pass(2999)
    expect(reads()).toHaveLength(1)
    await pass(1)
    expect(reads()).toHaveLength(2)
    const count = screen.getByText(/so far/)
    expect(count.textContent).toBe('4\u00a0pages so far')
    // Not in a live region: only the start, the end and a failure are announced.
    expect(count.closest('[role="status"], [role="alert"]')).toBeNull()
    expect(statuses()).toEqual([en.imports.viewer.processing])
    noViewer()

    const slow = held()
    answer = () => slow.promise
    await pass(3000)
    await pass(10_000)
    expect(reads()).toHaveLength(3)

    await act(async () => slow.resolve(json(detail())))
    expect(image().getAttribute('alt')).toBe(pageName(1))
    expect(statuses()).toEqual([en.imports.viewer.ready])
    expect(screen.queryByText(en.imports.viewer.processing)).toBeNull()
    await pass(30_000)
    expect(reads()).toHaveLength(3)
  })

  test('[web-client/R51-S9] A polling page goes on', async () => {
    // given a processing import and one poll that is never answered
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())
    answer = () => unanswered((reads().at(-1)![1] as RequestInit).signal)
    await pass(3000)
    expect(reads()).toHaveLength(2)
    answer = () => json(processing())

    // when 30 seconds pass from that poll, then the poll wait
    await pass(30_000)
    await pass(2999)
    expect(reads()).toHaveLength(2)
    await pass(1)

    // then the next poll is sent
    expect(reads()).toHaveLength(3)
  })

  test('[web-import/R3-S9] an import that is ready at once is not announced', async () => {
    await follow(() => json(detail()))
    expect(statuses()).toEqual([])
  })

  const CODES = [
    ['PDF_ENCRYPTED', 'PDF_ENCRYPTED'],
    ['PDF_UNREADABLE', 'PDF_UNREADABLE'],
    ['PDF_TOO_MANY_PAGES', 'PDF_TOO_MANY_PAGES'],
    ['IMPORT_QUOTA_EXCEEDED', 'IMPORT_QUOTA_EXCEEDED'],
    ['SOMETHING_NEW', 'unknown'],
    [undefined, 'unknown'],
  ] as const

  test.each(
    CODES.flatMap(([code, key]) =>
      (['en', 'ru'] as const).map((language) => [code, key, language] as const),
    ),
  )(
    '[web-import/R3-S10] a failed import with %s reads the text of %s (%s)',
    async (code, key, language) => {
      await i18next.changeLanguage(language)
      const over = { status: 'failed', pageCount: null, pages: [] }
      await follow(() => json(detail(0, { ...over, failureCode: code })))

      expect(screen.getByRole('alert').textContent).toBe(
        { en, ru }[language].imports.failure[key],
      )
      expect(screen.queryByRole('img', { name: /./ })).toBeNull()
      await pass(30_000)
      expect(reads()).toHaveLength(1)
    },
  )

  test('[web-import/R3-S10] the failure after processing is an alert and ends the reading', async () => {
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())

    answer = () =>
      json(processing({ status: 'failed', failureCode: 'PDF_ENCRYPTED' }))
    await pass(3000)
    expect(screen.getByRole('alert').textContent).toBe(
      en.imports.failure.PDF_ENCRYPTED,
    )
    expect(statuses()).toEqual([])
    await pass(30_000)
    expect(reads()).toHaveLength(2)
  })

  test('[web-import/R3-S11] a failed read keeps the state, a 404 ends the reading', async () => {
    let answer: () => Answer = () => json(processing({ pagesRendered: 2 }))
    await follow(() => answer())

    answer = () => problem(500)
    await pass(3000)
    expect(reads()).toHaveLength(2)
    expect(screen.getByText(en.imports.viewer.processing)).toBeTruthy()
    expect(screen.getByText(/so far/)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()

    answer = () => problem(404, 'NOT_FOUND')
    await pass(2999)
    expect(reads()).toHaveLength(2)
    await pass(1)
    expect(reads()).toHaveLength(3)
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(screen.queryByText(en.imports.viewer.processing)).toBeNull()
    await pass(30_000)
    expect(reads()).toHaveLength(3)
  })

  test('[web-import/R3-S11] a 404 that takes away the focused "Back to imports" hands the focus to the h1', async () => {
    setWide(true)
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())
    screen.getByRole('link', { name: en.imports.backToList }).focus()

    answer = () => problem(404, 'NOT_FOUND')
    await pass(3000)
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(document.activeElement).toBe(heading())
  })

  test('[web-import/R3-S11] a 404 of a poll leaves focus on <body> when no control had it', async () => {
    setWide(true)
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())
    expect(document.activeElement).toBe(document.body)

    answer = () => problem(404, 'NOT_FOUND')
    await pass(3000)
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
  })

  test('[web-client/R36-S9] a view change to a gone import leaves focus on its h1', async () => {
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())

    const other = held()
    answer = () => other.promise
    act(() => {
      // A key of its own, as the router's navigations have: a view change.
      window.history.pushState({ key: 'i2' }, '', '/teacher/imports/i2')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await pass(0)
    expect(document.activeElement).toBe(heading())
    await act(async () => other.resolve(problem(404, 'NOT_FOUND')))
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(document.activeElement).toBe(heading())
  })

  test('[web-import/R3-S11] nothing is read while the tab is hidden, one at once on return', async () => {
    let answer: () => Answer = () => json(processing())
    await follow(() => answer())

    await setHidden(true)
    await pass(30_000)
    expect(reads()).toHaveLength(1)

    const slow = held()
    answer = () => slow.promise
    await setHidden(false)
    expect(reads()).toHaveLength(2)

    await setHidden(true)
    await setHidden(false)
    await pass(30_000)
    expect(reads()).toHaveLength(2)
  })

  test('[web-import/R3-S11] leaving aborts the read and sends nothing more', async () => {
    const errors = vi.spyOn(console, 'error')
    let answer: () => Answer = () => json(processing())
    const view = await follow(() => answer())
    const slow = held()
    answer = () => slow.promise
    await pass(3000)
    const signal = (reads()[1][1] as RequestInit).signal!
    expect(signal.aborted).toBe(false)

    view.unmount()
    expect(signal.aborted).toBe(true)
    await act(async () => slow.resolve(json(processing())))
    expect(vi.getTimerCount()).toBe(0)
    await pass(30_000)
    expect(reads()).toHaveLength(2)
    expect(errors).not.toHaveBeenCalled()
  })

  test('[web-import/R3-S11] another import starts fresh and the old one is not read again', async () => {
    let answer: () => Answer = () => json(processing({ pagesRendered: 7 }))
    await follow(() => answer())

    const other = held()
    answer = () => other.promise
    act(() => {
      window.history.pushState({}, '', '/teacher/imports/i2')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await pass(0)
    expect(screen.queryByText(/so far/)).toBeNull()
    expect(screen.getByText(en.ui.loading)).toBeTruthy()
    await pass(30_000)
    expect(reads().map((call) => call[0])).toEqual([
      '/api/teacher/imports/i1',
      '/api/teacher/imports/i2',
    ])
  })
})

describe('an image that does not load', () => {
  async function failImage(answer: () => Answer) {
    backend(() => answer())
    open('/teacher/imports/i1?n=2')
    await ready(pageName(2))
    fireEvent.error(thumbnail(3).querySelector('img')!)
    fireEvent.error(image())
  }

  test('[web-import/R3-S12] an alert stands in its place, and the failed thumbnail shows its number', async () => {
    await failImage(() => json(detail()))

    expect(screen.getByRole('alert').textContent).toBe(
      en.imports.viewer.imageFailed,
    )
    expect(screen.queryByRole('img', { name: /Page/ })).toBeNull()
    const group = screen.getByRole('group', { name: pageName(2) })
    expect(group.contains(retryButton())).toBe(true)
    expect(thumbnail(3).textContent).toBe('3')
    expect(thumbnail(3).querySelector('img')).toBeNull()
    // It keeps the page's proportions.
    expect(thumbnail(3).querySelector('svg')?.getAttribute('viewBox')).toBe(
      '0 0 1240 1754',
    )
    // The banner fills the column: the area that holds it is stretched.
    expect(css('PageViewer')).toMatch(
      /\.area:has\(\[role='alert'\]\) \{\s*align-self: stretch;/,
    )
    expect(thumbnail(1).querySelector('img')).not.toBeNull()

    fireEvent.click(next())
    expect(image().getAttribute('src')).toContain('/pages/3/image')
    fireEvent.click(thumbnail(1))
    expect(image().getAttribute('src')).toContain('/pages/1/image')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('[web-import/R3-S12] "Try again" reads the import, then shows the image with focus on its area', async () => {
    let answer: () => Answer = () => json(detail())
    await failImage(() => answer())

    const again = held()
    answer = () => again.promise
    retryButton().focus()
    fireEvent.click(retryButton())
    fireEvent.click(retryButton())
    expect(reads()).toHaveLength(2)
    expect(screen.queryByRole('img', { name: /Page/ })).toBeNull()
    await act(async () => again.resolve(json(detail())))
    expect(image().getAttribute('alt')).toBe(pageName(2))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(area())
  })

  test('[web-import/R3-S12] focus that was moved during the retry stays', async () => {
    let answer: () => Answer = () => json(detail())
    await failImage(() => answer())

    const again = held()
    answer = () => again.promise
    retryButton().focus()
    fireEvent.click(retryButton())
    thumbnail(2).focus()
    await act(async () => again.resolve(json(detail())))
    expect(image()).toBeTruthy()
    expect(document.activeElement).toBe(thumbnail(2))
  })

  test('[web-import/R3-S12] a 404 on the retry says the file is not available, focus on the h1', async () => {
    let answer: () => Answer = () => json(detail())
    await failImage(() => answer())

    answer = () => problem(404, 'NOT_FOUND')
    retryButton().focus()
    fireEvent.click(retryButton())
    await screen.findByText(en.imports.viewer.notAvailable)
    await waitForFocus(heading())
    expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  })

  test('[web-import/R3-S12] a 404 on the retry gives the h1 focus also when focus went to <body> while the read ran', async () => {
    let answer: () => Answer = () => json(detail())
    await failImage(() => answer())

    const again = held()
    answer = () => again.promise
    fireEvent.click(retryButton())
    // Focus may have gone to <body> while the read ran.
    retryButton().blur()
    expect(document.activeElement).toBe(document.body)
    await act(async () => again.resolve(problem(404, 'NOT_FOUND')))
    expect(screen.getByText(en.imports.viewer.notAvailable)).toBeTruthy()
    expect(document.activeElement).toBe(heading())
  })

  test('[web-import/R3-S12] a lost session on the retry leads to the login page', async () => {
    let answer: () => Answer = () => json(detail())
    await failImage(() => answer())

    answer = () => problem(401, 'UNAUTHENTICATED')
    fireEvent.click(retryButton())
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
  })
})

const listRow = {
  id: 'i1',
  contentType: 'application/pdf',
  status: 'ready',
  pageCount: 3,
  createdAt: '2026-03-01T10:00:00Z',
  expiresAt: EXPIRES,
}
const rowName = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'medium',
}).format(new Date(listRow.createdAt))
const LIMITS = {
  types: [{ contentType: 'application/pdf', maxBytes: 10_000_000 }],
  quotaBytes: 500_000_000,
  usedBytes: 0,
  maxImports: 100,
  usedImports: 0,
  retentionDays: 30,
}

describe('across the two pages', () => {
  function both() {
    fetchMock.mockImplementation((url: string) => {
      const [path] = url.replace('/api/', '').split('?')
      if (path === 'me') return Promise.resolve(json(teacher))
      if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
        return Promise.resolve(json({ drafts: [], draftedPages: [] }))
      }
      if (path === 'teacher/imports/limits') {
        return Promise.resolve(json(LIMITS))
      }
      if (path === 'teacher/imports') {
        return Promise.resolve(json({ items: [listRow], total: 45 }))
      }
      if (path === 'teacher/imports/i1') {
        return Promise.resolve(json(detail()))
      }
      return Promise.resolve(problem(404, 'NOT_FOUND'))
    })
  }

  test('[web-import/R3-S6] the course and the lesson are on every address and lead back', async () => {
    setWide(true)
    both()
    open('/teacher/imports?courseId=c1&lessonId=l1')
    const addresses: string[] = []
    const note = () =>
      addresses.push(window.location.pathname + window.location.search)

    fireEvent.click(await screen.findByRole('link', { name: rowName }))
    await ready()
    note()
    fireEvent.click(next())
    note()
    fireEvent.click(thumbnail(3))
    note()
    fireEvent.click(screen.getByRole('link', { name: en.imports.backToList }))
    await screen.findByRole('link', { name: rowName })
    note()
    fireEvent.click(
      screen.getAllByRole('button', { name: en.adminTeachers.pager.next })[0],
    )
    note()

    expect(addresses).toEqual([
      '/teacher/imports/i1?courseId=c1&lessonId=l1',
      '/teacher/imports/i1?courseId=c1&lessonId=l1&n=2',
      '/teacher/imports/i1?courseId=c1&lessonId=l1&n=3',
      '/teacher/imports?courseId=c1&lessonId=l1',
      '/teacher/imports?courseId=c1&lessonId=l1&page=2',
    ])
    const back = screen.getByRole('link', { name: en.imports.back })
    expect(back.getAttribute('href')).toBe('/teacher/courses/c1/lessons/l1')
    // c1 and l1 name nothing here: only the lesson page finds that out.
    fireEvent.click(back)
    expect(await screen.findByText(en.parts.lessonNotFound)).toBeTruthy()
  })

  test('[web-import/R3-S6] at 360 px the back button of the viewer keeps them too', async () => {
    both()
    open('/teacher/imports/i1?courseId=c1&lessonId=l1&n=2')
    await ready(pageName(2))

    expect(screen.getByText(en.imports.listParent)).toBeTruthy()
    fireEvent.click(document.querySelector('[data-frame-back]')!)
    expect(window.location.pathname + window.location.search).toBe(
      '/teacher/imports?courseId=c1&lessonId=l1',
    )
  })

  test('[web-import/R1-S19] nothing of a file goes to the console, the storage or another place', async () => {
    const NAME = 'anna-passport-scan'
    const CONTENT = 'SECRET-PAGE-CONTENT'
    const ID = 'imp-secret-77'
    const written: string[] = []
    for (const method of [
      'log',
      'info',
      'warn',
      'error',
      'debug',
      'trace',
    ] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        written.push(args.map((arg) => String(arg)).join(' '))
      })
    }
    // `localStorage` and `sessionStorage` share it.
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => {
      written.push(`${key}=${value}`)
    })
    const objectUrls = vi.fn(() => 'blob:x')
    const beacons = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: objectUrls }))
    vi.stubGlobal(
      'navigator',
      Object.assign(navigator, { sendBeacon: beacons }),
    )
    const readAsDataUrl = vi.spyOn(FileReader.prototype, 'readAsDataURL')

    const uploads: { url: string; body: FormData }[] = []
    class Xhr {
      upload = {}
      status = 0
      responseText = ''
      onload: (() => void) | null = null
      url = ''
      open(_method: string, url: string) {
        this.url = url
      }
      setRequestHeader() {}
      getResponseHeader() {
        return 'application/json'
      }
      abort() {}
      send(body: FormData) {
        uploads.push({ url: this.url, body })
        this.status = uploads.length === 1 ? 500 : 201
        this.responseText =
          uploads.length === 1 ? '{}' : `{"id":"${ID}","sizeBytes":3}`
        setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('XMLHttpRequest', Xhr)

    let stored = false
    let deleted = false
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const [path] = url.replace('/api/', '').split('?')
      if (path === 'me') return Promise.resolve(json(teacher))
      if (/^teacher\/imports\/[^/]+\/drafts$/.test(path)) {
        return Promise.resolve(json({ drafts: [], draftedPages: [] }))
      }
      if (path === 'csrf') return Promise.resolve(json({}))
      if (path === 'teacher/imports/limits') {
        return Promise.resolve(json(LIMITS))
      }
      if (path === 'teacher/imports') {
        return Promise.resolve(
          json(
            stored && !deleted
              ? { items: [{ ...listRow, id: ID }], total: 1 }
              : { items: [], total: 0 },
          ),
        )
      }
      if (init?.method === 'DELETE') {
        deleted = true
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.resolve(json(detail(3, { id: ID })))
    })
    open('/teacher/imports')

    const pick = async () => {
      await screen.findByRole('button', { name: en.imports.upload.choose })
      const input = await waitFor(() => {
        const field =
          document.querySelector<HTMLInputElement>('input[type="file"]')
        expect(field).toBeTruthy()
        return field!
      })
      fireEvent.change(input, {
        target: {
          files: [new File([`%PDF-1.7 ${CONTENT}`], `${NAME}.pdf`)],
        },
      })
    }
    await pick()
    await screen.findByRole('alert')
    stored = true
    await pick()
    const openLink = await screen.findByRole('link', {
      name: en.imports.upload.open,
    })
    fireEvent.click(openLink)
    await ready()
    const viewed = [...document.querySelectorAll('[src]')].map((element) => [
      element.tagName,
      element.getAttribute('src')!,
    ])
    setWide(false)
    fireEvent.click(document.querySelector('[data-frame-back]')!)
    fireEvent.click(
      await screen.findByRole('button', { name: /^Delete: file of/ }),
    )
    fireEvent.click(
      screen.getByRole('button', { name: en.imports.delete.confirm }),
    )
    await screen.findByText(en.imports.list.deleted)

    for (const secret of [NAME, CONTENT, ID]) {
      expect(written.join('\n')).not.toContain(secret)
    }
    expect(uploads).toHaveLength(2)
    for (const { url, body } of uploads) {
      expect(url).toBe('/api/teacher/imports')
      const parts = [...body.entries()]
      expect(parts.map(([key]) => key)).toEqual(['file'])
      // The name the request carries is the fixed one, never the file's.
      expect((body.get('file') as File).name).toBe('upload')
    }
    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toMatch(/^\/api\//)
      const sent = JSON.stringify([url, init])
      expect(sent).not.toContain(NAME)
      expect(sent).not.toContain(CONTENT)
    }
    expect(viewed).toEqual(
      expect.arrayContaining([
        ['IMG', `/api/teacher/imports/${ID}/pages/1/image`],
      ]),
    )
    for (const [tag, src] of viewed) {
      expect(tag).toBe('IMG')
      expect(src).toMatch(
        new RegExp(`^/api/teacher/imports/${ID}/pages/\\d+/image$`),
      )
    }
    expect(objectUrls).not.toHaveBeenCalled()
    expect(readAsDataUrl).not.toHaveBeenCalled()
    expect(beacons).not.toHaveBeenCalled()
  })
})
