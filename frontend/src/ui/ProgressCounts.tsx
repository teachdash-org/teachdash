import { useTranslation } from 'react-i18next'
import type { ProgressCounts as Counts } from '../api/progress'
import { ClockIcon, RightIcon, TodoIcon, WrongIcon } from './icons'
import styles from './ProgressCounts.module.css'

export type ProgressWords = {
  correct: string
  wrong: string
  unchecked: string
  unanswered: string
}

// The four result counts of a lesson or a course, always in this order, zeros included. Each
// item is an icon, a word and a number: never colour alone. The page passes the words from
// i18n; numbers are formatted by the UI language. `size` is `small` for a row and `base` for
// a total; a total names its list with `labelledBy`.
export function ProgressCounts({
  counts,
  words,
  size = 'small',
  labelledBy,
}: {
  counts: Omit<Counts, 'answerable'>
  words: ProgressWords
  size?: 'small' | 'base'
  labelledBy?: string
}) {
  const { i18n } = useTranslation()
  const format = new Intl.NumberFormat(i18n.language)
  const items = [
    { key: 'correct', Icon: RightIcon, tone: styles.success },
    { key: 'wrong', Icon: WrongIcon, tone: styles.danger },
    { key: 'unchecked', Icon: ClockIcon, tone: styles.neutral },
    { key: 'unanswered', Icon: TodoIcon, tone: styles.muted },
  ] as const
  return (
    <ul
      className={`${styles.list} ${size === 'base' ? styles.base : styles.small}`}
      aria-labelledby={labelledBy}
    >
      {items.map(({ key, Icon, tone }) => (
        <li key={key} className={`${styles.item} ${tone}`}>
          <Icon size="small" />
          <span className={styles.word}>{words[key]}</span>
          {/* The space is not drawn (flex items); it separates word and number for a reader. */}{' '}
          <span className={styles.number}>{format.format(counts[key])}</span>
        </li>
      ))}
    </ul>
  )
}
