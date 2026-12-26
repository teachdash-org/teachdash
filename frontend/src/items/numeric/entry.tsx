import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { InlineAnswerInput } from '../../ui/InlineAnswerInput'
import { ResultRow, ResultRows } from '../../ui/ResultRows'
import { Translatable } from '../../ui/Translatable'
import { MarkDescription, MarkIcon } from '../../ui/UnitMark'
import { UnitMessages } from '../../ui/UnitMessages'
import { catalogueRowOf } from '../catalogue'
import { isBlank } from '../isBlank'
import { PlainText } from '../PlainText'
import {
  isAcceptedList,
  isMarkList,
  SLOT,
  unitMarks,
  withSlot,
} from '../resultUnits'
import type {
  AnswerResultProps,
  ItemTypeEntry,
  MarkedViewProps,
} from '../registry'
import { firstLine } from '../text'
import { NumericEditor, type NumericPayload } from './Editor'
import styles from './entry.module.css'

// The content of a numeric item for a student: the questions in the stored order, each with
// its text and, when it has one, its unit; never an answer or a tolerance (web-item-numeric
// R3-S4). `at` is the stored index of a kept question and `count` the stored length, which
// `project` gives so that an answer stays keyed by the stored index when a question with no
// text is left out (R5-S3); the backend's own shape keeps every question and has neither.
export type NumericContent = {
  questions: { text: string; unit?: string; at?: number }[]
  count?: number
}

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null

// `{questions: [{text, unit?, at}], count}` in the stored order, with no `answer` and no
// `tolerance`: a question with a blank or non-string text and a `null` question are left out
// (the others keep their stored index `at`, `count` is the stored length), and a unit that is
// absent, blank or not a text gives no `unit` key. Total over `null` and unknown data.
function project(payload: NumericPayload | null): NumericContent {
  const questions = objectOf(payload)?.questions
  const kept: NumericContent['questions'] = []
  if (!Array.isArray(questions)) return { questions: kept, count: 0 }
  questions.forEach((question, at) => {
    const fields = objectOf(question)
    if (!fields) return
    const { text, unit } = fields
    if (typeof text !== 'string' || isBlank(text)) return
    kept.push(
      typeof unit === 'string' && !isBlank(unit)
        ? { text, unit, at }
        : { text, at },
    )
  })
  return { questions: kept, count: questions.length }
}

// The row's text: the first non-blank line of the first question that is an object; empty when
// that text is blank or not a text. Never throws, never clamps (R4-S3).
function outlineText(payload: NumericPayload | null): string {
  const questions = objectOf(payload)?.questions
  if (!Array.isArray(questions)) return ''
  const first = questions.map(objectOf).find((question) => question !== null)
  return typeof first?.text === 'string' ? firstLine(first.text) : ''
}

// The questions of the content as the View reads them, each with its stored index: a question
// that is not an object or holds no text counts as nothing usable and is skipped. `at` is the
// content's own, else the position in the array (the backend's shape keeps every question).
function questionsOf(content: unknown) {
  const questions = objectOf(content)?.questions
  if (!Array.isArray(questions)) return []
  return questions.flatMap((question, position) => {
    const fields = objectOf(question)
    if (!fields || typeof fields.text !== 'string') return []
    const unit =
      typeof fields.unit === 'string' && !isBlank(fields.unit)
        ? fields.unit
        : undefined
    const at =
      typeof fields.at === 'number' &&
      Number.isInteger(fields.at) &&
      fields.at >= 0
        ? fields.at
        : position
    return [{ text: fields.text, unit, at }]
  })
}

// The stored question count: the content's `count`, else the length of its question array.
function countOf(content: unknown): number {
  const fields = objectOf(content)
  if (
    typeof fields?.count === 'number' &&
    Number.isInteger(fields.count) &&
    fields.count >= 0
  ) {
    return fields.count
  }
  return Array.isArray(fields?.questions) ? fields.questions.length : 0
}

type Slot = { at: number }

// The answer as one text or `null` per stored question: a string at the index of a kept
// question is kept, anything else (a non-string, a missing slot, the slot of a question left
// out, an extra slot) is `null`.
function fitted(answer: unknown, count: number, kept: Slot[]) {
  const given = Array.isArray(answer) ? answer : []
  const shown = new Set(kept.map((question) => question.at))
  return Array.from({ length: count }, (_, at) =>
    shown.has(at) && typeof given[at] === 'string'
      ? (given[at] as string)
      : null,
  )
}

function fitsAlready(answer: unknown, count: number, kept: Slot[]): boolean {
  if (!Array.isArray(answer) || answer.length !== count) return false
  return fitted(answer, count, kept).every((value, at) => value === answer[at])
}

// The client check of the answer frame (web-item-numeric R5-S4): per kept question, by its
// stored index, `REQUIRED` for an empty, blank or missing text, `TOO_LONG` over 32 UTF-16 units
// as typed (counted before the trim, as the backend counts before its strip) and
// `INVALID_FORMAT` when the trimmed text is not a number the backend takes: an optional minus,
// ASCII digits, and a dot or a comma with digits after it. Every failing field is returned at
// once; nothing when all pass. The editor's number pattern is not used (its rules differ).
const NUMBER = /^-?[0-9]+([.,][0-9]+)?$/
const MAX_LENGTH = 32

