import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { useLeaveGuard, useLeaveGuardRegistration } from '../ui/LeaveGuard'

// The question before a draft is lost: asked by "Discard" and, while a draft is open or its
// Save runs, by every way out of the page and by the tab's close. The page renders `dialog`
// and puts `guard` on its own ways out.
export function useRegionLeave({
  open,
  saving,
  onDiscard,
}: {
  open: boolean
  saving: boolean
  onDiscard: () => void
}) {
  const { t } = useTranslation()
  const guard = useLeaveGuard()
  const [asking, setAsking] = useState<{
    // The way out; without one the question is "Discard"'s.
    proceed?: () => void
    opener: HTMLElement | null
    body: string
  }>()
  // Runs once the dialog has closed and given its focus back.
  const confirmed = useRef<() => void>(undefined)

  function ask(opener: HTMLElement | null, proceed?: () => void) {
    const body = saving
      ? t('imports.region.leaveSavingBody')
      : t('imports.region.discardBody')
    setAsking({ opener, proceed, body })
  }

  useLeaveGuardRegistration(open || saving, (proceed, opener) =>
    ask(opener, proceed),
  )
  useEffect(() => {
    const proceed = confirmed.current
    if (asking || !proceed) return
    confirmed.current = undefined
    proceed()
  }, [asking])

  const dialog = asking ? (
    <DiscardChangesDialog
      body={asking.body}
      opener={asking.opener}
      onCancel={() => setAsking(undefined)}
      onConfirm={() => {
        if (asking.proceed) confirmed.current = asking.proceed
        else onDiscard()
        setAsking(undefined)
      }}
    />
  ) : null

  return { guard, dialog, askDiscard: (opener: HTMLElement) => ask(opener) }
}
