import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import { ApiError, messageForCode } from '../api/client'
import { previewJoinLink, type JoinMailed } from '../api/joinLink'
import { useAuth } from '../auth/AuthProvider'
import { readToken } from '../auth/linkToken'
import { saveReturnTo } from '../auth/returnTo'
import { passwordHints, passwordProblem } from '../passwordRules'
import { defaultTimeZone, timeZoneOptions } from '../timeZones'
import { Button } from '../ui/Button'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { Form } from '../ui/Form'
import { LanguageSelect } from '../ui/LanguageSelect'
import { LiveStatus } from '../ui/LiveStatus'
import { Page } from '../ui/Page'
import { PasswordInput } from '../ui/PasswordInput'
import { TimeZoneSelect } from '../ui/TimeZoneSelect'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextInput } from '../ui/TextInput'
import { TextLink } from '../ui/TextLink'
import { Title } from '../ui/Title'
import { useFieldErrors } from '../ui/useFieldErrors'
import { useHintAnnouncement } from '../ui/useHintAnnouncement'
import { missingFields, USER_FIELDS } from '../userRules'
import { SignInLink } from './SignInLink'
import { useSubmit } from './useSubmit'

// The router state of the "Sign in" links of the form: the login page keeps the return
// only for an entry that has it. It never holds the token.
const FROM_JOIN = { fromJoin: true }

// What the link check found. The check starts when the auth status is known.
// A failure keeps the problem code, so that the message follows a language switch.
type Check =
  | { kind: 'checking' }
  | { kind: 'invalid' }
  | { kind: 'failed'; code: string | undefined }
  | { kind: 'ready'; teacher: string }

// A signed-in student's press the backend refused (409): the button gives way to a message.
type Refusal = { code: 'ALREADY_ENROLLED' | 'STUDENT_EXISTS'; teacher: string }

type JoinWithLink = ReturnType<typeof useAuth>['joinWithLink']

// A join that is running or has answered holds the view of its link.
type Hold = 'none' | 'running' | 'answered'

