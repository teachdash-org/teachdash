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
import { Refusal } from '../ui/Refusal'
import { Select } from '../ui/Select'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextArea } from '../ui/TextArea'
import { TextInput } from '../ui/TextInput'
import { TextLink } from '../ui/TextLink'
import { useFieldErrors } from '../ui/useFieldErrors'
import { homeworkLabels, type HomeworkDraft } from './homeworkDraft'
import { noAnswer, refusalReason, refusedIndex } from './homeworkRefusal'
import { studentLabels } from './studentLabels'
import { useSubmit } from './useSubmit'

type ReadState = 'loading' | 'failed' | 'done'

// A ticked item as sent, with the name a refusal gives it.
export type HomeworkItem = { id: string; name: string }

// What the alert above the buttons says after a failed submit.
type Failure = {
  lead?: string
  reason?: string
  // The student whose lessons a closed lesson links to.
  student?: { id: string; name: string }
  added?: string[]
}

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
  items,
  lang,
  draft,
  setDraft,
  opener,
  onCancel,
  onAdded,
  onGone,
  onRefusedHidden,
}: {
  courseId: string
  // The ticked items as the lesson lists them now, in outline order.
  items: HomeworkItem[]
  // The course's language, of the typed text and the homework titles.
  lang: string
  draft: HomeworkDraft
  setDraft: Dispatch<SetStateAction<HomeworkDraft>>
  opener: HTMLElement
  onCancel: () => void
  onAdded: (name: string, count: number) => void
  // A request answered 404: the page reads the lesson's items again.
  onGone: () => void
  // An item was refused as hidden: the page reads which parts are hidden now.
  onRefusedHidden: () => void
}) {
  const { t, i18n } = useTranslation()
  const [studentsRead, setStudentsRead] = useState<ReadState>('loading')
  const [homeworkRead, setHomeworkRead] = useState<ReadState>(
    draft.studentId === '' ? 'done' : 'loading',
  )
  const [nothingTicked, setNothingTicked] = useState(false)
  const [refusal, setRefusal] = useState<Failure>()
  const submitRef = useRef<HTMLButtonElement>(null)
  // Set by a failed submit: the submit button takes the focus once it is enabled again.
  const refocus = useRef(false)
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
  const { error, submitting, inFlight, mounted, run, clearError } = useSubmit()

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

  // Resolves true when the list was read.
  async function loadHomework(studentId: string): Promise<boolean> {
    const seq = ++homeworkSeq.current
    try {
      const list = (await listHomework(courseId, studentId)).filter(
        (homework) => homework.status === 'new',
      )
      if (seq !== homeworkSeq.current) return false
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
      return true
    } catch (failure) {
      if (seq !== homeworkSeq.current) return false
      // A 404: the student may be gone, and then "Try again" could never succeed.
      if (failure instanceof ApiError && failure.status === 404) {
        setStudentsRead('loading')
        await loadStudents()
        if (seq !== homeworkSeq.current) return false
      }
      apply(() => setHomeworkRead('failed'))
      return false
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

  // The teacher's own change of the target: the message of the last submit was about the old
  // one. (The reset after a 404 does not come here, so its message stays.)
  function clearFailure() {
    setRefusal(undefined)
    clearError()
  }

  function chooseStudent(studentId: string) {
    fieldErrors.clear('student')
    clearFailure()
    setDraft((current) => ({ ...current, studentId, homeworkId: '' }))
    setHomeworkRead('loading')
    void loadHomework(studentId)
  }

  function type(key: 'title' | 'instruction' | 'dueDate', value: string) {
    fieldErrors.clear(key)
    setDraft((current) => ({ ...current, [key]: value }))
  }

  // A half typed date that was cleared: the field is blank again, and so is its message.
  function dateCleared(input: HTMLInputElement) {
    if (input.value === '' && !input.validity.badInput) {
      fieldErrors.clear('dueDate')
    }
  }

  // After a 404 something chosen or ticked is gone: the items and students are read again.
  function readAgain() {
    void loadStudents()
    onGone()
  }

  // After a refusal: what it says is gone or hidden is read again.
  function readAfter(failure: unknown) {
    if (!(failure instanceof ApiError)) return
    if (failure.status === 404) readAgain()
    else if (failure.code === 'ITEM_TEACHER_ONLY') onRefusedHidden()
  }

  function refused(failure: unknown, studentId: string, name: string) {
    const closed =
      failure instanceof ApiError && failure.code === 'LESSON_NOT_OPEN'
    return {
      reason: refusalReason(failure, t),
      student: closed ? { id: studentId, name } : undefined,
    }
  }

  // The POST of a new homework failed. It is not idempotent: with no answer the list is read
  // again, so the teacher can see whether the homework was made.
  async function refuseNew(
    failure: unknown,
    target: { id: string; name: string },
    sent: HomeworkItem[],
  ) {
    if (noAnswer(failure)) {
      const read = await loadHomework(target.id)
      if (!mounted.current) return
      setRefusal({
        lead: t('homeworkDialog.noAnswer'),
        reason: read ? t('homeworkDialog.checkList') : undefined,
      })
    } else if (
      failure instanceof ApiError &&
      failure.status === 400 &&
      fieldErrors.place(failure)
    ) {
      return
    } else {
      const item = sent[refusedIndex(failure) ?? -1]
      setRefusal({
        lead: item
          ? t('homeworkDialog.notCreated', { item: item.name })
          : undefined,
        ...refused(failure, target.id, target.name),
      })
      readAfter(failure)
    }
    refocus.current = true
  }

  // The PUT of the item at `index` failed: the ones before it were added.
  function refuseExisting(
    failure: unknown,
    target: { id: string; name: string },
    sent: HomeworkItem[],
    index: number,
  ) {
    const unknown = noAnswer(failure)
    const values = {
      added: index,
      total: sent.length,
      item: sent[index].name,
    }
    setRefusal({
      ...(unknown
        ? { reason: t('homeworkDialog.addAgain') }
        : refused(failure, target.id, target.name)),
      lead: unknown
        ? t('homeworkDialog.partialNoAnswer', values)
        : t('homeworkDialog.partial', values),
      added: sent.slice(0, index).map((item) => item.name),
    })
    readAfter(failure)
    refocus.current = true
  }

  // One POST for a new homework, else one PUT per item, each after the answer to the one
  // before. Once the page is left or the mode has ended the dialog is gone: nothing more is
  // sent and no answer is reported.
  async function send(
    target: { id: string; name: string },
    homeworkId: string,
    sent: HomeworkItem[],
  ) {
    if (homeworkId === '') {
      try {
        await createHomework(courseId, target.id, {
          title: draft.title,
          instruction: draft.instruction,
          dueDate: draft.dueDate,
          itemIds: sent.map((item) => item.id),
        })
      } catch (failure) {
        if (mounted.current) await refuseNew(failure, target, sent)
        return
      }
    } else {
      for (const [index, item] of sent.entries()) {
        if (!mounted.current) return
        try {
          await addHomeworkItem(courseId, target.id, homeworkId, item.id)
        } catch (failure) {
          if (mounted.current) refuseExisting(failure, target, sent, index)
          return
        }
      }
    }
    if (mounted.current) onAdded(target.name, sent.length)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || !showSelect) return
    fieldErrors.clearAll()
    clearError()
    setRefusal(undefined)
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
    if (items.length === 0) {
      setNothingTicked(true)
      return
    }
    void run(
      () => send(student, draft.homeworkId, [...items]),
      () => {
        refocus.current = true
        return false
      },
      () => held.current.splice(0).forEach((update) => update()),
    )
  }

  useEffect(() => {
    if (submitting || !refocus.current) return
    refocus.current = false
    ;(submitRef.current ?? cancelRef.current)?.focus()
  })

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
              reserveHint={homeworkRead !== 'failed'}
              inputRef={homeworkRef}
              disabled={submitting}
              onChange={(value) => {
                clearFailure()
                // An existing homework hides the date field, and so its message.
                if (value !== NEW) fieldErrors.clear('dueDate')
                setDraft((current) => ({
                  ...current,
                  homeworkId: value === NEW ? '' : value,
                }))
              }}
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
                  onKeyUpOrBlur={dateCleared}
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
        {refusal ? (
          <Refusal
            lead={refusal.lead}
            reason={refusal.reason}
            link={
              refusal.student ? (
                <TextLink
                  to={`/teacher/courses/${courseId}/students/${refusal.student.id}`}
                >
                  {t('homeworkDialog.lessonsLink', {
                    name: refusal.student.name,
                  })}
                </TextLink>
              ) : undefined
            }
            doneLabel={t('homeworkDialog.added')}
            done={refusal.added}
          />
        ) : null}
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
              ref={submitRef}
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
