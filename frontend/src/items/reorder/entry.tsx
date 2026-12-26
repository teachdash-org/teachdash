import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { LiveStatus } from '../../ui/LiveStatus'
import { ResultRow, ResultRows } from '../../ui/ResultRows'
import { Translatable } from '../../ui/Translatable'
import { UnitMessages } from '../../ui/UnitMessages'
import { MarkDescription, MarkIcon } from '../../ui/UnitMark'
import { catalogueRowOf } from '../catalogue'
import { isBlank } from '../isBlank'
import { shuffledRights } from '../matching/shuffle'
import { PlainText } from '../PlainText'
import type {
  AnswerResultProps,
  ItemTypeEntry,
  Lang,
  MarkedViewProps,
} from '../registry'
import {
  isAcceptedList,
  isMarkList,
  SLOT,
  unitMarks,
  withSlot,
  type UnitResult,
} from '../resultUnits'
import { ReorderEditor, type ReorderPayload } from './Editor'
import { isMode, type Mode } from './limits'
import { joinUnits } from './split'
import { nextStatus } from './status'
import styles from './entry.module.css'

// The content of a reorder item for a student: the mode and, per entry with at least 2 usable
// units, the units shuffled (never in the stored order) and the hint when it has one (web-item-
// reorder R1-S2).
export type ReorderContent = {
  mode: Mode
  entries: { units: string[]; hint?: string }[]
}

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null

// The units that are texts and not blank, in order. Total over unknown data.
function usableUnits(units: unknown): string[] {
  if (!Array.isArray(units)) return []
  return units.filter(
    (unit): unit is string => typeof unit === 'string' && !isBlank(unit),
  )
}

// The mode as the item's own when it is one of the three, else words.
const modeOf = (value: unknown): Mode => {
  const mode = objectOf(value)?.mode
  return isMode(mode) ? mode : 'words'
}

// The entries that are objects with at least 2 usable units, with the hint only when it is a
// text that is not blank. Total over `null`, a non-object and a non-array `entries`.
function usableEntries(value: unknown): { units: string[]; hint?: string }[] {
  const entries = objectOf(value)?.entries
  if (!Array.isArray(entries)) return []
  const kept: { units: string[]; hint?: string }[] = []
  for (const entry of entries) {
    const fields = objectOf(entry)
    const units = usableUnits(fields?.units)
    if (units.length < 2) continue
    const hint = fields?.hint
    kept.push(
      typeof hint === 'string' && !isBlank(hint) ? { units, hint } : { units },
    )
  }
  return kept
}

// `{mode, entries: [{units, hint?}]}`: per usable entry the units shuffled by the sorted units
// alone (the same units give the same order, whatever the stored order is), rotated by one place
// when the shuffle equals the stored order, so an entry with 2 distinct units is never shown in
// the correct order (D12, R1-S2). Not the backend's generator: the preview's order may differ
// from the student's.
function project(payload: ReorderPayload | null): ReorderContent {
  return {
    mode: modeOf(payload),
    entries: usableEntries(payload).map(({ units, hint }) => {
      let shuffled = shuffledRights([], units)
      if (shuffled.every((unit, at) => unit === units[at])) {
        shuffled = [...shuffled.slice(1), shuffled[0]]
      }
      return hint === undefined
        ? { units: shuffled }
        : { units: shuffled, hint }
    }),
  }
}

// The row's text: the usable units of the first entry that is an object, joined by the display
// rule (sentences by a space); empty for no unit, `null` and unknown data. Never throws, never
// clamps (R1-S3).
function outlineText(payload: ReorderPayload | null): string {
  const entries = objectOf(payload)?.entries
  if (!Array.isArray(entries)) return ''
  const first = entries.map(objectOf).find((entry) => entry !== null)
  const units = usableUnits(first?.units)
  const mode = modeOf(payload)
  return mode === 'sentences' ? units.join(' ') : joinUnits(units, mode)
}

const sameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((value, at) => value === b[at])

const listOf = (value: unknown): readonly unknown[] =>
  Array.isArray(value) ? value : []

// The slots of the texts of an answer, in its order: each text takes the lowest free slot that
// holds it; a text with no free slot is dropped.
function slotsOf(
  units: readonly string[],
  texts: readonly unknown[],
): number[] {
  const slots: number[] = []
  for (const text of texts) {
    const slot = units.findIndex(
      (unit, at) => unit === text && !slots.includes(at),
    )
    if (slot >= 0) slots.push(slot)
  }
  return slots
}

