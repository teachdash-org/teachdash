import {
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { jsonEqual } from '../../pages/useItemDraft'
import { Button } from '../../ui/Button'
import { FieldErrors } from '../../ui/FieldErrors'
import { IconButton } from '../../ui/IconButton'
import { TextInput } from '../../ui/TextInput'
import type { EditorProps } from '../registry'
import { isBlank } from '../isBlank'
import {
  MAX_EXTRA_RIGHTS,
  MAX_LEFT_LENGTH,
  MAX_PAIRS,
  MAX_RIGHT_LENGTH,
  MIN_PAIRS,
} from './limits'
import {
  matchingErrors,
  matchingMessages,
  type ExtraRow,
  type Message,
  type Row,
} from './messages'
import styles from './Editor.module.css'

export type MatchingPayload = { pairs: unknown; extraRights?: unknown }

type Part = 'left' | 'up' | 'down' | 'extra'

// The ids of the rows: a counter, never sent and never in the DOM as data. Module-level, so a
// resync during the render can make new ones.
let lastId = 0
const newId = () => (lastId += 1)

type Pair = { left: string; right: string }

// The pairs of a payload; a non-array gives none, a non-object pair or a non-string side an
// empty text.
function pairsFrom(payload: MatchingPayload | null | undefined): Pair[] {
  const pairs = payload?.pairs
  if (!Array.isArray(pairs)) return []
  return pairs.map((pair) => {
    const { left, right } = (
      typeof pair === 'object' && pair !== null ? pair : {}
    ) as { left?: unknown; right?: unknown }
    return {
      left: typeof left === 'string' ? left : '',
      right: typeof right === 'string' ? right : '',
    }
  })
}

// The rows of some pairs; a position that `before` already has keeps its id, so a payload that
// only changes texts leaves the inputs mounted and the focus where it is (R1-S9).
const withIds = (pairs: Pair[], before: readonly Row[] = []): Row[] =>
  pairs.map((pair, at) => ({ id: before[at]?.id ?? newId(), ...pair }))

const pairsOf = (rows: readonly Row[]): Pair[] =>
  rows.map(({ left, right }) => ({ left, right }))

// The extra right items of a payload, read as the pairs are: a non-array gives none, a
// non-string element an empty text.
function extrasFrom(payload: MatchingPayload | null | undefined): string[] {
  const extras = payload?.extraRights
  if (!Array.isArray(extras)) return []
  return extras.map((extra) => (typeof extra === 'string' ? extra : ''))
}

const extrasWithIds = (
  texts: string[],
  before: readonly ExtraRow[] = [],
): ExtraRow[] =>
  texts.map((text, at) => ({ id: before[at]?.id ?? newId(), text }))

const textsOfExtras = (extras: readonly ExtraRow[]) =>
  extras.map((extra) => extra.text)

// Whether the payload holds `extraRights: []`.
const hasEmptyExtras = (payload: MatchingPayload | null | undefined) =>
  Array.isArray(payload?.extraRights) && payload.extraRights.length === 0

// The matching Editor: a list of 2 to 25 rows of a left and a right text with "Up", "Down" and
// "Remove pair", and "Add pair" under it (web-item-matching R1), then a group of up to 10 extra
// right items with their own "Remove" and "Add" (R7). It holds the rows and the extra
// right items itself, each with a local id, and emits the payload on each change, never on
// mount; both are re-derived from the payload only when the payload no longer matches them
// (Discard, "Load saved version"), so the caret and the focus stay (R1-S9). An empty list of
// extras is left out of the payload, unless the last payload from outside held `[]`, so that
// an edit and its undo are not dirty. The registered check validates the
// payload Save would send; the messages are built once, when the errors arrive, from the
// snapshot of the Save press and kept by row id (R2).
export function MatchingEditor({
  payload,
  onChange,
  errors,
  lang,
  registerCheck,
}: EditorProps<MatchingPayload>) {
  const { t, i18n } = useTranslation()
  const hintId = useId()
  const listId = useId()
  const extraHintId = useId()
  const extraListId = useId()
  const [rows, setRows] = useState(() => withIds(pairsFrom(payload)))
  // Resync during the render, as React advises for state derived from a prop: the rows are
  // compared with the payload as they would read it, so a stored payload of another shape
  // (a null pair) settles on its own rows and does not loop.
  const derived = pairsFrom(payload)
  if (!jsonEqual(derived, pairsOf(rows))) setRows(withIds(derived, rows))
  const [extras, setExtras] = useState(() => extrasWithIds(extrasFrom(payload)))
  const derivedExtras = extrasFrom(payload)
  if (!jsonEqual(derivedExtras, textsOfExtras(extras))) {
    setExtras(extrasWithIds(derivedExtras, extras))
  }
  // Read again from each payload that is not the Editor's own emission, a list reload that
  // changes no row included; such a payload also ends the record of the last emission, so a
  // later one equal to it is read too.
  const [keepEmpty, setKeepEmpty] = useState(() => hasEmptyExtras(payload))
  const [seen, setSeen] = useState(payload)
  const [sent, setSent] = useState<MatchingPayload>()
  if (payload !== seen) {
    setSeen(payload)
    if (!jsonEqual(payload, sent)) {
      setKeepEmpty(hasEmptyExtras(payload))
      setSent(undefined)
    }
  }

  const latest = useRef({ rows, extras })
  const snapshot = useRef<typeof latest.current | undefined>(undefined)
  useEffect(() => {
    latest.current = { rows, extras }
  })
  useEffect(() => {
    registerCheck(() => {
      snapshot.current = latest.current
      return matchingErrors(latest.current.rows, latest.current.extras)
    })
    return () => registerCheck(null)
  }, [registerCheck])

  const addExtraButton = useRef<HTMLButtonElement>(null)
  // The controls of the rows and the extras by part and id, and the one that takes the focus
  // after the next render (Add, Remove, Up, Down).
  const controls = useRef(new Map<string, HTMLElement>())
  const focusNext = useRef<{ id: number; part: Part } | null>(null)
  useEffect(() => {
    const target = focusNext.current
    if (target === null) return
    focusNext.current = null
    controls.current.get(`${target.part}:${target.id}`)?.focus()
  })
  // Add focuses its new row in the commit that renders it: a passive effect can run after a
  // later flush has moved the page on (the Remove and Move focus stays passive, a closing
  // dialog hands focus back first).
  const focusAdded = useRef<{ id: number; part: Part } | null>(null)
  useLayoutEffect(() => {
    const target = focusAdded.current
    if (target === null) return
    focusAdded.current = null
    controls.current.get(`${target.part}:${target.id}`)?.focus()
  })

  // Built once per set of errors (and UI language); a later edit changes nothing (R2-S8). A
  // code with no message of its own and none of `fieldErrors` shows nothing.
  const shown = useMemo(() => {
    const number = new Intl.NumberFormat(i18n.language)
    const text = (message: Message | undefined) => {
      if (message === undefined || !i18n.exists(message.key)) return undefined
      const values = { ...message.values }
      for (const name of ['max', 'min']) {
        if (values[name] !== undefined) {
          values[name] = number.format(Number(values[name]))
        }
      }
      return t(message.key, values)
    }
    if (Object.keys(errors).length === 0) {
      return {
        left: new Map<number, string>(),
        right: new Map<number, string>(),
        list: [] as string[],
        extra: new Map<number, string>(),
        extraList: [] as string[],
      }
    }
    // eslint-disable-next-line react-hooks/refs -- the Save press's snapshot, read when the errors arrive
    const pressed = snapshot.current ?? latest.current
    // eslint-disable-next-line react-hooks/refs -- the same snapshot
    const placed = matchingMessages(errors, pressed.rows, pressed.extras)
    const each = (messages: Map<number, Message>) =>
      new Map(
        [...messages].flatMap(([id, message]) => {
          const shownText = text(message)
          return shownText === undefined ? [] : [[id, shownText] as const]
        }),
      )
    const all = (messages: Message[]) =>
      messages.flatMap((message) => {
        const shownText = text(message)
        return shownText === undefined ? [] : [shownText]
      })
    return {
      left: each(placed.left),
      right: each(placed.right),
      list: all(placed.list),
      extra: each(placed.extra),
      extraList: all(placed.extraList),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  const format = new Intl.NumberFormat(i18n.language)

  // The one way out of the Editor: it records what it sends, which tells its own emission from
  // a payload from outside.
  function change(
    next: Row[],
    focus?: { id: number; part: Part },
    nextExtras: ExtraRow[] = extras,
  ) {
    focusNext.current = focus ?? null
    setRows(next)
    setExtras(nextExtras)
    const emitted: MatchingPayload = { pairs: pairsOf(next) }
    if (nextExtras.length > 0) emitted.extraRights = textsOfExtras(nextExtras)
    else if (keepEmpty) emitted.extraRights = []
    setSent(emitted)
    onChange(emitted)
  }

  function edit(id: number, side: 'left' | 'right', value: string) {
    change(rows.map((row) => (row.id === id ? { ...row, [side]: value } : row)))
  }

  function add() {
    const row = { id: newId(), left: '', right: '' }
    focusAdded.current = { id: row.id, part: 'left' }
    change([...rows, row])
  }

  function remove(index: number) {
    const next = rows.filter((_, at) => at !== index)
    // the row that took its place, else (the last one went) the one before it
    const target = next[index] ?? next[index - 1]
    change(
      next,
      target === undefined ? undefined : { id: target.id, part: 'left' },
    )
  }

  function editExtra(id: number, text: string) {
    const next = extras.map((extra) => (extra.id === id ? { id, text } : extra))
    change(rows, undefined, next)
  }

  function addExtra() {
    const extra = { id: newId(), text: '' }
    focusAdded.current = { id: extra.id, part: 'extra' }
    change(rows, undefined, [...extras, extra])
  }

  function removeExtra(index: number) {
    const next = extras.filter((_, at) => at !== index)
    // the input that took its place, else the one before it, else "Add extra item", which is
    // there and enabled whenever one extra is left, so it takes the focus at once
    const target = next[index] ?? next[index - 1]
    if (target === undefined) addExtraButton.current?.focus()
    change(
      rows,
      target === undefined ? undefined : { id: target.id, part: 'extra' },
      next,
    )
  }

  // Up and Down: the same button of the moved row; a row that reaches the first position gets
  // the focus on its "Down" and one that reaches the last on its "Up", since the button just
  // pressed is now disabled (web-content-items R3-S8 and R3-S9).
  function move(index: number, by: -1 | 1, part: 'up' | 'down') {
    const at = index + by
    const next = [...rows]
    ;[next[index], next[at]] = [next[at], next[index]]
    const target: Part =
      at === 0 ? 'down' : at === next.length - 1 ? 'up' : part
    change(next, { id: rows[index].id, part: target })
  }

  const register =
    (part: Part, id: number) => (element: HTMLElement | null) => {
      if (element === null) controls.current.delete(`${part}:${id}`)
      else controls.current.set(`${part}:${id}`, element)
    }

  const pairsGroup = (
    <fieldset className={styles.group} aria-describedby={hintId}>
      <legend className={styles.legend}>{t('items.matching.label')}</legend>
      <div className={styles.body}>
        <p id={hintId} className={styles.hint}>
          {t('items.matching.hint', {
            min: format.format(MIN_PAIRS),
            max: format.format(MAX_PAIRS),
            left: format.format(MAX_LEFT_LENGTH),
            right: format.format(MAX_RIGHT_LENGTH),
          })}
        </p>
        <div className={styles.list}>
          <div className={styles.grid}>
            <div className={styles.headings} aria-hidden="true">
              <span className={styles.heading}>
                {t('items.matching.leftHeading')}
              </span>
              <span className={styles.heading}>
                {t('items.matching.rightHeading')}
              </span>
            </div>
            <ol className={styles.rows}>
              {rows.map((row, index) => {
                const number = format.format(index + 1)
                const pairName = t('items.matching.pairName', { number })
                return (
                  <li key={row.id} className={styles.row}>
                    <TextInput
                      flush
                      label={t('items.matching.leftName', { number })}
                      value={row.left}
                      lang={lang}
                      autoComplete="off"
                      inputRef={register('left', row.id)}
                      error={shown.left.get(row.id)}
                      onChange={(value) => edit(row.id, 'left', value)}
                    />
                    <TextInput
                      flush
                      label={t('items.matching.rightName', { number })}
                      value={row.right}
                      lang={lang}
                      autoComplete="off"
                      error={shown.right.get(row.id)}
                      onChange={(value) => edit(row.id, 'right', value)}
                    />
                    <div className={styles.actions}>
                      <Button
                        variant="muted"
                        ref={register('up', row.id)}
                        ariaLabel={t('items.move.upFor', { title: pairName })}
                        disabled={index === 0}
                        onClick={() => move(index, -1, 'up')}
                      >
                        {t('items.move.up')}
                      </Button>
                      <Button
                        variant="muted"
                        ref={register('down', row.id)}
                        ariaLabel={t('items.move.downFor', {
                          title: pairName,
                        })}
                        disabled={index === rows.length - 1}
                        onClick={() => move(index, 1, 'down')}
                      >
                        {t('items.move.down')}
                      </Button>
                      <IconButton
                        icon="close"
                        compact
                        labelKey="items.matching.remove"
                        labelContext={isBlank(row.left) ? pairName : row.left}
                        disabled={rows.length <= MIN_PAIRS}
                        onClick={() => remove(index)}
                      />
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
        <div className={styles.addRow}>
          <Button
            variant="quiet"
            icon="plus"
            disabled={rows.length >= MAX_PAIRS}
            onClick={add}
          >
            {t('items.matching.add')}
          </Button>
          <span className={styles.counter}>
            {t('items.matching.counter', {
              count: format.format(rows.length),
              max: format.format(MAX_PAIRS),
            })}
          </span>
        </div>
        <FieldErrors id={listId} messages={shown.list} />
      </div>
    </fieldset>
  )

  return (
    <>
      {pairsGroup}
      <fieldset className={styles.group} aria-describedby={extraHintId}>
        <legend className={styles.legend}>
          {t('items.matching.extra.label')}
        </legend>
        <div className={styles.body}>
          <p id={extraHintId} className={styles.hint}>
            {t('items.matching.extra.hint', {
              length: format.format(MAX_RIGHT_LENGTH),
            })}
          </p>
          {extras.length > 0 ? (
            <ol className={styles.extraRows}>
              {extras.map((extra, index) => {
                const name = t('items.matching.extra.item', {
                  number: format.format(index + 1),
                })
                return (
                  <li key={extra.id} className={styles.extraRow}>
                    <div className={styles.extraInput}>
                      <TextInput
                        flush
                        label={name}
                        value={extra.text}
                        lang={lang}
                        autoComplete="off"
                        inputRef={register('extra', extra.id)}
                        error={shown.extra.get(extra.id)}
                        onChange={(value) => editExtra(extra.id, value)}
                      />
                    </div>
                    <IconButton
                      icon="close"
                      compact
                      className={styles.extraRemove}
                      labelKey="items.matching.extra.remove"
                      labelContext={isBlank(extra.text) ? name : extra.text}
                      onClick={() => removeExtra(index)}
                    />
                  </li>
                )
              })}
            </ol>
          ) : null}
          <div className={styles.addRow}>
            <Button
              variant="quiet"
              icon="plus"
              ref={addExtraButton}
              disabled={extras.length >= MAX_EXTRA_RIGHTS}
              onClick={addExtra}
            >
              {t('items.matching.extra.add')}
            </Button>
            <span className={styles.counter}>
              {t('items.matching.extra.counter', {
                count: format.format(extras.length),
                max: format.format(MAX_EXTRA_RIGHTS),
              })}
            </span>
          </div>
          <FieldErrors id={extraListId} messages={shown.extraList} />
        </div>
      </fieldset>
    </>
  )
}
