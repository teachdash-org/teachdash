import { act, cleanup, renderHook } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import i18n from '../i18n'
import { FakeEventSource } from '../test-eventsource'
import { setForbiddenHandler, setUnauthorizedHandler } from './client'
import { useLiveStream, type LiveEventHandlers } from './useLiveStream'

const STREAM = 'student/live-session/events'
const SESSION = 'student/live-session'
const MINUTE = 60_000
const LOST = 'Connection lost. Reconnecting…'
const RESTORED = 'Connection restored.'

type Answer = (init?: RequestInit) => Response | Promise<Response>

let requests: { path: string; signal?: AbortSignal | null }[]
let sessionAnswer: Answer
let meAnswer: Answer
let unauthorized: ReturnType<typeof vi.fn<() => void>>
let forbidden: ReturnType<typeof vi.fn<() => Promise<void>>>

const json =
  (body: unknown, status = 200): Answer =>
  () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
const problem =
  (status: number, code?: string): Answer =>
  () =>
    new Response(JSON.stringify({ code }), {
      status,
      headers: { 'Content-Type': 'application/problem+json' },
    })
const noContent: Answer = () => new Response(null, { status: 204 })
const networkError: Answer = () => Promise.reject(new TypeError('offline'))
// No answer until the request is cancelled.
const silence: Answer = (init) =>
  new Promise((_, reject) => {
    init?.signal?.addEventListener('abort', () =>
      reject(new DOMException('aborted', 'AbortError')),
    )
  })
const active = json({ id: 's1', endedAt: null })

beforeEach(() => {
  vi.useFakeTimers()
  FakeEventSource.instances = []
  requests = []
  sessionAnswer = active
  meAnswer = json({})
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
    requests.push({ path, signal: init?.signal })
    const answer = path === '/api/me' ? meAnswer : sessionAnswer
    return Promise.resolve(answer(init))
  })
  unauthorized = vi.fn<() => void>()
  forbidden = vi.fn<() => Promise<void>>(async () => {})
  setUnauthorizedHandler(unauthorized)
  setForbiddenHandler(forbidden)
})

afterEach(async () => {
  cleanup()
  setUnauthorizedHandler(undefined)
  setForbiddenHandler(undefined)
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await i18n.changeLanguage('en')
})

type Props = {
  url: string | null
  sessionUrl: string
  handlers: LiveEventHandlers
  onLost: () => void
  onRestored: () => void
}

function renderStream(
  overrides: Partial<Props> = {},
  options: { reactStrictMode?: boolean } = {},
) {
  const props: Props = {
    url: STREAM,
    sessionUrl: SESSION,
    handlers: {},
    onLost: vi.fn(),
    onRestored: vi.fn(),
    ...overrides,
  }
  const hook = renderHook(
    ({ url, sessionUrl, handlers, onLost, onRestored }: Props) =>
      useLiveStream(url, handlers, { sessionUrl, onLost, onRestored }),
    { initialProps: props, ...options },
  )
  return {
    ...hook,
    props,
    change: (next: Partial<Props>) => hook.rerender({ ...props, ...next }),
  }
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
// Moves the clock and runs no timer, as after a laptop's sleep.
const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms)

const streams = () => FakeEventSource.instances
const last = () => streams()[streams().length - 1]
const openStreams = () =>
  streams().filter((each) => each.readyState !== FakeEventSource.CLOSED)
const sent = (path: string) =>
  requests.filter((each) => each.path === `/api/${path}`)
const reads = () => sent(SESSION).length
const keepAlives = () => sent('me').length

const stateData = (sessionId = 's1') => ({
  sessionId,
  lessonId: 'l1',
  endedAt: null,
  partId: null,
  itemId: null,
  presence: { teacherConnected: true },
})

const emit = (name: string, data: unknown, stream = last()) =>
  act(async () => stream.emit(name, data))
const connect = (sessionId = 's1', stream = last()) =>
  emit('state', stateData(sessionId), stream)
const drop = (stream = last()) => act(async () => stream.drop())
const giveUp = (stream = last()) => act(async () => stream.fail())

