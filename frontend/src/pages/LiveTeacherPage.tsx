import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useOutletContext, useParams } from 'react-router'
import { ApiError } from '../api/client'
import {
  endLiveSession,
  getLiveSession,
  type LiveParticipant,
  type LiveSession,
} from '../api/liveSessions'
import { useLiveStream } from '../api/useLiveStream'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { FollowActions, FollowHead, FollowHidden } from '../ui/FollowActions'
import { focusUnmoved } from '../ui/focusUnmoved'
import { HomeworkLayout } from '../ui/HomeworkLayout'
import { LiveHead } from '../ui/LiveHead'
import { LiveItemTools } from '../ui/LiveItemTools'
import { LiveParticipants } from '../ui/LiveParticipants'
import { LiveStatus } from '../ui/LiveStatus'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { CourseItemTypesProvider } from '../items/wordlist/CourseItemTypesProvider'
import { useCourseItemTypes } from '../items/wordlist/termList'
import { ConfirmCloseDialog } from './CloseAllLessonsDialog'
import { LessonParts } from './LessonParts'
import { LiveAddStudentsDialog } from './LiveAddStudentsDialog'
import { countAnswers, nothingCounted, numberItems } from './liveAnswerCounts'
import { LiveStudentAnswers } from './LiveStudentAnswers'
import { useDraftLeaveGuard, useUnsavedDrafts } from './useDraftGuard'
import { useLessonPreview } from './useLessonPreview'
import { useLiveFollow } from './useLiveFollow'
import { mergeNames, useLiveMembers } from './useLiveMembers'
import { useLiveAnswers, type SessionCheck } from './useLiveAnswers'

export function LiveTeacherPage() {
  const { sessionId = '' } = useParams()
  // Another session is another page: nothing of the old one is kept.
  return <Live key={sessionId} sessionId={sessionId} />
}

type Read =
  | { status: 'loading' }
  | { status: 'failed'; retrying: boolean }
  | { status: 'notFound' }
  | { status: 'ready'; session: LiveSession }

