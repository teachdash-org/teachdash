import { useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Dialog, DialogActions } from './Dialog'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The confirmation before a homework is sent (web-homework R14). The safe choice comes first
// and has the first focus. It names what has no answer and what is not saved, as they are now.
export function SendHomeworkDialog({
  unanswered,
  unsaved,
  opener,
  fallbackFocus,
  send,
  onCancel,
}: {
  unanswered: number
  unsaved: number
  opener: HTMLElement
  // Gets focus when the opener is gone after the dialog closes. Must keep its identity.
  fallbackFocus: RefObject<HTMLElement | null>
  // Resolves when the owner has closed the dialog; a rejection is shown here.
  send: () => Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const keep = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const { submitting, inFlight, run } = useSubmit()
  const [failed, setFailed] = useState(false)
  const message = failed ? t('homeworkPage.sendFailed') : undefined
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(confirm, message, submitting)

  const body = [t('homeworkPage.confirm.body')]
  if (unanswered > 0) {
    body.push(t('homeworkPage.confirm.unanswered', { count: unanswered }))
  }
  if (unsaved > 0) {
    body.push(t('homeworkPage.confirm.unsaved', { count: unsaved }))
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
      title={t('homeworkPage.confirm.title')}
      body={body}
      error={message}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={() => {
        if (!inFlight.current) onCancel()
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
          {t('homeworkPage.confirm.keep')}
        </Button>
        <Button
          ref={confirm}
          busy={submitting}
          busyLabel={t('homeworkPage.sending')}
          onClick={onConfirm}
        >
          {t('homeworkPage.confirm.send')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
