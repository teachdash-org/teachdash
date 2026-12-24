import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { listCourseStudents } from '../api/courseStudents'
import { addHomeworkItem, createHomework, listHomework } from '../api/homework'
import { listStudents } from '../api/teacherStudents'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { ErrorWithRetry } from '../ui/ErrorWithRetry'
import { FieldSpace } from '../ui/FieldSpace'
import { Form } from '../ui/Form'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextArea } from '../ui/TextArea'
import { TextInput } from '../ui/TextInput'
import { TextLink } from '../ui/TextLink'
import { useFieldErrors } from '../ui/useFieldErrors'
import { homeworkLabels, type HomeworkDraft } from './homeworkDraft'
import { studentLabels } from './studentLabels'
import { useSubmit } from './useSubmit'

type ReadState = 'loading' | 'failed' | 'done'

// The value of the "New homework" option (an empty value is the placeholder's).
const NEW = 'new'

// The assigned students of the course as options. Where two share a name, the teacher's own
// students are read too, for their emails.
async function readStudents(courseId: string) {
  const assigned = await listCourseStudents(courseId)
  const repeated =
    new Set(assigned.map((student) => student.name)).size < assigned.length
  const emails = new Map(
    repeated
      ? (await listStudents()).map((student) => [student.id, student.email])
      : [],
  )
  const labels = studentLabels(
    assigned.map(({ id, name }) => ({ id, name, email: emails.get(id) })),
  )
  return assigned.map(({ id, name }) => ({ id, name, label: labels[id] }))
}

