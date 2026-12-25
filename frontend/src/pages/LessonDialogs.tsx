import { useRef, useState, type FormEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { lessonDeleteImpact } from '../api/deleteImpact'
import {
  createLesson,
  deleteLesson,
  renameLesson,
  type Lesson,
} from '../api/lessons'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { StatusMessage } from '../ui/StatusMessage'
import { TextInput } from '../ui/TextInput'
import { useFieldErrors } from '../ui/useFieldErrors'
import { DeleteImpactLine } from './DeleteImpactLine'
import { useDeleteImpact, type DeleteImpactRead } from './useDeleteImpact'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// One Title field and no title rules of its own: the backend's codes are shown under it.
// The lesson and the part dialogs share it and pass their own copy.
export function TitleDialog({
  heading,
  titleLabel,
  cancelLabel,
  initialTitle,
  submitLabel,
  busyLabel,
  opener,
  send,
  onCancel,
  onNotFound,
}: {
  heading: string
  titleLabel: string
  cancelLabel: string
  initialTitle: string
  submitLabel: string
  busyLabel: string
  opener: HTMLElement
  send: (title: string) => Promise<void>
  onCancel: () => void
  onNotFound: () => void
}) {
  const [title, setTitle] = useState(initialTitle)
  const titleRef = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'title', backend: 'title', ref: titleRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run } = useSubmit()
  useRefocusAfterError(titleRef, error, submitting)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    fieldErrors.clearAll()
    fieldErrors.rememberFocus(event.currentTarget)
    void run(
      () => send(title),
      (failure) => {
        if (failure instanceof ApiError && failure.status === 404) {
          onNotFound()
          return true
        }
        return failure instanceof ApiError && fieldErrors.place(failure)
      },
      fieldErrors.endRequest,
    )
  }

  return (
    <Dialog
      title={heading}
      returnFocusTo={opener}
      initialFocus={titleRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      // The browser closed it anyway: unmount it, or keep it open while the request runs.
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        <TextInput
          label={titleLabel}
          required
          readOnly={submitting}
          value={title}
          onChange={(value) => {
            setTitle(value)
            fieldErrors.clear('title')
          }}
          error={errors.title}
          inputRef={titleRef}
        />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button type="submit" busy={submitting} busyLabel={busyLabel}>
            {submitLabel}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}

export function CreateLessonDialog({
  courseId,
  opener,
  onCancel,
  onCreated,
  onNotFound,
}: {
  courseId: string
  opener: HTMLElement
  onCancel: () => void
  onCreated: (lesson: Lesson) => void
  onNotFound: () => void
}) {
  const { t } = useTranslation()
  return (
    <TitleDialog
      heading={t('lessons.create.title')}
      titleLabel={t('lessons.create.titleLabel')}
      cancelLabel={t('lessons.create.cancel')}
      initialTitle=""
      submitLabel={t('lessons.create.submit')}
      busyLabel={t('lessons.create.submitting')}
      opener={opener}
      send={async (title) => onCreated(await createLesson(courseId, title))}
      onCancel={onCancel}
      onNotFound={onNotFound}
    />
  )
}

export function RenameLessonDialog({
  courseId,
  lesson,
  opener,
  onCancel,
  onRenamed,
  onGone,
}: {
  courseId: string
  lesson: Lesson
  opener: HTMLElement
  onCancel: () => void
  onRenamed: (lesson: Lesson) => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  return (
    <TitleDialog
      heading={t('lessons.rename.title')}
      titleLabel={t('lessons.create.titleLabel')}
      cancelLabel={t('lessons.create.cancel')}
      initialTitle={lesson.title}
      submitLabel={t('lessons.rename.submit')}
      busyLabel={t('lessons.rename.submitting')}
      opener={opener}
      send={async (title) =>
        onRenamed(await renameLesson(courseId, lesson.id, title))
      }
      onCancel={onCancel}
      onNotFound={onGone}
    />
  )
}

// A confirmation: the safe choice first and focused, the danger button after it. With `impact`
// the dialog reads the affected-student count when it opens and shows it after the body; the
// count never blocks the delete, and its 404 is the same `onGone` as the delete's. Without
// `impact` there is no read and no count line.
export function DeleteDialog({
  heading,
  body,
  describeBody = false,
  keepLabel,
  confirmLabel,
  busyLabel,
  opener,
  fallbackFocus,
  impact,
  send,
  onCancel,
  onGone,
}: {
  heading: string
  body: string
  // True only where the count line may stay outside the dialog's description (course delete).
  describeBody?: boolean
  keepLabel: string
  confirmLabel: string
  busyLabel: string
  opener: HTMLElement
  // Takes the focus when `opener` left the page while the dialog was open. Must keep its identity.
  fallbackFocus?: RefObject<HTMLElement | null>
  impact?: { read: DeleteImpactRead; pluralKey: string }
  // Resolves when the delete succeeded; the owner then closes (unmounts) the dialog.
  send: () => Promise<void>
  onCancel: () => void
  onGone: () => void
}) {
  const keep = useRef<HTMLButtonElement>(null)
  const { error, submitting, inFlight, run } = useSubmit()
  const count = useDeleteImpact(impact?.read, onGone)
  // The delete button leaves focus when it is disabled; bring it back into the dialog.
  useRefocusAfterError(keep, error, submitting)

  async function onConfirm() {
    if (inFlight.current) {
      return
    }
    // The count's answer waits while the delete runs. A success or a 404 closes the dialog and
    // drops it; any other end of the run leaves the dialog open and lets it show.
    let closes = false
    count.hold()
    await run(
      async () => {
        await send()
        closes = true
      },
      (failure) => {
        if (failure instanceof ApiError && failure.status === 404) {
          closes = true
          onGone()
          return true
        }
        return false
      },
    )
    if (!closes) {
      count.release()
    }
  }

  return (
    <Dialog
      title={heading}
      body={body}
      describeBody={describeBody}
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
      {impact ? (
        <DeleteImpactLine impact={count.impact} pluralKey={impact.pluralKey} />
      ) : null}
      <DialogActions>
        <Button
          ref={keep}
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {keepLabel}
        </Button>
        <Button
          variant="danger"
          busy={submitting}
          busyLabel={busyLabel}
          onClick={() => void onConfirm()}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export function DeleteLessonDialog({
  courseId,
  lesson,
  opener,
  onCancel,
  onDeleted,
  onGone,
}: {
  courseId: string
  lesson: Lesson
  opener: HTMLElement
  onCancel: () => void
  onDeleted: () => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  return (
    <DeleteDialog
      heading={t('lessons.delete.title', { title: lesson.title })}
      body={t('lessons.delete.body')}
      keepLabel={t('lessons.delete.cancel')}
      confirmLabel={t('lessons.delete.confirm')}
      busyLabel={t('lessons.delete.confirming')}
      opener={opener}
      impact={{
        read: (signal) => lessonDeleteImpact(courseId, lesson.id, signal),
        pluralKey: 'lessons.delete.impact',
      }}
      send={async () => {
        await deleteLesson(courseId, lesson.id)
        onDeleted()
      }}
      onCancel={onCancel}
      onGone={onGone}
    />
  )
}
