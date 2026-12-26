import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { ChoiceInput } from '../../ui/Choice'
import { ResultRow, ResultRows } from '../../ui/ResultRows'
import { Translatable } from '../../ui/Translatable'
import { MarkDescription, MarkIcon } from '../../ui/UnitMark'
import { UnitMessages } from '../../ui/UnitMessages'
import { catalogueRowOf } from '../catalogue'
import { isBlank } from '../isBlank'
import {
  isAcceptedList,
  isMarkList,
  SLOT,
  unitMarks,
  withSlot,
} from '../resultUnits'
import { PlainText } from '../PlainText'
import type {
  AnswerResultProps,
  ItemTypeEntry,
  MarkedViewProps,
} from '../registry'
import { firstLine } from '../text'
import { TestEditor, type TestPayload } from './Editor'
import styles from './entry.module.css'
import { carry, keyOf } from './identity'

// The content of a test item for a student: the questions in the stored order, each with its
// text, its kind and its options' texts, and no sign of which option is right (web-item-test
// R3-S4).
export type TestContent = {
  // The teacher checks the answers: the item has no right answers (web-item-test R7).
  unchecked?: boolean
  questions: { text: string; multiple: boolean; options: { text: string }[] }[]
}

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null

// The usable options of a question: texts that are not blank, an option that repeats an
// earlier text of the question left out (exact match). Total over unknown data.
function usableOptions(options: unknown): { text: string }[] {
  if (!Array.isArray(options)) return []
  const seen = new Set<string>()
  const kept: { text: string }[] = []
  for (const option of options) {
    const text = objectOf(option)?.text
    if (typeof text !== 'string' || isBlank(text) || seen.has(text)) continue
    seen.add(text)
    kept.push(carry(option, { text }))
  }
  return kept
}

// `{questions: [{text, multiple, options: [{text}]}]}` in the stored order, never shuffled and
// with no `correct`: a question with a blank or non-string text, a `null` question and a
// question left with no option are left out (D19). Total over `null` and unknown data.
function project(payload: TestPayload | null): TestContent {
  const questions = objectOf(payload)?.questions
  const kept: TestContent['questions'] = []
  if (!Array.isArray(questions)) return { questions: kept }
  for (const question of questions) {
    const fields = objectOf(question)
    if (!fields) continue
    const { text, multiple } = fields
    if (typeof text !== 'string' || isBlank(text)) continue
    const options = usableOptions(fields.options)
    if (options.length === 0) continue
    kept.push(carry(fields, { text, multiple: multiple === true, options }))
  }
  return { questions: kept }
}

// The row's text: the first non-blank line of the first question that is an object; empty when
// that text is blank or not a text. Never throws, never clamps (R4-S3).
function outlineText(payload: TestPayload | null): string {
  const questions = objectOf(payload)?.questions
  if (!Array.isArray(questions)) return ''
  const first = questions.map(objectOf).find((question) => question !== null)
  return typeof first?.text === 'string' ? firstLine(first.text) : ''
}

// The questions of the content as the View reads them: a question that is not an object or
// holds no text, and an option with no text, count as nothing usable and are skipped. `key`
// and `optionKeys` say which question and option is which (see `identity`).
function questionsOf(content: unknown) {
  const questions = objectOf(content)?.questions
  if (!Array.isArray(questions)) return []
  const usable = questions.flatMap((question) => {
    const fields = objectOf(question)
    if (!fields || typeof fields.text !== 'string') return []
    const raw: unknown[] = Array.isArray(fields.options) ? fields.options : []
    const options = raw.map((option) => {
      const text = objectOf(option)?.text
      return typeof text === 'string' ? text : ''
    })
    const multiple = fields.multiple === true
    return [{ fields, raw, text: fields.text, multiple, options }]
  })
  return usable.map(({ fields, raw, ...question }, at) => ({
    ...question,
    key: keyOf(fields, at),
    optionKeys: raw.map(keyOf),
  }))
}

// The answer of a test item: the option indexes picked in each question, in ascending order,
// `[]` for none (web-item-test R5).
export type TestAnswer = number[][]

// A usable pick: an integer that is the index of an option of the question.
const chosen = (value: unknown, count: number): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value < count

