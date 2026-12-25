import type { ReactNode } from 'react'
import { icons } from './icons'
import styles from './Question.module.css'

// One numbered question of a homework. The h2 shows the number alone and reads as
// "Question 3"; it takes focus when the question is gone to.
export function Question({
  itemId,
  number,
  label,
  badge,
  children,
}: {
  // Found again after a read by what holds the focus.
  itemId: string
  number: number
  label: string
  // How the question stands after a return, above what the item shows.
  badge?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={styles.question} data-question={itemId}>
      <h2 id={`question-${number}`} tabIndex={-1} className={styles.number}>
        <span aria-hidden="true">{number}</span>
        <span className={styles.hidden}>{label}</span>
      </h2>
      <div className={styles.content}>
        {badge ? <div className={styles.badge}>{badge}</div> : null}
        {children}
      </div>
    </div>
  )
}

// What a question of a closed lesson shows: the lesson's name and why there is no form.
export function ClosedQuestion({
  lesson,
  state,
}: {
  lesson: string
  state: string
}) {
  const Lock = icons.lock
  return (
    <div className={styles.closed}>
      <p>{lesson}</p>
      <p className={styles.state}>
        <Lock size="small" />
        {state}
      </p>
    </div>
  )
}
