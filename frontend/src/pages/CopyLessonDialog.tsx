import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import type { Course } from '../api/courses'
import { copyLesson, type Lesson } from '../api/lessons'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { FieldSpace } from '../ui/FieldSpace'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { useFieldErrors } from '../ui/useFieldErrors'
import { useMatchingCourses } from './useMatchingCourses'
import { useSubmit } from './useSubmit'

// The dialog that copies a lesson to the end of one of the teacher's courses with the same
// languages. The course and the lesson being gone are answered alike (404), so it reads the
// course list again to tell them apart.
export function CopyLessonDialog({
  courseId,
  lesson,
  opener,
  fallbackFocus,
  onCancel,
  onCopied,
  onLessonGone,
  onCourseGone,
}: {
  courseId: string
  lesson: Lesson
  opener: HTMLElement
  // Gets the focus when a list reload dropped the opener's row.
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onCopied: (created: Lesson, target: Course) => void
  // Closing the dialog after the lesson turned out to be gone.
  onLessonGone: () => void
  // The current course is gone.
  onCourseGone: () => void
}) {
  const { t } = useTranslation()
  const { phase, courses, retrying, reload, retry } = useMatchingCourses(
    courseId,
    onCourseGone,
  )
  const [choice, setChoice] = useState(courseId)
  // The title of the chosen course that turned out to be gone.
  const [goneCourse, setGoneCourse] = useState<string>()
  const [lessonGone, setLessonGone] = useState(false)
  // The title of the course that refused the copy as full.
  const [fullCourse, setFullCourse] = useState<string>()
  // The target of a 404 that could not be told apart yet: the list read failed.
  const unclassified = useRef<Course>(undefined)
  const selectRef = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'course', backend: 'courseId', ref: selectRef },
  ])
  const { error, submitting, inFlight, run, clearError } = useSubmit()

  // When the answer replaces what had the focus (Cancel, the busy retry, the select), the
  // focus goes to the select or to "Try again"; a person who moved it elsewhere keeps it.
  useEffect(() => {
    const active = document.activeElement
    const lost =
      active === null ||
      active === document.body ||
      active instanceof HTMLDialogElement
    if (phase === 'ready' && (lost || active === cancelRef.current)) {
      selectRef.current?.focus()
    } else if (phase === 'error' && lost) {
      retryRef.current?.focus()
    }
  }, [phase])

  // The select and the buttons are disabled while the request runs, so these wait for its end.
  useEffect(() => {
    if (submitting) {
      return
    }
    if (lessonGone) {
      closeRef.current?.focus()
    } else if (goneCourse !== undefined) {
      selectRef.current?.focus()
    } else if (error || fullCourse !== undefined) {
      submitRef.current?.focus()
    }
  }, [submitting, lessonGone, goneCourse, error, fullCourse])

  // After a 404, with a list that holds the current course.
  function classify(listed: Course[], target: Course) {
    unclassified.current = undefined
    if (listed.some((course) => course.id === target.id)) {
      setLessonGone(true)
    } else {
      setChoice('')
      setGoneCourse(target.title)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || phase !== 'ready' || lessonGone) {
      return
    }
    fieldErrors.clearAll()
    const target = courses.find((course) => course.id === choice)
    if (!target) {
      clearError()
      fieldErrors.show({ course: t('coursePicker.required') })
      return
    }
    setGoneCourse(undefined)
    setFullCourse(undefined)
    void run(
      async () => {
        let created: Lesson
        try {
          created = await copyLesson(target.id, lesson.id)
        } catch (failure) {
          if (!(failure instanceof ApiError) || failure.status !== 404) {
            throw failure
          }
          unclassified.current = target
          const listed = await reload()
          if (listed) {
            classify(listed, target)
          }
          return
        }
        onCopied(created, target)
      },
      (failure) => {
        if (
          failure instanceof ApiError &&
          failure.status === 409 &&
          failure.code === 'LESSON_LIMIT_REACHED'
        ) {
          setFullCourse(target.title)
          return true
        }
        return false
      },
    )
  }

  async function onRetry() {
    const listed = await retry()
    if (listed && unclassified.current !== undefined) {
      classify(listed, unclassified.current)
    }
  }

  const close = lessonGone ? onLessonGone : onCancel
  const labels = Object.fromEntries(
    courses.map((course) => [
      course.id,
      course.id === courseId
        ? t('coursePicker.current', { title: course.title })
        : course.title,
    ]),
  )

  return (
    <Dialog
      title={t('lessons.copy.title', { title: lesson.title })}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={() => {
        if (!inFlight.current) {
          close()
        }
      }}
      onClose={close}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        {lessonGone ? null : (
          <>
            <Text>{t('lessons.copy.body')}</Text>
            <FieldSpace>
              {phase === 'loading' ? <Text>{t('ui.loading')}</Text> : null}
              {phase === 'error' ? (
                <StatusMessage tone="danger">
                  {t('coursePicker.loadFailed')}
                </StatusMessage>
              ) : null}
              {phase === 'ready' ? (
                <Select
                  label={t('coursePicker.field')}
                  placeholder={
                    choice === '' ? t('coursePicker.placeholder') : undefined
                  }
                  ariaRequired
                  value={choice}
                  options={courses.map((course) => course.id)}
                  labels={labels}
                  error={fieldErrors.errors.course}
                  inputRef={selectRef}
                  disabled={submitting}
                  onChange={(value) => {
                    setChoice(value)
                    setGoneCourse(undefined)
                    setFullCourse(undefined)
                    clearError()
                    fieldErrors.clear('course')
                  }}
                />
              ) : null}
            </FieldSpace>
          </>
        )}
        {lessonGone ? (
          <StatusMessage tone="danger">{t('lessons.copy.gone')}</StatusMessage>
        ) : null}
        {phase === 'ready' && goneCourse !== undefined ? (
          <StatusMessage tone="danger">
            {t('coursePicker.gone', { course: goneCourse })}
          </StatusMessage>
        ) : null}
        {phase === 'ready' && fullCourse !== undefined ? (
          <StatusMessage tone="danger">
            {t('lessons.copy.limit', { course: fullCourse })}
          </StatusMessage>
        ) : null}
        {phase === 'ready' && error ? (
          <StatusMessage tone="danger">{error}</StatusMessage>
        ) : null}
        <DialogActions>
          {lessonGone ? (
            <Button
              ref={closeRef}
              variant="secondary"
              disabled={submitting}
              onClick={onLessonGone}
            >
              {t('lessons.copy.close')}
            </Button>
          ) : (
            <Button
              ref={cancelRef}
              variant="secondary"
              disabled={submitting}
              onClick={onCancel}
            >
              {t('lessons.copy.cancel')}
            </Button>
          )}
          {!lessonGone && phase !== 'error' ? (
            <Button
              ref={submitRef}
              type="submit"
              disabled={phase === 'loading'}
              busy={submitting}
              busyLabel={t('lessons.copy.submitting')}
            >
              {t('lessons.copy.submit')}
            </Button>
          ) : null}
          {!lessonGone && phase === 'error' ? (
            <Button
              ref={retryRef}
              variant="secondary"
              ariaDisabled={retrying}
              onClick={() => void onRetry()}
            >
              {t('ui.tryAgain')}
            </Button>
          ) : null}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