// The answer of a reorder item: per entry the placed unit texts in line order (web-item-reorder
// R5-S1).
type Answer = string[][]

// The answer as one list of the entry's own texts per entry: a missing or `null` entry is empty,
// extra entries and texts with no free unit are dropped.
function fitted(answer: unknown, entries: { units: string[] }[]): Answer {
  const given = listOf(answer)
  return entries.map(({ units }, at) =>
    slotsOf(units, listOf(given[at])).map((slot) => units[slot]),
  )
}

function fitsAlready(answer: unknown, entries: { units: string[] }[]): boolean {
  return (
    Array.isArray(answer) &&
    answer.length === entries.length &&
    entries.every(
      ({ units }, at) =>
        Array.isArray(answer[at]) &&
        slotsOf(units, answer[at]).length === answer[at].length,
    )
  )
}

// The client check of the answer frame (web-item-reorder R5-S3): an entry whose value does not
// hold exactly its units, each as often as received, is `REQUIRED`; nothing when all do. Never
// throws.
function check(
  value: Answer,
  content: ReorderContent,
): Record<number, string[]> | undefined {
  const given = listOf(value)
  const found: Record<number, string[]> = {}
  usableEntries(content).forEach(({ units }, at) => {
    const texts = listOf(given[at])
    if (
      texts.length !== units.length ||
      slotsOf(units, texts).length !== units.length
    ) {
      found[at] = ['REQUIRED']
    }
  })
  return Object.keys(found).length > 0 ? found : undefined
}

// The units of one order as a right answer and the rows show them: words joined by a space and
// letters with no separator, as the View's line reads; each sentence in a span of its own line,
// with a real space between, so the text never runs two sentences together. Phrasing content
// only: it sits in a paragraph or a span.
function orderOf(
  units: readonly string[],
  mode: Mode,
  lang: string | undefined,
): ReactNode {
  if (mode !== 'sentences') {
    return (
      <PlainText text={units.join(mode === 'letters' ? '' : ' ')} lang={lang} />
    )
  }
  return units.map((unit, at) => (
    <Fragment key={at}>
      {at > 0 ? ' ' : null}
      <span className={styles.sentence}>
        <Translatable>
          <PlainText text={unit} lang={lang} />
        </Translatable>
      </span>
    </Fragment>
  ))
}

const isOrder = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((text) => typeof text === 'string')

// A unit button: the text as written, wrapping anywhere in its own button.
function Unit({
  text,
  lang,
  tile,
  space = false,
  disabled,
  onPress,
  buttonRef,
}: {
  text: string
  lang: Lang
  tile: boolean
  // A space before the unit, so the line reads "c a" as text (R3-S10); a flex item, it draws
  // nothing.
  space?: boolean
  disabled?: boolean
  onPress: (event: MouseEvent<HTMLButtonElement>) => void
  buttonRef: Ref<HTMLButtonElement>
}) {
  return (
    <li>
      {space ? ' ' : null}
      <button
        ref={buttonRef}
        type="button"
        className={tile ? `${styles.unit} ${styles.tile}` : styles.unit}
        disabled={disabled}
        onClick={onPress}
      >
        <PlainText text={text} lang={lang || undefined} />
      </button>
    </li>
  )
}

// Where focus goes after a press (a unit of the line or of the bank, by its slot), and whether
// a pointer made the press: then the focus call carries `preventScroll`, so a tap does not
// scroll the page.
type Target = { part: 'line' | 'bank'; slot: number; pointer: boolean }

// A click with a detail above 0 comes from a pointer; a key press gives 0.
const byPointer = (event: MouseEvent<HTMLButtonElement>) => event.detail > 0

