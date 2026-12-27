import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, errorMessage } from '../api/client'
import type { PartPlace } from '../api/items'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { useFieldErrors } from '../ui/useFieldErrors'
import { MoveConfirmStep } from './MoveConfirmStep'
import type { DeleteImpactRead } from './useDeleteImpact'
import { useMoveTarget, type TargetList } from './useMoveTarget'
import { useSubmit } from './useSubmit'

// Where the item goes, with the titles the dialog asks about and the page reports it by.
export type ChosenPlace = PartPlace & {
  partTitle: string
  lessonTitle: string
  courseTitle: string
}

// The choose step is the form; the other two are separate dialog mounts.
type Step =
  | { kind: 'choose' }
  | { kind: 'confirm'; place: ChosenPlace }
  | { kind: 'gone' }

type FocusTarget = 'primary' | 'course' | 'lesson' | 'part' | 'retry'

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
// three selects and the foot, and for a move to another lesson a confirm step. The page does the
// move; a failure shows here (design.md decisions 5, 7 and 8).
export function MoveItemDialog({
  source,
  heading,
  opener,
  fallbackFocus,
  onCancel,
  onPageGone,
  onItemGone,
  readImpact,
  onMove,
  onInHomework,
}: {
  // The part that holds the item.
  source: PartPlace
  // The item's title, else its type's name.
  heading: string
  opener: HTMLElement | null
  // Gets the focus when the head that held the opener was built again.
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  // The current course or lesson is gone.
  onPageGone: () => void
  // Closes the dialog of an item that turned out to be gone.
  onItemGone: () => void
  // The affected-student count of the item where it is now.
  readImpact: DeleteImpactRead
  // Sends the move; a failure throws and keeps the dialog open.
  onMove: (target: ChosenPlace) => Promise<void>
  // The move was refused because of a homework: the page reads which parts are hidden now.
  onInHomework: () => void
}) {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>({ kind: 'choose' })
  // The banner of a refused move or a gone target, above the foot.
  const [notice, setNotice] = useState<string>()
  // The control to focus once the request is over and the step is on screen.
  const wanted = useRef<FocusTarget>(undefined)
  const target = useMoveTarget(source, {
    onPageGone,
    onTargetGone: (kind, title) => {
      setNotice(
        kind === 'course'
          ? t('coursePicker.gone', { course: title })
          : t('items.moveTo.targetGone'),
      )
      wanted.current = kind
      setStep({ kind: 'choose' })
    },
    onSourceGone: () => setStep({ kind: 'gone' }),
    onUnread: () => {
      wanted.current = 'retry'
      setStep({ kind: 'choose' })
    },
  })
  const { courses, lessons, parts, choice } = target
  const [pressed, setPressed] = useState(0)
  const courseRef = useRef<HTMLSelectElement>(null)
  const lessonRef = useRef<HTMLSelectElement>(null)
  const partRef = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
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
    target.unread !== undefined ||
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

  // Runs after the effects above and the new mount's first focus, so it has the last word.
  useEffect(() => {
    if (wanted.current === undefined || submitting) return
    const refs = {
      primary: submitRef,
      course: courseRef,
      lesson: lessonRef,
      part: partRef,
      retry: retryRef,
    }
    const element = refs[wanted.current].current
    wanted.current = undefined
    element?.focus()
  })

  // Sends the move. A 404 is told apart while the dialog stays busy, and a full part, an
  // item held by a homework or other languages go back to the first step; other failures stay on their step.
  function send(place: ChosenPlace, onEnd?: () => void) {
    if (inFlight.current) return
    setNotice(undefined)
    setPressed((count) => count + 1)
    void run(
      async () => {
        try {
          await onMove(place)
        } catch (failure) {
          if (!(failure instanceof ApiError)) throw failure
          if (failure.status === 404) return target.classify(place)
          if (failure.code === 'ITEM_LIMIT_REACHED') {
            setNotice(t('items.moveTo.limit', { part: place.partTitle }))
          } else if (failure.code === 'ITEM_IN_HOMEWORK') {
            setNotice(t('items.moveTo.inHomework'))
            onInHomework()
          } else if (failure.code === 'LANGUAGE_PAIR_MISMATCH') {
            setNotice(errorMessage(failure, t))
          } else {
            throw failure
          }
          wanted.current = 'primary'
          setStep({ kind: 'choose' })
        }
      },
      () => false,
      onEnd,
    )
  }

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
    } else {
      const place = {
        courseId: courseValue,
        lessonId: lessonValue,
        partId: partValue,
        partTitle:
          parts.items.find((entry) => entry.id === partValue)?.title ?? '',
        lessonTitle:
          lessons.items.find((entry) => entry.id === lessonValue)?.title ?? '',
        courseTitle:
          courses.courses.find((entry) => entry.id === courseValue)?.title ??
          '',
      }
      if (lessonValue === source.lessonId) {
        send(place)
      } else {
        setNotice(undefined)
        setStep({ kind: 'confirm', place })
      }
    }
  }

  // A new choice takes the field errors and the last request's banner away.
  function chose(choose: (value: string) => void) {
    return (value: string) => {
      fieldErrors.clearAll()
      clearError()
      setNotice(undefined)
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
  // A native option cannot hold a badge: the mark of a chosen hidden part is the hint.
  const hiddenTarget =
    parts.items.find((entry) => entry.id === partValue)?.hidden === true

  const title = t('items.moveTo.title', { title: heading })
  const cancel = () => {
    if (!inFlight.current) onCancel()
  }

  if (step.kind === 'confirm') {
    const { place } = step
    return (
      <MoveConfirmStep
        key="confirm"
        title={title}
        target={{
          part: place.partTitle,
          lesson: place.lessonTitle,
          course: place.courseTitle,
        }}
        opener={opener}
        fallbackFocus={fallbackFocus}
        backRef={backRef}
        submitRef={submitRef}
        submitting={submitting}
        error={error}
        readImpact={readImpact}
        onGone={() => setStep({ kind: 'gone' })}
        onBack={() => {
          clearError()
          wanted.current = 'primary'
          setStep({ kind: 'choose' })
        }}
        onCancel={cancel}
        onSend={(onEnd) => send(place, onEnd)}
      />
    )
  }

  if (step.kind === 'gone') {
    return (
      <Dialog
        key="gone"
        title={title}
        returnFocusTo={opener}
        fallbackFocus={fallbackFocus}
        initialFocus={closeRef}
        onCancel={onItemGone}
        onClose={onItemGone}
      >
        <StatusMessage tone="danger">{t('items.moveTo.gone')}</StatusMessage>
        <DialogActions>
          <Button ref={closeRef} variant="secondary" onClick={onItemGone}>
            {t('items.moveTo.close')}
          </Button>
        </DialogActions>
      </Dialog>
    )
  }

  return (
    <Dialog
      key="choose"
      title={title}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={cancel}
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
              : hiddenTarget
                ? t('parts.hidden.mark')
                : undefined
          }
          // The line is kept where a choice can bring the mark, so the buttons do not move.
          reserveHint={parts.items.some((entry) => entry.hidden === true)}
          error={fieldErrors.errors.part}
          inputRef={partRef}
          disabled={submitting || !partReady}
          onChange={chose(target.choosePart)}
        />
        {failed ? (
          <StatusMessage tone="danger">
            {coursesFailed || target.unread === 'courses'
              ? t('coursePicker.loadFailed')
              : t('items.moveTo.loadFailed')}
          </StatusMessage>
        ) : null}
        {notice ? <StatusMessage tone="danger">{notice}</StatusMessage> : null}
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
              ref={retryRef}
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
