import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { ApiError } from '../api/client'
import {
  listMyCourses,
  listMyLessons,
  type StudentLesson,
} from '../api/studentCourses'
import { getMyProgress, type StudentProgress } from '../api/progress'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Page, PageIntro } from '../ui/Page'
import { ProgressCounts } from '../ui/ProgressCounts'
import { ProgressTotal } from '../ui/ProgressTotal'
import { ShortLinkList, ShortLinkStatusRow } from '../ui/ShortLinkList'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { ownLinkState } from './linkState'

// The course title the link on the student's home passed in the navigation state: only a
// non-empty string counts.
function stateTitle(state: unknown): string | undefined {
  if (typeof state === 'object' && state !== null && 'title' in state) {
    return typeof state.title === 'string' && state.title !== ''
      ? state.title
      : undefined
  }
  return undefined
}

export function StudentCoursePage() {
  const { courseId = '' } = useParams()
  // A new course id is a new page: nothing of the old one is kept.
  return <CourseLessons key={courseId} courseId={courseId} />
}

function CourseLessons({ courseId }: { courseId: string }) {
  const { t } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  // Read once: a reload keeps the history state and so the old title, which is accepted.
  const [fromState] = useState(() =>
    stateTitle(ownLinkState(location.state, userId)),
  )
  const [lookedUp, setLookedUp] = useState<string>()
  const [lessons, setLessons] = useState<StudentLesson[]>()
  const [loadError, setLoadError] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
  const title = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)
  // The progress has its own request and sequence: it never changes the list's states. It is
  // shown only while the list is.
  const [progress, setProgress] = useState<
    | { kind: 'loading' }
    | { kind: 'ready'; data: StudentProgress }
    | { kind: 'failed' }
  >({ kind: 'loading' })
  const [progressRetrying, setProgressRetrying] = useState(false)
  const [progressSettled, setProgressSettled] = useState<'title' | 'retry'>()
  const progressRetry = useRef<HTMLButtonElement>(null)
  const progressSeq = useRef(0)

  // Only the newest load may change the state, and none after unmount.
  const load = useCallback(
    async (isRetry: boolean) => {
      const seq = ++loadSeq.current
      if (isRetry) {
        setRetrying(true)
      }
      const current = () => mounted.current && seq === loadSeq.current
      try {
        const list = await listMyLessons(courseId)
        if (current()) {
          setLessons(list)
          setLoadError(false)
          setNotFound(false)
          setRetrying(false)
          setSettled(isRetry ? 'title' : undefined)
        }
      } catch (failure) {
        if (!current()) return
        const gone = failure instanceof ApiError && failure.status === 404
        setNotFound(gone)
        setLoadError(!gone)
        setRetrying(false)
        setSettled(isRetry ? (gone ? 'title' : 'retry') : undefined)
      }
    },
    [courseId],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  // The progress is asked for in the same moment as the lessons, and again with the list's
  // retry or alone with its own retry. Only the newest answer counts.
  const loadProgress = useCallback(
    async (isRetry: boolean) => {
      const seq = ++progressSeq.current
      if (isRetry) {
        setProgressRetrying(true)
      }
      let next: typeof progress
      try {
        next = { kind: 'ready', data: await getMyProgress(courseId) }
      } catch {
        next = { kind: 'failed' }
      }
      if (!mounted.current || seq !== progressSeq.current) return
      setProgressRetrying(false)
      setProgress(next)
      setProgressSettled(
        isRetry ? (next.kind === 'failed' ? 'retry' : 'title') : undefined,
      )
    },
    [courseId],
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void loadProgress(false)
  }, [loadProgress])

  useLayoutEffect(() => {
    if (!focusUnmoved(progressRetry.current)) return
    if (progressSettled === 'title') title.current?.focus()
    if (progressSettled === 'retry') progressRetry.current?.focus()
  }, [progressSettled])

  // The title lookup runs beside the lessons request and only fills the h1; its failure
  // is not shown and it never holds the list.
  useEffect(() => {
    if (fromState !== undefined) return
    const controller = new AbortController()
    listMyCourses(controller.signal)
      .then((courses) => {
        setLookedUp(courses.find((course) => course.id === courseId)?.title)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [fromState, courseId])

  useLayoutEffect(() => {
    if (!focusUnmoved(retryButton.current)) return
    if (settled === 'title') title.current?.focus()
    if (settled === 'retry') retryButton.current?.focus()
  }, [settled])

  const heading = notFound
    ? t('lessons.pageTitleFallback')
    : (fromState ?? lookedUp ?? t('lessons.pageTitleFallback'))
  const showList = !notFound && !loadError && lessons && lessons.length > 0
  const words = {
    correct: t('studentLesson.result.correct'),
    wrong: t('studentLesson.result.wrong'),
    unchecked: t('studentLesson.result.unchecked'),
    unanswered: t('courseProgress.unanswered'),
  }
  // The list's own open state decides which row has counts, whatever the entry says.
  const countsById = new Map<string, StudentProgress['lessons'][number]>()
  if (progress.kind === 'ready') {
    for (const entry of progress.data.lessons) {
      countsById.set(entry.lessonId, entry)
    }
  }

  function rowCounts(lesson: StudentLesson) {
    const entry = lesson.open ? countsById.get(lesson.id) : undefined
    if (
      !entry ||
      entry.answerable === undefined ||
      entry.answerable <= 0 ||
      entry.correct === undefined ||
      entry.wrong === undefined ||
      entry.unchecked === undefined ||
      entry.unanswered === undefined
    ) {
      return undefined
    }
    return (
      <ProgressCounts
        counts={{
          correct: entry.correct,
          wrong: entry.wrong,
          unchecked: entry.unchecked,
          unanswered: entry.unanswered,
        }}
        words={words}
      />
    )
  }

  return (
    <Page layout="home">
      <TitleBar
        title={heading}
        reading
        titleRef={title}
        back={
          wide
            ? undefined
            : {
                label: t('rail.home'),
                onClick: () => void navigate('/student'),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
        {notFound ? (
          <>
            <StatusMessage tone="danger">
              {t('studentLessons.notFound')}
            </StatusMessage>
            <Text>
              <TextLink to="/student">{t('studentLessons.toHome')}</TextLink>
            </Text>
          </>
        ) : loadError ? (
          <ErrorWithRetry
            message={t('studentLessons.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={() => {
              setSettled(undefined)
              setProgress({ kind: 'loading' })
              void load(true)
              void loadProgress(false)
            }}
          />
        ) : lessons === undefined ? (
          <Text>{t('ui.loading')}</Text>
        ) : lessons.length === 0 ? (
          <Text>{t('studentLessons.empty')}</Text>
        ) : showList ? (
          progress.kind === 'loading' ? (
            <Text>{t('courseProgress.loading')}</Text>
          ) : progress.kind === 'failed' ? (
            <ErrorWithRetry
              message={t('courseProgress.loadFailed')}
              retryVariant="secondary"
              busy={progressRetrying}
              retryRef={progressRetry}
              onRetry={() => {
                setProgressSettled(undefined)
                void loadProgress(true)
              }}
            />
          ) : progress.data.total.answerable > 0 ? (
            <ProgressTotal
              label={t('courseProgress.total.student')}
              counts={progress.data.total}
              words={words}
            />
          ) : null
        ) : null}
      </PageIntro>
      {showList ? (
        <ShortLinkList label={t('studentLessons.listLabel')}>
          {lessons.map((lesson) => (
            <ShortLinkStatusRow
              key={lesson.id}
              icon={lesson.open ? undefined : 'lock'}
              muted={!lesson.open}
              to={
                lesson.open
                  ? `/student/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lesson.id)}`
                  : undefined
              }
              linkState={
                lesson.open
                  ? {
                      title: lesson.title,
                      courseTitle: fromState ?? lookedUp,
                      userId,
                    }
                  : undefined
              }
              counts={rowCounts(lesson)}
              state={t(
                lesson.open
                  ? 'lessonAccess.state.open'
                  : 'lessonAccess.state.closed',
              )}
            >
              {lesson.title}
            </ShortLinkStatusRow>
          ))}
        </ShortLinkList>
      ) : null}
    </Page>
  )
}
