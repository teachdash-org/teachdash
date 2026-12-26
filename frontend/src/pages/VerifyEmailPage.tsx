import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ApiError, messageForCode } from '../api/client'
import { useAuth } from '../auth/AuthProvider'
import { readToken, removeFragment } from '../auth/linkToken'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { Page } from '../ui/Page'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { Title } from '../ui/Title'
import { SignInLink } from './SignInLink'

// The answer to the confirmation. A failure keeps the problem code, and whether the time
// limit of the request ended it, so that the message follows a language switch.
type Outcome =
  | { kind: 'sending' }
  | { kind: 'dead' }
  | { kind: 'taken' }
  | { kind: 'failed'; code: string | undefined; isTimeout: boolean }

type VerifyEmail = ReturnType<typeof useAuth>['verifyEmail']

// The public page of the emailed link. A changed link gets a new view, so nothing of the old
// one is left. A sent request holds the view of its link until it fails; a successful one
// keeps it while the cabinet opens.
export function VerifyEmailPage() {
  const { verifyEmail } = useAuth()
  const [latest, setLatest] = useState(readToken)
  // The link on screen, and how many links the page has shown: the view's key, so that the
  // token is never one.
  const [shown, setShown] = useState({ token: latest, count: 0 })
  const [running, setRunning] = useState(false)
  useLayoutEffect(removeFragment, [])

  useEffect(() => {
    // The token leaves the address bar here: a held change mounts no new view to do it.
    const onHashChange = () => {
      setLatest(readToken())
      removeFragment()
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  if (!running && latest !== shown.token) {
    setShown({ token: latest, count: shown.count + 1 })
  }

  const heldVerify: VerifyEmail = async (token) => {
    setRunning(true)
    try {
      // Not released on success: the token is spent and the cabinet is opening.
      return await verifyEmail(token)
    } catch (failure) {
      setRunning(false)
      throw failure
    }
  }

  return (
    <VerifyEmailView
      key={shown.count}
      token={shown.token}
      focusTitle={shown.count > 0}
      verifyEmail={heldVerify}
    />
  )
}

// The page for one link.
function VerifyEmailView({
  token,
  focusTitle,
  verifyEmail,
}: {
  token: string | undefined
  focusTitle: boolean
  verifyEmail: VerifyEmail
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state, retryStartup } = useAuth()
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'sending' })
  const [attempt, setAttempt] = useState(0)
  // The teacher's name of a confirmation that worked.
  const [joined, setJoined] = useState<string>()
  const titleRef = useRef<HTMLHeadingElement>(null)
  // The attempt already sent. The token works once, so an effect that runs again (strict
  // mode, a session change) must not send it again, and nothing cancels the request.
  const sent = useRef<number>(undefined)
  const mounted = useRef(false)
  const navigated = useRef(false)
  // The request waits for the session check, which sets the CSRF cookie.
  const checked = state.status === 'anonymous' || state.status === 'user'

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (token === undefined || !checked || sent.current === attempt) {
      return
    }
    sent.current = attempt
    verifyEmail(token).then(
      (teacherName) => {
        if (mounted.current) {
          setJoined(teacherName)
        }
      },
      (failure: unknown) => {
        if (!mounted.current) {
          return
        }
        const problem = failure instanceof ApiError ? failure : undefined
        // 410: a dead link. 400: a malformed token, which a retry cannot help.
        if (problem?.status === 410 || problem?.status === 400) {
          setOutcome({ kind: 'dead' })
        } else if (problem?.code === 'EMAIL_TAKEN') {
          setOutcome({ kind: 'taken' })
        } else {
          setOutcome({
            kind: 'failed',
            code: problem?.code,
            isTimeout: problem?.isTimeout ?? false,
          })
        }
      },
    )
  }, [token, checked, attempt, verifyEmail])

  // Also when loading the person failed and its retry found no session: the guard of the
  // cabinet then opens the login page.
  useEffect(() => {
    if (joined !== undefined && checked && !navigated.current) {
      navigated.current = true
      void navigate('/student', { replace: true, state: { joined } })
    }
  }, [joined, checked, navigate])

  // The view of a changed link replaces the old one: its heading takes focus.
  useEffect(() => {
    if (focusTitle) {
      titleRef.current?.focus()
    }
  }, [focusTitle])

  useEffect(() => {
    if (outcome.kind !== 'sending') {
      titleRef.current?.focus()
    }
  }, [outcome])

  // The startup error that follows a confirmation takes the place of "Loading…", and one
  // that gives way takes the pressed button with it: the heading takes focus.
  const startupFailed = state.status === 'error'
  const hadFailed = useRef(startupFailed)
  useEffect(() => {
    const changed = hadFailed.current !== startupFailed
    hadFailed.current = startupFailed
    if (changed && (!startupFailed || sent.current !== undefined)) {
      titleRef.current?.focus()
    }
  }, [startupFailed])

  // "Try again" gives way to "Loading…": the heading takes focus.
  function retry() {
    titleRef.current?.focus()
    setOutcome({ kind: 'sending' })
    setAttempt((previous) => previous + 1)
  }

  function body(): ReactNode {
    if (state.status === 'error') {
      return (
        <ErrorWithRetry
          message={t('startup.error')}
          onRetry={retryStartup}
          retryVariant="secondary"
          busy={state.retrying}
        />
      )
    }
    if (state.status === 'loading') {
      return <Text>{t('ui.loading')}</Text>
    }
    if (token === undefined) {
      return (
        <>
          <StatusMessage tone="danger">
            {t('verifyEmail.incompleteLink')}
          </StatusMessage>
          <SignInLink />
        </>
      )
    }
    switch (outcome.kind) {
      case 'sending':
        return <Text>{t('ui.loading')}</Text>
      case 'dead':
        return (
          <>
            <StatusMessage tone="danger">
              {state.status === 'user'
                ? t('verifyEmail.linkInvalidSignedIn')
                : t('verifyEmail.linkInvalid')}
            </StatusMessage>
            <SignInLink />
          </>
        )
      case 'taken':
        return (
          <>
            <StatusMessage tone="danger">
              {t('errors.EMAIL_TAKEN')}
            </StatusMessage>
            <SignInLink />
          </>
        )
      case 'failed':
        return (
          <ErrorWithRetry
            message={
              outcome.isTimeout
                ? t('errors.timeout')
                : messageForCode(outcome.code)
            }
            onRetry={retry}
            retryVariant="secondary"
          />
        )
    }
  }

  return (
    <Page layout="form">
      <Title tabIndex={-1} ref={titleRef}>
        {t('verifyEmail.title')}
      </Title>
      {body()}
    </Page>
  )
}
