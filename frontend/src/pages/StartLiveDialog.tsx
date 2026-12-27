import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ApiError } from '../api/client'
import { getCurrentLiveSession, startLiveSession } from '../api/liveSessions'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { StatusMessage } from '../ui/StatusMessage'
import { StudentPickList } from '../ui/StudentPickList'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { READ_TIMEOUT_MS, useStudentPick } from './useStudentPick'
import { useRefocusAfterError } from './useSubmit'

// The most students one live session takes.
const LIMIT = 30
// Every student of the course can be chosen.
const NOBODY: ReadonlySet<string> = new Set()

// Starting a live lesson of this lesson (web-live-lesson R1). `opener` is the head's button;
// `fallbackFocus` takes the focus when it has left the page. `onGone` answers a lesson that
// is no longer there.
export function StartLiveDialog({
  courseId,
  lessonId,
  courseHref,
  opener,
  fallbackFocus,
  onCancel,
  onGone,
}: {
  courseId: string
  lessonId: string
  courseHref: string
  opener: HTMLElement
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  const {
    list,
    students,
    ticks,
    toggle,
    markMissing,
    banner,
    setBanner,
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
    tickAll: true,
    limit: LIMIT,
    excluded: NOBODY,
    changed: t('live.start.changed'),
    onNotFound: () => {
      onGone()
      return 'gone'
    },
  })
  const submitRef = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()

  // The session that stands in the way of a start. Without an answer the banner has no link.
  async function findRunning() {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), READ_TIMEOUT_MS)
    const running = await getCurrentLiveSession(abort.signal).catch(() => null)
    clearTimeout(timer)
    setBanner({ text: t('live.start.active'), runningId: running?.id })
  }

  function submit(button: HTMLButtonElement) {
    clearBanner()
    const chosen = ticks.ids
    if (!chosen || chosen.size === 0) {
      markMissing()
      const dialog = button.closest('dialog')
      const first =
        dialog?.querySelector<HTMLElement>('fieldset input:enabled') ??
        dialog?.querySelector<HTMLElement>('fieldset button:enabled')
      first?.focus()
      return
    }
    const studentIds = students
      .filter((student) => chosen.has(student.id))
      .map(({ id }) => id)
    void run(
      async () => {
        let sessionId: string
        try {
          sessionId = (await startLiveSession(courseId, lessonId, studentIds))
            .id
        } catch (failure) {
          // A page that was left reads nothing more.
          if (!mounted.current) return
          const refusal = failure instanceof ApiError ? failure : undefined
          if (refusal?.status === 404 || refusal?.code === 'LESSON_NOT_OPEN') {
            await reread(
              { banner: t('live.start.changed') },
              button,
              () => button,
            )
          } else if (refusal?.code === 'LIVE_SESSION_ACTIVE') {
            await findRunning()
          } else {
            throw failure
          }
          return
        }
        if (mounted.current) {
          void navigate(`/teacher/live/${encodeURIComponent(sessionId)}`)
        }
      },
      () => false,
    )
  }

  const empty = list.kind === 'ready' && list.students.length === 0
  const ids = ticks.ids ?? new Set<string>()
  const openCount = students.filter((student) => student.open).length
  const message = error ?? banner?.text
  // A failed start leaves the focus nowhere while the submit is disabled.
  useRefocusAfterError(submitRef, message, submitting)
  // The pending request that is not an opening is the start.
  const starting = submitting && openingId === undefined

  return (
    <Dialog
      title={t('live.start.action')}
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
      ) : empty ? (
        <>
          <Text>{t('live.start.noStudents')}</Text>
          <Text>
            <TextLink to={courseHref}>{t('parts.toCourse')}</TextLink>
          </Text>
        </>
      ) : (
        <StudentPickList
          label={t('courseStudents.title')}
          students={students.map((student) => ({
            ...student,
            checked: ids.has(student.id),
            disabled:
              !student.open || (!ids.has(student.id) && ids.size >= LIMIT),
          }))}
          busy={starting}
          openingId={openingId}
          hint={openCount > LIMIT ? t('live.start.limit') : undefined}
          error={ticks.missing ? t('live.start.choose') : undefined}
          onToggle={toggle}
          onOpen={open}
          checkboxRef={checkboxRef}
        />
      )}
      {message ? <StatusMessage tone="danger">{message}</StatusMessage> : null}
      {banner?.runningId ? (
        <Text afterMessage>
          <TextLink
            to={`/teacher/live/${encodeURIComponent(banner.runningId)}`}
          >
            {t('live.toCurrent')}
          </TextLink>
        </Text>
      ) : null}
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
        ) : empty ? null : (
          <Button
            ref={submitRef}
            disabled={list.kind === 'loading' || submitting}
            busy={starting}
            busyLabel={t('live.start.starting')}
            onClick={(event) => submit(event.currentTarget)}
          >
            {t('live.start.action')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
