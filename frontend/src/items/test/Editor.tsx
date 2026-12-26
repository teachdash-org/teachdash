import { use, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { jsonEqual } from '../../pages/useItemDraft'
import { Button } from '../../ui/Button'
import { Choice } from '../../ui/Choice'
import { ChoiceHint } from '../../ui/ChoiceGroup'
import { FieldErrors } from '../../ui/FieldErrors'
import { IconButton } from '../../ui/IconButton'
import { InfoIcon } from '../../ui/icons'
import { TextArea } from '../../ui/TextArea'
import { TextInput } from '../../ui/TextInput'
import { AttemptLimitContext } from '../attemptLimit'
import { isBlank } from '../isBlank'
import type { EditorProps } from '../registry'
import { RemoveRowDialog } from '../rowList/RemoveRowDialog'
import { RowList } from '../rowList/RowList'
import { focusKey, newId, type Removing } from '../rowList/rows'
import { useRowFocus } from '../rowList/useRowFocus'
import { link } from './identity'
import {
  MAX_OPTION_LENGTH,
  MAX_OPTIONS,
  MAX_QUESTION_LENGTH,
  MAX_QUESTIONS,
  MIN_OPTIONS,
  MIN_QUESTIONS,
} from './limits'
import {
  testErrors,
  testMessages,
  type Message,
  type Option,
  type Question,
} from './messages'
import styles from './Editor.module.css'

export type TestPayload = { questions: unknown; unchecked?: unknown }

type PlainOption = { text: string; correct: boolean }
type PlainQuestion = { text: string; multiple: boolean; options: PlainOption[] }

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {}

// The questions of a payload as the Editor reads them: a non-array gives none, a non-object
// question or option an empty one, a non-string text an empty text, and `multiple` and
// `correct` are true only for `true` (an absent key is false).
function plainFrom(payload: TestPayload | null | undefined): PlainQuestion[] {
  const questions = payload?.questions
  if (!Array.isArray(questions)) return []
  return questions.map((question) => {
    const { text, multiple, options } = objectOf(question)
    return {
      text: typeof text === 'string' ? text : '',
      multiple: multiple === true,
      options: Array.isArray(options)
        ? options.map((option) => {
            const { text: optionText, correct } = objectOf(option)
            return {
              text: typeof optionText === 'string' ? optionText : '',
              correct: correct === true,
            }
          })
        : [],
    }
  })
}

// The questions of some plain ones; a position that `before` already has keeps its id, and so
// does an option by its position inside its question, so a payload that only changes texts
// leaves the inputs mounted and the focus where it is (R1-S13).
const withIds = (
  plain: PlainQuestion[],
  before: readonly Question[] = [],
): Question[] =>
  plain.map((question, at) => ({
    id: before[at]?.id ?? newId(),
    ...question,
    options: question.options.map((option, index) => ({
      id: before[at]?.options[index]?.id ?? newId(),
      ...option,
    })),
  }))

const plainOf = (questions: readonly Question[]): PlainQuestion[] =>
  questions.map(({ text, multiple, options }) => ({
    text,
    multiple,
    options: options.map((option) => ({
      text: option.text,
      correct: option.correct,
    })),
  }))

const blankOption = (): Option => ({ id: newId(), text: '', correct: false })

// The kind of a question's marks (R1-S6): checkboxes when `multiple` or two or more options are
// marked (only a corrupt stored payload has the second case), radios otherwise.
const markedCount = (question: Question) =>
  question.options.filter((option) => option.correct).length
const hasCheckboxes = (question: Question) =>
  question.multiple || markedCount(question) >= 2

// The test Editor: 1 to 25 questions of a text, the checkbox "Several answers are correct" and
// 2 to 10 options of a mark, a text and "Remove option" (web-item-test R1). Above them stands
// the checkbox "No right answers" (R7): while the payload's `unchecked` is true there are no
// marks, turning it on removes them (after a dialog when a mark or an attempts limit would go).
// It holds the questions and options itself, each with a local id, and emits
// `{questions, unchecked}` on each change, never on mount; they are re-derived from the payload only when the payload no longer matches
// them (Discard, "Load saved version"), so the caret and the focus stay (R1-S13). The
// registered check validates the payload Save would send; the messages are built once, when the
// errors arrive, from the snapshot of the Save press and kept by id at both levels (R2).
export function TestEditor({
  payload,
  onChange,
  errors,
  lang,
  registerCheck,
}: EditorProps<TestPayload>) {
  const { t, i18n } = useTranslation()
  const attemptLimit = use(AttemptLimitContext)
  const base = useId()
  const [rows, setRows] = useState(() => withIds(plainFrom(payload)))
  // The questions whose "only the first marked option stays marked" notice shows, and the text
  // of the hidden status that says it once.
  const [kept, setKept] = useState<ReadonlySet<number>>(() => new Set())
  const [status, setStatus] = useState('')
  const [removing, setRemoving] = useState<Removing>(null)
  const unchecked = payload?.unchecked === true
  // The checkbox that asked, while the dialog of turning "No right answers" on is open.
  const [confirming, setConfirming] = useState<HTMLInputElement | null>(null)
  const uncheckedInput = useRef<HTMLInputElement>(null)
  const uncheckedHintId = `${base}-unchecked`
  // Resync during the render, as React advises for state derived from a prop: the questions are
  // compared with the payload as they would read it, so a stored payload of another shape (a
  // null question, an absent `multiple`) settles on its own rows and does not loop.
  const derived = plainFrom(payload)
  if (!jsonEqual(derived, plainOf(rows))) {
    setRows(withIds(derived, rows))
    if (kept.size > 0) setKept(new Set())
    if (status !== '') setStatus('')
    // ids are reused by position, so a dialog opened over the old rows must not outlive them
    if (removing !== null) setRemoving(null)
  }
  // In render, not in an effect or on emit only: the preview projects the payload during its
  // own render, after this one, and a Save or a reload hands over new objects with no emit.
  link(payload, rows)

  const latest = useRef(rows)
  const snapshot = useRef<readonly Question[] | undefined>(undefined)
  useEffect(() => {
    latest.current = rows
  })
  useEffect(() => {
    registerCheck(() => {
      snapshot.current = latest.current
      // a new Save: the notice of an earlier change goes, and the status is reset with it
      setKept((before) => (before.size === 0 ? before : new Set()))
      setStatus('')
      return testErrors(latest.current)
    })
    return () => registerCheck(null)
  }, [registerCheck])

  // The controls by name, and the one that takes the focus after the next render (Add, Remove,
  // Up, Down, "Clear correct option").
  const focus = useRowFocus({ fallback: 'textarea' })

  const format = new Intl.NumberFormat(i18n.language)

  // Built once per set of errors (and UI language); a later edit changes nothing (R2-S10). A
  // code with no message of its own and none of `fieldErrors` shows nothing.
  const shown = useMemo(() => {
    const text = (message: Message | undefined) => {
      if (message === undefined || !i18n.exists(message.key)) return undefined
      const values = { ...message.values }
      for (const name of ['max', 'min']) {
        if (values[name] !== undefined) {
          values[name] = format.format(Number(values[name]))
        }
      }
      return t(message.key, values)
    }
    const each = (messages: Map<number, Message>) =>
      new Map(
        [...messages].flatMap(([id, message]) => {
          const shownText = text(message)
          return shownText === undefined ? [] : [[id, shownText] as const]
        }),
      )
    const all = (messages: readonly Message[]) =>
      messages.flatMap((message) => {
        const shownText = text(message)
        return shownText === undefined ? [] : [shownText]
      })
    if (Object.keys(errors).length === 0) {
      return {
        text: new Map<number, string>(),
        option: new Map<number, string>(),
        options: new Map<number, string[]>(),
        list: [] as string[],
      }
    }
    // eslint-disable-next-line react-hooks/refs -- the Save press's snapshot, read when the errors arrive
    const placed = testMessages(errors, snapshot.current ?? latest.current)
    return {
      text: each(placed.text),
      option: each(placed.option),
      options: new Map(
        [...placed.options].map(([id, messages]) => [id, all(messages)]),
      ),
      list: all(placed.list),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  function change(next: Question[], focusName?: string) {
    focus.focusAfter(focusName ?? null)
    setRows(next)
    onChange({ questions: plainOf(next), unchecked })
  }

  // On removes every mark, and with them the "kept" lines, which spoke of the marks.
  function setUnchecked(on: boolean) {
    const next = on
      ? rows.map((question) => ({
          ...question,
          options: question.options.map((option) => ({
            ...option,
            correct: false,
          })),
        }))
      : rows
    if (on) {
      setKept(new Set())
      setStatus('')
    }
    setRows(next)
    onChange({ questions: plainOf(next), unchecked: on })
  }

  // Asks first only when something would be removed: a mark, or a limit of attempts.
  function onUncheckedChange(on: boolean) {
    if (on && (attemptLimit?.set || rows.some((q) => markedCount(q) > 0))) {
      setConfirming(uncheckedInput.current)
      return
    }
    setUnchecked(on)
  }

  function confirmUnchecked() {
    setConfirming(null)
    setUnchecked(true)
    attemptLimit?.clear()
  }

  function editQuestion(
    id: number,
    edit: (question: Question) => Question,
    focusName?: string,
  ) {
    change(
      rows.map((question) => (question.id === id ? edit(question) : question)),
      focusName,
    )
  }

  // The notice of a question goes with any change of its marks; the status is reset with it, so
  // the same notice later changes the node and is said again (R1-S8).
  function clearNotice(id: number) {
    if (!kept.has(id)) return
    const next = new Set(kept)
    next.delete(id)
    setKept(next)
    setStatus('')
  }

  // The same message twice in a row would change nothing in the region and stay silent: the
  // repeat takes a trailing no-break space, which the region reads as a change.
  const announce = (message: string) =>
    setStatus((before) => (before === message ? `${message}\u00a0` : message))

  function addQuestion() {
    const question: Question = {
      id: newId(),
      text: '',
      multiple: false,
      options: [blankOption(), blankOption()],
    }
    focus.focusAdded(focusKey('text', question.id))
    change([...rows, question])
  }

  function confirmRemove(id: number) {
    const at = rows.findIndex((question) => question.id === id)
    setRemoving(null)
    if (at < 0) return
    const next = rows.filter((question) => question.id !== id)
    clearNotice(id)
    // the question that took its place, else (the last one went) the one before it
    const target = next[at] ?? next[at - 1]
    change(next, target === undefined ? undefined : focusKey('text', target.id))
  }

  function setMultiple(question: Question, on: boolean) {
    const marked = question.options.filter((option) => option.correct)
    if (on || marked.length < 2) {
      clearNotice(question.id)
      editQuestion(question.id, (each) => ({ ...each, multiple: on }))
      return
    }
    // Off with two or more marked: the first marked option in option order stays marked.
    const first = marked[0].id
    setKept(new Set(kept).add(question.id))
    announce(
      t('items.test.keptLive', {
        number: format.format(rows.indexOf(question) + 1),
      }),
    )
    editQuestion(question.id, (each) => ({
      ...each,
      multiple: false,
      options: each.options.map((option) => ({
        ...option,
        correct: option.id === first,
      })),
    }))
  }

  function mark(question: Question, option: Option, on: boolean) {
    clearNotice(question.id)
    const radios = !hasCheckboxes(question)
    editQuestion(question.id, (each) => ({
      ...each,
      options: each.options.map((other) =>
        other.id === option.id
          ? { ...other, correct: on }
          : radios
            ? { ...other, correct: false }
            : other,
      ),
    }))
  }

  function addOption(question: Question) {
    clearNotice(question.id)
    const option = blankOption()
    focus.focusAdded(focusKey('opt', option.id))
    editQuestion(question.id, (each) => ({
      ...each,
      options: [...each.options, option],
    }))
  }

  function removeOption(question: Question, index: number) {
    clearNotice(question.id)
    const options = question.options.filter((_, at) => at !== index)
    // the option that took its place, else (the last one went) the one before it
    const target = options[index] ?? options[index - 1]
    editQuestion(
      question.id,
      (each) => ({ ...each, options }),
      target === undefined ? undefined : focusKey('opt', target.id),
    )
  }

  function clearCorrect(question: Question) {
    clearNotice(question.id)
    editQuestion(
      question.id,
      (each) => ({
        ...each,
        options: each.options.map((option) => ({ ...option, correct: false })),
      }),
      focusKey('opt', question.options[0].id),
    )
  }

  const noneIdOf = (question: Question) => `${base}-none-${question.id}`

  return (
    <>
      <div className={styles.unchecked}>
        <Choice
          type="checkbox"
          checked={unchecked}
          inputRef={uncheckedInput}
          describedBy={uncheckedHintId}
          onChange={onUncheckedChange}
        >
          {t('items.test.unchecked')}
        </Choice>
        <ChoiceHint id={uncheckedHintId}>
          {t('items.test.uncheckedDescription')}
        </ChoiceHint>
      </div>
      {confirming ? (
        <RemoveRowDialog
          title={t('items.test.uncheckedDialog.title')}
          body={t('items.test.uncheckedDialog.body')}
          cancel={t('items.test.uncheckedDialog.cancel')}
          confirm={t('items.test.uncheckedDialog.confirm')}
          opener={confirming}
          fallbackFocus={uncheckedInput}
          onCancel={() => setConfirming(null)}
          onConfirm={confirmUnchecked}
        />
      ) : null}
      <RowList
        rows={rows}
        min={MIN_QUESTIONS}
        max={MAX_QUESTIONS}
        focus={focus}
        onMove={change}
        onAdd={addQuestion}
        onRemove={confirmRemove}
        removing={removing}
        setRemoving={setRemoving}
        copy={{
          label: t('items.test.label'),
          hint: t(unchecked ? 'items.test.hintUnchecked' : 'items.test.hint', {
            minQuestions: format.format(MIN_QUESTIONS),
            maxQuestions: format.format(MAX_QUESTIONS),
            minOptions: format.format(MIN_OPTIONS),
            maxOptions: format.format(MAX_OPTIONS),
            textLength: format.format(MAX_QUESTION_LENGTH),
            optionLength: format.format(MAX_OPTION_LENGTH),
          }),
          add: t('items.test.addQuestion'),
          remove: t('items.test.removeQuestion'),
          removeFor: (index) =>
            t('items.test.removeQuestionFor', {
              number: format.format(index + 1),
            }),
          heading: (index) =>
            t('items.test.questionHeading', {
              number: format.format(index + 1),
            }),
          dialog: (index) => ({
            title: t('items.test.removeDialog.title', {
              number: format.format(index + 1),
            }),
            body: t('items.test.removeDialog.body', {
              number: format.format(index + 1),
            }),
            cancel: t('items.test.removeDialog.cancel'),
            confirm: t('items.test.removeDialog.confirm'),
          }),
        }}
        counters={[
          {
            text: t('items.test.questionCounter', {
              count: format.format(rows.length),
              max: format.format(MAX_QUESTIONS),
            }),
          },
        ]}
        messages={shown.list}
        status={status}
        describedBy={(question) =>
          !unchecked && markedCount(question) === 0
            ? noneIdOf(question)
            : undefined
        }
      >
        {(question, index) => {
          const number = format.format(index + 1)
          const keptId = `${base}-kept-${question.id}`
          const noneId = noneIdOf(question)
          const optionsId = `${base}-opts-${question.id}`
          const checkboxes = hasCheckboxes(question)
          const noCorrect = markedCount(question) === 0
          return (
            <>
              <TextArea
                flush
                hideLabel
                rows={2}
                label={t('items.test.questionName', { number })}
                value={question.text}
                lang={lang}
                textareaRef={focus.register(focusKey('text', question.id))}
                error={shown.text.get(question.id)}
                onChange={(value) =>
                  editQuestion(question.id, (each) => ({
                    ...each,
                    text: value,
                  }))
                }
              />
              <div className={styles.multiple}>
                <Choice
                  type="checkbox"
                  checked={question.multiple}
                  describedBy={kept.has(question.id) ? keptId : undefined}
                  onChange={(on) => setMultiple(question, on)}
                >
                  {t(
                    unchecked
                      ? 'items.test.multipleUnchecked'
                      : 'items.test.multiple',
                  )}
                </Choice>
                {kept.has(question.id) ? (
                  <p id={keptId} className={styles.note}>
                    <InfoIcon size="small" />
                    {t('items.test.kept')}
                  </p>
                ) : null}
              </div>
              <div
                className={`${styles.options} ${unchecked ? styles['no-marks'] : ''}`}
              >
                {unchecked ? null : (
                  <div className={styles.headings} aria-hidden="true">
                    <span className={styles.markHeading}>
                      {t('items.test.correctHeading')}
                    </span>
                    <span className={styles.textHeading}>
                      {t('items.test.optionHeading')}
                    </span>
                  </div>
                )}
                <ul className={styles.rows}>
                  {question.options.map((option, at) => {
                    const optionNumber = format.format(at + 1)
                    const names = { question: number, number: optionNumber }
                    const optionName = t('items.test.optionName', names)
                    return (
                      <li key={option.id} className={styles.option}>
                        {unchecked ? null : (
                          <Choice
                            type={checkboxes ? 'checkbox' : 'radio'}
                            name={
                              checkboxes ? undefined : `${base}-q${question.id}`
                            }
                            checked={option.correct}
                            ariaLabel={t('items.test.markName', names)}
                            onChange={(on) => mark(question, option, on)}
                          />
                        )}
                        <TextInput
                          flush
                          label={optionName}
                          value={option.text}
                          lang={lang}
                          autoComplete="off"
                          inputRef={focus.register(focusKey('opt', option.id))}
                          error={shown.option.get(option.id)}
                          onChange={(value) =>
                            editQuestion(question.id, (each) => ({
                              ...each,
                              options: each.options.map((other) =>
                                other.id === option.id
                                  ? { ...other, text: value }
                                  : other,
                              ),
                            }))
                          }
                        />
                        <IconButton
                          icon="close"
                          compact
                          labelKey="items.test.removeOption"
                          labelContext={
                            isBlank(option.text) ? optionName : option.text
                          }
                          disabled={question.options.length <= MIN_OPTIONS}
                          onClick={() => removeOption(question, at)}
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>
              <div className={styles.addRow}>
                <div className={styles.buttons}>
                  <Button
                    variant="quiet"
                    icon="plus"
                    disabled={question.options.length >= MAX_OPTIONS}
                    onClick={() => addOption(question)}
                  >
                    {t('items.test.addOption')}
                  </Button>
                  {checkboxes || unchecked ? null : (
                    <Button
                      variant="muted"
                      disabled={noCorrect}
                      onClick={() => clearCorrect(question)}
                    >
                      {t('items.test.clearCorrect')}
                    </Button>
                  )}
                </div>
                <span className={styles.counter}>
                  {t('items.test.optionCounter', {
                    count: format.format(question.options.length),
                    max: format.format(MAX_OPTIONS),
                  })}
                </span>
              </div>
              <FieldErrors
                id={optionsId}
                messages={shown.options.get(question.id) ?? []}
              />
              {noCorrect && !unchecked ? (
                <p id={noneId} className={styles.note}>
                  <InfoIcon size="small" />
                  {t('items.test.noCorrect')}
                </p>
              ) : null}
            </>
          )
        }}
      </RowList>
    </>
  )
}
