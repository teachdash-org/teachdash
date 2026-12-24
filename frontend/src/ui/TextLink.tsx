import type { MouseEvent, ReactNode, Ref } from 'react'
import { Link } from 'react-router'
import styles from './TextLink.module.css'

export function TextLink({
  to,
  state,
  onClick,
  children,
  ref,
}: {
  to: string
  state?: unknown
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
      className={styles.link}
      onClick={onClick}
    >
      {children}
    </Link>
  )
}