// One exercise: the answer line, the hint, the bank and "Start again". The state is the slots
// placed, in line order (indexes into the received units, so equal texts stay apart). Local
// (no `onPlaced`): dropped during the render when the received units change. Controlled: the
// line is `answer`; the held slots stay while their texts equal it, so the echo of a press
// never moves an equal unit, else they are derived from it.
function Exercise({
  number,
  count,
  mode,
  units,
  hint,
  lang,
  announce,
  answer,
  onPlaced,
  disabled,
  messages = [],
  result,
}: {
  number: number
  count: number
  mode: Mode
  units: string[]
  hint?: string
  lang: Lang
  announce: (text: string) => void
  // This entry's value of a controlled answer, and its report; both missing in local mode.
  answer?: unknown
  onPlaced?: (texts: string[]) => void
  disabled?: boolean
  // The messages of a marked entry, drawn under its box and hint.
  messages?: { id: string; text: string }[]
  // The result of a checked entry: its box shows the mark, a wrong one the right order under it.
  result?: UnitResult
}) {
  const { t, i18n } = useTranslation()
  const captionId = useId()
  const emptyId = useId()
  const [seen, setSeen] = useState(units)
  const [picked, setPicked] = useState<readonly number[]>([])
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  const target = useRef<Target | null>(null)

  // State derived from props is settled during the render, as React advises. Local: a changed
  // list of received units no longer names the same unit by a slot, so the picks go.
  const unchanged = sameList(seen, units)
  if (!unchanged) setSeen(units)
  let placed: readonly number[] = unchanged ? picked : []
  if (onPlaced) {
    const given = listOf(answer)
    const texts = picked.map((slot) => units[slot])
    placed = sameList(texts, given) ? picked : slotsOf(units, given)
  }
  if (!sameList(placed, picked)) setPicked(placed)
  const bank = units.map((_, slot) => slot).filter((s) => !placed.includes(s))

  // Focus goes to the control the press computed, once the DOM holds it; a slot the content no
  // longer holds falls back to the first unit that is left, never to `<body>`.
  useLayoutEffect(() => {
    const goal = target.current
    if (goal === null) return
    target.current = null
    const node =
      nodes.current.get(`${goal.part}-${goal.slot}`) ??
      nodes.current.values().next().value
    node?.focus(goal.pointer ? { preventScroll: true } : undefined)
  })

  const format = new Intl.NumberFormat(i18n.language)
  const say = (text: string) =>
    announce(
      count > 1
        ? t('items.reorder.view.live.withExercise', {
            number: format.format(number),
            text,
          })
        : text,
    )
  const register =
    (part: Target['part'], slot: number) =>
    (node: HTMLButtonElement | null) => {
      const key = `${part}-${slot}`
      if (node) nodes.current.set(key, node)
      else nodes.current.delete(key)
    }

  const commit = (slots: readonly number[]) => {
    setPicked(slots)
    onPlaced?.(slots.map((slot) => units[slot]))
  }
  const place = (slot: number, pointer: boolean) => {
    const at = bank.indexOf(slot)
    const next = bank[at + 1] ?? bank[at - 1]
    target.current =
      next === undefined
        ? { part: 'line', slot, pointer }
        : { part: 'bank', slot: next, pointer }
    const after = [...placed, slot]
    commit(after)
    const text = t('items.reorder.view.live.placed', {
      position: after.length,
      total: units.length,
    })
    say(
      after.length === units.length
        ? `${text} ${t(`items.reorder.view.live.allPlaced.${mode}`)}`
        : text,
    )
  }
  const take = (slot: number, pointer: boolean) => {
    const at = placed.indexOf(slot)
    const near = placed[at + 1] ?? placed[at - 1]
    target.current =
      near === undefined
        ? { part: 'bank', slot, pointer }
        : { part: 'line', slot: near, pointer }
    const after = placed.filter((s) => s !== slot)
    commit(after)
    say(
      t('items.reorder.view.live.taken', {
        count: after.length,
        total: units.length,
      }),
    )
  }
  const startAgain = (pointer: boolean) => {
    target.current = { part: 'bank', slot: 0, pointer }
    commit([])
    say(t('items.reorder.view.live.reset', { total: units.length }))
  }

  const letters = mode === 'letters'
  // Controlled, the answer box is the entry's one control for the mark and the focus of a
  // failed send (the frame focuses the first `aria-invalid`), whatever the bank holds.
  const marked = messages.length > 0
  const mark = result?.mark
  const markId = `${captionId}-mark`
  const rightAnswer =
    result?.mark === 'wrong' && result.accepted.length > 0
      ? withSlot(
          t('items.reorder.result.rightAnswer', { answer: SLOT }),
          orderOf(result.accepted, mode, lang || undefined),
        )
      : undefined
  const body = (
    <>
      {/* The message or the right order stands below the box and the hint, by its own margin. */}
      <div>
        <div className={styles.answer}>
          <div
            className={mark ? `${styles.box} ${styles[mark]}` : styles.box}
            role={onPlaced ? 'group' : undefined}
            tabIndex={onPlaced ? -1 : undefined}
            aria-label={
              onPlaced ? t('items.reorder.view.answerName') : undefined
            }
            aria-invalid={marked ? 'true' : undefined}
            aria-describedby={
              marked
                ? messages.map((message) => message.id).join(' ')
                : mark
                  ? markId
                  : undefined
            }
          >
            <ol
              className={
                letters ? `${styles.line} ${styles.joined}` : styles.line
              }
              aria-label={t('items.reorder.view.answerName')}
              aria-describedby={placed.length === 0 ? emptyId : undefined}
            >
              {placed.map((slot, at) => (
                <Unit
                  key={slot}
                  text={units[slot]}
                  lang={lang}
                  tile={letters}
                  space={at > 0 && !letters}
                  disabled={disabled}
                  onPress={(event) => take(slot, byPointer(event))}
                  buttonRef={register('line', slot)}
                />
              ))}
            </ol>
            {placed.length === 0 ? (
              <p id={emptyId} className={styles.placeholder}>
                {t('items.reorder.view.answerEmpty')}
              </p>
            ) : null}
            {mark ? (
              <span className={styles.markSlot}>
                <MarkIcon mark={mark} />
              </span>
            ) : null}
          </div>
          {hint === undefined ? null : (
            <Translatable>
              <p className={styles.note}>
                <PlainText text={hint} lang={lang || undefined} />
              </p>
            </Translatable>
          )}
        </div>
        <UnitMessages messages={messages} />
        {mark ? (
          <MarkDescription
            id={markId}
            mark={mark}
            rightAnswer={rightAnswer}
            below
          />
        ) : null}
      </div>
      <ul
        className={styles.bank}
        aria-label={t(`items.reorder.view.bankName.${mode}`)}
      >
        {bank.map((slot) => (
          <Unit
            key={slot}
            text={units[slot]}
            lang={lang}
            tile={letters}
            disabled={disabled}
            onPress={(event) => place(slot, byPointer(event))}
            buttonRef={register('bank', slot)}
          />
        ))}
      </ul>
      <div className={styles.start}>
        <Button
          variant="quiet"
          disabled={placed.length === 0 || disabled}
          onClick={(event) => startAgain(byPointer(event))}
        >
          {t('items.reorder.view.startAgain')}
        </Button>
      </div>
    </>
  )

  return count > 1 ? (
    <div role="group" aria-labelledby={captionId} className={styles.exercise}>
      <p id={captionId} className={styles.caption}>
        {t('items.reorder.view.exercise', { number: format.format(number) })}
      </p>
      {body}
    </div>
  ) : (
    <div className={styles.exercise}>{body}</div>
  )
}

