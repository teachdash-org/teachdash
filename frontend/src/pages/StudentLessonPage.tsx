import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { translateStudentItem } from '../api/translate'
import { createVocabularyEntry } from '../api/vocabulary'
import { deleteLessonAnswers, type StoredAnswer } from '../api/studentLessons'
import { useAuth } from '../auth/AuthProvider'
import type { Lang } from '../items/registry'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { LessonFooter } from '../ui/LessonFooter'
import { LiveStatus } from '../ui/LiveStatus'
import { Page, PageIntro } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { TitleBar } from '../ui/TitleBar'
import { CourseItemTypesProvider } from '../items/wordlist/CourseItemTypesProvider'
import { useCourseItemTypes } from '../items/wordlist/termList'
import { ownLinkState } from './linkState'
import { StudentLessonParts } from './StudentLessonParts'
import { translationFor } from './translationFor'
import { useStudentLesson, type ReadyStudentLesson } from './useStudentLesson'
import { RestartDialog } from '../ui/RestartDialog'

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

// The lesson button shows while at least one stored answer is not locked (R9-S1): the read
// answers, as the frames have changed them since.
function hasRemovable(loaded: ReadyStudentLesson) {
  if (loaded.answersFailed || loaded.lesson.parts.length === 0) return false
  const ids = new Set([...loaded.answers.keys(), ...loaded.reported.keys()])
  return [...ids].some((id) => {
    const change = loaded.reported.get(id)
    if (change) return change === 'answered'
    return loaded.answers.get(id)?.locked === false
  })
}

const noAnswers: ReadonlyMap<string, StoredAnswer> = new Map()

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
  // The button that opened the lesson restart dialog, while the dialog is open.
  const [restartOpener, setRestartOpener] = useState<HTMLElement | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const intro = useRef<HTMLDivElement>(null)
  const {
    loaded,
    course,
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
  })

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
  const courseTypes = useCourseItemTypes(course?.targetLanguage === null)
  const heading =
    loaded.status === 'notFound'
      ? t('parts.pageTitleFallback')
      : (fromState.title ??
        (loaded.status === 'ready' && loaded.lesson.title !== ''
          ? loaded.lesson.title
          : t('parts.pageTitleFallback')))

  const ready = loaded.status === 'ready' ? loaded : undefined

  return (
    <CourseItemTypesProvider value={courseTypes}>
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
                <TextLink to={courseLink}>
                  {t('studentLesson.toCourse')}
                </TextLink>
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
        <StudentLessonParts
          courseId={courseId}
          lessonId={lessonId}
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
        />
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
    </CourseItemTypesProvider>
  )
}
