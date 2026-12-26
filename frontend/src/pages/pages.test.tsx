import { StrictMode } from 'react'
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import { AppFrame } from '../ui/AppFrame'
import { LessonPage } from './LessonPage'
import { LoginPage } from './LoginPage'

// Anonymous unless a test sets a person: the lesson page test below is signed in.
const auth = vi.hoisted(() => ({ state: { status: 'anonymous' } as unknown }))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({
    state: auth.state,
    login: vi.fn(),
    logout: vi.fn(),
    watchLogoutFailure: () => () => {},
  }),
}))

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function problemResponse() {
  return new Response(
    JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
    {
      status: 401,
      headers: { 'Content-Type': 'application/problem+json' },
    },
  )
}

test('[web-client/R12-S2] Backend cannot be reached', async () => {
  const failures: Array<[string, () => Promise<Response>]> = [
    ['network error', () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      'non-problem 502',
      async () =>
        new Response('<html>Bad Gateway</html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        }),
    ],
    [
      'HTML 200 such as a captive portal',
      async () =>
        new Response('<html>Sign in</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
    ],
    [
      'JSON 200 whose body drops',
      async () => {
        const body = new ReadableStream({
          start: (stream) => stream.error(new TypeError('dropped')),
        })
        return new Response(body, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      },
    ],
  ]

  const triggers: Array<[string, () => void]> = [
    [
      'visibilitychange',
      () => document.dispatchEvent(new Event('visibilitychange')),
    ],
    ['online', () => window.dispatchEvent(new Event('online'))],
  ]

  for (const [trigger, fire] of triggers) {
    for (const [failure, respond] of failures) {
      const name = `${failure} on ${trigger}`
      // given
      fetchMock.mockImplementationOnce(respond)

      // when
      const view = render(
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>,
      )
      await act(async () => fire())

      // then
      const main = within(screen.getByRole('main'))
      const heading = main.getByRole('heading', { name: en.login.title })
      const alert = await main.findByRole('alert')
      expect(alert.textContent, name).toBe(en.login.unreachable)
      expect(
        heading.compareDocumentPosition(alert) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        name,
      ).toBeTruthy()
      view.unmount()
    }
  }
})

test('A problem response whose body read fails counts as unreachable', async () => {
  const response = problemResponse()
  vi.spyOn(response, 'text').mockRejectedValue(new TypeError('network error'))
  fetchMock.mockResolvedValueOnce(response)

  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe(en.login.unreachable)
})

test('Any response with a problem body or a 2xx status means the backend is reachable', async () => {
  const responses: Array<[string, () => Response]> = [
    ['problem 401', problemResponse],
    [
      '2xx',
      () =>
        new Response('{}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ],
  ]

  for (const [, respond] of responses) {
    fetchMock.mockResolvedValueOnce(respond())

    const view = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    await expectReachable()
    view.unmount()
  }
})

test('Status is "checking" until the request finishes', async () => {
  fetchMock.mockReturnValue(new Promise(() => undefined))

  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()

  expect(screen.queryByRole('alert')).toBeNull()
})

test('A request that never answers counts as unreachable after 10 seconds', async () => {
  vi.useFakeTimers()
  try {
    fetchMock.mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(init.signal?.reason),
          )
        }),
    )

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    await act(() => vi.advanceTimersByTimeAsync(9_999))
    expect(screen.queryByRole('alert')).toBeNull()

    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('alert').textContent).toBe(en.login.unreachable)
  } finally {
    vi.useRealTimers()
  }
})

test('A JSON content type with parameters or a +json suffix is reachable', async () => {
  for (const contentType of [
    'Application/JSON; charset=utf-8',
    'application/vnd.api+json',
  ]) {
    fetchMock.mockResolvedValueOnce(
      new Response('{}', {
        status: 200,
        headers: { 'Content-Type': contentType },
      }),
    )
    const view = render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    await expectReachable()
    view.unmount()
  }
})

test('Unmounting aborts the running request', async () => {
  let signal: AbortSignal | undefined | null
  fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
    signal = init?.signal
    return new Promise(() => undefined)
  })
  const view = render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()
  expect(signal?.aborted).toBe(false)

  view.unmount()

  expect(signal?.aborted).toBe(true)
})

