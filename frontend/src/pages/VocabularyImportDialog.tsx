import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import type { StudentCourse } from '../api/studentCourses'
import {
  countImportText,
  IMPORT_MAX_CHARS,
  IMPORT_MAX_LINES,
  type ImportReport,
  type ImportRequest,
  type RejectedLine,
} from '../api/vocabulary'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { FieldErrors } from '../ui/FieldErrors'
import { Form } from '../ui/Form'
import { languagePair } from '../ui/languagePair'
import { LiveStatus } from '../ui/LiveStatus'
import { sampleWords } from '../ui/sampleWords'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextArea } from '../ui/TextArea'
import { useFieldErrors } from '../ui/useFieldErrors'
import { useCourseRecovery, type RefreshCourses } from './useCourseRecovery'
import { useSubmit } from './useSubmit'

// The key of the reason shown for a rejected line, by the backend's `field` and `code`.
const REASONS: Record<string, string> = {
  'line:INVALID_FORMAT': 'format',
  'text:REQUIRED': 'noWord',
  'translation:REQUIRED': 'noTranslation',
  'text:TOO_LONG': 'longWord',
  'translation:TOO_LONG': 'longTranslation',
}

// The texts of the dialog that the teacher's page says in its own words.
export type ImportTexts = {
  added: (count: number) => string
  skipped: (count: number) => string
  // The words would take the dictionary over its limit.
  full: string
}