let visibility: DocumentVisibilityState = 'visible'
function setVisibility(next: DocumentVisibilityState) {
  visibility = next
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility,
  )
  return act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}
const online = () =>
  act(async () => {
    window.dispatchEvent(new Event('online'))
  })
async function returnAfter(hiddenMs: number) {
  await setVisibility('hidden')
  await advance(hiddenMs)
  await setVisibility('visible')
}

// Nothing new appears before `wait` has passed, and one thing does at it.
async function expectAfter(wait: number, count: () => number) {
  const before = count()
  await advance(wait - 1)
  expect(count()).toBe(before)
  await advance(1)
  expect(count()).toBe(before + 1)
}

test('[web-live-lesson/R13-S1] The first state event connects', async () => {
  const state = vi.fn()
  const { result, props } = renderStream({ handlers: { state } })
  expect(streams().map((each) => each.url)).toEqual([`/api/${STREAM}`])
  expect(openStreams()).toHaveLength(1)
  expect(result.current).toEqual({ status: 'connecting', announcement: '' })
  await act(async () => last().open())
  expect(result.current).toEqual({ status: 'connecting', announcement: '' })

  await connect()
  expect(result.current.status).toBe('connected')
  expect(state).toHaveBeenCalledExactlyOnceWith(stateData())
  await advance(MINUTE)
  expect(props.onLost).not.toHaveBeenCalled()
  expect(props.onRestored).not.toHaveBeenCalled()
})

test('[web-client/R51-S10] A file upload and a live stream have no limit', async () => {
  // given an open live stream
  const { result, props } = renderStream()
  await act(async () => last().open())
  await connect()

  // when more than 30 seconds pass
  await advance(10 * MINUTE - 1)

  // then the stream is not closed
  expect(streams()).toHaveLength(1)
  expect(last().readyState).toBe(FakeEventSource.OPEN)
  expect(result.current.status).toBe('connected')
  expect(props.onLost).not.toHaveBeenCalled()
})

test('[web-live-lesson/R13-S2] Each event reaches the handler of its name', async () => {
  const events = {
    'state-changed': { partId: 'p1', itemId: 'i1' },
    'presence-changed': { studentId: 'u1', connected: true },
    'answer-saved': { studentId: 'u1', itemId: 'i1' },
    'answer-updated': { itemId: 'i1' },
    'draft-changed': { studentId: 'u1', itemId: 'i2' },
    ended: { sessionId: 's1', endedAt: '2026-01-01T00:00:00Z' },
  }
  const handlers = Object.fromEntries(
    Object.keys(events).map((name) => [name, vi.fn()]),
  )
  renderStream({ handlers })
  await connect()
  for (const [name, data] of Object.entries(events)) {
    await emit(name, data)
    expect(handlers[name]).toHaveBeenLastCalledWith(data)
    expect(handlers[name]).toHaveBeenCalledTimes(1)
    if (name === 'ended') continue
    await emit(name, data)
    expect(handlers[name]).toHaveBeenCalledTimes(2)
  }

  const errors = vi.fn()
  window.addEventListener('error', errors)
  const some = renderStream({ handlers: { 'answer-updated': vi.fn() } })
  await connect()
  for (const [name, data] of Object.entries(events)) {
    if (name === 'ended' || name === 'answer-updated') continue
    await emit(name, data)
  }
  expect(some.result.current).toEqual({
    status: 'connected',
    announcement: '',
  })
  expect(last().readyState).toBe(FakeEventSource.OPEN)
  expect(some.props.handlers['answer-updated']).not.toHaveBeenCalled()
  expect(errors).not.toHaveBeenCalled()
  window.removeEventListener('error', errors)
})

test('The events of added and removed students reach their handlers', async () => {
  const handlers = {
    'participant-added': vi.fn(),
    'participant-removed': vi.fn(),
  }
  renderStream({ handlers })
  await connect()

  await emit('participant-added', { studentId: 'u3' })
  await emit('participant-removed', { studentId: 'u2' })

  expect(handlers['participant-added']).toHaveBeenCalledExactlyOnceWith({
    studentId: 'u3',
  })
  expect(handlers['participant-removed']).toHaveBeenCalledExactlyOnceWith({
    studentId: 'u2',
  })
})