test('A JSON 200 whose body hangs is unreachable after 10 seconds', async () => {
  vi.useFakeTimers()
  try {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = new ReadableStream({
        start(stream) {
          init?.signal?.addEventListener('abort', () =>
            stream.error(init.signal?.reason),
          )
        },
      })
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    await act(() => vi.advanceTimersByTimeAsync(9_999))
    expect(screen.queryByRole('alert')).toBeNull()

    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('alert').textContent).toBe(en.login.unreachable)
  } finally {
    vi.useRealTimers()
  }
})

test('The status check does not send cookies', async () => {
  fetchMock.mockResolvedValue(problemResponse())
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()

  await expectReachable()

  expect(fetchMock.mock.calls[0][1].credentials).toBe('omit')
})

// The page sends no check on load (web-client R12): this starts one.
function comeOnline() {
  return act(async () => {
    window.dispatchEvent(new Event('online'))
  })
}

function stubHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
  Reflect.deleteProperty(document, 'hidden')
})

test('[web-client/R12-S4] Page checks again when the tab is shown, and not on a timer', async () => {
  // given
  vi.useFakeTimers()
  try {
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(problemResponse())
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByRole('alert').textContent).toBe(en.login.unreachable)
    stubHidden(true)

    // when
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => stubHidden(false))
    await act(() => vi.advanceTimersByTimeAsync(0))

    // then
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('Becoming hidden does not start a check', async () => {
  fetchMock.mockResolvedValue(problemResponse())
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()
  await expectReachable()

  await act(async () => stubHidden(true))

  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('The browser coming online starts a check, without showing "checking"', async () => {
  fetchMock
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(problemResponse())
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()
  await screen.findByText(en.login.unreachable)

  await act(async () => {
    window.dispatchEvent(new Event('online'))
  })

  await expectReachable(2)
})

test('A check does not start while another is running', async () => {
  fetchMock.mockReturnValue(new Promise(() => undefined))
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()

  await act(async () => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })

  expect(fetchMock).toHaveBeenCalledTimes(1)
})

function deferredFetch() {
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<Response>((_resolve, rej) => {
    reject = rej
  })
  return { promise, reject }
}

for (const [name, fire] of [
  ['online', () => window.dispatchEvent(new Event('online'))],
  [
    'visibilitychange',
    () => document.dispatchEvent(new Event('visibilitychange')),
  ],
] as const) {
  test(`A ${name} event during a running check causes one more check when it ends`, async () => {
    const first = deferredFetch()
    fetchMock
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(problemResponse())
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    await act(async () => fire())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => first.reject(new TypeError('Failed to fetch')))

    await expectReachable()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
}

test('Several events during one check cause only one more check', async () => {
  const first = deferredFetch()
  fetchMock
    .mockReturnValueOnce(first.promise)
    .mockResolvedValue(problemResponse())
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()

  await act(async () => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('online'))
  })
  await act(async () => first.reject(new TypeError('Failed to fetch')))

  await expectReachable()
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('A visibilitychange to hidden during a running check causes no more check', async () => {
  const first = deferredFetch()
  fetchMock.mockReturnValueOnce(first.promise)
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()

  await act(async () => stubHidden(true))
  await act(async () => first.reject(new TypeError('Failed to fetch')))

  expect(await screen.findByText(en.login.unreachable)).toBeTruthy()
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('The request timer is cleared when the check ends', async () => {
  vi.useFakeTimers()
  try {
    fetchMock.mockResolvedValue(problemResponse())
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    await act(() => vi.advanceTimersByTimeAsync(0))

    expect(screen.queryByRole('alert')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

test('A 2xx response that is not JSON is released by the 10 s limit of the check', async () => {
  vi.useFakeTimers()
  try {
    // given an HTML body that never ends
    let signal: AbortSignal | null | undefined
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
      signal = init?.signal
      const body = new ReadableStream({
        start(stream) {
          init?.signal?.addEventListener('abort', () =>
            stream.error(init.signal?.reason),
          )
        },
      })
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    })
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()

    // then nothing before the limit
    await act(() => vi.advanceTimersByTimeAsync(9_999))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(signal?.aborted).toBe(false)

    // and at the limit the warning, with the body released
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('alert').textContent).toBe(en.login.unreachable)
    expect(signal?.aborted).toBe(true)
  } finally {
    vi.useRealTimers()
  }
})

test('A hidden tab is checked once, only when the browser comes online', async () => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => true,
  })
  fetchMock.mockResolvedValue(problemResponse())
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  expect(fetchMock).not.toHaveBeenCalled()
  await comeOnline()

  await expectReachable()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('Nothing is sent on a timer', async () => {
  vi.useFakeTimers()
  try {
    fetchMock.mockImplementation(async () => problemResponse())
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )
    await comeOnline()
    await act(() => vi.advanceTimersByTimeAsync(0))

    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000))

    expect(fetchMock).toHaveBeenCalledTimes(1)
  } finally {
    vi.useRealTimers()
  }
})

test('StrictMode leaves one active setup', async () => {
  fetchMock.mockImplementation(async () => problemResponse())
  render(
    <StrictMode>
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </StrictMode>,
  )
  await comeOnline()
  await expectReachable()
  const afterStart = fetchMock.mock.calls.length

  await act(async () => {
    window.dispatchEvent(new Event('online'))
  })

  await waitForCalls(afterStart + 1)
  expect(fetchMock.mock.calls.length - afterStart).toBe(1)
})

test('Unmounting removes the listeners', async () => {
  fetchMock.mockImplementation(async () => problemResponse())
  const view = render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
  await comeOnline()
  await expectReachable()
  view.unmount()

  window.dispatchEvent(new Event('online'))
  document.dispatchEvent(new Event('visibilitychange'))

  expect(fetchMock).toHaveBeenCalledTimes(1)
})

async function expectReachable(count?: number) {
  await waitFor(() =>
    count === undefined
      ? expect(fetchMock).toHaveBeenCalled()
      : expect(fetchMock).toHaveBeenCalledTimes(count),
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 10)))
  expect(screen.queryByText(en.login.unreachable)).toBeNull()
}

