import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { jsonEqual } from '../../pages/useItemDraft'
import { Button } from '../../ui/Button'
import { FieldError } from '../../ui/FieldError'
import { FieldErrors } from '../../ui/FieldErrors'
import { IconButton } from '../../ui/IconButton'
import { LanguageSelect } from '../../ui/LanguageSelect'
import { TextInput } from '../../ui/TextInput'
import type { EditorProps } from '../registry'
import {
  MAX_TRANSLATION_LENGTH,
  MAX_WORD_LENGTH,
  MAX_WORDS,
  TRANSLATION_COUNTER_FROM,
  WORD_COUNTER_FROM,
} from './limits'
import { wordlistMessages, type Message, type Row } from './messages'
import styles from './Editor.module.css'

export type WordlistPayload = {
  translationLanguage?: unknown
  words?: unknown
}

export type Word = { word: string; translation: string }

// The ids of the rows: a counter, never sent. Module-level, so a resync during the render can
// make new ones.
let lastId = 0
const newId = () => (lastId += 1)

// The rows of a payload; a non-array gives none, a non-object row or a non-string side an
// empty text.
function wordsFrom(payload: WordlistPayload | null | undefined): Word[] {
  const words = payload?.words
  if (!Array.isArray(words)) return []
  return words.map((entry) => {
    const { word, translation } = (
      typeof entry === 'object' && entry !== null ? entry : {}
    ) as { word?: unknown; translation?: unknown }
    return {
      word: typeof word === 'string' ? word : '',
      translation: typeof translation === 'string' ? translation : '',
    }
  })
}

// A position that `before` already has keeps its id, so a payload that only changes texts
// leaves the inputs mounted.
const withIds = (words: Word[], before: readonly Row[] = []): Row[] =>
  words.map((word, at) => ({ id: before[at]?.id ?? newId(), ...word }))

const wordsOf = (rows: readonly Row[]): Word[] =>
  rows.map(({ word, translation }) => ({ word, translation }))

// The counter of one field, from `from` characters (UTF-16 units, as the backend counts):
// muted up to `max`, then with the alert icon in the danger colour. It describes its input.
function Counter({
  id,
  length,
  from,
  max,
}: {
  id: string
  length: number
  from: number
  max: number
}) {
  const { t, i18n } = useTranslation()
  if (length < from) return null
  const format = new Intl.NumberFormat(i18n.language)
  const text = t('items.wordlist.characters', {
    n: format.format(length),
    max: format.format(max),
  })
  return length > max ? (
    <FieldError id={id} figures>
      {text}
    </FieldError>
  ) : (
    <p id={id} className={styles.counter}>
      {text}
    </p>
  )
}

function Field({
  label,
  value,
  lang,
  from,
  max,
  error,
  inputRef,
  onChange,
}: {
  label: string
  value: string
  lang: string | undefined
  from: number
  max: number
  error: string | undefined
  inputRef?: (element: HTMLInputElement | null) => void
  onChange: (value: string) => void
}) {
  const counterId = useId()
  return (
    <div className={styles.cell}>
      <TextInput
        flush
        label={label}
        value={value}
        lang={lang}
        autoComplete="off"
        inputRef={inputRef}
        error={error}
        describedBy={value.length >= from ? counterId : undefined}
        onChange={onChange}
      />
      <Counter id={counterId} length={value.length} from={from} max={max} />
    </div>
  )
}

