import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { addStudentsBulk, type BulkResult } from '../api/teacherStudents'
import {
  parseStudentLines,
  type BulkProblem,
  type BulkStudent,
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
import { AddStudentsResult, type FailedLine } from './AddStudentsResult'
import { StudentZoneLanguageFields } from './StudentZoneLanguageFields'
import { useRefocusAfterError, useSubmit } from './useSubmit'

// The line messages shown at once; the rest are counted.
const SHOWN_PROBLEMS = 10

export function AddStudentsDialog({
  opener,
  onCancel,
  onSent,
}: {
  opener: HTMLElement
  onCancel: () => void
  // The list may have changed: a 200 answer, with the ids of the added students in the order
  // of their lines, or a lost or broken one, with none. The dialog stays open.
  onSent: (created: string[]) => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [timeZone, setTimeZone] = useState(defaultTimeZone)
  const [nativeLanguage, setNativeLanguage] = useState('')
  const [zones] = useState(timeZoneOptions)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const timeZoneRef = useRef<HTMLSelectElement>(null)
  const languageRef = useRef<HTMLSelectElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const messagesId = useId()
  const modeId = useId()
  // The sent lines and what the backend did with each; set, the result replaces the form.
  const [answer, setAnswer] = useState<{
    sent: BulkStudent[]
    results: BulkResult[]
  }>()
  const retried = useRef(false)
  const fieldErrors = useFieldErrors(
    [
      { key: 'students', backend: 'students', ref: textRef },
      { ...USER_FIELDS.timeZone, ref: timeZoneRef },
      { ...USER_FIELDS.nativeLanguage, ref: languageRef },
    ],
    { 'students:TOO_LONG': t('students.bulk.check.tooMany') },
  )
  const { errors } = fieldErrors
  // The field has several messages, one a line; a quoted line holds no line break.
  const messages = errors.students?.split('\n') ?? []
  const { error, submitting, inFlight, run, clearError } = useSubmit()
  useRefocusAfterError(submitRef, error, submitting)

  useEffect(() => {
    if (answer) {
      titleRef.current?.focus()
    } else if (retried.current) {
      retried.current = false
      textRef.current?.focus()
    }
  }, [answer])

  const failed: FailedLine[] = []
  answer?.results.forEach((result, index) => {
    if (result.status === 'failed') {
      failed.push({ student: answer.sent[index], result })
    }
  })
  const createdCount = answer ? answer.results.length - failed.length : 0
  const modes = answer?.results.map((result) =>
    result.status === 'created' ? result.mode : undefined,
  )
  const mode = modes?.includes('response')
    ? 'response'
    : modes?.includes('mail')
      ? 'mail'
      : undefined

  // The form again, with only the lines that were not added, as typed.
  function retryFailed() {
    setText(failed.map(({ student }) => student.line).join('\n'))
    retried.current = true
    setAnswer(undefined)
  }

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
        const results = await addStudentsBulk({
          timeZone,
          nativeLanguage,
          students: parsed.students.map(({ name, email }) => ({ name, email })),
        })
        setAnswer({ sent: parsed.students, results })
        onSent(
          results.flatMap((result) =>
            result.status === 'created' ? [result.id] : [],
          ),
        )
      },
      (failure) => {
        if (failure instanceof ApiError && fieldErrors.place(failure)) {
          return true
        }
        // No answer, a server error or a broken 200: some students may exist.
        if (
          !(failure instanceof ApiError) ||
          failure.status === undefined ||
          failure.status >= 500
        ) {
          onSent([])
        }
        return false
      },
    )
  }

  return (
    <Dialog
      title={
        answer
          ? t('students.bulk.result.title', {
              created: createdCount,
              failed: failed.length,
            })
          : t('students.bulk.title')
      }
      titleRef={titleRef}
      titleDescribedBy={mode ? modeId : undefined}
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
      {answer ? (
        <AddStudentsResult
          mode={mode}
          modeId={modeId}
          failed={failed}
          onClose={onCancel}
          onRetry={retryFailed}
        />
      ) : (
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
            disabled={submitting}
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
            disabled={submitting}
          />
          {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
          <DialogActions>
            <Button
              variant="secondary"
              disabled={submitting}
              onClick={onCancel}
            >
              {t('students.create.cancel')}
            </Button>
            <Button
              ref={submitRef}
              type="submit"
              busy={submitting}
              busyLabel={t('students.create.submitting')}
            >
              {t('students.bulk.submit')}
            </Button>
          </DialogActions>
        </Form>
      )}
    </Dialog>
  )
}