// The View of a reorder item (web-item-reorder R3, R5): per entry an answer line, the hint, the
// units to choose from as native buttons in the order received, and "Start again". A press on a
// bank unit appends it to the line, a press on a line unit takes it back. Without `onAnswer` the
// state is local and nothing is sent. With `onAnswer` the lines are `answer` (per entry the
// placed texts), a press reports the whole value, and the fitted value is also reported when the
// View mounts, when the entry count changes and when an entry's units change, only when `answer`
// does not already fit. One hidden polite status says each press; the instruction line is static.
// Controlled, `errors` marks entries (the box and a message) until their line changes, and
// `disabled` disables every button. A checked entry shows its result on its box while its line
// holds the checked order and it has no message (R6).
function ReorderView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<ReorderContent, Answer>) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const [status, setStatus] = useState('')
  const mode = modeOf(content)
  const entries = usableEntries(content)

  // The entries whose line changed since `errors` last changed (their marks are hidden), and
  // the lines they were compared with. Reset in the render that receives a new `errors` value
  // (its identity, not its content), never in an effect: the frame's focus effect reads the
  // marked boxes in the commit that applies the errors.
  const lines = fitted(answer, entries)
  const [record, setRecord] = useState<{
    errors: typeof errors
    lines: Answer | null
    changed: readonly number[]
  }>({ errors, lines: null, changed: [] })
  let seen = record
  if (errors !== record.errors || record.lines === null) {
    seen = { errors, lines, changed: [] }
  } else {
    const before = record.lines
    const moved = lines.flatMap((line, at) =>
      !sameList(before[at] ?? [], line) && !record.changed.includes(at)
        ? [at]
        : [],
    )
    if (moved.length > 0 || before.length !== lines.length) {
      seen = { errors, lines, changed: [...record.changed, ...moved] }
    }
  }
  if (seen !== record) setRecord(seen)

  const latest = useRef({ answer, onAnswer })
  useEffect(() => {
    latest.current = { answer, onAnswer }
  })
  // The last press and the `answer` it was made over: a press made before the report effect
  // has run is not in the `answer` that effect sees yet, so the effect fits the press and
  // never reports the old answer over it.
  const lastPress = useRef<{ over: unknown; value: Answer } | null>(null)
  const controlled = onAnswer !== undefined
  // The entry count and each entry's units, as one value the effect can compare.
  const received = JSON.stringify(entries.map((entry) => entry.units))
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const press = lastPress.current
    const current = press && press.over === rendered ? press.value : rendered
    if (report && !fitsAlready(current, entries)) {
      report(fitted(current, entries))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [received, controlled])

  if (entries.length === 0) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const messagesOf = (at: number) => {
    if (!controlled || seen.changed.includes(at)) return []
    const codes = errors?.[at]
    return (Array.isArray(codes) ? codes : []).map((code, order) => {
      let text: string
      if (code === 'REQUIRED') {
        text = t('items.reorder.unitErrors.REQUIRED')
      } else if (
        code === 'INVALID_FORMAT' ||
        code === 'INVALID_TYPE' ||
        !i18n.exists(`fieldErrors.${code}`)
      ) {
        text = t('items.reorder.unitErrors.invalid')
      } else {
        text = t(`fieldErrors.${code}`)
      }
      return { id: `${id}-m${at}-${order}`, text }
    })
  }

  const results = unitMarks(checked, answer, entries.length)
  // A stored `null` entry (another API client) has no order to mark.
  const resultOf = (at: number) =>
    messagesOf(at).length === 0 &&
    results[at] &&
    isOrder(listOf(checked?.answer)[at])
      ? results[at]
      : undefined

  return (
    <div className={styles.view}>
      <p className={styles.hint}>{t(`items.reorder.view.hint.${mode}`)}</p>
      <div className={styles.exercises}>
        {entries.map((entry, at) => (
          <Exercise
            key={at}
            number={at + 1}
            count={entries.length}
            mode={mode}
            units={entry.units}
            hint={entry.hint}
            lang={lang}
            announce={(text) => setStatus((before) => nextStatus(before, text))}
            answer={listOf(answer)[at]}
            disabled={controlled ? disabled : undefined}
            messages={messagesOf(at)}
            result={resultOf(at)}
            onPlaced={
              onAnswer &&
              ((texts) => {
                const value = fitted(answer, entries)
                value[at] = texts
                lastPress.current = { over: answer, value }
                onAnswer(value)
              })
            }
          />
        ))}
      </div>
      <LiveStatus message={status} />
    </div>
  )
}