async function waitForCalls(count: number) {
  await vi.waitFor(() =>
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(count),
  )
}

test('[web-client/R36-S1] The lesson page has one h1, its landmarks, the skip target and the builder layout', async () => {
  auth.state = {
    status: 'user',
    user: {
      id: '1',
      name: 'Anna Smith',
      email: 'anna@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
    },
  }
  const real = window.matchMedia
  window.matchMedia = ((query: string) => {
    const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
    return {
      media: query,
      onchange: null,
      matches: !Number.isNaN(rem) && 1280 >= rem * 16,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
      addListener() {},
      removeListener() {},
    }
  }) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = vi.fn()
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  fetchMock.mockImplementation((url: string) => {
    const path = String(url).replace('/api/', '')
    if (path === 'teacher/courses/c1') {
      return Promise.resolve(
        json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
          targetLanguage: null,
        }),
      )
    }
    if (path === 'teacher/courses/c1/lessons') {
      return Promise.resolve(
        json([{ id: 'l1', title: 'Greetings', position: 1 }]),
      )
    }
    if (path.endsWith('/items')) return Promise.resolve(json([]))
    return Promise.resolve(
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    )
  })
  try {
    render(
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1']}>
        <Routes>
          <Route element={<AppFrame />}>
            <Route
              path="/teacher/courses/:courseId/lessons/:lessonId"
              element={<LessonPage />}
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByRole('list', { name: en.parts.listLabel })

    // one h1, in the main landmark; the skip link points at it
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    const main = screen.getByRole('main')
    expect(main.contains(headings[0])).toBe(true)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    const skip = screen.getByRole('link', { name: en.frame.skipToMain })
    expect(skip.getAttribute('href')).toBe(`#${main.id}`)
    expect(main.getAttribute('tabindex')).toBe('-1')

    // two panes: the tree is a navigation beside the main landmark, not inside it
    const tree = screen.getByRole('navigation', { name: en.tree.label })
    expect(main.contains(tree)).toBe(false)
    expect(tree.parentElement).toBe(main.parentElement)
    expect(
      tree.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // no header; the rail holds the plain-text wordmark, then the nav and "Profile"
    expect(screen.queryByRole('banner')).toBeNull()
    expect(screen.queryByRole('button', { name: /^(Back|Назад):/ })).toBeNull()
    const wordmark = screen.getByText('teachdash')
    expect(wordmark.getAttribute('translate')).toBe('no')
    expect(wordmark.closest('a')).toBeNull()
    const nav = screen.getByRole('navigation', { name: en.rail.label })
    expect(
      wordmark.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      [en.rail.courses, '/teacher'],
      [en.rail.students, '/teacher/students'],
    ])
    expect(
      within(nav).getByRole('button', {
        name: new RegExp(`^${en.header.profile}`),
      }),
    ).toBeTruthy()
    const links = within(nav).getAllByRole('link')
    for (const link of links) expect(link.querySelector('svg')).toBeTruthy()
    const buttons = within(nav.parentElement!).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual([
      en.header.profile,
    ])
    expect(nav.contains(buttons[0])).toBe(true)
    expect(links.at(-1)!.nextElementSibling).toBe(buttons[0])
  } finally {
    window.matchMedia = real
    auth.state = { status: 'anonymous' }
  }
})

