import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext } from 'react-router'
import {
  getStudentLiveSession,
  type StudentLiveSession,
} from '../api/liveSessions'
import type { StoredAnswer } from '../api/studentLessons'
import { translateStudentItem } from '../api/translate'
import { useLiveStream } from '../api/useLiveStream'
import { createVocabularyEntry } from '../api/vocabulary'
import { useAuth } from '../auth/AuthProvider'
import type { Lang } from '../items/registry'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { LiveHead } from '../ui/LiveHead'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { StudentLessonParts } from './StudentLessonParts'
import { translationFor } from './translationFor'
import { useStudentLesson } from './useStudentLesson'

const SESSION_URL = 'student/live-session'
const noAnswers: ReadonlyMap<string, StoredAnswer> = new Map()

type Read =
  | { status: 'loading' }
  | { status: 'failed'; retrying: boolean }
  | { status: 'none' }
  | {
      status: 'ready'
      session: StudentLiveSession
      // The read of another session, after it failed: the old lesson stays meanwhile.
      again?: 'failed' | 'retrying'
    }

// The student's page of the running live lesson (web-live-lesson R5). One tree serves every
// state, so the h1 is never remounted; the lesson under it is keyed by the session.
export function StudentLivePage() {
  const { t, i18n } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const auth = useAuth().state
  const [read, setRead] = useState<Read>({ status: 'loading' })
  // Latched: no later word of the stream brings the running page back.
  const [ended, setEnded] = useState(false)
  const end = useCallback(() => setEnded(true), [])
  // The items with a typed value that was not sent.
  const [unsent, setUnsent] = useState<ReadonlySet<string>>(new Set())
  const onUnsavedChange = useCallback((itemId: string, unsaved: boolean) => {
    setUnsent((before) => {
      const next = new Set(before)
      if (unsaved) next.add(itemId)
      else next.delete(itemId)
      return next
    })
  }, [])
  // From the stream only; null until its first `state`.
  const [teacherConnected, setTeacherConnected] = useState<boolean | null>(null)
  // Counts the session reads that may have removed the focused element.
  const [refocus, setRefocus] = useState(0)
  const title = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const readSeq = useRef(0)
  const lessonShown = useRef(false)

  const session = read.status === 'ready' ? read.session : undefined
  const courseId = session?.courseId ?? null
  const lessonId = session?.lessonId ?? null
  const {
    loaded,
    course: found,
    retrying,
    retry,
    reload,
    report,
    probe,
    recheck,
    notAvailable,
  } = useStudentLesson(courseId, lessonId, {
    titleRef: title,
    retryRef: retryButton,
    identity: session?.id,
    onGone: end,
  })
  useLayoutEffect(() => {
    lessonShown.current = loaded.status === 'ready'
  })

  // Only the newest read may change the page. `again` follows a `state` of another session.
  const readSession = useCallback(async (kind: 'first' | 'again') => {
    const seq = ++readSeq.current
    const stale = () => !mounted.current || seq !== readSeq.current
    let next: StudentLiveSession | null
    try {
      next = await getStudentLiveSession()
    } catch {
      if (stale()) return
      setRead((current) =>
        kind === 'again' && current.status === 'ready'
          ? { ...current, again: 'failed' }
          : { status: 'failed', retrying: false },
      )
      return
    }
    if (stale()) return
    if (next) {
      setRead({ status: 'ready', session: next })
    } else if (kind === 'again' && lessonShown.current) {
      setEnded(true)
      setRead((current) =>
        current.status === 'ready'
          ? { status: 'ready', session: current.session }
          : current,
      )
    } else {
      setRead({ status: 'none' })
    }
    setRefocus((count) => count + 1)
  }, [])

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void readSession('first')
    return () => {
      mounted.current = false
    }
  }, [readSession])

  // The pressed "Try again" is gone: focus to the h1, unless the student has moved it.
  useLayoutEffect(() => {
    if (refocus && focusUnmoved(null)) title.current?.focus()
  }, [refocus])

  const running = session !== undefined && !ended
  const stream = useLiveStream(
    running ? `${SESSION_URL}/events` : null,
    {
      state: (data) => {
        setTeacherConnected(data.presence.teacherConnected)
        if (data.sessionId !== session?.id) void readSession('again')
      },
      'presence-changed': (data) => {
        if ('teacherConnected' in data) {
          setTeacherConnected(data.teacherConnected)
        }
      },
    },
    { sessionUrl: SESSION_URL },
  )
  if (stream.status === 'ended' && !ended) setEnded(true)
  const lost = !ended && stream.status === 'lost'

  useLayoutEffect(() => {
    if (!ended) return
    // A second session read still pending would replace the kept lesson.
    readSeq.current += 1
    // The focused control went or is disabled with the end: the h1 takes focus.
    const active = document.activeElement
    if (!active || active === document.body || active.matches(':disabled')) {
      title.current?.focus()
    }
  }, [ended])

  // The course of the lesson before must not name this one.
  const course = found?.id === courseId ? found : undefined
  const uiLanguage = i18n.resolvedLanguage ?? i18n.language
  const lang: Lang =
    course?.targetLanguage ?? course?.instructionLanguage ?? uiLanguage
  const courseTitle = course?.title ?? t('lessons.pageTitleFallback')
  const courseLink = `/student/courses/${encodeURIComponent(courseId ?? '')}`
  const translation = translationFor(
    course?.targetLanguage,
    auth.status === 'user' ? auth.user.nativeLanguage : undefined,
    {
      translate: (itemId, selection, context, signal) =>
        translateStudentItem(
          courseId ?? '',
          lessonId ?? '',
          itemId,
          { selection, context },
          signal,
        ),
      addToDictionary: (entry) =>
        createVocabularyEntry({
          courseId: courseId ?? '',
          lessonId: lessonId ?? '',
          ...entry,
        }),
    },
  )
  const heading = session?.lessonTitle || t('live.title')
  const ready = loaded.status === 'ready' ? loaded : undefined
  const again = read.status === 'ready' && !ended ? read.again : undefined

  function lessonState() {
    if (loaded.status === 'notFound') {
      // The lesson ended before it loaded: the ended notice stands alone.
      if (ended) return null
      return (
        <>
          <StatusMessage tone="danger">
            {t('studentLesson.notFound')}
          </StatusMessage>
          <Text>
            <TextLink to={courseLink}>{t('studentLesson.toCourse')}</TextLink>
          </Text>
        </>
      )
    }
    if (loaded.status === 'loading') return <Text>{t('ui.loading')}</Text>
    // One "Try again" at a time: the lesson of a session that is over is not offered.
    if (loaded.status === 'failed' && again) return null
    if (loaded.status === 'ready' && !loaded.reloadFailed) {
      if (loaded.lesson.parts.length === 0) {
        return <Text>{t('studentLesson.empty')}</Text>
      }
      if (!loaded.answersFailed) return null
    }
    return (
      <ErrorWithRetry
        message={t(
          loaded.status === 'failed' || loaded.reloadFailed
            ? 'studentLesson.loadFailed'
            : 'studentLesson.answersFailed',
        )}
        retryVariant="secondary"
        busy={retrying}
        retryRef={retryButton}
        onRetry={retry}
      />
    )
  }

  return (
    <Page layout="lesson">
      {running && wide ? (
        <BackLink to={courseLink}>
          {t('studentLesson.back', { course: courseTitle })}
        </BackLink>
      ) : null}
      <TitleBar
        title={heading}
        reading
        titleRef={title}
        back={
          running && !wide
            ? {
                label: courseTitle,
                onClick: () => void navigate(courseLink),
                avoidBelow: intro,
              }
            : undefined
        }
      />
      <PageIntro ref={intro}>
        <LiveHead
          notice={
            ended
              ? [t('live.ended'), unsent.size > 0 ? t('live.unsent') : '']
                  .join(' ')
                  .trim()
              : lost
                ? t('liveStream.lost')
                : null
          }
          // The lost and the ended text stand in the notice only.
          announcement={ended || lost ? '' : stream.announcement}
          action={
            ended && ready ? (
              <TextLink
                to={`${courseLink}/lessons/${encodeURIComponent(lessonId ?? '')}`}
              >
                {t('live.toLesson')}
              </TextLink>
            ) : undefined
          }
          started={
            session &&
            t('live.started', {
              time: new Intl.DateTimeFormat(i18n.language, {
                dateStyle: 'long',
                timeStyle: 'short',
              }).format(new Date(session.startedAt)),
            })
          }
          // null keeps the line's room until the first `state`.
          connected={
            !running || again
              ? undefined
              : teacherConnected === null
                ? null
                : t(
                    teacherConnected
                      ? 'live.teacherConnected'
                      : 'live.teacherNotConnected',
                  )
          }
        />
        {read.status === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : read.status === 'failed' ? (
          <ErrorWithRetry
            message={t('live.loadFailed')}
            retryVariant="secondary"
            busy={read.retrying}
            onRetry={() => {
              setRead({ status: 'failed', retrying: true })
              void readSession('first')
            }}
          />
        ) : read.status === 'none' ? (
          <>
            <Text>{t('live.none')}</Text>
            <Text>
              <TextLink to="/student">{t('studentLessons.toHome')}</TextLink>
            </Text>
          </>
        ) : (
          <>
            {again ? (
              <ErrorWithRetry
                message={t('live.loadFailed')}
                retryVariant="secondary"
                busy={again === 'retrying'}
                onRetry={() => {
                  setRead({ ...read, again: 'retrying' })
                  void readSession('again')
                }}
              />
            ) : null}
            {lessonState()}
          </>
        )}
      </PageIntro>
      <StudentLessonParts
        courseId={courseId ?? ''}
        lessonId={lessonId ?? ''}
        parts={ready?.lesson.parts ?? []}
        answers={ready?.answers ?? noAnswers}
        held={ready?.answersFailed ?? false}
        generation={ready?.generation ?? 0}
        lang={lang}
        translation={translation}
        onReload={reload}
        recheck={recheck}
        probe={probe}
        onNotFound={notAvailable}
        onStoredChange={report}
        readOnly={ended}
        onUnsavedChange={onUnsavedChange}
      />
    </Page>
  )
}