test('[web-live-lesson/R13-S3] A re-render keeps the stream and uses the newest handlers', async () => {
  const old = vi.fn()
  const fresh = vi.fn()
  const { change, props } = renderStream({
    handlers: { 'answer-updated': old },
  })
  await connect()
  const onRestored = vi.fn()
  const onLost = vi.fn()
  change({ handlers: { 'answer-updated': fresh }, onRestored, onLost })
  await emit('answer-updated', { itemId: 'i1' })
  expect(streams()).toHaveLength(1)
  expect(openStreams()).toHaveLength(1)
  expect(fresh).toHaveBeenCalledExactlyOnceWith({ itemId: 'i1' })
  expect(old).not.toHaveBeenCalled()

  await drop()
  await connect()
  expect(onRestored).toHaveBeenCalledTimes(1)
  expect(props.onRestored).not.toHaveBeenCalled()
})

test('[web-live-lesson/R13-S4] A malformed event is ignored', async () => {
  const state = vi.fn()
  const updated = vi.fn()
  const { result } = renderStream({
    handlers: { state, 'answer-updated': updated },
  })
  await act(async () => last().emitRaw('state', '{oops'))
  // JSON, but no state object.
  await emit('state', null)
  await emit('state', {})
  expect(state).not.toHaveBeenCalled()
  expect(result.current.status).toBe('connecting')

  await connect()
  await act(async () => last().emitRaw('answer-updated', '{oops'))
  expect(updated).not.toHaveBeenCalled()
  expect(openStreams()).toHaveLength(1)
  expect(result.current.status).toBe('connected')
  await emit('answer-updated', { itemId: 'i1' })
  expect(updated).toHaveBeenCalledExactlyOnceWith({ itemId: 'i1' })
})

test('[web-live-lesson/R13-S5] The ended event closes the stream for good', async () => {
  const data = { sessionId: 's1', endedAt: '2026-01-01T00:00:00Z' }
  const changed = vi.fn()
  let readyStateAtCall: number | undefined
  const ended = vi.fn(() => {
    readyStateAtCall = last().readyState
  })
  const page = renderStream({
    handlers: { ended, 'state-changed': changed },
  })
  await connect()
  // An announced restore, so that there is a text to clear.
  await drop()
  await advance(8_000)
  await connect()
  expect(page.result.current.announcement).toBe(RESTORED)

  await emit('ended', data)
  expect(ended).toHaveBeenCalledExactlyOnceWith(data)
  expect(readyStateAtCall).toBe(FakeEventSource.CLOSED)
  expect(page.result.current).toEqual({ status: 'ended', announcement: '' })

  const lost = vi.mocked(page.props.onLost).mock.calls.length
  const restored = vi.mocked(page.props.onRestored).mock.calls.length
  const stream = last()
  await returnAfter(MINUTE)
  await online()
  await act(async () => {
    stream.emitLate('state-changed', { partId: null, itemId: null })
    stream.errorLate()
  })
  await advance(30 * MINUTE)
  expect(streams()).toHaveLength(1)
  expect(requests).toHaveLength(0)
  expect(changed).not.toHaveBeenCalled()
  expect(ended).toHaveBeenCalledTimes(1)
  expect(page.props.onLost).toHaveBeenCalledTimes(lost)
  expect(page.props.onRestored).toHaveBeenCalledTimes(restored)
  expect(page.result.current.status).toBe('ended')

  const bare = renderStream()
  await connect()
  await emit('ended', data)
  expect(bare.result.current).toEqual({ status: 'ended', announcement: '' })
  expect(openStreams()).toHaveLength(0)
})

test("[web-live-lesson/R13-S6] Another session's state after a reconnect ends the page", async () => {
  const state = vi.fn()
  const ended = vi.fn()
  const { result, props } = renderStream({ handlers: { state, ended } })
  await connect('s1')
  await drop()
  await connect('s2')
  expect(result.current.status).toBe('ended')
  expect(openStreams()).toHaveLength(0)
  expect(state).toHaveBeenCalledExactlyOnceWith(stateData('s1'))
  expect(props.onRestored).not.toHaveBeenCalled()
  expect(ended).not.toHaveBeenCalled()
})