// "Import words": a course and a pasted list, sent unchanged. The browser parses no line; it
// only counts, and refuses a blank text and one over the limits. Rejected lines stay in the
// dialog with their reasons.
export function VocabularyImportDialog({
  courses,
  translationLanguage,
  deactivatedHint,
  texts,
  opener,
  fallbackFocus,
  onRefreshCourses,
  send,
  onCancel,
  onPartial,
  onImported,
}: {
  // The courses offered now; at least one when the dialog opens.
  courses: StudentCourse[]
  translationLanguage: string | undefined
  // The alert when a re-read shows that the student is deactivated.
  deactivatedHint?: string
  // The student's own texts where not given.
  texts?: ImportTexts
  opener: HTMLElement
  // Takes the focus when "Import" on the page is disabled at the close.
  fallbackFocus: RefObject<HTMLElement | null>
  onRefreshCourses: RefreshCourses
  send: (request: ImportRequest) => Promise<ImportReport>
  onCancel: () => void
  // Lines were rejected and the dialog stays: the list is to be read again.
  onPartial: () => void
  // Nothing was rejected: the dialog is done, with the page's message.
  onImported: (message: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [courseId, setCourseId] = useState(
    courses.length === 1 ? courses[0].id : '',
  )
  const [text, setText] = useState('')
  // The over-limit text as it was when the limit was crossed, so it is announced once.
  const [announcement, setAnnouncement] = useState('')
  // The last answer that rejected lines, until the next submit.
  const [result, setResult] = useState<{
    summary: string
    rejected: string[]
  }>()
  // The primary reads "Try again" after a network or 5xx failure, until the next submit.
  const [failed, setFailed] = useState(false)
  // What all answers of this dialog added and skipped.
  const totals = useRef({ added: 0, skipped: 0 })
  const textRef = useRef<HTMLTextAreaElement>(null)
  const bannerId = useId()
  const rejectedId = useId()
  const { error, submitting, inFlight, run, clearError } = useSubmit()
  const { courseRef, submitRef, cancelRef, recover, reset } = useCourseRecovery(
    {
      courses,
      courseId,
      setCourseId,
      deactivatedHint,
      onRefreshCourses,
      error,
      submitting,
    },
  )

  // The pressed button was disabled while busy, so the focus left it.
  useEffect(() => {
    if (result && !submitting) {
      textRef.current?.focus()
    }
  }, [result, submitting])

  // The counter's figures for a text, and whether it can be sent.
  function measure(value: string) {
    const { lines, chars } = countImportText(value)
    const format = new Intl.NumberFormat(i18n.resolvedLanguage)
    const counter = t('vocabulary.import.counter', {
      lines: format.format(lines),
      chars: format.format(chars),
    })
    const limitError = `${counter} ${t('vocabulary.import.overLimit')}`
    const over = lines > IMPORT_MAX_LINES || chars > IMPORT_MAX_CHARS
    return {
      blank: lines === 0,
      counter,
      limitError,
      overError: over ? limitError : undefined,
    }
  }

  const { blank, counter, limitError, overError } = measure(text)
  const fieldErrors = useFieldErrors(
    [
      { key: 'course', backend: 'courseId', ref: courseRef },
      { key: 'text', backend: 'text', ref: textRef },
    ],
    {
      'courseId:REQUIRED': t('vocabulary.errors.courseRequired'),
      // The text is locked while it is sent, so the counter is the one the backend refused.
      'text:TOO_LONG': limitError,
    },
  )
  // The browser's own count comes first; a change of the text removes the backend's message.
  const textError = overError ?? fieldErrors.errors.text

  function changeText(value: string) {
    setText(value)
    fieldErrors.clear('text')
    const next = measure(value).overError
    setAnnouncement((current) => (next ? current || next : ''))
  }

  const course = courses.find((item) => item.id === courseId)
  // No course yet: the pair and the example come once one is chosen.
  const unchosen = !course && !!translationLanguage
  const sourceLanguage = course?.targetLanguage ?? undefined
  const sample = sourceLanguage ? sampleWords[sourceLanguage] : undefined
  const translated = translationLanguage
    ? sampleWords[translationLanguage]
    : undefined

  // The counts of an answer as one sentence; only "added" is said when it is zero.
  function summary(added: number, skipped: number, rejected: number) {
    const parts = [
      texts?.added(added) ?? t('vocabulary.import.added', { count: added }),
      skipped
        ? (texts?.skipped(skipped) ??
          t('vocabulary.import.skipped', { count: skipped }))
        : '',
      rejected ? t('vocabulary.import.rejected', { count: rejected }) : '',
    ]
    return `${parts.filter(Boolean).join(', ')}.`
  }

  function rejectedLine({ line, field, code }: RejectedLine, sent: string[]) {
    return t('vocabulary.import.rejectedLine', {
      number: line,
      reason: t(
        `vocabulary.import.reasons.${REASONS[`${field}:${code}`] ?? 'unknown'}`,
      ),
      line: sent[line - 1] ?? '',
    })
  }

  function take({ added, skipped, rejected }: ImportReport) {
    totals.current.added += added
    totals.current.skipped += skipped
    if (rejected.length === 0) {
      const total = totals.current
      const message = summary(total.added, total.skipped, 0)
      onImported(
        total.added
          ? `${message} ${t('vocabulary.import.otherWords')}`
          : message,
      )
      return
    }
    // The line numbers are those of the text just sent.
    const sent = text.split(/\r?\n/)
    setText(rejected.map(({ line }) => sent[line - 1] ?? '').join('\n'))
    setResult({
      summary: summary(added, skipped, rejected.length),
      rejected: rejected.map((item) => rejectedLine(item, sent)),
    })
    onPartial()
  }

  // A refusal of the whole import says that nothing was added.
  function refusal(failure: unknown) {
    if (!(failure instanceof ApiError)) {
      return failure
    }
    const message =
      failure.code === 'TRANSLATION_NOT_APPLICABLE'
        ? `${t('vocabulary.import.nothingAdded')} ${failure.message}`
        : failure.code === 'VOCABULARY_LIMIT_REACHED'
          ? (texts?.full ?? t('vocabulary.import.full'))
          : undefined
    return message
      ? new ApiError({ message, status: failure.status, code: failure.code })
      : failure
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || courses.length === 0 || blank || overError) {
      return
    }
    reset()
    clearError()
    fieldErrors.clearAll()
    setResult(undefined)
    setFailed(false)
    void run(
      async () => {
        take(
          await send({ ...(courseId ? { courseId } : {}), text }).catch(
            (failure: unknown) => recover(refusal(failure)),
          ),
        )
      },
      (failure) => {
        if (failure instanceof ApiError) {
          if (fieldErrors.place(failure)) {
            return true
          }
          setFailed(failure.status === undefined || failure.status >= 500)
        }
        return false
      },
    )
  }

  return (
    <Dialog
      title={t('vocabulary.import.title')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={courseRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      onClose={onCancel}
      busy={submitting}
      fullScreenNarrow
    >
      <Form onSubmit={onSubmit}>
        <Select
          label={t('vocabulary.form.course')}
          placeholder={t('vocabulary.form.coursePlaceholder')}
          value={courseId}
          options={courses.map((item) => item.id)}
          labels={Object.fromEntries(
            courses.map((item) => [item.id, item.title]),
          )}
          error={fieldErrors.errors.course}
          inputRef={courseRef}
          disabled={submitting}
          onChange={(value) => {
            setCourseId(value)
            fieldErrors.clear('course')
          }}
        />
        {sourceLanguage && translationLanguage ? (
          <Text>{languagePair(t, sourceLanguage, translationLanguage)}</Text>
        ) : unchosen ? (
          // The line's height, so that the dialog does not grow when a course is chosen.
          <div aria-hidden="true">
            <Text>{'\u00a0'}</Text>
          </div>
        ) : null}
        <StatusMessage tone="neutral" id={bannerId}>
          {result?.summary}
        </StatusMessage>
        <TextArea
          label={t('vocabulary.import.text')}
          rows={10}
          spellCheck={false}
          value={text}
          textareaRef={textRef}
          onChange={changeText}
          disabled={submitting}
          hint={
            // The example needs both languages of the chosen course.
            <>
              {t('vocabulary.import.hint')}
              {sample && translated ? (
                <>
                  {' '}
                  <br />
                  <span lang={sourceLanguage}>{sample}</span>
                  {' — '}
                  <span lang={translationLanguage}>{translated}</span>
                </>
              ) : unchosen ? (
                // The example's line, held the same way.
                <>
                  {' '}
                  <br />
                  {'\u00a0'}
                </>
              ) : null}
            </>
          }
          limits={textError === limitError ? undefined : counter}
          error={textError}
          errorIsCounter={textError === limitError}
          invalid={result !== undefined}
          describedBy={result ? `${bannerId} ${rejectedId}` : undefined}
        >
          <FieldErrors id={rejectedId} messages={result?.rejected ?? []} />
        </TextArea>
        <LiveStatus message={announcement} />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button
            ref={cancelRef}
            variant="secondary"
            disabled={submitting}
            onClick={onCancel}
          >
            {t('vocabulary.cancel')}
          </Button>
          {courses.length === 0 ? null : (
            <Button
              ref={submitRef}
              type="submit"
              disabled={blank || !!overError}
              busy={submitting}
              busyLabel={t('vocabulary.import.submitting')}
            >
              {t(failed ? 'ui.tryAgain' : 'vocabulary.import.action')}
            </Button>
          )}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
