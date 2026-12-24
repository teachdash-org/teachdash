import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { PartPlace } from '../api/items'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { useFieldErrors } from '../ui/useFieldErrors'
import { useMoveTarget, type TargetList } from './useMoveTarget'
import { useSubmit } from './useSubmit'

// Where the item goes, with the title the page reports it by.
export type ChosenPlace = PartPlace & { partTitle: string }

// What a select shows: an option only when its list has arrived and holds the choice.
function shown(
  list: TargetList<{ id: string }>,
  chosen: string,
  blocked: boolean,
) {
  return !blocked &&
    list.status === 'ready' &&
    list.items.some((entry) => entry.id === chosen)
    ? chosen
    : ''
}

function titles(list: { id: string; title: string }[]) {
  return Object.fromEntries(list.map((entry) => [entry.id, entry.title]))
}

// The dialog that moves an item to another part, lesson or course (web-content-structure R17):
// three selects and the foot. A move inside the lesson is sent from here; the page does it.
export function MoveItemDialog({
  source,
  heading,
  opener,
  fallbackFocus,
  onCancel,
  onCourseGone,
  onMove,
}: {
  // The part that holds the item.
  source: PartPlace
  // The item's title, else its type's name.
  heading: string
  opener: HTMLElement | null
  // Gets the focus when the head that held the opener was built again.
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  // The current course is gone.
  onCourseGone: () => void
  // Sends the move; a failure throws and keeps the dialog open.
  onMove: (target: ChosenPlace) => Promise<void>
}) {
  const { t } = useTranslation()
  const target = useMoveTarget(source, onCourseGone)
  const { courses, lessons, parts, choice } = target
  const [pressed, setPressed] = useState(0)
  const courseRef = useRef<HTMLSelectElement>(null)
  const lessonRef = useRef<HTMLSelectElement>(null)
  const partRef = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const fieldErrors = useFieldErrors([
    { key: 'course', backend: 'targetCourseId', ref: courseRef },
    { key: 'lesson', backend: 'targetLessonId', ref: lessonRef },
    { key: 'part', backend: 'targetPartId', ref: partRef },
  ])
  const { error, submitting, inFlight, run, clearError } = useSubmit()

  // A list that cannot be read blocks the selects under it: nothing is chosen there.
  const coursesFailed = courses.phase === 'error'
  const coursesReady = courses.phase === 'ready'
  const lessonsBlocked = coursesFailed || choice.courseId === ''
  const partsBlocked =
    lessonsBlocked || lessons.status === 'failed' || choice.lessonId === ''
  const failed =
    coursesFailed ||
    (!lessonsBlocked && lessons.status === 'failed') ||
    (!partsBlocked && parts.status === 'failed')
  const loading =
    courses.phase === 'loading' ||
    (!lessonsBlocked && lessons.status === 'loading') ||
    (!partsBlocked && parts.status === 'loading')

  const courseValue =
    coursesReady &&
    courses.courses.some((course) => course.id === choice.courseId)
      ? choice.courseId
      : ''
  const lessonValue = shown(lessons, choice.lessonId, lessonsBlocked)
  const partValue = shown(parts, choice.partId, partsBlocked)

  // When an answer replaces what had the focus (Cancel while the lists load, "Try again"), the
  // focus goes to "Course"; a person who moved it elsewhere keeps it.
  useEffect(() => {
    if (!coursesReady || failed) return
    const active = document.activeElement
    if (
      active === null ||
      active === document.body ||
      active instanceof HTMLDialogElement ||
      active === cancelRef.current
    ) {
      courseRef.current?.focus()
    }
  }, [coursesReady, failed])

  // The buttons are disabled while the request runs, so this waits for its end.
  useEffect(() => {
    if (!submitting && pressed > 0 && error) submitRef.current?.focus()
  }, [submitting, pressed, error])

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || loading || failed) return
    fieldErrors.clearAll()
    clearError()
    if (courseValue === '') {
      fieldErrors.show({ course: t('coursePicker.required') })
    } else if (lessonValue === '') {
      fieldErrors.show({ lesson: t('items.moveTo.lessonRequired') })
    } else if (partValue === '') {
      fieldErrors.show({ part: t('items.moveTo.partRequired') })
    } else if (lessonValue === source.lessonId) {
      const part = parts.items.find((entry) => entry.id === partValue)
      setPressed((count) => count + 1)
      void run(
        () =>
          onMove({
            courseId: courseValue,
            lessonId: lessonValue,
            partId: partValue,
            partTitle: part?.title ?? '',
          }),
        () => false,
      )
    }
    // A move to another lesson asks to confirm first: that step is not built yet (task 4.1).
  }

  // A new choice takes the field errors and the last request's banner away.
  function chose(choose: (value: string) => void) {
    return (value: string) => {
      fieldErrors.clearAll()
      clearError()
      choose(value)
    }
  }

  const courseIds = courses.courses.map((course) => course.id)
  const courseLabels = Object.fromEntries(
    courses.courses.map((course) => [
      course.id,
      course.id === source.courseId
        ? t('coursePicker.current', { title: course.title })
        : course.title,
    ]),
  )
  const lessonLabels = titles(lessons.items)
  if (lessonLabels[source.lessonId] !== undefined) {
    lessonLabels[source.lessonId] = t('items.moveTo.currentLesson', {
      title: lessonLabels[source.lessonId],
    })
  }
  const lessonLoading = !lessonsBlocked && lessons.status === 'loading'
  const partLoading = !partsBlocked && parts.status === 'loading'
  const lessonReady = !lessonsBlocked && lessons.status === 'ready'
  const partReady = !partsBlocked && parts.status === 'ready'
  // The label of the primary: a move to another lesson goes on to the confirm step.
  const sendsAtOnce = choice.lessonId === source.lessonId

  return (
    <Dialog
      title={t('items.moveTo.title', { title: heading })}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        <Select
          label={t('coursePicker.field')}
          placeholder={
            courses.phase === 'loading'
              ? t('ui.loading')
              : courseValue === ''
                ? t('coursePicker.placeholder')
                : undefined
          }
          ariaRequired
          value={courseValue}
          options={coursesReady ? courseIds : []}
          labels={courseLabels}
          error={fieldErrors.errors.course}
          inputRef={courseRef}
          disabled={submitting || !coursesReady}
          onChange={chose(target.chooseCourse)}
        />
        <Select
          label={t('items.moveTo.lesson')}
          placeholder={
            lessonLoading
              ? t('ui.loading')
              : lessonValue === ''
                ? t('items.moveTo.chooseLesson')
                : undefined
          }
          ariaRequired
          value={lessonValue}
          options={lessonReady ? lessons.items.map((lesson) => lesson.id) : []}
          labels={lessonLabels}
          hint={
            lessonReady && lessons.items.length === 0
              ? t('items.moveTo.noLessons')
              : undefined
          }
          error={fieldErrors.errors.lesson}
          inputRef={lessonRef}
          disabled={submitting || !lessonReady}
          onChange={chose(target.chooseLesson)}
        />
        <Select
          label={t('items.moveTo.part')}
          placeholder={
            partLoading
              ? t('ui.loading')
              : partValue === ''
                ? t('items.moveTo.choosePart')
                : undefined
          }
          ariaRequired
          value={partValue}
          options={partReady ? parts.items.map((part) => part.id) : []}
          labels={titles(parts.items)}
          hint={
            partReady && parts.items.length === 0
              ? t('items.moveTo.noParts')
              : undefined
          }
          error={fieldErrors.errors.part}
          inputRef={partRef}
          disabled={submitting || !partReady}
          onChange={chose(target.choosePart)}
        />
        {failed ? (
          <StatusMessage tone="danger">
            {coursesFailed
              ? t('coursePicker.loadFailed')
              : t('items.moveTo.loadFailed')}
          </StatusMessage>
        ) : null}
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          <Button
            ref={cancelRef}
            variant="secondary"
            disabled={submitting}
            onClick={onCancel}
          >
            {t('items.moveTo.cancel')}
          </Button>
          {/* Keyed, so "Try again" leaves with its focus instead of turning into the primary. */}
          {failed ? (
            <Button
              key="retry"
              variant="secondary"
              ariaDisabled={target.retrying}
              onClick={() => {
                if (!target.retrying) target.retry()
              }}
            >
              {t('ui.tryAgain')}
            </Button>
          ) : (
            <Button
              key="submit"
              ref={submitRef}
              type="submit"
              disabled={loading}
              busy={submitting}
              busyLabel={t('items.moveTo.submitting')}
            >
              {sendsAtOnce
                ? t('items.moveTo.submit')
                : t('items.moveTo.continue')}
            </Button>
          )}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
