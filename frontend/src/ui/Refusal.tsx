import type { ReactNode } from 'react'
import { StatusMessage } from './StatusMessage'
import styles from './Refusal.module.css'

// The alert of a request that was refused or not answered (web-homework R3): what failed,
// then the reason, a link that helps, and the list of what was done before it failed.
export function Refusal({
  lead,
  reason,
  link,
  doneLabel,
  done,
}: {
  lead?: string
  reason?: string
  link?: ReactNode
  doneLabel?: string
  // Names of content, each on its line.
  done?: string[]
}) {
  return (
    <StatusMessage tone="danger" block>
      {/* The spaces part the lines of the alert's text; the layout drops them. */}
      <div className={styles.lines}>
        {lead ? <strong className={styles.lead}>{lead}</strong> : null}{' '}
        {reason ? <span>{reason}</span> : null} {link}
        {done && done.length > 0 ? (
          <>
            {' '}
            <span>{doneLabel}</span>
            <ul className={styles.done}>
              {done.map((name, index) => (
                <li key={index}>{name}</li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </StatusMessage>
  )
}
