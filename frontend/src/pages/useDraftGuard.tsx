import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { useLeaveGuard, useLeaveGuardRegistration } from '../ui/LeaveGuard'

// The typed comments of a page's rows that leaving would lose: `drafts` holds their rows,
// `onUnsaved` is what a row reports with.
export function useUnsavedDrafts() {
  const drafts = useRef(new Set<string>())
  const [unsaved, setUnsaved] = useState(false)
  const onUnsaved = useCallback((itemId: string, dirty: boolean) => {
    if (dirty) drafts.current.add(itemId)
    else drafts.current.delete(itemId)
    setUnsaved(drafts.current.size > 0)
  }, [])
  return { drafts, unsaved, onUnsaved }
}

// While `unsaved`, leaving inside the app or closing the tab asks first. The page renders
// `dialog` and puts `guard` on its own ways out.
export function useDraftLeaveGuard(unsaved: boolean) {
  const { t } = useTranslation()
  const guard = useLeaveGuard()
  const [leaving, setLeaving] = useState<{
    proceed: () => void
    opener: HTMLElement | null
  } | null>(null)
  // Runs once the dialog has closed and given its focus back.
  const confirmed = useRef<() => void>(null)
  useLeaveGuardRegistration(unsaved, (proceed, opener) =>
    setLeaving({ proceed, opener }),
  )
  useEffect(() => {
    const proceed = confirmed.current
    if (leaving || !proceed) return
    confirmed.current = null
    proceed()
  }, [leaving])
  const dialog = leaving ? (
    <DiscardChangesDialog
      body={t('lessonResults.review.discardBody')}
      opener={leaving.opener}
      onCancel={() => setLeaving(null)}
      onConfirm={() => {
        confirmed.current = leaving.proceed
        setLeaving(null)
      }}
    />
  ) : null
  return { guard, dialog }
}