test('[web-live-lesson/R13-S7] Another session in the session read ends the page', async () => {
  sessionAnswer = json({ id: 's2' })
  const { result } = renderStream()
  await connect('s1')
  await giveUp()
  expect(result.current.status).toBe('ended')
  await advance(MINUTE)
  expect(streams()).toHaveLength(1)
})

test('[web-live-lesson/R13-S8] A null url opens nothing', async () => {
  const { result, props, change } = renderStream({ url: null })
  await returnAfter(MINUTE)
  await online()
  await advance(30 * MINUTE)
  expect(streams()).toHaveLength(0)
  expect(requests).toHaveLength(0)
  expect(result.current.status).toBe('connecting')
  expect(props.onLost).not.toHaveBeenCalled()

  change({ url: STREAM })
  expect(streams()).toHaveLength(1)
  expect(openStreams()).toHaveLength(1)
  await connect()

  change({ url: null })
  expect(openStreams()).toHaveLength(0)
  expect(result.current.status).toBe('connecting')
  await returnAfter(MINUTE)
  await online()
  await advance(30 * MINUTE)
  expect(streams()).toHaveLength(1)
  expect(requests).toHaveLength(0)
})

test('[web-live-lesson/R13-S9] A changed url starts over', async () => {
  sessionAnswer = problem(500)
  const state = vi.fn()
  const { result, props, change } = renderStream({ handlers: { state } })
  await connect('s1')
  await drop()
  await advance(8_000)
  expect(result.current).toEqual({ status: 'lost', announcement: LOST })
  // The old url also has a repeated read waiting.
  await giveUp()
  expect(reads()).toBe(1)
  const old = last()

  const next = { url: 'other/events', sessionUrl: 'other' }
  change(next)
  expect(result.current).toEqual({ status: 'connecting', announcement: '' })
  expect(old.readyState).toBe(FakeEventSource.CLOSED)
  expect(openStreams().map((each) => each.url)).toEqual(['/api/other/events'])
  await connect('s2')
  expect(result.current.status).toBe('connected')
  await act(async () => {
    old.emitLate('state', stateData('s1'))
    old.errorLate()
  })
  await advance(30 * MINUTE)
  expect(state).toHaveBeenCalledTimes(2)
  expect(props.onLost).toHaveBeenCalledTimes(1)
  expect(props.onRestored).not.toHaveBeenCalled()
  expect(reads()).toBe(1)
  // One keep-alive timer: the old one is gone.
  expect(keepAlives()).toBe(3)

  const second = last()
  change({ ...next, sessionUrl: 'third' })
  expect(result.current).toEqual({ status: 'connecting', announcement: '' })
  expect(second.readyState).toBe(FakeEventSource.CLOSED)
  expect(openStreams()).toHaveLength(1)
  await connect('s3')
  expect(result.current.status).toBe('connected')
  expect(props.onRestored).not.toHaveBeenCalled()

  // A keep-alive of the old url is answered 401 only after the change.
  let answer: (response: Response) => void = () => {}
  meAnswer = () => new Promise((resolve) => (answer = resolve))
  await advance(10 * MINUTE)
  change(next)
  await connect('s4')
  await act(async () => answer(new Response(null, { status: 401 })))
  expect(result.current.status).toBe('connected')
  expect(openStreams()).toHaveLength(1)

  // An old-url event right after the commit of a new url finds its stream closed.
  const handler = vi.fn()
  const previous: { stream?: FakeEventSource } = {}
  const swapped = renderHook(
    ({ url }) => {
      useLiveStream(url, { state: handler }, { sessionUrl: SESSION })
      useLayoutEffect(() => previous.stream?.emit('state', stateData()), [url])
    },
    { initialProps: { url: STREAM } },
  )
  previous.stream = last()
  swapped.rerender({ url: 'other/events' })
  expect(handler).not.toHaveBeenCalled()
})

