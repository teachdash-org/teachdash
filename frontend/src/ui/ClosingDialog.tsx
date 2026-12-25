import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { Button } from './Button'
import type { Closing } from './ClosingBlock'
import { Dialog, DialogActions } from './Dialog'
import { StatusMessage } from './StatusMessage'
import { TextArea } from './TextArea'
import { useFieldErrors } from './useFieldErrors'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The most the backend takes, in UTF-16 units (`homework` R8); only the counter and the
// backend's answer say so, the field cuts nothing.
const COMMENT_MAX = 2000

// The confirmation of a return or a completion, with its optional comment (web-homework R9).
// It is locked until `send` has settled. The owner keeps the comment, so that it outlives a
// closed dialog.
export function ClosingDialog({
  closing,
  opener,
  fallbackFocus,
  comment,
  onComment,
  redo,
  replaces,
  unsaved,
  send,
  onCancel,
}: {
  closing: Closing
  opener: HTMLElement
  // Gets focus when the opener is gone after the dialog closes. Must keep its identity.
  fallbackFocus: RefObject<HTMLElement | null>
  comment: string
  onComment: (comment: string) => void
  // The items not done.
  redo: number
  // An earlier overall comment goes unless a new one is written.
  replaces: boolean
  // Some item comments are typed and not saved.
  unsaved: boolean
  // Resolves when there is nothing to show here; a rejection is shown.
  send: () => Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const field = useRef<HTMLTextAreaElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const { error, submitting, inFlight, run } = useSubmit()
  const fields = useFieldErrors(
    [{ key: 'comment', backend: 'comment', ref: field }],
    { 'comment:TOO_LONG': t('lessonResults.review.tooLong') },
  )
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(confirm, error, submitting)

  const returning = closing === 'return'
  const body = [
    returning
      ? t('homeworkReview.dialog.returnBody', { count: redo })
      : t('homeworkReview.dialog.completeBody'),
  ]
  if (replaces) body.push(t('homeworkReview.dialog.replaces'))
  if (unsaved) body.push(t('homeworkReview.dialog.unsaved'))
  const label = returning
    ? t('homeworkReview.returnOpen')
    : t('homeworkReview.complete')

  function onConfirm() {
    if (inFlight.current) return
    fields.clearAll()
    void run(
      send,
      (failure) =>
        failure instanceof ApiError &&
        failure.status === 400 &&
        fields.place(failure),
    )
  }

  return (
    <Dialog
      title={t(
        returning
          ? 'homeworkReview.dialog.returnTitle'
          : 'homeworkReview.dialog.completeTitle',
      )}
      body={body}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={field}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <TextArea
        label={t('homeworkReview.dialog.field')}
        rows={4}
        value={comment}
        onChange={onComment}
        textareaRef={field}
        disabled={submitting}
        limits={t('lessonResults.review.counter', {
          n: comment.length,
          max: COMMENT_MAX,
        })}
        error={fields.errors.comment}
      />
      {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
      <DialogActions>
        <Button variant="secondary" disabled={submitting} onClick={onCancel}>
          {t('homeworkReview.dialog.keep')}
        </Button>
        <Button
          ref={confirm}
          busy={submitting}
          busyLabel={t(
            returning
              ? 'homeworkReview.dialog.returning'
              : 'homeworkReview.dialog.completing',
          )}
          onClick={onConfirm}
        >
          {label}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
