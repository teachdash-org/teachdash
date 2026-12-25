import { useTranslation } from 'react-i18next'
import type { Practice } from '../api/vocabulary'
import styles from './LearnedMarker.module.css'
import { StatusBadge } from './StatusBadge'

// How far a word is learned: a badge when it is, "n of 3" on the way there, nothing for a
// word never answered right or never practised.
export function LearnedMarker({ practice }: { practice: Practice | null }) {
  const { t } = useTranslation()
  if (practice?.learned) {
    return (
      <StatusBadge tone="success" icon="check" alignBaseline>
        {t('vocabulary.learned')}
      </StatusBadge>
    )
  }
  if (practice?.streak !== 1 && practice?.streak !== 2) return null
  return (
    <span className={styles.progress}>
      <span className={styles.hidden}>{t('vocabulary.learnedPractice')} </span>
      {t('vocabulary.learnedProgress', { n: practice.streak })}
    </span>
  )
}
