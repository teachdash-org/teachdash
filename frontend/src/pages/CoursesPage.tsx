import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorMessage } from '../api/client'
import { listCourses, type Course } from '../api/courses'
import { getCurrentLiveSession, type LiveSession } from '../api/liveSessions'
import { useAuth } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import {
  CellDetail,
  DataTable,
  DataTableRow,
  type DataTableColumn,
} from '../ui/DataTable'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { LiveSessionBanner } from '../ui/LiveSessionBanner'
import { Page, PageContent } from '../ui/Page'
import { PageHeader } from '../ui/PageHeader'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import {
  CreateCourseDialog,
  DeleteCourseDialog,
  RenameCourseDialog,
} from './CourseDialogs'
import { usePolling } from './usePolling'

// The read of the running live lesson (web-live-lesson R15).
const LIVE_READ_MS = 15000
const LIVE_READ_TIMEOUT_MS = 10000

type Status =
  { kind: 'created' | 'renamed' | 'deleted'; title: string } | { kind: 'gone' }

// The course after `id`, else the one before it, that is still in `current`. A list read
// may already have dropped `id`; then `previous` gives the order.
function courseNextTo(id: string, current: Course[], previous: Course[]) {
  const has = (list: Course[], wanted: string) =>
    list.some((course) => course.id === wanted)
  const order = has(current, id) ? current : previous
  const index = order.findIndex((course) => course.id === id)
  const stays = (course: Course) => has(current, course.id)
  return (
    order.slice(index + 1).find(stays) ??
    order.slice(0, index).reverse().find(stays)
  )
}