test('[web-live-lesson/R13-S10] A double mount leaves one stream', () => {
  renderStream({}, { reactStrictMode: true })
  expect(streams()).toHaveLength(2)
  expect(openStreams()).toHaveLength(1)
})

test('[web-live-lesson/R13-S11] Unmounting stops everything', async () => {
  const state = vi.fn()
  const handlers = { state }
  const streaming = renderStream({ handlers })
  const open = last()

  const waiting = renderStream({ handlers })
  await giveUp()

  let answer: (response: Response) => void = () => {}
  sessionAnswer = () => new Promise((resolve) => (answer = resolve))
  const reading = renderStream({ handlers })
  await giveUp()
  // As the real `fetch`, this read rejects when it is aborted.
  sessionAnswer = silence
  const aborted = renderStream({ handlers })
  await giveUp()
  expect(reads()).toBe(3)

  streaming.unmount()
  waiting.unmount()
  reading.unmount()
  aborted.unmount()
  expect(sent(SESSION)[1].signal?.aborted).toBe(true)
  await act(async () => {
    answer(new Response(JSON.stringify({ id: 's1' })))
    open.emitLate('state', stateData())
  })
  await returnAfter(MINUTE)
  await online()
  await advance(30 * MINUTE)
  expect(openStreams()).toHaveLength(0)
  expect(streams()).toHaveLength(4)
  expect(requests).toHaveLength(3)
  expect(state).not.toHaveBeenCalled()
  for (const page of [streaming, waiting, reading, aborted]) {
    expect(page.props.onLost).not.toHaveBeenCalled()
    expect(page.props.onRestored).not.toHaveBeenCalled()
  }
})

test('[web-live-lesson/R14-S1] A short drop is left to the browser and only restores', async () => {
  const log: string[] = []
  const onLost = vi.fn()
  const { result } = renderStream({
    handlers: { state: () => log.push('state') },
    onLost,
    onRestored: () => log.push('restored'),
  })
  await connect()
  await drop()
  await advance(5_000)
  expect(result.current.status).toBe('connected')
  await connect()
  expect(log).toEqual(['state', 'state', 'restored'])
  expect(streams()).toHaveLength(1)
  expect(reads()).toBe(0)
  expect(result.current).toEqual({ status: 'connected', announcement: '' })
  await advance(30 * MINUTE)
  expect(onLost).not.toHaveBeenCalled()
  expect(log).toHaveLength(3)
})

test('[web-live-lesson/R14-S2] A loss of 8 seconds is announced, then the restore', async () => {
  const log: string[] = []
  const onLost = vi.fn()
  const { result } = renderStream({
    handlers: { state: () => log.push('state') },
    onLost,
    onRestored: () => log.push('restored'),
  })
  await connect()
  await drop()
  await advance(7_900)
  expect(result.current).toEqual({ status: 'connected', announcement: '' })
  expect(onLost).not.toHaveBeenCalled()
  await advance(100)
  expect(result.current).toEqual({ status: 'lost', announcement: LOST })
  expect(onLost).toHaveBeenCalledTimes(1)
  await drop()
  await advance(20_000)
  await drop()
  expect(onLost).toHaveBeenCalledTimes(1)

  log.length = 0
  await connect()
  expect(log).toEqual(['state', 'restored'])
  expect(result.current).toEqual({
    status: 'connected',
    announcement: RESTORED,
  })
  await advance(MINUTE)
  expect(result.current.announcement).toBe(RESTORED)

  await drop()
  await advance(8_000)
  expect(result.current).toEqual({ status: 'lost', announcement: LOST })
  expect(onLost).toHaveBeenCalledTimes(2)
  log.length = 0
  await connect()
  expect(log).toEqual(['state', 'restored'])
  expect(result.current.announcement).toBe(RESTORED)

  await act(() => i18n.changeLanguage('ru'))
  expect(result.current.announcement).toBe('Соединение восстановлено.')
  expect(streams()).toHaveLength(1)
  expect(openStreams()).toHaveLength(1)
  await drop()
  await advance(8_000)
  expect(result.current.announcement).toBe(
    'Соединение потеряно. Переподключение…',
  )
})

