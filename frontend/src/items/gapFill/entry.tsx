import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { InlineAnswerInput } from '../../ui/InlineAnswerInput'
import { ResultRow, ResultRows } from '../../ui/ResultRows'
import { Translatable } from '../../ui/Translatable'
import { UnitMark } from '../../ui/UnitMark'
import { UnitMessages } from '../../ui/UnitMessages'
import type {
  AnswerResultProps,
  ItemTypeEntry,
  MarkedViewProps,
} from '../registry'
import { catalogueRowOf } from '../catalogue'
import {
  isAcceptedList,
  isMarkList,
  SLOT,
  unitMarks,
  withSlot,
} from '../resultUnits'
import {
  atLineStart,
  outlineText,
  segmentsOf,
  spaceFollows,
  typeOf,
} from '../segments'
import { GapFillEditor, type GapFillPayload } from './Editor'
import { MAX_TYPED_ANSWER_LENGTH } from './limits'
import styles from './entry.module.css'

// The content of a gap-fill item for a student: the text segments and a gap with no answers
// (web-content-items R9-S3; the mirror of item-gap-fill R1-S8 and R1-S9).
export type GapFillContent = {
  segments: ({ type: 'text'; text: string } | { type: 'gap' })[]
}

function project(payload: GapFillPayload | null): GapFillContent {
  const segments: GapFillContent['segments'] = []
  for (const segment of segmentsOf(payload)) {
    if (typeOf(segment) === 'gap') {
      segments.push({ type: 'gap' })
    } else if (
      typeOf(segment) === 'text' &&
      typeof (segment as { text?: unknown }).text === 'string'
    ) {
      segments.push({ type: 'text', text: (segment as { text: string }).text })
    }
  }
  return { segments }
}

function gapCount(content: GapFillContent): number {
  const segments = Array.isArray(content?.segments) ? content.segments : []
  return segments.filter((segment) => typeOf(segment) === 'gap').length
}

// The answer as one string per gap: the first answers, then empty strings (extra answers are
// ignored; an element that is not a string is empty).
function fitted(answer: unknown, gaps: number): string[] {
  const given = Array.isArray(answer) ? answer : []
  return Array.from({ length: gaps }, (_, at) =>
    typeof given[at] === 'string' ? (given[at] as string) : '',
  )
}

function fitsAlready(answer: unknown, gaps: number): boolean {
  return (
    Array.isArray(answer) &&
    answer.length === gaps &&
    answer.every((value) => typeof value === 'string')
  )
}

