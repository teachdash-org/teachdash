import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { listMyHomework, type StudentHomework } from '../api/studentHomework'
import { formatCalendarDate, isBeforeToday } from '../calendarDate'
import { FrameBanner } from '../ui/AppFrame'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { formatLongDate } from '../ui/formatLongDate'
import { Page } from '../ui/Page'
import { ShortLinkHomeworkRow, ShortLinkList } from '../ui/ShortLinkList'
import { StatusBadge } from '../ui/StatusBadge'
import { Text } from '../ui/Text'
import { TitleBar } from '../ui/TitleBar'
import { STATUS } from './homeworkStatus'

export function StudentHomeworkPage() {
  const { t, i18n } = useTranslation()
  const [homework, setHomework] = useState<StudentHomework[]>()
  const [loadError, setLoadError] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
  const title = useRef<HTMLHeadingElement>(null)
  const retryButton = useRef<HTMLButtonElement>(null)
  const mounted = useRef(false)
  const loadSeq = useRef(0)

  // Only the newest load may change the state, and none after unmount.
  const load = useCallback(async (isRetry: boolean) => {
    const seq = ++loadSeq.current
    if (isRetry) {
      setRetrying(true)
    }
    try {
      const list = await listMyHomework()
      if (mounted.current && seq === loadSeq.current) {
        setHomework(list)
        setLoadError(false)
        setRetrying(false)
        setSettled(isRetry ? 'title' : undefined)
      }
    } catch {
      if (mounted.current && seq === loadSeq.current) {
        setLoadError(true)
        setRetrying(false)
        setSettled(isRetry ? 'retry' : undefined)
      }
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false)
    return () => {
      mounted.current = false
    }
  }, [load])

  useLayoutEffect(() => {
    if (!focusUnmoved(retryButton.current)) return
    if (settled === 'title') title.current?.focus()
    if (settled === 'retry') retryButton.current?.focus()
  }, [settled])

  function row(entry: StudentHomework) {
    const status = STATUS[entry.status]
    const overdue =
      status.toDo && entry.dueDate !== null && isBeforeToday(entry.dueDate)
    return (
      <ShortLinkHomeworkRow
        key={entry.id}
        to={`/student/homework/${encodeURIComponent(entry.id)}`}
        title={
          entry.title ??
          t('homeworkDialog.untitled', {
            date: formatLongDate(entry.createdAt, i18n.language),
          })
        }
        course={entry.courseTitle}
        due={
          entry.dueDate === null
            ? undefined
            : t(overdue ? 'studentHomework.overdue' : 'studentHomework.due', {
                date: formatCalendarDate(entry.dueDate, i18n.language),
              })
        }
        overdue={overdue}
        status={
          <StatusBadge tone={status.tone} icon={status.icon}>
            {t(status.label)}
          </StatusBadge>
        }
      />
    )
  }

  return (
    <Page layout="home">
      <TitleBar title={t('rail.homework')} reading titleRef={title} />
      <FrameBanner />
      {loadError ? (
        <ErrorWithRetry
          message={t('studentHomework.loadFailed')}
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
        <Text>{t('studentHomework.empty')}</Text>
      ) : (
        <ShortLinkList label={t('studentHomework.listLabel')}>
          {homework.map(row)}
        </ShortLinkList>
      )}
    </Page>
  )
}
