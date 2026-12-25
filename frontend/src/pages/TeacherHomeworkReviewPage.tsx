import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import type { HomeworkReview, HomeworkReviewItem } from '../api/homework'
import { useAuth } from '../auth/AuthProvider'
import { formatCalendarDate, isBeforeToday } from '../calendarDate'
import { AnswerResultItem } from '../ui/AnswerResultItem'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { formatLongDate } from '../ui/formatLongDate'
import { HomeworkHead } from '../ui/HomeworkHead'
import { Page, PageIntro } from '../ui/Page'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { TeacherComment } from '../ui/TeacherComment'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { STATUS } from './homeworkStatus'
import { ownLinkState } from './linkState'
import { useHomeworkReview } from './useHomeworkReview'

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
  const review = useHomeworkReview(courseId, studentId, homeworkId)
  const title = useRef<HTMLHeadingElement>(null)
  const intro = useRef<HTMLDivElement>(null)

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
    const common = {
      itemId: entry.id,
      number: index + 1,
      type: shown.type,
      title: shown.title,
      titleLang: lang,
      // An empty string means "no content language" (the course read failed).
      lang: lang ?? '',
      lead: lesson(entry.lessonTitle),
    }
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
      />
    ) : (
      <AnswerResultItem key={entry.id} {...common} unanswered />
    )
  }

  return (
    <Page layout="lesson">
      {wide ? (
        <BackLink to={listHref} state={listState}>
          {t('homeworkReview.back')}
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
                onClick: toList,
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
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
              <TextLink to={listHref}>{t('homeworkReview.toList')}</TextLink>
            </Text>
          </>
        ) : null}
        {homework ? head(homework) : null}
      </PageIntro>
      {homework?.items.map(item)}
    </Page>
  )
}