test('[web-live-lesson/R14-S3] A first connection that fails', async () => {
  const failing = renderStream()
  await advance(7_999)
  expect(failing.result.current.status).toBe('connecting')
  await advance(1)
  expect(failing.result.current).toEqual({
    status: 'lost',
    announcement: LOST,
  })
  expect(failing.props.onLost).toHaveBeenCalledTimes(1)
  await connect()
  expect(failing.result.current).toEqual({
    status: 'connected',
    announcement: RESTORED,
  })
  expect(failing.props.onRestored).toHaveBeenCalledTimes(1)
  failing.unmount()

  const quick = renderStream()
  await drop()
  await advance(3_000)
  await connect()
  await advance(MINUTE)
  expect(quick.result.current).toEqual({
    status: 'connected',
    announcement: '',
  })
  expect(quick.props.onRestored).toHaveBeenCalledTimes(1)
  expect(quick.props.onLost).not.toHaveBeenCalled()
})

test('[web-live-lesson/R14-S4] A stream that closes without an event does not reset the waits', async () => {
  renderStream()
  await giveUp()
  await expectAfter(2_000, () => streams().length)
  await giveUp()
  await expectAfter(5_000, () => streams().length)
  await act(async () => {
    last().open()
    last().drop()
  })
  await giveUp()
  await expectAfter(10_000, () => streams().length)

  cleanup()
  requests = []
  const { result, props } = renderStream()
  for (let second = 0; second < 8; second++) {
    expect(result.current.status).toBe('connecting')
    await act(async () => {
      last().open()
      last().drop()
    })
    await advance(1_000)
  }
  expect(result.current.status).toBe('lost')
  expect(props.onLost).toHaveBeenCalledTimes(1)
  expect(requests).toHaveLength(0)
})

test('[web-live-lesson/R14-S5] The session read ends the page', async () => {
  const cases = [
    { answer: noContent, unauthorized: 0, forbidden: 0 },
    { answer: problem(404), unauthorized: 0, forbidden: 0 },
    {
      answer: json({ id: 's1', endedAt: '2026-01-01T00:00:00Z' }),
      unauthorized: 0,
      forbidden: 0,
    },
    { answer: problem(401), unauthorized: 1, forbidden: 0 },
    { answer: problem(403, 'FORBIDDEN'), unauthorized: 0, forbidden: 1 },
  ]
  for (const each of cases) {
    requests = []
    FakeEventSource.instances = []
    unauthorized.mockClear()
    forbidden.mockClear()
    sessionAnswer = each.answer
    const ended = vi.fn()
    const page = renderStream({ handlers: { ended } })
    await connect()
    await drop()
    await advance(8_000)
    expect(page.result.current.announcement).toBe(LOST)
    await giveUp()
    expect(reads()).toBe(1)
    expect(page.result.current).toEqual({ status: 'ended', announcement: '' })
    await advance(30 * MINUTE)
    expect(requests).toHaveLength(1)
    expect(streams()).toHaveLength(1)
    expect(unauthorized).toHaveBeenCalledTimes(each.unauthorized)
    expect(forbidden).toHaveBeenCalledTimes(each.forbidden)
    expect(ended).not.toHaveBeenCalled()
    page.unmount()
  }
})

test('[web-live-lesson/R14-S6] An active session gets a new stream', async () => {
  for (const answer of [active, json({ id: 's1' })]) {
    FakeEventSource.instances = []
    sessionAnswer = answer
    const page = renderStream()
    await connect()
    await giveUp()
    await expectAfter(2_000, () => streams().length)
    expect(openStreams()).toHaveLength(1)
    await connect()
    expect(page.result.current.status).toBe('connected')
    expect(page.props.onRestored).toHaveBeenCalledTimes(1)
    page.unmount()
  }
})

