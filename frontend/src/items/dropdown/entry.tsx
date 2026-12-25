import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { InlineSelect } from '../../ui/InlineSelect'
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
  typeOf,
  spaceFollows,
} from '../segments'
import { DropdownEditor, type DropdownPayload } from './Editor'
import styles from './entry.module.css'

// The content of a dropdown item for a student: the text segments and, for each gap, its
// options in the stored order and no mark of the right one (web-item-dropdown R3-S3; the mirror
// of item-dropdown R1-S8 and R1-S9).
export type DropdownContent = {
  segments: (
    { type: 'text'; text: string } | { type: 'gap'; options: string[] }
  )[]
}

function project(payload: DropdownPayload | null): DropdownContent {
  const segments: DropdownContent['segments'] = []
  for (const segment of segmentsOf(payload)) {
    if (typeOf(segment) === 'gap') {
      const options = (segment as { options?: unknown }).options
      segments.push({
        type: 'gap',
        options: Array.isArray(options)
          ? options.filter(
              (option): option is string => typeof option === 'string',
            )
          : [],
      })
    } else if (
      typeOf(segment) === 'text' &&
      typeof (segment as { text?: unknown }).text === 'string'
    ) {
      segments.push({ type: 'text', text: (segment as { text: string }).text })
    }
  }
  return { segments }
}

function gapOptions(content: DropdownContent): string[][] {
  const segments = Array.isArray(content?.segments) ? content.segments : []
  return segments
    .filter((segment) => typeOf(segment) === 'gap')
    .map((segment) =>
      Array.isArray((segment as { options?: unknown }).options)
        ? (segment as { options: string[] }).options
        : [],
    )
}

// A usable choice: an integer that is the index of an option of the gap.
function chosen(value: unknown, options: string[]): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < options.length
  )
}

// The answer as one option index or `null` per gap: the first values, then `null` (extra values
// are ignored; a value with no option in its gap is `null`).
function fitted(answer: unknown, gaps: string[][]): (number | null)[] {
  const given = Array.isArray(answer) ? answer : []
  return gaps.map((options, at) =>
    chosen(given[at], options) ? (given[at] as number) : null,
  )
}

function fitsAlready(answer: unknown, gaps: string[][]): boolean {
  return (
    Array.isArray(answer) &&
    answer.length === gaps.length &&
    answer.every((value, at) => value === null || chosen(value, gaps[at]))
  )
}

// The client check of the answer frame (web-item-dropdown R5-S3): every gap with no valid
// choice is `REQUIRED`; nothing is returned when every gap is chosen.
function check(
  value: (number | null)[],
  content: DropdownContent,
): Record<number, string[]> | undefined {
  const found: Record<number, string[]> = {}
  const given = Array.isArray(value) ? value : []
  gapOptions(content).forEach((options, at) => {
    if (!chosen(given[at], options)) found[at] = ['REQUIRED']
  })
  return Object.keys(found).length > 0 ? found : undefined
}

