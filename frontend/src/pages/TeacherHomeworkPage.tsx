import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router'
import { ApiError } from '../api/client'
import { getCourse } from '../api/courses'
import { listCourseStudents } from '../api/courseStudents'
import { listHomeworkEntries, type HomeworkEntry } from '../api/homework'
import { useAuth } from '../auth/AuthProvider'
import { formatCalendarDate, isBeforeToday } from '../calendarDate'
import { FrameBanner } from '../ui/AppFrame'
import { BackLink } from '../ui/BackLink'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { DataTable, DataTableRow, type DataTableColumn } from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import {
  DeleteHomeworkDialog,
  type DeleteOutcome,
} from './DeleteHomeworkDialog'
import { EditHomeworkDialog, type EditOutcome } from './EditHomeworkDialog'
import { homeworkLabels } from './homeworkDraft'
import { STATUS } from './homeworkStatus'
import { ownLinkState } from './linkState'

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
}

// What a dialog's write left to say, above the table.
type PageMessage = 'saved' | 'deleted' | 'locked' | 'gone'

// A button of a row.
type RowControl = { id: string; control: 'edit' | 'delete' }

function focusTitle() {
  ;(document.querySelector('main h1') as HTMLElement | null)?.focus()
}

// The h1 as a dialog's fallback focus, looked up when the dialog closes.
const TITLE: RefObject<HTMLElement | null> = {
  get current() {
    return document.querySelector<HTMLElement>('main h1')
  },
}

export function TeacherHomeworkPage() {
  const { courseId = '', studentId = '' } = useParams()
  // A new course or student id starts a fresh page state.
  return (
    <HomeworkView
      key={`${courseId}/${studentId}`}
      courseId={courseId}
      studentId={studentId}
    />
  )
}

