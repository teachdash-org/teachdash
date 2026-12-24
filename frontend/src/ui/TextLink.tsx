import type { MouseEvent, ReactNode, Ref } from 'react'
import { Link } from 'react-router'
import styles from './TextLink.module.css'

export function TextLink({
  to,
  state,
  ariaLabel,
  onClick,
  children,
  ref,
}: {
  to: string
  state?: unknown
  // A name that tells the link apart from its like; start it with the visible text.
  ariaLabel?: string
  // May `preventDefault` to take the click over (an unsaved-changes question).
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  children: ReactNode
  // For a page that scrolls the link into view.
  ref?: Ref<HTMLAnchorElement>
}) {
  return (
    <Link
      ref={ref}
      to={to}
      state={state}
      aria-label={ariaLabel}
      className={styles.link}
      onClick={onClick}
    >
      {children}
    </Link>
  )
}
