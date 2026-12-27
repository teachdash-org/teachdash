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
import type { SentAnswer, StoredAnswer } from '../api/studentLessons'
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
import { useStudentLesson } from './useStudentLesson'

const SESSION_URL = 'student/live-session'
const noAnswers: ReadonlyMap<string, StoredAnswer> = new Map()
// Shorter than the limit of `apiRequest`: a hanging read holds the next ones until it ends.
const READ_TIMEOUT_MS = 10_000

// The text of what a teacher did between two reads of the answers, if anything. An own send
// changes `submittedAt`; an own removal is in `removed`. `saves` holds the saves that no read
// has covered: only a teacher adds a verdict or a comment to one.
function teacherChange(
  before: ReadonlyMap<string, StoredAnswer>,
  after: ReadonlyMap<string, StoredAnswer>,
  removed: ReadonlyMap<string, unknown>,
  saves: ReadonlyMap<string, string | null>,
) {
  let reviewed = [...saves].some(([itemId, submittedAt]) => {
    const now = after.get(itemId)
    return (
      now?.submittedAt === submittedAt &&
      Boolean(now.checkedAt || now.commentedAt)
    )
  })
  for (const [itemId, old] of before) {
    const now = after.get(itemId)
    if (!now) {
      if (!removed.has(itemId))
        return 'studentLesson.restart.item.done' as const
    } else if (
      now.submittedAt === old.submittedAt &&
      ((now.checkedAt !== null && now.checkedAt !== old.checkedAt) ||
        (now.commentedAt !== null && now.commentedAt !== old.commentedAt))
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
  // The items whose answer this tab is removing or has removed.
  const removed = useRef(new Map<string, { answered: boolean }>())
  // The items saved here that no applied read has covered yet, with the time of the save.
  const saves = useRef(new Map<string, string | null>())
  // By item, the saves that an applied read did not find.
  const [removedSaves, setRemovedSaves] = useState<ReadonlyMap<string, string>>(
    new Map(),
  )
  // The `answer-updated` events: all, and those an applied read has covered.
  const updates = useRef(0)
  const coveredUpdates = useRef(0)
  // The newest answers an applied re-read brought, and how many were applied.
  const appliedAnswers = useRef(noAnswers)
  const applies = useRef(0)
  // A lesson read holds these: an earlier removal is over, and they are no uncovered save.
  const onLoad = useCallback((answers: ReadonlyMap<string, StoredAnswer>) => {
    for (const itemId of answers.keys()) {
      if (removed.current.get(itemId)?.answered) removed.current.delete(itemId)
      saves.current.delete(itemId)
    }
  }, [])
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
    recordAnswer,
  } = useStudentLesson(courseId, lessonId, {
    titleRef: title,
    retryRef: retryButton,
    identity: session?.id,
    onGone: end,
    onLoad,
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
          saves.current.clear()
          removed.current.clear()
          updates.current = 0
          coveredUpdates.current = 0
          setRemovedSaves(new Map())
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
  // A trigger arrived during a read, or a read was dropped as older than an own change.
  const readAgain = useRef(false)
  // A trigger arrived during a load.
  const readAfterLoad = useRef(false)
  // The ended flag for what runs between renders.
  const over = useRef(false)
  // Counts what the frames stored themselves: an older read is dropped.
  const writes = useRef(0)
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
    const startedWrites = writes.current
    const startedUpdates = updates.current
    const outcome = await refreshAnswers({
      signal: controller.signal,
      stale: () => over.current || writes.current !== startedWrites,
      apply: (before, after) => {
        for (const [itemId, removal] of removed.current) {
          // Stored again after the removal: a later reset is the teacher's.
          if (removal.answered && after.has(itemId)) {
            removed.current.delete(itemId)
          }
        }
        // The read is newer than every save: a saved item that it lacks was reset by the
        // teacher, also when no read before it showed the entry.
        const gone = [...saves.current].filter(([itemId]) => !after.has(itemId))
        const uncovered = new Map(saves.current)
        saves.current.clear()
        appliedAnswers.current = after
        applies.current += 1
        if (gone.length > 0) {
          setRemovedSaves((earlier) => {
            const next = new Map(earlier)
            for (const [itemId, at] of gone) if (at) next.set(itemId, at)
            return next
          })
        }
        if (updates.current > coveredUpdates.current) {
          const key =
            gone.length > 0
              ? ('studentLesson.restart.item.done' as const)
              : teacherChange(before, after, removed.current, uncovered)
          if (key) setSaid({ text: t(key), news: true })
        }
        coveredUpdates.current = startedUpdates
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
    else if (writes.current !== startedWrites) readAgain.current = true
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
      writes.current += 1
      report(itemId, change)
    },
    [sessionId, report],
  )
  const onSaved = useCallback(
    (itemId: string, sent: SentAnswer) => {
      if (sessionNow.current !== sessionId) return
      writes.current += 1
      removed.current.delete(itemId)
      saves.current.set(itemId, sent.submittedAt)
    },
    [sessionId],
  )
  // A frame's own re-read. One that a re-read of the page has overtaken is not taken: the
  // frame gets the page's answers, and they are read once more. With no answer of the item
  // there the frame gets no read at all, so `removedSaves` makes it forget what it sent.
  const readOwn = useCallback(
    async (itemId: string, request: () => Promise<StoredAnswer[]>) => {
      const before = applies.current
      const all = await request()
      if (!mounted.current || sessionNow.current !== sessionId) return all
      if (applies.current !== before) {
        schedule()
        if (!appliedAnswers.current.has(itemId)) {
          throw new Error('overtaken by a read without the answer')
        }
        return [...appliedAnswers.current.values()]
      }
      const entry = all.find((answer) => answer.itemId === itemId)
      if (entry) removed.current.delete(itemId)
      recordAnswer(itemId, entry)
      return all
    },
    [sessionId, recordAnswer, schedule],
  )
  const onRemove = useCallback(
    (itemId: string, request: Promise<void>) => {
      if (sessionNow.current !== sessionId) return
      saves.current.delete(itemId)
      const removal = { answered: false }
      removed.current.set(itemId, removal)
      request.then(
        () => {
          removal.answered = true
        },
        () => {
          if (removed.current.get(itemId) === removal) {
            removed.current.delete(itemId)
          }
        },
      )
    },
    [sessionId],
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
  const courseTypes = useCourseItemTypes(course?.targetLanguage === null)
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

  return (
    <CourseItemTypesProvider value={courseTypes}>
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
          answers={ready?.answers ?? noAnswers}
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
          onSaved={onSaved}
          readOwn={readOwn}
          onRemove={onRemove}
          removedSaves={removedSaves}
          anchorOf={anchorOf}
          current={follow.target}
          partExtra={(partId) =>
            follow.target?.kind === 'part' && follow.target.id === partId ? (
              <FollowMark kind="part">
                {t('live.follow.teacherHere')}
              </FollowMark>
            ) : null
          }
          itemBadge={(itemId) =>
            follow.target?.kind === 'item' && follow.target.id === itemId ? (
              <FollowMark kind="item">
                {t('live.follow.teacherHere')}
              </FollowMark>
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
    </CourseItemTypesProvider>
  )
}