function HomeworkView({
  courseId,
  studentId,
}: {
  courseId: string
  studentId: string
}) {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const wide = useOutletContext<boolean>()
  const columns = [
    {
      header: t('teacherHomework.columns.title'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('teacherHomework.columns.status'),
      size: 'secondary',
      narrow: 'end-top',
    },
    {
      header: t('teacherHomework.columns.items'),
      size: 'secondary',
      narrow: 'end-bottom',
    },
    {
      header: t('teacherHomework.columns.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  const passed = ownLinkState(location.state, userId).studentName
  const fromState =
    typeof passed === 'string' && passed !== '' ? passed : undefined
  const [homework, setHomework] = useState<HomeworkEntry[]>()
  // The same rows for a closing dialog, whose handler may be of an earlier render.
  const latest = useRef<HomeworkEntry[]>([])
  const showRows = useCallback((rows: HomeworkEntry[]) => {
    latest.current = rows
    setHomework(rows)
  }, [])
  // The name the course's students list gave, when the link carried none.
  const [found, setFound] = useState<string>()
  // The course language; unknown while it is read and when that read fails.
  const [lang, setLang] = useState<string>()
  const [loadError, setLoadError] = useState(false)
  const [notAssigned, setNotAssigned] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
  const retryButton = useRef<HTMLButtonElement>(null)
  const [message, setMessage] = useState<PageMessage>()
  const [editing, setEditing] = useState<{ id: string; opener: HTMLElement }>()
  const [deleting, setDeleting] = useState<{
    id: string
    label: string
    opener: HTMLElement
  }>()
  // The rows' buttons, by "<control>:<homework id>".
  const controls = useRef(new Map<string, HTMLButtonElement>())
  // Where focus goes in the render that closes a dialog after a write.
  const [moveTo, setMoveTo] = useState<{ target: RowControl | 'title' }>()
  // The control the list read after a write must keep, else focus goes to the h1.
  const watched = useRef<{ id: string; element: HTMLElement }>(undefined)
  // The rows with buttons after that read; none when it failed or answered 404.
  const [readBack, setReadBack] = useState<{ editable: string[] }>()
  const content = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)

  // The list and, when the link carried no name, the course's students load together. A 404
  // of either one, or a students list without the student, is the not-assigned state. The read
  // after a write asks for the list alone, and the rows stay until it answers. Only the newest
  // load may change the state, and none after unmount.
  const load = useCallback(
    async (kind: 'first' | 'retry' | 'write') => {
      const seq = ++loadSeq.current
      const isRetry = kind === 'retry'
      const needsName = kind !== 'write' && fromState === undefined
      if (isRetry) {
        setRetrying(true)
      }
      const [list, students] = await Promise.allSettled([
        listHomeworkEntries(courseId, studentId),
        needsName ? listCourseStudents(courseId) : Promise.resolve(undefined),
      ])
      if (!mounted.current || seq !== loadSeq.current) {
        return
      }
      const entry =
        students.status === 'fulfilled'
          ? students.value?.find((student) => student.id === studentId)
          : undefined
      const gone =
        (list.status === 'rejected' && isNotFound(list.reason)) ||
        (students.status === 'rejected' && isNotFound(students.reason)) ||
        (needsName && students.status === 'fulfilled' && entry === undefined)
      const failed =
        list.status === 'rejected' || students.status === 'rejected'
      setRetrying(false)
      if (entry) {
        setFound(entry.name)
      }
      if (gone) {
        setNotAssigned(true)
        setLoadError(false)
      } else if (failed) {
        setLoadError(true)
      } else if (list.status === 'fulfilled') {
        showRows(list.value)
        setLoadError(false)
      }
      setSettled(isRetry ? (!gone && failed ? 'retry' : 'title') : undefined)
      setReadBack({
        editable:
          !gone && !failed && list.status === 'fulfilled'
            ? list.value
                .filter((entry) => entry.status === 'new')
                .map((entry) => entry.id)
            : [],
      })
    },
    [courseId, studentId, fromState, showRows],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load('first')
    return () => {
      mounted.current = false
    }
  }, [load])

  useEffect(() => {
    const controller = new AbortController()
    getCourse(courseId, controller.signal).then(
      (course) => setLang(course.targetLanguage ?? course.instructionLanguage),
      // Titles then carry no `lang`; the list is shown all the same.
      () => undefined,
    )
    return () => controller.abort()
  }, [courseId])

  useLayoutEffect(() => {
    if (!focusUnmoved(retryButton.current)) return
    if (settled === 'title') {
      focusTitle()
    }
    if (settled === 'retry') {
      retryButton.current?.focus()
    }
  }, [settled])

  // An effect, not a layout effect: it runs after the closing dialog has put focus back on
  // its opener.
  useEffect(() => {
    if (!moveTo) return
    const { target } = moveTo
    if (target === 'title') focusTitle()
    else controls.current.get(`${target.control}:${target.id}`)?.focus()
  }, [moveTo])

  // A read after a write that took the watched button away: focus goes to the h1, unless the
  // teacher has moved it elsewhere meanwhile.
  useLayoutEffect(() => {
    const watch = watched.current
    if (!readBack || !watch) return
    watched.current = undefined
    if (!readBack.editable.includes(watch.id) && focusUnmoved(watch.element)) {
      focusTitle()
    }
  }, [readBack])

  // After a write: says what happened, moves the focus and reads the list again.
  function afterWrite(target: RowControl | 'title', said?: PageMessage) {
    setMessage(said)
    watched.current = undefined
    const element =
      target === 'title'
        ? undefined
        : controls.current.get(`${target.control}:${target.id}`)
    // A list read while the dialog was open may have taken the control away already.
    setMoveTo({ target: element ? target : 'title' })
    if (target !== 'title' && element) {
      watched.current = { id: target.id, element }
    }
    void load('write')
  }

  // After a dialog that wrote nothing: focus is back on its opener, which a list read still on
  // its way may take away.
  function afterCancel(id: string, opener: HTMLElement) {
    if (opener.isConnected) watched.current = { id, element: opener }
  }

  // Where focus goes once a row is deleted: "Edit" of the next row with buttons, else of the
  // previous one, else the h1. Read before the row is removed.
  function afterDeleted(id: string) {
    const rows = latest.current
    const at = rows.findIndex((entry) => entry.id === id)
    const next =
      rows.slice(at + 1).find((entry) => entry.status === 'new') ??
      rows
        .slice(0, at)
        .reverse()
        .find((entry) => entry.status === 'new')
    showRows(rows.filter((entry) => entry.id !== id))
    afterWrite(next ? { id: next.id, control: 'edit' } : 'title', 'deleted')
  }

  function closeEdit(id: string, opener: HTMLElement, outcome: EditOutcome) {
    setEditing(undefined)
    if (outcome === 'cancelled') afterCancel(id, opener)
    else if (outcome === 'deleted') afterDeleted(id)
    else if (outcome === 'locked' || outcome === 'gone') {
      afterWrite('title', outcome)
    } else {
      afterWrite(
        { id, control: 'edit' },
        outcome === 'saved' ? 'saved' : undefined,
      )
    }
  }

  function closeDelete(
    id: string,
    opener: HTMLElement,
    outcome: DeleteOutcome,
  ) {
    setDeleting(undefined)
    if (outcome === 'cancelled') afterCancel(id, opener)
    else if (outcome === 'deleted') afterDeleted(id)
    else if (outcome === 'locked') afterWrite('title', 'locked')
    else afterWrite({ id, control: 'delete' })
  }

  // A row's button, kept by its key for the focus after a write.
  function keep(key: string) {
    return (element: HTMLButtonElement | null) => {
      if (element) controls.current.set(key, element)
      else controls.current.delete(key)
    }
  }

  const name = notAssigned ? undefined : (fromState ?? found)
  const title = name
    ? t('teacherHomework.title', { name })
    : t('teacherHomework.titleFallback')
  const courseLink = `/teacher/courses/${encodeURIComponent(courseId)}`
  const studentLink = `${courseLink}/students/${encodeURIComponent(studentId)}`
  const toCourse = (
    <Text>
      <TextLink to={courseLink}>{t('lessonAccess.toCourse')}</TextLink>
    </Text>
  )
  const labels = homeworkLabels(homework ?? [], i18n.language, '', (date) =>
    t('homeworkDialog.untitled', { date }),
  )

  function row(entry: HomeworkEntry) {
    const status = STATUS[entry.status]
    const label = labels[entry.id]
    const overdue =
      status.toDo && entry.dueDate !== null && isBeforeToday(entry.dueDate)
    const due =
      entry.dueDate === null
        ? undefined
        : t(overdue ? 'studentHomework.overdue' : 'studentHomework.due', {
            date: formatCalendarDate(entry.dueDate, i18n.language),
          })
    const editable = entry.status === 'new'
    return (
      <DataTableRow
        key={entry.id}
        name={
          <TextLink
            to={`${studentLink}/homework/${encodeURIComponent(entry.id)}`}
            state={{ studentName: name, userId }}
          >
            {/* Only the teacher's own words are in the course language: the date a repeated
                title adds, and the whole label of an untitled one, are in the UI language. */}
            {entry.title === null ? (
              label
            ) : (
              <>
                <span lang={lang}>{entry.title}</span>
                {label.slice(entry.title.length)}
              </>
            )}
          </TextLink>
        }
        detail={
          due !== undefined || !editable ? (
            <>
              {due === undefined ? null : overdue ? (
                <Text strong noMargin>
                  {due}
                </Text>
              ) : (
                <div>{due}</div>
              )}
              {editable ? null : (
                <Text noMargin>{t('teacherHomework.locked')}</Text>
              )}
            </>
          ) : undefined
        }
        cells={[
          <StatusBadge key="status" tone={status.tone} icon={status.icon}>
            {t(status.label)}
          </StatusBadge>,
          t('teacherHomework.itemCount', { count: entry.itemCount }),
          editable ? (
            <ButtonRow key="actions" flush>
              <Button
                ref={keep(`edit:${entry.id}`)}
                variant="muted"
                ariaLabel={t('teacherHomework.editFor', { title: label })}
                onClick={(event) => {
                  setMessage(undefined)
                  setEditing({ id: entry.id, opener: event.currentTarget })
                }}
              >
                {t('teacherHomework.edit')}
              </Button>
              <Button
                ref={keep(`delete:${entry.id}`)}
                variant="muted"
                ariaLabel={t('teacherHomework.deleteFor', { title: label })}
                onClick={(event) => {
                  setMessage(undefined)
                  setDeleting({
                    id: entry.id,
                    label,
                    opener: event.currentTarget,
                  })
                }}
              >
                {t('teacherHomework.delete')}
              </Button>
            </ButtonRow>
          ) : null,
        ]}
      />
    )
  }

  const backLabel = name
    ? t('teacherHomework.back', { name })
    : t('teacherHomework.backFallback')

  return (
    <Page layout="full">
      {wide ? (
        <PageContent>
          <BackLink to={studentLink}>{backLabel}</BackLink>
        </PageContent>
      ) : null}
      <PageHeader
        title={title}
        phoneTitleBar
        back={
          wide
            ? undefined
            : {
                label: name ?? t('lessonAccess.titleFallback'),
                onClick: () => void navigate(studentLink),
                avoidBelow: content,
              }
        }
      />
      {/* One place for the status line and the alert, above the table and the load error.
          The status region is always there, so that its text is announced. */}
      <PageContent>
        <StatusMessage tone="success">
          {!notAssigned && (message === 'saved' || message === 'deleted')
            ? t(`teacherHomework.${message}`)
            : undefined}
        </StatusMessage>
        {!notAssigned && (message === 'locked' || message === 'gone') ? (
          <StatusMessage tone="danger">
            {t(`teacherHomework.errors.${message}`)}
          </StatusMessage>
        ) : null}
      </PageContent>
      <PageContent ref={content}>
        <FrameBanner />
        {notAssigned ? (
          <>
            <StatusMessage tone="danger">
              {t('lessonAccess.notAssigned')}
            </StatusMessage>
            {toCourse}
          </>
        ) : loadError ? (
          <ErrorWithRetry
            message={t('teacherHomework.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={() => {
              setSettled(undefined)
              void load('retry')
            }}
          />
        ) : homework === undefined ? (
          <Text>{t('ui.loading')}</Text>
        ) : homework.length === 0 ? (
          <>
            <Text>{t('teacherHomework.empty')}</Text>
            {toCourse}
          </>
        ) : null}
      </PageContent>
      {homework !== undefined &&
      homework.length > 0 &&
      !notAssigned &&
      !loadError ? (
        <DataTable label={t('teacherHomework.tableLabel')} columns={columns}>
          {homework.map(row)}
        </DataTable>
      ) : null}
      {editing ? (
        <EditHomeworkDialog
          courseId={courseId}
          studentId={studentId}
          homeworkId={editing.id}
          lang={lang}
          opener={editing.opener}
          fallbackFocus={TITLE}
          onClose={(outcome) => closeEdit(editing.id, editing.opener, outcome)}
        />
      ) : null}
      {deleting ? (
        <DeleteHomeworkDialog
          courseId={courseId}
          studentId={studentId}
          homeworkId={deleting.id}
          label={deleting.label}
          opener={deleting.opener}
          fallbackFocus={TITLE}
          onClose={(outcome) =>
            closeDelete(deleting.id, deleting.opener, outcome)
          }
        />
      ) : null}
    </Page>
  )
}
