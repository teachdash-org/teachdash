import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { listLessonStudents } from '../api/lessonAccess'
import {
  addLiveParticipants,
  getLiveSession,
  type LiveParticipant,
} from '../api/liveSessions'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { StatusMessage } from '../ui/StatusMessage'
import { StudentPickList } from '../ui/StudentPickList'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import type { SessionCheck } from './useLiveAnswers'
import type { LiveMark } from './useLiveMembers'
import { usePendingFocus } from './usePendingFocus'
import { READ_TIMEOUT_MS, useStudentPick } from './useStudentPick'

// The most students one live session takes.
const LIMIT = 30

// `full`: the refused add itself left no place. `new` waits for the places of the read.
type Refusal = 'new' | 'limit' | 'full'

// A read that is given up after READ_TIMEOUT_MS.
async function limited<T>(read: (signal: AbortSignal) => Promise<T>) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), READ_TIMEOUT_MS)
  try {
    return await read(abort.signal)
  } finally {
    clearTimeout(timer)
  }
}

// Adding students to a running live lesson (web-live-lesson R17). `members` are the ids of
// those who are in; `mark` and `applyAnswer` are those of `useLiveMembers`. `checkSession` is
// the page's session read, which sets the ended state itself; `onEnded` sets it for the reads
// this dialog makes. `opener` is the page's button.
export function LiveAddStudentsDialog({
  sessionId,
  courseId,
  lessonId,
  courseHref,
  members,
  mark,
  applyAnswer,
  checkSession,
  onEnded,
  onAdded,
  onCancel,
  opener,
  fallbackFocus,
}: {
  sessionId: string
  courseId: string
  lessonId: string
  courseHref: string
  members: ReadonlySet<string>
  mark: () => LiveMark
  applyAnswer: (
    participants: readonly LiveParticipant[],
    ids: readonly string[],
    since: LiveMark,
  ) => void
  checkSession: (signal: AbortSignal) => Promise<SessionCheck>
  onEnded: () => void
  // The number of students sent.
  onAdded: (count: number) => void
  onCancel: () => void
  opener: HTMLElement
  fallbackFocus: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation()
  // While an add is pending the list is that of the press.
  const [frozen, setFrozen] = useState<ReadonlySet<string>>()
  const excluded = frozen ?? members
  const places = Math.max(0, LIMIT - excluded.size)
  const [tooMany, setTooMany] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  // Set while the list read that follows the add's own 404 runs: it is the one re-read.
  const noReread = useRef(false)
  const {
    list,
    students,
    ticks,
    toggle,
    markMissing,
    banner,
    clearBanner,
    openingId,
    open,
    retrying,
    retry,
    reread,
    cancelRef,
    retryRef,
    checkboxRef,
    error,
    submitting,
    inFlight,
    mounted,
    run,
  } = useStudentPick({
    courseId,
    lessonId,
    tickAll: false,
    limit: places,
    excluded,
    changed: t('live.add.changed'),
    // A 404 of a list read: the session is read, and while it runs the list once more.
    onNotFound: async (signal) => {
      if (noReread.current) return 'failed'
      const check = await checkSession(
        signal ?? new AbortController().signal,
      ).catch(() => null)
      if (check === 'ended') return 'gone'
      try {
        return await listLessonStudents(courseId, lessonId, signal)
      } catch {
        return 'failed'
      }
    },
  })
  const submitRef = useRef<HTMLButtonElement>(null)
  const afterFailure = usePendingFocus()

  const count = students.filter((student) => ticks.ids?.has(student.id)).length
  const full = places === 0
  // The limit texts are dropped for good as soon as they have nothing to say.
  if (tooMany && (full || count <= places)) setTooMany(false)
  if (refusal === 'new') {
    if (!submitting) setRefusal(full ? 'full' : 'limit')
  } else if ((refusal === 'limit' && full) || (refusal === 'full' && !full)) {
    setRefusal(undefined)
  }

  // The last element focused, so that one that leaves or is disabled hands the focus to
  // "Cancel". Before the dialog's own first focus, hence a layout effect.
  const held = useRef<Element>(null)
  useLayoutEffect(() => {
    const note = (event: FocusEvent) => {
      held.current = event.target as Element
    }
    document.addEventListener('focusin', note)
    return () => document.removeEventListener('focusin', note)
  }, [])
  useEffect(() => {
    if (submitting) return
    afterFailure.run()
    const last = held.current
    const active = document.activeElement
    if (
      last &&
      (!last.isConnected || last.matches(':disabled')) &&
      (active === last ||
        active === document.body ||
        active instanceof HTMLDialogElement)
    ) {
      cancelRef.current?.focus()
    }
  })

  async function add(studentIds: string[], button: HTMLButtonElement) {
    const sent = mark()
    try {
      const answer = await addLiveParticipants(sessionId, studentIds)
      if (!mounted.current) return
      applyAnswer(answer.participants, studentIds, sent)
      onAdded(studentIds.length)
    } catch (failure) {
      // A dialog that has gone reads nothing more.
      if (!mounted.current) return
      const refused = failure instanceof ApiError ? failure : undefined
      if (refused?.code === 'LIVE_SESSION_ENDED') {
        onEnded()
      } else if (
        refused?.status === 404 ||
        refused?.code === 'LESSON_NOT_OPEN'
      ) {
        if (refused.status === 404) {
          const check = await limited(checkSession).catch(() => null)
          if (!mounted.current || check === 'ended') return
          noReread.current = true
        }
        await reread(
          { banner: t('live.add.changed') },
          button,
          () => submitRef.current,
        )
        noReread.current = false
      } else if (
        refused?.fieldErrors.some(
          ({ field, code }) => field === 'studentIds' && code === 'TOO_LONG',
        )
      ) {
        await readAfterTooLong(sent)
      } else {
        afterFailure.set(() =>
          (submitRef.current ?? cancelRef.current)?.focus(),
        )
        throw failure
      }
    }
  }

  // The server has more participants than the page knew of: they become members. Without an
  // answer the places stay as the page knows them.
  async function readAfterTooLong(sent: LiveMark) {
    const started = mark()
    const session = await limited((signal) =>
      getLiveSession(sessionId, signal),
    ).catch((failure: unknown) =>
      failure instanceof ApiError && failure.status === 404 ? 'gone' : null,
    )
    if (!mounted.current) return
    if (session === 'gone' || (session && session.endedAt !== null)) {
      onEnded()
      return
    }
    if (session) {
      applyAnswer(
        session.participants,
        session.participants.map(({ studentId }) => studentId),
        { states: sent.states, removals: started.removals },
      )
    }
    setRefusal('new')
    afterFailure.set(() => (submitRef.current ?? cancelRef.current)?.focus())
  }

  function submit(button: HTMLButtonElement) {
    if (inFlight.current) return
    clearBanner()
    setRefusal(undefined)
    setTooMany(false)
    const studentIds = students
      .filter((student) => ticks.ids?.has(student.id))
      .map(({ id }) => id)
    if (studentIds.length === 0) {
      markMissing()
      const dialog = button.closest('dialog')
      const first =
        dialog?.querySelector<HTMLElement>('fieldset input:enabled') ??
        dialog?.querySelector<HTMLElement>('fieldset button:enabled')
      first?.focus()
      return
    }
    // Safari does not focus a button on a click.
    button.focus()
    if (studentIds.length > places) {
      setTooMany(true)
      return
    }
    setFrozen(members)
    void run(
      () => add(studentIds, button),
      () => false,
      () => setFrozen(undefined),
    )
  }

  const ids = ticks.ids ?? new Set<string>()
  const noStudents = list.kind === 'ready' && list.students.length === 0
  const everyone = list.kind === 'ready' && !noStudents && students.length === 0
  const listed = list.kind === 'ready' && students.length > 0
  const message = error ?? banner?.text
  const limitText = t('live.add.limit', { count: places })
  // The pending request that is not an opening is the add.
  const adding = submitting && openingId === undefined

  function hint() {
    if (full) return refusal === 'full' ? undefined : t('live.add.full')
    if (tooMany || refusal === 'limit') return undefined
    return students.length > places ? limitText : undefined
  }

  return (
    <Dialog
      title={t('live.add.action')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      onClose={onCancel}
      busy={submitting}
    >
      {list.kind === 'loading' ? (
        <Text>{t('ui.loading')}</Text>
      ) : list.kind === 'failed' ? (
        <StatusMessage tone="danger">
          {t('live.start.loadFailed')}
        </StatusMessage>
      ) : noStudents ? (
        <>
          <Text>{t('live.start.noStudents')}</Text>
          <Text>
            <TextLink to={courseHref}>{t('parts.toCourse')}</TextLink>
          </Text>
        </>
      ) : everyone ? (
        <Text>{t('live.add.everyone')}</Text>
      ) : (
        <StudentPickList
          label={t('courseStudents.title')}
          students={students.map((student) => ({
            ...student,
            checked: ids.has(student.id),
            disabled:
              !student.open ||
              full ||
              (!ids.has(student.id) && count >= places),
          }))}
          busy={adding}
          openingId={openingId}
          hint={hint()}
          error={
            tooMany
              ? limitText
              : ticks.missing && !full
                ? t('live.start.choose')
                : undefined
          }
          onToggle={toggle}
          onOpen={open}
          checkboxRef={checkboxRef}
        />
      )}
      {refusal === 'limit' || refusal === 'full' ? (
        <StatusMessage tone="danger">
          {refusal === 'full' ? t('live.add.full') : limitText}
        </StatusMessage>
      ) : null}
      {message ? <StatusMessage tone="danger">{message}</StatusMessage> : null}
      <DialogActions>
        <Button
          ref={cancelRef}
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {t('live.start.cancel')}
        </Button>
        {list.kind === 'failed' ? (
          <Button
            ref={retryRef}
            variant="secondary"
            ariaDisabled={retrying}
            onClick={(event) => {
              if (retrying) return
              // Safari does not focus a button on a click; the pressed one keeps focus.
              event.currentTarget.focus()
              void retry(event.currentTarget)
            }}
          >
            {t('ui.tryAgain')}
          </Button>
        ) : list.kind === 'loading' || (listed && !full) ? (
          <Button
            ref={submitRef}
            disabled={list.kind === 'loading' || submitting}
            busy={adding}
            busyLabel={t('live.add.adding')}
            onClick={(event) => submit(event.currentTarget)}
          >
            {t('live.add.submit')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