test('[web-content-items/R1-S23] With item rows and the editor pane the lesson page keeps one h1, one main landmark and its skip target', async () => {
  auth.state = {
    status: 'user',
    user: {
      id: '1',
      name: 'Anna Smith',
      email: 'anna@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
    },
  }
  const real = window.matchMedia
  window.matchMedia = ((query: string) => {
    const rem = Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? NaN)
    return {
      media: query,
      onchange: null,
      matches: !Number.isNaN(rem) && 1280 >= rem * 16,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
      addListener() {},
      removeListener() {},
    }
  }) as unknown as typeof window.matchMedia
  Element.prototype.scrollIntoView = vi.fn()
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  const item = (id: string, text: string, position: number) => ({
    id,
    type: 'theory',
    title: null,
    payload: { text },
    position,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  })
  fetchMock.mockImplementation((url: string) => {
    const path = String(url).replace('/api/', '')
    if (path === 'teacher/courses/c1') {
      return Promise.resolve(
        json({
          id: 'c1',
          title: 'English B1',
          instructionLanguage: 'en',
          targetLanguage: null,
        }),
      )
    }
    if (path === 'teacher/courses/c1/lessons') {
      return Promise.resolve(
        json([{ id: 'l1', title: 'Greetings', position: 1 }]),
      )
    }
    if (path.endsWith('/items')) {
      return Promise.resolve(
        json([item('i1', 'Hello', 1), item('i2', 'Goodbye', 2)]),
      )
    }
    return Promise.resolve(
      json([{ id: 'p1', title: 'Vocabulary', position: 1 }]),
    )
  })
  try {
    render(
      <MemoryRouter initialEntries={['/teacher/courses/c1/lessons/l1?item=i2']}>
        <Routes>
          <Route element={<AppFrame />}>
            <Route
              path="/teacher/courses/:courseId/lessons/:lessonId"
              element={<LessonPage />}
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    const rows = await screen.findByRole('list', {
      name: 'Items in “Vocabulary”',
    })
    const editor = await screen.findByRole('region', {
      name: en.items.editor.label,
    })

    // still one h1 (the lesson title) and one main landmark, with the skip target
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0].textContent).toBe('Greetings')
    const main = screen.getByRole('main')
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(main.getAttribute('tabindex')).toBe('-1')
    expect(
      screen
        .getByRole('link', { name: en.frame.skipToMain })
        .getAttribute('href'),
    ).toBe(`#${main.id}`)

    // the rows are in main, the editor pane is a named region beside it, not inside it
    expect(main.contains(rows)).toBe(true)
    expect(within(rows).getAllByRole('button')).toHaveLength(2)
    expect(main.contains(editor)).toBe(false)
    expect(editor.parentElement).toBe(main.parentElement)
    expect(
      main.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // the item heading is an h2 inside the pane; the page has no second h1
    expect(within(editor).getByRole('heading', { level: 2 }).textContent).toBe(
      'Theory',
    )
  } finally {
    window.matchMedia = real
    auth.state = { status: 'anonymous' }
  }
})
