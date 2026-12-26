import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { ApiError } from '../api/client'
import { listMyCourses, type StudentCourse } from '../api/studentCourses'
import { translateStudentItem } from '../api/translate'
import { createVocabularyEntry } from '../api/vocabulary'
import {
  addWordlistWords,
  deleteItemAnswer,
  deleteLessonAnswers,
  getLesson,
  listAnswers,
  submitAnswer,
  type StoredAnswer,
  type LessonItem as LessonItemData,
  type StudentLessonView,
} from '../api/studentLessons'
import { useAuth } from '../auth/AuthProvider'
import type { Lang } from '../items/registry'
import { FrameBanner } from '../ui/AppFrame'
import { AnswerFrame, type StoredChange } from '../ui/AnswerFrame'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { LessonFooter } from '../ui/LessonFooter'
import { LessonItemView } from '../ui/LessonItemView'
import { WordlistActions } from '../items/wordlist/actions'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageIntro } from '../ui/Page'
import { Section } from '../ui/Section'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { TranslateProvider } from '../ui/TranslateProvider'
import { ownLinkState } from './linkState'
import { translationFor } from './translationFor'
import { RestartDialog } from '../ui/RestartDialog'
import { focusUnmoved } from '../ui/focusUnmoved'

// A title the course page passed in the navigation state: only a non-empty string counts.
function stateText(state: unknown, key: 'title' | 'courseTitle') {
  if (typeof state === 'object' && state !== null && key in state) {
    const value = (state as Record<string, unknown>)[key]
    return typeof value === 'string' && value !== '' ? value : undefined
  }
  return undefined
}

export function StudentLessonPage() {
  const { courseId = '', lessonId = '' } = useParams()
  // Another lesson is another page: nothing of the old one is kept.
  return (
    <Lesson
      key={`${courseId}/${lessonId}`}
      courseId={courseId}
      lessonId={lessonId}
    />
  )
}

type Loaded =
  | { status: 'loading' }
  | {
      status: 'ready'
      lesson: StudentLessonView
      // The stored answers by item id; empty when their read failed, and then the frames are
      // held (`answersFailed`, R4-S14).
      answers: ReadonlyMap<string, StoredAnswer>
      answersFailed: boolean
      // A new read remounts the frames, so the inputs show the stored answers again.
      generation: number
      // What the frames reported since this read (a send, a 409 lock, an item restart): the
      // lesson button reads it, the map above stays as read (design.md decision 6).
      reported: ReadonlyMap<string, StoredChange>
    }
  | { status: 'notFound' }
  | { status: 'failed' }

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

type Ready = Extract<Loaded, { status: 'ready' }>

// The lesson button shows while at least one stored answer is not locked (R9-S1): the read
// answers, as the frames have changed them since.
function hasRemovable(loaded: Ready) {
  if (loaded.answersFailed || loaded.lesson.parts.length === 0) return false
  const ids = new Set([...loaded.answers.keys(), ...loaded.reported.keys()])
  return [...ids].some((id) => {
    const change = loaded.reported.get(id)
    if (change) return change === 'answered'
    return loaded.answers.get(id)?.locked === false
  })
}

