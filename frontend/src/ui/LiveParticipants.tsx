import { useId, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { RowAnswers } from '../pages/liveAnswerCounts'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { ErrorWithRetry } from './ErrorWithRetry'
import styles from './LiveParticipants.module.css'
import { ProgressCounts } from './ProgressCounts'
import { StateList } from './StateList'
import { StatusBadge } from './StatusBadge'
import { Text } from './Text'

// The failed read in place of a row's counts. It says when it leaves with the focus inside:
// its cleanup runs while the button is still in the page.
function RowError({
  name,
  retrying,
  onRetry,
  onLeaveFocused,
}: {
  name: string
  retrying: boolean
  onRetry: () => void
  onLeaveFocused: () => void
}) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const leave = useRef(onLeaveFocused)
  useLayoutEffect(() => {
    leave.current = onLeaveFocused
  })
  useLayoutEffect(() => {
    const element = box.current
    return () => {
      if (element?.contains(document.activeElement)) leave.current()
    }
  }, [])
  return (
    <div ref={box}>
      <ErrorWithRetry
        compact
        message={t('live.answers.loadFailed')}
        retryVariant="secondary"
        retryName={t('lessonResults.review.tryAgainFor', { title: name })}
        busy={retrying}
        onRetry={onRetry}
      />
    </div>
  )
}

// A row's third block: the counts of the student's answers and the way to them, or what stands
// for those while they are read or after a failed read.
function RowAnswersBlock({
  name,
  answers,
  onRetry,
}: {
  name: string
  answers: RowAnswers
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const open = useRef<HTMLButtonElement>(null)
  // The focused "Try again" has gone: its place is taken by "Answers".
  const refocus = useRef(false)
  useLayoutEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    open.current?.focus()
  })

  if (answers.status === 'failed') {
    return (
      <RowError
        name={name}
        retrying={answers.retrying}
        onRetry={onRetry}
        onLeaveFocused={() => {
          refocus.current = true
        }}
      />
    )
  }
  return (
    <div className={styles.answers}>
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
      <ButtonRow flush startEdge>
        <Button
          ref={open}
          variant="muted"
          ariaLabel={t('live.answers.openFor', { name })}
        >
          {t('live.answers.open')}
        </Button>
      </ButtonRow>
    </div>
  )
}

// The participants of a live lesson. The section is the named tab stop and, beside the text,
// what scrolls, so the arrow keys scroll it.
export function LiveParticipants({
  participants,
  onRetry,
}: {
  participants: {
    studentId: string
    name: string
    // null until the stream has said.
    connected: boolean | null
    // Absent where there is nothing to count.
    answers?: RowAnswers
  }[]
  onRetry: (studentId: string) => void
}) {
  const { t } = useTranslation()
  const heading = useId()
  const title = t('courseStudents.title')

  return (
    <section className={styles.panel} tabIndex={0} aria-labelledby={heading}>
      <h2 id={heading} className={styles.heading}>
        {title}
      </h2>
      {participants.length === 0 ? (
        <Text noMargin>{t('live.noStudents')}</Text>
      ) : (
        <StateList
          label={title}
          ownScroll={false}
          items={participants.map(
            ({ studentId, name, connected, answers }) => ({
              key: studentId,
              name,
              detail: answers && (
                <RowAnswersBlock
                  name={name}
                  answers={answers}
                  onRetry={() => onRetry(studentId)}
                />
              ),
              state: (
                <span className={styles.mark}>
                  {/* The room of the widest badge, with no text in the page. */}
                  <span className={styles.room} aria-hidden="true">
                    <StatusBadge tone="neutral" icon="clock">
                      <span data-room={t('live.notConnected')} />
                    </StatusBadge>
                  </span>
                  {connected === null ? null : (
                    <StatusBadge
                      tone={connected ? 'success' : 'neutral'}
                      icon={connected ? 'right' : 'clock'}
                    >
                      {t(connected ? 'live.connected' : 'live.notConnected')}
                    </StatusBadge>
                  )}
                </span>
              ),
            }),
          )}
        />
      )}
    </section>
  )
}
