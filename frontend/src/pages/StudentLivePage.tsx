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
import type { StoredChange } from '../ui/AnswerFrame'
import { BackLink } from '../ui/BackLink'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { FollowBar } from '../ui/FollowBar'
import { FollowMark } from '../ui/FollowMark'
import { focusUnmoved } from '../ui/focusUnmoved'
import { TOUCH_RELEASE_EVENTS, useKeepFieldClear } from '../ui/keepFieldClear'
import { LiveHead } from '../ui/LiveHead'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { useDebouncedCallback } from '../ui/useDebouncedCallback'
import { CourseItemTypesProvider } from '../items/wordlist/CourseItemTypesProvider'
import { useCourseItemTypes } from '../items/wordlist/termList'
import { StudentLessonParts } from './StudentLessonParts'
import { translationFor } from './translationFor'
import { anchorOf, useFollowTeacher } from './useFollowTeacher'
import type { ItemRecord } from './answerStore'
import { useStudentLesson } from './useStudentLesson'

const SESSION_URL = 'student/live-session'
// Shorter than the limit of `apiRequest`: a hanging read holds the next ones until it ends.
const READ_TIMEOUT_MS = 10_000

// The text of what a teacher did between the records before and after a read, if anything.
// `told` is what the page knew of an answer before. A record that the read left as it was says
// nothing, and neither does an own removal.
function teacherChange(
  before: ReadonlyMap<string, ItemRecord>,
  after: ReadonlyMap<string, ItemRecord>,
) {
  let reviewed = false
  for (const [itemId, record] of after) {
    const old = before.get(itemId)
    const told = old?.told
    if (!told || record === old) continue
    const now = record.answer
    if (!now) {
      if (!record.removing) return 'studentLesson.restart.item.done' as const
    } else if (
      now.submittedAt === told.submittedAt &&
      ((now.checkedAt !== null && now.checkedAt !== told.checkedAt) ||
        (now.commentedAt !== null && now.commentedAt !== told.commentedAt))
    ) {
      reviewed = true
    }
  }
  return reviewed ? ('live.reviewed' as const) : undefined
}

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
  // Another session is being read, or its read failed: the shown lesson is of a session
  // that may be over, so a 404 of it says nothing about the running one.
  const switching = useRef(false)
  const end = useCallback(() => {
    if (!switching.current) setEnded(true)
  }, [])
  // The session on the page: what the frames of an earlier one report is ignored.
  const sessionNow = useRef<string>(undefined)
  // The `answer-updated` events: all, and those an applied read has covered.
  const updates = useRef(0)
  const coveredUpdates = useRef(0)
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
    refreshAnswers,
    store,
    readOwn: ownRead,
  } = useStudentLesson(courseId, lessonId, {
    titleRef: title,
    retryRef: retryButton,
    identity: session?.id,
    onGone: end,
  })
  useLayoutEffect(() => {
    lessonShown.current = loaded.status === 'ready'
  })

  const run = useRef<() => Promise<void>>(undefined)
  const { schedule, cancel } = useDebouncedCallback(() => void run.current?.())

  // Only the newest read may change the page. `again` follows a `state` of another session.
  const readSession = useCallback(
    async (kind: 'first' | 'again') => {
      const seq = ++readSeq.current
      const stale = () => !mounted.current || seq !== readSeq.current
      switching.current = kind === 'again'
      let next: StudentLiveSession | null
      try {
        next = await getStudentLiveSession()
      } catch {
        if (stale()) return
        // The kept lesson loses its own "Try again" to this one: the h1 takes its focus.
        const lost = retryButton.current
        if (kind === 'again' && lost && document.activeElement === lost) {
          title.current?.focus()
        }
        setRead((current) =>
          kind === 'again' && current.status === 'ready'
            ? { ...current, again: 'failed' }
            : { status: 'failed', retrying: false },
        )
        return
      }
      if (stale()) return
      const before = sessionNow.current
      switching.current = false
      if (next) {
        // Another session: nothing kept about the answers of the one before counts.
        if (before !== next.id) {
          sessionNow.current = next.id
          updates.current = 0
          coveredUpdates.current = 0
        } else if (kind === 'again') {
          // The same one: what was not re-read meanwhile is read now.
          schedule()
        }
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
    },
    [schedule],
  )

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

  // Re-reads of the answers while the lesson runs (design.md "Re-reads (S10)").
  const reading = useRef<AbortController | null>(null)
  // A trigger arrived during a read, or an item refused a read as older than what it holds.
  const readAgain = useRef(false)
  // A trigger arrived during a load.
  const readAfterLoad = useRef(false)
  // The ended flag for what runs between renders.
  const over = useRef(false)
  // What had focus when the newest read was applied, and whether it could be used then.
  const [applied, setApplied] = useState<{
    focused: Element | null
    wasDisabled: boolean
  }>()
  // The one page message. `news` is a review or a reset.
  const [said, setSaid] = useState({ text: '', news: false })

  async function readAnswers() {
    if (over.current || switching.current) return
    if (reading.current) {
      readAgain.current = true
      return
    }
    const controller = new AbortController()
    reading.current = controller
    const timeout = setTimeout(() => controller.abort(), READ_TIMEOUT_MS)
    const startedUpdates = updates.current
    let refused = false
    const outcome = await refreshAnswers({
      signal: controller.signal,
      stale: () => over.current,
      apply: (before, after, older) => {
        refused = older
        if (updates.current > coveredUpdates.current) {
          const key = teacherChange(before, after)
          if (key) setSaid({ text: t(key), news: true })
        }
        // A refused item is not covered: the next read still says what it brings.
        if (!refused) coveredUpdates.current = startedUpdates
        const focused = document.activeElement
        setApplied({
          focused,
          wasDisabled: focused?.matches(':disabled') ?? false,
        })
      },
    })
    clearTimeout(timeout)
    reading.current = null
    // The page is left: nothing more is sent.
    if (!mounted.current) return
    if (outcome === 'loading') readAfterLoad.current = true
    else if (refused) readAgain.current = true
    if (readAgain.current && !over.current) {
      readAgain.current = false
      schedule()
    }
  }

  useLayoutEffect(() => {
    run.current = readAnswers
  })

  const trigger = useCallback(() => {
    if (over.current) return
    // Cleared now, so that the same text is spoken again after the read.
    setSaid((before) => (before.news ? { text: '', news: false } : before))
    schedule()
  }, [schedule])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') trigger()
    }
    window.addEventListener('focus', trigger)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', trigger)
      document.removeEventListener('visibilitychange', onVisible)
      reading.current?.abort()
    }
  }, [trigger])

  useEffect(() => {
    if (loaded.status === 'loading') return
    if (readAfterLoad.current && loaded.status === 'ready') schedule()
    readAfterLoad.current = false
  }, [loaded, schedule])

  // The read took away or disabled the focused control: the h1 takes focus, with no scroll.
  useLayoutEffect(() => {
    const held = applied?.focused
    if (!held || held === document.body) return
    const active = document.activeElement
    const gone = !held.isConnected && (!active || active === document.body)
    const disabled =
      active === held && !applied.wasDisabled && held.matches(':disabled')
    if (gone || disabled) title.current?.focus({ preventScroll: true })
  }, [applied])

  // Bound to the session: a request of an earlier one may answer later.
  const sessionId = session?.id
  const onStoredChange = useCallback(
    (itemId: string, change: StoredChange) => {
      if (sessionNow.current !== sessionId) return
      report(itemId, change)
    },
    [sessionId, report],
  )
  // A frame's own re-read. One that an item refuses is older than what the page holds: the
  // answers are read once more.
  const readOwn = useCallback(
    async (itemId: string, request: () => Promise<StoredAnswer[]>) => {
      const applied = await ownRead(itemId, request)
      if (!applied && mounted.current && sessionNow.current === sessionId) {
        schedule()
      }
    },
    [sessionId, ownRead, schedule],
  )

  // A lesson with no parts has nothing to follow to.
  const shownParts =
    loaded.status === 'ready' && loaded.lesson.parts.length > 0
      ? loaded.lesson.parts
      : null
  const follow = useFollowTeacher({
    sessionId: session?.id,
    parts: shownParts,
    ended,
  })
  // A focused control must not stay under the follow bar (web-live-lesson R11-S21).
  const main = useRef<HTMLElement>(null)
  const fieldClear = useKeepFieldClear(main, TOUCH_RELEASE_EVENTS, 'controls')

  const running = session !== undefined && !ended
  const stream = useLiveStream(
    running ? `${SESSION_URL}/events` : null,
    {
      state: (data) => {
        follow.stateArrived(data)
        setTeacherConnected(data.presence.teacherConnected)
        if (data.sessionId !== session?.id) void readSession('again')
        trigger()
      },
      'state-changed': follow.stateChanged,
      'answer-updated': () => {
        updates.current += 1
        trigger()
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
  // Whichever of the hook and a re-read speaks last stands in the region.
  const [heard, setHeard] = useState('')
  if (heard !== stream.announcement) {
    setHeard(stream.announcement)
    setSaid({ text: stream.announcement, news: false })
  }

  useLayoutEffect(() => {
    if (!ended) return
    // A second session read still pending would replace the kept lesson.
    readSeq.current += 1
    // Nothing is read again from now on; a waiting or pending re-read is dropped.
    over.current = true
    cancel()
    reading.current?.abort()
    // The focused control went or is disabled with the end: the h1 takes focus.
    const active = document.activeElement
    if (!active || active === document.body || active.matches(':disabled')) {
      title.current?.focus()
    }
  }, [ended, cancel])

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
  const courseTypes = useCourseItemTypes(course?.targetLanguage)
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
    const message = t(
      loaded.status === 'failed' || loaded.reloadFailed
        ? 'studentLesson.loadFailed'
        : 'studentLesson.answersFailed',
    )
    // The kept lesson says why its fields are held; the session's "Try again" above it
    // replaces the lesson.
    if (again) return <StatusMessage tone="danger">{message}</StatusMessage>
    return (
      <ErrorWithRetry
        message={message}
        retryVariant="secondary"
        busy={retrying}
        retryRef={retryButton}
        onRetry={retry}
      />
    )
  }

  const page = (
    <Page
      layout="lesson"
      ref={main}
      onFocus={fieldClear.onFocus}
      onPointerDown={fieldClear.onPointerDown}
    >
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
          announcement={ended || lost ? '' : said.text}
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
                spaced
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
        store={store}
        held={ready?.answersFailed ?? false}
        generation={ready?.generation ?? 0}
        lang={lang}
        translation={translation}
        onReload={reload}
        recheck={recheck}
        probe={probe}
        onNotFound={notAvailable}
        onStoredChange={onStoredChange}
        readOnly={ended}
        onUnsavedChange={onUnsavedChange}
        readOwn={readOwn}
        anchorOf={anchorOf}
        current={follow.target}
        partExtra={(partId) =>
          follow.target?.kind === 'part' && follow.target.id === partId ? (
            <FollowMark kind="part">{t('live.follow.teacherHere')}</FollowMark>
          ) : null
        }
        itemBadge={(itemId) =>
          follow.target?.kind === 'item' && follow.target.id === itemId ? (
            <FollowMark kind="item">{t('live.follow.teacherHere')}</FollowMark>
          ) : null
        }
      />
      <LiveStatus message={follow.announcement} />
      {shownParts && !ended ? (
        <FollowBar
          following={follow.following}
          onFollowing={follow.setFollowing}
          away={follow.away}
          onGo={follow.goToTeacher}
        />
      ) : null}
    </Page>
  )
  return (
    <CourseItemTypesProvider value={courseTypes}>
      {page}
    </CourseItemTypesProvider>
  )
}
