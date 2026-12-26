import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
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
import { nextStatus } from '../reorder/status'
import type {
  AnswerResultProps,
  ItemTypeEntry,
  Lang,
  MarkedViewProps,
} from '../registry'
import { isAcceptedList, isMarkList, SLOT, withSlot } from '../resultUnits'
import {
  check,
  fit,
  placedWords,
  usable,
  wordMarks,
  type WordMark,
} from './answer'
import { SortEditor, type SortPayload } from './Editor'
import styles from './entry.module.css'

// The content of a sort item for a student: the column titles in the stored order and all the
// words in one shuffled list, with no sign of which belongs to which (web-item-sort R1-S2).
export type SortContent = { titles: string[]; words: string[] }

const objectOf = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null

// `{titles, words}`: a title that is not a text reads "" (a `null` column too), so every stored
// column keeps its place; the words of all columns taken column by column, those that are not a
// non-blank text left out and a repeated one kept once; the words shuffled by the sorted words
// alone, rotated by one place when the shuffle equals the stored order, so a student never gets
// the stored arrangement (D11, R1-S2). Not the backend's generator. Total over `null` and
// unknown data.
function project(payload: SortPayload | null): SortContent {
  const columns = objectOf(payload)?.columns
  if (!Array.isArray(columns)) return { titles: [], words: [] }
  const titles: string[] = []
  const stored: string[] = []
  const seen = new Set<string>()
  for (const column of columns) {
    const fields = objectOf(column)
    titles.push(typeof fields?.title === 'string' ? fields.title : '')
    const words = fields?.words
    if (!Array.isArray(words)) continue
    for (const word of words) {
      if (typeof word !== 'string' || isBlank(word) || seen.has(word)) continue
      seen.add(word)
      stored.push(word)
    }
  }
  let words = shuffledRights([], stored)
  if (words.length > 1 && words.every((word, at) => word === stored[at])) {
    words = [...words.slice(1), words[0]]
  }
  return { titles, words }
}