// The rows of a reorder result (web-item-reorder R6): one per entry, its mark, "Exercise n",
// the sent order and, for a wrong entry, the right one. Nothing when the parts of the result
// do not line up with the entries.
function ReorderAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<ReorderContent, Answer>) {
  const { t, i18n } = useTranslation()
  const mode = modeOf(content)
  const count = usableEntries(content).length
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
  const format = new Intl.NumberFormat(i18n.language)
  return (
    <ResultRows label={t('items.reorder.result.perExercise')} layout="stacked">
      {marks.map((mark, at) => {
        const sent: unknown = answer[at]
        return (
          <ResultRow
            key={at}
            mark={mark}
            label={t('items.reorder.view.exercise', {
              number: format.format(at + 1),
            })}
            sent={
              isOrder(sent)
                ? withSlot(
                    t('items.reorder.result.yourAnswer', { answer: SLOT }),
                    orderOf(sent, mode, own),
                  )
                : undefined
            }
            rightAnswer={
              mark === 'correct' ? undefined : (
                <p>
                  {withSlot(
                    t('items.reorder.result.rightAnswer', { answer: SLOT }),
                    orderOf(acceptedAnswers[at], mode, own),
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

const REORDER = catalogueRowOf('reorder')

export const reorderEntry: ItemTypeEntry<
  ReorderPayload,
  ReorderContent,
  Answer
> = {
  code: REORDER.code,
  autoChecked: true,
  names: REORDER.names,
  icon: REORDER.icon,
  // No valid payload exists before two units are written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({ mode: 'words', entries: [{ units: [] }] }),
  outlineText,
  Editor: ReorderEditor,
  project,
  View: ReorderView,
  marksInView: true,
  AnswerResult: ReorderAnswerResult,
  check,
}