// The answer fitted to the questions: per question the valid, distinct picks in ascending
// order (a single-choice question keeps only its last valid pick), `[]` for a missing or
// unusable entry, extra entries dropped.
function fitted(
  answer: unknown,
  questions: { multiple: boolean; options: string[] }[],
): number[][] {
  const given = Array.isArray(answer) ? answer : []
  return questions.map((question, at) => {
    const list: unknown[] = Array.isArray(given[at]) ? given[at] : []
    const valid = list.filter((value): value is number =>
      chosen(value, question.options.length),
    )
    if (!question.multiple)
      return valid.length > 0 ? [valid[valid.length - 1]] : []
    return [...new Set(valid)].sort((a, b) => a - b)
  })
}

function fitsAlready(
  answer: unknown,
  questions: { multiple: boolean; options: string[] }[],
): boolean {
  if (!Array.isArray(answer) || answer.length !== questions.length) return false
  const fit = fitted(answer, questions)
  return fit.every(
    (list, at) =>
      Array.isArray(answer[at]) &&
      answer[at].length === list.length &&
      list.every((value, order) => answer[at][order] === value),
  )
}

// The View of a test item (web-item-test R3, R5): a fieldset per question with the question as
// its legend, a hint and a list of full-width label rows holding a native radio, or a checkbox
// when the question takes several answers. Without `onAnswer` (the previews) the state is
// local, the picks of a question in the order they were made, by option key (the editor's id
// of the option, else its index; a radio shows the last one), and nothing is sent. With
// `onAnswer` it is controlled by the answer frame (R5-S1): the picks are `answer` fitted to
// the questions and the View keeps none of its own, a press reports the whole fitted array
// with the picks of a question in ascending order, and the fitted array is reported when the
// View mounts and when the question count changes, only when `answer` does not already fit.
// `disabled` disables every fieldset, and a single-choice question has a "Clear choice"
// button, since a radio cannot be unchecked. A question with an error code in `errors` is
// marked (`aria-invalid`, `tabindex`, `aria-describedby` naming its hint and its message) and
// shows one not-valid text under its options, whatever the code: the backend gives only
// INVALID_TYPE and INVALID_FORMAT at a question (R5-S5). A question whose picks changed since
// `errors` last changed is not marked (R5-S6). A pick whose question or option is gone is
// dropped during the render. The native controls announce themselves, so it has no live
// region.
function TestView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<TestContent, TestAnswer>) {
  const { t, i18n } = useTranslation()
  const base = useId()
  const questions = questionsOf(content)
  const [picks, setPicks] = useState<
    Readonly<Record<string, readonly string[]>>
  >({})
  const firstRadios = useRef<Record<number, HTMLInputElement | null>>({})
  // The questions whose picks changed since `errors` last changed (their marks are hidden), and
  // the picks they were compared with. Reset in the render that receives a new `errors` value
  // (its identity, not its content), never in an effect: the frame's focus effect reads the
  // marked fieldsets in the commit that applies the errors.
  const [record, setRecord] = useState<{
    errors: typeof errors
    picks: number[][] | null
    changed: readonly number[]
  }>({ errors, picks: null, changed: [] })
  const latest = useRef({ answer, onAnswer })
  useEffect(() => {
    latest.current = { answer, onAnswer }
  })
  // The last pick and the `answer` it was made over: a pick made before the report effect has
  // run is not in the `answer` that effect sees yet, so the effect fits the pick and never
  // reports the old answer over it.
  const lastPick = useRef<{ over: unknown; value: number[][] } | null>(null)
  const controlled = onAnswer !== undefined
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const pick = lastPick.current
    const current = pick && pick.over === rendered ? pick.value : rendered
    if (report && !fitsAlready(current, questions)) {
      report(fitted(current, questions))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions.length, controlled])

  // State derived from props is settled during the render, as React advises.
  const live: Record<string, readonly string[]> = {}
  for (const { key, optionKeys } of questions) {
    const kept = picks[key]?.filter((option) => optionKeys.includes(option))
    if (kept?.length) live[key] = kept
  }
  const changed =
    Object.keys(live).length !== Object.keys(picks).length ||
    Object.entries(live).some(
      ([key, list]) => list.length !== picks[key].length,
    )
  if (changed) setPicks(live)

  const shown = controlled ? fitted(answer, questions) : null
  let seen = record
  if (shown !== null) {
    const before = record.picks
    if (errors !== record.errors || before === null) {
      seen = { errors, picks: shown, changed: [] }
    } else {
      const moved = shown.flatMap((list, at) =>
        !record.changed.includes(at) &&
        (before[at]?.length !== list.length ||
          list.some((value, order) => before[at][order] !== value))
          ? [at]
          : [],
      )
      if (moved.length > 0 || before.length !== shown.length) {
        seen = { errors, picks: shown, changed: [...record.changed, ...moved] }
      }
    }
  }
  if (seen !== record) setRecord(seen)

  if (questions.length === 0) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const units = unitMarks(checked, answer, questions.length)

  const rightAnswer = (accepted: string[]) =>
    accepted.length === 0
      ? t('items.test.result.rightAnswerNone')
      : withSlot(
          t('items.test.result.rightAnswer', { answer: SLOT }),
          <PlainText
            text={joinList(accepted, lang, i18n.language)}
            lang={lang || undefined}
          />,
        )

  const report = (question: number, next: number[]) => {
    const reported = fitted(answer, questions)
    reported[question] = next
    lastPick.current = { over: answer, value: reported }
    onAnswer?.(reported)
  }

  const choose = (question: number, option: number, many: boolean) => {
    if (shown) {
      const own = shown[question]
      report(
        question,
        !many
          ? [option]
          : own.includes(option)
            ? own.filter((other) => other !== option)
            : [...own, option].sort((a, b) => a - b),
      )
      return
    }
    const { key, optionKeys } = questions[question]
    const picked = optionKeys[option]
    const own = live[key] ?? []
    const next = !many
      ? [picked]
      : own.includes(picked)
        ? own.filter((other) => other !== picked)
        : [...own, picked]
    setPicks({ ...live, [key]: next })
  }

  return (
    <div className={styles.view}>
      {questions.map((question, q) => {
        const own: readonly (number | string)[] = shown
          ? shown[q]
          : (live[question.key] ?? [])
        const hintId = `${base}-hint-${q}`
        const marked =
          controlled &&
          !seen.changed.includes(q) &&
          Array.isArray(errors?.[q]) &&
          errors[q].length > 0
        const messageId = `${base}-m${q}`
        const unit = marked ? undefined : units[q]
        const markId = `${base}-mark-${q}`
        // The mark stands on the picked option of a single-choice question, else on the legend.
        const markedOption = unit && !question.multiple ? own[0] : undefined
        const legendMark = markedOption === undefined ? unit?.mark : undefined
        return (
          <fieldset
            key={question.key}
            className={styles.question}
            aria-describedby={
              marked
                ? `${hintId} ${messageId}`
                : legendMark
                  ? `${hintId} ${markId}`
                  : hintId
            }
            aria-invalid={marked ? 'true' : undefined}
            tabIndex={marked ? -1 : undefined}
            disabled={controlled ? disabled : undefined}
          >
            <Translatable>
              <legend className={styles.legend}>
                <PlainText text={question.text} lang={lang || undefined} />
                {legendMark && (
                  <span className={styles.legendMark}>
                    <MarkIcon mark={legendMark} />
                  </span>
                )}
              </legend>
            </Translatable>
            <p
              id={hintId}
              className={styles.hint}
              lang={i18n.resolvedLanguage ?? i18n.language}
            >
              {t(
                question.multiple
                  ? 'items.test.view.hintMany'
                  : 'items.test.view.hintOne',
              )}
            </p>
            <ul className={styles.options}>
              {question.options.map((text, o) => {
                const option = shown ? o : question.optionKeys[o]
                const mark = markedOption === o ? unit?.mark : undefined
                return (
                  <li key={question.optionKeys[o]}>
                    <label
                      className={
                        mark ? `${styles.row} ${styles[mark]}` : styles.row
                      }
                    >
                      <ChoiceInput
                        type={question.multiple ? 'checkbox' : 'radio'}
                        name={
                          question.multiple
                            ? undefined
                            : `${base}-${question.key}`
                        }
                        inputRef={
                          o === 0
                            ? (node) => {
                                firstRadios.current[q] = node
                              }
                            : undefined
                        }
                        checked={
                          question.multiple
                            ? own.includes(option)
                            : own[own.length - 1] === option
                        }
                        onChange={() => choose(q, o, question.multiple)}
                        describedBy={mark && markId}
                      />
                      <Translatable>
                        <PlainText text={text} lang={lang || undefined} />
                      </Translatable>
                      {mark && <MarkIcon mark={mark} />}
                    </label>
                  </li>
                )
              })}
            </ul>
            {unit && (
              <MarkDescription
                id={markId}
                mark={unit.mark}
                below
                rightAnswer={
                  unit.mark === 'wrong' ? rightAnswer(unit.accepted) : undefined
                }
              />
            )}
            {marked ? (
              <UnitMessages
                inset
                messages={[
                  { id: messageId, text: t('items.test.unitErrors.invalid') },
                ]}
              />
            ) : null}
            {controlled && !question.multiple ? (
              <div className={styles.clear}>
                <Button
                  variant="muted"
                  disabled={own.length === 0}
                  onClick={() => {
                    report(q, [])
                    firstRadios.current[q]?.focus()
                  }}
                >
                  {t('items.test.view.clear')}
                </Button>
              </div>
            ) : null}
          </fieldset>
        )
      })}
    </div>
  )
}

