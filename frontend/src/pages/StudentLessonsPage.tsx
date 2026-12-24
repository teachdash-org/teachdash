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
import { ApiError, errorMessage } from '../api/client'
import { listCourseStudents } from '../api/courseStudents'
import {
  closeAllLessons,
  closeLesson,
  closeLessonForAll,
  listStudentLessons,
  openAllLessons,
  openLesson,
  openLessonForAll,
  type StudentLesson,
} from '../api/lessonAccess'
import {
  getStudentProgressForTeacher,
  type TeacherProgress,
} from '../api/progress'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { Button } from '../ui/Button'
import { ButtonLink } from '../ui/ButtonLink'
import { ButtonRow } from '../ui/ButtonRow'
import {
  CellHiddenText,
  DataTable,
  DataTableRow,
  type DataTableColumn,
} from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { ProgressCounts } from '../ui/ProgressCounts'
import { ProgressTotal } from '../ui/ProgressTotal'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { AllStudentsDialog } from './AllStudentsDialog'
import { CloseAllLessonsDialog } from './CloseAllLessonsDialog'
import { ownLinkState } from './linkState'

// The link on the course page passes the student's name and the course title in the state, so
// the h1 and the back label exist at navigation time. Anything else in the state is ignored.
function stateString(state: unknown, key: 'title' | 'courseTitle') {
  const value = (state as Record<string, unknown> | null)?.[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

// The one status line above the table: a press in flight, its answer, or a failure.
type Status =
  | { kind: 'pending'; action: 'opening' | 'closing'; title: string }
  | { kind: 'opened' | 'closed'; title: string }
  | { kind: 'openedForAll' | 'closedForAll'; title: string }
  | { kind: 'gone' }
  | { kind: 'error'; message: string }
  | { kind: 'openingAll' | 'allOpened' | 'allClosed' }

// The alert of a bulk action, between the status line and the table: the call failed (its
// retry sends it again), or it was saved and the list could not be read (its retry only reads,
// and until then the rows are stale, so every access button is locked).
type BulkAlert = { kind: 'call'; message: string } | { kind: 'reload' }

// The statuses of a bulk action name no lesson.
const bulkStatusKeys = {
  openingAll: 'lessonAccess.openAll.pending',
  allOpened: 'lessonAccess.openAll.done',
  allClosed: 'lessonAccess.closeAll.done',
} as const

// Where focus goes: a lesson's row button, or the h1 when `row` is undefined.
type RowFocus = { row?: string }

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

export function StudentLessonsPage() {
  const { courseId = '', studentId = '' } = useParams()
  // A new course or student id starts a fresh page state.
  return (
    <LessonsView
      key={`${courseId}/${studentId}`}
      courseId={courseId}
      studentId={studentId}
    />
  )
}

function LessonsView({
  courseId,
  studentId,
}: {
  courseId: string
  studentId: string
}) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const wide = useOutletContext<boolean>()
  const columns = [
    {
      header: t('lessonAccess.columns.title'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('lessonAccess.columns.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]
  const [lessons, setLessons] = useState<StudentLesson[]>()
  // The name the course's students list gave, when the link carried none.
  const [found, setFound] = useState<string>()
  const [loadError, setLoadError] = useState(false)
  const [notAssigned, setNotAssigned] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
  const retryButton = useRef<HTMLButtonElement>(null)
  const [status, setStatus] = useState<Status>()
  // True while a press runs: every access button is aria-disabled (never natively disabled, so
  // focus stays), and the ref ignores a press that arrives before the state has rendered.
  const [busy, setBusy] = useState(false)
  const actionLock = useRef(false)
  const rowButtons = useRef(new Map<string, HTMLButtonElement>())
  const [bulkAlert, setBulkAlert] = useState<BulkAlert>()
  const [bulkRetrying, setBulkRetrying] = useState(false)
  const bulkRetry = useRef<HTMLButtonElement>(null)
  const stale = bulkAlert?.kind === 'reload'
  const locked = busy || stale
  // The "Close all" button while its confirmation is open.
  const [closeAllOpener, setCloseAllOpener] = useState<HTMLElement>()
  // The lesson of the open "All students" dialog, and the row button that opened it.
  const [allStudents, setAllStudents] = useState<{
    lesson: StudentLesson
    opener: HTMLElement
  }>()
  const allStudentsButtons = useRef(new Map<string, HTMLButtonElement>())
  // Where focus goes once a bulk action has settled, unless the person has moved it from the
  // control that started it. A passive effect, so it runs after a closing dialog has given
  // focus back to its opener. A `row` is that lesson's "All students".
  const [bulkFocus, setBulkFocus] = useState<{
    from: Element | null
    to: 'title' | 'retry' | RowFocus
  }>()
  // Where focus goes after the next render. A new object each time, so an equal target still
  // runs.
  const [focusRequest, setFocusRequest] = useState<RowFocus>()
  const content = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)
  // The progress has its own request and sequence: it never changes the list's states. It is
  // shown only while the table is.
  const [progress, setProgress] = useState<
    | { kind: 'loading' }
    | { kind: 'ready'; data: TeacherProgress }
    | { kind: 'failed' }
  >({ kind: 'loading' })
  const [progressRetrying, setProgressRetrying] = useState(false)
  const [progressSettled, setProgressSettled] = useState<'title' | 'retry'>()
  const progressRetry = useRef<HTMLButtonElement>(null)
  const progressSeq = useRef(0)
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  const linkState = ownLinkState(location.state, userId)
  const fromState = stateString(linkState, 'title')
  const courseTitle = stateString(linkState, 'courseTitle')

  // The lessons and, when the link carried no name, the course's students load together, and
  // the page stays in the loading state until both have answered, so no row is live without
  // the student's name. A 404 of either one, or a students list without the student, is the
  // not-assigned state; any other failure is the load error. Only the newest load may change
  // the state, and none after unmount.
  const load = useCallback(
    async (isRetry: boolean) => {
      const seq = ++loadSeq.current
      if (isRetry) {
        setRetrying(true)
      }
      const [list, students] = await Promise.allSettled([
        listStudentLessons(courseId, studentId),
        fromState === undefined
          ? listCourseStudents(courseId)
          : Promise.resolve(undefined),
      ])
      if (!mounted.current || seq !== loadSeq.current) {
        return
      }
      const entry =
        students.status === 'fulfilled'
          ? students.value?.find((student) => student.id === studentId)
          : undefined
      const missing =
        fromState === undefined &&
        students.status === 'fulfilled' &&
        entry === undefined
      const gone =
        (list.status === 'rejected' && isNotFound(list.reason)) ||
        (students.status === 'rejected' && isNotFound(students.reason)) ||
        missing
      const failed =
        list.status === 'rejected' || students.status === 'rejected'
      setRetrying(false)
      if (entry) {
        setFound(entry.name)
      }
      if (gone) {
        setNotAssigned(true)
        setLoadError(false)
        setLessons(undefined)
      } else if (failed) {
        setLoadError(true)
      } else if (list.status === 'fulfilled') {
        setLessons(list.value)
        setLoadError(false)
        setNotAssigned(false)
      }
      setSettled(isRetry ? (!gone && failed ? 'retry' : 'title') : undefined)
    },
    [courseId, studentId, fromState],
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
  // retry (`restart`) or alone with its own retry. Only the newest answer counts.
  const loadProgress = useCallback(
    async (isRetry: boolean) => {
      const seq = ++progressSeq.current
      if (isRetry) {
        setProgressRetrying(true)
      }
      let next: typeof progress
      try {
        next = {
          kind: 'ready',
          data: await getStudentProgressForTeacher(courseId, studentId),
        }
      } catch {
        next = { kind: 'failed' }
      }
      if (!mounted.current || seq !== progressSeq.current) {
        return
      }
      setProgressRetrying(false)
      setProgress(next)
      setProgressSettled(
        isRetry ? (next.kind === 'failed' ? 'retry' : 'title') : undefined,
      )
    },
    [courseId, studentId],
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void loadProgress(false)
  }, [loadProgress])

  useLayoutEffect(() => {
    if (!focusUnmoved(progressRetry.current)) return
    if (progressSettled === 'title') {
      ;(document.querySelector('main h1') as HTMLElement | null)?.focus()
    }
    if (progressSettled === 'retry') {
      progressRetry.current?.focus()
    }
  }, [progressSettled])

  useLayoutEffect(() => {
    if (!focusUnmoved(retryButton.current)) return
    if (settled === 'title') {
      ;(document.querySelector('main h1') as HTMLElement | null)?.focus()
    }
    if (settled === 'retry') {
      retryButton.current?.focus()
    }
  }, [settled])

  useLayoutEffect(() => {
    if (!focusRequest) {
      return
    }
    const target =
      focusRequest.row === undefined
        ? (document.querySelector('main h1') as HTMLElement | null)
        : rowButtons.current.get(focusRequest.row)
    // Focus moves only when it has nowhere to be (the focused row was removed or remounted, so
    // it is on the body); a user who tabbed elsewhere while the request ran keeps their place.
    const active = document.activeElement
    if (
      target &&
      (!active || active === document.body || !active.isConnected)
    ) {
      target.focus()
    }
  }, [focusRequest])

  useEffect(() => {
    if (!bulkFocus || !focusUnmoved(bulkFocus.from)) return
    const { to } = bulkFocus
    const target =
      to === 'retry'
        ? bulkRetry.current
        : typeof to === 'object' && to.row !== undefined
          ? allStudentsButtons.current.get(to.row)
          : (document.querySelector('main h1') as HTMLElement | null)
    target?.focus()
  }, [bulkFocus])

  const name = fromState ?? found

  function statusText(current: Status) {
    if (current.kind === 'gone') {
      return t('lessons.errors.gone')
    }
    if (current.kind === 'error') {
      return current.message
    }
    if (!('title' in current)) {
      return t(bulkStatusKeys[current.kind])
    }
    if (current.kind === 'openedForAll') {
      return t('lessonAccess.allStudents.opened', { title: current.title })
    }
    if (current.kind === 'closedForAll') {
      return t('lessonAccess.allStudents.closed', { title: current.title })
    }
    const key = current.kind === 'pending' ? current.action : current.kind
    return t(`lessonAccess.${key}`, { title: current.title })
  }

  // A 404 on a press is ambiguous (the lesson is gone, the student is unassigned, the course
  // is gone), so the list is read again and decides. This reads it, shows what it says and
  // returns where focus goes, or undefined when the answer is dropped.
  async function reloadAfterGone(
    pressed: StudentLesson,
    before: StudentLesson[],
  ): Promise<RowFocus | undefined> {
    const seq = ++loadSeq.current
    let reloaded: StudentLesson[]
    try {
      reloaded = await listStudentLessons(courseId, studentId)
    } catch (failure) {
      if (!mounted.current || seq !== loadSeq.current) {
        return
      }
      if (isNotFound(failure)) {
        showNotAssigned()
        return {}
      }
      setStatus({ kind: 'error', message: t('errors.generic') })
      setAllStudents(undefined)
      return { row: pressed.id }
    }
    if (!mounted.current || seq !== loadSeq.current) {
      return
    }
    setLessons(reloaded)
    setAllStudents(undefined)
    if (reloaded.some((lesson) => lesson.id === pressed.id)) {
      // The 404 has another cause: the lesson is still there, so it is not "gone".
      setStatus({ kind: 'error', message: t('errors.generic') })
      return { row: pressed.id }
    }
    setStatus({ kind: 'gone' })
    // The row that took the pressed one's place, else the one before it, else the first row
    // left, else the h1 (the page then shows the empty text).
    const index = before.findIndex((lesson) => lesson.id === pressed.id)
    const kept = new Set(reloaded.map((lesson) => lesson.id))
    const candidates = [
      ...before.slice(index + 1),
      ...before.slice(0, index).reverse(),
      ...reloaded,
    ]
    return { row: candidates.find((lesson) => kept.has(lesson.id))?.id }
  }

  // One access request at a time: the page stays locked until `action` has settled, the read
  // after a bulk change included. A press meanwhile does nothing.
  async function withLock(action: () => Promise<void>) {
    if (actionLock.current) {
      return
    }
    actionLock.current = true
    setBusy(true)
    try {
      await action()
    } finally {
      actionLock.current = false
      if (mounted.current) {
        setBusy(false)
      }
    }
  }

  function showNotAssigned() {
    setNotAssigned(true)
    setLoadError(false)
    setLessons(undefined)
    setStatus(undefined)
    setBulkAlert(undefined)
    setCloseAllOpener(undefined)
    setAllStudents(undefined)
  }

  // Reads the list after a bulk change was saved and shows the answer. The old rows stay until
  // then, and no progress is asked for. `from` is the control focus is expected on; it moves to
  // the h1 when the table goes, and as `focus` says otherwise.
  async function readAfterBulk(
    from: Element | null,
    done: Status | undefined,
    focus: { shown?: 'title'; failed?: 'retry' },
  ) {
    const seq = ++loadSeq.current
    let list: StudentLesson[]
    try {
      list = await listStudentLessons(courseId, studentId)
    } catch (failure) {
      if (!mounted.current || seq !== loadSeq.current) {
        return
      }
      if (isNotFound(failure)) {
        showNotAssigned()
        setBulkFocus({ from, to: 'title' })
      } else {
        setStatus(undefined)
        setBulkAlert({ kind: 'reload' })
        setCloseAllOpener(undefined)
        setAllStudents(undefined)
        if (focus.failed) setBulkFocus({ from, to: focus.failed })
      }
      return
    }
    if (!mounted.current || seq !== loadSeq.current) {
      return
    }
    setLessons(list)
    setStatus(list.length > 0 ? done : undefined)
    setBulkAlert(undefined)
    setCloseAllOpener(undefined)
    setAllStudents(undefined)
    const to = list.length > 0 ? focus.shown : 'title'
    if (to) setBulkFocus({ from, to })
  }

  // "Open all", pressed in the header (`retry` false) or sent again by its alert.
  async function sendOpenAll(button: HTMLElement | null, retry: boolean) {
    await withLock(async () => {
      if (retry) {
        setBulkRetrying(true)
      } else {
        // Safari does not focus a button on a click; the pressed one keeps focus.
        button?.focus()
        setBulkAlert(undefined)
        setStatus({ kind: 'openingAll' })
      }
      try {
        try {
          await openAllLessons(courseId, studentId)
        } catch (failure) {
          if (!mounted.current) {
            return
          }
          if (isNotFound(failure)) {
            showNotAssigned()
            setBulkFocus({ from: button, to: 'title' })
          } else {
            setStatus(undefined)
            setBulkAlert({ kind: 'call', message: errorMessage(failure, t) })
          }
          return
        }
        if (mounted.current) {
          await readAfterBulk(
            button,
            { kind: 'allOpened' },
            { shown: retry ? 'title' : undefined },
          )
        }
      } finally {
        if (mounted.current) {
          setBulkRetrying(false)
        }
      }
    })
  }

  // The retry of a failed read only reads: the change is saved already.
  async function retryRead() {
    await withLock(async () => {
      setBulkRetrying(true)
      await readAfterBulk(bulkRetry.current, undefined, { shown: 'title' })
      if (mounted.current) {
        setBulkRetrying(false)
      }
    })
  }

  // Rejects for the dialog to show a failed call; the dialog stays until this resolves.
  async function closeAll() {
    await withLock(async () => {
      try {
        await closeAllLessons(courseId, studentId)
      } catch (failure) {
        if (!mounted.current || !isNotFound(failure)) {
          throw failure
        }
        showNotAssigned()
        setBulkFocus({ from: closeAllOpener ?? null, to: 'title' })
        return
      }
      if (mounted.current) {
        await readAfterBulk(
          closeAllOpener ?? null,
          { kind: 'allClosed' },
          { shown: 'title', failed: 'retry' },
        )
      }
    })
  }

  // "Open for all" or "Close for all" of the "All students" dialog. Rejects for the dialog to
  // show a failed call; the dialog stays until this resolves.
  async function sendForAll(
    action: 'open' | 'close',
    lesson: StudentLesson,
    opener: HTMLElement,
  ) {
    await withLock(async () => {
      const before = lessons ?? []
      try {
        await (action === 'open' ? openLessonForAll : closeLessonForAll)(
          courseId,
          lesson.id,
        )
      } catch (failure) {
        if (!mounted.current || !isNotFound(failure)) {
          throw failure
        }
        const to = await reloadAfterGone(lesson, before)
        if (to) setBulkFocus({ from: opener, to })
        return
      }
      if (mounted.current) {
        await readAfterBulk(
          opener,
          {
            kind: action === 'open' ? 'openedForAll' : 'closedForAll',
            title: lesson.title,
          },
          { shown: 'title', failed: 'retry' },
        )
      }
    })
  }

  // A 404 of the dialog's students list: the dialog closes first, and the page stays locked
  // while it reads its lessons again.
  function onStudentsGone(lesson: StudentLesson, opener: HTMLElement) {
    setAllStudents(undefined)
    void withLock(async () => {
      const to = await reloadAfterGone(lesson, lessons ?? [])
      if (to) setBulkFocus({ from: opener, to })
    })
  }

  async function onPress(lesson: StudentLesson, button: HTMLButtonElement) {
    if (actionLock.current || stale || lessons === undefined) {
      return
    }
    actionLock.current = true
    const before = lessons
    setBusy(true)
    setBulkAlert(undefined)
    // Safari does not focus a button on a click; the pressed one keeps focus while it waits.
    button.focus()
    setStatus({
      kind: 'pending',
      action: lesson.open ? 'closing' : 'opening',
      title: lesson.title,
    })
    try {
      if (lesson.open) {
        await closeLesson(courseId, studentId, lesson.id)
      } else {
        await openLesson(courseId, studentId, lesson.id)
      }
      if (!mounted.current) {
        return
      }
      setLessons((current) =>
        current?.map((item) =>
          item.id === lesson.id ? { ...item, open: !lesson.open } : item,
        ),
      )
      setStatus({
        kind: lesson.open ? 'closed' : 'opened',
        title: lesson.title,
      })
      setFocusRequest({ row: lesson.id })
    } catch (failure) {
      if (!mounted.current) {
        return
      }
      if (isNotFound(failure)) {
        const to = await reloadAfterGone(lesson, before)
        if (to) setFocusRequest(to)
      } else {
        setStatus({
          kind: 'error',
          message: errorMessage(failure, t),
        })
        setFocusRequest({ row: lesson.id })
      }
    } finally {
      actionLock.current = false
      if (mounted.current) {
        setBusy(false)
      }
    }
  }
  const title =
    name && !notAssigned
      ? t('lessonAccess.title', { name })
      : t('lessonAccess.titleFallback')
  const showTable =
    lessons !== undefined && lessons.length > 0 && !notAssigned && !loadError
  const words = {
    correct: t('studentLesson.result.correct'),
    wrong: t('studentLesson.result.wrong'),
    unchecked: t('studentLesson.result.unchecked'),
    unanswered: t('courseProgress.unanswered'),
  }
  const countsById = new Map<string, TeacherProgress['lessons'][number]>()
  if (progress.kind === 'ready') {
    for (const entry of progress.data.lessons) {
      countsById.set(entry.lessonId, entry)
    }
  }
  const courseLink = `/teacher/courses/${encodeURIComponent(courseId)}`
  const studentLink = `${courseLink}/students/${encodeURIComponent(studentId)}`

  return (
    <Page layout="full">
      <PageHeader
        title={title}
        phoneTitleBar
        action={
          showTable ? (
            <ButtonRow flush>
              <Button
                variant="secondary"
                ariaDisabled={locked}
                onClick={(event) => {
                  if (!stale) void sendOpenAll(event.currentTarget, false)
                }}
              >
                {t('lessonAccess.openAll.action')}
              </Button>
              <Button
                variant="secondary"
                ariaDisabled={locked}
                onClick={(event) => {
                  if (actionLock.current || stale) return
                  setStatus(undefined)
                  setBulkAlert(undefined)
                  setCloseAllOpener(event.currentTarget)
                }}
              >
                {t('lessonAccess.closeAll.action')}
              </Button>
            </ButtonRow>
          ) : undefined
        }
        reserveAction={lessons === undefined && !loadError && !notAssigned}
        back={
          wide
            ? undefined
            : {
                label: courseTitle ?? t('lessons.pageTitleFallback'),
                onClick: () => void navigate(courseLink),
                avoidBelow: content,
              }
        }
      />
      <PageContent ref={content}>
        <FrameBanner />
        {showTable ? (
          <Text>
            <TextLink
              to={`${studentLink}/homework`}
              state={{ studentName: name, userId }}
            >
              {t('teacherHomework.link')}
            </TextLink>
          </Text>
        ) : null}
        {showTable ? (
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
              label={t('courseProgress.total.teacher')}
              counts={progress.data.total}
              words={words}
            />
          ) : null
        ) : null}
        <StatusMessage
          tone={
            status?.kind === 'gone' || status?.kind === 'error'
              ? 'danger'
              : status?.kind === 'pending' || status?.kind === 'openingAll'
                ? 'neutral'
                : 'success'
          }
        >
          {status && !notAssigned && !loadError
            ? statusText(status)
            : undefined}
        </StatusMessage>
        {showTable && bulkAlert ? (
          <ErrorWithRetry
            message={
              bulkAlert.kind === 'call'
                ? bulkAlert.message
                : t('lessonAccess.reloadFailed')
            }
            retryVariant="secondary"
            busy={bulkRetrying}
            retryRef={bulkRetry}
            onRetry={() => {
              if (bulkAlert.kind === 'call') {
                void sendOpenAll(bulkRetry.current, true)
              } else {
                void retryRead()
              }
            }}
          />
        ) : null}
        {notAssigned ? (
          <>
            <StatusMessage tone="danger">
              {t('lessonAccess.notAssigned')}
            </StatusMessage>
            <Text>
              <TextLink to={courseLink}>{t('lessonAccess.toCourse')}</TextLink>
            </Text>
          </>
        ) : loadError ? (
          <ErrorWithRetry
            message={t('lessonAccess.loadFailed')}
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
          <>
            <Text>{t('lessonAccess.empty')}</Text>
            <Text>
              <TextLink to={courseLink}>{t('lessonAccess.toCourse')}</TextLink>
            </Text>
          </>
        ) : null}
      </PageContent>
      {showTable ? (
        <DataTable label={t('lessonAccess.tableLabel')} columns={columns}>
          {lessons.map((lesson) => (
            <DataTableRow
              key={lesson.id}
              position={lesson.position}
              name={lesson.title}
              detail={
                (countsById.get(lesson.id)?.answerable ?? 0) > 0 ? (
                  <ProgressCounts
                    counts={countsById.get(lesson.id)!}
                    words={words}
                  />
                ) : undefined
              }
              badge={
                lesson.open ? (
                  <CellHiddenText>
                    {t('lessonAccess.state.open')}
                  </CellHiddenText>
                ) : (
                  <StatusBadge tone="neutral" icon="lock">
                    {t('lessonAccess.state.closed')}
                  </StatusBadge>
                )
              }
              cells={[
                <ButtonRow key="actions" flush>
                  <ButtonLink
                    to={`${studentLink}/lessons/${encodeURIComponent(lesson.id)}`}
                    state={{
                      lessonTitle: lesson.title,
                      studentName: name,
                      userId,
                    }}
                    ariaLabel={t('lessonResults.actionFor', {
                      title: lesson.title,
                    })}
                    muted
                  >
                    {t('lessonResults.action')}
                  </ButtonLink>
                  <Button
                    ref={(element: HTMLButtonElement | null) => {
                      if (element) {
                        rowButtons.current.set(lesson.id, element)
                      } else {
                        rowButtons.current.delete(lesson.id)
                      }
                    }}
                    variant="muted"
                    ariaDisabled={locked}
                    reserveLabel={t(
                      lesson.open
                        ? 'lessonAccess.open.action'
                        : 'lessonAccess.close.action',
                    )}
                    ariaLabel={t(
                      lesson.open
                        ? 'lessonAccess.close.actionFor'
                        : 'lessonAccess.open.actionFor',
                      { title: lesson.title },
                    )}
                    onClick={(event) =>
                      void onPress(lesson, event.currentTarget)
                    }
                  >
                    {t(
                      lesson.open
                        ? 'lessonAccess.close.action'
                        : 'lessonAccess.open.action',
                    )}
                  </Button>
                  <Button
                    ref={(element: HTMLButtonElement | null) => {
                      if (element) {
                        allStudentsButtons.current.set(lesson.id, element)
                      } else {
                        allStudentsButtons.current.delete(lesson.id)
                      }
                    }}
                    variant="muted"
                    ariaDisabled={locked}
                    ariaLabel={t('lessonAccess.allStudents.actionFor', {
                      title: lesson.title,
                    })}
                    onClick={(event) => {
                      if (actionLock.current || stale) return
                      setStatus(undefined)
                      setBulkAlert(undefined)
                      setAllStudents({ lesson, opener: event.currentTarget })
                    }}
                  >
                    {t('lessonAccess.allStudents.action')}
                  </Button>
                </ButtonRow>,
              ]}
            />
          ))}
        </DataTable>
      ) : null}
      {closeAllOpener && name ? (
        <CloseAllLessonsDialog
          name={name}
          opener={closeAllOpener}
          onCancel={() => setCloseAllOpener(undefined)}
          onConfirm={closeAll}
        />
      ) : null}
      {allStudents ? (
        <AllStudentsDialog
          key={allStudents.lesson.id}
          courseId={courseId}
          lessonId={allStudents.lesson.id}
          title={allStudents.lesson.title}
          opener={allStudents.opener}
          onCancel={() => setAllStudents(undefined)}
          onListGone={() =>
            onStudentsGone(allStudents.lesson, allStudents.opener)
          }
          onOpenForAll={() =>
            sendForAll('open', allStudents.lesson, allStudents.opener)
          }
          onCloseForAll={() =>
            sendForAll('close', allStudents.lesson, allStudents.opener)
          }
        />
      ) : null}
    </Page>
  )
}
