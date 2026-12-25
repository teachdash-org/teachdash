import type { ReactNode } from 'react'
import styles from './VocabularyGroupHeading.module.css'

// One run of entries of a lesson: its heading (with the course under it, to tell lessons of
// the same title apart) and the table below. Titles carry no `lang`: the API gives none.
export function VocabularyGroup({
  title,
  course,
  children,
}: {
  title: string
  course?: string
  children: ReactNode
}) {
  return (
    <section className={styles.group}>
      <div className={styles.head}>
        <h2 className={styles.title}>{title}</h2>
        {course !== undefined ? (
          <p className={styles.course}>{course}</p>
        ) : null}
      </div>
      {children}
    </section>
  )
}
