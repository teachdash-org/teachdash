import {
  useCallback,
  useEffect,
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
  removeComment,
  saveComment,
  setVerdict,
  takeBackVerdict,
  UNCHECKED_CAP,
  type StudentResult,
  type UncheckedAnswer,
} from '../api/studentResults'
import { useAuth } from '../auth/AuthProvider'
import { AnswerResultItem } from '../ui/AnswerResultItem'
import { AnswerReview } from '../ui/AnswerReview'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { DiscardChangesDialog } from '../ui/DiscardChangesDialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { answerAnchor, itemHeading } from '../ui/itemHeading'
import {
  isPlainClick,
  useLeaveGuard,
  useLeaveGuardRegistration,
} from '../ui/LeaveGuard'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { ToCheckList } from '../ui/ToCheckList'
import { ownLinkState } from './linkState'
import { useStudentResults } from './useStudentResults'

// A name the Results link passed in the navigation state: only a non-empty string counts, and
// each key is read on its own (R5-S4).
function stateText(state: unknown, key: 'lessonTitle' | 'studentName') {
  if (typeof state === 'object' && state !== null && key in state) {
    const value = (state as Record<string, unknown>)[key]
    return typeof value === 'string' && value !== '' ? value : undefined
  }
  return undefined
}

// Focus, if wanted, and then an instant scroll to the heading of an answered item. Nothing
// happens when the page has no such item.
function showAnswer(anchor: string, focus: boolean) {
  const heading = document.getElementById(anchor)
  if (!heading) return
  if (focus) heading.focus({ preventScroll: true })
  heading.scrollIntoView?.({ block: 'start', behavior: 'instant' })
}

export function StudentResultsPage() {
  const { courseId = '', studentId = '', lessonId = '' } = useParams()
  // Another lesson or student is another page: nothing of the old one is kept.
  return (
    <Results
      key={`${courseId}/${studentId}/${lessonId}`}
      courseId={courseId}
      studentId={studentId}
      lessonId={lessonId}
    />
  )
}

