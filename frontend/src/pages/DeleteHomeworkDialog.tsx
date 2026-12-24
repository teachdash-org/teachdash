import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { deleteHomework } from '../api/homework'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { noAnswer } from './homeworkRefusal'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// How the dialog ended, for the page: `cancelled` changed nothing; `unknown` had a `DELETE`
// with no answer, so the list may be stale.
export type DeleteOutcome = 'cancelled' | 'unknown' | 'deleted' | 'locked'

// The confirmation before a `new` homework is deleted (web-homework R5): the safe choice comes
// first and has the first focus. A 404 means the homework is already gone, which counts as
// deleted. It is mounted only while open.
export function DeleteHomeworkDialog({
  courseId,
  studentId,
  homeworkId,
  label,
  opener,
  fallbackFocus,
  onClose,
}: {
  courseId: string
  studentId: string
  homeworkId: string
  // The row's label, so that no two dialogs are titled the same.
  label: string
  opener: HTMLElement
  // Gets focus if the row's button left the page while the dialog was open.
  fallbackFocus: RefObject<HTMLElement | null>
  onClose: (outcome: DeleteOutcome) => void
}) {
  const { t } = useTranslation()
  const keep = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  // A `DELETE` got no answer: the homework may be gone already.
  const unknown = useRef(false)
  const { error, submitting, inFlight, mounted, run } = useSubmit()
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(confirm, error, submitting)

  function cancel() {
    onClose(unknown.current ? 'unknown' : 'cancelled')
  }

  // Once the page is left the dialog is gone: nothing is reported.
  function onConfirm() {
    void run(
      async () => {
        await deleteHomework(courseId, studentId, homeworkId)
        if (mounted.current) onClose('deleted')
      },
      (failure) => {
        if (!(failure instanceof ApiError) || noAnswer(failure)) {
          unknown.current = true
          return false
        }
        if (failure.status === 404) onClose('deleted')
        else if (failure.code === 'HOMEWORK_LOCKED') onClose('locked')
        // A 401 ends the session; nothing is said here.
        else return failure.status === 401
        return true
      },
    )
  }

  return (
    <Dialog
      title={t('teacherHomework.deleteDialog.title', { title: label })}
      body={t('teacherHomework.deleteDialog.body')}
      error={error}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={() => {
        if (!inFlight.current) cancel()
      }}
      onClose={cancel}
      busy={submitting}
    >
      <DialogActions>
        <Button
          ref={keep}
          variant="secondary"
          disabled={submitting}
          onClick={cancel}
        >
          {t('teacherHomework.deleteDialog.keep')}
        </Button>
        <Button
          ref={confirm}
          variant="danger"
          busy={submitting}
          busyLabel={t('teacherHomework.deleteDialog.confirming')}
          onClick={onConfirm}
        >
          {t('teacherHomework.deleteDialog.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
