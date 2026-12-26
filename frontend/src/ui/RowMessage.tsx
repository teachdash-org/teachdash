import type { ReactNode } from 'react'
import styles from './RowMessage.module.css'

// A message in a row's follow row: no wider than the link box and the notice below it.
export function RowMessage({ children }: { children: ReactNode }) {
  return <div className={styles.message}>{children}</div>
}