function Results({
  courseId,
  studentId,
  lessonId,
}: {
  courseId: string
  studentId: string
  lessonId: string
}) {
  const { t } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  // Read once: the state of the link names the lesson and the student; a pasted address has
  // none and the page looks nothing up (D4).
  const [fromState] = useState(() => {
    const own = ownLinkState(location.state, userId)
    return {
      lessonTitle: stateText(own, 'lessonTitle'),
      studentName: stateText(own, 'studentName'),
    }
  })
  // The control of the row last acted on, and where it stood just before a re-read's change.
  const acted = useRef<HTMLElement>(null)
  const held = useRef<{ element: HTMLElement; top: number }>(null)
  // The rows with typed text that leaving would lose.
  const drafts = useRef(new Set<string>())
  const [unsaved, setUnsaved] = useState(false)
  const onUnsaved = useCallback((itemId: string, dirty: boolean) => {
    if (dirty) drafts.current.add(itemId)
    else drafts.current.delete(itemId)
    setUnsaved(drafts.current.size > 0)
  }, [])
  // The rows on the page, and those whose write found no answer.
  const shown = useRef<string[]>([])
  const awaited = useRef(new Set<string>())
  // Answers removed under the teacher's hands: the alert is inserted again for each, so that
  // it is announced again. A second count moves focus to the `h1`.
  const [answersGone, setAnswersGone] = useState(0)
  const [goneFocus, setGoneFocus] = useState(0)

  const beforeApply = useCallback((answers?: StudentResult[]) => {
    const element = acted.current
    if (element?.isConnected) {
      held.current = { element, top: element.getBoundingClientRect().top }
    }
    if (!answers) return
    for (const itemId of shown.current) {
      if (answers.some((entry) => entry.itemId === itemId)) {
        awaited.current.delete(itemId)
        continue
      }
      const row = document
        .getElementById(answerAnchor(itemId))
        ?.closest('section')
      const inRow = row?.contains(document.activeElement) ?? false
      const expected = awaited.current.delete(itemId)
      // Nothing of the teacher's is lost with any other row: it goes without a message.
      if (!inRow && !expected && !drafts.current.has(itemId)) continue
      setAnswersGone((count) => count + 1)
      if (inRow || (expected && focusUnmoved(null))) {
        setGoneFocus((count) => count + 1)
        // The `h1` and the alert are to be in view: the acted row is not kept in place.
        held.current = null
      }
    }
  }, [])
  const results = useStudentResults(courseId, studentId, lessonId, beforeApply)
  const title = useRef<HTMLHeadingElement>(null)
  const intro = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (goneFocus === 0) return
    title.current?.focus()
    // WebKit may leave the window where it was after that focus: bring the heading into view.
    title.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
  }, [goneFocus])

  // The acted row keeps its place in the window when the list above it changes: the window
  // scrolls by the difference, at once. This runs after the rows' own focus moves.
  useLayoutEffect(() => {
    shown.current = results.results.map((entry) => entry.itemId)
    const before = held.current
    if (!before) return
    held.current = null
    if (!before.element.isConnected) return
    const moved = before.element.getBoundingClientRect().top - before.top
    if (moved !== 0) window.scrollBy({ top: moved, behavior: 'instant' })
  })

  // A successful retry has removed the pressed button: focus goes to the `h1`, never <body>.
  const { focus } = results
  useLayoutEffect(() => {
    if (focus && focusUnmoved(null)) title.current?.focus()
  }, [focus])

  // An address with `#answer-<itemId>`: once, when the answers are first shown, the page
  // scrolls to that item. After a view change the `h1` has focus and the item takes it over;
  // a first load, or a teacher who moved on, keeps focus where it is (R9-S7, R9-S8).
  const [hash] = useState(() => location.hash)
  const anchored = useRef(false)
  useLayoutEffect(() => {
    if (results.page !== 'ready' || anchored.current) return
    anchored.current = true
    if (hash.startsWith(`#${answerAnchor('')}`)) {
      showAnswer(hash.slice(1), document.activeElement === title.current)
    }
  }, [results.page, hash])

  const notFound = results.page === 'notFound'
  const heading =
    !notFound && fromState.lessonTitle
      ? t('lessonResults.title', { lesson: fromState.lessonTitle })
      : t('lessonResults.titleFallback')
  const courseHref = `/teacher/courses/${encodeURIComponent(courseId)}`
  const studentHref = `${courseHref}/students/${encodeURIComponent(studentId)}`
  // A not-found page names no student.
  const studentName = notFound ? undefined : fromState.studentName
  const parent = studentName ?? t('lessonAccess.titleFallback')
  // The course language; an empty string means "no content language" (the course read
  // failed), so the items carry no `lang` of their own.
  const lang = results.contentLanguage ?? ''

  // Leaving inside the app, or closing the tab, asks while typed text would be lost; the
  // not-found state shows none, so leaving it asks nothing (D23).
  const guard = useLeaveGuard()
  const [leaving, setLeaving] = useState<{
    proceed: () => void
    opener: HTMLElement | null
  } | null>(null)
  // Runs once the dialog has closed and given its focus back.
  const confirmed = useRef<() => void>(null)
  useLeaveGuardRegistration(unsaved && !notFound, (proceed, opener) =>
    setLeaving({ proceed, opener }),
  )
  useEffect(() => {
    const proceed = confirmed.current
    if (leaving || !proceed) return
    confirmed.current = null
    proceed()
  }, [leaving])
  const toStudent = () => void navigate(studentHref)

  const toCheckEntry = (answer: UncheckedAnswer) => {
    const anchor = answerAnchor(answer.itemId)
    const here = answer.lessonId === lessonId
    const to = `${studentHref}/lessons/${encodeURIComponent(answer.lessonId)}#${anchor}`
    const state = {
      lessonTitle: answer.lessonTitle,
      ...(studentName ? { studentName } : {}),
      userId,
    }
    return {
      key: `${answer.lessonId}/${answer.itemId}`,
      item: itemHeading(answer.itemType, answer.itemTitle, t),
      lesson: answer.lessonTitle,
      submittedAt: answer.submittedAt,
      to,
      state,
      // An item of this page is shown in place: no navigation and no history entry. A
      // modified click stays the browser's.
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        if (!here) {
          guard.guardClick(event, () => void navigate(to, { state }))
          return
        }
        if (!isPlainClick(event)) return
        event.preventDefault()
        showAnswer(anchor, true)
      },
    }
  }

  return (
    <Page layout="lesson">
      {wide ? (
        <BackLink
          to={studentHref}
          onClick={(event) => void guard.guardClick(event, toStudent)}
        >
          {studentName
            ? t('lessonResults.back', { name: studentName })
            : t('lessonResults.backFallback')}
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
                label: parent,
                onClick: (event: MouseEvent<HTMLButtonElement>) =>
                  guard.leave(toStudent, event.currentTarget),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
        {answersGone > 0 && results.page === 'ready' ? (
          <StatusMessage key={answersGone} tone="danger">
            {t('lessonResults.review.answerGone')}
          </StatusMessage>
        ) : null}
        {notFound ? (
          <>
            <StatusMessage tone="danger">
              {t('lessonResults.notFound')}
            </StatusMessage>
            <Text>
              <TextLink to={courseHref}>{t('lessonAccess.toCourse')}</TextLink>
            </Text>
          </>
        ) : results.page === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : results.page === 'failed' ? (
          <ErrorWithRetry
            message={t('lessonResults.loadFailed')}
            retryVariant="secondary"
            busy={results.retrying}
            onRetry={() => void results.retry()}
          />
        ) : null}
      </PageIntro>
      {results.page === 'ready' ? (
        <>
          <ToCheckList
            entries={results.toCheck?.map(toCheckEntry) ?? null}
            capped={(results.toCheck?.length ?? 0) >= UNCHECKED_CAP}
            retrying={results.listRetrying}
            onRetry={() => void results.retryList()}
          />
          {results.results.length === 0 ? (
            <Text>{t('lessonResults.empty')}</Text>
          ) : (
            results.results.map((entry) => (
              <AnswerResultItem
                key={entry.itemId}
                itemId={entry.itemId}
                type={entry.item.type}
                title={entry.item.title}
                payload={entry.item.payload}
                result={entry.result}
                answer={entry.answer}
                marks={entry.marks}
                acceptedAnswers={entry.acceptedAnswers}
                lang={lang}
                attempts={entry.attempts}
                maxAttempts={entry.maxAttempts}
                teacherOnly={entry.teacherOnly}
              >
                <AnswerReview
                  itemId={entry.itemId}
                  title={itemHeading(entry.item.type, entry.item.title, t)}
                  verdictable={
                    entry.result === 'unchecked' || entry.checkedAt !== null
                  }
                  checked={entry.checkedAt !== null}
                  submittedAt={entry.submittedAt}
                  comment={entry.comment}
                  commentedAt={entry.commentedAt}
                  onSaveComment={(text) =>
                    saveComment(courseId, studentId, lessonId, entry.itemId, {
                      text,
                      submittedAt: entry.submittedAt,
                    })
                  }
                  onRemoveComment={() =>
                    removeComment(courseId, studentId, lessonId, entry.itemId)
                  }
                  onUnsaved={onUnsaved}
                  onMark={(result) =>
                    setVerdict(courseId, studentId, lessonId, entry.itemId, {
                      result,
                      submittedAt: entry.submittedAt,
                    })
                  }
                  onTakeBack={() =>
                    takeBackVerdict(courseId, studentId, lessonId, entry.itemId)
                  }
                  answers={results.results}
                  reread={results.reread}
                  onAct={(anchor) => {
                    acted.current = anchor
                  }}
                  expectGone={() => awaited.current.add(entry.itemId)}
                />
              </AnswerResultItem>
            ))
          )}
        </>
      ) : null}
      {leaving ? (
        <DiscardChangesDialog
          body={t('lessonResults.review.discardBody')}
          opener={leaving.opener}
          onCancel={() => setLeaving(null)}
          onConfirm={() => {
            confirmed.current = leaving.proceed
            setLeaving(null)
          }}
        />
      ) : null}
    </Page>
  )
}
