import {
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import {
  issueResetLink,
  LinkNotShownError,
  listStudentTeachers,
  lookupStudent,
  type LinkAnswer,
  type TeacherStudent,
} from '../api/adminTeachers'
import { ApiError, errorMessage } from '../api/client'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { DetailList } from '../ui/DetailList'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Form } from '../ui/Form'
import { LiveStatus } from '../ui/LiveStatus'
import { Section } from '../ui/Section'
import { Stack } from '../ui/Stack'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextInput } from '../ui/TextInput'
import { TextLink } from '../ui/TextLink'
import { TimeZoneCell } from '../ui/TimeZoneCell'
import { useFieldErrors } from '../ui/useFieldErrors'
import type { StudentLinkRequest } from './useStudentLinkRequest'

// The teacher request of the shown result. `teacher` is null when the student has none.
type TeacherState =
  | { status: 'loading' }
  | { status: 'loaded'; teacher: TeacherStudent | null }
  | { status: 'failed'; retrying: boolean }

function TeacherValue({
  state,
  onRetry,
}: {
  state: TeacherState
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const location = useLocation()
  if (state.status === 'loading') {
    return <Text noMargin>{t('ui.loading')}</Text>
  }
  if (state.status === 'failed') {
    return (
      <ErrorWithRetry
        message={t('studentLookup.teacherFailed')}
        retryVariant="secondary"
        busy={state.retrying}
        onRetry={onRetry}
      />
    )
  }
  const { teacher } = state
  return teacher ? (
    <TextLink
      to={`/admin/teachers/${encodeURIComponent(teacher.id)}`}
      state={{ title: teacher.name, from: location.search }}
    >
      {teacher.name}
    </TextLink>
  ) : (
    t('studentLookup.noTeacher')
  )
}

function StudentResult({
  student,
  teacher,
}: {
  student: TeacherStudent
  teacher: ReactNode
}) {
  const { t } = useTranslation()
  const status = student.active ? 'ACTIVE' : 'DEACTIVATED'
  const language = student.nativeLanguage
  return (
    <DetailList
      title={student.name}
      details={[
        { label: t('adminTeachers.create.email'), value: student.email },
        {
          label: t('studentLookup.status'),
          value: (
            <StatusBadge
              tone={student.active ? 'success' : 'neutral'}
              icon={student.active ? 'right' : 'ban'}
              alignBaseline
            >
              {t(`adminTeachers.status.${status}`)}
            </StatusBadge>
          ),
        },
        {
          label: t('students.columns.timeZone'),
          value: <TimeZoneCell id={student.timeZone} />,
        },
        ...(language
          ? [
              {
                label: t('students.columns.nativeLanguage'),
                value: t(`languages.${language}`, { defaultValue: language }),
              },
            ]
          : []),
        { label: t('studentLookup.teacher'), value: teacher },
      ]}
    />
  )
}

// "Find a student" on the admin page. The address and the result stay in this component's
// state only: never in the URL, the history or storage. The page keeps the one link box:
// `linkBox` is the student's, `onLink` puts one there and `onRemoveBox` removes it. The page
// also keeps the running link request (`linkRequest`), which its notice and dialog wait on.
export function StudentLookup({
  emailRef,
  linkBox,
  linkRequest,
  onLink,
  onRemoveBox,
}: {
  emailRef: RefObject<HTMLInputElement | null>
  linkBox: ReactNode
  linkRequest: StudentLinkRequest
  onLink: (
    student: TeacherStudent,
    answer: LinkAnswer,
    issuer: HTMLButtonElement,
    // For a later request that finds the account deactivated.
    onDeactivated: () => void,
  ) => void
  onRemoveBox: () => void
}) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [student, setStudent] = useState<TeacherStudent>()
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string>()
  const [searching, setSearching] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const inFlight = useRef(false)
  // Counts the submits: a teacher answer for an earlier one is ignored.
  const lookupSeq = useRef(0)
  const [teacher, setTeacher] = useState<TeacherState>({ status: 'loading' })
  // The failure of "Send password link"; a resend's stays in its notice.
  const [linkError, setLinkError] = useState<string>()
  const sendButton = useRef<HTMLButtonElement>(null)
  // Set when a link request ends; read once the button is enabled again.
  const refocusSend = useRef(false)
  // Set when a retry brought the teacher: the pressed "Try again" is gone.
  const refocusRetried = useRef(false)
  const fieldErrors = useFieldErrors([
    { key: 'email', backend: 'email', ref: emailRef },
  ])

  // A disabled button loses focus: it goes back unless the admin moved it elsewhere. A button
  // that is gone (a deactivated account) hands it to the email field.
  useLayoutEffect(() => {
    if (linkRequest.running || !refocusSend.current) {
      return
    }
    refocusSend.current = false
    const target = sendButton.current ?? emailRef.current
    if (target && focusUnmoved(target)) {
      target.focus()
    }
  }, [linkRequest.running, emailRef])

  useLayoutEffect(() => {
    if (!refocusRetried.current) {
      return
    }
    refocusRetried.current = false
    const button = sendButton.current
    if (focusUnmoved(null)) {
      ;(button && !button.disabled ? button : emailRef.current)?.focus()
    }
  }, [teacher, emailRef])

  async function loadTeacher(id: string, retried = false) {
    const seq = lookupSeq.current
    let next: TeacherState
    try {
      const [found] = await listStudentTeachers(id)
      next = { status: 'loaded', teacher: found ?? null }
    } catch {
      next = { status: 'failed', retrying: false }
    }
    if (seq === lookupSeq.current) {
      refocusRetried.current = retried && next.status === 'loaded'
      setTeacher(next)
    }
  }

  // The account was found deactivated: the status says so and the button goes.
  function onDeactivated() {
    setStudent((current) => current && { ...current, active: false })
    setLinkError(undefined)
  }

  function sendLink(shown: TeacherStudent, button: HTMLButtonElement) {
    return linkRequest.run('send', async () => {
      setLinkError(undefined)
      try {
        const answer = await issueResetLink(shown.id)
        onLink(shown, answer, button, onDeactivated)
      } catch (failure) {
        if (failure instanceof LinkNotShownError) {
          // The new link replaced the earlier ones, also the one still shown.
          onRemoveBox()
          setLinkError(
            t('adminTeachers.linkNotShown', {
              name: shown.name,
              action: t('studentLookup.send'),
            }),
          )
        } else if (
          failure instanceof ApiError &&
          failure.code === 'TARGET_ACCOUNT_DEACTIVATED'
        ) {
          // The deactivation voided the link shown before.
          onRemoveBox()
          onDeactivated()
          setLinkError(t('studentLookup.deactivated'))
        } else {
          setLinkError(errorMessage(failure, t))
        }
      }
      refocusSend.current = true
    })
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || linkRequest.isRunning()) {
      return
    }
    lookupSeq.current++
    refocusRetried.current = false
    onRemoveBox()
    // A new submit, a blank one too, drops everything the last one showed.
    setStudent(undefined)
    setNotFound(false)
    setError(undefined)
    setLinkError(undefined)
    setAnnouncement('')
    fieldErrors.clearAll()
    if (email.trim() === '') {
      fieldErrors.show({ email: t('fieldErrors.REQUIRED') })
      return
    }
    fieldErrors.rememberFocus(event.currentTarget)
    inFlight.current = true
    setSearching(true)
    try {
      const found = await lookupStudent(email)
      setStudent(found)
      setTeacher({ status: 'loading' })
      void loadTeacher(found.id)
      setAnnouncement(t('studentLookup.found', { name: found.name }))
    } catch (failure) {
      if (failure instanceof ApiError && fieldErrors.place(failure)) {
        return
      }
      if (failure instanceof ApiError && failure.status === 404) {
        setNotFound(true)
        setAnnouncement(t('studentLookup.none'))
      } else {
        setError(errorMessage(failure, t))
      }
    } finally {
      inFlight.current = false
      fieldErrors.endRequest()
      setSearching(false)
    }
  }

  return (
    <Section title={t('studentLookup.title')} first>
      {/* Before the form, so that the section's last child is always a visible block. */}
      <LiveStatus message={announcement} />
      <Form onSubmit={(event) => void onSubmit(event)}>
        <TextInput
          label={t('studentLookup.email')}
          type="email"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          flush
          readOnly={searching}
          value={email}
          onChange={(value) => {
            setEmail(value)
            fieldErrors.clear('email')
          }}
          error={fieldErrors.errors.email}
          inputRef={emailRef}
          adornment={
            <Button
              type="submit"
              variant="secondary"
              busy={searching}
              busyLabel={t('studentLookup.searching')}
              disabled={linkRequest.running !== undefined}
            >
              {t('studentLookup.submit')}
            </Button>
          }
        />
      </Form>
      {notFound ? <Text>{t('studentLookup.none')}</Text> : null}
      {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
      {student ? (
        <StudentResult
          student={student}
          teacher={
            <TeacherValue
              state={teacher}
              onRetry={() => {
                setTeacher({ status: 'failed', retrying: true })
                void loadTeacher(student.id, true)
              }}
            />
          }
        />
      ) : null}
      {student && (student.active || linkBox || linkError) ? (
        <Stack>
          {student.active ? (
            <ButtonRow flush>
              <Button
                ref={sendButton}
                variant="secondary"
                busy={linkRequest.running === 'send'}
                disabled={linkRequest.running === 'resend'}
                busyLabel={t('studentLookup.sending')}
                onClick={(event) => void sendLink(student, event.currentTarget)}
              >
                {t('studentLookup.send')}
              </Button>
            </ButtonRow>
          ) : null}
          {linkError ? (
            <StatusMessage tone="danger">{linkError}</StatusMessage>
          ) : null}
          {linkBox}
        </Stack>
      ) : null}
    </Section>
  )
}
