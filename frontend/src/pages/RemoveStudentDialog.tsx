import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { removeStudent, type Student } from '../api/teacherStudents'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The confirmation before a student is removed from the list: the safe choice comes first and has
// the first focus. A 404 means the student is already removed, which the page treats as removed.
export function RemoveStudentDialog({
  student,
  opener,
  fallbackFocus,
  onCancel,
  onRemoved,
  onGone,
}: {
  student: Student
  opener: HTMLElement
  // Gets focus if the row left the list while the dialog was open.
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onRemoved: () => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  const keep = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const { error, submitting, inFlight, run } = useSubmit()
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(confirm, error, submitting)

  function onConfirm() {
    void run(
      async () => {
        await removeStudent(student.id)
        onRemoved()
      },
      (failure) => {
        if (failure instanceof ApiError && failure.status === 404) {
          onGone()
          return true
        }
        return false
      },
    )
  }

  return (
    <Dialog
      title={t('students.remove.title', { name: student.name })}
      body={t('students.remove.body')}
      error={error}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <DialogActions>
        <Button
          ref={keep}
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {t('students.remove.keep')}
        </Button>
        <Button
          ref={confirm}
          variant="danger"
          busy={submitting}
          busyLabel={t('students.remove.confirming')}
          onClick={onConfirm}
        >
          {t('students.remove.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
