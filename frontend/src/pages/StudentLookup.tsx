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
// `linkBox` is the student's, `onLink` puts one there and `onNewLookup` removes it.
export function StudentLookup({
  emailRef,
  linkBox,
  onLink,
  onNewLookup,
}: {
  emailRef: RefObject<HTMLInputElement | null>
  linkBox: ReactNode
  onLink: (
    student: TeacherStudent,
    answer: LinkAnswer,
    issuer: HTMLButtonElement,
  ) => void
  onNewLookup: () => void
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
  const [sending, setSending] = useState(false)
  const sendingRef = useRef(false)
  const sendButton = useRef<HTMLButtonElement>(null)
  // Set when a link request ends; read once the button is enabled again.
  const refocusSend = useRef(false)
  const fieldErrors = useFieldErrors([
    { key: 'email', backend: 'email', ref: emailRef },
  ])

  // A disabled button loses focus: it goes back unless the admin moved it elsewhere.
  useLayoutEffect(() => {
    if (sending || !refocusSend.current) {
      return
    }
    refocusSend.current = false
    const button = sendButton.current
    if (button && focusUnmoved(button)) {
      button.focus()
    }
  }, [sending])

  async function loadTeacher(id: string) {
    const seq = lookupSeq.current
    let next: TeacherState
    try {
      const [found] = await listStudentTeachers(id)
      next = { status: 'loaded', teacher: found ?? null }
    } catch {
      next = { status: 'failed', retrying: false }
    }
    if (seq === lookupSeq.current) {
      setTeacher(next)
    }
  }

  async function sendLink(shown: TeacherStudent, button: HTMLButtonElement) {
    if (sendingRef.current) {
      return
    }
    sendingRef.current = true
    setSending(true)
    try {
      onLink(shown, await issueResetLink(shown.id), button)
    } finally {
      sendingRef.current = false
      refocusSend.current = true
      setSending(false)
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || sendingRef.current) {
      return
    }
    lookupSeq.current++
    onNewLookup()
    // A new submit, a blank one too, drops everything the last one showed.
    setStudent(undefined)
    setNotFound(false)
    setError(undefined)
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
              disabled={sending}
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
                void loadTeacher(student.id)
              }}
            />
          }
        />
      ) : null}
      {student && (student.active || linkBox) ? (
        <Stack>
          {student.active ? (
            <ButtonRow flush>
              <Button
                ref={sendButton}
                variant="secondary"
                busy={sending}
                busyLabel={t('studentLookup.sending')}
                onClick={(event) => void sendLink(student, event.currentTarget)}
              >
                {t('studentLookup.send')}
              </Button>
            </ButtonRow>
          ) : null}
          {linkBox}
        </Stack>
      ) : null}
    </Section>
  )
}
