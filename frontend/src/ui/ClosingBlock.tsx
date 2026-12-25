import {
  useId,
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import styles from './ClosingBlock.module.css'

export type Closing = 'return' | 'complete'

// The end of a homework on review (web-homework R9): how many items are done, "Send back to
// the student" and "Complete". A button whose condition is not met is natively disabled with
// its reason; while `held`, the other one ignores presses and keeps focus. A `notice` stands
// under them. It stays mounted in every status, so that its `children` are not closed by a
// read. Focus on a button that a read removes or disables is handed to the page.
export function ClosingBlock({
  open,
  done,
  total,
  held,
  onChoose,
  onFocusLost,
  notice,
  children,
}: {
  // The homework is on review: the block shows.
  open: boolean
  done: number
  total: number
  // An item state, a return or a completion is being written or is not read back.
  held: boolean
  // A press that counts, with the button that focus is to return to.
  onChoose: (closing: Closing, opener: HTMLButtonElement) => void
  onFocusLost: () => void
  notice?: ReactNode
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const reasonId = useId()
  // The button that has, or last had, focus.
  const focused = useRef<Element>(null)
  const enter = (event: FocusEvent) => {
    focused.current = event.target
  }
  // Forget a button the person left. A removed one can lose focus too, so look after the
  // commit: it is still in the page only if it was left.
  const leave = (event: FocusEvent) => {
    const target = event.target
    queueMicrotask(() => {
      if (focused.current === target && target.isConnected) {
        if (document.activeElement !== target) focused.current = null
      }
    })
  }
  useLayoutEffect(() => {
    const last = focused.current
    if (!last || (last.isConnected && !last.matches(':disabled'))) return
    focused.current = null
    const active = document.activeElement
    if (active && active !== document.body && active !== last) return
    onFocusLost()
  })

  const button = (closing: Closing, met: boolean, label: string) => (
    <Button
      variant={closing === 'return' ? 'secondary' : 'primary'}
      disabled={!met}
      ariaDisabled={met && held}
      ariaDescribedBy={met ? undefined : reasonId}
      // Safari takes focus off a button the mouse presses: a held one keeps it.
      onMouseDown={(event) => {
        if (held) event.preventDefault()
      }}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        if (held) return
        // Safari focuses no pressed button.
        const active = document.activeElement
        if (!active || active.contains(event.currentTarget)) {
          event.currentTarget.focus({ preventScroll: true })
        }
        onChoose(closing, event.currentTarget)
      }}
    >
      {label}
    </Button>
  )

  // An item is either done or not, so exactly one condition is not met.
  const allDone = done === total
  return (
    <>
      {open ? (
        <div className={styles.closing} onFocus={enter} onBlur={leave}>
          <p className={styles.progress}>
            {t('homeworkReview.progress', { done, total })}
          </p>
          <div className={styles.actions}>
            <ButtonRow flush>
              {button('return', !allDone, t('homeworkReview.returnOpen'))}
              {button('complete', allDone, t('homeworkReview.complete'))}
            </ButtonRow>
          </div>
          <p id={reasonId} className={styles.reason}>
            {t(allDone ? 'homeworkReview.needOpen' : 'homeworkReview.needDone')}
          </p>
          {notice}
        </div>
      ) : null}
      {children}
    </>
  )
}
