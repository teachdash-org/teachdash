import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { ApiError, errorMessage } from '../api/client'
import { useReachability } from '../api/useReachability'
import { useAuth } from '../auth/AuthProvider'
import { cabinetPath } from '../auth/guards'
import { clearReturnTo, takeReturnTo } from '../auth/returnTo'
import { Button } from '../ui/Button'
import { Form } from '../ui/Form'
import { Page } from '../ui/Page'
import { PasswordInput } from '../ui/PasswordInput'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextInput } from '../ui/TextInput'
import { TextLink } from '../ui/TextLink'
import { Title } from '../ui/Title'
import { useFieldErrors } from '../ui/useFieldErrors'
import { missingFields } from '../userRules'

// The remembered page is used only when it belongs to the role's cabinet, or is the
// profile page, which every role has (a trailing slash is ignored there).
function belongsTo(path: string, cabinet: string): boolean {
  const pathname = path.split(/[?#]/)[0]
  return (
    pathname === cabinet ||
    pathname.startsWith(`${cabinet}/`) ||
    pathname.replace(/\/+$/, '') === '/profile'
  )
}

export function LoginPage({
  focusOnArrival = false,
}: {
  // The app has navigated since it loaded, so an entry here can be an arrival.
  focusOnArrival?: boolean
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state, login, clearLoggedOut, focusNextTitle } = useAuth()
  const reachability = useReachability()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'email', backend: 'email', ref: emailRef },
    { key: 'password', backend: 'password', ref: passwordRef },
  ])
  const { errors } = fieldErrors

  const titleRef = useRef<HTMLHeadingElement>(null)
  const loggedOut = state.status === 'anonymous' && state.loggedOut === true
  // Log out was pressed: focus the heading once, then drop the flag.
  useEffect(() => {
    if (!loggedOut) return
    titleRef.current?.focus()
    clearLoggedOut()
  }, [loggedOut, clearLoggedOut])

  // An in-app arrival focuses the heading; a redirect or a session end replaces the entry.
  const navigationType = useNavigationType()
  const [arrived] = useState(
    () => focusOnArrival && navigationType !== 'REPLACE',
  )
  useEffect(() => {
    if (arrived) titleRef.current?.focus()
  }, [arrived])

  // Whether a "Sign in" link of the join page made this history entry (web-auth R15).
  // Any other login page drops the stored return (R16).
  const location = useLocation()
  const fromJoin =
    (location.state as { fromJoin?: unknown } | null)?.fromJoin === true
  useEffect(() => {
    if (!fromJoin) clearReturnTo()
  }, [fromJoin])

  const remembered =
    state.status === 'anonymous' ? state.sessionEnded?.path : undefined

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    setError(undefined)
    fieldErrors.clearAll()
    const missing = missingFields({ email, password }, t)
    if (Object.keys(missing).length > 0) {
      fieldErrors.show(missing)
      return
    }
    fieldErrors.rememberFocus(event.currentTarget)
    inFlight.current = true
    setSubmitting(true)
    try {
      const user = await login(email, password)
      const cabinet = cabinetPath[user.role]
      // The return to the join page wins over the page that sent a 401.
      const back = fromJoin ? takeReturnTo() : undefined
      // The join page focuses its own title, and no gate there would take the request.
      if (!back) {
        focusNextTitle()
      }
      void navigate(
        back ??
          (remembered && belongsTo(remembered, cabinet) ? remembered : cabinet),
        { replace: true, state: back ? { focusTitle: true } : undefined },
      )
    } catch (failure) {
      setPassword('')
      if (failure instanceof ApiError && fieldErrors.place(failure)) {
        return
      }
      setError(errorMessage(failure, t))
    } finally {
      fieldErrors.endRequest()
      inFlight.current = false
      setSubmitting(false)
    }
  }

  return (
    <Page layout="form">
      <Title ref={titleRef} tabIndex={-1}>
        {t('login.title')}
      </Title>
      {reachability === 'unreachable' ? (
        <StatusMessage tone="danger">{t('login.unreachable')}</StatusMessage>
      ) : null}
      {remembered !== undefined ? (
        <StatusMessage tone="neutral">{t('login.sessionEnded')}</StatusMessage>
      ) : null}
      <Form onSubmit={(event) => void onSubmit(event)}>
        <TextInput
          label={t('login.email')}
          type="email"
          autoComplete="username"
          required
          disabled={submitting}
          inputRef={emailRef}
          error={errors.email}
          value={email}
          onChange={(value) => {
            setEmail(value)
            fieldErrors.clear('email')
          }}
        />
        <PasswordInput
          label={t('login.password')}
          autoComplete="current-password"
          required
          disabled={submitting}
          inputRef={passwordRef}
          error={errors.password}
          value={password}
          onChange={(value) => {
            setPassword(value)
            fieldErrors.clear('password')
          }}
        />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <Button
          type="submit"
          busy={submitting}
          busyLabel={t('login.submitting')}
          fullWidth
        >
          {t('login.submit')}
        </Button>
      </Form>
      <Text>
        <TextLink to="/forgot-password">{t('login.forgotPassword')}</TextLink>
      </Text>
      <Text>{t('login.linkHint')}</Text>
    </Page>
  )
}
