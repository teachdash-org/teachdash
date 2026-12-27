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
  VocabularyKind,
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
import { useCourseRecovery, type RefreshCourses } from './useCourseRecovery'
import { useSubmit } from './useSubmit'
import { useDialogKind, type PageKind } from './useVocabularyCourses'
import type { EntryTexts, KindTexts } from './vocabularyTexts'

// The add dialog: a course, the word or term, its translation or definition and an optional
// sentence or example, sent as typed with no check in the browser. A refusal about the course
// reads the courses again.
export function AddWordDialog({
  courses,
  pageKind,
  texts,
  translationLanguage,
  translationLabel,
  opener,
  fallbackFocus,
  onRefreshCourses,
  send,
  onCancel,
  onAdded,
}: {
  // The courses offered now; at least one when the dialog opens.
  courses: StudentCourse[]
  // What the courses read take.
  pageKind: PageKind
  texts: KindTexts
  translationLanguage: string | undefined
  // The label of a word's translation that names the language.
  translationLabel?: string
  opener: HTMLElement
  // Takes the focus when the add button is disabled at the close.
  fallbackFocus: RefObject<HTMLElement | null>
  onRefreshCourses: RefreshCourses
  send: (entry: NewVocabularyEntry, kind: VocabularyKind) => Promise<void>
  onCancel: () => void
  // `course` is the title of the course it was added for.
  onAdded: (word: string, kind: VocabularyKind, course: string) => void
}) {
  const { t } = useTranslation()
  const [courseId, setCourseId] = useState(
    courses.length === 1 ? courses[0].id : '',
  )
  const [text, setText] = useState('')
  const [translation, setTranslation] = useState('')
  const [context, setContext] = useState('')
  const textRef = useRef<HTMLInputElement>(null)
  const translationRef = useRef<HTMLInputElement>(null)
  const definitionRef = useRef<HTMLTextAreaElement>(null)
  const contextRef = useRef<HTMLTextAreaElement>(null)
  const { error, submitting, inFlight, run, clearError } = useSubmit()
  const course = courses.find((item) => item.id === courseId)
  const { title, kind } = useDialogKind(pageKind, course)
  // The alert when a re-read shows that the student is deactivated.
  const { deactivatedHint } = texts[title]
  const { fields } = texts[kind]
  const multiline = kind === 'TERM'
  // The one-line field would drop the line breaks of a definition: a space each.
  if (!multiline && /[\r\n]/.test(translation)) {
    setTranslation(translation.replace(/\r\n|\r|\n/g, ' '))
  }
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
  const fieldErrors = useFieldErrors(
    [
      { key: 'course', backend: 'courseId', ref: courseRef },
      { key: 'text', backend: 'text', ref: textRef },
      {
        key: 'translation',
        backend: 'translation',
        ref: multiline ? definitionRef : translationRef,
      },
      { key: 'context', backend: 'context', ref: contextRef },
    ],
    { 'courseId:REQUIRED': t('vocabulary.errors.courseRequired') },
  )
  const { errors } = fieldErrors
  // A term is in the course's instruction language, a word in its target language.
  const sourceLanguage =
    (kind === 'TERM' ? course?.instructionLanguage : course?.targetLanguage) ??
    undefined

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || courses.length === 0) {
      return
    }
    clearError()
    fieldErrors.clearAll()
    reset()
    const sent = kind === 'TERM' ? 'TERM' : 'WORD'
    const courseTitle = course?.title ?? ''
    void run(
      async () => {
        try {
          await send(
            {
              ...(courseId ? { courseId } : {}),
              text,
              translation,
              context,
            },
            sent,
          )
        } catch (failure) {
          await recover(failure)
        }
        onAdded(text, sent, courseTitle)
      },
      (failure) => failure instanceof ApiError && fieldErrors.place(failure),
    )
  }

  const translationProps = {
    label:
      kind === 'WORD'
        ? (translationLabel ?? fields.translation)
        : fields.translation,
    lang:
      kind === 'WORD'
        ? translationLanguage
        : kind === 'TERM'
          ? sourceLanguage
          : undefined,
    value: translation,
    onChange: (value: string) => {
      setTranslation(value)
      fieldErrors.clear('translation')
    },
    error: errors.translation,
  }

  return (
    <Dialog
      title={texts[title].addTitle}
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
          label={fields.text}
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
        {multiline ? (
          <TextArea
            {...translationProps}
            rows={3}
            textareaRef={definitionRef}
          />
        ) : (
          <TextInput
            {...translationProps}
            autoComplete="off"
            inputRef={translationRef}
          />
        )}
        <TextArea
          label={fields.context}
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

// "Edit word" or "Edit term": the three texts; course, lesson and a word's languages are
// read-only. Only the fields that differ from what the dialog opened with are sent.
export function EditWordDialog({
  entry,
  texts,
  noLang,
  opener,
  fallbackFocus,
  send,
  onCancel,
  onSaved,
  onGone,
}: {
  entry: VocabularyEntry
  // Those of the entry's kind.
  texts: EntryTexts
  noLang?: boolean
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
  const definitionRef = useRef<HTMLTextAreaElement>(null)
  const contextRef = useRef<HTMLTextAreaElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const multiline = entry.kind === 'TERM'
  const sourceLanguage = noLang ? undefined : entry.sourceLanguage
  // The last of the read-only lines keeps the gap under it; a term has no languages line.
  const hasLanguages = entry.translationLanguage !== null
  const fieldErrors = useFieldErrors([
    { key: 'text', backend: 'text', ref: textRef },
    {
      key: 'translation',
      backend: 'translation',
      ref: multiline ? definitionRef : translationRef,
    },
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

  const translationProps = {
    label: texts.fields.translation,
    value: translation,
    onChange: (value: string) => {
      setTranslation(value)
      fieldErrors.clear('translation')
    },
    error: errors.translation,
  }

  return (
    <Dialog
      title={texts.editTitle}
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
            <Text wrap noMargin={!!entry.lesson || hasLanguages}>
              {t('vocabulary.edit.course', { title: entry.course.title })}
            </Text>
          ) : null}
          {entry.lesson ? (
            <Text wrap noMargin={hasLanguages}>
              {t('vocabulary.edit.lesson', { title: entry.lesson.title })}
            </Text>
          ) : null}
          {entry.translationLanguage === null ? null : (
            <Text>
              {t('vocabulary.edit.languages', {
                pair: languagePair(
                  t,
                  entry.sourceLanguage,
                  entry.translationLanguage,
                ),
              })}
            </Text>
          )}
        </div>
        <TextInput
          label={texts.fields.text}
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
        {multiline ? (
          <TextArea
            {...translationProps}
            lang={sourceLanguage}
            rows={3}
            textareaRef={definitionRef}
          />
        ) : (
          <TextInput
            {...translationProps}
            lang={entry.translationLanguage ?? undefined}
            autoComplete="off"
            inputRef={translationRef}
          />
        )}
        <TextArea
          label={texts.fields.context}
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
