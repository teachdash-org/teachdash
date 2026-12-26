import { useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'

// Starting a live lesson of this lesson (web-live-lesson R1). `opener` is the head's button;
// `fallbackFocus` takes the focus when it has left the page. `onGone` answers a lesson that
// is no longer there.
export function StartLiveDialog({
  opener,
  fallbackFocus,
  onCancel,
}: {
  courseId: string
  lessonId: string
  courseHref: string
  opener: HTMLElement
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  const cancelRef = useRef<HTMLButtonElement>(null)

  return (
    <Dialog
      title={t('live.start.action')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={onCancel}
      onClose={onCancel}
    >
      <DialogActions>
        <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
          {t('live.start.cancel')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
