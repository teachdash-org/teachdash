import { useEffect, useLayoutEffect, useState, type Dispatch } from 'react'
import { ApiError } from '../api/client'
import {
  getLivePresence,
  type LiveParticipant,
  type LivePresence,
} from '../api/liveSessions'
import { READ_TIMEOUT_MS, RETRY_WAITS_MS } from '../api/useLiveStream'
import type { SessionCheck } from './useLiveAnswers'

// Who is in the running session: its members, each with a mark (null until known). null until
// the stream's first `state`: before it the session read's list says who is in.
type Marks = ReadonlyMap<string, boolean | null>

// Where the stream stood when a request was sent, for `applyAnswer`.
export type LiveMark = { states: number; removals: number }

type Options = {
  sessionId: string
  // Every name the page holds, also of students who have left.
  names: readonly LiveParticipant[]
  // Merges names into the page's. It takes none away.
  onNames: (names: readonly LiveParticipant[]) => void
  // The session read that follows a 404; see `useLiveAnswers`.
  checkSession: (signal: AbortSignal) => Promise<SessionCheck>
}

// `incoming` in its order, which is the server's, with every other held name kept after the
// one it followed.
export function mergeNames(
  held: readonly LiveParticipant[],
  incoming: readonly LiveParticipant[],
): LiveParticipant[] {
  const result = incoming.map(({ studentId, name }) => ({ studentId, name }))
  let previous = -1
  for (const participant of held) {
    const at = result.findIndex(
      (other) => other.studentId === participant.studentId,
    )
    if (at < 0) result.splice(++previous, 0, participant)
    else previous = at
  }
  return result
}

// Outside React's state, so that events and timers see the latest.
function createStore(publish: Dispatch<Marks | null>) {
  let options: Options
  let marks: Marks | null = null
  // The `state` events received, and the ids removed, in order.
  let states = 0
  const removals: string[] = []
  // The ids an event or a `state` brought that no later successful read has answered for,
  // with the order in which they came.
  const asking = new Map<string, number>()
  let asked = 0
  // The presence read in flight, and whether one more is to follow it.
  let reading: AbortController | null = null
  let trailing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let failures = 0

  function set(next: Marks) {
    marks = next
    publish(next)
  }

  // A member asked about lacks a name or a mark.
  function lacking() {
    const named = new Set(options.names.map(({ studentId }) => studentId))
    return [...asking.keys()].some(
      (id) => marks?.has(id) && (marks.get(id) === null || !named.has(id)),
    )
  }

  // One read answers for everybody: one in flight, and one more after it.
  function ask(ids: readonly string[]) {
    for (const id of ids) asking.set(id, ++asked)
    if (reading) trailing = true
    else void read()
  }

  async function read() {
    clearTimeout(timer)
    trailing = false
    const controller = new AbortController()
    reading = controller
    const timeout = setTimeout(() => controller.abort(), READ_TIMEOUT_MS)
    const upTo = asked
    let presence: LivePresence | null = null
    try {
      presence = await getLivePresence(options.sessionId, controller.signal)
    } catch (error) {
      if (
        reading === controller &&
        error instanceof ApiError &&
        error.status === 404
      ) {
        // The session may be over; a session still running leaves the read to be repeated.
        const check = await options
          .checkSession(controller.signal)
          .catch(() => null)
        if (check === 'ended') return
      }
    } finally {
      clearTimeout(timeout)
    }
    // Stopped: the answer has no say.
    if (reading !== controller) return
    reading = null
    if (presence) {
      failures = 0
      // Asked before this read started: named now, or gone, and then the removal follows.
      for (const [id, at] of asking) if (at <= upTo) asking.delete(id)
      apply(presence)
    }
    if (trailing && asking.size > 0) {
      void read()
    } else if (!presence) {
      const wait =
        RETRY_WAITS_MS[Math.min(failures++, RETRY_WAITS_MS.length - 1)]
      timer = setTimeout(() => {
        if (lacking()) void read()
        else failures = 0
      }, wait)
    }
  }

  // A presence answer adds and removes nobody, and replaces no mark the stream has given.
  function apply({ participants }: LivePresence) {
    options.onNames(participants)
    if (!marks) return
    const next = new Map(marks)
    for (const { studentId, connected } of participants) {
      if (next.get(studentId) === null) next.set(studentId, connected)
    }
    set(next)
  }

  return {
    sync(current: Options) {
      options = current
    },
    // A `state` says who is in, whatever was known before.
    state(participants: readonly { studentId: string; connected: boolean }[]) {
      states += 1
      set(
        new Map(
          participants.map(({ studentId, connected }) => [
            studentId,
            connected,
          ]),
        ),
      )
      for (const id of asking.keys()) {
        if (!marks!.has(id)) asking.delete(id)
      }
      const named = new Set(options.names.map(({ studentId }) => studentId))
      const nameless = [...marks!.keys()].filter((id) => !named.has(id))
      if (nameless.length > 0) ask(nameless)
    },
    presenceChanged(studentId: string, connected: boolean) {
      // Someone who is not in is not listed.
      if (marks?.has(studentId)) set(new Map(marks).set(studentId, connected))
    },
    added(studentId: string) {
      if (marks && !marks.has(studentId)) {
        set(new Map(marks).set(studentId, null))
      }
      ask([studentId])
    },
    removed(studentId: string) {
      removals.push(studentId)
      asking.delete(studentId)
      if (!marks?.has(studentId)) return
      const next = new Map(marks)
      next.delete(studentId)
      set(next)
    },
    mark(): LiveMark {
      return { states, removals: removals.length }
    },
    // The answer of an add (`ids` are those sent), or the session read after its refusal
    // (`ids` are those it lists). Its names are merged. It adds the ids that are not in,
    // except those removed since `since`; none after a `state` since then, which has told.
    applyAnswer(
      participants: readonly LiveParticipant[],
      ids: readonly string[],
      since: LiveMark,
    ) {
      options.onNames(participants)
      if (!marks || states !== since.states) return
      const gone = new Set(removals.slice(since.removals))
      const next = new Map(marks)
      for (const id of ids) {
        if (!next.has(id) && !gone.has(id)) next.set(id, null)
      }
      set(next)
    },
    // The session has ended, or the page is left: nothing waits, and no answer counts.
    stop() {
      clearTimeout(timer)
      reading?.abort()
      reading = null
      trailing = false
      failures = 0
      asking.clear()
    },
  }
}

// The participants of one live session as the stream, the presence read and an add tell them
// (web-live-lesson R2, R18; design.md "The page follows the events").
export function useLiveMembers({
  running,
  ...options
}: Options & { running: boolean }) {
  const [marks, setMarks] = useState<Marks | null>(null)
  const [store] = useState(() => createStore(setMarks))
  useLayoutEffect(() => {
    store.sync(options)
  })
  useEffect(() => {
    if (running) return store.stop
  }, [running, store])

  // A participant the stream does not name has left the list; it can bring them back.
  const participants = options.names
    .filter(({ studentId }) => marks === null || marks.has(studentId))
    .map((participant) => ({
      ...participant,
      connected: marks?.get(participant.studentId) ?? null,
    }))

  return {
    marks,
    participants,
    state: store.state,
    presenceChanged: store.presenceChanged,
    added: store.added,
    removed: store.removed,
    mark: store.mark,
    applyAnswer: store.applyAnswer,
  }
}
