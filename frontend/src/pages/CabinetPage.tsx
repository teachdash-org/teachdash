import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { listMyCourses, type StudentCourse } from '../api/studentCourses'
import { useAuth, type Role } from '../auth/AuthProvider'
import { FrameBanner } from '../ui/AppFrame'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Page } from '../ui/Page'
import { cabinetTitle } from '../ui/Rail'
import { ShortLinkItem, ShortLinkList } from '../ui/ShortLinkList'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TitleBar } from '../ui/TitleBar'

// The teacher's name the join page passed in the navigation state, if any.
function joinedTeacher(state: unknown): string | undefined {
  if (typeof state === 'object' && state !== null && 'joined' in state) {
    return typeof state.joined === 'string' ? state.joined : undefined
  }
  return undefined
}

export function CabinetPage({ role }: { role: Extract<Role, 'STUDENT'> }) {
  const { t } = useTranslation()
  const { state } = useAuth()
  const userId = state.status === 'user' ? state.user.id : undefined
  const location = useLocation()
  const navigate = useNavigate()
  // Copied once in the initialiser, so a second render under strict mode keeps it; the
  // history entry is replaced without it, so a reload or a return does not show it again.
  const [joined] = useState(() => joinedTeacher(location.state))
  useEffect(() => {
    if (joinedTeacher(location.state) !== undefined) {
      void navigate(location.pathname + location.search, {
        replace: true,
        state: null,
      })
    }
  }, [location, navigate])
  // The join page's button is gone and the frame does not focus on a replace: the h1 takes
  // focus, and the status is the next text in reading order.
  const title = useRef<HTMLHeadingElement>(null)
  const signedIn = state.status === 'user'
  const [courses, setCourses] = useState<StudentCourse[]>()
  const [loadError, setLoadError] = useState(false)
  const [retrying, setRetrying] = useState(false)
  // Where focus goes once a retry has settled: the pressed button is gone after a success.
  const [settled, setSettled] = useState<'title' | 'retry'>()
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
      const list = await listMyCourses()
      if (mounted.current && seq === loadSeq.current) {
        setCourses(list)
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

  useEffect(() => {
    if (joined !== undefined && signedIn) {
      title.current?.focus()
    }
  }, [joined, signedIn])
  if (state.status !== 'user') {
    return null
  }
  return (
    <Page layout="home">
      <TitleBar title={t(cabinetTitle[role])} reading titleRef={title} />
      {joined ? (
        <StatusMessage tone="neutral">
          {t('join.joined', { teacher: joined })}
        </StatusMessage>
      ) : null}
      <FrameBanner />
      {loadError ? (
        <ErrorWithRetry
          message={t('studentCourses.loadFailed')}
          retryVariant="secondary"
          busy={retrying}
          retryRef={retryButton}
          onRetry={() => {
            setSettled(undefined)
            void load(true)
          }}
        />
      ) : courses === undefined ? (
        <Text>{t('ui.loading')}</Text>
      ) : courses.length === 0 ? (
        <Text>{t('studentCourses.empty')}</Text>
      ) : (
        <ShortLinkList label={t('studentCourses.listLabel')}>
          {courses.map((course) => (
            <ShortLinkItem
              key={course.id}
              to={`/student/courses/${encodeURIComponent(course.id)}`}
              state={{ title: course.title, userId }}
            >
              {course.title}
            </ShortLinkItem>
          ))}
        </ShortLinkList>
      )}
    </Page>
  )
}
