import type { MouseEvent, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { StatusMessage } from '../ui/StatusMessage'
import { TextLink } from '../ui/TextLink'
import type { ExtractionFailure } from './extractionFailure'

const RETRYABLE: readonly ExtractionFailure['code'][] = [
  'EXTRACTION_INVALID',
  'LLM_UNAVAILABLE',
  'RATE_LIMITED',
  'LLM_TIMEOUT',
  'generic',
  'network',
  'notReady',
]

// The alert of a failed request for a draft, with its way on. A refused region has no alert.
export function ImportRegionFailure({
  failure,
  onRetry,
  list,
  onList,
  ref,
}: {
  failure: Exclude<ExtractionFailure, { code: 'region' }>
  onRetry: () => void
  list: string
  onList: (event: MouseEvent<HTMLAnchorElement>) => void
  ref: Ref<HTMLDivElement>
}) {
  const { t } = useTranslation()
  const message =
    failure.code === 'courseGone'
      ? t('coursePicker.gone', { course: failure.course })
      : t(`imports.region.errors.${failure.code}`)

  return (
    // Takes focus after the failure.
    <div ref={ref} tabIndex={-1}>
      {RETRYABLE.includes(failure.code) ? (
        <ErrorWithRetry
          message={message}
          retryVariant="secondary"
          onRetry={onRetry}
        />
      ) : (
        <StatusMessage tone="danger">
          {message}
          {failure.code === 'PAGE_UNREADABLE' ? (
            <>
              {' '}
              <TextLink to={list} onClick={onList}>
                {t('imports.backToList')}
              </TextLink>
            </>
          ) : null}
        </StatusMessage>
      )}
    </div>
  )
}