test('[web-live-lesson/R14-S7] A failed session read is repeated', async () => {
  for (const answer of [problem(500), networkError, silence]) {
    requests = []
    FakeEventSource.instances = []
    sessionAnswer = answer
    const page = renderStream()
    await connect()
    await giveUp()
    expect(reads()).toBe(1)
    if (answer === silence) {
      await advance(9_999)
      expect(sent(SESSION)[0].signal?.aborted).toBe(false)
      await advance(1)
      expect(sent(SESSION)[0].signal?.aborted).toBe(true)
    }
    expect(page.result.current.status).not.toBe('ended')
    await expectAfter(2_000, reads)
    expect(streams()).toHaveLength(1)
    expect(page.result.current.status).not.toBe('ended')
    page.unmount()
  }
})

test('[web-live-lesson/R14-S8] The waits grow and a state resets them', async () => {
  const waits = [2_000, 5_000, 10_000, 30_000, 30_000]

  const refused = renderStream()
  await giveUp()
  for (const wait of waits) {
    await expectAfter(wait, () => streams().length)
    await giveUp()
  }
  refused.unmount()

  sessionAnswer = problem(500)
  const failing = renderStream()
  await giveUp()
  for (const wait of waits) await expectAfter(wait, reads)
  failing.unmount()

  renderStream()
  await giveUp()
  await expectAfter(2_000, reads)
  await expectAfter(5_000, reads)
  sessionAnswer = active
  await expectAfter(10_000, reads)
  await expectAfter(2_000, () => streams().length)
  sessionAnswer = problem(500)
  await giveUp()
  await expectAfter(2_000, reads)

  sessionAnswer = active
  await expectAfter(5_000, reads)
  await expectAfter(5_000, () => streams().length)
  await connect()
  sessionAnswer = problem(500)
  await giveUp()
  sessionAnswer = active
  await expectAfter(2_000, reads)
  await expectAfter(2_000, () => streams().length)
})

test('[web-live-lesson/R14-S9] The session is kept alive every 10 minutes', async () => {
  const { result } = renderStream()
  await connect()
  meAnswer = networkError
  await expectAfter(10 * MINUTE, keepAlives)
  expect(result.current.status).toBe('connected')
  await drop()
  await advance(8_000)
  meAnswer = problem(500)
  await expectAfter(10 * MINUTE - 8_000, keepAlives)
  meAnswer = problem(403, 'FORBIDDEN')
  await expectAfter(10 * MINUTE, keepAlives)
  expect(keepAlives()).toBe(3)
  expect(result.current).toEqual({ status: 'lost', announcement: LOST })
  expect(openStreams()).toHaveLength(1)
  expect(forbidden).not.toHaveBeenCalled()
})

test('[web-live-lesson/R14-S10] A 401 of the keep-alive ends the page', async () => {
  meAnswer = problem(401)
  const ended = vi.fn()
  const { result } = renderStream({ handlers: { ended } })
  await connect()
  await advance(10 * MINUTE)
  expect(result.current.status).toBe('ended')
  expect(openStreams()).toHaveLength(0)
  expect(unauthorized).toHaveBeenCalledTimes(1)
  await online()
  await advance(30 * MINUTE)
  expect(requests).toHaveLength(1)
  expect(streams()).toHaveLength(1)
  expect(ended).not.toHaveBeenCalled()
})

