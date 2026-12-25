import {
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { PreviousReview } from '../api/previousReview'
import styles from './AnswerReview.module.css'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import { CommentReview } from './CommentReview'
import { EarlierCheck } from './EarlierCheck'
import { ErrorWithRetry } from './ErrorWithRetry'
import { focusUnmoved } from './focusUnmoved'
import { answerAnchor } from './itemHeading'
import { StatusMessage } from './StatusMessage'
import { Text } from './Text'
import { useRowReview, type ReRead } from './useRowReview'

export type Verdict = 'correct' | 'wrong'

// Where focus was in the row: decides where it goes when a re-read removes that element.
type Area = 'verdict' | 'comment' | 'other'

// The teacher's review of one answered item (web-course-students R7, R8): the verdict buttons,
// the comment, the row's status line and its alerts. Focus on a control of the row that a
// re-read removes goes to "Mark correct" (a verdict control) or to "Add comment" or "Edit
// comment" (a comment control), else to the item's heading, never to <body>.
export function AnswerReview({
  itemId,
  title,
  verdictable,
  checked,
  submittedAt,
  comment,
  commentedAt,
  previous,
  onMark,
  onTakeBack,
  onSaveComment,
  onRemoveComment,
  onUnsaved,
  answers,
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
  comment: string | null
  commentedAt: string | null
  // The check of the answer sent before, shown ahead of the controls.
  previous: PreviousReview | null
  onMark: (result: Verdict) => Promise<void>
  onTakeBack: () => Promise<void>
  onSaveComment: (text: string) => Promise<void>
  onRemoveComment: () => Promise<void>
  // Whether the row holds typed text that leaving would lose.
  onUnsaved: (itemId: string, unsaved: boolean) => void
  // The answers as last read, a new value after every applied read.
  answers: unknown
  reread: () => Promise<ReRead>
  // The element the page keeps in its place in the window while the list above changes.
  onAct: (anchor: HTMLElement) => void
  expectGone: () => void
}) {
  const { t } = useTranslation()
  const review = useRowReview({
    submittedAt,
    answers,
    reread,
    expectGone,
  })
  const box = useRef<HTMLDivElement>(null)
  const markCorrect = useRef<HTMLButtonElement>(null)
  const markWrong = useRef<HTMLButtonElement>(null)
  const takeBack = useRef<HTMLButtonElement>(null)
  const addComment = useRef<HTMLButtonElement>(null)
  const editComment = useRef<HTMLButtonElement>(null)
  const removeComment = useRef<HTMLButtonElement>(null)
  const saveComment = useRef<HTMLButtonElement>(null)
  const verdictArea = useRef<HTMLDivElement>(null)
  const commentArea = useRef<HTMLDivElement>(null)
  // The element of the item that has, or last had, focus.
  const focused = useRef<{ element: Element; area: Area }>(null)
  const handled = useRef<object>(null)

  // The whole item counts, also what the type draws above these controls.
  useEffect(() => {
    const row = box.current?.closest('section') ?? box.current
    if (!row) return
    const enter = (event: Event) => {
      const element = event.target as Element
      // A dialog of the row gives focus back itself.
      if (element.closest('dialog')) return
      focused.current = {
        element,
        area: verdictArea.current?.contains(element)
          ? 'verdict'
          : commentArea.current?.contains(element)
            ? 'comment'
            : 'other',
      }
    }
    const leave = (event: Event) => {
      const target = event.target as Element
      // Forget an element the person left. A removed one loses focus too, so look after
      // the commit: it is still in the page only if it was left.
      queueMicrotask(() => {
        if (
          focused.current?.element === target &&
          target.isConnected &&
          document.activeElement !== target
        ) {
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
  // The first of these that is on the page, scrolled into view if it must be.
  const focusComment = (...buttons: RefObject<HTMLButtonElement | null>[]) => {
    const found = buttons.find((button) => button.current)
    if (found) found.current?.focus()
    else focusHeading()
  }

  // Focus on an element that the last commit removed, if the person did not move it.
  const keepFocus = (only?: Area) => {
    const last = focused.current
    if (!last || last.element.isConnected) return
    if (only && last.area !== only) return
    focused.current = null
    const active = document.activeElement
    if (active && active !== document.body) return
    if (last.area === 'verdict') focusButton(markCorrect)
    else if (last.area === 'comment') focusComment(editComment, addComment)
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
        } else if (wanted.control === 'save') {
          focusComment(editComment, saveComment, addComment)
        } else if (wanted.control === 'remove') {
          focusComment(addComment, removeComment)
        } else focusHeading()
      }
    }
    keepFocus()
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
  const alerts = (
    <>
      {review.newAnswer ? (
        <StatusMessage tone="danger">
          {t('lessonResults.review.answerChanged')}
        </StatusMessage>
      ) : null}
      {problem?.kind === 'error' ? (
        <StatusMessage tone="danger">{t('errors.generic')}</StatusMessage>
      ) : null}
      {problem?.kind === 'reload' ? (
        <div className={styles.retry}>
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
        </div>
      ) : null}
    </>
  )
  // A failure and the status line show below the block whose control acted. The status
  // region stays where it is in the DOM, so that it is announced: CSS moves it.
  const belowComment = review.last === 'save' || review.last === 'remove'
  return (
    <div
      ref={box}
      className={
        belowComment ? `${styles.review} ${styles.after}` : styles.review
      }
    >
      <EarlierCheck previous={previous} audience="teacher" />
      {verdictable ? (
        <div ref={verdictArea}>
          <ButtonRow flush>
            <Button
              ref={markCorrect}
              variant="secondary"
              ariaLabel={t('lessonResults.review.markCorrectFor', { title })}
              ariaDisabled={review.pending}
              onMouseDown={holdFocus}
              onClick={(event) =>
                act(event, 'correct', () => onMark('correct'))
              }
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
        </div>
      ) : null}
      <Text live noMargin>
        {review.writing
          ? t('lessonResults.review.saving')
          : review.saved && !review.newAnswer
            ? t('lessonResults.review.saved')
            : null}
      </Text>
      {belowComment ? null : alerts}
      <div ref={commentArea} className={styles.commentArea}>
        <CommentReview
          itemId={itemId}
          title={title}
          comment={comment}
          commentedAt={commentedAt}
          submittedAt={submittedAt}
          review={review}
          addRef={addComment}
          editRef={editComment}
          removeRef={removeComment}
          saveRef={saveComment}
          onSave={onSaveComment}
          onRemove={onRemoveComment}
          // The buttons of the comment may go away: the block's place is kept.
          onAct={() => {
            if (box.current) onAct(box.current)
          }}
          onUnsaved={onUnsaved}
          // The editor closes without a render of this component.
          onCommit={() => keepFocus('comment')}
        />
      </div>
      {belowComment ? alerts : null}
    </div>
  )
}