function check(
  value: (string | null)[],
  content: NumericContent,
): Record<number, string[]> | undefined {
  const given: unknown = value
  const found: Record<number, string[]> = {}
  for (const { at } of questionsOf(content)) {
    const text = Array.isArray(given) ? given[at] : undefined
    if (typeof text !== 'string' || text.trim() === '') found[at] = ['REQUIRED']
    else if (text.length > MAX_LENGTH) found[at] = ['TOO_LONG']
    else if (!NUMBER.test(text.trim())) found[at] = ['INVALID_FORMAT']
  }
  return Object.keys(found).length > 0 ? found : undefined
}

// A number and its unit are one text, joined by a no-break space.
const joinUnit = (text: string, unit: string | undefined) =>
  unit ? `${text}\u00a0${unit}` : text

// The View of a numeric item (web-item-numeric R3 and R5): per question its text as the label
// of a text input, with the unit as a suffix after the input. Without `onAnswer` it is the
// preview: the typed text is local, by question index and kept as typed, and nothing is sent;
// `answer`, `disabled` and `errors` are ignored; a value whose question is gone is dropped
// during the render and does not come back. With `onAnswer` it is controlled by the answer
// frame (R5-S1, R5-S2): the texts are read from `answer` by the stored index (a non-string is
// shown empty), it keeps no text of its own, a change reports the whole array of the stored
// length with the text as typed, and the fitted array is reported when it mounts and when the
// question count changes, only when `answer` does not already fit (the dropdown's guard).
// `errors` marks the fields by stored index and draws their messages under the row; a field
// edited since `errors` last changed is not marked (R5-S8, R5-S9). The native input announces
// itself, so it has no live region.
function NumericView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<NumericContent, (string | null)[]>) {
  const { t, i18n } = useTranslation()
  const base = useId()
  // The fields (by stored index) edited since `errors` last changed. Reset in the render that
  // receives a new `errors` value (its identity, not its content), not in an effect: the
  // frame's focus effect reads the marked fields in the commit that applies the errors.
  const [seenErrors, setSeenErrors] = useState(errors)
  const [edited, setEdited] = useState<number[]>([])
  if (errors !== seenErrors) {
    setSeenErrors(errors)
    setEdited([])
  }
  const questions = questionsOf(content)
  const count = countOf(content)
  const [typed, setTyped] = useState<readonly string[]>([])
  const controlled = onAnswer !== undefined

  // The last answer rendered and the last change with the `answer` it was made over. A change
  // made before the report effect has run is not in the `answer` that effect sees yet; while
  // that `answer` is still the one the change was made over, the effect fits the change and
  // not the old answer, so it never reports the old answer over a keystroke.
  const latest = useRef({ answer, onAnswer })
  useEffect(() => {
    latest.current = { answer, onAnswer }
  })
  const lastChange = useRef<{
    over: unknown
    value: (string | null)[]
  } | null>(null)
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const change = lastChange.current
    const current = change && change.over === rendered ? change.value : rendered
    if (report && !fitsAlready(current, count, questions)) {
      report(fitted(current, count, questions))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, controlled])

  // State derived from props is settled during the render, as React advises.
  const live = typed.slice(0, questions.length)
  if (live.length !== typed.length) setTyped(live)

  if (questions.length === 0) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const shown = controlled ? fitted(answer, count, questions) : null
  const units = unitMarks(checked, answer, count)

  const type = (index: number, at: number, value: string) => {
    if (onAnswer) {
      const reported = fitted(answer, count, questions)
      reported[at] = value
      setEdited((current) =>
        current.includes(at) ? current : [...current, at],
      )
      lastChange.current = { over: answer, value: reported }
      onAnswer(reported)
      return
    }
    const next = [...live]
    while (next.length < index) next.push('')
    next[index] = value
    setTyped(next)
  }

  return (
    <div className={styles.view}>
      {questions.map((question, q) => {
        const inputId = `${base}-input-${q}`
        const textId = `${base}-text-${q}`
        const unitId = `${base}-unit-${q}`
        const messages = controlled
          ? messagesOf(
              errors,
              question.at,
              edited,
              `${base}-message-${q}`,
              t,
              (key) => i18n.exists(key),
            )
          : []
        const own = messages.length > 0 ? undefined : units[question.at]
        const markId = `${base}-mark-${q}`
        return (
          <div key={q} className={styles.question}>
            <Translatable>
              <label id={textId} htmlFor={inputId} className={styles.text}>
                <PlainText text={question.text} lang={lang || undefined} />
              </label>
            </Translatable>
            <div>
              <div
                className={own ? `${styles.row} ${styles.marked}` : styles.row}
              >
                <InlineAnswerInput
                  id={inputId}
                  labelledBy={question.unit ? `${textId} ${unitId}` : textId}
                  inputMode="text"
                  tabularNumbers
                  value={shown ? (shown[question.at] ?? '') : (live[q] ?? '')}
                  onChange={(value) => type(q, question.at, value)}
                  lang={lang || undefined}
                  disabled={controlled ? disabled : undefined}
                  invalid={messages.length > 0}
                  describedBy={
                    messages.length > 0
                      ? messages.map((message) => message.id).join(' ')
                      : own && markId
                  }
                  mark={own?.mark}
                />
                {question.unit && (
                  <span
                    id={unitId}
                    className={styles.unit}
                    lang={lang || undefined}
                  >
                    {question.unit}
                    {own && <MarkIcon mark={own.mark} />}
                  </span>
                )}
                {!question.unit && own && <MarkIcon mark={own.mark} />}
              </div>
              {own && (
                <MarkDescription
                  id={markId}
                  mark={own.mark}
                  below
                  rightAnswer={
                    own.mark === 'wrong' && own.accepted[0] !== undefined
                      ? withSlot(
                          t('items.numeric.result.rightAnswer', {
                            answer: SLOT,
                          }),
                          <PlainText
                            text={joinUnit(own.accepted[0], question.unit)}
                            lang={lang || undefined}
                          />,
                        )
                      : undefined
                  }
                />
              )}
              <UnitMessages messages={messages} inset />
            </div>
          </div>
        )
      })}
    </div>
  )
}

