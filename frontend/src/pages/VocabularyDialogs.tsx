import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import type { StudentCourse } from '../api/studentCourses'
import { createVocabularyEntry } from '../api/vocabulary'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { TextArea } from '../ui/TextArea'
import { TextInput } from '../ui/TextInput'
import { useFieldErrors } from '../ui/useFieldErrors'
import { useSubmit } from './useSubmit'

// "Add word": a course, the word, its translation and an optional sentence, sent as typed
// with no check in the browser. A refusal about the course reads the courses again.
export function AddWordDialog({
  courses,
  translationLanguage,
  opener,
  fallbackFocus,
  onRefreshCourses,
  onCancel,
  onAdded,
}: {
  // The courses offered now; at least one when the dialog opens.
  courses: StudentCourse[]
  translationLanguage: string | undefined
  opener: HTMLElement
  // Takes the focus when "Add word" is disabled at the close.
  fallbackFocus: RefObject<HTMLElement | null>
  onRefreshCourses: () => Promise<StudentCourse[] | undefined>
  onCancel: () => void
  onAdded: (word: string) => void
}) {
  const { t } = useTranslation()
  const [courseId, setCourseId] = useState(
    courses.length === 1 ? courses[0].id : '',
  )
  const [text, setText] = useState('')
  const [translation, setTranslation] = useState('')
  const [context, setContext] = useState('')
  const courseRef = useRef<HTMLSelectElement>(null)
  const textRef = useRef<HTMLInputElement>(null)
  const translationRef = useRef<HTMLInputElement>(null)
  const contextRef = useRef<HTMLTextAreaElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // The last refusal cleared the course choice: the select takes the focus.
  const choiceCleared = useRef(false)
  const fieldErrors = useFieldErrors(
    [
      { key: 'course', backend: 'courseId', ref: courseRef },
      { key: 'text', backend: 'text', ref: textRef },
      { key: 'translation', backend: 'translation', ref: translationRef },
      { key: 'context', backend: 'context', ref: contextRef },
    ],
    { 'courseId:REQUIRED': t('vocabulary.errors.courseRequired') },
  )
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run, clearError } = useSubmit()
  const course = courses.find((item) => item.id === courseId)
  const sourceLanguage = course?.targetLanguage ?? undefined

  // After a refusal shown as a message: on "Cancel" when "Add" is gone, on the select when
  // the choice was cleared, else on "Add".
  useEffect(() => {
    if (!error || submitting) {
      return
    }
    if (courses.length === 0) {
      cancelRef.current?.focus()
    } else if (choiceCleared.current) {
      courseRef.current?.focus()
    } else {
      submitRef.current?.focus()
    }
  }, [error, submitting, courses.length])

  // The course is gone (404) or gives no translation (409): read the courses again while
  // the dialog is still busy, so the message and the new choices come together.
  async function recover(failure: unknown): Promise<never> {
    if (failure instanceof ApiError && failure.status === 404) {
      choiceCleared.current = true
      setCourseId('')
      await onRefreshCourses()
      throw new ApiError({
        message: t('vocabulary.errors.courseGone'),
        status: 404,
      })
    }
    if (
      failure instanceof ApiError &&
      failure.code === 'TRANSLATION_NOT_APPLICABLE'
    ) {
      const offered = await onRefreshCourses()
      if (offered && !offered.some((item) => item.id === courseId)) {
        choiceCleared.current = true
        setCourseId('')
      }
    }
    throw failure
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || courses.length === 0) {
      return
    }
    clearError()
    fieldErrors.clearAll()
    choiceCleared.current = false
    void run(
      async () => {
        try {
          await createVocabularyEntry({
            ...(courseId ? { courseId } : {}),
            text,
            translation,
            context,
          })
        } catch (failure) {
          await recover(failure)
        }
        onAdded(text)
      },
      (failure) => failure instanceof ApiError && fieldErrors.place(failure),
    )
  }

  return (
    <Dialog
      title={t('vocabulary.add.title')}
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
          error={errors.course}
          inputRef={courseRef}
          onChange={(value) => {
            setCourseId(value)
            fieldErrors.clear('course')
          }}
        />
        <TextInput
          label={t('vocabulary.form.word')}
          autoComplete="off"
          lang={sourceLanguage}
          value={text}
          onChange={(value) => {
            setText(value)
            fieldErrors.clear('text')
          }}
          error={errors.text}
          inputRef={textRef}
        />
        <TextInput
          label={t('vocabulary.form.translation')}
          autoComplete="off"
          lang={translationLanguage}
          value={translation}
          onChange={(value) => {
            setTranslation(value)
            fieldErrors.clear('translation')
          }}
          error={errors.translation}
          inputRef={translationRef}
        />
        <TextArea
          label={t('vocabulary.form.context')}
          rows={4}
          lang={sourceLanguage}
          value={context}
          onChange={(value) => {
            setContext(value)
            fieldErrors.clear('context')
          }}
          error={errors.context}
          textareaRef={contextRef}
        />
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
              busy={submitting}
              busyLabel={t('vocabulary.add.submitting')}
            >
              {t('vocabulary.add.submit')}
            </Button>
          )}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
