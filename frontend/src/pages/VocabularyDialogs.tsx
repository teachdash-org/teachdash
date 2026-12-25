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
import type {
  NewVocabularyEntry,
  VocabularyChange,
  VocabularyEntry,
} from '../api/vocabulary'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { languagePair } from '../ui/languagePair'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextArea } from '../ui/TextArea'
import { TextInput } from '../ui/TextInput'
import { useFieldErrors } from '../ui/useFieldErrors'
import { useSubmit } from './useSubmit'

// "Add word": a course, the word, its translation and an optional sentence, sent as typed
// with no check in the browser. A refusal about the course reads the courses again.
export function AddWordDialog({
  courses,
  translationLanguage,
  translationLabel,
  deactivatedHint,
  opener,
  fallbackFocus,
  onRefreshCourses,
  send,
  onCancel,
  onAdded,
}: {
  // The courses offered now; at least one when the dialog opens.
  courses: StudentCourse[]
  translationLanguage: string | undefined
  // "Translation", or the label that names the language.
  translationLabel?: string
  // The alert when a re-read shows that the student is deactivated.
  deactivatedHint?: string
  opener: HTMLElement
  // Takes the focus when "Add word" is disabled at the close.
  fallbackFocus: RefObject<HTMLElement | null>
  onRefreshCourses: () => Promise<
    { offered: StudentCourse[]; student?: { active: boolean } } | undefined
  >
  send: (entry: NewVocabularyEntry) => Promise<void>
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
  // the dialog is still busy, so the message and the new choices come together. A read that
  // shows the student deactivated replaces the message.
  async function recover(failure: unknown): Promise<never> {
    if (!(failure instanceof ApiError)) {
      throw failure
    }
    const gone = failure.status === 404
    if (!gone && failure.code !== 'TRANSLATION_NOT_APPLICABLE') {
      throw failure
    }
    if (gone) {
      choiceCleared.current = true
      setCourseId('')
    }
    const read = await onRefreshCourses()
    if (read && !read.offered.some((item) => item.id === courseId)) {
      choiceCleared.current = true
      setCourseId('')
    }
    const deactivated =
      read?.student?.active === false ? deactivatedHint : undefined
    if (!deactivated && !gone) {
      throw failure
    }
    throw new ApiError({
      message: deactivated ?? t('vocabulary.errors.courseGone'),
      status: failure.status,
    })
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
          await send({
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
          label={translationLabel ?? t('vocabulary.form.translation')}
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

// "Edit word": the word, the translation and the sentence; course, lesson and languages are
// read-only. Only the fields that differ from what the dialog opened with are sent.
export function EditWordDialog({
  entry,
  opener,
  fallbackFocus,
  send,
  onCancel,
  onSaved,
  onGone,
}: {
  entry: VocabularyEntry
  opener: HTMLElement
  // Takes the focus when the row left the list while the dialog was open.
  fallbackFocus: RefObject<HTMLElement | null>
  send: (change: VocabularyChange) => Promise<VocabularyEntry>
  onCancel: () => void
  onSaved: (saved: VocabularyEntry) => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState(entry.text)
  const [translation, setTranslation] = useState(entry.translation)
  const [context, setContext] = useState(entry.context ?? '')
  const textRef = useRef<HTMLInputElement>(null)
  const translationRef = useRef<HTMLInputElement>(null)
  const contextRef = useRef<HTMLTextAreaElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'text', backend: 'text', ref: textRef },
    { key: 'translation', backend: 'translation', ref: translationRef },
    { key: 'context', backend: 'context', ref: contextRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run, clearError } = useSubmit()

  useEffect(() => {
    if (error && !submitting) {
      submitRef.current?.focus()
    }
  }, [error, submitting])

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    clearError()
    fieldErrors.clearAll()
    const change: VocabularyChange = {
      ...(text !== entry.text ? { text } : {}),
      ...(translation !== entry.translation ? { translation } : {}),
      ...(context !== (entry.context ?? '') ? { context } : {}),
    }
    void run(
      async () => onSaved(await send(change)),
      (failure) => {
        if (failure instanceof ApiError && failure.status === 404) {
          onGone()
          return true
        }
        return failure instanceof ApiError && fieldErrors.place(failure)
      },
    )
  }

  return (
    <Dialog
      title={t('vocabulary.edit.title')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={textRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        <div>
          {entry.course ? (
            <Text wrap noMargin>
              {t('vocabulary.edit.course', { title: entry.course.title })}
            </Text>
          ) : null}
          {entry.lesson ? (
            <Text wrap noMargin>
              {t('vocabulary.edit.lesson', { title: entry.lesson.title })}
            </Text>
          ) : null}
          <Text>
            {t('vocabulary.edit.languages', {
              pair: languagePair(
                t,
                entry.sourceLanguage,
                entry.translationLanguage,
              ),
            })}
          </Text>
        </div>
        <TextInput
          label={t('vocabulary.form.word')}
          autoComplete="off"
          lang={entry.sourceLanguage}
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
          lang={entry.translationLanguage}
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
          lang={entry.sourceLanguage}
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
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {t('vocabulary.cancel')}
          </Button>
          <Button
            ref={submitRef}
            type="submit"
            busy={submitting}
            busyLabel={t('vocabulary.edit.submitting')}
          >
            {t('vocabulary.edit.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
