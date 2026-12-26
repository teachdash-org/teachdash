import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { UNCHECKED_CAP, type UncheckedAnswer } from '../api/studentResults'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { answerAnchor, itemHeading } from '../ui/itemHeading'
import { isPlainClick } from '../ui/LeaveGuard'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { ToCheckList } from '../ui/ToCheckList'
import { AnswerList, useAnswerList } from './AnswerList'
import { ownLinkState } from './linkState'
import { useDraftLeaveGuard, useUnsavedDrafts } from './useDraftGuard'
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
  // The rows with typed text that leaving would lose.
  const { drafts, unsaved, onUnsaved } = useUnsavedDrafts()
  const title = useRef<HTMLHeadingElement>(null)
  const list = useAnswerList({ heading: title, drafts })
  const results = useStudentResults(
    courseId,
    studentId,
    lessonId,
    list.beforeApply,
  )
  const intro = useRef<HTMLDivElement>(null)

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
  const { guard, dialog } = useDraftLeaveGuard(unsaved && !notFound)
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
        {list.answersGone > 0 && results.page === 'ready' ? (
          <StatusMessage key={list.answersGone} tone="danger">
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
          <AnswerList
            list={list}
            answers={results.results}
            reread={results.reread}
            courseId={courseId}
            studentId={studentId}
            lessonId={lessonId}
            lang={lang}
            empty={<Text>{t('lessonResults.empty')}</Text>}
            onUnsaved={onUnsaved}
          />
        </>
      ) : null}
      {dialog}
    </Page>
  )
}
