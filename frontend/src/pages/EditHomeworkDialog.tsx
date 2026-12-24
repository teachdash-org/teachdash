import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, errorMessage } from '../api/client'
import {
  deleteHomeworkItem,
  getHomework,
  orNull,
  updateHomework,
  type HomeworkDetail,
  type HomeworkDetailItem,
  type HomeworkFields,
} from '../api/homework'
import { catalogueRow } from '../items/catalogue'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Form } from '../ui/Form'
import { HomeworkItemList } from '../ui/HomeworkItemList'
import { useLeaveGuardRegistration } from '../ui/LeaveGuard'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextArea } from '../ui/TextArea'
import { TextInput } from '../ui/TextInput'
import { useFieldErrors } from '../ui/useFieldErrors'
import { noAnswer } from './homeworkRefusal'
import { useSubmit } from './useSubmit'

// How the dialog ended, for the page: `cancelled` wrote nothing; `changed` may have left the
// list stale; `deleted` is the homework gone with its last item.
export type EditOutcome =
  'cancelled' | 'changed' | 'saved' | 'deleted' | 'locked' | 'gone'

const EMPTY: HomeworkFields = { title: '', instruction: '', dueDate: '' }

function fieldsOf(homework: HomeworkDetail): HomeworkFields {
  return {
    title: homework.title ?? '',
    instruction: homework.instruction ?? '',
    dueDate: homework.dueDate ?? '',
  }
}

// Whether the two would be sent as the same three values.
function sameAsSent(a: HomeworkFields, b: HomeworkFields) {
  return (
    orNull(a.title) === orNull(b.title) &&
    orNull(a.instruction) === orNull(b.instruction) &&
    orNull(a.dueDate) === orNull(b.dueDate)
  )
}

function statusOf(failure: unknown) {
  return failure instanceof ApiError ? failure.status : undefined
}

// No answer, or a body that did not arrive whole: whether the write was made is not known.
function unanswered(failure: unknown) {
  return !(failure instanceof ApiError) || noAnswer(failure)
}