// The student's view of a dropdown item. Without `onAnswer` it is the preview (web-item-dropdown
// R3 and R4): the text as plain `pre-wrap` text and one select per gap, "Gap n", with the picks
// as local state by gap index, sent nowhere; a pick whose index no option of its gap has counts
// as "Choose". With `onAnswer` it is controlled by the answer frame (R5-S1): the selects show
// `answer` fitted to the gap count and keep no value of their own, a change reports the whole
// fitted array of option indexes, and the fitted array is reported when the View mounts and
// when the gap count changes, so a send with nothing picked has `null` for each gap. `errors`
// marks gaps by index and draws their messages under the text; a gap whose choice changed since
// `errors` last changed is not marked (R5-S4). A text with no gap and no visible text shows the
// muted line of an empty Theory text.
function DropdownView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<DropdownContent, (number | null)[]>) {
  const { t, i18n } = useTranslation()
  const [picked, setPicked] = useState<string[]>([])
  const messageId = useId()
  // The gaps whose choice changed since `errors` last changed. Reset in the render that
  // receives a new `errors` value (its identity, not its content), not in an effect: the
  // frame's focus effect reads the marked selects in the commit that applies the errors.
  const [seenErrors, setSeenErrors] = useState(errors)
  const [changed, setChanged] = useState<number[]>([])
  if (errors !== seenErrors) {
    setSeenErrors(errors)
    setChanged([])
  }
  const gaps = gapOptions(content)
  const latest = useRef({ answer, onAnswer })
  useEffect(() => {
    latest.current = { answer, onAnswer }
  })
  // The last pick and the `answer` it was made over. A pick made before the report effect has
  // run is not in the `answer` that effect sees yet; while that `answer` is still the one the
  // pick was made over, the effect fits the pick and not the old answer, so it never reports
  // the old answer over a pick.
  const lastPick = useRef<{
    over: unknown
    value: (number | null)[]
  } | null>(null)
  const controlled = onAnswer !== undefined
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const pick = lastPick.current
    const current = pick && pick.over === rendered ? pick.value : rendered
    if (report && !fitsAlready(current, gaps)) report(fitted(current, gaps))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gaps.length, controlled])
  const segments = Array.isArray(content?.segments) ? content.segments : []
  const blank = segments.every(
    (segment) => segment.type === 'text' && segment.text.trim() === '',
  )
  const ui = i18n.resolvedLanguage ?? i18n.language
  if (blank) {
    return (
      <p className={styles.empty} lang={ui}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  const shown = controlled ? fitted(answer, gaps) : null
  const messages: { id: string; text: string }[][] = gaps.map(() => [])
  if (controlled && errors) {
    gaps.forEach((_, at) => {
      if (changed.includes(at)) return
      const codes = Array.isArray(errors[at]) ? errors[at] : []
      codes.forEach((code, order) => {
        const number = at + 1
        let text: string
        if (code === 'REQUIRED') {
          text = t('items.dropdown.unitErrors.REQUIRED', { number })
        } else if (
          code === 'INVALID_FORMAT' ||
          code === 'INVALID_TYPE' ||
          !i18n.exists(`fieldErrors.${code}`)
        ) {
          text = t('items.dropdown.unitErrors.invalid', { number })
        } else {
          text = t('items.dropdown.unitErrors.other', {
            number,
            message: t(`fieldErrors.${code}`),
          })
        }
        messages[at].push({ id: `${messageId}-${at}-${order}`, text })
      })
    })
  }
  const units = unitMarks(checked, answer, gaps.length)
  let gap = 0
  const text = (
    <p className={styles.text} lang={lang || undefined}>
      {segments.map((segment, index) => {
        if (segment.type === 'text') {
          return (
            <Translatable key={index}>
              <span>{segment.text}</span>
            </Translatable>
          )
        }
        const at = gap++
        const options = gaps[at]
        const own = messages[at] ?? []
        let value: string
        if (shown) {
          value = shown[at] === null ? '' : String(shown[at])
        } else {
          const local = picked[at] ?? ''
          value =
            local !== '' && Number(local) < options.length && Number(local) >= 0
              ? local
              : ''
        }
        // An error shown at the gap wins over its mark.
        const unit = own.length > 0 ? undefined : units[at]
        const markId = `${messageId}-${at}-mark`
        const described = unit ? [markId] : own.map((m) => m.id)
        const select = (
          <InlineSelect
            label={t('items.gapFill.gapLabel', { number: at + 1 })}
            lineStart={atLineStart(segments, index)}
            value={value}
            options={options}
            placeholder={t('items.dropdown.choose')}
            lang={lang || undefined}
            placeholderLang={ui}
            disabled={controlled ? disabled : undefined}
            invalid={own.length > 0}
            mark={unit?.mark}
            describedBy={described.length ? described.join(' ') : undefined}
            onChange={(next) => {
              if (onAnswer) {
                const reported = fitted(answer, gaps)
                reported[at] = next === '' ? null : Number(next)
                setChanged((current) =>
                  current.includes(at) ? current : [...current, at],
                )
                lastPick.current = { over: answer, value: reported }
                onAnswer(reported)
                return
              }
              setPicked((current) => {
                const copy = [...current]
                while (copy.length < at) copy.push('')
                copy[at] = next
                return copy
              })
            }}
          />
        )
        // A preview has no result: its selects stand in the text as they are.
        if (!controlled) return <Fragment key={index}>{select}</Fragment>
        return (
          <UnitMark
            key={index}
            id={markId}
            mark={unit?.mark}
            spaceAfter={spaceFollows(segments, index)}
            rightAnswer={
              unit?.mark === 'wrong' && unit.accepted.length > 0
                ? withSlot(
                    t('items.dropdown.result.rightAnswer', { answer: SLOT }),
                    <span lang={lang || undefined}>{unit.accepted[0]}</span>,
                  )
                : undefined
            }
          >
            {select}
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

// The per-gap result of a dropdown answer (web-item-dropdown R6-S1 to R6-S4, R6-S8): a row for
// each gap whatever the result is. The option sent is looked up by its index in the current
// content (a null or out-of-range index shows the label alone). Marks, right answers or an
// answer that do not line up with the content render nothing, so the page shows the item
// result alone.
function DropdownAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<DropdownContent, (number | null)[]>) {
  const { t } = useTranslation()
  const gaps = gapOptions(content)
  if (
    !isMarkList(marks, gaps.length) ||
    !isAcceptedList(acceptedAnswers, gaps.length) ||
    !Array.isArray(answer) ||
    answer.length !== gaps.length
  ) {
    return null
  }
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute.
  const own = lang === '' ? undefined : lang
  return (
    <ResultRows label={t('items.dropdown.result.perGap')} layout="line">
      {marks.map((mark, at) => {
        const sent = chosen(answer[at], gaps[at])
          ? gaps[at][answer[at] as number]
          : null
        const accepted = acceptedAnswers[at][0]
        return (
          <ResultRow
            key={at}
            mark={mark}
            label={t('items.gapFill.gapLabel', { number: at + 1 })}
            sent={sent === null ? undefined : <span lang={own}>{sent}</span>}
            rightAnswer={
              mark === 'correct' || accepted === undefined ? undefined : (
                <p>
                  {withSlot(
                    t('items.dropdown.result.rightAnswer', { answer: SLOT }),
                    <span lang={own}>{accepted}</span>,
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

const DROPDOWN = catalogueRowOf('dropdown')

export const dropdownEntry: ItemTypeEntry<
  DropdownPayload,
  DropdownContent,
  (number | null)[]
> = {
  code: DROPDOWN.code,
  autoChecked: true,
  names: DROPDOWN.names,
  icon: DROPDOWN.icon,
  // No valid payload exists before a gap is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({ segments: [] }),
  outlineText,
  Editor: DropdownEditor,
  project,
  View: DropdownView,
  marksInView: true,
  check,
  AnswerResult: DropdownAnswerResult,
}
