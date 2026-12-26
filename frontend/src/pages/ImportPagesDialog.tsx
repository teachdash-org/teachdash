import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui/Button'
import { ButtonRow } from '../ui/ButtonRow'
import { Dialog, DialogActions } from '../ui/Dialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { focusUnmoved } from '../ui/focusUnmoved'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { useLessonTarget, type Appeared } from './useLessonTarget'

const PART_LIMIT = 20

// Why a start was refused; `targetGone` also asks for the lists to be read again.
export type StartRefusal =
  'start' | 'notReady' | 'targetGone' | 'DRAFT_RUNNING' | 'PAGE_ALREADY_DRAFTED'

const REFUSAL_KEYS = {
  start: 'imports.pages.errors.start',
  notReady: 'imports.region.errors.notReady',
  targetGone: 'items.moveTo.targetGone',
  DRAFT_RUNNING: 'imports.pages.errors.DRAFT_RUNNING',
  PAGE_ALREADY_DRAFTED: 'imports.pages.errors.PAGE_ALREADY_DRAFTED',
} as const

export type StartChoice = {
  courseId: string
  lessonId: string
  // For the heading of the draft's panel.
  title: string
  lang: string
}

// Chooses the course and the lesson the chosen pages are added to, and starts it.
export function ImportPagesDialog({
  address,
  pageCount,
  opener,
  onCancel,
  onStart,
}: {
  address: { courseId: string | null; lessonId: string | null }
  // How many pages are chosen.
  pageCount: number
  opener: HTMLElement | null
  onCancel: () => void
  // Answers why the dialog stays; nothing when the page has closed it.
  onStart: (choice: StartChoice) => Promise<StartRefusal | undefined>
}) {
  const { t } = useTranslation()
  const target = useLessonTarget(address)
  const { courses, lessons, course, lesson } = target
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const [refusal, setRefusal] = useState<StartRefusal>()
  // "Add pages" was pressed without a course or a lesson.
  const [pressed, setPressed] = useState(false)
  // A second read that has ended, with the select it added and the button that asked for it.
  const [settled, setSettled] = useState<{
    select: Appeared
    button: HTMLButtonElement | null
  }>()
  // The request is over and focus goes back to "Add pages".
  const refocus = useRef(false)
  const firstRead = useRef(false)
  const courseRef = useRef<HTMLSelectElement>(null)
  const lessonRef = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const checkRef = useRef<HTMLButtonElement>(null)

  // The first answer takes the focus from "Cancel" to the first field.
  useEffect(() => {
    if (firstRead.current || courses.status === 'loading') return
    firstRead.current = true
    if (document.activeElement === cancelRef.current) {
      courseRef.current?.focus()
    }
  }, [courses.status])

  useEffect(() => {
    if (!settled || !focusUnmoved(settled.button)) return
    const select =
      settled.select &&
      (settled.select === 'course' ? courseRef : lessonRef).current
    const next =
      select ?? checkRef.current ?? retryRef.current ?? cancelRef.current
    next?.focus()
  }, [settled])

  // The button is natively disabled while the request runs, so this waits for its end.
  useEffect(() => {
    if (submitting || !refocus.current) return
    refocus.current = false
    submitRef.current?.focus()
  }, [submitting])

  const coursesFailed = courses.status === 'failed'
  const noCourses = courses.status === 'ready' && courses.items.length === 0
  const lessonsFailed = course !== undefined && lessons.status === 'failed'
  const noLessons =
    course !== undefined &&
    lessons.status === 'ready' &&
    lessons.items.length === 0
  const lessonsReady = course !== undefined && lessons.status === 'ready'
  const lang = course && (course.targetLanguage ?? course.instructionLanguage)
  const free =
    lesson?.partCount === undefined ? undefined : PART_LIMIT - lesson.partCount
  const full = free !== undefined && free <= 0
  const blocked =
    courses.status !== 'ready' ||
    noCourses ||
    noLessons ||
    (course !== undefined && lessons.status !== 'ready')

  async function readAgain(
    read: () => Promise<Appeared>,
    button: HTMLButtonElement | null,
  ) {
    const select = await read()
    setSettled({ select, button })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || blocked) return
    setRefusal(undefined)
    setPressed(true)
    if (!course) return courseRef.current?.focus()
    if (!lesson || full) return lessonRef.current?.focus()
    inFlight.current = true
    setSubmitting(true)
    const refused = await onStart({
      courseId: course.id,
      lessonId: lesson.id,
      title: lesson.title,
      lang: lang!,
    })
    if (refused) {
      const unread = refused === 'targetGone' && !(await target.reread())
      // The lists' own failure is shown; the refused start is still said.
      setRefusal(unread ? 'start' : refused)
      setPressed(false)
      refocus.current = true
    }
    inFlight.current = false
    setSubmitting(false)
  }

  // A new choice takes the messages of the last press away.
  function chose(choose: (value: string) => void) {
    return (value: string) => {
      setRefusal(undefined)
      setPressed(false)
      choose(value)
    }
  }

  return (
    <Dialog
      title={t('imports.pages.dialogTitle')}
      returnFocusTo={opener}
      initialFocus={cancelRef}
      onCancel={onCancel}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={(event) => void onSubmit(event)}>
        {noCourses ? (
          <div>
            <Text noMargin>{t('imports.region.noCourses')}</Text>
            <Text>
              <TextLink to="/teacher/courses">
                {t('imports.region.toCourses')}
              </TextLink>
            </Text>
          </div>
        ) : coursesFailed ? (
          <ErrorWithRetry
            message={t('coursePicker.loadFailed')}
            retryVariant="secondary"
            retryRef={retryRef}
            busy={courses.retrying}
            onRetry={() => void readAgain(target.retry, retryRef.current)}
            spaced
          />
        ) : (
          <>
            <Select
              label={t('imports.region.course')}
              placeholder={
                courses.status === 'loading'
                  ? t('ui.loading')
                  : t('coursePicker.placeholder')
              }
              ariaRequired
              value={course?.id ?? ''}
              options={courses.items.map((entry) => entry.id)}
              labels={Object.fromEntries(
                courses.items.map((entry) => [entry.id, entry.title]),
              )}
              optionLang={Object.fromEntries(
                courses.items.map((entry) => [
                  entry.id,
                  entry.targetLanguage ?? entry.instructionLanguage,
                ]),
              )}
              error={
                pressed && !course ? t('coursePicker.required') : undefined
              }
              inputRef={courseRef}
              disabled={submitting || courses.status !== 'ready'}
              onChange={chose(target.chooseCourse)}
            />
            {noLessons ? (
              <>
                <div>
                  <Text noMargin>{t('items.moveTo.noLessons')}</Text>
                  <Text noMargin>
                    <TextLink
                      to={`/teacher/courses/${encodeURIComponent(course.id)}`}
                      target="_blank"
                    >
                      {t('imports.region.addLesson')}
                    </TextLink>
                  </Text>
                </div>
                <ButtonRow spacedAfter>
                  <Button
                    ref={checkRef}
                    variant="secondary"
                    ariaDisabled={lessons.retrying}
                    onClick={(event) => {
                      if (lessons.retrying) return
                      // Safari gives a pressed button no focus.
                      event.currentTarget.focus()
                      void readAgain(target.checkAgain, event.currentTarget)
                    }}
                  >
                    {t('imports.region.checkAgain')}
                  </Button>
                </ButtonRow>
              </>
            ) : lessonsFailed ? (
              <ErrorWithRetry
                message={t('items.moveTo.loadFailed')}
                retryVariant="secondary"
                retryRef={retryRef}
                busy={lessons.retrying}
                onRetry={() => void readAgain(target.retry, retryRef.current)}
                spaced
              />
            ) : (
              <Select
                label={t('items.moveTo.lesson')}
                placeholder={
                  course && lessons.status === 'loading'
                    ? t('ui.loading')
                    : t('items.moveTo.chooseLesson')
                }
                ariaRequired
                value={lesson?.id ?? ''}
                options={
                  lessonsReady ? lessons.items.map((entry) => entry.id) : []
                }
                labels={Object.fromEntries(
                  lessons.items.map((entry) => [entry.id, entry.title]),
                )}
                optionLang={Object.fromEntries(
                  lessons.items.map((entry) => [entry.id, lang ?? '']),
                )}
                hint={
                  free !== undefined && free > 0 && pageCount > free
                    ? t('imports.pages.room', { count: free })
                    : undefined
                }
                error={
                  full
                    ? t('imports.pages.lessonFull')
                    : pressed && course && !lesson
                      ? t('items.moveTo.lessonRequired')
                      : undefined
                }
                inputRef={lessonRef}
                disabled={submitting || !lessonsReady}
                onChange={chose(target.chooseLesson)}
              />
            )}
          </>
        )}
        <StatusMessage tone="neutral">
          {t('imports.pages.notice')}
        </StatusMessage>
        {target.goneCourse !== undefined ? (
          <StatusMessage tone="danger">
            {t('coursePicker.gone', { course: target.goneCourse })}
          </StatusMessage>
        ) : null}
        {refusal ? (
          <StatusMessage tone="danger">
            {t(REFUSAL_KEYS[refusal])}
          </StatusMessage>
        ) : null}
        <DialogActions>
          <Button
            ref={cancelRef}
            variant="secondary"
            disabled={submitting}
            onClick={onCancel}
          >
            {t('imports.pages.cancel')}
          </Button>
          <Button
            ref={submitRef}
            type="submit"
            disabled={blocked}
            busy={submitting}
            busyLabel={t('imports.pages.submitting')}
          >
            {t('imports.pages.submit')}
          </Button>
        </DialogActions>
      </Form>
    </Dialog>
  )
}
