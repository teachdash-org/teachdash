import type { ReactNode } from 'react'
import styles from './LessonItem.module.css'
import { Translatable } from './Translatable'

// One item of a lesson part: its title as an h3 when it has one, then what the item shows.
export function LessonItem({
  title,
  children,
}: {
  title: string | null
  children: ReactNode
}) {
  return (
    <div className={styles.item}>
      {title === null ? null : (
        <Translatable>
          <h3 className={styles.title}>{title}</h3>
        </Translatable>
      )}
      {children}
    </div>
  )
}
