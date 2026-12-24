import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { listLessonStudents, type LessonStudent } from '../api/lessonAccess'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { StateList } from '../ui/StateList'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { ConfirmCloseDialog } from './CloseAllLessonsDialog'
import { useRefocusAfterError, useSubmit } from './useSubmit'

type List =
  | { kind: 'loading' }
  | { kind: 'ready'; students: LessonStudent[] }
  | { kind: 'failed' }

// One lesson for every student of the course: the students with the lesson's state, "Open for
// all" and "Close for all". The confirmation of the latter replaces the list, so one dialog is
// open at a time. `onOpenForAll` and `onCloseForAll` resolve when the page has shown the
// outcome and reject when the call failed. `onListGone` answers a 404 of the list.
export function AllStudentsDialog({
  courseId,
  lessonId,
  title,
  opener,
  onCancel,
  onListGone,
  onOpenForAll,
  onCloseForAll,
}: {
  courseId: string
  lessonId: string
  title: string
  opener: HTMLElement
  onCancel: () => void
  onListGone: () => void
  onOpenForAll: () => Promise<void>
  onCloseForAll: () => Promise<void>
}) {
  const { t } = useTranslation()
  const [list, setList] = useState<List>({ kind: 'loading' })
  const [retrying, setRetrying] = useState(false)
  // 'back' is the list again after "Keep open": focus starts on "Close for all".
  const [step, setStep] = useState<'list' | 'confirm' | 'back'>('list')
  const cancelRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  // The newest request wins; closing the dialog bumps it, so a late answer does nothing.
  const loadSeq = useRef(0)
  const gone = useRef(onListGone)
  useEffect(() => {
    gone.current = onListGone
  })

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    let next: List
    try {
      next = {
        kind: 'ready',
        students: await listLessonStudents(courseId, lessonId),
      }
    } catch (failure) {
      if (seq !== loadSeq.current) {
        return
      }
      if (failure instanceof ApiError && failure.status === 404) {
        gone.current()
        return
      }
      next = { kind: 'failed' }
    }
    if (seq !== loadSeq.current) {
      return
    }
    setRetrying(false)
    setList(next)
  }, [courseId, lessonId])

  useEffect(() => {
    void load()
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a node: read when the dialog closes
      loadSeq.current++
    }
  }, [load])

  if (step === 'confirm') {
    return (
      <ConfirmCloseDialog
        title={t('lessonAccess.allStudents.confirm.title', { title })}
        body={t('lessonAccess.allStudents.confirm.body')}
        keepLabel={t('lessonAccess.allStudents.confirm.keep')}
        confirmLabel={t('lessonAccess.allStudents.close')}
        confirmingLabel={t('lessonAccess.allStudents.closing')}
        opener={opener}
        onCancel={() => setStep('back')}
        onConfirm={onCloseForAll}
      />
    )
  }
  return (
    <ListDialog
      title={t('lessonAccess.allStudents.actionFor', { title })}
      list={list}
      retrying={retrying}
      opener={opener}
      cancelRef={cancelRef}
      closeRef={closeRef}
      initialFocus={step === 'back' ? closeRef : cancelRef}
      onCancel={onCancel}
      onRetry={() => {
        setRetrying(true)
        void load()
      }}
      onClose={() => setStep('confirm')}
      onOpenForAll={onOpenForAll}
    />
  )
}

function ListDialog({
  title,
  list,
  retrying,
  opener,
  cancelRef,
  closeRef,
  initialFocus,
  onCancel,
  onRetry,
  onClose,
  onOpenForAll,
}: {
  title: string
  list: List
  retrying: boolean
  opener: HTMLElement
  cancelRef: RefObject<HTMLButtonElement | null>
  closeRef: RefObject<HTMLButtonElement | null>
  initialFocus: RefObject<HTMLButtonElement | null>
  onCancel: () => void
  onRetry: () => void
  onClose: () => void
  onOpenForAll: () => Promise<void>
}) {
  const { t } = useTranslation()
  const openRef = useRef<HTMLButtonElement>(null)
  const { error, submitting, inFlight, run } = useSubmit()
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(openRef, error, submitting)

  // The answer of a retry removes the focused "Try again": focus goes to "Cancel". A person
  // who moved it elsewhere keeps it.
  useEffect(() => {
    if (list.kind !== 'ready') {
      return
    }
    const active = document.activeElement
    if (
      !active ||
      active === document.body ||
      active instanceof HTMLDialogElement
    ) {
      cancelRef.current?.focus()
    }
  }, [list.kind, cancelRef])

  const loading = list.kind === 'loading'
  const empty = list.kind === 'ready' && list.students.length === 0

  return (
    <Dialog
      title={title}
      returnFocusTo={opener}
      initialFocus={initialFocus}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      onClose={onCancel}
      busy={submitting}
    >
      {loading ? (
        <Text>{t('ui.loading')}</Text>
      ) : list.kind === 'failed' ? (
        <StatusMessage tone="danger">
          {t('lessonAccess.allStudents.loadFailed')}
        </StatusMessage>
      ) : empty ? (
        <Text>{t('lessonAccess.allStudents.empty')}</Text>
      ) : (
        <StateList
          label={t('lessonAccess.allStudents.listLabel')}
          items={list.students.map((student) => ({
            key: student.id,
            name: student.name,
            state: student.open ? (
              t('lessonAccess.state.open')
            ) : (
              <StatusBadge tone="neutral" icon="lock">
                {t('lessonAccess.state.closed')}
              </StatusBadge>
            ),
          }))}
        />
      )}
      {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
      <DialogActions>
        <Button
          ref={cancelRef}
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {t('lessonAccess.allStudents.cancel')}
        </Button>
        {list.kind === 'failed' ? (
          <Button
            variant="secondary"
            ariaDisabled={retrying}
            onClick={(event) => {
              if (retrying) return
              // Safari does not focus a button on a click; the pressed one keeps focus.
              event.currentTarget.focus()
              onRetry()
            }}
          >
            {t('ui.tryAgain')}
          </Button>
        ) : empty ? null : (
          <>
            <Button
              ref={closeRef}
              variant="secondary"
              disabled={loading || submitting}
              onClick={onClose}
            >
              {t('lessonAccess.allStudents.close')}
            </Button>
            <Button
              ref={openRef}
              disabled={loading}
              busy={submitting}
              busyLabel={t('lessonAccess.allStudents.opening')}
              onClick={() => void run(onOpenForAll, () => false)}
            >
              {t('lessonAccess.allStudents.open')}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  )
}
