import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { unassignStudent, type CourseStudent } from '../api/courseStudents'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The confirmation before a student is unassigned: the safe choice comes first and has the
// first focus. A 404 means the student is already unassigned, which the page treats as removed.
export function UnassignStudentDialog({
  courseId,
  student,
  opener,
  onCancel,
  onUnassigned,
  onGone,
}: {
  courseId: string
  student: CourseStudent
  opener: HTMLElement
  onCancel: () => void
  onUnassigned: () => void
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
        await unassignStudent(courseId, student.id)
        onUnassigned()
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
      title={t('courseStudents.unassign.title', { name: student.name })}
      body={t('courseStudents.unassign.body')}
      error={error}
      returnFocusTo={opener}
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
          {t('courseStudents.unassign.keep')}
        </Button>
        <Button
          ref={confirm}
          variant="danger"
          busy={submitting}
          busyLabel={t('courseStudents.unassign.confirming')}
          onClick={onConfirm}
        >
          {t('courseStudents.unassign.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