// The student's view of a gap-fill item. Without `onAnswer` it is the teacher's preview
// (web-content-items R11): the text as plain `pre-wrap` text and one input per gap, "Gap n";
// the typed values are local state by gap index and are sent nowhere, since the pane mounts
// the View per item and per reset (R11-S3, D22). With `onAnswer` it is controlled by the
// answer frame (web-student-content R4-S2): the inputs show `answer` fitted to the gap count
// and keep no value of their own, a change reports the whole fitted array, and the fitted
// array is reported when the View mounts and when the gap count changes, so a send with
// nothing typed has "" for each gap. `errors` marks units by index and draws their messages
// under the text. A text with no gap and no visible text shows the muted line of an empty
// Theory text.
function GapFillView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<GapFillContent, string[]>) {
  const { t, i18n } = useTranslation()
  const [values, setValues] = useState<string[]>([])
  const messageId = useId()
  const gaps = gapCount(content)
  const latest = useRef({ answer, onAnswer })
  useEffect(() => {
    latest.current = { answer, onAnswer }
  })
  // The last change and the `answer` it was made over: a change made before the report effect
  // has run is not in the `answer` that effect sees yet, so the effect fits the change and
  // never reports the old answer over a keystroke.
  const lastChange = useRef<{ over: unknown; value: string[] } | null>(null)
  const controlled = onAnswer !== undefined
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const change = lastChange.current
    const current = change && change.over === rendered ? change.value : rendered
    if (report && !fitsAlready(current, gaps)) report(fitted(current, gaps))
  }, [gaps, controlled])
  const blank = content.segments.every(
    (segment) => segment.type === 'text' && segment.text.trim() === '',
  )
  if (blank) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  const shown = controlled ? fitted(answer, gaps) : values
  const messages: { id: string; text: string }[][] = Array.from(
    { length: gaps },
    () => [],
  )
  if (controlled && errors) {
    const number = new Intl.NumberFormat(i18n.language)
    for (let at = 0; at < gaps; at += 1) {
      const codes = Array.isArray(errors[at]) ? errors[at] : []
      codes.forEach((code, order) => {
        const known = i18n.exists(`fieldErrors.${code}`)
        messages[at].push({
          id: `${messageId}-${at}-${order}`,
          text:
            code === 'TOO_LONG'
              ? t('items.gapFill.unitErrors.TOO_LONG', {
                  number: at + 1,
                  max: number.format(MAX_TYPED_ANSWER_LENGTH),
                })
              : t('items.gapFill.unitErrors.other', {
                  number: at + 1,
                  message: t(
                    known
                      ? `fieldErrors.${code}`
                      : 'fieldErrors.INVALID_FORMAT',
                  ),
                }),
        })
      })
    }
  }
  const units = unitMarks(checked, answer, gaps)
  const ui = i18n.resolvedLanguage ?? i18n.language
  let gap = 0
  const text = (
    <p className={styles.text} lang={lang || undefined}>
      {content.segments.map((segment, index) => {
        if (segment.type === 'text') {
          return (
            <Translatable key={index}>
              <span>{segment.text}</span>
            </Translatable>
          )
        }
        const at = gap++
        const own = messages[at] ?? []
        // An error shown at the gap wins over its mark.
        const unit = own.length > 0 ? undefined : units[at]
        const markId = `${messageId}-${at}-mark`
        const described = unit ? [markId] : own.map((m) => m.id)
        const input = (
          <InlineAnswerInput
            label={t('items.gapFill.gapLabel', { number: at + 1 })}
            lineStart={atLineStart(content.segments, index)}
            value={shown[at] ?? ''}
            lang={lang || undefined}
            disabled={controlled ? disabled : undefined}
            invalid={own.length > 0}
            mark={unit?.mark}
            describedBy={described.length ? described.join(' ') : undefined}
            onChange={(value) => {
              if (onAnswer) {
                const next = fitted(answer, gaps)
                next[at] = value
                lastChange.current = { over: answer, value: next }
                onAnswer(next)
                return
              }
              setValues((current) => {
                const next = [...current]
                while (next.length < at) next.push('')
                next[at] = value
                return next
              })
            }}
          />
        )
        // A preview has no result: its inputs stand in the text as they are.
        if (!controlled) return <Fragment key={index}>{input}</Fragment>
        return (
          <UnitMark
            key={index}
            id={markId}
            mark={unit?.mark}
            spaceAfter={spaceFollows(content.segments, index)}
            rightAnswer={
              unit?.mark === 'wrong' && unit.accepted.length > 0
                ? withSlot(
                    t('items.gapFill.result.rightAnswer', { answers: SLOT }),
                    <span lang={lang || undefined}>
                      {listOf(unit.accepted, lang || ui, ui)}
                    </span>,
                  )
                : undefined
            }
          >
            {input}
          </UnitMark>
        )
      })}
    </p>
  )
  return (
    <>
      {text}
      <UnitMessages messages={messages.flat()} />
    </>
  )
}

// Joins the right answers with the format of the content language; a malformed language
// (a RangeError) falls back to the UI language (web-student-content R5-S8).
function listOf(words: string[], lang: string, ui: string): string {
  try {
    return new Intl.ListFormat(lang, { type: 'disjunction' }).format(words)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return new Intl.ListFormat(ui, { type: 'disjunction' }).format(words)
  }
}

// The per-gap result of a gap-fill answer (web-student-content R5-S2 to R5-S4, R5-S8): a row
// for each gap whatever the result is. Units that do not line up with the content, or an
// element of the wrong type, render nothing, so the page shows the item result alone.
function GapFillAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<GapFillContent, string[]>) {
  const { t, i18n } = useTranslation()
  const gaps = gapCount(content)
  if (
    !isMarkList(marks, gaps) ||
    !isAcceptedList(acceptedAnswers, gaps) ||
    !Array.isArray(answer) ||
    answer.length !== gaps ||
    !answer.every((value) => typeof value === 'string')
  ) {
    return null
  }
  const ui = i18n.resolvedLanguage ?? i18n.language
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute, lists in the UI language.
  const own = lang === '' ? undefined : lang
  return (
    <ResultRows label={t('items.gapFill.result.perGap')} layout="line">
      {marks.map((mark, at) => (
        <ResultRow
          key={at}
          mark={mark}
          label={t('items.gapFill.gapLabel', { number: at + 1 })}
          sent={
            answer[at] === '' ? undefined : <span lang={own}>{answer[at]}</span>
          }
          rightAnswer={
            mark === 'correct' ? undefined : (
              <p>
                {withSlot(
                  t('items.gapFill.result.rightAnswer', { answers: SLOT }),
                  <span lang={own}>
                    {listOf(acceptedAnswers[at], own ?? ui, ui)}
                  </span>,
                )}
              </p>
            )
          }
        />
      ))}
    </ResultRows>
  )
}

const GAP_FILL = catalogueRowOf('gap-fill')

export const gapFillEntry: ItemTypeEntry<
  GapFillPayload,
  GapFillContent,
  string[]
> = {
  code: GAP_FILL.code,
  autoChecked: true,
  names: GAP_FILL.names,
  icon: GAP_FILL.icon,
  // No valid payload exists before a gap is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({ segments: [] }),
  outlineText,
  Editor: GapFillEditor,
  project,
  View: GapFillView,
  marksInView: true,
  AnswerResult: GapFillAnswerResult,
}
