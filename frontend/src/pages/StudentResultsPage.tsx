import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { useAuth } from '../auth/AuthProvider'
import { AnswerResultItem } from '../ui/AnswerResultItem'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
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
  const results = useStudentResults(courseId, studentId, lessonId)
  const title = useRef<HTMLHeadingElement>(null)
  const intro = useRef<HTMLDivElement>(null)

  // A successful retry has removed the pressed button: focus goes to the `h1`, never <body>.
  const { focus } = results
  useLayoutEffect(() => {
    if (focus && focusUnmoved(null)) title.current?.focus()
  }, [focus])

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

  return (
    <Page layout="lesson">
      {wide ? (
        <BackLink to={studentHref}>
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
                onClick: () => void navigate(studentHref),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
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
        ) : results.results.length === 0 ? (
          <Text>{t('lessonResults.empty')}</Text>
        ) : null}
      </PageIntro>
      {results.page === 'ready'
        ? results.results.map((entry, index) => (
            <AnswerResultItem
              key={`${entry.itemId}/${index}`}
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
            />
          ))
        : null}
    </Page>
  )
}
