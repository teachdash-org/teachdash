import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, apiRequest, discardBody } from './client'

export type LiveStreamStatus = 'connecting' | 'connected' | 'lost' | 'ended'

export type LiveEvents = {
  state: {
    sessionId: string
    lessonId: string
    endedAt: string | null
    partId: string | null
    itemId: string | null
    presence: {
      teacherConnected: boolean
      // Sent to the teacher only.
      participants?: { studentId: string; connected: boolean }[]
    }
  }
  'state-changed': { partId: string | null; itemId: string | null }
  'presence-changed':
    { studentId: string; connected: boolean } | { teacherConnected: boolean }
  'answer-saved': { studentId: string; itemId: string }
  'answer-updated': { itemId: string }
  'draft-changed': { studentId: string; itemId: string }
  // Sent to the teacher only.
  'participant-added': { studentId: string }
  'participant-removed': { studentId: string }
  ended: { sessionId: string; endedAt: string }
}

export type LiveEventHandlers = {
  [K in keyof LiveEvents]?: (data: LiveEvents[K]) => void
}

const EVENT_NAMES: readonly (keyof LiveEvents)[] = [
  'state',
  'state-changed',
  'presence-changed',
  'answer-saved',
  'answer-updated',
  'draft-changed',
  'participant-added',
  'participant-removed',
  'ended',
]

// The waits before a repeated read or a new stream; the last one repeats.
export const RETRY_WAITS_MS = [2_000, 5_000, 10_000, 30_000]
// Longer than the browser's own retry: a short drop is not reported.
const LOST_AFTER_MS = 8_000
// Shorter than the limit of `apiRequest`: a hanging read holds the schedule until it ends.
export const READ_TIMEOUT_MS = 10_000
// A stream does not extend the login session; this request does.
const KEEP_ALIVE_MS = 10 * 60_000
// A tab hidden this long gets a new stream: a dead connection raises no error.
const HIDDEN_REPLACE_MS = 60_000
// A wake raises two events; the stream the first one opened is left to answer.
const YOUNG_STREAM_MS = 5_000
// The session read answers these when there is nothing to reconnect to.
const ENDING_STATUSES: readonly (number | undefined)[] = [401, 403, 404]

type Notice = 'lost' | 'restored' | null

type View = {
  url: string | null
  sessionUrl: string
  status: LiveStreamStatus
  notice: Notice
}

/**
 * Keeps one event stream open on `/api/<url>` and reconnects it. Both paths are api paths
 * without `/api/`. `sessionUrl` is read when the browser gives up, to tell an ended session
 * from a lost connection. The hook renders nothing: the page puts `announcement` in its one
 * live region.
 *
 * Nothing is replayed after a drop, so `onRestored` means "read again what the page shows".
 * `answer-updated` may be the tab's own change and comes in bursts: treat it as idempotent,
 * debounce, and never overwrite a focused or dirty input.
 */
