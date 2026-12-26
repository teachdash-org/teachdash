import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { TrueFalseEditor, type TrueFalsePayload } from './Editor'
import styles from './entry.module.css'

// The content of a true-false item for a student: whether "Not stated" is offered and the
// statements in the stored order, with no sign of the answers (web-item-true-false R1-S2).
export type TrueFalseContent = {
  allowNotStated: boolean
  statements: { text: string }[]
}

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null

// The statements that are objects with a string text that is not blank, as `{text}`; repeats
// are kept as typed. Total over unknown data.
function usableStatements(statements: unknown): { text: string }[] {
  if (!Array.isArray(statements)) return []
  const kept: { text: string }[] = []
  for (const statement of statements) {
    const text = objectOf(statement)?.text
    if (typeof text === 'string' && !isBlank(text)) kept.push({ text })
  }
  return kept
}

// `{allowNotStated, statements: [{text}]}` in the stored order, never shuffled and never with
// the answer; `allowNotStated` is true only for the boolean `true` (D13). Total over `null`
// and unknown payloads.
function project(payload: TrueFalsePayload | null): TrueFalseContent {
  const fields = objectOf(payload)
  return {
    allowNotStated: fields?.allowNotStated === true,
    statements: usableStatements(fields?.statements),
  }
}

// The row's text: the first non-blank line of the first statement that is an object; empty
// when that text is blank or not a text. Never throws, never clamps (R1-S3).
function outlineText(payload: TrueFalsePayload | null): string {
  const statements = objectOf(payload)?.statements
  if (!Array.isArray(statements)) return ''
  const first = statements.map(objectOf).find((statement) => statement !== null)
  return typeof first?.text === 'string' ? firstLine(first.text) : ''
}

const ANSWERS = [
  ['true', 'items.trueFalse.answer.true'],
  ['false', 'items.trueFalse.answer.false'],
  ['not-stated', 'items.trueFalse.answer.notStated'],
] as const

type Answer = (typeof ANSWERS)[number][0]
type Pick = { text: string; answer: Answer }

// An offered code: `true` and `false`, and `not-stated` only where the setting is on.
function offered(value: unknown, allowNotStated: boolean): value is Answer {
  return (
    value === 'true' ||
    value === 'false' ||
    (value === 'not-stated' && allowNotStated)
  )
}

// The answer as one offered code or `null` per statement: the first values, then `null` (extra
// values are ignored; a value that is not an offered code is `null`).
function fitted(
  answer: unknown,
  count: number,
  allowNotStated: boolean,
): (string | null)[] {
  const given = Array.isArray(answer) ? answer : []
  return Array.from({ length: count }, (_, at) =>
    offered(given[at], allowNotStated) ? (given[at] as string) : null,
  )
}

function fitsAlready(
  answer: unknown,
  count: number,
  allowNotStated: boolean,
): boolean {
  return (
    Array.isArray(answer) &&
    answer.length === count &&
    answer.every((value) => value === null || offered(value, allowNotStated))
  )
}

// The client check of the answer frame (web-item-true-false R5-S4): every statement with no
// offered code is `REQUIRED`; nothing is returned when every statement is answered.
function check(
  value: (string | null)[],
  content: TrueFalseContent,
): Record<number, string[]> | undefined {
  const found: Record<number, string[]> = {}
  const given = Array.isArray(value) ? value : []
  usableStatements(content?.statements).forEach((_, at) => {
    if (!offered(given[at], content?.allowNotStated === true)) {
      found[at] = ['REQUIRED']
    }
  })
  return Object.keys(found).length > 0 ? found : undefined
}

