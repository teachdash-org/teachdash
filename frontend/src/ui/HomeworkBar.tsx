import { useRef } from 'react'
import { Button } from './Button'
import styles from './HomeworkBar.module.css'
import { useReservedBottomBar } from './useReservedBottomBar'

// The bar of a homework that can be sent, sticky at the bottom of its text: the counts and
// the send button.
export function HomeworkBar({
  progress,
  unsaved,
  send,
}: {
  // Absent with no question to count.
  progress?: string
  unsaved?: string
  send: string
}) {
  const bar = useRef<HTMLDivElement>(null)
  useReservedBottomBar(bar)

  return (
    <div ref={bar} className={styles.bar}>
      <p className={styles.counts}>
        {progress === undefined ? null : <span>{progress}</span>}
        {unsaved === undefined ? null : <span>{unsaved}</span>}
      </p>
      <div className={styles.send}>
        <Button>{send}</Button>
      </div>
    </div>
  )
}