// The word list Editor: the translation language and 1 to 50 rows of a word and its
// translation (web-item-wordlist R1). It holds the rows itself, each with a local id, and
// emits the payload on each change, never on mount; the rows are re-derived only when the
// payload no longer matches them (Discard, "Load saved version"). The backend alone checks a
// list: the registered check finds nothing and only keeps the rows of the Save press, so a
// message goes to the row it was sent from.
export function WordlistEditor({
  payload,
  onChange,
  errors,
  lang,
  registerCheck,
}: EditorProps<WordlistPayload>) {
  const { t, i18n } = useTranslation()
  const hintId = useId()
  const listId = useId()
  const translationLanguage =
    typeof payload?.translationLanguage === 'string'
      ? payload.translationLanguage
      : ''
  const [rows, setRows] = useState(() => withIds(wordsFrom(payload)))
  // Resync during the render, as React advises for state derived from a prop.
  const derived = wordsFrom(payload)
  if (!jsonEqual(derived, wordsOf(rows))) setRows(withIds(derived, rows))

  const latest = useRef(rows)
  const snapshot = useRef<readonly Row[] | undefined>(undefined)
  useEffect(() => {
    latest.current = rows
  })
  useEffect(() => {
    registerCheck(() => {
      snapshot.current = latest.current
      return null
    })
    return () => registerCheck(null)
  }, [registerCheck])

  // The word inputs by row id, and the row whose input takes the focus after the next render
  // ("Add word", "Remove word").
  const inputs = useRef(new Map<number, HTMLInputElement>())
  const focusNext = useRef<number | null>(null)
  useLayoutEffect(() => {
    const id = focusNext.current
    if (id === null) return
    focusNext.current = null
    inputs.current.get(id)?.focus()
  })

  // Built once per set of errors (and UI language); a later edit changes nothing.
  const shown = useMemo(() => {
    const format = new Intl.NumberFormat(i18n.language)
    const text = (message: Message | undefined) => {
      if (message === undefined || !i18n.exists(message.key)) return undefined
      const values = Object.fromEntries(
        Object.entries(message.values).map(([name, value]) => [
          name,
          format.format(value),
        ]),
      )
      return t(message.key, values)
    }
    // eslint-disable-next-line react-hooks/refs -- the Save press's snapshot, read when the errors arrive
    const placed = wordlistMessages(errors, snapshot.current ?? latest.current)
    const each = (messages: Map<number, Message>) =>
      new Map([...messages].map(([id, message]) => [id, text(message)]))
    return {
      language: text(placed.language),
      word: each(placed.word),
      translation: each(placed.translation),
      list: placed.list.flatMap((message) => text(message) ?? []),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  const format = new Intl.NumberFormat(i18n.language)

  function change(next: Row[], language = translationLanguage) {
    setRows(next)
    onChange({ translationLanguage: language, words: wordsOf(next) })
  }

  function edit(id: number, side: 'word' | 'translation', value: string) {
    change(rows.map((row) => (row.id === id ? { ...row, [side]: value } : row)))
  }

  function add() {
    const row = { id: newId(), word: '', translation: '' }
    focusNext.current = row.id
    change([...rows, row])
  }

  function remove(index: number) {
    const next = rows.filter((_, at) => at !== index)
    // the row that took its place, else (the last one went) the one before it
    focusNext.current = (next[index] ?? next[index - 1])?.id ?? null
    change(next)
  }

  const register = (id: number) => (element: HTMLInputElement | null) => {
    if (element === null) inputs.current.delete(id)
    else inputs.current.set(id, element)
  }

  return (
    <>
      <LanguageSelect
        label={t('items.wordlist.language')}
        value={translationLanguage}
        onChange={(value) => change(rows, value)}
        error={shown.language}
      />
      <fieldset className={styles.group} aria-describedby={hintId}>
        <legend className={styles.legend}>{t('items.wordlist.words')}</legend>
        <div className={styles.body}>
          <p id={hintId} className={styles.hint}>
            {t('items.wordlist.hint', {
              words: format.format(MAX_WORDS),
              word: format.format(MAX_WORD_LENGTH),
              translation: format.format(MAX_TRANSLATION_LENGTH),
            })}
          </p>
          <div className={styles.list}>
            <div className={styles.grid}>
              <div className={styles.headings} aria-hidden="true">
                <span className={styles.heading}>
                  {t('items.wordlist.word')}
                </span>
                <span className={styles.heading}>
                  {t('items.wordlist.translation')}
                </span>
              </div>
              <ol className={styles.rows}>
                {rows.map((row, index) => {
                  const n = format.format(index + 1)
                  return (
                    <li key={row.id} className={styles.row}>
                      <Field
                        label={t('items.wordlist.wordN', { n })}
                        value={row.word}
                        lang={lang || undefined}
                        from={WORD_COUNTER_FROM}
                        max={MAX_WORD_LENGTH}
                        error={shown.word.get(row.id)}
                        inputRef={register(row.id)}
                        onChange={(value) => edit(row.id, 'word', value)}
                      />
                      <Field
                        label={t('items.wordlist.translationN', { n })}
                        value={row.translation}
                        lang={translationLanguage || undefined}
                        from={TRANSLATION_COUNTER_FROM}
                        max={MAX_TRANSLATION_LENGTH}
                        error={shown.translation.get(row.id)}
                        onChange={(value) => edit(row.id, 'translation', value)}
                      />
                      <div className={styles.remove}>
                        <IconButton
                          icon="close"
                          compact
                          labelKey="items.wordlist.remove"
                          accessibleName={t('items.wordlist.removeN', { n })}
                          disabled={rows.length <= 1}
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
              disabled={rows.length >= MAX_WORDS}
              onClick={add}
            >
              {t('items.wordlist.add')}
            </Button>
            <span className={styles.count}>
              {t('items.wordlist.count', {
                n: format.format(rows.length),
                max: format.format(MAX_WORDS),
              })}
            </span>
          </div>
          <FieldErrors id={listId} messages={shown.list} />
        </div>
      </fieldset>
    </>
  )
}
