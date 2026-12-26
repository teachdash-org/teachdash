import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { useLeaveGuard, useLeaveGuardRegistration } from '../ui/LeaveGuard'
import { useRowFlags } from './useRowFlags'

// The typed comments of a page's rows that leaving would lose: `drafts` holds their rows,
// `onUnsaved` is what a row reports with.
export function useUnsavedDrafts() {
  const { rows, any, onFlag } = useRowFlags()
  return { drafts: rows, unsaved: any, onUnsaved: onFlag }
}

// While `unsaved`, leaving inside the app or closing the tab asks first. The page renders
// `dialog` and puts `guard` on its own ways out. `fallbackFocus` is for a page whose way out can
// leave it while the dialog is open: "Keep editing" then focuses that.
export function useDraftLeaveGuard(
  unsaved: boolean,
  fallbackFocus?: RefObject<HTMLElement | null>,
) {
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
      fallbackFocus={fallbackFocus}
      onCancel={() => setLeaving(null)}
      onConfirm={() => {
        confirmed.current = leaving.proceed
        setLeaving(null)
      }}
    />
  ) : null
  return { guard, dialog }
}
