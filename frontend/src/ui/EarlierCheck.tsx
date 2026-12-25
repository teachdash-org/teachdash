import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { PreviousReview } from '../api/previousReview'
import { formatLongDate } from './formatLongDate'
import { RightIcon, WrongIcon } from './icons'
import styles from './EarlierCheck.module.css'

const verdicts = { correct: RightIcon, wrong: WrongIcon } as const

// The teacher's check of the answer that was sent before (web-course-students R14,
// web-student-content R14 and R15): quiet plain text, never a control or an announcement.
// Shows nothing without a verdict or a comment; a date that does not parse is left out.
export function EarlierCheck({
  previous,
  audience,
}: {
  previous: PreviousReview | null
  // Who reads it: it picks the title.
  audience: 'teacher' | 'student'
}) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  if (!previous) return null
  const { result, comment: text } = previous
  const verdict = result === 'correct' || result === 'wrong' ? result : null
  const comment = text !== null && text.trim() !== '' ? text : null
  if (verdict === null && comment === null) return null
  const date = (value: string | null) =>
    formatLongDate(value, i18n.resolvedLanguage)
  const sent = date(previous.answerSubmittedAt)
  const checked = date(previous.checkedAt)
  const commented = date(previous.commentedAt)
  const Icon = verdict === null ? null : verdicts[verdict]
  return (
    <div className={styles.block} role="group" aria-labelledby={titleId}>
      <p id={titleId} className={styles.title}>
        {t(
          audience === 'student'
            ? 'earlierCheck.titleStudent'
            : 'earlierCheck.title',
        )}
      </p>
      {sent === undefined ? null : (
        <p>{t('earlierCheck.sent', { date: sent })}</p>
      )}
      {Icon ? (
        <p className={styles.verdict}>
          <Icon />
          <span>{t(`studentLesson.result.${verdict}`)}</span>
          {checked === undefined ? null : (
            <span>{t('earlierCheck.checkedOn', { date: checked })}</span>
          )}
        </p>
      ) : null}
      {comment === null ? null : (
        <>
          <p>
            {commented === undefined
              ? t('earlierCheck.comment')
              : t('earlierCheck.commentOn', { date: commented })}
          </p>
          <p className={styles.comment}>{comment}</p>
        </>
      )}
    </div>
  )
}
