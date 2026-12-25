import type { ReactNode } from 'react'
import styles from './PracticeResults.module.css'

// Words of a summary list: each with its translation beside it, muted, both wrapping.
export function WordList({
  words,
  wordLang,
  translationLang,
}: {
  words: { key: string; word: string; translation: string }[]
  wordLang: string
  translationLang: string
}) {
  return (
    <ul className={styles.list}>
      {words.map(({ key, word, translation }) => (
        <li key={key} className={styles.item}>
          <span className={styles.text} lang={wordLang}>
            {word}
          </span>{' '}
          <span
            className={`${styles.text} ${styles.translation}`}
            lang={translationLang}
          >
            {translation}
          </span>
        </li>
      ))}
    </ul>
  )
}

// The buttons of a summary: stacked on phones, side by side from 64rem.
export function SummaryActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>
}
