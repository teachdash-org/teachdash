import { useId } from 'react'
import type { ProgressCounts as Counts } from '../api/progress'
import { ProgressCounts, type ProgressWords } from './ProgressCounts'
import styles from './ProgressTotal.module.css'

// The total of a course: a plain line, the label and then the four counts at base size. The
// list of counts is named by the label.
export function ProgressTotal({
  label,
  counts,
  words,
}: {
  label: string
  counts: Omit<Counts, 'answerable'>
  words: ProgressWords
}) {
  const id = useId()
  return (
    <div className={styles.total}>
      <p id={id} className={styles.label}>
        {label}
      </p>
      <ProgressCounts
        counts={counts}
        words={words}
        size="base"
        labelledBy={id}
      />
    </div>
  )
}