// The dialog that adds the ticked items to a homework of one student (web-homework R2): a
// new one with one POST, an existing one with a PUT per item. The page holds the draft, so
// the dialog is mounted only while it is open, inside select mode.
export function HomeworkDialog({
  courseId,
  itemIds,
  lang,
  draft,
  setDraft,
  opener,
  onCancel,
  onAdded,
}: {
  courseId: string
  // The ticked items as the lesson lists them now, in outline order.
  itemIds: string[]
  // The course's language, of the typed text and the homework titles.
  lang: string
  draft: HomeworkDraft
  setDraft: Dispatch<SetStateAction<HomeworkDraft>>
  opener: HTMLElement
  onCancel: () => void
  onAdded: (name: string, count: number) => void
}) {
  const { t, i18n } = useTranslation()
  const [studentsRead, setStudentsRead] = useState<ReadState>('loading')
  const [homeworkRead, setHomeworkRead] = useState<ReadState>(
    draft.studentId === '' ? 'done' : 'loading',
  )
  const [nothingTicked, setNothingTicked] = useState(false)
  const studentRef = useRef<HTMLSelectElement>(null)
  const homeworkRef = useRef<HTMLSelectElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const instructionRef = useRef<HTMLTextAreaElement>(null)
  const dueRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  // The first focus: a kept student shows the form at once, else "Cancel" holds it.
  const [initialFocus] = useState(() =>
    draft.studentId === '' ? cancelRef : studentRef,
  )
  // Whether "Cancel" has the focus by the dialog's own doing: only then does "Student" take
  // it over once the students are shown.
  const ownFocus = useRef(initialFocus === cancelRef)
  // The newest read of each list wins; closing the dialog bumps both.
  const studentsSeq = useRef(0)
  const homeworkSeq = useRef(0)
  const latestDraft = useRef(draft)
  useLayoutEffect(() => {
    latestDraft.current = draft
  })
  // The answers of the reads that came while a submit ran, applied once it has ended.
  const held = useRef<(() => void)[]>([])
  const fieldErrors = useFieldErrors([
    { key: 'student', backend: 'student', ref: studentRef },
    { key: 'title', backend: 'title', ref: titleRef },
    { key: 'instruction', backend: 'instruction', ref: instructionRef },
    { key: 'dueDate', backend: 'dueDate', ref: dueRef },
  ])
  const { errors } = fieldErrors
  const { error, submitting, inFlight, run, clearError } = useSubmit()

  function apply(update: () => void) {
    if (inFlight.current) held.current.push(update)
    else update()
  }

  async function loadStudents() {
    const seq = ++studentsSeq.current
    let list: HomeworkDraft['students']
    try {
      list = await readStudents(courseId)
    } catch {
      list = undefined
    }
    if (seq !== studentsSeq.current) return
    apply(() => {
      if (!list) {
        setStudentsRead('failed')
        return
      }
      setStudentsRead('done')
      const chosen = latestDraft.current.studentId
      if (chosen === '' || list.some((student) => student.id === chosen)) {
        setDraft((current) => ({ ...current, students: list }))
        return
      }
      // The chosen student is no longer assigned: its homework goes with it.
      homeworkSeq.current++
      setHomeworkRead('done')
      setDraft((current) => ({
        ...current,
        students: list,
        studentId: '',
        homeworkId: '',
        homework: undefined,
      }))
    })
  }

  async function loadHomework(studentId: string) {
    const seq = ++homeworkSeq.current
    try {
      const list = (await listHomework(courseId, studentId)).filter(
        (homework) => homework.status === 'new',
      )
      if (seq !== homeworkSeq.current) return
      apply(() => {
        setHomeworkRead('done')
        setDraft((current) =>
          current.studentId !== studentId
            ? current
            : {
                ...current,
                homework: { studentId, list },
                homeworkId: list.some(
                  (homework) => homework.id === current.homeworkId,
                )
                  ? current.homeworkId
                  : '',
              },
        )
      })
    } catch (failure) {
      if (seq !== homeworkSeq.current) return
      // A 404: the student may be gone, and then "Try again" could never succeed.
      if (failure instanceof ApiError && failure.status === 404) {
        setStudentsRead('loading')
        await loadStudents()
        if (seq !== homeworkSeq.current) return
      }
      apply(() => setHomeworkRead('failed'))
    }
  }

  useEffect(() => {
    void loadStudents()
    const { studentId } = latestDraft.current
    if (studentId !== '') void loadHomework(studentId)
    return () => {
      /* eslint-disable react-hooks/exhaustive-deps -- counters, not nodes: read when the dialog closes */
      studentsSeq.current++
      homeworkSeq.current++
      /* eslint-enable react-hooks/exhaustive-deps */
    }
    // The dialog reads once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A blur that leaves the document with another focus is the teacher moving on from
  // "Cancel"; a window that loses the focus keeps it on the button.
  useEffect(() => {
    const cancel = cancelRef.current
    function left() {
      if (document.activeElement !== cancel) ownFocus.current = false
    }
    cancel?.addEventListener('blur', left)
    return () => cancel?.removeEventListener('blur', left)
  }, [])

  const students = draft.students ?? []
  const student = students.find((entry) => entry.id === draft.studentId)
  const kept = student !== undefined
  const showSelect = kept || (studentsRead === 'done' && students.length > 0)
  const noStudents = !kept && studentsRead === 'done' && students.length === 0
  const failed = !kept && studentsRead === 'failed'
  // The other fields stand while the students load, so the dialog keeps its size.
  const showFields = !noStudents && !failed

  // When the students' answer changes what can take the focus: "Student" takes it from a
  // "Cancel" the dialog had focused; a focus that was lost goes to "Student" or "Cancel".
  useEffect(() => {
    if (studentsRead === 'loading') return
    const active = document.activeElement
    const lost =
      active === null ||
      active === document.body ||
      active instanceof HTMLDialogElement
    if (showSelect) {
      if (lost || (active === cancelRef.current && ownFocus.current)) {
        ownFocus.current = false
        studentRef.current?.focus()
      }
    } else if (lost) {
      cancelRef.current?.focus()
    }
  }, [studentsRead, showSelect])

  function retryStudents() {
    setStudentsRead('loading')
    if (kept) {
      studentRef.current?.focus()
    } else {
      cancelRef.current?.focus()
      ownFocus.current = true
    }
    void loadStudents()
  }

  function retryHomework() {
    setHomeworkRead('loading')
    homeworkRef.current?.focus()
    void loadHomework(draft.studentId)
  }

  function chooseStudent(studentId: string) {
    fieldErrors.clear('student')
    setDraft((current) => ({ ...current, studentId, homeworkId: '' }))
    setHomeworkRead('loading')
    void loadHomework(studentId)
  }

  function type(key: 'title' | 'instruction' | 'dueDate', value: string) {
    fieldErrors.clear(key)
    setDraft((current) => ({ ...current, [key]: value }))
  }

  // One POST for a new homework, else one PUT per item, each after the answer to the one
  // before.
  async function send(studentId: string, homeworkId: string, ids: string[]) {
    if (homeworkId === '') {
      await createHomework(courseId, studentId, {
        title: draft.title,
        instruction: draft.instruction,
        dueDate: draft.dueDate,
        itemIds: ids,
      })
      return
    }
    for (const itemId of ids) {
      await addHomeworkItem(courseId, studentId, homeworkId, itemId)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || !showSelect) return
    fieldErrors.clearAll()
    clearError()
    setNothingTicked(false)
    // A half typed date reads as blank: only the input's validity tells.
    const badDate =
      draft.homeworkId === '' &&
      (dueRef.current?.validity.badInput === true || draft.dueDate.length > 10)
    if (!student || badDate) {
      fieldErrors.show({
        student: student ? undefined : t('homeworkDialog.studentRequired'),
        dueDate: badDate ? t('homeworkDialog.badDate') : undefined,
      })
      return
    }
    if (itemIds.length === 0) {
      setNothingTicked(true)
      return
    }
    const ids = [...itemIds]
    void run(
      async () => {
        await send(student.id, draft.homeworkId, ids)
        onAdded(student.name, ids.length)
      },
      () => false,
      () => held.current.splice(0).forEach((update) => update()),
    )
  }

  const homework =
    draft.homework && draft.homework.studentId === draft.studentId
      ? draft.homework.list
      : []
  const labels = {
    [NEW]: t('homeworkDialog.new'),
    ...homeworkLabels(
      homework,
      i18n.resolvedLanguage,
      t('homeworkDialog.new'),
      (date) => t('homeworkDialog.untitled', { date }),
    ),
  }
  // A title is content, in the course's language; the other labels are UI text.
  const optionLang = Object.fromEntries(
    homework
      .filter((entry) => entry.title !== null)
      .map((entry) => [entry.id, lang]),
  )

  return (
    <Dialog
      title={t('homeworkDialog.title')}
      returnFocusTo={opener}
      initialFocus={initialFocus}
      onCancel={() => {
        if (!inFlight.current) onCancel()
      }}
      onClose={onCancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        {showSelect || studentsRead !== 'done' ? (
          <FieldSpace>
            {showSelect ? (
              <Select
                label={t('homeworkDialog.student')}
                placeholder={t('homeworkDialog.studentPlaceholder')}
                ariaRequired
                value={draft.studentId}
                options={students.map((entry) => entry.id)}
                labels={Object.fromEntries(
                  students.map((entry) => [entry.id, entry.label]),
                )}
                error={errors.student}
                inputRef={studentRef}
                disabled={submitting}
                onChange={chooseStudent}
              />
            ) : studentsRead === 'loading' ? (
              <Text>{t('ui.loading')}</Text>
            ) : (
              <StatusMessage tone="danger">
                {t('homeworkDialog.studentsFailed')}
              </StatusMessage>
            )}
          </FieldSpace>
        ) : null}
        {kept && studentsRead === 'failed' ? (
          <FieldSpace>
            <ErrorWithRetry
              message={t('homeworkDialog.studentsFailed')}
              retryVariant="secondary"
              onRetry={retryStudents}
            />
          </FieldSpace>
        ) : null}
        <StatusMessage tone="neutral">
          {noStudents ? t('homeworkDialog.noStudents') : undefined}
        </StatusMessage>
        {noStudents ? (
          <Text>
            <TextLink to={`/teacher/courses/${courseId}`}>
              {t('homeworkDialog.toCourse')}
            </TextLink>
          </Text>
        ) : null}
        {showFields ? (
          <>
            <Select
              label={t('homeworkDialog.homework')}
              value={draft.homeworkId === '' ? NEW : draft.homeworkId}
              options={[NEW, ...homework.map((entry) => entry.id)]}
              labels={labels}
              optionLang={optionLang}
              hint={
                draft.studentId !== '' && homeworkRead === 'loading'
                  ? t('ui.loading')
                  : undefined
              }
              inputRef={homeworkRef}
              disabled={submitting}
              onChange={(value) =>
                setDraft((current) => ({
                  ...current,
                  homeworkId: value === NEW ? '' : value,
                }))
              }
            />
            {draft.studentId !== '' && homeworkRead === 'failed' ? (
              <FieldSpace>
                <ErrorWithRetry
                  message={t('homeworkDialog.homeworkFailed')}
                  retryVariant="secondary"
                  onRetry={retryHomework}
                />
              </FieldSpace>
            ) : null}
            {draft.homeworkId === '' ? (
              <>
                <TextInput
                  label={t('homeworkDialog.titleLabel')}
                  value={draft.title}
                  lang={lang}
                  error={errors.title}
                  inputRef={titleRef}
                  disabled={submitting}
                  onChange={(value) => type('title', value)}
                />
                <TextArea
                  label={t('homeworkDialog.instructionLabel')}
                  value={draft.instruction}
                  rows={4}
                  lang={lang}
                  error={errors.instruction}
                  textareaRef={instructionRef}
                  disabled={submitting}
                  onChange={(value) => type('instruction', value)}
                />
                <TextInput
                  label={t('homeworkDialog.dueLabel')}
                  type="date"
                  max="9999-12-31"
                  value={draft.dueDate}
                  error={errors.dueDate}
                  inputRef={dueRef}
                  disabled={submitting}
                  onChange={(value) => type('dueDate', value)}
                />
              </>
            ) : null}
          </>
        ) : null}
        {nothingTicked ? (
          <StatusMessage tone="danger">
            {t('homeworkSelect.none')}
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
            {t('homeworkDialog.cancel')}
          </Button>
          {failed ? (
            <Button variant="secondary" onClick={retryStudents}>
              {t('ui.tryAgain')}
            </Button>
          ) : noStudents ? null : (
            <Button
              type="submit"
              disabled={!showSelect}
              busy={submitting}
              busyLabel={t('homeworkDialog.submitting')}
            >
              {t('homeworkDialog.submit')}
            </Button>
          )}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
