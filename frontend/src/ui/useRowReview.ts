import { useRef, useState } from 'react'
import { ApiError } from '../api/client'

// How a quiet re-read of the results ended. `failed`: the answers were not read and the old
// ones stay; a failed list alone is the list section's own error, not this.
export type ReRead = 'ok' | 'failed' | 'notFound'

// What a row shows under its buttons when an action did not end well: a refusal or failure,
// or answers that could not be read again (with "Try again", which only reads). `after` says
// what had happened: the write was saved, the answer had changed, or the answer was not found.
export type RowProblem =
  | { kind: 'error' }
  | { kind: 'reload'; after: 'saved' | 'changed' | 'gone'; control: string }

// How an action ended: its write saved and the answers read again, saved and not read again,
// or anything else (refused, failed, or a press while the row was busy).
export type Outcome = 'saved' | 'unread' | 'other'

// The state of one row's review actions (web-course-students R7, R8): one request at a time
// per row, pending until the re-read it started ends. A control is named by a string, which
// the row resolves to an element when focus is to go there.
export function useRowReview({
  submittedAt,
  answers,
  reread,
  expectGone,
}: {
  // Of the answer shown: a change means the student sent a new one.
  submittedAt: string
  // The answers as last read: a new value each time a read, of any row, is applied.
  answers: unknown
  reread: () => Promise<ReRead>
  // A write found no answer: a removal of this row is announced also without focus or a
  // draft, until a read that still holds it is applied.
  expectGone: () => void
}) {
  const running = useRef(false)
  const [busy, setBusy] = useState<'write' | 'retry' | null>(null)
  const [saved, setSaved] = useState(false)
  const [newAnswer, setNewAnswer] = useState(false)
  const [problem, setProblem] = useState<RowProblem | null>(null)
  // The control of the last action: its failure shows below it.
  const [last, setLast] = useState<string | null>(null)
  // Where focus goes once "Try again" has removed itself; a new object for every request.
  const [focusRequest, setFocusRequest] = useState<{
    control: string
  } | null>(null)

  const [seen, setSeen] = useState(submittedAt)
  if (seen !== submittedAt) {
    setSeen(submittedAt)
    setNewAnswer(true)
  }

  // Every refusal and failure reads as the generic error (R7-S8, R7-S10).
  const failed: RowProblem = { kind: 'error' }

  // What a "could not be reloaded" alert turns into once the answers are read.
  const endReload = ({ after }: Extract<RowProblem, { kind: 'reload' }>) => {
    // The row is still there after a 404: the answer of the write was an error after all.
    setProblem(after === 'gone' ? failed : null)
    if (after === 'saved') setSaved(true)
  }

  // A newer read ends the alert also when another row started it. The row's own "Try again"
  // ends it below, with its focus move.
  const [read, setRead] = useState(answers)
  if (read !== answers) {
    setRead(answers)
    if (busy !== 'retry' && problem?.kind === 'reload') endReload(problem)
  }

  const write = async (
    control: string,
    send: () => Promise<void>,
    refused?: (failure: unknown) => boolean,
  ): Promise<Outcome> => {
    try {
      await send()
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : undefined
      // The session-ended flow is the API client's: the row says nothing.
      if (status === 401) return 'other'
      // A refusal the control shows itself: nothing is read again.
      if (refused?.(failure)) return 'other'
      if (
        failure instanceof ApiError &&
        status === 409 &&
        failure.code === 'ANSWER_CHANGED'
      ) {
        setNewAnswer(true)
        if ((await reread()) === 'failed') {
          setProblem({ kind: 'reload', after: 'changed', control })
        }
      } else if (status === 404) {
        expectGone()
        const outcome = await reread()
        if (outcome === 'failed') {
          setProblem({ kind: 'reload', after: 'gone', control })
        } else if (outcome === 'ok') {
          setProblem(failed)
        }
      } else {
        setProblem(failed)
      }
      return 'other'
    }
    const outcome = await reread()
    if (outcome === 'ok') {
      setSaved(true)
      return 'saved'
    }
    if (outcome === 'failed') {
      setProblem({ kind: 'reload', after: 'saved', control })
      return 'unread'
    }
    return 'other'
  }

  // A press while the row is busy sends nothing.
  const run = async (
    control: string,
    send: () => Promise<void>,
    refused?: (failure: unknown) => boolean,
  ): Promise<Outcome> => {
    if (running.current) return 'other'
    running.current = true
    setLast(control)
    setBusy('write')
    setSaved(false)
    setNewAnswer(false)
    setProblem(null)
    try {
      return await write(control, send, refused)
    } finally {
      running.current = false
      setBusy(null)
    }
  }

  // "Try again" of the row: reads only.
  const retry = async () => {
    if (running.current || problem?.kind !== 'reload') return
    running.current = true
    setBusy('retry')
    const reload = problem
    const { after, control } = reload
    const outcome = await reread()
    running.current = false
    setBusy(null)
    if (outcome !== 'ok') return
    endReload(reload)
    setFocusRequest({ control: after === 'changed' ? 'heading' : control })
  }

  // The next action of the row that sends nothing (the editor, the dialog) clears its
  // messages; a reload alert stays, as its "Try again" is still needed.
  const dismiss = () => {
    setSaved(false)
    setNewAnswer(false)
    setProblem((current) => (current?.kind === 'reload' ? current : null))
  }

  return {
    last,
    dismiss,
    pending: busy !== null,
    writing: busy === 'write',
    saved,
    newAnswer,
    problem,
    focusRequest,
    run,
    retry,
  }
}
