import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { lookupStudent, type TeacherStudent } from '../api/adminTeachers'
import { ApiError, errorMessage } from '../api/client'
import { Button } from '../ui/Button'
import { DetailList } from '../ui/DetailList'
import { Form } from '../ui/Form'
import { LiveStatus } from '../ui/LiveStatus'
import { Section } from '../ui/Section'
import { StatusBadge } from '../ui/StatusBadge'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextInput } from '../ui/TextInput'
import { TimeZoneCell } from '../ui/TimeZoneCell'
import { useFieldErrors } from '../ui/useFieldErrors'

function StudentResult({ student }: { student: TeacherStudent }) {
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
      ]}
    />
  )
}

// "Find a student" on the admin page. The address and the result stay in this component's
// state only: never in the URL, the history or storage.
export function StudentLookup() {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [student, setStudent] = useState<TeacherStudent>()
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string>()
  const [searching, setSearching] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const inFlight = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'email', backend: 'email', ref: input },
  ])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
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
          inputRef={input}
          adornment={
            <Button
              type="submit"
              variant="secondary"
              busy={searching}
              busyLabel={t('studentLookup.searching')}
            >
              {t('studentLookup.submit')}
            </Button>
          }
        />
      </Form>
      {notFound ? <Text>{t('studentLookup.none')}</Text> : null}
      {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
      {student ? <StudentResult student={student} /> : null}
    </Section>
  )
}
