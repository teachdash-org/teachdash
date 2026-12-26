import type { ReactNode } from 'react'
import styles from './DraftNotice.module.css'

// What stands under the head of a draft's editor, as wide as its column.
export function DraftNotice({ children }: { children: ReactNode }) {
  return <div className={styles.notice}>{children}</div>
}
