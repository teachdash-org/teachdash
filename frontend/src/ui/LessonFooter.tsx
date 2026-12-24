import type { ReactNode } from 'react'
import { ButtonRow } from './ButtonRow'
import styles from './LessonFooter.module.css'

// The foot of a lesson page, after its last part: quiet word buttons that start on the
// content edge, a section apart from the parts above.
export function LessonFooter({ children }: { children: ReactNode }) {
  return (
    <footer className={styles.footer}>
      <ButtonRow flush startEdge>
        {children}
      </ButtonRow>
    </footer>
  )
}
