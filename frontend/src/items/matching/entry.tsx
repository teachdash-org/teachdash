import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LiveStatus } from '../../ui/LiveStatus'
import { ResultRow, ResultRows } from '../../ui/ResultRows'
import { Translatable } from '../../ui/Translatable'
import { UnitMessages } from '../../ui/UnitMessages'
import { MarkDescription, MarkIcon } from '../../ui/UnitMark'
import { catalogueRowOf } from '../catalogue'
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
  Lang,
  MarkedViewProps,
} from '../registry'
import { isBlank } from '../isBlank'
import { firstLine } from '../text'
import { MatchingEditor, type MatchingPayload } from './Editor'
import { shuffledRights } from './shuffle'
import styles from './entry.module.css'

// The content of a matching item for a student: the left items in the stored order and the
// right items shuffled, with no sign of which belongs to which (web-item-matching R3-S5; the
// mirror of item-matching's student shape).
export type MatchingContent = { left: string[]; right: string[] }

type Pair = { left: string; right: string }

// The complete pairs of a payload, as the student gets them: a pair that is not an object, has
// a side that is not a text or a blank one, or repeats an earlier left or right is left out, so
// the View never holds two equal values on one side (D16). Total over `null` and unknown data.
function completePairs(payload: unknown): Pair[] {
  const pairs =
    typeof payload === 'object' && payload !== null
      ? (payload as { pairs?: unknown }).pairs
      : undefined
  if (!Array.isArray(pairs)) return []
  const lefts = new Set<string>()
  const rights = new Set<string>()
  const kept: Pair[] = []
  for (const pair of pairs) {
    if (typeof pair !== 'object' || pair === null) continue
    const { left, right } = pair as { left?: unknown; right?: unknown }
    if (typeof left !== 'string' || typeof right !== 'string') continue
    if (isBlank(left) || isBlank(right)) continue
    if (lefts.has(left) || rights.has(right)) continue
    lefts.add(left)
    rights.add(right)
    kept.push({ left, right })
  }
  return kept
}

// The extra right items the student is offered: texts that are not blank and repeat no kept
// right and no earlier extra. Total over `null` and unknown data.
function keptExtras(payload: unknown, rights: readonly string[]): string[] {
  const extras =
    typeof payload === 'object' && payload !== null
      ? (payload as { extraRights?: unknown }).extraRights
      : undefined
  if (!Array.isArray(extras)) return []
  const texts = extras.filter(
    (extra): extra is string =>
      typeof extra === 'string' && !isBlank(extra) && !rights.includes(extra),
  )
  return [...new Set(texts)]
}

// `{left, right}`: the lefts in the stored order and the rights with the extras, shuffled by
// the texts alone (the same texts give the same order), rotated by one position when every
// pair's right would stand at its own left index, so a student never gets the pairs in line,
// whatever stands after them (D8, R3-S5, R7-S10). With no complete pair both lists are empty,
// whatever extras there are.
function project(payload: MatchingPayload | null): MatchingContent {
  const kept = completePairs(payload)
  if (kept.length === 0) return { left: [], right: [] }
  const left = kept.map((pair) => pair.left)
  const stored = kept.map((pair) => pair.right)
  let right = shuffledRights(left, [...stored, ...keptExtras(payload, stored)])
  if (right.length > 1 && stored.every((value, at) => right[at] === value)) {
    right = [...right.slice(1), right[0]]
  }
  return { left, right }
}

// The row's text: the first pair that is an object as "left - right" (an ASCII hyphen), each
// side as its first non-blank line; the one non-blank side alone; empty for nothing. Never
// throws, never clamps (D14, R4-S3).
function outlineText(payload: MatchingPayload | null): string {
  const pairs =
    typeof payload === 'object' && payload !== null
      ? (payload as { pairs?: unknown }).pairs
      : undefined
  if (!Array.isArray(pairs)) return ''
  const first = pairs.find(
    (pair) => typeof pair === 'object' && pair !== null,
  ) as { left?: unknown; right?: unknown } | undefined
  if (!first) return ''
  const side = (value: unknown) =>
    typeof value === 'string' ? firstLine(value) : ''
  return [side(first.left), side(first.right)]
    .filter((text) => text !== '')
    .join(' - ')
}

