import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorWithRetry } from './ErrorWithRetry'

// The failed read of one student's answers, on their row and above their answers.
export function AnswersLoadError({
  name,
  retrying,
  onRetry,
  retryRef,
  compact,
}: {
  name: string
  retrying: boolean
  onRetry: () => void
  retryRef?: Ref<HTMLButtonElement>
  compact?: boolean
}) {
  const { t } = useTranslation()
  return (
    <ErrorWithRetry
      compact={compact}
      message={t('live.answers.loadFailed')}
      retryVariant="secondary"
      retryName={t('lessonResults.review.tryAgainFor', { title: name })}
      retryRef={retryRef}
      busy={retrying}
      onRetry={onRetry}
    />
  )
}
