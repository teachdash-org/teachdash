import type { MouseEvent, ReactNode } from 'react'
import { Link } from 'react-router'
import styles from './TextLink.module.css'

export function TextLink({
  to,
  state,
  onClick,
  children,
}: {
  to: string
  state?: unknown
  // May `preventDefault` to take the click over (an unsaved-changes question).
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  children: ReactNode
}) {
  return (
    <Link to={to} state={state} className={styles.link} onClick={onClick}>
      {children}
    </Link>
  )
}
