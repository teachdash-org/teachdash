import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import {
  setHomeworkItemState,
  type HomeworkReview,
  type HomeworkReviewItem,
} from '../api/homework'
import {
  removeComment,
  saveComment,
  setVerdict,
  takeBackVerdict,
} from '../api/studentResults'
import { useAuth } from '../auth/AuthProvider'
import { formatCalendarDate, isBeforeToday } from '../calendarDate'
import { AnswerResultItem } from '../ui/AnswerResultItem'
import { AnswerReview } from '../ui/AnswerReview'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ClosingBlock } from '../ui/ClosingBlock'
import { ClosingDialog } from '../ui/ClosingDialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { formatLongDate } from '../ui/formatLongDate'
import { HomeworkHead } from '../ui/HomeworkHead'
import { answerAnchor, itemHeading } from '../ui/itemHeading'
import { ItemStateControl } from '../ui/ItemStateControl'
import { Page, PageIntro } from '../ui/Page'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { TeacherComment } from '../ui/TeacherComment'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { STATUS } from './homeworkStatus'
import { ownLinkState } from './linkState'
import { useClosing, type ClosingMessage } from './useClosing'
import { useDraftLeaveGuard, useUnsavedDrafts } from './useDraftGuard'
import { useHomeworkReview } from './useHomeworkReview'
import { useRowFlags } from './useRowFlags'

// The badge of each item state (web-homework R8), in every status but `new`.
const ITEM_STATE = {
  todo: { icon: 'todo', tone: 'neutral' },
  done: { icon: 'right', tone: 'success' },
  redo: { icon: 'todo', tone: 'neutral' },
} as const

type Message = 'answerGone' | 'itemGone' | ClosingMessage

export function TeacherHomeworkReviewPage() {
  const { courseId = '', studentId = '', homeworkId = '' } = useParams()
  // Another homework is another page: nothing of the old one is kept.
  return (
    <Review
      key={`${courseId}/${studentId}/${homeworkId}`}
      courseId={courseId}
      studentId={studentId}
      homeworkId={homeworkId}
    />
  )
}