function Lesson({
  courseId,
  lessonId,
}: {
  courseId: string
  lessonId: string
}) {
  const { t, i18n } = useTranslation()
  const wide = useOutletContext<boolean>()
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  // Read once: the state of the link names the lesson and the course before anything loads.
  const [fromState] = useState(() => {
    const own = ownLinkState(location.state, userId)
    return {
      title: stateText(own, 'title'),
      courseTitle: stateText(own, 'courseTitle'),
    }
  })
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })
  const [course, setCourse] = useState<StudentCourse>()
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  // `pressed` marks the load of a "Try again", which leaves a focus the student has moved.
  const [settled, setSettled] = useState<{
    to: 'title' | 'retry'
    pressed: boolean
  }>()
  // The button that opened the lesson restart dialog, while the dialog is open.
  const [restartOpener, setRestartOpener] = useState<HTMLElement | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)

  // The lesson and the answers are read together: nothing shows before both have answered, so
  // no empty input is filled afterwards (R3-S8). A 404 of either is "not available" (R3-S9).
  // A failed answers read with a good lesson still shows the lesson; the frames that hold it
  // belong to the answer frame (tasks 4.1, 4.2).
  const load = useCallback(
    async (isRetry: boolean, pressed = false) => {
      const seq = ++loadSeq.current
      if (isRetry) setRetrying(true)
      const current = () => mounted.current && seq === loadSeq.current
      const [lesson, answers] = await Promise.allSettled([
        getLesson(courseId, lessonId),
        listAnswers(courseId, lessonId),
      ])
      if (!current()) return
      const gone =
        (lesson.status === 'rejected' && isNotFound(lesson.reason)) ||
        (answers.status === 'rejected' && isNotFound(answers.reason))
      if (gone) {
        setLoaded({ status: 'notFound' })
      } else if (lesson.status === 'rejected') {
        setLoaded({ status: 'failed' })
      } else {
        setLoaded((before) => ({
          status: 'ready',
          lesson: lesson.value,
          answersFailed: answers.status === 'rejected',
          generation: before.status === 'ready' ? before.generation + 1 : 0,
          reported: new Map(),
          answers: new Map(
            answers.status === 'fulfilled'
              ? answers.value.map((answer) => [answer.itemId, answer])
              : [],
          ),
        }))
      }
      setRetrying(false)
      const failedAgain =
        !gone && (lesson.status === 'rejected' || answers.status === 'rejected')
      setSettled(
        isRetry ? { to: failedAgain ? 'retry' : 'title', pressed } : undefined,
      )
    },
    [courseId, lessonId],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  // The courses lookup gives the content language and the course title; it never holds the
  // page and its failure shows nothing (R3-S6).
  useEffect(() => {
    const controller = new AbortController()
    listMyCourses(controller.signal)
      .then((courses) => setCourse(courses.find((c) => c.id === courseId)))
      .catch(() => undefined)
    return () => controller.abort()
  }, [courseId])

  useLayoutEffect(() => {
    if (!settled) return
    // A removed button has no ref and left focus on <body>, so it counts as unmoved.
    if (settled.pressed && !focusUnmoved(retryButton.current)) return
    if (settled.to === 'title') title.current?.focus()
    // A lesson with no parts has no button, also when its answers read failed.
    else (retryButton.current ?? title.current)?.focus()
  }, [settled])

  // The not-available state from inside a frame (a 404 of a re-read): focus to the h1.
  const notAvailable = useCallback(() => {
    if (!mounted.current) return
    loadSeq.current += 1
    setLoaded({ status: 'notFound' })
    title.current?.focus()
  }, [])

  // After a 404 on send: the lesson is read again; only a 404 of it is a closed lesson.
  const probe = useCallback(async () => {
    try {
      await getLesson(courseId, lessonId)
    } catch (failure) {
      if (isNotFound(failure)) {
        notAvailable()
        return 'gone' as const
      }
      return 'failed' as const
    }
    return 'there' as const
  }, [courseId, lessonId, notAvailable])

  // Only a 404 of the lesson is a closed lesson; any other failure counts as "there".
  const recheck = useCallback(async () => {
    return (await probe()) === 'gone' ? ('gone' as const) : ('there' as const)
  }, [probe])

  const reload = useCallback(() => {
    setSettled(undefined)
    return load(true)
  }, [load])

  // Both "Try again" buttons of the page.
  function retry() {
    setSettled(undefined)
    void load(true, true)
  }

  // A frame's stored answer changed: the page keeps no read of its own.
  const report = useCallback((itemId: string, change: StoredChange) => {
    setLoaded((before) =>
      before.status === 'ready'
        ? {
            ...before,
            reported: new Map(before.reported).set(itemId, change),
          }
        : before,
    )
  }, [])

  // The dialog is gone, with its focus return, before the read starts: the focus the read
  // sets on the h1 or on "Try again" is the last.
  function closeRestart() {
    flushSync(() => setRestartOpener(null))
  }

  // The lesson delete answered 204: the answers are read again, the frames start from them.
  function restarted() {
    closeRestart()
    setAnnouncement(t('studentLesson.restart.lesson.done'))
    void reload()
  }

  // A 404 on the lesson delete: a lesson that is there is read again as "Reload" does.
  async function missing() {
    const state = await probe()
    if (state === 'failed') return false
    closeRestart()
    if (state === 'there') await reload()
    return true
  }

  const uiLanguage = i18n.resolvedLanguage ?? i18n.language
  const lang: Lang =
    course?.targetLanguage ?? course?.instructionLanguage ?? uiLanguage
  const courseTitle =
    fromState.courseTitle ?? course?.title ?? t('lessons.pageTitleFallback')
  const courseLink = `/student/courses/${encodeURIComponent(courseId)}`
  const translation = translationFor(
    course?.targetLanguage,
    auth.status === 'user' ? auth.user.nativeLanguage : undefined,
    {
      translate: (itemId, selection, context, signal) =>
        translateStudentItem(
          courseId,
          lessonId,
          itemId,
          { selection, context },
          signal,
        ),
      addToDictionary: (entry) =>
        createVocabularyEntry({ courseId, lessonId, ...entry }),
    },
  )
  const heading =
    loaded.status === 'notFound'
      ? t('parts.pageTitleFallback')
      : (fromState.title ??
        (loaded.status === 'ready' && loaded.lesson.title !== ''
          ? loaded.lesson.title
          : t('parts.pageTitleFallback')))

  function renderItem(
    item: LessonItemData,
    answers: ReadonlyMap<string, StoredAnswer>,
    held: boolean,
  ) {
    return (
      // a word list offers its add actions here, not in the teacher's preview
      <WordlistActions
        key={item.id}
        value={{
          add: (words) => addWordlistWords(courseId, lessonId, item.id, words),
          reload,
        }}
      >
        <LessonItemView
          itemId={item.id}
          type={item.type}
          title={item.title}
          lang={lang}
          source={{ content: item.content }}
          // An entry with an `AnswerResult` is answerable: its form is the answer frame.
          frame={(entry) => (
            <AnswerFrame
              entry={entry}
              itemId={item.id}
              content={item.content}
              lang={lang}
              title={item.title}
              stored={answers.get(item.id)}
              send={(itemId, body) =>
                submitAnswer(courseId, lessonId, itemId, body)
              }
              remove={(itemId) => deleteItemAnswer(courseId, lessonId, itemId)}
              reread={() => listAnswers(courseId, lessonId)}
              held={held}
              recheck={recheck}
              probe={probe}
              onNotFound={notAvailable}
              onReload={reload}
              onStoredChange={report}
            />
          )}
        />
      </WordlistActions>
    )
  }

  return (
    <Page layout="lesson">
      {wide ? (
        <BackLink to={courseLink}>
          {t('studentLesson.back', { course: courseTitle })}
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
                label: courseTitle,
                onClick: () => void navigate(courseLink),
                avoidBelow: intro,
              }
        }
      />
      <PageIntro ref={intro}>
        <FrameBanner />
        <LiveStatus message={announcement} />
        {loaded.status === 'notFound' ? (
          <>
            <StatusMessage tone="danger">
              {t('studentLesson.notFound')}
            </StatusMessage>
            <Text>
              <TextLink to={courseLink}>{t('studentLesson.toCourse')}</TextLink>
            </Text>
          </>
        ) : loaded.status === 'failed' ? (
          <ErrorWithRetry
            message={t('studentLesson.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={retry}
          />
        ) : loaded.status === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : loaded.lesson.parts.length === 0 ? (
          <Text>{t('studentLesson.empty')}</Text>
        ) : loaded.answersFailed ? (
          <ErrorWithRetry
            message={t('studentLesson.answersFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={retry}
          />
        ) : null}
      </PageIntro>
      <TranslateProvider translation={translation}>
        {loaded.status === 'ready'
          ? loaded.lesson.parts.map((part) => (
              <Section
                key={`${loaded.generation}/${part.id}`}
                title={part.title}
              >
                {part.items.length === 0 ? (
                  <Text>{t('studentLesson.partEmpty')}</Text>
                ) : (
                  part.items.map((item) =>
                    renderItem(item, loaded.answers, loaded.answersFailed),
                  )
                )}
              </Section>
            ))
          : null}
      </TranslateProvider>
      {loaded.status === 'ready' && hasRemovable(loaded) ? (
        <LessonFooter>
          <Button
            variant="muted"
            onClick={(event) => {
              setAnnouncement('')
              setRestartOpener(event.currentTarget)
            }}
          >
            {t('studentLesson.restart.lesson.action')}
          </Button>
        </LessonFooter>
      ) : null}
      {restartOpener ? (
        <RestartDialog
          kind="lesson"
          opener={restartOpener}
          fallbackFocus={title}
          request={() => deleteLessonAnswers(courseId, lessonId)}
          onCancel={() => setRestartOpener(null)}
          onDone={restarted}
          onMissing={missing}
        />
      ) : null}
    </Page>
  )
}