// The row's text: the titles that are not blank, joined by " / " as stored. Empty for no usable
// title, `null` and unknown data. Never throws, never clamps (R1-S3).
function outlineText(payload: SortPayload | null): string {
  const columns = objectOf(payload)?.columns
  if (!Array.isArray(columns)) return ''
  return columns
    .map((column) => objectOf(column)?.title)
    .filter((title): title is string => typeof title === 'string')
    .filter((title) => !isBlank(title))
    .join(' / ')
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((word, at) => word === b[at])

// The index of the column removed when `now` is `before` without one title.
// The limit: the View has no column identity. When the removed column's title equals the next
// one's (two blank titles, for example), the first differing index is later than the removed one,
// so the words of the wrong column return to the bank.
function removedColumn(
  before: readonly string[],
  now: readonly string[],
): number {
  const at = now.findIndex((title, index) => title !== before[index])
  return at === -1 ? before.length - 1 : at
}

// A word placed: its slot (an index into the received words, so equal texts stay apart) and the
// index of its column. The list is in the order of the placing.
type Placement = { slot: number; column: number }

// Where focus goes after a press: a word of the bank or a placed word, by its slot, and whether
// a pointer made the press (then the focus call carries `preventScroll`, so a tap does not
// make the page jump).
type Target = { part: 'bank' | 'placed'; slot: number; pointer: boolean }

function Word({
  text,
  lang,
  pressed,
  disabled,
  describedBy,
  mark,
  onPress,
  buttonRef,
}: {
  text: string
  lang: Lang
  // The `aria-pressed` of a bank word; a placed word has none.
  pressed?: boolean
  disabled: boolean
  // The id of the message of a word with an error; without it the word has none.
  describedBy?: string
  // The result of a placed word that still stands where it was checked (web-item-sort R6).
  mark?: WordMark
  onPress: (event: MouseEvent<HTMLButtonElement>) => void
  buttonRef: Ref<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  const markId = useId()
  const right = mark?.right
  return (
    // a word with a right answer is a column: its button and, under it, the line
    <li className={right === undefined ? undefined : styles.withLine}>
      <button
        ref={buttonRef}
        type="button"
        className={mark ? `${styles.word} ${styles[mark.mark]}` : styles.word}
        aria-pressed={pressed}
        aria-invalid={describedBy ? 'true' : undefined}
        aria-describedby={mark ? markId : describedBy}
        disabled={disabled}
        onClick={onPress}
      >
        <PlainText text={text} lang={lang || undefined} />
        {mark && (
          <span className={styles.markSlot}>
            <MarkIcon mark={mark.mark} />
          </span>
        )}
      </button>
      {mark && (
        <MarkDescription
          id={markId}
          mark={mark.mark}
          rightAnswer={
            right === undefined
              ? undefined
              : withSlot(
                  t('items.sort.result.rightAnswer', { answer: SLOT }),
                  <Translatable>
                    <PlainText text={right} lang={lang || undefined} />
                  </Translatable>,
                )
          }
          below
        />
      )}
    </li>
  )
}

function Column({
  number,
  title,
  lang,
  words,
  slots,
  picked,
  disabled,
  codes,
  markOf,
  onPut,
  onTake,
  register,
}: {
  number: number
  title: string
  lang: Lang
  words: readonly string[]
  slots: readonly number[]
  picked: boolean
  disabled: boolean
  // The backend's error codes at this column; any marks it.
  codes: readonly string[]
  markOf: (slot: number) => WordMark | undefined
  onPut: (event: MouseEvent<HTMLButtonElement>) => void
  onTake: (slot: number, event: MouseEvent<HTMLButtonElement>) => void
  register: (
    part: Target['part'],
    slot: number,
  ) => (node: HTMLButtonElement | null) => void
}) {
  const { t, i18n } = useTranslation()
  const headingId = useId()
  const countId = useId()
  const messageId = useId()
  const messages = codes.map((code, order) => ({
    id: `${messageId}-${order}`,
    text:
      code === 'INVALID_FORMAT' ||
      code === 'INVALID_TYPE' ||
      !i18n.exists(`fieldErrors.${code}`)
        ? t('items.sort.unitErrors.invalid')
        : t(`fieldErrors.${code}`),
  }))
  const marked = messages.length > 0
  const shown = isBlank(title)
    ? t('items.sort.view.untitled', {
        number: new Intl.NumberFormat(i18n.language).format(number),
      })
    : title
  const heading = (
    <h4 id={headingId} className={styles.title}>
      <PlainText text={shown} lang={lang || undefined} />
    </h4>
  )
  return (
    <div className={styles.cell}>
      <div
        role="group"
        className={styles.column}
        aria-labelledby={`${headingId} ${countId}`}
        // focusable by script only, so the answer frame can move focus to a marked column
        tabIndex={marked ? -1 : undefined}
        aria-invalid={marked ? 'true' : undefined}
        aria-describedby={
          marked ? messages.map((message) => message.id).join(' ') : undefined
        }
      >
        <div className={styles.head}>
          {isBlank(title) ? heading : <Translatable>{heading}</Translatable>}
          <p id={countId} className={styles.count}>
            {t('items.sort.view.count', { count: slots.length })}
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={disabled || !picked}
          ariaLabel={t('items.sort.view.targetFor', { title: shown })}
          onClick={onPut}
        >
          {t('items.sort.view.target')}
        </Button>
        <div className={styles.body}>
          {slots.length === 0 ? null : (
            <ul className={`${styles.words} ${styles.columnWords}`}>
              {slots.map((slot) => (
                <Word
                  key={slot}
                  text={words[slot]}
                  lang={lang}
                  disabled={disabled}
                  // none under the column's message
                  mark={marked ? undefined : markOf(slot)}
                  onPress={(event) => onTake(slot, event)}
                  buttonRef={register('placed', slot)}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
      <UnitMessages messages={messages} />
    </div>
  )
}

// The View of a sort item (web-item-sort R3): the words in one bank as native buttons, the
// columns as named groups with a count and "Put here", and "Start again". A press on a bank word
// picks it (a second press cancels, another word moves the pick), "Put here" puts it in the
// column, a press on a placed word takes it back. A word is known by its slot in the received
// list and a column by its index. Without `onAnswer` the placements are the View's own state and
// nothing is sent. With `onAnswer` it is controlled by the answer frame (R5): the columns show
// the words of `answer`, found by their text, and a change reports one list of words per column.
// One hidden polite status says each action; the instruction line is static. Focus goes to a
// named control after every action, by a layout effect from a target computed at the press.
// A placed word of a checked answer shows its result itself while it stands in the column it was
// checked in (R6).
function SortView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
  checked,
}: MarkedViewProps<SortContent, string[][]>) {
  const { t, i18n } = useTranslation()
  const shown = usable(content)
  const titles = shown?.titles ?? []
  const words = shown?.words ?? []
  const [seen, setSeen] = useState(words)
  const [seenTitles, setSeenTitles] = useState(titles)
  const [seenColumns, setSeenColumns] = useState(titles.length)
  const [picked, setPicked] = useState<number | null>(null)
  const [placements, setPlacements] = useState<readonly Placement[]>([])
  const [status, setStatus] = useState('')
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  const target = useRef<Target | null>(null)
  const bankMessageId = useId()
  // The `answer` without the list of a removed column, until the parent holds another one.
  const [removal, setRemoval] = useState<{
    over: unknown
    value: unknown[]
  } | null>(null)
  // The words placed and the columns changed since `errors` last changed: their marks are
  // hidden. Reset in the render that receives a new `errors` value (its identity), not in an
  // effect: the frame's focus effect reads the marks in the commit that applies the errors.
  const [seenErrors, setSeenErrors] = useState(errors)
  const [placedSince, setPlacedSince] = useState<readonly number[]>([])
  const [changedColumns, setChangedColumns] = useState<readonly number[]>([])
  if (errors !== seenErrors) {
    setSeenErrors(errors)
    setPlacedSince([])
    setChangedColumns([])
  }
  const controlled = onAnswer !== undefined
  const current: unknown =
    removal !== null && removal.over === answer ? removal.value : answer

  // State derived from props is settled during the render, as React advises: a changed list of
  // received words no longer names the same word by a slot, so the pick and the placements go; a
  // placement into a column the content no longer holds is dropped (a title edit or an added
  // column keeps the others).
  const unchanged = sameList(seen, words)
  if (!unchanged) {
    setSeen(words)
    setPicked(null)
    setPlacements([])
  }
  // The titles shrinking by one with the words unchanged is the removal of one column: the first
  // index whose title differs from the old ones (the last when none does). Its placements go and
  // the later columns' move down with their column. Any other change of the titles keeps the
  // placements by the index of the column.
  const removed =
    unchanged && titles.length === seenTitles.length - 1
      ? removedColumn(seenTitles, titles)
      : null
  if (!sameList(seenTitles, titles)) setSeenTitles(titles)
  const recounted = seenColumns !== titles.length
  if (recounted) {
    setSeenColumns(titles.length)
    // controlled only: the local state keeps the pick when a column is added
    if (controlled) setPicked(null)
  }
  if (removed !== null && controlled && Array.isArray(current)) {
    setRemoval({
      over: answer,
      value: current.filter((_, column) => column !== removed),
    })
  }
  let own = unchanged ? placements : []
  if (removed !== null) {
    own = own
      .filter((placement) => placement.column !== removed)
      .map((placement) =>
        placement.column > removed
          ? { ...placement, column: placement.column - 1 }
          : placement,
      )
    setPlacements(own)
  }
  const kept = own.filter((placement) => placement.column < titles.length)
  if (unchanged && kept.length !== own.length) setPlacements(kept)
  const live: readonly Placement[] = controlled
    ? fit(current, titles.length, words).flatMap((list, column) =>
        list.map((word) => ({ slot: words.indexOf(word), column })),
      )
    : kept
  const pick = unchanged && !(controlled && recounted) ? picked : null

  const latest = useRef({
    answer,
    current,
    onAnswer,
    words,
    columns: titles.length,
  })
  useEffect(() => {
    latest.current = {
      answer,
      current,
      onAnswer,
      words,
      columns: titles.length,
    }
  })
  // The last press and the value it was made over: a press made before the report effect has
  // run is not in the value that effect sees yet, so the effect fits the press and never
  // reports the old answer over it.
  const lastPress = useRef<{ over: unknown; value: string[][] } | null>(null)
  const wordsKey = JSON.stringify(words)
  // Reports the fitted value when the View mounts and when the columns or the received words
  // change, only when the parent's answer does not already fit, so a word that no longer exists
  // is never sent.
  useEffect(() => {
    const now = latest.current
    if (!now.onAnswer) return
    const press = lastPress.current
    const pressed = press !== null && press.over === now.current
    const fitted = fit(
      pressed ? press.value : now.current,
      now.columns,
      now.words,
    )
    const held: unknown = pressed ? press.value : now.answer
    const fits =
      Array.isArray(held) &&
      held.length === fitted.length &&
      fitted.every((list, column) => {
        const other: unknown = held[column]
        return Array.isArray(other) && sameList(list, other as string[])
      })
    if (!fits) now.onAnswer(fitted)
  }, [wordsKey, titles.length, controlled])

  // Focus goes to the control the press computed, once the DOM holds it; a control the content
  // no longer holds falls back to the first one that is left, never to `<body>`.
  useLayoutEffect(() => {
    const goal = target.current
    if (goal === null) return
    target.current = null
    const node =
      nodes.current.get(`${goal.part}-${goal.slot}`) ??
      nodes.current.values().next().value
    node?.focus(goal.pointer ? { preventScroll: true } : undefined)
  })

  if (shown === null) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  const format = new Intl.NumberFormat(i18n.language)
  const placedSlots = live.map((placement) => placement.slot)
  const bank = words
    .map((_, slot) => slot)
    .filter((s) => !placedSlots.includes(s))
  const slotsOf = (column: number) =>
    live
      .filter((placement) => placement.column === column)
      .map((placement) => placement.slot)
  const titleOf = (column: number) =>
    isBlank(titles[column])
      ? t('items.sort.view.untitled', { number: format.format(column + 1) })
      : titles[column]
  const countOf = (count: number) => t('items.sort.view.count', { count })
  const announce = (message: string) =>
    setStatus((before) => nextStatus(before, message))
  const register =
    (part: Target['part'], slot: number) =>
    (node: HTMLButtonElement | null) => {
      const key = `${part}-${slot}`
      if (node) nodes.current.set(key, node)
      else nodes.current.delete(key)
    }
  // A click with a detail above 0 comes from a pointer; a key press gives 0.
  const byPointer = (event: MouseEvent<HTMLButtonElement>) => event.detail > 0
  const locked = controlled && disabled === true
  // `errors` holds two kinds of index (design.md decision 6): `REQUIRED`, from the check, is at
  // a word's slot; every other code, from the backend, is at a column.
  const wordMarked = (slot: number) =>
    controlled &&
    !placedSince.includes(slot) &&
    errors?.[slot]?.includes('REQUIRED') === true
  const columnCodes = (column: number) =>
    controlled && !changedColumns.includes(column)
      ? (errors?.[column] ?? []).filter((code) => code !== 'REQUIRED')
      : []
  const listsOf = (placed: readonly Placement[]) =>
    titles.map((_, column) =>
      placed
        .filter((placement) => placement.column === column)
        .map((placement) => words[placement.slot]),
    )
  // The placements after a press: kept, and under `onAnswer` reported as words.
  const commit = (next: readonly Placement[]) => {
    const before = listsOf(live)
    const lists = listsOf(next)
    setChangedColumns((columns) => [
      ...columns,
      ...lists.flatMap((list, column) =>
        sameList(list, before[column]) ? [] : [column],
      ),
    ])
    setPlacedSince((slots) => [
      ...slots,
      ...next
        .map((placement) => placement.slot)
        .filter((slot) => !placedSlots.includes(slot)),
    ])
    setPlacements(next)
    if (!onAnswer) return
    lastPress.current = { over: current, value: lists }
    onAnswer(lists)
  }

  const choose = (slot: number) => {
    if (pick === slot) {
      setPicked(null)
      announce(t('items.sort.view.live.unselected', { word: words[slot] }))
      return
    }
    setPicked(slot)
    announce(t('items.sort.view.live.selected', { word: words[slot] }))
  }
  const put = (column: number, event: MouseEvent<HTMLButtonElement>) => {
    if (pick === null) return
    const at = bank.indexOf(pick)
    const next = bank[at + 1] ?? bank[at - 1]
    target.current =
      next === undefined
        ? { part: 'placed', slot: pick, pointer: byPointer(event) }
        : { part: 'bank', slot: next, pointer: byPointer(event) }
    commit([...live, { slot: pick, column }])
    setPicked(null)
    const text = t('items.sort.view.live.placed', {
      word: words[pick],
      title: titleOf(column),
      count: countOf(slotsOf(column).length + 1),
    })
    announce(
      bank.length === 1
        ? `${text} ${t('items.sort.view.live.allPlaced')}`
        : text,
    )
  }
  const take = (
    column: number,
    slot: number,
    event: MouseEvent<HTMLButtonElement>,
  ) => {
    const inColumn = slotsOf(column)
    const at = inColumn.indexOf(slot)
    const near = inColumn[at + 1] ?? inColumn[at - 1]
    target.current = {
      part: near === undefined ? 'bank' : 'placed',
      slot: near === undefined ? slot : near,
      pointer: byPointer(event),
    }
    commit(live.filter((placement) => placement.slot !== slot))
    announce(
      t('items.sort.view.live.taken', {
        word: words[slot],
        title: titleOf(column),
        count: countOf(inColumn.length - 1),
      }),
    )
  }
  const startAgain = (event: MouseEvent<HTMLButtonElement>) => {
    target.current = { part: 'bank', slot: 0, pointer: byPointer(event) }
    commit([])
    setPicked(null)
    announce(t('items.sort.view.live.reset', { count: words.length }))
  }

  const bankMarked = bank.some(wordMarked)
  const results = wordMarks(checked, titles.length)
  const markOf = (column: number) => (slot: number) => {
    const found = results.get(words[slot])
    return found?.column === column ? found : undefined
  }

  return (
    <div className={styles.view}>
      <p className={styles.hint}>{t('items.sort.view.hint')}</p>
      <div className={styles.bank}>
        <p className={styles.caption}>{t('items.sort.view.bankName')}</p>
        {bank.length === 0 ? (
          <p className={styles.bankEmpty}>{t('items.sort.view.bankEmpty')}</p>
        ) : (
          // one box, so the message stands `--space-adjacent` under the words
          <div>
            <ul
              className={`${styles.words} ${styles.bankWords}`}
              aria-label={t('items.sort.view.bankName')}
            >
              {bank.map((slot) => (
                <Word
                  key={slot}
                  text={words[slot]}
                  lang={lang}
                  pressed={pick === slot}
                  disabled={locked}
                  describedBy={wordMarked(slot) ? bankMessageId : undefined}
                  onPress={() => choose(slot)}
                  buttonRef={register('bank', slot)}
                />
              ))}
            </ul>
            <UnitMessages
              messages={
                bankMarked
                  ? [
                      {
                        id: bankMessageId,
                        text: t('items.sort.unitErrors.REQUIRED'),
                      },
                    ]
                  : []
              }
            />
          </div>
        )}
      </div>
      <div className={styles.columns}>
        {titles.map((title, column) => (
          <Column
            key={column}
            number={column + 1}
            title={title}
            lang={lang}
            words={words}
            slots={slotsOf(column)}
            picked={pick !== null}
            disabled={locked}
            codes={columnCodes(column)}
            markOf={markOf(column)}
            onPut={(event) => put(column, event)}
            onTake={(slot, event) => take(column, slot, event)}
            register={register}
          />
        ))}
      </div>
      <div className={styles.start}>
        <Button
          variant="quiet"
          disabled={locked || live.length === 0}
          onClick={startAgain}
        >
          {t('items.sort.view.startAgain')}
        </Button>
      </div>
      <LiveStatus message={status} />
    </div>
  )
}

// The per-word result of a sort answer (web-item-sort R6): a row for each placed word, in the
// answer's order, with its column and, for a wrong word, the right one. An unplaced word has no
// row. Marks, right answers or an answer that do not line up, and an answer with no placed word,
// render nothing, so the page shows the item result alone.
function SortAnswerResult({
  content,
  answer,
  marks,
  acceptedAnswers,
  lang,
}: AnswerResultProps<SortContent, string[][]>) {
  const { t, i18n } = useTranslation()
  const titles = usable(content)?.titles ?? []
  const placed = placedWords(answer, titles.length)
  if (
    placed === null ||
    placed.length === 0 ||
    !isMarkList(marks, placed.length) ||
    !isAcceptedList(acceptedAnswers, placed.length)
  ) {
    return null
  }
  // An empty `lang` means "no content language" (the results page when the course read
  // failed): no `lang` attribute.
  const own = lang === '' ? undefined : lang
  return (
    <ResultRows label={t('items.sort.result.perWord')} layout="line">
      {placed.map(({ word, column }, at) => {
        const title = titles[column]
        const accepted = acceptedAnswers[at][0]
        return (
          <ResultRow
            key={at}
            mark={marks[at]}
            label={
              <Translatable>
                <PlainText text={word} lang={own} />
              </Translatable>
            }
            sent={withSlot(
              t('items.sort.result.yourColumn', { title: SLOT }),
              isBlank(title) ? (
                t('items.sort.view.untitled', {
                  number: new Intl.NumberFormat(i18n.language).format(
                    column + 1,
                  ),
                })
              ) : (
                <Translatable>
                  <PlainText text={title} lang={own} />
                </Translatable>
              ),
            )}
            rightAnswer={
              marks[at] === 'correct' || accepted === undefined ? undefined : (
                <p>
                  {withSlot(
                    t('items.sort.result.rightAnswer', { answer: SLOT }),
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

const SORT = catalogueRowOf('sort')

export const sortEntry: ItemTypeEntry<SortPayload, SortContent, string[][]> = {
  code: SORT.code,
  autoChecked: true,
  names: SORT.names,
  icon: SORT.icon,
  // No valid payload exists before two columns have words: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({
    columns: [
      { title: '', words: [] },
      { title: '', words: [] },
    ],
  }),
  outlineText,
  Editor: SortEditor,
  project,
  View: SortView,
  marksInView: true,
  check,
  AnswerResult: SortAnswerResult,
}