// The public join page. It keeps the token in the address bar, so a reload asks again. A
// changed link gets a new view, so nothing of the old one is left.
export function JoinPage() {
  const { state, joinWithLink } = useAuth()
  const [latest, setLatest] = useState(readToken)
  // The link on screen, and how many links the page has shown: the view's key, so that the
  // token is never one.
  const [shown, setShown] = useState({ token: latest, count: 0 })
  const [hold, setHold] = useState<Hold>('none')
  const location = useLocation()
  const navigationType = useNavigationType()
  // Opened by the login that returns here (web-auth R15). Read once; a reload and Back
  // are `POP`, so they move no focus.
  const [arrived] = useState(
    () =>
      navigationType !== 'POP' &&
      (location.state as { focusTitle?: unknown } | null)?.focusTitle === true,
  )

  useEffect(() => {
    const onHashChange = () => setLatest(readToken())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // A join that answered keeps the hold while the cabinet opens, also through the retry of
  // a failed session load, until that load finds no session.
  if (hold === 'answered' && state.status === 'anonymous') {
    setHold('none')
  } else if (hold === 'none' && latest !== shown.token) {
    setShown({ token: latest, count: shown.count + 1 })
  }

  const heldJoin: JoinWithLink = async (token, details) => {
    setHold('running')
    try {
      const result = await joinWithLink(token, details)
      // Not in a `finally`: a release here could swap the view before it opens the cabinet.
      setHold('answered')
      return result
    } catch (failure) {
      setHold('none')
      throw failure
    }
  }

  return (
    <JoinView
      key={shown.count}
      token={shown.token}
      focusTitle={shown.count > 0 || arrived}
      answered={hold === 'answered'}
      joinWithLink={heldJoin}
    />
  )
}

// The page for one link.
function JoinView({
  token,
  focusTitle,
  answered,
  joinWithLink,
}: {
  token: string | undefined
  focusTitle: boolean
  // A join of this link has answered.
  answered: boolean
  joinWithLink: JoinWithLink
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state, retry } = useAuth()
  const [check, setCheck] = useState<Check>({ kind: 'checking' })
  const [attempt, setAttempt] = useState(0)
  // The teacher's name once a join has started: a visitor's is set before the request is
  // sent, so the user change that follows the answer neither shows another view nor asks
  // for a second preview; a signed-in student's once the join has answered. It lives in
  // this page's memory only.
  const [joined, setJoined] = useState<string>()
  const [refusal, setRefusal] = useState<Refusal>()
  const [buttonGone, setButtonGone] = useState(false)
  const navigated = useRef(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  // A teacher or admin sends no preview; a visitor and a signed-in student do.
  const role = state.status === 'user' ? state.user.role : undefined
  const asks =
    state.status === 'anonymous' ||
    (state.status === 'user' && role === 'STUDENT')

  // The view of a changed link replaces the old one, and a login returns here: the
  // heading takes focus.
  useEffect(() => {
    if (focusTitle) {
      titleRef.current?.focus()
    }
  }, [focusTitle])

  // The join worked but the session load failed: the startup error replaces the pressed
  // control, so the heading takes focus.
  useEffect(() => {
    if (answered && state.status === 'error') {
      titleRef.current?.focus()
    }
  }, [answered, state.status])

  // Ask for the link's teacher once the session check is over, never again after a join
  // has started (the visitor's sign-in that follows it is not a reason to ask).
  useEffect(() => {
    if (token === undefined || !asks || joined !== undefined) {
      return
    }
    const controller = new AbortController()
    previewJoinLink(token, controller.signal).then(
      ({ teacherName }) => {
        if (!controller.signal.aborted) {
          setCheck({ kind: 'ready', teacher: teacherName })
        }
      },
      (failure: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (failure instanceof ApiError && failure.status === 410) {
          setCheck({ kind: 'invalid' })
        } else {
          setCheck({
            kind: 'failed',
            code: failure instanceof ApiError ? failure.code : undefined,
          })
        }
      },
    )
    return () => controller.abort()
  }, [token, asks, joined, attempt])

  // A finished join, also after the retry of a failed session load: open the cabinet.
  useEffect(() => {
    if (state.status === 'user' && joined !== undefined && !navigated.current) {
      navigated.current = true
      void navigate('/student', {
        replace: true,
        state: { joined },
      })
    }
  }, [state, joined, navigate])

  // After a refusal or a spent link the pressed Join or submit button is gone: focus the
  // heading.
  useEffect(() => {
    if (buttonGone) {
      titleRef.current?.focus()
    }
  }, [buttonGone])

  // A refused Join can find that the student's session is now a teacher's or an admin's:
  // the pressed button is gone, so the heading takes focus.
  const previousRole = useRef(role)
  useEffect(() => {
    if (
      previousRole.current === 'STUDENT' &&
      role !== undefined &&
      role !== 'STUDENT'
    ) {
      titleRef.current?.focus()
    }
    previousRole.current = role
  }, [role])

  // "Try again" gives way to "Loading…": the heading takes focus, whatever the answer is.
  function retryCheck() {
    titleRef.current?.focus()
    setCheck({ kind: 'checking' })
    setAttempt((value) => value + 1)
  }

  function retrySession() {
    titleRef.current?.focus()
    retry()
  }

  function body(): ReactNode {
    if (state.status === 'loading') {
      return <Text>{t('ui.loading')}</Text>
    }
    if (state.status === 'error') {
      return (
        <ErrorWithRetry message={t('startup.error')} onRetry={retrySession} />
      )
    }
    if (state.status === 'user' && joined !== undefined) {
      // The join is done and the cabinet is opening: no other view in between.
      return <Text>{t('ui.loading')}</Text>
    }
    // The token comes before the role: the same message for every role.
    if (token === undefined) {
      return (
        <>
          <StatusMessage tone="danger">
            {t('join.linkIncomplete')}
          </StatusMessage>
          <SignInLink />
        </>
      )
    }
    if (state.status === 'user' && state.user.role !== 'STUDENT') {
      // Teacher and admin accounts cannot join: no form, no request.
      return (
        <>
          <StatusMessage tone="neutral">{t('join.staff')}</StatusMessage>
          <SignInLink />
        </>
      )
    }
    if (refusal !== undefined) {
      return (
        <>
          {refusal.code === 'ALREADY_ENROLLED' ? (
            <StatusMessage tone="neutral">
              {t('join.alreadyEnrolled', { teacher: refusal.teacher })}
            </StatusMessage>
          ) : (
            <StatusMessage tone="danger">
              {t('join.studentExists')}
            </StatusMessage>
          )}
          <SignInLink />
        </>
      )
    }
    switch (check.kind) {
      case 'checking':
        return <Text>{t('ui.loading')}</Text>
      case 'invalid':
        return (
          <>
            <StatusMessage tone="danger">
              {t('errors.LINK_INVALID')}
            </StatusMessage>
            <SignInLink />
          </>
        )
      case 'failed':
        return (
          <ErrorWithRetry
            message={messageForCode(check.code)}
            onRetry={retryCheck}
            retryVariant="secondary"
          />
        )
      case 'ready':
        if (state.status === 'user') {
          return (
            <StudentJoin
              token={token}
              teacher={check.teacher}
              name={state.user.name}
              onJoined={setJoined}
              onRefused={(code) => {
                setRefusal({ code, teacher: check.teacher })
                setButtonGone(true)
              }}
              onInvalid={() => {
                setCheck({ kind: 'invalid' })
                setButtonGone(true)
              }}
              joinWithLink={joinWithLink}
            />
          )
        }
        return (
          <JoinForm
            token={token}
            teacher={check.teacher}
            onJoin={setJoined}
            onMailed={() => titleRef.current?.focus()}
            onRefused={(code) => {
              setRefusal({ code, teacher: check.teacher })
              setButtonGone(true)
            }}
            onInvalid={() => {
              setCheck({ kind: 'invalid' })
              setButtonGone(true)
            }}
            joinWithLink={joinWithLink}
          />
        )
    }
  }

  return (
    <Page layout="form">
      <Title tabIndex={-1} ref={titleRef}>
        {t('join.title')}
      </Title>
      {body()}
    </Page>
  )
}

type StudentJoinProps = {
  token: string
  teacher: string
  name: string
  onJoined: (teacher: string) => void
  onRefused: (code: Refusal['code']) => void
  onInvalid: () => void
  joinWithLink: JoinWithLink
}

// A signed-in student joins only by pressing the button, never when the page opens. The
// page cannot know whether they already have a teacher, so every student sees it.
function StudentJoin({
  token,
  teacher,
  name,
  onJoined,
  onRefused,
  onInvalid,
  joinWithLink,
}: StudentJoinProps) {
  const { t } = useTranslation()
  const { error, submitting, run } = useSubmit()
  // No fields: only the focus restore after a failure.
  const { rememberFocus, endRequest } = useFieldErrors([])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    rememberFocus(event.currentTarget)
    void run(
      async () => {
        // It resolves once the join answered, also when loading the person then failed:
        // the join is done, so the retry of that load opens the cabinet.
        await joinWithLink(token)
        onJoined(teacher)
      },
      (failure) => {
        if (!(failure instanceof ApiError)) {
          return false
        }
        if (failure.status === 410) {
          onInvalid()
          return true
        }
        if (
          failure.code === 'ALREADY_ENROLLED' ||
          failure.code === 'STUDENT_EXISTS'
        ) {
          onRefused(failure.code)
          return true
        }
        return false
      },
      endRequest,
    )
  }

  return (
    <>
      <Text wrap>{t('join.signedInAs', { name })}</Text>
      <Form onSubmit={onSubmit}>
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <Button
          type="submit"
          busy={submitting}
          busyLabel={t('join.joining')}
          fullWidth
        >
          {t('join.joinButton', { teacher })}
        </Button>
      </Form>
    </>
  )
}

type JoinFormProps = {
  token: string
  teacher: string
  onJoin: (teacher: string) => void
  // The notice has replaced the form, and with it the pressed submit.
  onMailed: () => void
  onRefused: (code: Refusal['code']) => void
  onInvalid: () => void
  joinWithLink: JoinWithLink
}

function JoinForm({
  token,
  teacher,
  onJoin,
  onMailed,
  onRefused,
  onInvalid,
  joinWithLink,
}: JoinFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [timeZone, setTimeZone] = useState(defaultTimeZone)
  const [nativeLanguage, setNativeLanguage] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [zones] = useState(timeZoneOptions)
  const [emailTaken, setEmailTaken] = useState(false)
  // Set by a 202: the notice replaces the form. The entered values stay, for "Send again".
  const [mailed, setMailed] = useState<JoinMailed>()
  const [sentAgain, setSentAgain] = useState(false)
  const bannerId = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const timeZoneRef = useRef<HTMLSelectElement>(null)
  const languageRef = useRef<HTMLSelectElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors([
    { ...USER_FIELDS.name, ref: nameRef },
    { ...USER_FIELDS.email, ref: emailRef },
    { ...USER_FIELDS.timeZone, ref: timeZoneRef },
    { ...USER_FIELDS.nativeLanguage, ref: languageRef },
    { key: 'password', backend: 'password', ref: passwordRef },
    // The server never names it: it holds the empty repeat field's message.
    { key: 'confirm', backend: 'confirm', ref: confirmRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run, clearError } = useSubmit()
  const hints = passwordHints(password, confirm)
  const announcer = useHintAnnouncement(password, confirm)

  // An email that has an account is a banner, not a field message: focus goes to the field
  // once the request has ended and the fields can take it. A layout effect: it runs before the
  // focus restore of the same render, which then leaves the focus on the email field.
  useLayoutEffect(() => {
    if (emailTaken && !submitting) {
      emailRef.current?.focus()
    }
  }, [emailTaken, submitting])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    setEmailTaken(false)
    clearError()
    fieldErrors.clearAll()
    const missing = missingFields(
      { name, email, timeZone, nativeLanguage, password, confirm },
      t,
    )
    // The first field from the top with a message or a hint.
    const first = (
      [
        'name',
        'email',
        'timeZone',
        'nativeLanguage',
        'password',
        'confirm',
      ] as const
    ).find(
      (key) =>
        missing[key] !== undefined ||
        (key === 'password' && hints.password !== undefined) ||
        (key === 'confirm' && hints.repeat !== undefined),
    )
    if (first !== undefined || passwordProblem(password, confirm)) {
      const focused = first ?? (hints.password ? 'password' : 'confirm')
      // A hint is the message: focusing its field makes assistive technology read it.
      if (focused === 'password' && hints.password) {
        announcer.beforeFocus(passwordRef.current)
      } else if (focused === 'confirm' && hints.repeat) {
        announcer.beforeFocus(confirmRef.current)
      }
      fieldErrors.show(missing, focused)
      return
    }
    onJoin(teacher)
    send(event.currentTarget, false)
  }

  function onSendAgain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    // Cleared first, so a repeated success is announced again.
    setSentAgain(false)
    clearError()
    fieldErrors.clearAll()
    send(event.currentTarget, true)
  }

  // The one join request, of the form and of "Send again".
  function send(form: HTMLFormElement, again: boolean) {
    fieldErrors.rememberFocus(form)
    void run(
      async () => {
        const result = await joinWithLink(token, {
          name,
          email,
          timeZone,
          nativeLanguage,
          password,
        })
        if (result && 'mailedTo' in result) {
          setMailed(result)
          setSentAgain(again)
          if (!again) {
            onMailed()
          }
        }
      },
      (failure) => {
        if (!(failure instanceof ApiError)) {
          return false
        }
        if (failure.code === 'EMAIL_TAKEN') {
          setMailed(undefined)
          setEmailTaken(true)
          return true
        }
        if (failure.status === 410) {
          onInvalid()
          return true
        }
        // Most likely the emailed link was used in another tab meanwhile.
        if (
          again &&
          (failure.code === 'ALREADY_ENROLLED' ||
            failure.code === 'STUDENT_EXISTS')
        ) {
          onRefused(failure.code)
          return true
        }
        if (!fieldErrors.place(failure)) {
          return false
        }
        setMailed(undefined)
        return true
      },
      fieldErrors.endRequest,
    )
  }

  // A plain click or Enter on a "Sign in" link keeps the token for the return. A
  // modified click opens the link elsewhere and keeps nothing.
  function keepForReturn(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      saveReturnTo('/join', token)
    }
  }

  const banner = error ? (
    <StatusMessage tone="danger">{error}</StatusMessage>
  ) : null

  // The status region is the first child of both views, so it is in the page before the
  // notice's sentence. The keys keep React from reusing the form and its button.
  return (
    <>
      <StatusMessage tone="neutral">
        {mailed
          ? t('join.mailSent', { email: mailed.mailedTo, teacher })
          : null}
      </StatusMessage>
      {mailed ? (
        <Fragment key="notice">
          {mailed.verifyLink ? (
            <>
              <Text noMargin>{t('join.devLink')}</Text>
              <Text wrap>{mailed.verifyLink}</Text>
            </>
          ) : null}
          <Form onSubmit={onSendAgain}>
            <StatusMessage tone="success">
              {sentAgain ? t('mailedLink.sentAgain') : null}
            </StatusMessage>
            {banner}
            <Button
              type="submit"
              variant="secondary"
              busy={submitting}
              busyLabel={t('mailedLink.sending')}
              fullWidth
            >
              {t('mailedLink.sendAgain')}
            </Button>
          </Form>
        </Fragment>
      ) : (
        <Fragment key="form">
          <Text wrap>{t('join.intro', { teacher })}</Text>
          <Form onSubmit={onSubmit}>
            <TextInput
              label={t('join.name')}
              disabled={submitting}
              autoComplete="name"
              required
              inputRef={nameRef}
              error={errors.name}
              value={name}
              onChange={(value) => {
                setName(value)
                fieldErrors.clear('name')
              }}
            />
            <TextInput
              label={t('join.email')}
              disabled={submitting}
              type="email"
              autoComplete="email"
              spellCheck={false}
              required
              inputRef={emailRef}
              error={errors.email}
              invalid={emailTaken}
              describedBy={emailTaken ? bannerId : undefined}
              value={email}
              onChange={(value) => {
                setEmail(value)
                // The banner was about the email that is now being changed.
                setEmailTaken(false)
                fieldErrors.clear('email')
              }}
            />
            <TimeZoneSelect
              label={t('join.timeZone')}
              disabled={submitting}
              required
              value={timeZone}
              onChange={(value) => {
                setTimeZone(value)
                fieldErrors.clear('timeZone')
              }}
              error={errors.timeZone}
              inputRef={timeZoneRef}
              zones={zones}
            />
            <LanguageSelect
              label={t('join.nativeLanguage')}
              disabled={submitting}
              ariaRequired
              hint={t('join.languageHint')}
              value={nativeLanguage}
              onChange={(value) => {
                setNativeLanguage(value)
                fieldErrors.clear('nativeLanguage')
              }}
              error={errors.nativeLanguage}
              inputRef={languageRef}
            />
            <PasswordInput
              label={t('join.password')}
              disabled={submitting}
              autoComplete="new-password"
              required
              inputRef={passwordRef}
              error={
                (hints.password ? t(hints.password) : undefined) ??
                errors.password
              }
              value={password}
              onChange={(value) => {
                setPassword(value)
                fieldErrors.clear('password')
              }}
            />
            <PasswordInput
              label={t('join.confirm')}
              disabled={submitting}
              autoComplete="new-password"
              required
              inputRef={confirmRef}
              error={hints.repeat ? t(hints.repeat) : errors.confirm}
              value={confirm}
              onChange={(value) => {
                setConfirm(value)
                fieldErrors.clear('confirm')
              }}
            />
            <LiveStatus message={announcer.announcement} />
            {emailTaken ? (
              <StatusMessage tone="danger" id={bannerId}>
                {t('join.emailTaken', { teacher })}{' '}
                <TextLink to="/login" state={FROM_JOIN} onClick={keepForReturn}>
                  {t('join.signIn')}
                </TextLink>
              </StatusMessage>
            ) : null}
            {banner}
            <Button
              type="submit"
              busy={submitting}
              busyLabel={t('join.submitting')}
              fullWidth
            >
              {t('join.submit')}
            </Button>
          </Form>
          <Text>
            {t('join.haveAccount')}{' '}
            <TextLink to="/login" state={FROM_JOIN} onClick={keepForReturn}>
              {t('join.signIn')}
            </TextLink>
          </Text>
        </Fragment>
      )}
    </>
  )
}
