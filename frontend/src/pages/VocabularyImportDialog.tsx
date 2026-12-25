import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { StudentCourse } from '../api/studentCourses'
import {
  countImportText,
  IMPORT_MAX_CHARS,
  IMPORT_MAX_LINES,
  type ImportReport,
  type ImportRequest,
} from '../api/vocabulary'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { languagePair } from '../ui/languagePair'
import { LiveStatus } from '../ui/LiveStatus'
import { sampleWords } from '../ui/sampleWords'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextArea } from '../ui/TextArea'
import { useSubmit } from './useSubmit'

// "Import words": a course and a pasted list, sent unchanged. The browser parses no line; it
// only counts, and refuses a blank text and one over the limits.
export function VocabularyImportDialog({
  courses,
  translationLanguage,
  opener,
  fallbackFocus,
  send,
  onCancel,
}: {
  // The courses offered now; at least one when the dialog opens.
  courses: StudentCourse[]
  translationLanguage: string | undefined
  opener: HTMLElement
  // Takes the focus when "Import" on the page is disabled at the close.
  fallbackFocus: RefObject<HTMLElement | null>
  send: (request: ImportRequest) => Promise<ImportReport>
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation()
  const [courseId, setCourseId] = useState(
    courses.length === 1 ? courses[0].id : '',
  )
  const [text, setText] = useState('')
  // The over-limit text as it was when the limit was crossed, so it is announced once.
  const [announcement, setAnnouncement] = useState('')
  const courseRef = useRef<HTMLSelectElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const { error, submitting, inFlight, run } = useSubmit()

  // The pressed button was disabled while busy, so the focus left it.
  useEffect(() => {
    if (error && !submitting) {
      submitRef.current?.focus()
    }
  }, [error, submitting])

  // The counter's figures for a text, and whether it can be sent.
  function measure(value: string) {
    const { lines, chars } = countImportText(value)
    const format = new Intl.NumberFormat(i18n.resolvedLanguage)
    const counter = t('vocabulary.import.counter', {
      lines: format.format(lines),
      chars: format.format(chars),
    })
    const over = lines > IMPORT_MAX_LINES || chars > IMPORT_MAX_CHARS
    return {
      blank: lines === 0,
      counter,
      overError: over
        ? `${counter} ${t('vocabulary.import.overLimit')}`
        : undefined,
    }
  }

  const { blank, counter, overError } = measure(text)

  function changeText(value: string) {
    setText(value)
    const next = measure(value).overError
    setAnnouncement((current) => (next ? current || next : ''))
  }

  const course = courses.find((item) => item.id === courseId)
  const sourceLanguage = course?.targetLanguage ?? undefined
  const sample = sourceLanguage ? sampleWords[sourceLanguage] : undefined
  const translated = translationLanguage
    ? sampleWords[translationLanguage]
    : undefined

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || blank || overError) {
      return
    }
    void run(
      async () => {
        await send({ ...(courseId ? { courseId } : {}), text })
      },
      () => false,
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
          inputRef={courseRef}
          disabled={submitting}
          onChange={setCourseId}
        />
        {sourceLanguage && translationLanguage ? (
          <Text>{languagePair(t, sourceLanguage, translationLanguage)}</Text>
        ) : null}
        <TextArea
          label={t('vocabulary.import.text')}
          rows={10}
          spellCheck={false}
          value={text}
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
              ) : null}
            </>
          }
          limits={overError ? undefined : counter}
          error={overError}
          errorIsCounter
        />
        <LiveStatus message={announcement} />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {t('vocabulary.cancel')}
          </Button>
          <Button
            ref={submitRef}
            type="submit"
            disabled={blank || !!overError}
            busy={submitting}
            busyLabel={t('vocabulary.import.submitting')}
          >
            {t('vocabulary.import.action')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
