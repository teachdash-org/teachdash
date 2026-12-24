import { useTranslation } from 'react-i18next'
import { ClockIcon, RightIcon, WrongIcon } from './icons'
import { formatLongDate } from './formatLongDate'
import styles from './ResultLine.module.css'

const results = {
  correct: { Icon: RightIcon, tone: 'success' },
  wrong: { Icon: WrongIcon, tone: 'danger' },
  unchecked: { Icon: ClockIcon, tone: 'neutral' },
} as const

// The result of an answer: an icon and a word, never colour alone. An unknown result shows
// nothing (web-student-content R5-S8). A correct or wrong result the teacher checked
// (`checkedAt` a non-empty string) gets a muted line under the word (R6-S1).
export function ResultLine({
  result,
  checkedAt,
}: {
  result: string
  checkedAt?: unknown
}) {
  const { t, i18n } = useTranslation()
  if (!Object.hasOwn(results, result)) return null
  const { Icon, tone } = results[result as keyof typeof results]
  const word = (
    <p className={`${styles.line} ${styles[tone]}`}>
      <Icon />
      <span>{t(`studentLesson.result.${result}`)}</span>
    </p>
  )
  const checked =
    (result === 'correct' || result === 'wrong') &&
    typeof checkedAt === 'string' &&
    checkedAt !== ''
  if (!checked) return word
  const date = formatLongDate(checkedAt, i18n.resolvedLanguage)
  return (
    <div className={styles.group}>
      {word}
      <p className={styles.verdict}>
        {date === undefined
          ? t('studentLesson.review.checked')
          : t('studentLesson.review.checkedOn', { date })}
      </p>
    </div>
  )
}
