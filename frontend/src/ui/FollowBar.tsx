import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { Choice } from './Choice'
import styles from './FollowBar.module.css'
import { revealCoveredFocus } from './keepFieldClear'
import { useIsWide } from './useIsWide'
import { SHORT_NARROW_QUERY, useMediaQuery } from './useMediaQuery'
import { reserveBottomBars, useReservedBottomBar } from './useReservedBottomBar'

// The bar of the student's live lesson page, sticky at the bottom of its text: whether the
// page follows the teacher, and the way back while it does not.
export function FollowBar({
  following,
  onFollowing,
  away,
  onGo,
}: {
  following: boolean
  onFollowing: (following: boolean) => void
  // The teacher is elsewhere: "Go to the teacher's place" is offered.
  away: boolean
  onGo: () => void
}) {
  const { t } = useTranslation()
  const bar = useRef<HTMLDivElement>(null)
  const checkbox = useRef<HTMLInputElement>(null)
  // The press takes the focus to the teacher's place itself.
  const pressed = useRef(false)
  // In a very small window a sticky bar would leave no room for the page: it stands at the
  // end of the page and nothing is reserved for it (as web-live-lesson R4-S31).
  const flows = useMediaQuery(SHORT_NARROW_QUERY)
  useReservedBottomBar(bar, !flows)
  const wide = useIsWide()

  // The bar's height at the last commit.
  const height = useRef(0)

  // "Go" can make the bar taller, over the focused control: the new height is reserved
  // first, since the observer of the reserve speaks later. The page moves only for a
  // control that the bar at its old height left clear, never for a focus target of a
  // script (the item block, a heading): following may be off.
  useEffect(() => {
    const element = bar.current
    const main = element?.closest('main')
    if (!element || !main) return
    const before = height.current
    height.current = element.offsetHeight
    // The rectangles are fractions of a pixel, so the growth is asked of the height itself.
    if (!away || height.current <= before) return
    reserveBottomBars(wide)
    const target = document.activeElement
    if (!target || target.getAttribute('tabindex') === '-1') return
    const oldTop = element.getBoundingClientRect().bottom - before
    if (target.getBoundingClientRect().bottom <= oldTop) {
      revealCoveredFocus(main)
    }
  })

  // Runs as "Go" leaves the page, while it can still be the focused element.
  const go = useCallback((element: HTMLButtonElement | null) => {
    if (!element) return
    return () => {
      if (!pressed.current && document.activeElement === element) {
        checkbox.current?.focus({ preventScroll: true })
      }
      pressed.current = false
    }
  }, [])

  return (
    <div ref={bar} className={styles.bar}>
      <div className={styles.follow}>
        <Choice
          type="checkbox"
          checked={following}
          onChange={onFollowing}
          inputRef={checkbox}
        >
          {t('live.follow.following')}
        </Choice>
      </div>
      {away ? (
        <div className={styles.go}>
          <Button
            ref={go}
            variant="secondary"
            onClick={() => {
              pressed.current = true
              onGo()
            }}
          >
            {t('live.follow.goToTeacher')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
