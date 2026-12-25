import type { MouseEvent, ReactNode } from 'react'
import { TextLink } from './TextLink'
import styles from './BackLink.module.css'

// The wide layout's way back, above the h1; below 64rem the title bar's back button does it.
export function BackLink({
  to,
  state,
  children,
  onClick,
}: {
  to: string
  state?: unknown
  children: ReactNode
  // May `preventDefault` to take the click over (a page that asks before it is left).
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  return (
    <p className={styles.back}>
      <TextLink to={to} state={state} onClick={onClick}>
        {children}
      </TextLink>
    </p>
  )
}