// The View of a true-false item (web-item-true-false R4, R5): a fieldset per statement with the
// statement as its legend and a wrapping row of option boxes, each a label holding a native
// radio. Without `onAnswer` the state is local: one pick per statement index, made on the text
// it shows (D23); nothing is sent. A pick whose statement is gone, has another text or no
// longer has the answer is dropped during the render and does not come back. With `onAnswer`
// it is controlled by the answer frame (R5-S1): the picks are `answer` fitted to the statement
// count and the View keeps none of its own, a press reports the whole fitted array, and the
// fitted array is reported when the View mounts and when the statement count changes, only
// when `answer` does not already fit. `disabled` makes every fieldset natively disabled. The
// native radios announce themselves and move with the arrows, so it has no live region and no
// key handler. A statement with an error code in `errors` is marked (`aria-invalid`,
// `tabindex`, `aria-describedby` naming its message) and shows one text under its boxes:
// "Choose an answer." for `REQUIRED`, "no longer available" for every other code, with no
// branch per code (R5-S4, R5-S7). A statement whose pick changed since `errors` last changed
// is not marked (R5-S5).
function TrueFalseView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<TrueFalseContent, (string | null)[]>) {
  const { t, i18n } = useTranslation()
  const base = useId()
  const fields = objectOf(content)
  const statements = usableStatements(fields?.statements)
  const allowNotStated = fields?.allowNotStated === true
  const controlled = onAnswer !== undefined
  const [picks, setPicks] = useState<Readonly<Record<number, Pick>>>({})
  // The statements whose picks changed since `errors` last changed (their marks are hidden),
  // and the picks they were compared with. Reset in the render that receives a new `errors`
  // value (its identity, not its content), never in an effect: the frame's focus effect reads
  // the marked fieldsets in the commit that applies the errors.
  const [record, setRecord] = useState<{
    errors: typeof errors
    picks: (string | null)[] | null
    changed: readonly number[]
  }>({ errors, picks: null, changed: [] })
  const latest = useRef({ answer, onAnswer })
  useEffect(() => {
    latest.current = { answer, onAnswer }
  })
  // The last press and the `answer` it was made over. A press made before the report effect
  // has run is not in the `answer` that effect sees yet; while that `answer` is still the one
  // the press was made over, the effect fits the press and not the old answer.
  const lastPick = useRef<{ over: unknown; value: (string | null)[] } | null>(
    null,
  )
  const count = statements.length
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const pick = lastPick.current
    const current = pick && pick.over === rendered ? pick.value : rendered
    if (report && !fitsAlready(current, count, allowNotStated)) {
      report(fitted(current, count, allowNotStated))
    }
  }, [count, allowNotStated, controlled])

  // State derived from props is settled during the render, as React advises.
  const live: Record<number, Pick> = {}
  if (!controlled) {
    for (const [key, pick] of Object.entries(picks)) {
      const statement = statements[Number(key)]
      if (
        statement?.text === pick.text &&
        (pick.answer !== 'not-stated' || allowNotStated)
      ) {
        live[Number(key)] = pick
      }
    }
    if (Object.keys(live).length !== Object.keys(picks).length) setPicks(live)
  }
  const shown = controlled ? fitted(answer, count, allowNotStated) : null
  let seen = record
  if (shown !== null) {
    const before = record.picks
    if (errors !== record.errors || before === null) {
      seen = { errors, picks: shown, changed: [] }
    } else {
      const moved = shown.flatMap((value, at) =>
        !record.changed.includes(at) && before[at] !== value ? [at] : [],
      )
      if (moved.length > 0 || before.length !== shown.length) {
        seen = { errors, picks: shown, changed: [...record.changed, ...moved] }
      }
    }
  }
  if (seen !== record) setRecord(seen)

  if (statements.length === 0) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const units = unitMarks(checked, answer, count)

  const rightAnswer = (code: unknown) => {
    const key = wordKey(code)
    return key === undefined
      ? undefined
      : withSlot(
          t('items.trueFalse.result.rightAnswer', { answer: SLOT }),
          t(key),
        )
  }

  return (
    <div className={styles.view}>
      {statements.map((statement, index) => {
        const marked =
          controlled &&
          !seen.changed.includes(index) &&
          Array.isArray(errors?.[index]) &&
          errors[index].length > 0
        const messageId = `${base}-m${index}`
        const unit = marked ? undefined : units[index]
        const markId = `${base}-mark-${index}`
        // The mark stands on the picked box, else on the legend.
        const legendMark =
          unit && shown?.[index] === null ? unit.mark : undefined
        return (
          <fieldset
            key={index}
            className={styles.statement}
            aria-describedby={
              marked ? messageId : legendMark ? markId : undefined
            }
            aria-invalid={marked ? 'true' : undefined}
            tabIndex={marked ? -1 : undefined}
            disabled={controlled ? disabled : undefined}
          >
            <Translatable>
              <legend className={styles.legend}>
                <PlainText text={statement.text} lang={lang || undefined} />
                {legendMark && (
                  <span className={styles.legendMark}>
                    <MarkIcon mark={legendMark} />
                  </span>
                )}
              </legend>
            </Translatable>
            <div className={styles.options}>
              {ANSWERS.filter(
                ([code]) => code !== 'not-stated' || allowNotStated,
              ).map(([code, key]) => {
                const mark = shown?.[index] === code ? unit?.mark : undefined
                return (
                  <label
                    key={code}
                    className={
                      mark ? `${styles.box} ${styles[mark]}` : styles.box
                    }
                  >
                    <ChoiceInput
                      type="radio"
                      name={`${base}-${index}`}
                      checked={
                        shown
                          ? shown[index] === code
                          : live[index]?.answer === code
                      }
                      describedBy={mark && markId}
                      onChange={() => {
                        if (onAnswer) {
                          const reported = fitted(answer, count, allowNotStated)
                          reported[index] = code
                          lastPick.current = { over: answer, value: reported }
                          onAnswer(reported)
                          return
                        }
                        setPicks({
                          ...live,
                          [index]: { text: statement.text, answer: code },
                        })
                      }}
                    />
                    <span lang={i18n.resolvedLanguage ?? i18n.language}>
                      {t(key)}
                    </span>
                    {mark && <MarkIcon mark={mark} />}
                  </label>
                )
              })}
            </div>
            {unit && (
              <MarkDescription
                id={markId}
                mark={unit.mark}
                below
                rightAnswer={
                  unit.mark === 'wrong'
                    ? rightAnswer(unit.accepted[0])
                    : undefined
                }
              />
            )}
            {marked ? (
              <UnitMessages
                inset
                messages={[
                  {
                    id: messageId,
                    text: t(
                      errors[index].includes('REQUIRED')
                        ? 'items.trueFalse.unitErrors.REQUIRED'
                        : 'items.trueFalse.unitErrors.invalid',
                    ),
                  },
                ]}
              />
            ) : null}
          </fieldset>
        )
      })}
    </div>
  )
}

