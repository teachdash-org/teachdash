import type { ReactNode } from 'react'
import styles from './HomeworkLayout.module.css'
import { MAIN_ID } from './Page'

// The `main` of the student's homework page: the head, the text and the panel, in this DOM
// order at every width. A container query puts the panel beside the two from 59rem; one tree
// serves both, so no item is remounted by a resize (a recording survives it).
export function HomeworkLayout({
  head,
  children,
  panel,
}: {
  head: ReactNode
  children: ReactNode
  panel?: ReactNode
}) {
  return (
    <main id={MAIN_ID} tabIndex={-1} className={styles.main}>
      <div className={styles.head}>{head}</div>
      <div className={styles.text}>{children}</div>
      {panel ? <aside className={styles.panel}>{panel}</aside> : null}
    </main>
  )
}
