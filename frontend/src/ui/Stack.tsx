import type { ReactNode } from 'react'
import styles from './Stack.module.css'

// Blocks under each other, a block's gap apart: details, a button and the box it brings.
export function Stack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>
}
