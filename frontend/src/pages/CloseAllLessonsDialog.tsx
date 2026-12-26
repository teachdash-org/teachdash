import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The confirmation before access is taken away: the safe choice comes first and has the first
// focus. `onConfirm` resolves when the page has shown the outcome (the dialog stays locked
// until then) and rejects when the call failed, which is the banner here.
export function ConfirmCloseDialog({
  title,
  body,
  keepLabel,
  confirmLabel,
  confirmingLabel,
  opener,
  fallbackFocus,
  onCancel,
  onConfirm,
}: {
  title: string
  body: string
  keepLabel: string
  confirmLabel: string
  confirmingLabel: string
  opener: HTMLElement
  // Gets focus when the opener is gone at closing. Must keep its identity.
  fallbackFocus?: RefObject<HTMLElement | null>
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const keep = useRef<HTMLButtonElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const { error, submitting, inFlight, run } = useSubmit()
  // The pressed button leaves focus when it is disabled; bring it back after a failure.
  useRefocusAfterError(confirm, error, submitting)

  return (
    <Dialog
      title={title}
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
      body={body}
      error={error}
    >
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
          ref={confirm}
          variant="danger"
          busy={submitting}
          busyLabel={confirmingLabel}
          onClick={() => void run(onConfirm, () => false)}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

// Before every lesson of a student is closed.
export function CloseAllLessonsDialog({
  name,
  opener,
  onCancel,
  onConfirm,
}: {
  name: string
  opener: HTMLElement
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const { t } = useTranslation()
  return (
    <ConfirmCloseDialog
      title={t('lessonAccess.closeAll.title', { name })}
      body={t('lessonAccess.closeAll.body')}
      keepLabel={t('lessonAccess.closeAll.keep')}
      confirmLabel={t('lessonAccess.closeAll.confirm')}
      confirmingLabel={t('lessonAccess.closeAll.confirming')}
      opener={opener}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