test('[web-live-lesson/R14-S11] A return to the tab or to the network replaces the stream', async () => {
  for (const trigger of [() => returnAfter(MINUTE), online]) {
    FakeEventSource.instances = []
    const changed = vi.fn()
    const page = renderStream({ handlers: { 'state-changed': changed } })
    await connect()
    const old = last()
    await trigger()
    expect(old.readyState).toBe(FakeEventSource.CLOSED)
    expect(streams()).toHaveLength(2)
    expect(openStreams()).toHaveLength(1)
    await advance(7_000)
    await connect()
    // The replaced stream no longer counts.
    await act(async () => {
      old.emitLate('state-changed', { partId: null, itemId: null })
      old.errorLate()
    })
    expect(changed).not.toHaveBeenCalled()
    await advance(MINUTE)
    // A glance after the long absence keeps the stream.
    await returnAfter(1_000)
    expect(streams()).toHaveLength(2)
    expect(reads()).toBe(0)
    expect(page.props.onRestored).toHaveBeenCalledTimes(1)
    expect(page.props.onLost).not.toHaveBeenCalled()
    expect(page.result.current).toEqual({
      status: 'connected',
      announcement: '',
    })
    page.unmount()
  }

  const retrying = renderStream()
  await connect()
  await drop()
  const dropped = last()
  await advance(7_000)
  await online()
  expect(dropped.readyState).toBe(FakeEventSource.CLOSED)
  expect(openStreams()).toHaveLength(1)
  await advance(999)
  expect(retrying.result.current.status).toBe('connected')
  await advance(1)
  expect(retrying.result.current.status).toBe('lost')
  retrying.unmount()

  const silent = renderStream()
  await connect()
  await online()
  await advance(8_000)
  expect(silent.result.current.status).toBe('lost')
  silent.unmount()

  FakeEventSource.instances = []
  const glance = renderStream()
  await connect()
  await returnAfter(MINUTE - 1)
  expect(streams()).toHaveLength(1)
  expect(openStreams()).toHaveLength(1)
  glance.unmount()

  await setVisibility('hidden')
  FakeEventSource.instances = []
  renderStream()
  await connect()
  await advance(MINUTE)
  await setVisibility('visible')
  expect(streams()).toHaveLength(2)
  expect(openStreams()).toHaveLength(1)
})

test('[web-live-lesson/R14-S12] A return runs what is waiting and overdue', async () => {
  const visible = async () => {
    await setVisibility('hidden')
    await setVisibility('visible')
  }
  for (const trigger of [visible, online]) {
    for (const [answer, step] of [
      [problem(500), reads],
      [active, () => streams().length],
    ] as const) {
      for (const overdue of [true, false]) {
        requests = []
        FakeEventSource.instances = []
        sessionAnswer = answer
        const page = renderStream()
        await giveUp()
        const before = step()
        if (overdue) sleep(11 * MINUTE)
        await trigger()
        expect(step()).toBe(before + 1)
        expect(keepAlives()).toBe(overdue ? 1 : 0)
        page.unmount()
      }
    }
  }

  requests = []
  FakeEventSource.instances = []
  renderStream()
  await connect()
  await advance(5 * MINUTE)
  sleep(6 * MINUTE)
  await visible()
  expect(keepAlives()).toBe(1)
  expect(streams()).toHaveLength(1)
  await expectAfter(10 * MINUTE, keepAlives)
})

test('[web-live-lesson/R14-S13] A running session read is left alone', async () => {
  let answer: (response: Response) => void = () => {}
  sessionAnswer = () => new Promise((resolve) => (answer = resolve))
  renderStream()
  await connect()
  await giveUp()
  await setVisibility('hidden')
  sleep(MINUTE)
  await setVisibility('visible')
  await online()
  expect(reads()).toBe(1)
  expect(streams()).toHaveLength(1)

  await act(async () => answer(new Response(JSON.stringify({ id: 's1' }))))
  await expectAfter(2_000, () => streams().length)
})

test('[web-live-lesson/R14-S14] The two events of one wake open one stream', async () => {
  const streamsOf = (url: string) =>
    streams().filter((each) => each.url === `/api/${url}`)
  renderStream()
  await connect()
  renderStream({ url: 'other/events', sessionUrl: 'other' })
  await giveUp()

  await setVisibility('hidden')
  sleep(11 * MINUTE)
  await setVisibility('visible')
  await online()
  expect(streamsOf(STREAM)).toHaveLength(2)
  expect(streamsOf('other/events')).toHaveLength(2)
  expect(keepAlives()).toBe(2)

  await advance(4_999)
  await online()
  expect(streams()).toHaveLength(4)

  // `online` while still hidden replaces; the return 4999 ms later keeps the young stream.
  await setVisibility('hidden')
  sleep(MINUTE)
  await online()
  expect(streams()).toHaveLength(6)
  await advance(4_999)
  await setVisibility('visible')
  expect(streams()).toHaveLength(6)

  await advance(1)
  await online()
  expect(streams()).toHaveLength(8)
  expect(openStreams()).toHaveLength(2)
})
