import { useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import {
  createCourse,
  deleteCourse,
  renameCourse,
  type Course,
} from '../api/courses'
import { courseDeleteImpact } from '../api/deleteImpact'
import { useLanguages } from '../api/useLanguages'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { LanguageSelect, LanguagesError } from '../ui/LanguageSelect'
import { StatusMessage } from '../ui/StatusMessage'
import { TextInput } from '../ui/TextInput'
import { useFieldErrors } from '../ui/useFieldErrors'
import { DeleteDialog } from './LessonDialogs'
import { useRefocusAfterError, useSubmit } from './useSubmit'

export function CreateCourseDialog({
  opener,
  onCancel,
  onCreated,
}: {
  opener: HTMLElement
  onCancel: () => void
  onCreated: (course: Course) => void
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const [instructionLanguage, setInstructionLanguage] = useState('')
  const [targetLanguage, setTargetLanguage] = useState('')
  const languages = useLanguages(true)
  const hintId = useId()
  const titleRef = useRef<HTMLInputElement>(null)
  const instructionRef = useRef<HTMLSelectElement>(null)
  const targetRef = useRef<HTMLSelectElement>(null)
  const fieldErrors = useFieldErrors(
    [
      { key: 'title', backend: 'title', ref: titleRef },
      {
        key: 'instructionLanguage',
        backend: 'instructionLanguage',
        ref: instructionRef,
      },
      { key: 'targetLanguage', backend: 'targetLanguage', ref: targetRef },
    ],
    { 'instructionLanguage:REQUIRED': t('courses.errors.languageRequired') },
  )
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run } = useSubmit()
  useRefocusAfterError(titleRef, error, submitting)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    fieldErrors.clearAll()
    fieldErrors.rememberFocus(event.currentTarget)
    void run(
      async () => {
        const created = await createCourse({
          title,
          instructionLanguage,
          targetLanguage: targetLanguage === '' ? null : targetLanguage,
        })
        onCreated(created)
      },
      (failure) => failure instanceof ApiError && fieldErrors.place(failure),
      fieldErrors.endRequest,
    )
  }

  return (
    <Dialog
      title={t('courses.create.title')}
      returnFocusTo={opener}
      initialFocus={titleRef}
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
          label={t('courses.create.titleLabel')}
          required
          value={title}
          onChange={(value) => {
            setTitle(value)
            fieldErrors.clear('title')
          }}
          error={errors.title}
          inputRef={titleRef}
        />
        <LanguageSelect
          label={t('courses.create.language')}
          ariaRequired
          languages={languages}
          describedBy={hintId}
          value={instructionLanguage}
          onChange={(value) => {
            setInstructionLanguage(value)
            fieldErrors.clear('instructionLanguage')
          }}
          error={errors.instructionLanguage}
          inputRef={instructionRef}
        />
        <LanguageSelect
          label={t('courses.create.targetLanguage')}
          languages={languages}
          noneLabel={t('courses.create.targetNone')}
          hint={t('courses.create.languageHint')}
          hintId={hintId}
          value={targetLanguage}
          onChange={(value) => {
            setTargetLanguage(value)
            fieldErrors.clear('targetLanguage')
          }}
          error={errors.targetLanguage}
          inputRef={targetRef}
        />
        <LanguagesError languages={languages} selectRef={instructionRef} />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {t('courses.create.cancel')}
          </Button>
          <Button
            type="submit"
            busy={submitting}
            busyLabel={t('courses.create.submitting')}
          >
            {t('courses.create.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}

export function RenameCourseDialog({
  course,
  opener,
  onCancel,
  onRenamed,
}: {
  course: Course
  opener: HTMLElement
  onCancel: () => void
  onRenamed: (course: Course) => void
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(course.title)
  const titleRef = useRef<HTMLInputElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'title', backend: 'title', ref: titleRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run } = useSubmit()
  useRefocusAfterError(titleRef, error, submitting)

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) {
      return
    }
    fieldErrors.clearAll()
    fieldErrors.rememberFocus(event.currentTarget)
    void run(
      async () => {
        onRenamed(await renameCourse(course.id, title))
      },
      (failure) => failure instanceof ApiError && fieldErrors.place(failure),
      fieldErrors.endRequest,
    )
  }

  return (
    <Dialog
      title={t('courses.rename.title')}
      returnFocusTo={opener}
      initialFocus={titleRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        <TextInput
          label={t('courses.create.titleLabel')}
          required
          value={title}
          onChange={(value) => {
            setTitle(value)
            fieldErrors.clear('title')
          }}
          error={errors.title}
          inputRef={titleRef}
        />
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button variant="secondary" disabled={submitting} onClick={onCancel}>
            {t('courses.create.cancel')}
          </Button>
          <Button
            type="submit"
            busy={submitting}
            busyLabel={t('courses.rename.submitting')}
          >
            {t('courses.rename.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}

export function DeleteCourseDialog({
  course,
  opener,
  onCancel,
  onDeleted,
  onGone,
}: {
  course: Course
  opener: HTMLElement
  onCancel: () => void
  onDeleted: () => void
  onGone: () => void
}) {
  const { t } = useTranslation()
  return (
    <DeleteDialog
      heading={t('courses.delete.title', { title: course.title })}
      body={t('courses.delete.body')}
      describeBody
      keepLabel={t('courses.delete.cancel')}
      confirmLabel={t('courses.delete.confirm')}
      busyLabel={t('courses.delete.confirming')}
      opener={opener}
      impact={{
        read: (signal) => courseDeleteImpact(course.id, signal),
        pluralKey: 'courses.delete.impact',
      }}
      send={async () => {
        await deleteCourse(course.id)
        onDeleted()
      }}
      onCancel={onCancel}
      onGone={onGone}
    />
  )
}
