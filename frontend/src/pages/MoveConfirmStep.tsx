import type { FormEvent, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { DeleteImpactLine } from './DeleteImpactLine'
import { useDeleteImpact, type DeleteImpactRead } from './useDeleteImpact'

// The confirm step of a move to another lesson (web-content-structure R17): its own dialog
// mount, so the body is its description and "Back" has the first focus (web-client R50). The
// count is read once per mount, never blocks the move and is held while the move runs.
export function MoveConfirmStep({
  title,
  target,
  opener,
  fallbackFocus,
  backRef,
  submitRef,
  submitting,
  error,
  readImpact,
  onGone,
  onBack,
  onCancel,
  onSend,
}: {
  title: string
  // Where the item goes, as the question asks it.
  target: { part: string; lesson: string; course: string }
  opener: HTMLElement | null
  fallbackFocus: RefObject<HTMLElement | null>
  backRef: RefObject<HTMLButtonElement | null>
  submitRef: RefObject<HTMLButtonElement | null>
  submitting: boolean
  error?: string
  readImpact: DeleteImpactRead
  // The count answered 404: the item is gone.
  onGone: () => void
  onBack: () => void
  onCancel: () => void
  // Sends the move; `onEnd` runs when the request is over.
  onSend: (onEnd: () => void) => void
}) {
  const { t } = useTranslation()
  const { impact, hold, release } = useDeleteImpact(readImpact, onGone)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    hold()
    onSend(release)
  }

  return (
    <Dialog
      title={title}
      body={[t('items.moveTo.confirm', target), t('items.moveTo.warning')]}
      error={error}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={backRef}
      onCancel={onCancel}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        <DeleteImpactLine impact={impact} pluralKey="items.moveTo.impact" />
        <DialogActions>
          <Button
            ref={backRef}
            variant="secondary"
            disabled={submitting}
            onClick={onBack}
          >
            {t('items.moveTo.back')}
          </Button>
          <Button
            ref={submitRef}
            variant="danger"
            type="submit"
            busy={submitting}
            busyLabel={t('items.moveTo.submitting')}
          >
            {t('items.moveTo.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
