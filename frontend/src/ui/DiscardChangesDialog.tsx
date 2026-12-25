import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Dialog, DialogActions } from './Dialog'

// "Discard changes?" (web-content-items R8-S10 to R8-S12): asked before the unsaved changes
// of the open item are dropped. "Keep editing" comes first and takes focus, the danger
// "Discard changes" second. "Keep editing", Escape and the close button call `onCancel`, and
// focus goes back to `opener`, or to `fallbackFocus` when the opener has left the page (the
// window crossed 64rem). No request is sent: what "Discard changes" drops and where focus
// goes then is the page's (`onConfirm`).
export function DiscardChangesDialog({
  opener,
  fallbackFocus,
  onCancel,
  onConfirm,
  body,
}: {
  opener: HTMLElement | null
  fallbackFocus?: RefObject<HTMLElement | null>
  onCancel: () => void
  onConfirm: () => void
  // What would be lost, when it is not the open item's changes.
  body?: string
}) {
  const { t } = useTranslation()
  const keep = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      title={t('items.discard.title')}
      body={body ?? t('items.discard.body')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={onCancel}
      onClose={onCancel}
    >
      <DialogActions>
        <Button ref={keep} variant="secondary" onClick={onCancel}>
          {t('items.discard.cancel')}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {t('items.discard.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
