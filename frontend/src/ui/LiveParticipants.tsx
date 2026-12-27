import { useId, useLayoutEffect, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { AnswersLoadError } from './AnswersLoadError'
import { AnswerSummary, type RowAnswers } from './AnswerSummary'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { FocusWatch } from './FocusWatch'
import styles from './LiveParticipants.module.css'
import { StateList } from './StateList'
import { StatusBadge } from './StatusBadge'
import { Text } from './Text'

type RowButtons = {
  open: HTMLButtonElement | null
  retry: HTMLButtonElement | null
}

// A row's third block: the counts of the student's answers and the way to them, or what stands
// for those while they are read or after a failed read.
function RowAnswersBlock({
  name,
  answers,
  buttons,
  onOpen,
  onRetry,
  onLeaveFocused,
}: {
  name: string
  answers: RowAnswers
  // Where the row's buttons stand, for the list's focus moves.
  buttons: () => RowButtons
  onOpen: () => void
  onRetry: () => void
  onLeaveFocused: () => void
}) {
  const { t } = useTranslation()
  if (answers.status === 'failed') {
    return (
      <FocusWatch
        key="failed"
        className={styles.failed}
        onLeaveFocused={onLeaveFocused}
      >
        <AnswersLoadError
          compact
          name={name}
          retrying={answers.retrying}
          retryRef={(element) => {
            buttons().retry = element
          }}
          onRetry={onRetry}
        />
      </FocusWatch>
    )
  }
  return (
    <FocusWatch
      key="answers"
      className={styles.answers}
      onLeaveFocused={onLeaveFocused}
    >
      <AnswerSummary answers={answers} />
      <ButtonRow flush startEdge>
        <Button
          ref={(element) => {
            buttons().open = element
          }}
          variant="muted"
          ariaLabel={t('live.answers.openFor', { name })}
          onClick={onOpen}
        >
          {t('live.answers.open')}
        </Button>
      </ButtonRow>
    </FocusWatch>
  )
}

// The participants of a live lesson. The section is the named tab stop and, beside the text,
// what scrolls, so the arrow keys scroll it.
export function LiveParticipants({
  participants,
  returnTo,
  returnOnlyIf,
  onAdd,
  onOpen,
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
  // The student whose row takes focus as the list comes back from their answers.
  returnTo?: string
  // Read as the list comes back: false keeps the focus where it is.
  returnOnlyIf?: RefObject<boolean>
  // "Add students"; the pressed button.
  onAdd: (button: HTMLButtonElement) => void
  onOpen: (studentId: string, name: string) => void
  onRetry: (studentId: string) => void
}) {
  const { t } = useTranslation()
  const heading = useId()
  const title = t('courseStudents.title')
  const headingRef = useRef<HTMLHeadingElement>(null)
  const rows = useRef(new Map<string, RowButtons>())
  const buttonsOf = (studentId: string) => {
    let buttons = rows.current.get(studentId)
    if (!buttons) {
      buttons = { open: null, retry: null }
      rows.current.set(studentId, buttons)
    }
    return buttons
  }
  // The row whose control is to take focus: the focused one has gone, by any change. With no
  // control left there, the list's heading takes it.
  const wanted = useRef(returnTo)
  const onlyIf = useRef(returnOnlyIf)
  useLayoutEffect(() => {
    if (onlyIf.current?.current === false) wanted.current = undefined
    onlyIf.current = undefined
    const studentId = wanted.current
    if (studentId === undefined) return
    wanted.current = undefined
    const buttons = rows.current.get(studentId)
    ;(buttons?.retry ?? buttons?.open ?? headingRef.current)?.focus()
  })

  return (
    <section className={styles.panel} tabIndex={0} aria-labelledby={heading}>
      <h2
        ref={headingRef}
        id={heading}
        tabIndex={-1}
        className={styles.heading}
      >
        {title}
      </h2>
      <div className={styles.add}>
        <ButtonRow flush startEdge>
          <Button
            variant="quiet"
            icon="plus"
            onClick={(event) => onAdd(event.currentTarget)}
          >
            {t('live.add.action')}
          </Button>
        </ButtonRow>
      </div>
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
                  buttons={() => buttonsOf(studentId)}
                  onOpen={() => onOpen(studentId, name)}
                  onRetry={() => onRetry(studentId)}
                  onLeaveFocused={() => {
                    wanted.current = studentId
                  }}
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
