import { useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { addStudentsBulk } from '../api/teacherStudents'
import {
  parseStudentLines,
  type BulkProblem,
  type ParsedStudents,
} from '../bulkStudents'
import { defaultTimeZone, timeZoneOptions } from '../timeZones'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { FieldErrors } from '../ui/FieldErrors'
import { Form } from '../ui/Form'
import { StatusMessage } from '../ui/StatusMessage'
import { TextArea } from '../ui/TextArea'
import { useFieldErrors } from '../ui/useFieldErrors'
import { missingFields, USER_FIELDS } from '../userRules'
import { StudentZoneLanguageFields } from './StudentZoneLanguageFields'
import { useSubmit } from './useSubmit'

// The line messages shown at once; the rest are counted.
const SHOWN_PROBLEMS = 10

export function AddStudentsDialog({
  opener,
  onCancel,
  onSent,
}: {
  opener: HTMLElement
  onCancel: () => void
  // The backend answered: some students may have been added.
  onSent: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [timeZone, setTimeZone] = useState(defaultTimeZone)
  const [nativeLanguage, setNativeLanguage] = useState('')
  const [zones] = useState(timeZoneOptions)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const timeZoneRef = useRef<HTMLSelectElement>(null)
  const languageRef = useRef<HTMLSelectElement>(null)
  const messagesId = useId()
  const fieldErrors = useFieldErrors([
    { key: 'students', backend: 'students', ref: textRef },
    { ...USER_FIELDS.timeZone, ref: timeZoneRef },
    { ...USER_FIELDS.nativeLanguage, ref: languageRef },
  ])
  const { errors } = fieldErrors
  // The field has several messages, one a line; a quoted line holds no line break.
  const messages = errors.students?.split('\n') ?? []
  const { error, submitting, inFlight, run, clearError } = useSubmit()

  function problemMessage(problem: BulkProblem) {
    const { number, text: line } = problem
    return t(`students.bulk.check.${problem.kind}`, {
      number,
      text: line,
      first: problem.kind === 'duplicate' ? problem.first : undefined,
    })
  }

  // The messages of the text, or nothing when it can be sent.
  function check({ count, tooMany, problems }: ParsedStudents) {
    if (count === 0) {
      return t('fieldErrors.REQUIRED')
    }
    const more = problems.length - SHOWN_PROBLEMS
    return [
      ...(tooMany ? [t('students.bulk.check.tooMany')] : []),
      ...problems.slice(0, SHOWN_PROBLEMS).map(problemMessage),
      ...(more > 0 ? [t('students.bulk.check.more', { count: more })] : []),
    ].join('\n')
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    clearError()
    fieldErrors.clearAll()
    const parsed = parseStudentLines(text)
    const found = check(parsed)
    const missing = {
      ...(found ? { students: found } : {}),
      ...missingFields({ timeZone, nativeLanguage }, t),
    }
    if (Object.keys(missing).length > 0) {
      fieldErrors.show(missing)
      return
    }
    void run(
      async () => {
        await addStudentsBulk({
          timeZone,
          nativeLanguage,
          students: parsed.students.map(({ name, email }) => ({ name, email })),
        })
        onSent()
      },
      () => false,
    )
  }

  return (
    <Dialog
      title={t('students.bulk.title')}
      returnFocusTo={opener}
      initialFocus={textRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      // The browser closed it anyway: unmount it, or keep it open while the request runs.
      onClose={onCancel}
      busy={submitting}
      fullScreenNarrow
    >
      <Form onSubmit={onSubmit}>
        <TextArea
          label={t('students.bulk.lines')}
          rows={8}
          spellCheck={false}
          hint={t('students.bulk.hint')}
          value={text}
          onChange={(value) => {
            setText(value)
            fieldErrors.clear('students')
          }}
          invalid={messages.length > 0}
          describedBy={messages.length > 0 ? messagesId : undefined}
          textareaRef={textRef}
        >
          <FieldErrors id={messagesId} messages={messages} />
        </TextArea>
        <StudentZoneLanguageFields
          zones={zones}
          timeZone={timeZone}
          onTimeZone={(value) => {
            setTimeZone(value)
            fieldErrors.clear('timeZone')
          }}
          timeZoneError={errors.timeZone}
          timeZoneRef={timeZoneRef}
          nativeLanguage={nativeLanguage}
          onNativeLanguage={(value) => {
            setNativeLanguage(value)
            fieldErrors.clear('nativeLanguage')
          }}
          nativeLanguageError={errors.nativeLanguage}
          nativeLanguageRef={languageRef}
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
            {t('students.bulk.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
