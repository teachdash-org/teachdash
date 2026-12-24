import { useRef, type RefObject } from 'react'
import { Button } from '../../ui/Button'
import { Dialog, DialogActions } from '../../ui/Dialog'

export type RemoveRowCopy = {
  title: string
  body: string
  cancel: string
  confirm: string
}

// "Remove question n?" and its likes: asked before a row goes. The safe choice comes first and
// takes focus, the danger one second. The safe choice, Escape and the close button call
// `onCancel`, and the dialog gives the focus back to `opener`, the button that opened it.
// Nothing is sent: the Editor removes the row itself on `onConfirm`. When the opener is gone or
// disabled by then (a resync shrank the list), `fallbackFocus` gets the focus, so it never falls
// to the page.
export function RemoveRowDialog({
  title,
  body,
  cancel,
  confirm,
  opener,
  fallbackFocus,
  onCancel,
  onConfirm,
}: RemoveRowCopy & {
  opener: HTMLElement | null
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onConfirm: () => void
}) {
  const keep = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      title={title}
      body={body}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={onCancel}
      onClose={onCancel}
    >
      <DialogActions>
        <Button ref={keep} variant="secondary" onClick={onCancel}>
          {cancel}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirm}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
