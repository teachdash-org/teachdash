import type { ReactNode } from 'react'
import { Link } from 'react-router'
import styles from './TextLink.module.css'

export function TextLink({
  to,
  state,
  ariaLabel,
  children,
}: {
  to: string
  state?: unknown
  // A name that tells the link apart from its like; start it with the visible text.
  ariaLabel?: string
  children: ReactNode
}) {
  return (
    <Link to={to} state={state} aria-label={ariaLabel} className={styles.link}>
      {children}
    </Link>
  )
}
