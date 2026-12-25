import type { ReactNode } from 'react'
import styles from './HomeworkHead.module.css'

// The head of a homework page, under the h1: student (on the teacher's page), course, due line
// and status, then the teacher's overall comment and the instruction.
export function HomeworkHead({
  student,
  course,
  due,
  overdue,
  status,
  line,
  comment,
  instruction,
  instructionLang,
}: {
  student?: string
  course?: string
  due?: string
  overdue?: boolean
  status: ReactNode
  // Why the page takes no answers, or what the status means to the teacher.
  line?: ReactNode
  comment?: ReactNode
  instruction: string | null
  instructionLang?: string
}) {
  const dot = (
    <span aria-hidden="true" className={styles.dot}>
      ·
    </span>
  )
  return (
    <div className={styles.head}>
      <p className={styles.meta}>
        {student === undefined ? null : <span>{student}</span>}
        {course === undefined ? null : (
          <span>
            {student === undefined ? null : dot}
            {course}
          </span>
        )}
        {due === undefined ? null : (
          <span className={overdue ? styles.overdue : undefined}>
            {student === undefined && course === undefined ? null : dot}
            {due}
          </span>
        )}
        {status}
      </p>
      {line}
      {comment}
      {instruction === null || instruction === '' ? null : (
        <p className={styles.instruction} lang={instructionLang}>
          {instruction}
        </p>
      )}
    </div>
  )
}