// A pair made in the View: the index of the left item, the value of the right one and its
// number.
type Made = { left: number; right: string; number: number }
// The pick that waits for its match: a left item by its index, a right item by its value.
type Pending =
  { side: 'left'; index: number } | { side: 'right'; value: string }

const textsOf = (list: unknown): string[] =>
  Array.isArray(list)
    ? list.filter((item): item is string => typeof item === 'string')
    : []

// The lowest positive integer no pair uses.
function freeNumber(made: readonly Made[]): number {
  let number = 1
  while (made.some((pair) => pair.number === number)) number += 1
  return number
}

// The right text of each left item by left index, `null` for an unpaired one: the answer of a
// matching item (web-item-matching R5-S1).
type Answer = (string | null)[]

// The pairs an answer holds for the current content: a left item whose value is not a text
// of the right items, not a string, or repeated by an earlier left item is unpaired; extra
// values are ignored.
function pairsOf(
  answer: unknown,
  left: readonly string[],
  right: readonly string[],
): { left: number; right: string }[] {
  const given = Array.isArray(answer) ? answer : []
  const taken = new Set<string>()
  const pairs: { left: number; right: string }[] = []
  left.forEach((_, index) => {
    const value = given[index]
    if (typeof value !== 'string' || !right.includes(value)) return
    if (taken.has(value)) return
    taken.add(value)
    pairs.push({ left: index, right: value })
  })
  return pairs
}

const fittedOf = (
  pairs: readonly { left: number; right: string }[],
  count: number,
): Answer =>
  Array.from(
    { length: count },
    (_, index) => pairs.find((pair) => pair.left === index)?.right ?? null,
  )

// The answer is already the fitted array: one value per left item, a pair or `null`.
function fitsAlready(
  answer: unknown,
  left: readonly string[],
  right: readonly string[],
): boolean {
  return (
    Array.isArray(answer) &&
    answer.length === left.length &&
    pairsOf(answer, left, right).length ===
      answer.filter((value) => value !== null).length
  )
}

// The numbers of pairs that come from outside: dense in left order, the k-th paired left item
// is pair k.
const numbered = (pairs: readonly { left: number; right: string }[]): Made[] =>
  pairs.map((pair, at) => ({ ...pair, number: at + 1 }))

const signature = (made: readonly Made[]) =>
  JSON.stringify(made.map((pair) => [pair.left, pair.right]))

// The client check of the answer frame (web-item-matching R5-S3): every left item whose value
// is `null`, not a right text of the content, or a repeat of an earlier unit's text is
// `REQUIRED`; nothing when all are paired. Never throws, also for content with no left item.
function check(
  value: Answer,
  content: MatchingContent,
): Record<number, string[]> | undefined {
  const left = textsOf(content?.left)
  const right = textsOf(content?.right)
  const given = Array.isArray(value) ? value : []
  const found: Record<number, string[]> = {}
  const seen = new Set<string>()
  left.forEach((_, index) => {
    const item = given[index]
    if (typeof item !== 'string' || !right.includes(item) || seen.has(item)) {
      found[index] = ['REQUIRED']
      return
    }
    seen.add(item)
  })
  return Object.keys(found).length > 0 ? found : undefined
}

function Item({
  text,
  lang,
  number,
  pressed,
  disabled,
  messages = [],
  mark,
  markId,
  rightAnswer,
  onPress,
}: {
  text: string
  lang: Lang
  disabled?: boolean
  // The messages of a marked left item, drawn under its button inside its list entry.
  messages?: { id: string; text: string }[]
  // The result of a checked left item, with the id of its description and, under a wrong one,
  // the right answer.
  mark?: 'correct' | 'wrong'
  markId?: string
  rightAnswer?: ReactNode
  // The formatted pair number of a paired item.
  number?: string
  pressed: boolean
  onPress: () => void
}) {
  const { t } = useTranslation()
  const marked = messages.length > 0
  return (
    <li
      className={
        marked || rightAnswer !== undefined ? styles.marked : undefined
      }
    >
      <button
        type="button"
        className={mark ? `${styles.item} ${styles[mark]}` : styles.item}
        aria-pressed={number === undefined ? pressed : undefined}
        aria-invalid={marked ? 'true' : undefined}
        aria-describedby={
          marked
            ? messages.map((message) => message.id).join(' ')
            : mark
              ? markId
              : undefined
        }
        aria-label={
          number === undefined
            ? undefined
            : `${text}${t('items.matching.view.pairSuffix', { number })}`
        }
        disabled={disabled}
        onClick={onPress}
      >
        {number === undefined ? null : (
          <span className={styles.badge} aria-hidden="true">
            {number}
          </span>
        )}
        <span className={styles.label}>
          <PlainText text={text} lang={lang || undefined} />
        </span>
        {mark && (
          <span className={styles.markSlot}>
            <MarkIcon mark={mark} />
          </span>
        )}
      </button>
      <UnitMessages inset messages={messages} />
      {mark && markId && (
        <MarkDescription
          id={markId}
          mark={mark}
          rightAnswer={rightAnswer}
          below
        />
      )}
    </li>
  )
}