const NUMBER_KEY = 'items.numeric.unitErrors.number'

// The messages of a field: one text for each distinct code, read from `errors` by the stored
// index unless the field was edited since `errors` last changed. A code with no text of its
// own reads "Enter a number." so that a field with a code is always marked (design.md
// decision 6).
function messagesOf(
  errors: Readonly<Record<number, readonly string[]>> | undefined,
  at: number,
  edited: readonly number[],
  idBase: string,
  t: (key: string) => string,
  exists: (key: string) => boolean,
) {
  if (!errors || edited.includes(at)) return []
  const codes = Array.isArray(errors[at]) ? errors[at] : []
  const texts = codes.map((code) => {
    if (code === 'TOO_LONG') return t('items.numeric.unitErrors.tooLong')
    if (
      code !== 'INVALID_FORMAT' &&
      code !== 'INVALID_TYPE' &&
      code !== 'REQUIRED' &&
      exists(`fieldErrors.${code}`)
    ) {
      return t(`fieldErrors.${code}`)
    }
    return t(NUMBER_KEY)
  })
  return Array.from(new Set(texts)).map((text, order) => ({
    id: `${idBase}-${order}`,
    text,
  }))
}

// The result of a numeric item (web-item-numeric R6): a stacked row per kept question, read by
// its stored index: the question text, "Your answer: <typed> <unit>" or "No answer", and for a
// wrong mark the backend's accepted text with the unit. Nothing is compared here. Marks or
// accepted texts that do not line up with the stored count, or an answer that is not an array
// of that length, render nothing, so the page shows the item result alone.
function NumericAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<NumericContent, (string | null)[]>) {
  const { t } = useTranslation()
  const questions = questionsOf(content)
  const count = countOf(content)
  if (
    !isMarkList(marks, count) ||
    !isAcceptedList(acceptedAnswers, count) ||
    !Array.isArray(answer) ||
    answer.length !== count
  ) {
    return null
  }
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute.
  const own = lang === '' ? undefined : lang
  const withUnit = (text: string, unit: string | undefined) => (
    <PlainText text={joinUnit(text, unit)} lang={own} />
  )
  return (
    <ResultRows label={t('items.numeric.result.perQuestion')} layout="stacked">
      {questions.map((question) => {
        const mark = marks[question.at]
        const sent = answer[question.at]
        const accepted = acceptedAnswers[question.at][0]
        return (
          <ResultRow
            key={question.at}
            mark={mark}
            label={<PlainText text={question.text} lang={own} />}
            sent={
              typeof sent === 'string' && !isBlank(sent)
                ? withSlot(
                    t('items.numeric.result.yourAnswer', { answer: SLOT }),
                    withUnit(sent, question.unit),
                  )
                : t('items.numeric.result.noAnswer')
            }
            rightAnswer={
              mark === 'correct' || accepted === undefined ? undefined : (
                <p>
                  {withSlot(
                    t('items.numeric.result.rightAnswer', { answer: SLOT }),
                    withUnit(accepted, question.unit),
                  )}
                </p>
              )
            }
          />
        )
      })}
    </ResultRows>
  )
}

const NUMERIC = catalogueRowOf('numeric')

export const numericEntry: ItemTypeEntry<
  NumericPayload,
  NumericContent,
  (string | null)[]
> = {
  code: NUMERIC.code,
  autoChecked: true,
  names: NUMERIC.names,
  icon: NUMERIC.icon,
  // No valid payload exists before a question is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({
    questions: [{ text: '', answer: '', tolerance: '0' }],
  }),
  outlineText,
  Editor: NumericEditor,
  project,
  View: NumericView,
  marksInView: true,
  AnswerResult: NumericAnswerResult,
  check,
}
