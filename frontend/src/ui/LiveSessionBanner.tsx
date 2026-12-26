import type { Ref } from 'react'
import styles from './LiveSessionBanner.module.css'
import { StatusMessage } from './StatusMessage'
import { TextLink } from './TextLink'

// The running live lesson on the teacher's start page (web-live-lesson R15). The status region
// is always rendered, so a message that arrives later is announced.
export function LiveSessionBanner({
  children,
  link,
  ref,
}: {
  children?: string
  link?: { to: string; label: string }
  // The outer element, for a page that asks whether focus is inside.
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div ref={ref} className={styles.banner}>
      <StatusMessage tone="neutral">
        {children ? (
          <>
            {children}{' '}
            {link ? <TextLink to={link.to}>{link.label}</TextLink> : null}
          </>
        ) : undefined}
      </StatusMessage>
    </div>
  )
}
