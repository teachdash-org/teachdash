import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { useLeaveGuard, useLeaveGuardRegistration } from '../ui/LeaveGuard'

// The question before a draft or a typed caption is lost: asked by "Discard" and, while there
// is something to lose or a save runs, by every way out of the page and by the tab's close. The page renders `dialog`
// and puts `guard` on its own ways out.
export function useRegionLeave({
  open,
  saving,
  imageCaption,
  imageSaving,
  imageSaved,
  onDiscard,
}: {
  open: boolean
  saving: boolean
  // A caption is typed in the form of "Save as image".
  imageCaption: boolean
  // That form's save runs.
  imageSaving: boolean
  // The image of the region is saved.
  imageSaved: boolean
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
    const body =
      saving || imageSaving
        ? t('imports.region.leaveSavingBody')
        : open
          ? t('imports.region.discardBody')
          : imageSaved
            ? t('imports.region.image.discardCaptionBody')
            : t('imports.region.image.discardImageBody')
    setAsking({ opener, proceed, body })
  }

  useLeaveGuardRegistration(
    open || saving || imageCaption || imageSaving,
    (proceed, opener) => ask(opener, proceed),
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
