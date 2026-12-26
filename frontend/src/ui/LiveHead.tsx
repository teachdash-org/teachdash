import type { ReactNode, Ref } from 'react'
import { FrameBanner } from './AppFrame'
import styles from './LiveHead.module.css'
import { LiveStatus } from './LiveStatus'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'

// The head of the teacher's live page, under the h1. It is rendered in every state, so that
// its status regions are in the page before their text changes.
export function LiveHead({
  error,
  notice,
  announcement,
  answerAnnouncement,
  started,
  connected,
  action,
  ref,
}: {
  // An error that replaces the page's content.
  error?: string
  // The visible neutral notice; null or '' for none.
  notice: string | null
  // Announced only, never seen; '' for none.
  announcement: string
  // A second region, apart from the one above; no region when not given.
  answerAnnouncement?: string
  started?: string
  // null while it is not known yet: its line is kept empty.
  connected?: string | null
  // Shown under the lines.
  action?: ReactNode
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div ref={ref} className={styles.head}>
      <FrameBanner />
      {error === undefined ? null : (
        <StatusMessage tone="danger">{error}</StatusMessage>
      )}
      <StatusMessage tone="neutral">{notice}</StatusMessage>
      <LiveStatus message={announcement} />
      {answerAnnouncement === undefined ? null : (
        <LiveStatus message={answerAnnouncement} />
      )}
      {started === undefined ? null : (
        <div className={styles.body}>
          <div className={styles.lines}>
            <Text noMargin>{started}</Text>
            {connected === undefined ? null : connected === null ? (
              <div className={styles.pending} aria-hidden="true" />
            ) : (
              <Text noMargin>{connected}</Text>
            )}
          </div>
          {action ? <div className={styles.action}>{action}</div> : null}
        </div>
      )}
    </div>
  )
}
