import { useLayoutEffect, useReducer, useState, type Dispatch } from 'react'
import { ApiError } from '../api/client'
import { listStudentResults, type StudentResult } from '../api/studentResults'
import type { ReRead } from '../ui/useRowReview'

const MAX_READS = 4
// Shorter than the limit of `apiRequest`: these reads follow a lesson as it runs.
const TIMEOUT_MS = 20_000

// What the page shows of one participant's answers. No `answers` and not `failed`: the first
// read has not ended.
export type LiveAnswersEntry = {
  answers?: StudentResult[]
  // The latest read failed; `answers` are the last ones read.
  failed: boolean
  // A "Try again" is pending.
  retrying: boolean
}

// What a session read says after a 404 of an answers read: the session is over, or who it lists.
export type SessionCheck = 'ended' | readonly string[]

export type LiveAnswersOptions = {
  courseId: string
  lessonId: string
  // The listed participants.
  studentIds: readonly string[]
  // The lesson and every part's items have settled and there is something to answer.
  enabled: boolean
  // Every part's items have settled and none of them is counted: `answer-saved` and a
  // reconnect start no read. When that ends, every listed student is read once.
  nothingCounted?: boolean
  // The session has ended.
  ended: boolean
  // Reads the session and applies it to the page; rejects when that read fails. The signal
  // aborts it after the timeout and on unmount: an aborted read is not to be applied.
  checkSession: (signal: AbortSignal) => Promise<SessionCheck>
  // The answers an applied read shows as newly sent, as `answer-saved` named them.
  onNewAnswers: (studentId: string, itemIds: string[]) => void
}

type Waiter = (outcome: ReRead) => void

type Run = {
  controller: AbortController
  timer: ReturnType<typeof setTimeout>
  // Orders the read against the events.
  at: number
  // The `reread` calls this read ends.
  waiters: Waiter[]
  // False while the session check of its 404 runs: it takes no place of the four then.
  fetching: boolean
}

// An item an `answer-saved` named: when, and whether no read had been applied by then.
type Name = { at: number; first: boolean }

type Entry = LiveAnswersEntry & {
  listed: boolean
  run: Run | null
  // Another read is to start.
  wanted: boolean
  // The `reread` calls that wait for that read.
  next: Waiter[]
  names: Map<string, Name>
}

type Watch = {
  studentId: string
  beforeApply: (answers?: StudentResult[]) => void
}

