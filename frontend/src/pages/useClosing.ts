import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  completeHomework,
  returnHomework,
  type HomeworkReview,
} from '../api/homework'
import type { Closing } from '../ui/ClosingBlock'
import type { ReRead } from '../ui/useRowReview'

const REFUSALS = [
  'HOMEWORK_NOT_ON_REVIEW',
  'HOMEWORK_ITEMS_ALL_DONE',
  'HOMEWORK_ITEMS_OPEN',
] as const

const CLOSINGS = {
  return: { send: returnHomework, target: 'returned', done: 'returned' },
  complete: { send: completeHomework, target: 'completed', done: 'completed' },
} as const

export type ClosingMessage =
  (typeof REFUSALS)[number] | 'returned' | 'completed'

// A sent or refused return or completion that is not read back: the page is held.
type Unread =
  | { after: 'saved'; closing: Closing }
  | { after: 'refused'; message?: (typeof REFUSALS)[number] }

// The return or completion of the teacher's homework page (web-homework R9): the open
// dialog, the comment both dialogs keep, what the request and its re-read came to, and the
// hold while that cannot be read.
export function useClosing({
  courseId,
  studentId,
  homeworkId,
  say,
  toHeading,
}: {
  courseId: string
  studentId: string
  homeworkId: string
  // The page's one message; `undefined` clears it.
  say: (message?: ClosingMessage) => void
  // Moves focus to the page's `h1`; must keep its identity.
  toHeading: () => void
}) {
  const { t } = useTranslation()
  const [comment, setComment] = useState('')
  const [chosen, setChosen] = useState<{
    closing: Closing
    opener: HTMLElement
  }>()
  const [unread, setUnread] = useState<Unread>()
  const [retrying, setRetrying] = useState(false)
  const pendingRetry = useRef(false)
  const held = useRef<Unread>(undefined)
  const retryRef = useRef<HTMLButtonElement>(null)
  // The status of the newest applied read.
  const status = useRef<HomeworkReview['status']>(undefined)
  const toTitle = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // After the closed dialog has given its focus back.
  useEffect(() => {
    if (chosen || !toTitle.current) return
    toTitle.current = false
    toHeading()
  }, [chosen, toHeading])

  const hold = useCallback((next: Unread | undefined) => {
    held.current = next
    setUnread(next)
  }, [])

  // For every applied re-read, whoever started it: it ends the hold. Returns the focused
  // button of the page-top alert, which goes with it, and whether the outcome of the return
  // or completion holds the page's one message: nothing else found by this read replaces it.
  const applied = useCallback(
    (next: HomeworkReview) => {
      status.current = next.status
      const pending = held.current
      if (!pending) return { retry: null, stands: false }
      hold(undefined)
      if (pending.after === 'saved') {
        say(CLOSINGS[pending.closing].done)
        return { retry: null, stands: true }
      }
      const active = document.activeElement
      return {
        retry: active === retryRef.current ? active : null,
        stands: pending.message !== undefined,
      }
    },
    [hold, say],
  )

  // The dialog's confirm. Resolves once there is nothing for the dialog to show; rejects with
  // what it shows while it stays.
  const send = async (reread: () => Promise<ReRead>) => {
    if (!chosen) return
    const { closing } = chosen
    const { target, done } = CLOSINGS[closing]
    const close = (toH1: boolean) => {
      toTitle.current = toH1
      setChosen(undefined)
    }
    const succeed = () => {
      setComment('')
      say(done)
      close(true)
    }
    const refuse = (outcome: ReRead, message?: (typeof REFUSALS)[number]) => {
      if (message) say(message)
      if (outcome === 'failed') hold({ after: 'refused', message })
      close(true)
    }
    say(undefined)
    try {
      await CLOSINGS[closing].send(courseId, studentId, homeworkId, comment)
    } catch (failure) {
      if (!mounted.current) return
      if (!(failure instanceof ApiError)) throw failure
      // The session-ended flow is the API client's.
      if (failure.status === 401) return
      const refusal = REFUSALS.find((code) => code === failure.code)
      if (failure.status === 409 && refusal) {
        const outcome = await reread()
        if (outcome !== 'notFound') refuse(outcome, refusal)
        return
      }
      if (failure.status === 404) {
        const outcome = await reread()
        // The homework is there: the answer was an error after all.
        if (outcome === 'ok') throw failure
        if (outcome === 'failed') refuse(outcome)
        return
      }
      // No answer: only a read can say whether it was done.
      if (failure.status === undefined || failure.status >= 500) {
        const outcome = await reread()
        if (outcome === 'notFound') return
        if (outcome === 'failed') {
          throw new ApiError({
            message: t(`homeworkReview.dialog.${closing}Unknown`),
          })
        }
        if (status.current === target) succeed()
        else if (status.current === 'on review') {
          throw new ApiError({
            message: t(`homeworkReview.dialog.${closing}Failed`),
          })
        } else refuse(outcome, 'HOMEWORK_NOT_ON_REVIEW')
        return
      }
      throw failure
    }
    if (!mounted.current) return
    const outcome = await reread()
    if (outcome === 'ok') succeed()
    else if (outcome === 'failed') {
      setComment('')
      hold({ after: 'saved', closing })
      // Focus goes back to the button that opened the dialog.
      close(false)
    }
  }

  // "Try again": reads only.
  const retry = async (reread: () => Promise<ReRead>) => {
    if (pendingRetry.current) return
    pendingRetry.current = true
    setRetrying(true)
    await reread()
    pendingRetry.current = false
    setRetrying(false)
  }

  return {
    comment,
    setComment,
    chosen,
    choose: (closing: Closing, opener: HTMLElement) => {
      say(undefined)
      setChosen({ closing, opener })
    },
    cancel: () => setChosen(undefined),
    unread: unread?.after,
    retrying,
    retryRef,
    applied,
    send,
    retry,
  }
}