function Review({
  courseId,
  studentId,
  homeworkId,
}: {
  courseId: string
  studentId: string
  homeworkId: string
}) {
  const { t, i18n } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  // Read once: a pasted address has no name and the page looks none up.
  const [studentName] = useState(() => {
    const passed = ownLinkState(location.state, userId).studentName
    return typeof passed === 'string' && passed !== '' ? passed : undefined
  })
  const { drafts, unsaved, onUnsaved } = useUnsavedDrafts()
  // The item states that are written or not read back: a return or completion waits for them.
  const stateWrites = useRowFlags()
  // The items shown, those of them with an answer, and those whose write found none.
  const listed = useRef<string[]>([])
  const answered = useRef<string[]>([])
  const awaited = useRef(new Set<string>())
  // The items whose state write was answered "not found", until a read is applied.
  const gone = useRef(new Set<string>())
  // What the last read took away, looked at once the page shows it: whether the focused
  // element went with it is known only then.
  const removed = useRef<{ focused: Element | null; expected: boolean }[]>([])
  // The page shows one message at a time. It is inserted again for each new one, so that it
  // is announced again.
  const [message, setMessage] = useState<{ kind: Message; seq: number }>()
  const seq = useRef(0)
  const say = useCallback((kind?: Message) => {
    setMessage(kind && { kind, seq: ++seq.current })
  }, [])
  const title = useRef<HTMLHeadingElement>(null)
  const toHeading = useCallback(() => {
    title.current?.focus()
    // WebKit may leave the window where it was after that focus: bring the heading into view.
    title.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
  }, [])
  const closing = useClosing({
    courseId,
    studentId,
    homeworkId,
    say,
    toHeading,
  })
  const { applied } = closing

  const beforeApply = useCallback(
    (next: HomeworkReview) => {
      const { retry, stands } = applied(next)
      if (retry) removed.current.push({ focused: retry, expected: false })
      const focusedIn = (itemId: string) => {
        const row = document
          .getElementById(answerAnchor(itemId))
          ?.closest('section')
        return row?.contains(document.activeElement)
          ? document.activeElement
          : null
      }
      const stays = (itemId: string) =>
        next.items.some((entry) => entry.id === itemId)
      for (const itemId of answered.current) {
        if (next.items.some((entry) => entry.id === itemId && entry.answer)) {
          awaited.current.delete(itemId)
          continue
        }
        const expected = awaited.current.delete(itemId)
        // A state write that found nothing speaks of the whole item, below.
        if (gone.current.has(itemId) && !stays(itemId)) continue
        const focused = focusedIn(itemId)
        // Nothing of the teacher's is lost with any other item: it changes without a message.
        if (!focused && !expected && !drafts.current.has(itemId)) continue
        if (!stands) say('answerGone')
        removed.current.push({ focused, expected })
      }
      for (const itemId of listed.current) {
        if (stays(itemId)) continue
        removed.current.push({ focused: focusedIn(itemId), expected: false })
      }
      for (const itemId of gone.current) {
        if (stays(itemId)) continue
        if (!stands) say('itemGone')
        removed.current.push({ focused: null, expected: true })
      }
      gone.current.clear()
    },
    [applied, drafts, say],
  )
  const review = useHomeworkReview(courseId, studentId, homeworkId, beforeApply)
  const intro = useRef<HTMLDivElement>(null)

  // The `h1` takes over only from an element that went with what was taken away, or for a write that
  // found none while the teacher is nowhere else.
  useLayoutEffect(() => {
    listed.current = review.homework?.items.map((entry) => entry.id) ?? []
    answered.current =
      review.homework?.items
        .filter((entry) => entry.answer)
        .map((entry) => entry.id) ?? []
    const lost = removed.current.splice(0)
    const move = lost.some(
      ({ focused, expected }) =>
        (focused !== null && !focused.isConnected) ||
        (expected && focusUnmoved(null)),
    )
    if (move) toHeading()
  })

  // A retry or a re-read took away what had focus: it goes to the `h1`, never <body>.
  const { focus } = review
  useLayoutEffect(() => {
    if (focus && focusUnmoved(null)) title.current?.focus()
  }, [focus])

  const { homework } = review
  const lang = review.language
  const listHref = `/teacher/courses/${encodeURIComponent(courseId)}/students/${encodeURIComponent(studentId)}/homework`
  const listState = { ...(studentName ? { studentName } : {}), userId }
  const toList = () => void navigate(listHref, { state: listState })
  // The not-found state shows no comment, so leaving it asks nothing.
  const notFound = review.page === 'notFound'
  // The closing comment can be lost only while its block shows.
  const commented =
    homework?.status === 'on review' && closing.comment.trim() !== ''
  const { guard, dialog } = useDraftLeaveGuard(
    (unsaved || commented) && !notFound,
  )
  const shown = review.page === 'ready' ? message : undefined
  const outcome =
    shown?.kind === 'returned' || shown?.kind === 'completed'
      ? shown.kind
      : undefined
  const alert = outcome ? undefined : shown
  const reload = () => void closing.retry(review.reread)

  const heading = !homework ? (
    t('homeworkReview.titleFallback')
  ) : homework.title ? (
    <span lang={lang}>{homework.title}</span>
  ) : (
    t('homeworkDialog.untitled', {
      date: formatLongDate(homework.createdAt, i18n.language) ?? '',
    })
  )

  function head(shown: HomeworkReview) {
    const status = STATUS[shown.status]
    const overdue =
      status.toDo && shown.dueDate !== null && isBeforeToday(shown.dueDate)
    return (
      <HomeworkHead
        student={
          studentName === undefined
            ? undefined
            : t('homeworkReview.student', { name: studentName })
        }
        course={review.courseTitle}
        due={
          shown.dueDate === null
            ? undefined
            : t(overdue ? 'studentHomework.overdue' : 'studentHomework.due', {
                date: formatCalendarDate(shown.dueDate, i18n.language),
              })
        }
        overdue={overdue}
        status={
          <StatusBadge tone={status.tone} icon={status.icon}>
            {t(status.label)}
          </StatusBadge>
        }
        line={
          shown.status === 'on review' ? null : (
            <StatusMessage tone="neutral">
              {t(`homeworkReview.note.${shown.status}`)}
            </StatusMessage>
          )
        }
        comment={
          <TeacherComment
            comment={shown.reviewComment}
            commentedAt={shown.reviewCommentAt}
            label={(date) =>
              date === undefined
                ? t('homeworkReview.overall')
                : t('homeworkReview.overallOn', { date })
            }
          />
        }
        instruction={shown.instruction}
        instructionLang={lang}
      />
    )
  }

  // The lesson line: only the teacher's title is in the course language.
  function lesson(lessonTitle: string) {
    const [before, after] = t('homeworkPage.lesson', {
      title: '\u0000',
    }).split('\u0000')
    return (
      <Text noMargin wrap>
        {before}
        <span lang={lang}>{lessonTitle}</span>
        {after}
      </Text>
    )
  }

  function item(entry: HomeworkReviewItem, index: number) {
    const { answer } = entry
    // An answered item is headed as it was answered.
    const shown = answer ? answer.item : entry
    // The verdict and the comment are written to the item's own lesson.
    const write = [courseId, studentId, entry.lessonId, entry.id] as const
    const title = `${index + 1}. ${itemHeading(shown.type, shown.title, t)}`
    const mark = ITEM_STATE[entry.state]
    const common = {
      itemId: entry.id,
      number: index + 1,
      type: shown.type,
      title: shown.title,
      titleLang: lang,
      // An empty string means "no content language" (the course read failed).
      lang: lang ?? '',
      lead: lesson(entry.lessonTitle),
      badge:
        homework?.status === 'new' ? undefined : (
          <StatusBadge tone={mark.tone} icon={mark.icon}>
            {t(`homeworkReview.state.${entry.state}`)}
          </StatusBadge>
        ),
    }
    // In one place for both kinds of item: the mark's messages outlive a removed answer.
    const controls = (
      <>
        {answer ? (
          <AnswerReview
            itemId={entry.id}
            title={title}
            verdictable={
              answer.result === 'unchecked' || answer.checkedAt !== null
            }
            checked={answer.checkedAt !== null}
            submittedAt={answer.submittedAt}
            comment={answer.comment}
            commentedAt={answer.commentedAt}
            previous={answer.previous}
            onSaveComment={(text) =>
              saveComment(...write, { text, submittedAt: answer.submittedAt })
            }
            onRemoveComment={() => removeComment(...write)}
            onUnsaved={onUnsaved}
            onMark={(result) =>
              setVerdict(...write, { result, submittedAt: answer.submittedAt })
            }
            onTakeBack={() => takeBackVerdict(...write)}
            answers={review.homework}
            reread={review.reread}
            // No list above the items shrinks here: nothing to keep in place.
            onAct={() => {}}
            expectGone={() => awaited.current.add(entry.id)}
          />
        ) : null}
        <ItemStateControl
          itemId={entry.id}
          title={title}
          open={homework?.status === 'on review'}
          onSet={(state) =>
            setHomeworkItemState(
              courseId,
              studentId,
              homeworkId,
              entry.id,
              state,
            )
          }
          answers={review.homework}
          reread={review.reread}
          onPress={() => say()}
          expectGone={() => gone.current.add(entry.id)}
          onHeld={stateWrites.onFlag}
          locked={closing.unread !== undefined}
        />
      </>
    )
    return answer ? (
      <AnswerResultItem
        key={entry.id}
        {...common}
        payload={answer.item.payload}
        result={answer.result}
        answer={answer.answer}
        marks={answer.marks}
        acceptedAnswers={answer.acceptedAnswers}
        attempts={answer.attempts}
        maxAttempts={answer.maxAttempts}
        teacherOnly={answer.teacherOnly}
      >
        {controls}
      </AnswerResultItem>
    ) : (
      <AnswerResultItem key={entry.id} {...common} unanswered>
        {controls}
      </AnswerResultItem>
    )
  }

  return (
    <Page layout="lesson">
      {wide ? (
        <BackLink
          to={listHref}
          state={listState}
          onClick={(event) => void guard.guardClick(event, toList)}
        >
          {t('homeworkPage.back')}
        </BackLink>
      ) : null}
      <TitleBar
        title={heading}
        reading
        titleRef={title}
        back={
          wide
            ? undefined
            : {
                label: t('teacherHomework.titleFallback'),
                onClick: (event: MouseEvent<HTMLButtonElement>) =>
                  guard.leave(toList, event.currentTarget),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
        <StatusMessage tone="success">
          {outcome ? t(`homeworkReview.${outcome}`) : undefined}
        </StatusMessage>
        {alert ? (
          <StatusMessage key={alert.seq} tone="danger">
            {t(
              alert.kind === 'itemGone'
                ? 'homeworkReview.errors.itemGone'
                : alert.kind === 'answerGone'
                  ? 'lessonResults.review.answerGone'
                  : `errors.${alert.kind}`,
            )}
          </StatusMessage>
        ) : null}
        {closing.unread === 'refused' && review.page === 'ready' ? (
          <ErrorWithRetry
            spaced
            message={t('homeworkReview.homeworkReloadFailed')}
            retryVariant="secondary"
            retryRef={closing.retryRef}
            busy={closing.retrying}
            onRetry={reload}
          />
        ) : null}
        {review.page === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : review.page === 'failed' ? (
          <ErrorWithRetry
            message={t('homeworkPage.loadFailed')}
            retryVariant="secondary"
            busy={review.retrying}
            onRetry={() => void review.retry()}
          />
        ) : review.page === 'notFound' ? (
          <>
            <StatusMessage tone="danger">
              {t('homeworkReview.notFound')}
            </StatusMessage>
            <Text>
              <TextLink to={listHref}>{t('homeworkPage.toList')}</TextLink>
            </Text>
          </>
        ) : null}
        {homework ? head(homework) : null}
      </PageIntro>
      {homework?.items.map(item)}
      {homework ? (
        <ClosingBlock
          open={homework.status === 'on review'}
          done={homework.items.filter((entry) => entry.state === 'done').length}
          total={homework.items.length}
          held={stateWrites.any || closing.unread !== undefined}
          onChoose={closing.choose}
          onFocusLost={toHeading}
          notice={
            closing.unread === 'saved' ? (
              <ErrorWithRetry
                message={t('homeworkReview.reloadFailed')}
                retryVariant="secondary"
                retryName={t('homeworkReview.homeworkRetryFor')}
                busy={closing.retrying}
                onRetry={reload}
              />
            ) : null
          }
        >
          {closing.chosen ? (
            <ClosingDialog
              closing={closing.chosen.closing}
              opener={closing.chosen.opener}
              fallbackFocus={title}
              comment={closing.comment}
              onComment={closing.setComment}
              redo={
                homework.items.filter((entry) => entry.state !== 'done').length
              }
              replaces={Boolean(homework.reviewComment?.trim())}
              unsaved={unsaved}
              send={() => closing.send(review.reread)}
              onCancel={closing.cancel}
            />
          ) : null}
        </ClosingBlock>
      ) : null}
      {notFound ? null : dialog}
    </Page>
  )
}