// The texts joined with the conjunction of the content language (the UI language when there is
// none or the tag is malformed).
function joinList(texts: string[], lang: string, uiLang: string): string {
  const make = (tag: string) =>
    new Intl.ListFormat(tag, { type: 'conjunction' }).format(texts)
  try {
    return make(lang === '' ? uiLang : lang)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    try {
      return make(uiLang)
    } catch {
      return texts.join(', ')
    }
  }
}

// The per-question result of a test answer (web-item-test R6, R7): a row for each question
// whatever the result is, unmarked when marks and right answers are both null (the teacher
// checks the answer). Otherwise marks, right answers or an answer that do not line up with the
// content render nothing, so the page shows the item result alone.
function TestAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<TestContent, TestAnswer>) {
  const { t, i18n } = useTranslation()
  const questions = questionsOf(content)
  const marked =
    isMarkList(marks, questions.length) &&
    isAcceptedList(acceptedAnswers, questions.length)
      ? { marks, accepted: acceptedAnswers }
      : null
  if (
    questions.length === 0 ||
    !(marked || (marks === null && acceptedAnswers === null)) ||
    !Array.isArray(answer) ||
    answer.length !== questions.length
  ) {
    return null
  }
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute.
  const own = lang === '' ? undefined : lang
  const joined = (texts: string[]) => joinList(texts, lang, i18n.language)
  const text = (value: string) => <PlainText text={value} lang={own} />
  return (
    <ResultRows
      label={t(
        marked
          ? 'items.test.result.perQuestion'
          : 'items.test.result.perQuestionAnswers',
      )}
      layout="stacked"
    >
      {questions.map((question, at) => {
        const mark = marked?.marks[at]
        const options = question.options
        const given: unknown[] = Array.isArray(answer[at]) ? answer[at] : []
        const picks = [
          ...new Set(
            given.filter((v): v is number => chosen(v, options.length)),
          ),
        ].sort((a, b) => a - b)
        const accepted = marked?.accepted[at]
        return (
          <ResultRow
            key={at}
            mark={mark}
            label={text(question.text)}
            sent={
              picks.length === 0
                ? t('items.test.result.noAnswer')
                : withSlot(
                    t('items.test.result.yourAnswer', { answer: SLOT }),
                    text(joined(picks.map((pick) => options[pick]))),
                  )
            }
            rightAnswer={
              mark !== 'wrong' || !accepted ? undefined : accepted.length ===
                0 ? (
                <p>{t('items.test.result.rightAnswerNone')}</p>
              ) : (
                <p>
                  {withSlot(
                    t('items.test.result.rightAnswer', { answer: SLOT }),
                    text(joined(accepted)),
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

const TEST = catalogueRowOf('test')

// A stored item may lack `unchecked` or hold null: both are false (web-item-test R7). The
// result is kept per input object, since the lesson page asks on every render.
const normalised = new WeakMap<object, TestPayload>()

function normalisePayload(payload: TestPayload): TestPayload {
  if (!objectOf(payload) || typeof payload.unchecked === 'boolean') {
    return payload
  }
  let result = normalised.get(payload)
  if (!result) {
    result = { ...payload, unchecked: payload.unchecked === true }
    normalised.set(payload, result)
  }
  return result
}

export const testEntry: ItemTypeEntry<TestPayload, TestContent, TestAnswer> = {
  code: TEST.code,
  autoChecked: true,
  names: TEST.names,
  icon: TEST.icon,
  // No valid payload exists before a question is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({
    questions: [
      {
        text: '',
        multiple: false,
        options: [
          { text: '', correct: false },
          { text: '', correct: false },
        ],
      },
    ],
    unchecked: false,
  }),
  normalisePayload,
  attemptsApply: (payload) => payload?.unchecked !== true,
  outlineText,
  teacherChecked: (content) => content?.unchecked === true,
  Editor: TestEditor,
  project,
  View: TestView,
  marksInView: true,
  AnswerResult: TestAnswerResult,
}