// The reads themselves, outside React's state so that events and timers see the latest.
function createStore(publish: Dispatch<ReadonlyMap<string, LiveAnswersEntry>>) {
  const entries = new Map<string, Entry>()
  let queue: string[] = []
  let options: LiveAnswersOptions | null = null
  let watch: Watch | null = null
  let started = false
  let ended = false
  let disposed = false
  let restored = false
  // Nothing was counted at the last `sync`: events were dropped since.
  let blind = false
  let clock = 0
  let checking: Promise<SessionCheck> | null = null
  let abortCheck: () => void = () => undefined

  const show = () =>
    publish(
      new Map(
        [...entries].map(([id, { answers, failed, retrying }]) => [
          id,
          { answers, failed, retrying },
        ]),
      ),
    )

  const unqueue = (id: string) => {
    queue = queue.filter((other) => other !== id)
  }

  function request(id: string, entry: Entry, head = false) {
    entry.wanted = true
    // One read per student at a time: the one running queues the next when it ends.
    if (entry.run) return
    if (head) {
      unqueue(id)
      queue.unshift(id)
    } else if (!queue.includes(id)) {
      queue.push(id)
    }
    pump()
  }

  function pump() {
    if (disposed) return
    let free =
      MAX_READS -
      [...entries.values()].filter((entry) => entry.run?.fetching).length
    while (free > 0) {
      const id = queue.shift()
      if (id === undefined) return
      const entry = entries.get(id)
      if (!entry) continue
      free -= 1
      void read(id, entry)
    }
  }

  function abort(entry: Entry) {
    if (!entry.run) return
    clearTimeout(entry.run.timer)
    entry.run.controller.abort()
    entry.run = null
  }

  function finish(id: string, entry: Entry, run: Run, outcome: ReRead) {
    entry.run = null
    for (const done of run.waiters) done(outcome)
    if (entry.wanted) request(id, entry, entry.next.length > 0)
    pump()
  }

  async function read(id: string, entry: Entry) {
    const controller = new AbortController()
    const run: Run = {
      controller,
      at: ++clock,
      waiters: entry.next.splice(0),
      fetching: true,
      timer: setTimeout(() => {
        controller.abort()
        fail(id, entry, run)
      }, TIMEOUT_MS),
    }
    entry.run = run
    entry.wanted = false
    const { courseId, lessonId } = options!
    let answers: StudentResult[]
    try {
      answers = await listStudentResults(
        courseId,
        id,
        lessonId,
        controller.signal,
      )
    } catch (error) {
      // A read that timed out or was dropped has no say.
      if (entry.run !== run) return
      clearTimeout(run.timer)
      if (error instanceof ApiError && error.status === 404) {
        void gone(id, entry, run)
      } else {
        fail(id, entry, run)
      }
      return
    }
    if (entry.run !== run) return
    clearTimeout(run.timer)
    apply(id, entry, run, answers)
  }

  function apply(id: string, entry: Entry, run: Run, answers: StudentResult[]) {
    const previous = entry.answers
    const reported: string[] = []
    for (const [itemId, name] of entry.names) {
      const now = answers.find((answer) => answer.itemId === itemId)
      const before = previous?.find((answer) => answer.itemId === itemId)
      const after = run.at > name.at
      // With nothing read before the event there is nothing to compare with: the read that
      // started after it speaks.
      const isNew =
        now !== undefined &&
        (name.first
          ? after
          : previous !== undefined && before?.submittedAt !== now.submittedAt)
      if (isNew) reported.push(itemId)
      // A name of an event during this read stays for the next, which may show a newer one.
      if (after) entry.names.delete(itemId)
    }
    if (watch?.studentId === id) watch.beforeApply(answers)
    entry.answers = answers
    entry.failed = false
    show()
    if (reported.length > 0) options!.onNewAnswers(id, reported)
    finish(id, entry, run, 'ok')
  }

  function fail(id: string, entry: Entry, run: Run) {
    entry.names.clear()
    if (watch?.studentId === id) watch.beforeApply()
    entry.failed = true
    show()
    finish(id, entry, run, 'failed')
  }

  // One session read for all the 404s that arrive while it runs.
  function checkSession() {
    checking ??= new Promise<SessionCheck>((resolve, reject) => {
      const controller = new AbortController()
      const timer = setTimeout(() => {
        controller.abort()
        reject(new Error('The session read timed out'))
      }, TIMEOUT_MS)
      abortCheck = () => {
        clearTimeout(timer)
        controller.abort()
      }
      options!
        .checkSession(controller.signal)
        .then(resolve, reject)
        .finally(() => clearTimeout(timer))
    }).finally(() => {
      checking = null
    })
    return checking
  }

  // A read answered 404: the student or the session may be gone.
  async function gone(id: string, entry: Entry, run: Run) {
    run.fetching = false
    if (entry.listed && !ended) {
      pump()
      const check = await checkSession().catch(() => null)
      if (entry.run !== run) return
      if (check === 'ended') {
        end()
        // The end drops a read nobody waits for.
        if (entry.run !== run) return
      }
      const stillListed =
        !ended && entry.listed && (check === null || check.includes(id))
      if (stillListed) {
        fail(id, entry, run)
        return
      }
    }
    entry.names.clear()
    entry.wanted = entry.next.length > 0
    finish(id, entry, run, 'ok')
  }

  function end() {
    if (ended) return
    ended = true
    for (const [id, entry] of entries) {
      entry.names.clear()
      if (entry.run && entry.run.waiters.length === 0) abort(entry)
      entry.wanted = entry.next.length > 0
      unqueue(id)
      if (entry.wanted && !entry.run) queue.unshift(id)
    }
    pump()
  }

  function drop(id: string, entry: Entry) {
    const waiters = [...(entry.run?.waiters ?? []), ...entry.next]
    abort(entry)
    entries.delete(id)
    unqueue(id)
    for (const done of waiters) done('ok')
  }

  // Brings the store in line with what the page now holds.
  function sync(current: LiveAnswersOptions) {
    options = current
    if (current.ended) end()
    const listed = new Set(current.studentIds)
    let dropped = false
    for (const [id, entry] of entries) {
      if (listed.has(id)) {
        if (entry.listed) continue
        entry.listed = true
        if (!ended) request(id, entry)
      } else if (watch?.studentId === id) {
        // Their panel is open: the answers stay, and only a `reread` reads them.
        entry.listed = false
        entry.names.clear()
        if (entry.next.length === 0) {
          entry.wanted = false
          unqueue(id)
        }
      } else {
        drop(id, entry)
        dropped = true
      }
    }
    // What counts again is read once, as after a reconnect.
    const countedAgain = blind && !current.nothingCounted
    blind = current.nothingCounted === true
    if (restored || countedAgain) {
      restored = false
      for (const [id, entry] of entries) {
        if (!entry.listed || ended || current.nothingCounted) continue
        entry.names.clear()
        request(id, entry)
      }
    }
    if (started && current.enabled && !ended) {
      for (const id of current.studentIds) {
        if (entries.has(id)) continue
        const entry: Entry = {
          failed: false,
          retrying: false,
          listed: true,
          run: null,
          wanted: false,
          next: [],
          names: new Map(),
        }
        entries.set(id, entry)
        request(id, entry)
      }
    }
    if (dropped) show()
    pump()
  }

  function reread(studentId: string): Promise<ReRead> {
    const entry = entries.get(studentId)
    if (!entry) return Promise.resolve('ok')
    return new Promise((resolve) => {
      entry.next.push(resolve)
      request(studentId, entry, true)
    })
  }

  return {
    sync,
    reread,
    start() {
      started = true
    },
    restore() {
      restored = true
    },
    saved(studentId: string, itemId: string) {
      const entry = entries.get(studentId)
      if (!entry?.listed || ended || options?.nothingCounted) return
      entry.names.set(itemId, {
        at: ++clock,
        first:
          entry.names.get(itemId)?.first === true ||
          entry.answers === undefined,
      })
      request(studentId, entry)
    },
    async retry(studentId: string) {
      const entry = entries.get(studentId)
      if (!entry || entry.retrying) return
      entry.retrying = true
      entry.names.clear()
      show()
      await reread(studentId)
      entry.retrying = false
      show()
    },
    watch(studentId: string, beforeApply: Watch['beforeApply']) {
      const own = { studentId, beforeApply }
      watch = own
      return () => {
        if (watch === own) watch = null
      }
    },
    mount() {
      disposed = false
    },
    dispose() {
      disposed = true
      abortCheck()
      for (const entry of entries.values()) abort(entry)
      entries.clear()
      queue = []
      checking = null
    },
  }
}