export function CoursesPage() {
  const { t, i18n } = useTranslation()
  const title = t('rail.courses')
  const auth = useAuth().state
  const userId = auth.status === 'user' ? auth.user.id : undefined
  const columns = [
    {
      header: t('courses.columns.title'),
      size: 'primary',
      narrow: 'primary',
    },
    {
      header: t('courses.columns.language'),
      size: 'secondary',
      narrow: 'end-top',
    },
    {
      header: t('courses.columns.actions'),
      size: 'fit',
      narrow: 'full',
      kind: 'actions',
    },
  ] as const satisfies readonly DataTableColumn[]
  const [courses, setCourses] = useState<Course[]>()
  const [loadError, setLoadError] = useState<string>()
  const [status, setStatus] = useState<Status>()
  const [creating, setCreating] = useState<{ opener: HTMLButtonElement }>()
  const [renaming, setRenaming] = useState<{
    course: Course
    opener: HTMLButtonElement
  }>()
  const [deleting, setDeleting] = useState<{
    course: Course
    opener: HTMLButtonElement
  }>()
  // The list as it is now, for a callback that still holds the one from a press.
  const latestCourses = useRef<Course[]>(undefined)
  const addButton = useRef<HTMLButtonElement>(null)
  const [renameButtons] = useState(() => new Map<string, HTMLButtonElement>())
  // Focus to give once the delete dialog, whose opener is gone with its row, has closed.
  const pendingFocus = useRef<() => HTMLElement | null | undefined>(undefined)
  // A "Try again" press is pending: the error and its button stay.
  const [retrying, setRetrying] = useState(false)
  const retryButton = useRef<HTMLButtonElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)
  const [live, setLive] = useState<LiveSession | null>(null)
  const liveBanner = useRef<HTMLDivElement>(null)

  // Only the newest load may change the state, and none after unmount.
  // A retry keeps the error until the answer; every other load clears it at the start.
  const load = useCallback(
    async (retry = false) => {
      const seq = ++loadSeq.current
      if (retry) {
        setRetrying(true)
      } else {
        setLoadError(undefined)
      }
      try {
        const list = await listCourses()
        if (mounted.current && seq === loadSeq.current) {
          setRetrying(false)
          setLoadError(undefined)
          setCourses(list)
          // Checked before the render that removes the button.
          if (retry && focusUnmoved(retryButton.current)) {
            document.querySelector<HTMLElement>('main h1')?.focus()
          }
        }
      } catch (failure) {
        if (mounted.current && seq === loadSeq.current) {
          setRetrying(false)
          setLoadError(errorMessage(failure, t))
        }
      }
    },
    [t],
  )

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load()
    return () => {
      mounted.current = false
    }
  }, [load])

  // A failure keeps what is shown; the client has already handled a 401 or a 403.
  async function readLive() {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), LIVE_READ_TIMEOUT_MS)
    try {
      const session = await getCurrentLiveSession(controller.signal)
      if (!mounted.current) {
        return
      }
      // The focused link goes with the banner: checked before the render that removes it.
      if (!session && liveBanner.current?.contains(document.activeElement)) {
        document.querySelector<HTMLElement>('main h1')?.focus()
      }
      setLive(session)
    } catch {
      // The next read tries again.
    } finally {
      clearTimeout(timer)
    }
  }

  // After the load's effect, so the list is asked for first.
  usePolling(true, readLive, { intervalMs: LIVE_READ_MS, now: true })

  useEffect(() => {
    latestCourses.current = courses
  }, [courses])

  useEffect(() => {
    if (!deleting && pendingFocus.current) {
      pendingFocus.current()?.focus()
      pendingFocus.current = undefined
    }
  }, [deleting])

  // Its answer will be ignored: a pending retry must not stay pending.
  function supersedeLoad() {
    loadSeq.current++
    setRetrying(false)
  }

  function onCreated(created: Course) {
    if (!mounted.current) {
      return
    }
    if (courses === undefined) {
      // No list yet (still loading, or the load failed): load it again rather than
      // show a list of one.
      void load()
    } else {
      // The new course goes first, as the backend orders it; a load that started
      // earlier must not bring the old list back.
      supersedeLoad()
      setCourses([created, ...courses])
    }
    setStatus({ kind: 'created', title: created.title })
    setCreating(undefined)
  }

  function onRenamed(renamed: Course) {
    if (!mounted.current) {
      return
    }
    supersedeLoad()
    setCourses((current) =>
      current?.map((item) => (item.id === renamed.id ? renamed : item)),
    )
    setStatus({ kind: 'renamed', title: renamed.title })
    setRenaming(undefined)
  }

  // The course left the backend, by this delete or earlier: drop its row without a new read.
  function removeCourse(removed: Course, outcome: Status) {
    if (!mounted.current || courses === undefined) {
      return
    }
    supersedeLoad()
    const neighbour = courseNextTo(
      removed.id,
      latestCourses.current ?? courses,
      courses,
    )
    pendingFocus.current = () =>
      (neighbour && renameButtons.get(neighbour.id)) || addButton.current
    setCourses((current) => current?.filter((item) => item.id !== removed.id))
    setStatus(outcome)
    setDeleting(undefined)
  }

  return (
    <Page layout="full">
      <PageHeader
        title={title}
        phoneTitleBar
        action={
          <Button
            ref={addButton}
            icon="plus"
            onClick={(event) => {
              setStatus(undefined)
              setCreating({ opener: event.currentTarget })
            }}
          >
            {t('courses.add')}
          </Button>
        }
      />
      <LiveSessionBanner
        ref={liveBanner}
        link={
          live
            ? {
                to: `/teacher/live/${encodeURIComponent(live.id)}`,
                label: t('live.toCurrent'),
              }
            : undefined
        }
      >
        {live
          ? t('live.banner', {
              time: new Intl.DateTimeFormat(i18n.language, {
                dateStyle: 'long',
                timeStyle: 'short',
              }).format(new Date(live.startedAt)),
            })
          : undefined}
      </LiveSessionBanner>
      <PageContent>
        <FrameBanner />
        <StatusMessage tone="success">
          {status && status.kind !== 'gone'
            ? t(`courses.${status.kind}`, { title: status.title })
            : undefined}
        </StatusMessage>
        {status?.kind === 'gone' ? (
          <StatusMessage tone="danger">
            {t('courses.errors.gone')}
          </StatusMessage>
        ) : null}
        {loadError ? (
          <ErrorWithRetry
            message={t('courses.loadFailed')}
            retryVariant="secondary"
            busy={retrying}
            retryRef={retryButton}
            onRetry={() => void load(true)}
          />
        ) : null}
        {courses === undefined ? (
          loadError ? null : (
            <Text>{t('ui.loading')}</Text>
          )
        ) : courses.length === 0 && !loadError ? (
          <Text>{t('courses.empty')}</Text>
        ) : null}
      </PageContent>
      {courses && courses.length > 0 ? (
        <DataTable label={t('courses.tableLabel')} columns={columns}>
          {courses.map((course) => (
            <DataTableRow
              key={course.id}
              name={
                <TextLink
                  to={`/teacher/courses/${encodeURIComponent(course.id)}`}
                  state={{ title: course.title, userId }}
                >
                  {course.title}
                </TextLink>
              }
              cells={[
                <>
                  {t(`languages.${course.instructionLanguage}`, {
                    defaultValue: course.instructionLanguage,
                  })}
                  {course.targetLanguage ? (
                    <CellDetail>
                      {t('courses.targetLine', {
                        language: t(`languages.${course.targetLanguage}`, {
                          defaultValue: course.targetLanguage,
                        }),
                      })}
                    </CellDetail>
                  ) : null}
                </>,
                <ButtonRow key="actions" flush>
                  <Button
                    ref={(element) => {
                      if (element) {
                        renameButtons.set(course.id, element)
                      } else {
                        renameButtons.delete(course.id)
                      }
                    }}
                    variant="quiet"
                    icon="pencil"
                    rowAction
                    ariaLabel={t('courses.rename.actionFor', {
                      title: course.title,
                    })}
                    onClick={(event) => {
                      setStatus(undefined)
                      setRenaming({ course, opener: event.currentTarget })
                    }}
                  >
                    {t('courses.rename.action')}
                  </Button>
                  <Button
                    variant="quiet"
                    icon="trash"
                    rowAction
                    ariaLabel={t('courses.delete.actionFor', {
                      title: course.title,
                    })}
                    onClick={(event) => {
                      setStatus(undefined)
                      setDeleting({ course, opener: event.currentTarget })
                    }}
                  >
                    {t('courses.delete.action')}
                  </Button>
                </ButtonRow>,
              ]}
            />
          ))}
        </DataTable>
      ) : null}
      {creating ? (
        <CreateCourseDialog
          opener={creating.opener}
          onCancel={() => setCreating(undefined)}
          onCreated={onCreated}
        />
      ) : null}
      {renaming ? (
        <RenameCourseDialog
          course={renaming.course}
          opener={renaming.opener}
          onCancel={() => setRenaming(undefined)}
          onRenamed={onRenamed}
        />
      ) : null}
      {deleting ? (
        <DeleteCourseDialog
          course={deleting.course}
          opener={deleting.opener}
          onCancel={() => setDeleting(undefined)}
          onDeleted={() =>
            removeCourse(deleting.course, {
              kind: 'deleted',
              title: deleting.course.title,
            })
          }
          onGone={() => removeCourse(deleting.course, { kind: 'gone' })}
        />
      ) : null}
    </Page>
  )
}