// The View of a matching item (web-item-matching R3, R5, R6): two lists of native buttons, select
// an item and then its match, a press on a paired item undoes its pair. Without `onAnswer` the
// state is local, by the left item's index and the right item's value, and nothing is sent. With
// `onAnswer` it is controlled by the answer frame (R5-S1): the pairs are derived from `answer`
// (the right text of each left item), a press reports the whole fitted array, and the fitted
// array is also reported when the View mounts and when the left count changes, only when
// `answer` does not already fit. The number of a pair is View state: a pair that comes from
// outside is numbered densely in left order, a pair made by a press takes the lowest free
// number; the View tells the echo of its own report from a change from outside by the pairs.
// A pick or a pair whose item is no longer in the content is dropped (the preview follows the
// typing). One hidden polite status announces the pick, the pair and the undo of presses only;
// the instruction line is static, so the lists never move. A checked left item shows its result
// while it holds the checked match and has no message.
function MatchingView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<MatchingContent, Answer>) {
  const { t, i18n } = useTranslation()
  const headingId = useId()
  const left = textsOf(content?.left)
  const right = textsOf(content?.right)
  const controlled = onAnswer !== undefined
  const [local, setLocal] = useState<readonly Made[]>([])
  // The numbers the View holds for the pairs it shows (`sig` names the pairs), and the numbers
  // of its own last report, kept until the answer echoes it back.
  const [numbering, setNumbering] = useState<{
    sig: string | null
    made: readonly Made[]
  }>({ sig: null, made: [] })
  const [echo, setEcho] = useState<{
    sig: string
    made: readonly Made[]
  } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  // The left items whose pair changed since `errors` last changed (their marks are hidden), and
  // the pairs they were compared with. Reset in the render that receives a new `errors` value
  // (its identity, not its content), never in an effect: the frame's focus effect reads the
  // marked items in the commit that applies the errors.
  const [record, setRecord] = useState<{
    errors: typeof errors
    pairs: Answer | null
    changed: readonly number[]
  }>({ errors, pairs: null, changed: [] })
  const [status, setStatus] = useState('')
  // The same message twice in a row would change nothing in the region and stay silent (a pick,
  // a deselect, the same pick): the repeat takes a trailing no-break space, which the region
  // reads as a change and a screen reader says the text again.
  const announce = (message: string) =>
    setStatus((before) => (before === message ? `${message}\u00a0` : message))

  // State derived from props is settled during the render, as React advises: what the content
  // no longer holds is dropped at once.
  let live: readonly Made[]
  if (controlled) {
    const derived = pairsOf(answer, left, right)
    const sig = signature(numbered(derived))
    if (echo !== null && echo.sig === sig) {
      live = echo.made
      if (numbering.sig !== sig) setNumbering(echo)
      setEcho(null)
    } else if (numbering.sig === sig) {
      live = numbering.made
    } else {
      live = numbered(derived)
      setNumbering({ sig, made: live })
      if (echo !== null) setEcho(null)
    }
  } else {
    live = local.filter(
      (pair) => pair.left < left.length && right.includes(pair.right),
    )
    if (live.length !== local.length) setLocal(live)
  }
  const waiting =
    pending === null
      ? null
      : pending.side === 'left'
        ? pending.index < left.length
          ? pending
          : null
        : right.includes(pending.value)
          ? pending
          : null
  if (waiting !== pending) setPending(waiting)
  const shown = fittedOf(live, left.length)
  let seen = record
  if (errors !== record.errors || record.pairs === null) {
    seen = { errors, pairs: shown, changed: [] }
  } else {
    const before = record.pairs
    const moved = shown.flatMap((value, at) =>
      (before[at] ?? null) !== value && !record.changed.includes(at)
        ? [at]
        : [],
    )
    if (moved.length > 0 || before.length !== shown.length) {
      seen = {
        errors,
        pairs: shown,
        changed: [...record.changed, ...moved],
      }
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
  useEffect(() => {
    const { answer: rendered, onAnswer: report } = latest.current
    const press = lastPress.current
    const current = press && press.over === rendered ? press.value : rendered
    if (report && !fitsAlready(current, left, right)) {
      report(fittedOf(pairsOf(current, left, right), left.length))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left.length, controlled])

  if (left.length === 0 && right.length === 0) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const messages: { id: string; text: string }[][] = left.map(() => [])
  if (controlled && errors) {
    left.forEach((_, at) => {
      if (seen.changed.includes(at)) return
      const codes = Array.isArray(errors[at]) ? errors[at] : []
      codes.forEach((code, order) => {
        let text: string
        if (code === 'REQUIRED') {
          text = t('items.matching.unitErrors.REQUIRED')
        } else if (
          code === 'INVALID_FORMAT' ||
          code === 'INVALID_TYPE' ||
          !i18n.exists(`fieldErrors.${code}`)
        ) {
          text = t('items.matching.unitErrors.invalid')
        } else {
          text = t(`fieldErrors.${code}`)
        }
        messages[at].push({ id: `${headingId}-m${at}-${order}`, text })
      })
    })
  }

  // The raw `answer`, so a mark is compared as the frame compares the answers.
  const units = unitMarks(checked, answer, left.length)
  const rightAnswer = (accepted: string | undefined) =>
    accepted === undefined
      ? undefined
      : withSlot(
          t('items.matching.result.rightAnswer', { answer: SLOT }),
          <Translatable>
            <PlainText text={accepted} lang={lang || undefined} />
          </Translatable>,
        )

  const format = new Intl.NumberFormat(i18n.language)
  const select = (pick: Pending, text: string) => {
    setPending(pick)
    announce(t('items.matching.view.selected', { text }))
  }
  // The pairs after a press: kept locally, or reported with the numbers kept for the echo.
  const commit = (next: readonly Made[]) => {
    if (!onAnswer) {
      setLocal(next)
      return
    }
    const reported = fittedOf(next, left.length)
    setEcho({ sig: signature(next), made: next })
    lastPress.current = { over: answer, value: reported }
    onAnswer(reported)
  }
  const undo = (pair: Made) => {
    commit(live.filter((other) => other !== pair))
    announce(
      t('items.matching.view.unpaired', { number: format.format(pair.number) }),
    )
  }
  const join = (leftIndex: number, rightValue: string) => {
    const number = freeNumber(live)
    commit(
      [...live, { left: leftIndex, right: rightValue, number }].sort(
        (a, b) => a.left - b.left,
      ),
    )
    setPending(null)
    const paired = t('items.matching.view.paired', {
      number: format.format(number),
      left: left[leftIndex],
      right: rightValue,
    })
    announce(
      live.length + 1 === left.length
        ? `${paired} ${t('items.matching.view.allPaired')}`
        : paired,
    )
  }

  const pressLeft = (index: number) => {
    const own = live.find((pair) => pair.left === index)
    if (own) return undo(own)
    if (waiting?.side === 'right') return join(index, waiting.value)
    if (waiting?.side === 'left' && waiting.index === index) {
      return setPending(null)
    }
    select({ side: 'left', index }, left[index])
  }
  const pressRight = (value: string) => {
    const own = live.find((pair) => pair.right === value)
    if (own) return undo(own)
    if (waiting?.side === 'left') return join(waiting.index, value)
    if (waiting?.side === 'right' && waiting.value === value) {
      return setPending(null)
    }
    select({ side: 'right', value }, value)
  }

  return (
    <div className={styles.view}>
      <p className={styles.hint}>{t('items.matching.view.hint')}</p>
      <div className={styles.lists}>
        <div className={styles.list}>
          <h4 id={`${headingId}-left`} className={styles.heading}>
            {t('items.matching.view.itemsHeading')}
          </h4>
          <ul className={styles.items} aria-labelledby={`${headingId}-left`}>
            {left.map((text, index) => {
              const own = live.find((pair) => pair.left === index)
              const unit = messages[index].length > 0 ? undefined : units[index]
              return (
                <Item
                  key={index}
                  text={text}
                  lang={lang}
                  number={own ? format.format(own.number) : undefined}
                  pressed={waiting?.side === 'left' && waiting.index === index}
                  disabled={controlled ? disabled : undefined}
                  messages={messages[index]}
                  mark={unit?.mark}
                  markId={`${headingId}-mark-${index}`}
                  rightAnswer={
                    unit?.mark === 'wrong'
                      ? rightAnswer(unit.accepted[0])
                      : undefined
                  }
                  onPress={() => pressLeft(index)}
                />
              )
            })}
          </ul>
        </div>
        <div className={styles.list}>
          <h4 id={`${headingId}-right`} className={styles.heading}>
            {t('items.matching.view.matchesHeading')}
          </h4>
          <ul className={styles.items} aria-labelledby={`${headingId}-right`}>
            {right.map((text, index) => {
              const own = live.find((pair) => pair.right === text)
              return (
                <Item
                  key={`${index}-${text}`}
                  text={text}
                  lang={lang}
                  number={own ? format.format(own.number) : undefined}
                  pressed={waiting?.side === 'right' && waiting.value === text}
                  disabled={controlled ? disabled : undefined}
                  onPress={() => pressRight(text)}
                />
              )
            })}
          </ul>
        </div>
      </div>
      <LiveStatus message={status} />
    </div>
  )
}

// The per-pair result of a matching answer (web-item-matching R6-S1 to R6-S4, R6-S8): a row for
// each left item of the current content whatever the result is. The marks and the right
// answers come from the snapshot at the send, the left text from the current content. Marks,
// right answers or an answer that do not line up with the content render nothing, so the page
// shows the item result alone; an answer element that is not a string is "Not paired".
function MatchingAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<MatchingContent, Answer>) {
  const { t } = useTranslation()
  const left = textsOf(content?.left)
  if (
    !isMarkList(marks, left.length) ||
    !isAcceptedList(acceptedAnswers, left.length) ||
    !Array.isArray(answer) ||
    answer.length !== left.length
  ) {
    return null
  }
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute.
  const own = lang === '' ? undefined : lang
  return (
    <ResultRows label={t('items.matching.result.perPair')} layout="stacked">
      {marks.map((mark, at) => {
        const sent = answer[at]
        const accepted = acceptedAnswers[at][0]
        return (
          <ResultRow
            key={at}
            mark={mark}
            label={
              <Translatable>
                <PlainText text={left[at]} lang={own} />
              </Translatable>
            }
            sent={
              typeof sent === 'string'
                ? withSlot(
                    t('items.matching.result.yourMatch', { match: SLOT }),
                    <Translatable>
                      <PlainText text={sent} lang={own} />
                    </Translatable>,
                  )
                : t('items.matching.result.notPaired')
            }
            rightAnswer={
              mark === 'correct' || accepted === undefined ? undefined : (
                <p>
                  {withSlot(
                    t('items.matching.result.rightAnswer', { answer: SLOT }),
                    <Translatable>
                      <PlainText text={accepted} lang={own} />
                    </Translatable>,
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

const MATCHING = catalogueRowOf('matching')

export const matchingEntry: ItemTypeEntry<
  MatchingPayload,
  MatchingContent,
  Answer
> = {
  code: MATCHING.code,
  autoChecked: true,
  names: MATCHING.names,
  icon: MATCHING.icon,
  // No valid payload exists before two pairs are written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({
    pairs: [
      { left: '', right: '' },
      { left: '', right: '' },
    ],
  }),
  outlineText,
  Editor: MatchingEditor,
  project,
  View: MatchingView,
  marksInView: true,
  AnswerResult: MatchingAnswerResult,
  check,
}
