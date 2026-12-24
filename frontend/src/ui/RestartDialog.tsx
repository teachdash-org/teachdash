import { useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { Button } from './Button'
import { Dialog, DialogActions } from './Dialog'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The texts of each kind. The body is a list of paragraphs, so a later change adds one by
// adding a key here.
const texts = {
  item: {
    action: 'studentLesson.restart.item.action',
    title: 'studentLesson.restart.item.title',
    body: ['studentLesson.restart.item.body'],
    failed: 'studentLesson.restart.item.failed',
  },
  lesson: {
    action: 'studentLesson.restart.lesson.action',
    title: 'studentLesson.restart.lesson.title',
    body: ['studentLesson.restart.lesson.body'],
    failed: 'studentLesson.restart.lesson.failed',
  },
} as const

// The confirmation before a student's answers are deleted, for one item or for the whole
// lesson (web-student-content R8, R9). The safe choice comes first and has the first focus.
// A failure shows the dialog's own text, never the server's.
export function RestartDialog({
  kind,
  opener,
  fallbackFocus,
  request,
  onCancel,
  onDone,
  onLocked,
  onMissing,
}: {
  kind: 'item' | 'lesson'
  opener: HTMLElement
  // Gets focus when the opener is gone after the dialog closes.
  fallbackFocus?: RefObject<HTMLElement | null>
  // The `DELETE`; a 204 resolves.
  request: () => Promise<void>
  onCancel: () => void
  // The request answered 204; the owner closes the dialog.
  onDone: () => void
  // A 409 `HOMEWORK_LOCKED`; the owner closes the dialog.
  onLocked?: () => void
  // A 404: the owner reads the lesson again and returns true when it took over (the dialog
  // goes with the page's change), false when the re-read failed and the dialog shows its error.
  onMissing: () => Promise<boolean>
}) {
  const { t } = useTranslation()
  const keep = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const { submitting, inFlight, mounted, run } = useSubmit()
  const [failed, setFailed] = useState(false)
  const text = texts[kind]
  const message = failed ? t(text.failed) : undefined
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(confirm, message, submitting)

  // The request and what each failure means; any other throw is a failure of the dialog.
  async function send() {
    try {
      await request()
    } catch (failure) {
      const status = failure instanceof ApiError ? failure.status : undefined
      if (status === 409 && onLocked) {
        if (mounted.current) onLocked()
        return
      }
      if (status === 404 && (await onMissing())) return
      throw failure
    }
    if (mounted.current) onDone()
  }

  function onConfirm() {
    setFailed(false)
    void run(send, () => {
      setFailed(true)
      return true
    })
  }

  return (
    <Dialog
      title={t(text.title)}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      onClose={onCancel}
      busy={submitting}
    >
      {text.body.map((key) => (
        <Text key={key}>{t(key)}</Text>
      ))}
      {message ? <StatusMessage tone="danger">{message}</StatusMessage> : null}
      <DialogActions>
        <Button
          ref={keep}
          variant="secondary"
          disabled={submitting}
          onClick={onCancel}
        >
          {t('studentLesson.restart.cancel')}
        </Button>
        <Button
          ref={confirm}
          variant="danger"
          busy={submitting}
          busyLabel={t('studentLesson.restart.confirming')}
          onClick={onConfirm}
        >
          {t(text.action)}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
