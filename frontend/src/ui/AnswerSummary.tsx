import { useTranslation } from 'react-i18next'
import type { RowAnswers } from '../pages/liveAnswerCounts'
import styles from './AnswerSummary.module.css'
import { ProgressCounts } from './ProgressCounts'

// The two summary lines of one student's answers, on their row and above their answers.
export function AnswerSummary({
  answers,
}: {
  answers: Extract<RowAnswers, { status: 'loading' | 'ready' }>
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.counts}>
      {answers.status === 'loading' ? (
        <span>{t('ui.loading')}</span>
      ) : (
        <>
          <span>
            {t('live.answers.answered', {
              answered: answers.answered,
              count: answers.answerable,
            })}
          </span>
          <ProgressCounts
            counts={{
              ...answers,
              // Not listed; the type of the counts asks for it.
              unanswered: answers.answerable - answers.answered,
            }}
            show={['correct', 'wrong', 'unchecked']}
            words={{
              correct: t('live.answers.correct'),
              wrong: t('live.answers.wrong'),
              unchecked: t('live.answers.toCheck'),
            }}
          />
        </>
      )}
    </div>
  )
}