// The answers of the participants of one live session (web-live-lesson R7 to R9): the rows,
// the counters and the panel read them from here alone. One read per student at a time, four in
// all, failed after 20 s.
export function useLiveAnswers(options: LiveAnswersOptions) {
  const [entries, setEntries] = useState<ReadonlyMap<string, LiveAnswersEntry>>(
    () => new Map(),
  )
  // A command takes effect with the next render, together with what else the event changed.
  const [, render] = useReducer((count: number) => count + 1, 0)
  const [store] = useState(() => createStore(setEntries))
  const [commands] = useState(() => ({
    // The first `state`, or the connection lost before it.
    start: () => {
      store.start()
      render()
    },
    // The connection is back: every listed student is read again.
    restore: () => {
      store.restore()
      render()
    },
    // `answer-saved`.
    saved: store.saved,
    // Reads one student again; resolves when a read that started after the call has ended.
    reread: store.reread,
    // "Try again": a `reread`, nothing while one is pending.
    retry: store.retry,
    // The open panel: its `beforeApply` runs before a read of its student changes the page,
    // and the student's answers are kept while it is open, also once they have left. Returns
    // the way out.
    watch: (studentId: string, beforeApply: Watch['beforeApply']) => {
      const unwatch = store.watch(studentId, beforeApply)
      return () => {
        unwatch()
        render()
      }
    },
  }))

  useLayoutEffect(() => {
    store.mount()
    return () => store.dispose()
  }, [store])
  useLayoutEffect(() => {
    store.sync(options)
  })
  return { entries, ...commands }
}