// The dialog that edits one `new` homework (web-homework R5): the three fields go with one
// PATCH, then each item marked "Remove" with its own DELETE. It is mounted only while open.
export function EditHomeworkDialog({
  courseId,
  studentId,
  homeworkId,
  lang,
  opener,
  fallbackFocus,
  onClose,
}: {
  courseId: string
  studentId: string
  homeworkId: string
  // The course's language, of the homework's texts.
  lang: string | undefined
  opener: HTMLElement
  // Gets focus if the row's button left the page while the dialog was open.
  fallbackFocus: RefObject<HTMLElement | null>
  onClose: (outcome: EditOutcome) => void
}) {
  const { t, i18n } = useTranslation()
  const [read, setRead] = useState<'loading' | 'failed' | 'ready'>('loading')
  const [values, setValues] = useState(EMPTY)
  // What the homework holds, as far as known.
  const [baseline, setBaseline] = useState(EMPTY)
  const [items, setItems] = useState<HomeworkDetailItem[]>([])
  const [marked, setMarked] = useState<string[]>([])
  const [banner, setBanner] = useState<string>()
  // A write got no answer: nothing counts as unchanged until a PATCH answers 200.
  const unknown = useRef(false)
  // The list may be stale: something was written, or may have been.
  const stale = useRef(false)
  // A write was answered with success.
  const wrote = useRef(false)
  // Set by a failed save: "Save" takes the focus once it is enabled again.
  const refocus = useRef(false)
  const loadSeq = useRef(0)
  const titleRef = useRef<HTMLInputElement>(null)
  const instructionRef = useRef<HTMLTextAreaElement>(null)
  const dueRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const saveRef = useRef<HTMLButtonElement>(null)
  // Whether the teacher has moved the focus off "Cancel" since the dialog put it there.
  const movedOff = useRef(false)
  const reasonId = useId()
  const fieldErrors = useFieldErrors([
    { key: 'title', backend: 'title', ref: titleRef },
    { key: 'instruction', backend: 'instruction', ref: instructionRef },
    { key: 'dueDate', backend: 'dueDate', ref: dueRef },
  ])
  const { errors } = fieldErrors
  const { submitting, inFlight, mounted, run } = useSubmit()

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    let homework: HomeworkDetail
    try {
      homework = await getHomework(courseId, studentId, homeworkId)
    } catch (failure) {
      if (seq !== loadSeq.current) return
      if (statusOf(failure) === 404) onClose('gone')
      else if (statusOf(failure) !== 401) setRead('failed')
      return
    }
    if (seq !== loadSeq.current) return
    // The student has sent it since the list was read.
    if (homework.status !== 'new') {
      onClose('locked')
      return
    }
    setValues(fieldsOf(homework))
    setBaseline(fieldsOf(homework))
    setItems(homework.items)
    setRead('ready')
    // The dialog reads once per opening: `onClose` only ever unmounts it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, studentId, homeworkId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load()
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- a counter, not a node: read when the dialog closes
      loadSeq.current++
    }
  }, [load])

  useEffect(() => {
    const cancel = cancelRef.current
    function left() {
      if (document.activeElement !== cancel) movedOff.current = true
    }
    cancel?.addEventListener('blur', left)
    return () => cancel?.removeEventListener('blur', left)
  }, [])

  // Once the homework is shown, "Title" takes the focus from "Cancel".
  useEffect(() => {
    if (read !== 'ready') return
    const active = document.activeElement
    if (
      !active ||
      active === document.body ||
      active instanceof HTMLDialogElement ||
      (active === cancelRef.current && !movedOff.current)
    ) {
      titleRef.current?.focus()
    }
  }, [read])

  useEffect(() => {
    if (submitting || !refocus.current) return
    refocus.current = false
    saveRef.current?.focus()
  })

  const dirty =
    read === 'ready' && (!sameAsSent(values, baseline) || marked.length > 0)
  // Only the browser's prompt on a reload or a tab close: the modal dialog makes the links
  // behind it inert.
  useLeaveGuardRegistration(dirty, (proceed) => proceed())

  function cancel() {
    onClose(stale.current ? 'changed' : 'cancelled')
  }

  function retry() {
    cancelRef.current?.focus()
    movedOff.current = false
    setRead('loading')
    void load()
  }

  function type(key: keyof HomeworkFields, value: string) {
    fieldErrors.clear(key)
    setValues((current) => ({ ...current, [key]: value }))
  }

  // A half typed date that was cleared: the field is blank again, and so is its message.
  function dateCleared(input: HTMLInputElement) {
    if (input.value === '' && !input.validity.badInput) {
      fieldErrors.clear('dueDate')
    }
  }

  function toggle(id: string) {
    setMarked((current) =>
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id],
    )
  }

  // The dialog stays with what it shows, the message above the buttons.
  function stop(message: string) {
    setBanner(message)
    refocus.current = true
  }

  // A write failed. `done` of the `total` marked items were removed by this save.
  function refused(failure: unknown, done: number, total: number) {
    const status = statusOf(failure)
    if (status === 401) return
    if (
      status === 409 &&
      failure instanceof ApiError &&
      failure.code === 'HOMEWORK_LOCKED'
    ) {
      onClose('locked')
      return
    }
    if (unanswered(failure)) {
      unknown.current = true
      stale.current = true
      stop(t('teacherHomework.editDialog.noAnswer'))
      return
    }
    if (status === 400 && fieldErrors.place(failure as ApiError)) return
    stop(
      done > 0 && status !== 400 && status !== 404 && status !== 409
        ? t('teacherHomework.editDialog.partial', { done, total })
        : errorMessage(failure, t),
    )
  }

  // After a 404 in a save the homework is read again. Resolves to it, or to nothing when the
  // outcome is already shown.
  async function readAfterGone(): Promise<HomeworkDetail | undefined> {
    stale.current = true
    try {
      const homework = await getHomework(courseId, studentId, homeworkId)
      return mounted.current ? homework : undefined
    } catch (failure) {
      if (!mounted.current || statusOf(failure) === 401) return undefined
      if (statusOf(failure) === 404) onClose('gone')
      else {
        stop(
          unanswered(failure)
            ? t('teacherHomework.editDialog.noAnswer')
            : errorMessage(failure, t),
        )
      }
      return undefined
    }
  }

  // The PATCH when a field changed (or an outcome is unknown), then one DELETE at a time.
  // Once the page is left the dialog is gone: nothing more is sent and nothing is reported.
  async function save(
    sent: HomeworkFields,
    listed: HomeworkDetailItem[],
    marks: string[],
  ) {
    const total = marks.length
    let shown = listed
    let left = marks
    let done = 0

    function show(next: HomeworkDetailItem[], nextMarks: string[]) {
      shown = next
      left = nextMarks
      setItems(next)
      setMarked(nextMarks)
    }

    // Whether an item the teacher keeps is missing from the homework as read: the save then
    // stops, so that the marked items cannot take the last ones with them.
    function keptIsGone(read: HomeworkDetailItem[], except?: string) {
      const held = new Set(read.map((item) => item.id))
      if (
        shown.every(
          ({ id }) => id === except || left.includes(id) || held.has(id),
        )
      ) {
        return false
      }
      show(read, [])
      stop(t('teacherHomework.editDialog.itemGone'))
      return true
    }

    if (unknown.current || !sameAsSent(sent, baseline)) {
      let saved: HomeworkDetail
      try {
        saved = await updateHomework(courseId, studentId, homeworkId, sent)
      } catch (failure) {
        if (!mounted.current) return
        if (statusOf(failure) !== 404) refused(failure, done, total)
        else if (await readAfterGone()) stop(errorMessage(failure, t))
        return
      }
      if (!mounted.current) return
      stale.current = true
      wrote.current = true
      if (!unknown.current) {
        setBaseline(sent)
      } else {
        unknown.current = false
        setBaseline(fieldsOf(saved))
        if (keptIsGone(saved.items)) return
        const held = new Set(saved.items.map((item) => item.id))
        const still = left.filter((id) => held.has(id))
        done += left.length - still.length
        show(saved.items, still)
      }
    }

    while (left.length > 0) {
      const id = left[0]
      try {
        const outcome = await deleteHomeworkItem(
          courseId,
          studentId,
          homeworkId,
          id,
        )
        if (!mounted.current) return
        if (outcome === 'deleted') {
          onClose('deleted')
          return
        }
        stale.current = true
        wrote.current = true
        done++
        show(
          shown.filter((item) => item.id !== id),
          left.filter((entry) => entry !== id),
        )
      } catch (failure) {
        if (!mounted.current) return
        if (statusOf(failure) !== 404) {
          refused(failure, done, total)
          return
        }
        const homework = await readAfterGone()
        if (!homework) return
        const held = new Set(homework.items.map((item) => item.id))
        // The item is still there: the 404 was about something else.
        if (held.has(id)) {
          stop(errorMessage(failure, t))
          return
        }
        if (keptIsGone(homework.items, id)) return
        done++
        show(
          shown.filter((item) => held.has(item.id)),
          left.filter((entry) => held.has(entry)),
        )
      }
    }
    onClose('saved')
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (read !== 'ready' || inFlight.current) return
    fieldErrors.clearAll()
    setBanner(undefined)
    // A half typed date reads as blank: only the input's validity tells.
    if (
      dueRef.current?.validity.badInput === true ||
      values.dueDate.length > 10
    ) {
      fieldErrors.show({ dueDate: t('homeworkDialog.badDate') })
      return
    }
    const marks = items
      .map((item) => item.id)
      .filter((id) => marked.includes(id))
    if (
      !unknown.current &&
      sameAsSent(values, baseline) &&
      marks.length === 0
    ) {
      // Nothing to send. An earlier save of this dialog that was answered is still saved.
      if (wrote.current) onClose('saved')
      else cancel()
      return
    }
    void run(
      () => save(values, items, marks),
      () => false,
    )
  }

  const unmarked = items.filter((item) => !marked.includes(item.id))
  const lastId = unmarked.length === 1 ? unmarked[0].id : undefined

  const rows = items.map((item, index) => {
    const typeName = t(
      catalogueRow(item.type)?.names.full ?? 'items.types.other.full',
    )
    const title = item.title?.trim() ? item.title : undefined
    const isMarked = marked.includes(item.id)
    const last = item.id === lastId
    const word = isMarked ? 'undo' : 'remove'
    return {
      id: item.id,
      // The name and the lesson are course content; the type's own word is the UI's.
      name: (
        <span lang={lang}>
          <span lang={i18n.language}>{typeName}</span>
          {title === undefined ? null : `, ${title}`}
        </span>
      ),
      lesson: <span lang={lang}>{item.lessonTitle}</span>,
      notice: isMarked ? t('teacherHomework.editDialog.willRemove') : undefined,
      action: (
        <Button
          variant="muted"
          disabled={submitting || last}
          ariaDescribedBy={last ? reasonId : undefined}
          ariaLabel={t(`teacherHomework.editDialog.${word}For`, {
            number: index + 1,
            name: title === undefined ? typeName : `${typeName}, ${title}`,
          })}
          reserveLabel={t(
            `teacherHomework.editDialog.${isMarked ? 'remove' : 'undo'}`,
          )}
          onClick={() => toggle(item.id)}
        >
          {t(`teacherHomework.editDialog.${word}`)}
        </Button>
      ),
    }
  })

  return (
    <Dialog
      title={t('teacherHomework.editDialog.title')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={cancelRef}
      onCancel={() => {
        if (!inFlight.current) cancel()
      }}
      onClose={cancel}
      busy={submitting}
    >
      <Form onSubmit={onSubmit}>
        {read === 'loading' ? (
          <Text>{t('ui.loading')}</Text>
        ) : read === 'failed' ? (
          <StatusMessage tone="danger">
            {t('teacherHomework.editDialog.loadFailed')}
          </StatusMessage>
        ) : (
          <>
            <TextInput
              label={t('homeworkDialog.titleLabel')}
              value={values.title}
              lang={lang}
              error={errors.title}
              inputRef={titleRef}
              disabled={submitting}
              onChange={(value) => type('title', value)}
            />
            <TextArea
              label={t('homeworkDialog.instructionLabel')}
              value={values.instruction}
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
              value={values.dueDate}
              error={errors.dueDate}
              inputRef={dueRef}
              disabled={submitting}
              onChange={(value) => type('dueDate', value)}
              onKeyUpOrBlur={dateCleared}
            />
            <HomeworkItemList
              label={t('teacherHomework.editDialog.items')}
              items={rows}
              note={
                lastId === undefined
                  ? undefined
                  : {
                      id: reasonId,
                      text: t('teacherHomework.editDialog.lastItem'),
                    }
              }
            />
          </>
        )}
        {banner ? <StatusMessage tone="danger">{banner}</StatusMessage> : null}
        <DialogActions>
          <Button
            ref={cancelRef}
            variant="secondary"
            disabled={submitting}
            onClick={cancel}
          >
            {t('teacherHomework.editDialog.cancel')}
          </Button>
          {read === 'failed' ? (
            <Button key="retry" variant="secondary" onClick={retry}>
              {t('ui.tryAgain')}
            </Button>
          ) : (
            <Button
              key="save"
              ref={saveRef}
              type="submit"
              disabled={read !== 'ready'}
              busy={submitting}
              busyLabel={t('teacherHomework.editDialog.saving')}
            >
              {t('teacherHomework.editDialog.save')}
            </Button>
          )}
        </DialogActions>
      </Form>
    </Dialog>
  )
}