export function useLiveStream(
  url: string | null,
  handlers: LiveEventHandlers,
  options: {
    sessionUrl: string
    onLost?: () => void
    onRestored?: () => void
  },
): { status: LiveStreamStatus; announcement: string } {
  const { sessionUrl, onLost, onRestored } = options
  const { t } = useTranslation()
  const latest = useRef({ handlers, onLost, onRestored })
  useLayoutEffect(() => {
    latest.current = { handlers, onLost, onRestored }
  })

  const initial: View = {
    url,
    sessionUrl,
    status: 'connecting',
    notice: null,
  }
  const [view, setView] = useState(initial)
  const isCurrent = view.url === url && view.sessionUrl === sessionUrl
  if (!isCurrent) setView(initial)
  const { status, notice } = isCurrent ? view : initial

  // A layout effect: on a url change the old stream is closed before the ref above gets
  // the new page's handlers.
  useLayoutEffect(() => {
    if (url === null) return

    // Set by unmount, a url change and the end of the session.
    let stopped = false
    let source: EventSource | null = null
    let openedAt = 0
    let sourceSentState = false
    let sessionId: string | null = null
    let status: LiveStreamStatus = 'connecting'
    let notice: Notice = null
    // Since the last `state`: there was an error, a replacement or a reported loss.
    let interrupted = false
    let lossReported = false
    let lostTimer: ReturnType<typeof setTimeout> | undefined
    let pending: {
      timer: ReturnType<typeof setTimeout>
      run: () => void
    } | null = null
    let reading: AbortController | null = null
    let readWaits = 0
    let openWaits = 0
    let keptAliveAt = Date.now()
    let keepAliveTimer = setInterval(keepAlive, KEEP_ALIVE_MS)
    let hiddenSince = document.visibilityState === 'hidden' ? Date.now() : null

    const publish = () => setView({ url, sessionUrl, status, notice })

    function stop() {
      stopped = true
      source?.close()
      clearTimeout(lostTimer)
      clearTimeout(pending?.timer)
      clearInterval(keepAliveTimer)
      reading?.abort()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('online', onOnline)
    }

    function end() {
      stop()
      status = 'ended'
      notice = null
      publish()
    }

    function startLostTimer() {
      if (lostTimer !== undefined || lossReported) return
      lostTimer = setTimeout(() => {
        lostTimer = undefined
        lossReported = true
        interrupted = true
        status = 'lost'
        notice = 'lost'
        publish()
        latest.current.onLost?.()
      }, LOST_AFTER_MS)
    }

    function open() {
      const opened = new EventSource(`/api/${url}`)
      source = opened
      openedAt = Date.now()
      sourceSentState = false
      for (const name of EVENT_NAMES) {
        opened.addEventListener(name, (event) => {
          if (stopped || opened !== source) return
          let data: unknown
          try {
            data = JSON.parse((event as MessageEvent<string>).data)
          } catch {
            return
          }
          receive(name, data)
        })
      }
      opened.addEventListener('error', () => {
        if (stopped || opened !== source) return
        interrupted = true
        startLostTimer()
        // Still connecting: the browser retries by itself.
        if (opened.readyState !== EventSource.CLOSED) return
        source = null
        void readSession()
      })
    }

    function receive(name: keyof LiveEvents, data: unknown) {
      const handle = () => {
        const handler = latest.current.handlers[name] as
          ((data: unknown) => void) | undefined
        handler?.(data)
      }
      if (name === 'ended') {
        end()
        handle()
        return
      }
      if (name !== 'state') {
        handle()
        return
      }
      const received = (data as LiveEvents['state'] | null)?.sessionId
      // Not a state at all: ignored whole, as data that is not JSON.
      if (typeof received !== 'string') return
      // Another session: its state must not be mixed into this page.
      if (sessionId !== null && received !== sessionId) {
        end()
        return
      }
      sessionId = received
      sourceSentState = true
      clearTimeout(lostTimer)
      lostTimer = undefined
      openWaits = 0
      const restored = interrupted
      interrupted = false
      if (lossReported) notice = 'restored'
      lossReported = false
      status = 'connected'
      publish()
      handle()
      if (restored) latest.current.onRestored?.()
    }

    function schedule(waits: number, run: () => void) {
      const wait = RETRY_WAITS_MS[Math.min(waits, RETRY_WAITS_MS.length - 1)]
      pending = { run, timer: setTimeout(runPending, wait) }
    }

    function runPending() {
      if (pending === null) return
      const { timer, run } = pending
      clearTimeout(timer)
      pending = null
      run()
    }

    async function readSession() {
      const controller = new AbortController()
      reading = controller
      const timeout = setTimeout(() => controller.abort(), READ_TIMEOUT_MS)
      let session: { id: string; endedAt?: string | null } | null
      try {
        const response = await apiRequest(sessionUrl, {
          signal: controller.signal,
        })
        session = response.status === 204 ? null : await response.json()
      } catch (error) {
        if (stopped) return
        if (
          error instanceof ApiError &&
          ENDING_STATUSES.includes(error.status)
        ) {
          end()
        } else {
          schedule(readWaits++, () => void readSession())
        }
        return
      } finally {
        clearTimeout(timeout)
      }
      if (stopped) return
      if (
        session === null ||
        session.endedAt ||
        (sessionId !== null && session.id !== sessionId)
      ) {
        end()
        return
      }
      readWaits = 0
      schedule(openWaits++, open)
    }

    async function keepAlive() {
      keptAliveAt = Date.now()
      try {
        discardBody(await apiRequest('me'))
      } catch (error) {
        // Only a 401 means the session is over; the next try is 10 minutes later.
        if (!stopped && error instanceof ApiError && error.status === 401) {
          end()
        }
      }
    }

    // The tab is visible again or the browser is back online. Timers sleep with the laptop,
    // so what is waiting or overdue runs at once.
    function wake(replaceStream: boolean) {
      if (Date.now() - keptAliveAt >= KEEP_ALIVE_MS) {
        clearInterval(keepAliveTimer)
        keepAliveTimer = setInterval(keepAlive, KEEP_ALIVE_MS)
        void keepAlive()
      }
      if (pending !== null) {
        runPending()
        return
      }
      // With no stream a session read is running: it is left alone.
      if (!replaceStream || source === null) return
      if (!sourceSentState && Date.now() - openedAt < YOUNG_STREAM_MS) return
      source.close()
      interrupted = true
      startLostTimer()
      open()
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        hiddenSince ??= Date.now()
        return
      }
      const long =
        hiddenSince !== null && Date.now() - hiddenSince >= HIDDEN_REPLACE_MS
      hiddenSince = null
      wake(long)
    }

    function onOnline() {
      wake(true)
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('online', onOnline)
    startLostTimer()
    open()

    return stop
  }, [url, sessionUrl])

  const announcement =
    notice === 'lost'
      ? t('liveStream.lost')
      : notice === 'restored'
        ? t('liveStream.restored')
        : ''

  return { status, announcement }
}
