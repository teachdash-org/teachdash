import {
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { ReRead } from '../pages/useStudentResults'
import styles from './AnswerReview.module.css'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { ErrorWithRetry } from './ErrorWithRetry'
import { focusUnmoved } from './focusUnmoved'
import { answerAnchor } from './itemHeading'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'
import { useRowReview } from './useRowReview'

export type Verdict = 'correct' | 'wrong'

// The teacher's review of one answered item (web-course-students R7): the verdict buttons,
// the row's status line and its alerts. Focus on a control of the row that a re-read removes
// goes to "Mark correct", else to the item's heading, never to <body>.
export function AnswerReview({
  itemId,
  title,
  verdictable,
  checked,
  submittedAt,
  onMark,
  onTakeBack,
  reread,
  onAct,
  expectGone,
}: {
  itemId: string
  // The item heading, which the buttons' accessible names carry.
  title: string
  // The answer waits for a check or was checked by the teacher.
  verdictable: boolean
  // It has a verdict of the teacher.
  checked: boolean
  submittedAt: string
  onMark: (result: Verdict) => Promise<void>
  onTakeBack: () => Promise<void>
  reread: () => Promise<ReRead>
  // The element the page keeps in its place in the window while the list above changes.
  onAct: (anchor: HTMLElement) => void
  expectGone: (expected: boolean) => void
}) {
  const { t } = useTranslation()
  const review = useRowReview({ submittedAt, reread, expectGone })
  const box = useRef<HTMLDivElement>(null)
  const markCorrect = useRef<HTMLButtonElement>(null)
  const markWrong = useRef<HTMLButtonElement>(null)
  const takeBack = useRef<HTMLButtonElement>(null)
  // The element of the item that has, or last had, focus.
  const focused = useRef<Element>(null)
  const handled = useRef<object>(null)

  // The whole item counts, also what the type draws above these controls.
  useEffect(() => {
    const row = box.current?.closest('section') ?? box.current
    if (!row) return
    const enter = (event: Event) => {
      focused.current = event.target as Element
    }
    const leave = (event: Event) => {
      const target = event.target as Element
      // Forget an element the person left. A removed one loses focus too, so look after
      // the commit: it is still in the page only if it was left.
      queueMicrotask(() => {
        if (target.isConnected && document.activeElement !== target) {
          focused.current = null
        }
      })
    }
    row.addEventListener('focusin', enter)
    row.addEventListener('focusout', leave)
    return () => {
      row.removeEventListener('focusin', enter)
      row.removeEventListener('focusout', leave)
    }
  }, [])

  const focusHeading = () =>
    document.getElementById(answerAnchor(itemId))?.focus()
  const focusButton = (button: RefObject<HTMLButtonElement | null>) => {
    if (button.current) button.current.focus({ preventScroll: true })
    else focusHeading()
  }

  useLayoutEffect(() => {
    const wanted = review.focusRequest
    if (wanted && handled.current !== wanted) {
      handled.current = wanted
      if (focusUnmoved(null)) {
        if (wanted.control === 'correct') focusButton(markCorrect)
        else if (wanted.control === 'wrong') focusButton(markWrong)
        else if (wanted.control === 'takeBack') {
          focusButton(takeBack.current ? takeBack : markCorrect)
        } else focusHeading()
      }
    }
    const last = focused.current
    if (!last || last.isConnected) return
    focused.current = null
    const active = document.activeElement
    if (!active || active === document.body) focusButton(markCorrect)
  })

  // Safari focuses no pressed button: take focus, and keep it on a pending one.
  const holdFocus = (event: MouseEvent<HTMLButtonElement>) => {
    if (review.pending) event.preventDefault()
  }
  const act = (
    event: MouseEvent<HTMLButtonElement>,
    control: string,
    send: () => Promise<void>,
  ) => {
    if (review.pending) return
    const active = document.activeElement
    if (!active || active.contains(event.currentTarget)) {
      event.currentTarget.focus({ preventScroll: true })
    }
    // "Take back verdict" goes away: "Mark correct" is what stays.
    onAct(
      control === 'takeBack' && markCorrect.current
        ? markCorrect.current
        : event.currentTarget,
    )
    void review.run(control, send)
  }

  const { problem } = review
  return (
    <div ref={box} className={styles.review}>
      {verdictable ? (
        <ButtonRow flush>
          <Button
            ref={markCorrect}
            variant="secondary"
            ariaLabel={t('lessonResults.review.markCorrectFor', { title })}
            ariaDisabled={review.pending}
            onMouseDown={holdFocus}
            onClick={(event) => act(event, 'correct', () => onMark('correct'))}
          >
            {t('lessonResults.review.markCorrect')}
          </Button>
          <Button
            ref={markWrong}
            variant="secondary"
            ariaLabel={t('lessonResults.review.markWrongFor', { title })}
            ariaDisabled={review.pending}
            onMouseDown={holdFocus}
            onClick={(event) => act(event, 'wrong', () => onMark('wrong'))}
          >
            {t('lessonResults.review.markWrong')}
          </Button>
          {checked ? (
            <Button
              ref={takeBack}
              variant="muted"
              ariaLabel={t('lessonResults.review.takeBackFor', { title })}
              ariaDisabled={review.pending}
              onMouseDown={holdFocus}
              onClick={(event) => act(event, 'takeBack', onTakeBack)}
            >
              {t('lessonResults.review.takeBack')}
            </Button>
          ) : null}
        </ButtonRow>
      ) : null}
      <Text live noMargin>
        {review.writing
          ? t('lessonResults.review.saving')
          : review.saved && !review.newAnswer
            ? t('lessonResults.review.saved')
            : null}
      </Text>
      {review.newAnswer ? (
        <StatusMessage tone="danger">
          {t('lessonResults.review.answerChanged')}
        </StatusMessage>
      ) : null}
      {problem?.kind === 'error' ? (
        <StatusMessage tone="danger">{t('errors.generic')}</StatusMessage>
      ) : null}
      {problem?.kind === 'reload' ? (
        <ErrorWithRetry
          message={t(
            problem.after === 'saved'
              ? 'lessonResults.review.reloadFailed'
              : 'lessonResults.review.answersReloadFailed',
          )}
          retryVariant="secondary"
          retryName={t('lessonResults.review.tryAgainFor', { title })}
          busy={review.pending}
          onRetry={() => {
            const stays =
              markCorrect.current ??
              document.getElementById(answerAnchor(itemId))
            if (stays) onAct(stays)
            void review.retry()
          }}
        />
      ) : null}
    </div>
  )
}
