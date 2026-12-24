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
import { homeworkLabels } from './homeworkDraft'
import { STATUS } from './homeworkStatus'
import { ownLinkState } from './linkState'

function isNotFound(failure: unknown) {
  return failure instanceof ApiError && failure.status === 404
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
  const content = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)

  // The list and, when the link carried no name, the course's students load together. A 404
  // of either one, or a students list without the student, is the not-assigned state. Only the
  // newest load may change the state, and none after unmount.
  const load = useCallback(
    async (isRetry: boolean) => {
      const seq = ++loadSeq.current
      if (isRetry) {
        setRetrying(true)
      }
      const [list, students] = await Promise.allSettled([
        listHomeworkEntries(courseId, studentId),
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
      const gone =
        (list.status === 'rejected' && isNotFound(list.reason)) ||
        (students.status === 'rejected' && isNotFound(students.reason)) ||
        (fromState === undefined &&
          students.status === 'fulfilled' &&
          entry === undefined)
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
        setHomework(list.value)
        setLoadError(false)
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
      ;(document.querySelector('main h1') as HTMLElement | null)?.focus()
    }
    if (settled === 'retry') {
      retryButton.current?.focus()
    }
  }, [settled])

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
          // Only the teacher's own words are in the course language: the date a repeated
          // title adds, and the whole label of an untitled one, are in the UI language.
          entry.title === null ? (
            label
          ) : (
            <>
              <span lang={lang}>{entry.title}</span>
              {label.slice(entry.title.length)}
            </>
          )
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
              {editable ? null : <div>{t('teacherHomework.locked')}</div>}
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
                variant="muted"
                ariaLabel={t('teacherHomework.editFor', { title: label })}
              >
                {t('teacherHomework.edit')}
              </Button>
              <Button
                variant="muted"
                ariaLabel={t('teacherHomework.deleteFor', { title: label })}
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
              void load(true)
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
    </Page>
  )
}
