import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { listMyCourses, type StudentCourse } from '../api/studentCourses'
import {
  getHomework,
  type StudentHomeworkDetails,
  type StudentHomeworkItem,
} from '../api/studentHomework'
import { deleteItemAnswer, submitAnswer } from '../api/studentLessons'
import { formatCalendarDate, isBeforeToday } from '../calendarDate'
import type { Lang } from '../items/registry'
import { AnswerFrame } from '../ui/AnswerFrame'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { formatLongDate } from '../ui/formatLongDate'
import { HomeworkHead } from '../ui/HomeworkHead'
import { LessonItem } from '../ui/LessonItem'
import { LessonItemView } from '../ui/LessonItemView'
import { Page, PageIntro } from '../ui/Page'
import { ClosedQuestion, Question } from '../ui/Question'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { TeacherComment } from '../ui/TeacherComment'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { STATUS } from './homeworkStatus'

const LIST = '/student/homework'

export function StudentHomeworkDoPage() {
  const { homeworkId = '' } = useParams()
  // Another homework is another page: nothing of the old one is kept.
  return <Homework key={homeworkId} homeworkId={homeworkId} />
}

type Loaded =
  | { status: 'loading' }
  // `read` grows with each applied read: how a frame sees new page data.
  | { status: 'ready'; homework: StudentHomeworkDetails; read: number }
  | { status: 'notFound' }
  | { status: 'failed' }

function Homework({ homeworkId }: { homeworkId: string }) {
  const { t, i18n } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  const [courses, setCourses] = useState<StudentCourse[]>([])
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
  const title = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)

  // Only the newest load may change the state, and none after unmount.
  const load = useCallback(
    async (isRetry: boolean) => {
      const seq = ++loadSeq.current
      const current = () => mounted.current && seq === loadSeq.current
      if (isRetry) setRetrying(true)
      try {
        const homework = await getHomework(homeworkId)
        if (!current()) return
        setLoaded((before) => ({
          status: 'ready',
          homework,
          read: before.status === 'ready' ? before.read + 1 : 0,
        }))
        setSettled(isRetry ? 'title' : undefined)
      } catch (failure) {
        if (!current()) return
        const gone = failure instanceof ApiError && failure.status === 404
        setLoaded({ status: gone ? 'notFound' : 'failed' })
        setSettled(isRetry ? (gone ? 'title' : 'retry') : undefined)
      }
      setRetrying(false)
    },
    [homeworkId],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  // The courses give the content language; they never hold the page and their failure
  // shows nothing.
  useEffect(() => {
    const controller = new AbortController()
    listMyCourses(controller.signal)
      .then(setCourses)
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  useLayoutEffect(() => {
    if (!settled || !focusUnmoved(retryButton.current)) return
    if (settled === 'title') title.current?.focus()
    else retryButton.current?.focus()
  }, [settled])

  const homework = loaded.status === 'ready' ? loaded.homework : undefined
  const course = courses.find((one) => one.id === homework?.courseId)
  const lang: Lang =
    course?.targetLanguage ??
    course?.instructionLanguage ??
    i18n.resolvedLanguage ??
    i18n.language
  const heading = homework
    ? (homework.title ??
      t('homeworkDialog.untitled', {
        date: formatLongDate(homework.createdAt, i18n.language),
      }))
    : t('rail.homework')

  function head(entry: StudentHomeworkDetails) {
    const status = STATUS[entry.status]
    const overdue =
      status.toDo && entry.dueDate !== null && isBeforeToday(entry.dueDate)
    // The teacher's overall comment belongs to a return or a completion only.
    const commented =
      entry.status === 'returned' || entry.status === 'completed'
    return (
      <HomeworkHead
        course={entry.courseTitle}
        due={
          entry.dueDate === null
            ? undefined
            : t(overdue ? 'studentHomework.overdue' : 'studentHomework.due', {
                date: formatCalendarDate(entry.dueDate, i18n.language),
              })
        }
        overdue={overdue}
        status={
          <StatusBadge tone={status.tone} icon={status.icon}>
            {t(status.label)}
          </StatusBadge>
        }
        comment={
          commented ? (
            <TeacherComment
              comment={entry.reviewComment}
              commentedAt={entry.reviewCommentAt}
            />
          ) : null
        }
        instruction={entry.instruction}
      />
    )
  }

  function body(
    entry: StudentHomeworkDetails,
    item: StudentHomeworkItem,
    read: number,
  ) {
    if (!item.available) {
      return (
        <LessonItem title={item.title}>
          <ClosedQuestion
            lesson={t('homeworkPage.lesson', { title: item.lessonTitle })}
            state={t('homeworkPage.state.closed')}
          />
        </LessonItem>
      )
    }
    // The page status, or the item's own state, already says why it cannot change.
    const said =
      entry.status === 'on review' ||
      entry.status === 'completed' ||
      (entry.status === 'returned' && item.state === 'done')
    return (
      <LessonItemView
        itemId={item.id}
        type={item.type}
        title={item.title}
        lang={lang}
        source={{ content: item.content }}
        frame={(type) => (
          <AnswerFrame
            entry={type}
            itemId={item.id}
            content={item.content}
            lang={lang}
            title={item.title}
            stored={item.answer}
            read={read}
            // The page does not take answers yet, so nothing calls the callbacks below
            // but `send` and `remove`, and those not from a read-only frame.
            readOnly
            hideLockLine={said || !item.locked}
            held={false}
            send={(itemId, sent) =>
              submitAnswer(entry.courseId, item.lessonId, itemId, sent)
            }
            remove={(itemId) =>
              deleteItemAnswer(entry.courseId, item.lessonId, itemId)
            }
            reread={() => Promise.resolve([])}
            recheck={() => Promise.resolve('there')}
            probe={() => Promise.resolve('failed')}
            onNotFound={() => undefined}
            onReload={() => Promise.resolve()}
          />
        )}
      />
    )
  }

  return (
    <Page layout="lesson">
      {wide ? <BackLink to={LIST}>{t('homeworkPage.back')}</BackLink> : null}
      <TitleBar
        title={heading}
        reading
        titleRef={title}
        back={
          wide
            ? undefined
            : {
                label: t('rail.homework'),
                onClick: () => void navigate(LIST),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
        {loaded.status === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : loaded.status === 'failed' ? (
          <ErrorWithRetry
            message={t('homeworkPage.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={() => {
              setSettled(undefined)
              void load(true)
            }}
          />
        ) : loaded.status === 'notFound' ? (
          <>
            <StatusMessage tone="danger">
              {t('homeworkPage.notFound')}
            </StatusMessage>
            <Text>
              <TextLink to={LIST}>{t('homeworkPage.toList')}</TextLink>
            </Text>
          </>
        ) : (
          head(loaded.homework)
        )}
      </PageIntro>
      {loaded.status !== 'ready' ? null : loaded.homework.items.length === 0 ? (
        <Text>{t('homeworkPage.empty')}</Text>
      ) : (
        loaded.homework.items.map((item, index) => (
          <Question
            key={item.id}
            number={index + 1}
            label={t('homeworkPage.question', { number: index + 1 })}
          >
            {body(loaded.homework, item, loaded.read)}
          </Question>
        ))
      )}
    </Page>
  )
}
