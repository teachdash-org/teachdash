import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { getCourse } from '../api/courses'
import { assignStudent } from '../api/courseStudents'
import { listStudents, type Student } from '../api/teacherStudents'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { FieldSpace } from '../ui/FieldSpace'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { useFieldErrors } from '../ui/useFieldErrors'
import { studentLabels } from './studentLabels'
import { useSubmit } from './useSubmit'

type Phase = 'loading' | 'ready' | 'error' | 'none' | 'all'

// The dialog that assigns one of the teacher's students who is not assigned yet. The list
// loads when it opens (every page, minus the ids the page held). After the PUT answers 204 it
// stays open and busy until `onAssigned` settles: the page re-reads the assigned list there.
export function AssignStudentDialog({
  courseId,
  assignedIds,
  opener,
  onCancel,
  onAssigned,
  onCourseGone,
}: {
  courseId: string
  assignedIds: string[]
  opener: HTMLElement
  onCancel: () => void
  onAssigned: (student: Student) => Promise<void>
  onCourseGone: () => void
}) {
  const { t } = useTranslation()
  const [phase, setPhase] = useState<Phase>('loading')
  const [offered, setOffered] = useState<Student[]>([])
  const [retrying, setRetrying] = useState(false)
  const [choice, setChoice] = useState('')
  const [gone, setGone] = useState(false)
  const selectRef = useRef<HTMLSelectElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const assignRef = useRef<HTMLButtonElement>(null)
  // The newest list request wins; closing the dialog bumps it so a late answer does nothing.
  const loadSeq = useRef(0)
  const fieldErrors = useFieldErrors([
    { key: 'student', backend: 'student', ref: selectRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run } = useSubmit()
  // The Assign button (or the select it was sent from) leaves focus while the request runs:
  // after a failure the focus goes to the Assign button, whichever way the form was sent.
  useEffect(() => {
    if (error && !submitting) {
      assignRef.current?.focus()
    }
  }, [error, submitting])

  const loadList = useCallback(async () => {
    const seq = ++loadSeq.current
    let list: Student[] | undefined
    try {
      list = await listStudents()
    } catch {
      list = undefined
    }
    if (seq !== loadSeq.current) {
      return
    }
    setRetrying(false)
    if (!list) {
      setPhase('error')
      return
    }
    const taken = new Set(assignedIds)
    const free = list.filter((student) => !taken.has(student.id))
    setOffered(free)
    setPhase(list.length === 0 ? 'none' : free.length === 0 ? 'all' : 'ready')
  }, [assignedIds])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void loadList()
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a node: read when the dialog closes
      loadSeq.current++
    }
  }, [loadList])

  // When the answer replaces what had the focus (Cancel, the busy retry), the focus goes to
  // the select, or to "Close" where there is no select; a person who moved it elsewhere keeps it.
  useEffect(() => {
    if (phase === 'loading') {
      return
    }
    const active = document.activeElement
    const lost =
      active === null ||
      active === document.body ||
      active instanceof HTMLDialogElement
    const onCancelButton = active === cancelRef.current
    if (phase === 'ready' && (lost || onCancelButton)) {
      selectRef.current?.focus()
    } else if (
      (phase === 'none' || phase === 'all') &&
      (lost || onCancelButton)
    ) {
      closeRef.current?.focus()
    } else if (phase === 'error' && lost) {
      retryRef.current?.focus()
    }
  }, [phase])

  // A "student gone" answer reloads the list and clears the choice: the select takes the focus.
  useEffect(() => {
    if (gone && !submitting) {
      selectRef.current?.focus()
    }
  }, [gone, submitting])

  // A 404 on the PUT is the student or the course: the course check tells which.
  async function recoverFromNotFound() {
    setChoice('')
    try {
      await getCourse(courseId)
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        onCourseGone()
        return
      }
      throw failure
    }
    setGone(true)
    await loadList()
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || phase !== 'ready') {
      return
    }
    fieldErrors.clearAll()
    const student = offered.find((item) => item.id === choice)
    if (!student) {
      fieldErrors.show({ student: t('courseStudents.assignDialog.required') })
      return
    }
    setGone(false)
    void run(
      async () => {
        try {
          await assignStudent(courseId, student.id)
        } catch (failure) {
          if (failure instanceof ApiError && failure.status === 404) {
            await recoverFromNotFound()
            return
          }
          throw failure
        }
        await onAssigned(student)
      },
      () => false,
    )
  }

  const noSelect = phase === 'none' || phase === 'all'

  return (
    <Dialog
      title={t('courseStudents.assignDialog.title')}
      returnFocusTo={opener}
      initialFocus={cancelRef}
      onCancel={() => {
        if (!inFlight.current) {
          onCancel()
        }
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        {noSelect ? null : (
          <FieldSpace>
            {phase === 'loading' ? <Text>{t('ui.loading')}</Text> : null}
            {phase === 'error' ? (
              <StatusMessage tone="danger">
                {t('courseStudents.assignDialog.loadFailed')}
              </StatusMessage>
            ) : null}
            {phase === 'ready' ? (
              <Select
                label={t('courseStudents.assignDialog.field')}
                placeholder={t('courseStudents.assignDialog.placeholder')}
                ariaRequired
                value={choice}
                options={offered.map((student) => student.id)}
                labels={studentLabels(offered)}
                error={errors.student}
                inputRef={selectRef}
                disabled={submitting}
                onChange={(value) => {
                  setChoice(value)
                  setGone(false)
                  fieldErrors.clear('student')
                }}
              />
            ) : null}
          </FieldSpace>
        )}
        <StatusMessage tone="neutral">
          {phase === 'none'
            ? t('courseStudents.assignDialog.none')
            : phase === 'all'
              ? t('courseStudents.assignDialog.allAssigned')
              : undefined}
        </StatusMessage>
        {phase === 'none' ? (
          <Text>
            <TextLink to="/teacher/students">
              {t('courseStudents.assignDialog.toStudents')}
            </TextLink>
          </Text>
        ) : null}
        {gone ? (
          <StatusMessage tone="danger">
            {t('courseStudents.assignDialog.gone')}
          </StatusMessage>
        ) : null}
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <DialogActions>
          {noSelect ? (
            <Button ref={closeRef} variant="secondary" onClick={onCancel}>
              {t('courseStudents.assignDialog.close')}
            </Button>
          ) : (
            <Button
              ref={cancelRef}
              variant="secondary"
              disabled={submitting}
              onClick={onCancel}
            >
              {t('courseStudents.assignDialog.cancel')}
            </Button>
          )}
          {phase === 'loading' || phase === 'ready' ? (
            <Button
              ref={assignRef}
              type="submit"
              disabled={phase === 'loading'}
              busy={submitting}
              busyLabel={t('courseStudents.assignDialog.submitting')}
            >
              {t('courseStudents.assignDialog.submit')}
            </Button>
          ) : null}
          {phase === 'error' ? (
            <Button
              ref={retryRef}
              variant="secondary"
              ariaDisabled={retrying}
              onClick={() => {
                if (retrying) return
                setRetrying(true)
                void loadList()
              }}
            >
              {t('ui.tryAgain')}
            </Button>
          ) : null}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
