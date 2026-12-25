import type { ReactNode } from 'react'
import styles from './HomeworkHead.module.css'

// The head of the student's homework page, under the h1: course, due line and status, then
// the teacher's overall comment and the instruction.
export function HomeworkHead({
  course,
  due,
  overdue,
  status,
  line,
  comment,
  instruction,
}: {
  course: string
  due?: string
  overdue?: boolean
  status: ReactNode
  // Why the page takes no answers.
  line?: ReactNode
  comment?: ReactNode
  instruction: string | null
}) {
  return (
    <div className={styles.head}>
      <p className={styles.meta}>
        <span>{course}</span>
        {due === undefined ? null : (
          <span className={overdue ? styles.overdue : undefined}>
            <span aria-hidden="true" className={styles.dot}>
              ·
            </span>
            {due}
          </span>
        )}
        {status}
      </p>
      {line}
      {comment}
      {instruction === null || instruction === '' ? null : (
        <p className={styles.instruction}>{instruction}</p>
      )}
    </div>
  )
}
