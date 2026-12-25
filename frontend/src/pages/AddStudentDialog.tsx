import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { addStudent } from '../api/teacherStudents'
import { defaultTimeZone, timeZoneOptions } from '../timeZones'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { LanguageSelect } from '../ui/LanguageSelect'
import { TimeZoneSelect } from '../ui/TimeZoneSelect'
import { StatusMessage } from '../ui/StatusMessage'
import { TextInput } from '../ui/TextInput'
import { useFieldErrors } from '../ui/useFieldErrors'
import { missingFields, USER_FIELDS } from '../userRules'
import { useSubmit } from './useSubmit'

export type AddedStudent = {
  id: string
  name: string
  link?: string
  mailedTo?: string
}

export function AddStudentDialog({
  opener,
  onCancel,
  onAdded,
}: {
  opener: HTMLElement
  onCancel: () => void
  onAdded: (added: AddedStudent) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [timeZone, setTimeZone] = useState(defaultTimeZone)
  const [nativeLanguage, setNativeLanguage] = useState('')
  const [zones] = useState(timeZoneOptions)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const timeZoneRef = useRef<HTMLSelectElement>(null)
  const languageRef = useRef<HTMLSelectElement>(null)
  const fieldErrors = useFieldErrors([
    { ...USER_FIELDS.name, ref: nameRef },
    { ...USER_FIELDS.email, ref: emailRef },
    { ...USER_FIELDS.timeZone, ref: timeZoneRef },
    { ...USER_FIELDS.nativeLanguage, ref: languageRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run, clearError } = useSubmit()
  // A 409 banner is not a field error: focus goes back to the first field, wherever it is
  // now. WebKit may leave it on the last filled field after a click on Add.
  useEffect(() => {
    if (error && !submitting) {
      nameRef.current?.focus()
    }
  }, [error, submitting])

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    clearError()
    fieldErrors.clearAll()
    const missing = missingFields({ name, email, timeZone, nativeLanguage }, t)
    if (Object.keys(missing).length > 0) {
      fieldErrors.show(missing)
      return
    }
    void run(
      async () => {
        const { id, link, mailedTo } = await addStudent({
          name,
          email,
          timeZone,
          nativeLanguage,
        })
        onAdded({ id, name, link, mailedTo })
      },
      (failure) => failure instanceof ApiError && fieldErrors.place(failure),
    )
  }

  return (
    <Dialog
      title={t('students.create.title')}
      returnFocusTo={opener}
      initialFocus={nameRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      // The browser closed it anyway: unmount it, or keep it open while the request runs.
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        <TextInput
          label={t('students.create.name')}
          required
          value={name}
          onChange={(value) => {
            setName(value)
            fieldErrors.clear('name')
          }}
          error={errors.name}
          inputRef={nameRef}
        />
        <TextInput
          label={t('students.create.email')}
          type="email"
          required
          value={email}
          onChange={(value) => {
            setEmail(value)
            fieldErrors.clear('email')
          }}
          error={errors.email}
          inputRef={emailRef}
        />
        <TimeZoneSelect
          label={t('students.create.timeZone')}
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
          label={t('students.create.nativeLanguage')}
          ariaRequired
          hint={t('students.create.languageHint')}
          value={nativeLanguage}
          onChange={(value) => {
            setNativeLanguage(value)
            fieldErrors.clear('nativeLanguage')
          }}
          error={errors.nativeLanguage}
          inputRef={languageRef}
        />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {t('students.create.cancel')}
          </Button>
          <Button
            type="submit"
            busy={submitting}
            busyLabel={t('students.create.submitting')}
          >
            {t('students.create.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
