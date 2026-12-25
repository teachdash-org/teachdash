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
  onSend,
}: {
  // Absent with no question to count.
  progress?: string
  unsaved?: string
  send: string
  // Gets the pressed button: the dialog returns focus to it (Safari focuses no clicked one).
  onSend: (button: HTMLButtonElement) => void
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
        <Button onClick={(event) => onSend(event.currentTarget)}>{send}</Button>
      </div>
    </div>
  )
}
