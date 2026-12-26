import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatch } from 'react-router'
import { getStudentLiveSession } from '../api/liveSessions'
import { useAuth } from '../auth/AuthProvider'
import { LiveSessionBottomBar } from '../ui/LiveSessionBanner'
import { useLiveSessionPoll } from './useLiveSessionPoll'

// The student's bar of the running live lesson (web-live-lesson R4), for the signed-in frame.
// Not mounted on the live page, so nothing is read there and leaving it reads at once.
export function StudentLiveBanner() {
  const onLivePage = useMatch('/student/live')
  const { state } = useAuth()
  if (onLivePage || state.status !== 'user') return null
  // Keyed: what was read for one student is never shown to another.
  return <PolledBar key={state.user.id} />
}

function PolledBar() {
  const { t } = useTranslation()
  const bar = useRef<HTMLDivElement>(null)
  const session = useLiveSessionPoll(getStudentLiveSession, () => {
    // The focused "Join" goes with the bar. No scroll: the student is mid-work.
    if (bar.current?.contains(document.activeElement)) {
      const main = document.querySelector('main')
      ;(main?.querySelector('h1') ?? main)?.focus({ preventScroll: true })
    }
  })

  return (
    <LiveSessionBottomBar
      ref={bar}
      text={
        session ? t('live.invite', { title: session.lessonTitle }) : undefined
      }
      // Another session is new content, also with the same title.
      textKey={session?.id}
      link={{ to: '/student/live', label: t('live.join') }}
    />
  )
}