// The teacher's page of a live lesson (web-live-lesson R2, R3). One tree serves every state, so
// the h1 is never remounted.
function Live({ sessionId }: { sessionId: string }) {
  const { t, i18n } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const [read, setRead] = useState<Read>({ status: 'loading' })
  // Set by a read of a running session and kept after its end, so the title stays known.
  const [lesson, setLesson] = useState<{ courseId: string; lessonId: string }>()
  // Latched: the stream's url goes null with it, which resets the stream's own status.
  const [ended, setEnded] = useState(false)
  // The newly sent answers, announced in a region of their own (R8); '' for none.
  const [answerNews, setAnswerNews] = useState('')
  // Counts the answers that may have removed the focused element: a retry has taken the
  // "Try again" button away, a second read that says 404 the whole running page.
  const [refocus, setRefocus] = useState(0)
  // The "End live lesson" button while its confirmation is open.
  const [ending, setEnding] = useState<HTMLElement | null>(null)
  // The "Add students" button while its dialog is open.
  const [adding, setAdding] = useState<HTMLElement | null>(null)
  // The participant whose answers are open; the name outlives their place in the list. `kept`
  // is set when the session ended or they left while the panel held typed text.
  const [selected, setSelected] = useState<{
    studentId: string
    name: string
    kept?: 'ended' | 'left'
  } | null>(null)
  // Whose row the list is to focus as it comes back; after a leave only if the focus was in
  // the panel.
  const [returnTo, setReturnTo] = useState<{
    studentId: string
    left: boolean
  }>()
  const panelHadFocus = useRef(false)
  const onPanelRemoved = useCallback((hadFocus: boolean) => {
    panelHadFocus.current = hadFocus
  }, [])
  // The answers with typed text that leaving would lose.
  const { drafts, unsaved, onUnsaved } = useUnsavedDrafts()
  const ownEnd = useRef(false)
  const title = useRef<HTMLHeadingElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const { guard, dialog } = useDraftLeaveGuard(unsaved, title)
  const headings = useRef(new Map<string, HTMLHeadingElement>())
  const mounted = useRef(false)
  const readSeq = useRef(0)

  // Only the newest read may change the page. `again` is the read that follows a state of
  // another session: its failure, other than a 404, changes nothing.
  const load = useCallback(
    async (kind: 'first' | 'retry' | 'again') => {
      const seq = ++readSeq.current
      const stale = () => !mounted.current || seq !== readSeq.current
      let session: LiveSession
      try {
        session = await getLiveSession(sessionId)
      } catch (error) {
        if (stale()) return
        if (error instanceof ApiError && error.status === 404) {
          setRead({ status: 'notFound' })
          if (kind !== 'first') setRefocus((count) => count + 1)
        } else if (kind !== 'again') {
          setRead({ status: 'failed', retrying: false })
        }
        return
      }
      if (stale()) return
      setRead({ status: 'ready', session })
      if (session.endedAt === null) {
        const { courseId, lessonId } = session
        setLesson({ courseId, lessonId })
      } else {
        setEnded(true)
      }
      if (kind === 'retry') setRefocus((count) => count + 1)
    },
    [sessionId],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load('first')
    return () => {
      mounted.current = false
    }
  }, [load])

  useLayoutEffect(() => {
    if (refocus && focusUnmoved(null)) title.current?.focus()
  }, [refocus])

  const session = read.status === 'ready' ? read.session : undefined
  const running = session !== undefined && !ended
  const sessionUrl = `teacher/live-sessions/${encodeURIComponent(sessionId)}`
  const preview = useLessonPreview(
    lesson?.courseId ?? null,
    lesson?.lessonId ?? '',
  )
  const focusPart = useCallback((partId: string) => {
    headings.current.get(partId)?.focus()
  }, [])
  const follow = useLiveFollow({
    sessionId,
    ended,
    onEnded: () => setEnded(true),
    title,
    rereadHidden: preview.rereadHidden,
    focusPart,
  })
  // The session read after a 404 of an answers read: the store shares one among those that
  // arrive together.
  const checkSession = useCallback(
    async (signal: AbortSignal): Promise<SessionCheck> => {
      const seq = ++readSeq.current
      let session: LiveSession
      try {
        session = await getLiveSession(sessionId, signal)
      } catch (error) {
        if (signal.aborted) throw error
        if (!(error instanceof ApiError && error.status === 404)) throw error
        setEnded(true)
        return 'ended'
      }
      signal.throwIfAborted()
      // A read that started later has the last word.
      const applied = seq === readSeq.current
      if (applied) setRead({ status: 'ready', session })
      if (session.endedAt !== null) {
        setEnded(true)
        return 'ended'
      }
      // Not applied: it says nothing about who was added since it started.
      if (!applied) throw new Error('A newer session read has started')
      return session.participants.map(({ studentId }) => studentId)
    },
    [sessionId],
  )

  // A session read that started before this does not apply: it would take names away.
  const addNames = useCallback((names: readonly LiveParticipant[]) => {
    readSeq.current += 1
    setRead((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            session: {
              ...current.session,
              participants: mergeNames(current.session.participants, names),
            },
          }
        : current,
    )
  }, [])
  const members = useLiveMembers({
    running,
    sessionId,
    names: session?.participants ?? [],
    onNames: addNames,
    checkSession,
  })
  const { marks, participants } = members

  const courseTypes = useCourseItemTypes(preview.targetLanguage)
  const numbered = numberItems(preview.parts, courseTypes.types)
  const studentIds = participants.map(({ studentId }) => studentId)
  const answers = useLiveAnswers({
    courseId: lesson?.courseId ?? '',
    lessonId: lesson?.lessonId ?? '',
    studentIds,
    enabled: numbered.size > 0,
    nothingCounted: nothingCounted(preview.parts, numbered),
    ended,
    checkSession,
    onNewAnswers: announceAnswers,
  })
  // Only an item the page numbers is named: a hidden one is not.
  function announceAnswers(studentId: string, itemIds: string[]) {
    const items = itemIds.flatMap((id) => numbered.get(id) ?? [])
    const name = participants.find((each) => each.studentId === studentId)?.name
    if (items.length === 0 || name === undefined) return
    const [{ partId, number }] = items
    setAnswerNews(
      items.length === 1
        ? t('live.answers.announce', {
            name,
            n: number,
            part: preview.parts.find(({ part }) => part.id === partId)!.part
              .title,
          })
        : t('live.answers.announceMany', { name, count: items.length }),
    )
  }
  // With no participant there is nothing to count, and no number either.
  const counts =
    numbered.size > 0 && studentIds.length > 0
      ? countAnswers(numbered, studentIds, answers.entries)
      : undefined

  const { status, announcement } = useLiveStream(
    running ? `${sessionUrl}/events` : null,
    {
      state: (data) => {
        if (data.sessionId !== session?.id) {
          void load('again')
          return
        }
        follow.apply(data)
        answers.start()
        members.state(data.presence.participants ?? [])
      },
      'state-changed': follow.apply,
      'answer-saved': ({ studentId, itemId }) => {
        // Emptied first, so that the same text is read again.
        setAnswerNews('')
        answers.saved(studentId, itemId)
      },
      'presence-changed': (data) => {
        if (!('studentId' in data)) return
        members.presenceChanged(data.studentId, data.connected)
      },
      'participant-added': ({ studentId }) => members.added(studentId),
      'participant-removed': ({ studentId }) => members.removed(studentId),
    },
    { sessionUrl, onLost: answers.start, onRestored: answers.restore },
  )
  if (status === 'ended' && !ended) setEnded(true)
  const lost = status === 'lost'

  // At the end of the session, or as the open participant leaves the list, the panel stays
  // only for typed text that would be lost (R3, R9).
  const listed = participants.some(
    (each) => each.studentId === selected?.studentId,
  )
  if (selected && !selected.kept && (ended || (session && !listed))) {
    const kept = ended ? 'ended' : 'left'
    if (unsaved) {
      setSelected({ ...selected, kept })
    } else {
      setSelected(null)
      if (kept === 'left') {
        setReturnTo({ studentId: selected.studentId, left: true })
        setAnswerNews(t('live.answers.left', { name: selected.name }))
      }
    }
  }

  function sidePanel() {
    if (selected && lesson && (running || selected.kept)) {
      const { studentId, name } = selected
      return (
        <LiveStudentAnswers
          key={studentId}
          studentId={studentId}
          name={name}
          entry={answers.entries.get(studentId)}
          numbered={numbered}
          parts={preview.parts}
          courseId={lesson.courseId}
          lessonId={lesson.lessonId}
          lang={preview.contentLanguage ?? ''}
          drafts={drafts}
          onUnsaved={onUnsaved}
          watch={answers.watch}
          reread={answers.reread}
          onRetry={(id) => void answers.retry(id)}
          left={selected.kept === 'left' && !listed}
          onRemoved={onPanelRemoved}
          onBack={(opener) =>
            guard.leave(() => {
              setReturnTo({ studentId, left: false })
              setSelected(null)
              // With no list to come back to, the h1 takes the focus.
              setRefocus((count) => count + 1)
            }, opener)
          }
        />
      )
    }
    if (!running) return undefined
    return (
      <LiveParticipants
        participants={participants.map((each) => ({
          ...each,
          answers: counts?.students.get(each.studentId),
        }))}
        returnTo={returnTo?.studentId}
        returnOnlyIf={returnTo?.left ? panelHadFocus : undefined}
        onAdd={(button) => {
          // Emptied, so that the same count is read again (R17-S23).
          setAnswerNews('')
          setAdding(button)
        }}
        onOpen={(studentId, name) => {
          // Emptied, so that the same text is read again later.
          setAnswerNews('')
          setSelected({ studentId, name })
        }}
        onRetry={(studentId) => void answers.retry(studentId)}
      />
    )
  }

  // The end of a running page. Focus goes to the h1 after an own end, and when the end has
  // removed the focused element (it is then on <body>); else it stays. `lesson` is unset for
  // a session that had already ended when it was read.
  const wasRunning = lesson !== undefined
  useLayoutEffect(() => {
    if (!ended || !wasRunning) return
    if (ownEnd.current || document.activeElement === document.body) {
      title.current?.focus()
    }
  }, [ended, wasRunning])

  // A 404 means the lesson was deleted meanwhile: the session is over too. Any other
  // failure is the dialog's error.
  async function end() {
    try {
      await endLiveSession(sessionId)
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error
    }
    ownEnd.current = true
    setEnded(true)
  }

  // A successful retry of the lesson or of a part has removed the pressed button.
  const { focus } = preview
  useLayoutEffect(() => {
    if (!focus || !focusUnmoved(null)) return
    if (focus.target === 'page') title.current?.focus()
    else headings.current.get(focus.partId)?.focus()
  }, [focus])

  const notFound = read.status === 'notFound'
  const heading =
    (notFound ? undefined : preview.lessonTitle) ?? t('live.title')
  const lessonName = preview.lessonTitle ?? t('parts.pageTitleFallback')
  const lessonHref = session
    ? `/teacher/courses/${encodeURIComponent(session.courseId)}/lessons/${encodeURIComponent(session.lessonId)}`
    : ''
  const toLesson = () => void navigate(lessonHref)
  function lessonArea() {
    return (
      <>
        {preview.page === 'ready' && preview.parts.length > 0 ? (
          <Text>{t('live.localOnly')}</Text>
        ) : null}
        {preview.page === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : preview.page === 'failed' ? (
          <ErrorWithRetry
            message={t('parts.loadFailed')}
            retryVariant="secondary"
            busy={preview.retrying}
            onRetry={() => void preview.retry()}
          />
        ) : preview.page === 'notFound' ? (
          <StatusMessage tone="danger">
            {t('parts.lessonNotFound')}
          </StatusMessage>
        ) : preview.parts.length === 0 ? (
          <Text>{t('studentLesson.empty')}</Text>
        ) : (
          <LessonParts
            parts={preview.parts}
            lang={preview.contentLanguage ?? ''}
            headingRef={(partId, element) => {
              if (element) headings.current.set(partId, element)
              else headings.current.delete(partId)
            }}
            onRetryPart={(partId) => void preview.retryPart(partId)}
            currentPartId={follow.shown?.partId}
            currentItemId={follow.shown?.itemId}
            partExtra={(partId, hiddenMarkId) =>
              hiddenMarkId ? (
                <FollowHidden
                  id={hiddenMarkId}
                  mark={t('parts.hidden.mark')}
                  error={follow.hiddenError(partId)}
                />
              ) : (
                <FollowActions
                  {...follow.partRow(preview.parts, partId)}
                  onPress={follow.press}
                />
              )
            }
            itemBefore={(item, partId) => (
              <FollowActions
                {...follow.itemRow(preview.parts, partId, item.id)}
                onPress={follow.press}
              />
            )}
            itemExtra={(item) => {
              const count = counts?.items.get(item.id)
              return count ? (
                <LiveItemTools {...count} participants={studentIds.length} />
              ) : null
            }}
          />
        )}
      </>
    )
  }

  const page = (
    <HomeworkLayout
      head={
        <>
          {running && wide ? (
            <BackLink
              to={lessonHref}
              onClick={(event) => void guard.guardClick(event, toLesson)}
            >
              {t('lessonPreview.back', { lesson: lessonName })}
            </BackLink>
          ) : null}
          <TitleBar
            title={heading}
            reading
            titleRef={title}
            back={
              running && !wide
                ? {
                    label: preview.courseTitle ?? t('tree.course'),
                    target: lessonName,
                    onClick: (event: MouseEvent<HTMLButtonElement>) =>
                      guard.leave(toLesson, event.currentTarget),
                    avoidBelow: head,
                  }
                : undefined
            }
          />
          <LiveHead
            ref={head}
            error={notFound ? t('live.notFound') : undefined}
            notice={ended ? t('live.ended') : lost ? announcement : null}
            // Each text stands in one region only.
            announcement={ended || lost ? '' : announcement}
            answerAnnouncement={ended ? '' : answerNews}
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
              !running
                ? undefined
                : marks === null
                  ? null
                  : t('live.connectedCount', {
                      connected: participants.filter((each) => each.connected)
                        .length,
                      count: participants.length,
                    })
            }
            action={
              running ? (
                <FollowHead
                  {...follow.head}
                  clearElement={follow.clearElement}
                  onPress={follow.press}
                >
                  <Button
                    variant="secondary"
                    onClick={(event) => setEnding(event.currentTarget)}
                  >
                    {t('live.end.action')}
                  </Button>
                </FollowHead>
              ) : undefined
            }
          />
          <LiveStatus message={running ? follow.announcement : ''} />
        </>
      }
      panel={read.status === 'ready' ? sidePanel() : undefined}
    >
      {read.status === 'loading' ? (
        <Text>{t('ui.loading')}</Text>
      ) : read.status === 'failed' ? (
        <ErrorWithRetry
          message={t('live.loadFailed')}
          retryVariant="secondary"
          busy={read.retrying}
          onRetry={() => {
            setRead({ status: 'failed', retrying: true })
            void load('retry')
          }}
        />
      ) : read.status === 'notFound' ? (
        <Text>
          <TextLink to="/teacher">{t('lessons.toCourses')}</TextLink>
        </Text>
      ) : ended ? (
        <Text>
          <TextLink
            to={lessonHref}
            onClick={(event) => void guard.guardClick(event, toLesson)}
          >
            {t('live.toLesson')}
          </TextLink>
        </Text>
      ) : (
        lessonArea()
      )}
      {dialog}
      {/* The page stops running: the dialog goes, and a late answer with it. */}
      {adding && running && lesson ? (
        <LiveAddStudentsDialog
          sessionId={sessionId}
          courseId={lesson.courseId}
          lessonId={lesson.lessonId}
          courseHref={`/teacher/courses/${encodeURIComponent(lesson.courseId)}`}
          members={
            new Set(
              marks?.keys() ??
                session.participants.map(({ studentId }) => studentId),
            )
          }
          mark={members.mark}
          applyAnswer={members.applyAnswer}
          checkSession={checkSession}
          onEnded={() => setEnded(true)}
          onAdded={(count) => {
            setAdding(null)
            setAnswerNews(t('live.add.done', { count }))
          }}
          onCancel={() => setAdding(null)}
          opener={adding}
          fallbackFocus={title}
        />
      ) : null}
      {/* An end from elsewhere removes the dialog, and its request's late answer with it. */}
      {ending && running ? (
        <ConfirmCloseDialog
          title={t('live.end.title')}
          body={t('live.end.body')}
          keepLabel={t('live.end.keep')}
          confirmLabel={t('live.end.confirm')}
          confirmingLabel={t('live.end.confirming')}
          opener={ending}
          fallbackFocus={title}
          onCancel={() => setEnding(null)}
          onConfirm={end}
        />
      ) : null}
    </HomeworkLayout>
  )
  return (
    <CourseItemTypesProvider value={courseTypes}>
      {page}
    </CourseItemTypesProvider>
  )
}
