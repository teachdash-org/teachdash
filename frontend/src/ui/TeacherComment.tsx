import { useTranslation } from 'react-i18next'
import { formatLongDate } from './formatLongDate'
import styles from './TeacherComment.module.css'

// The teacher's comment on an answer, plain text in a quiet box (web-student-content R6).
// Shows nothing for a missing, blank or non-string comment; a date that does not parse
// is left out of the label.
export function TeacherComment({
  comment,
  commentedAt,
}: {
  comment: unknown
  commentedAt?: unknown
}) {
  const { t, i18n } = useTranslation()
  if (typeof comment !== 'string' || comment.trim() === '') return null
  const date = formatLongDate(commentedAt, i18n.resolvedLanguage)
  return (
    <div className={styles.box}>
      <p className={styles.label}>
        {date === undefined
          ? t('studentLesson.review.comment')
          : t('studentLesson.review.commentOn', { date })}
      </p>
      <p className={styles.text}>{comment}</p>
    </div>
  )
}