// The word of a code in the UI language, or `undefined` when the value is none of the three.
const WORDS: Record<string, string> = {
  true: 'items.trueFalse.answer.true',
  false: 'items.trueFalse.answer.false',
  'not-stated': 'items.trueFalse.answer.notStated',
}
const wordKey = (value: unknown): string | undefined =>
  typeof value === 'string' && Object.hasOwn(WORDS, value)
    ? WORDS[value]
    : undefined

// The per-statement result of a true-false answer (web-item-true-false R6): a row for every
// statement whatever the item result is. Marks, right answers or an answer that do not line up
// with the statement count render nothing, so the page shows the item result alone.
function TrueFalseAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<TrueFalseContent, (string | null)[]>) {
  const { t } = useTranslation()
  const statements = usableStatements(content?.statements)
  if (
    statements.length === 0 ||
    !isMarkList(marks, statements.length) ||
    !isAcceptedList(acceptedAnswers, statements.length) ||
    !Array.isArray(answer) ||
    answer.length !== statements.length
  ) {
    return null
  }
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute.
  const own = lang === '' ? undefined : lang
  return (
    <ResultRows
      label={t('items.trueFalse.result.perStatement')}
      layout="stacked"
    >
      {marks.map((mark, at) => {
        const given = answer[at]
        const givenKey = wordKey(given)
        const rightKey = wordKey(acceptedAnswers[at][0])
        return (
          <ResultRow
            key={at}
            mark={mark}
            label={<PlainText text={statements[at].text} lang={own} />}
            sent={
              given === null
                ? t('items.trueFalse.result.noAnswer')
                : givenKey === undefined
                  ? undefined
                  : t('items.trueFalse.result.yourAnswer', {
                      answer: t(givenKey),
                    })
            }
            rightAnswer={
              mark === 'correct' || rightKey === undefined ? undefined : (
                <p>
                  {t('items.trueFalse.result.rightAnswer', {
                    answer: t(rightKey),
                  })}
                </p>
              )
            }
          />
        )
      })}
    </ResultRows>
  )
}

const TRUE_FALSE = catalogueRowOf('true-false')

export const trueFalseEntry: ItemTypeEntry<
  TrueFalsePayload,
  TrueFalseContent,
  (string | null)[]
> = {
  code: TRUE_FALSE.code,
  autoChecked: true,
  names: TRUE_FALSE.names,
  icon: TRUE_FALSE.icon,
  // No valid payload exists before a statement is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({
    allowNotStated: false,
    statements: [{ text: '', answer: 'true' }],
  }),
  outlineText,
  Editor: TrueFalseEditor,
  project,
  View: TrueFalseView,
  marksInView: true,
  AnswerResult: TrueFalseAnswerResult,
  check,
}
