import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Choice } from '../../ui/Choice'
import { ChoiceHint } from '../../ui/ChoiceGroup'
import { FieldErrors } from '../../ui/FieldErrors'
import { TextArea } from '../../ui/TextArea'
import type { EditorProps } from '../registry'
import { jsonEqual } from '../../pages/useItemDraft'
import { segmentsOf } from '../segments'
import { parseGapMarkup, toMarkup } from './markup'
import {
  SYNTAX_CODES,
  gapFillMessages,
  snapshotOf,
  type Snapshot,
} from './messages'
import styles from './Editor.module.css'

export type GapFillPayload = {
  segments: unknown[]
  ignorePunctuation?: boolean | null
}

const FORM = 'gap-fill'

// No key for `undefined`: `jsonEqual` compares key sets.
const payloadOf = (
  segments: unknown[],
  ignorePunctuation: boolean | null | undefined,
): GapFillPayload =>
  ignorePunctuation === undefined
    ? { segments }
    : { segments, ignorePunctuation }

// The gap-fill Editor: one text area of gap markup (web-content-items R9-S4) and the checkbox
// "Ignore punctuation" (R30). It holds the text itself and emits the parsed segments on each
// change of it, never on mount, with `ignorePunctuation` as the payload has it; the text is
// re-derived from the payload only when the payload no longer matches what the text parses
// to (Discard, "Load saved version"), so the caret and the spacing stay (R9-S5, R9-S6).
// The registered check returns the syntax errors; the messages are built once, when the
// errors arrive, from the snapshot of the Save press (R10). A toggle emits the payload's own
// segments; unticking gives back the last value other than `true` seen here (absent, `null` or
// `false`), so two toggles return to the saved payload. A `null` payload (corrupt data) opens
// empty and unticked, and what it emits has a `segments` array.
export function GapFillEditor({
  payload,
  onChange,
  errors,
  lang,
  registerCheck,
}: EditorProps<GapFillPayload>) {
  const { t, i18n } = useTranslation()
  const listId = useId()
  const hintId = useId()
  const [text, setText] = useState(() => toMarkup(payload, FORM))
  // Resync during the render, as React advises for state derived from a prop.
  const parsed = parseGapMarkup(text, FORM).segments
  if (!jsonEqual(segmentsOf(payload), parsed)) {
    const derived = toMarkup(payload, FORM)
    if (derived !== text) setText(derived)
  }

  const latest = useRef({ text, payload })
  const snapshot = useRef<Snapshot | undefined>(undefined)
  const unticked = useRef(
    payload?.ignorePunctuation === true
      ? undefined
      : payload?.ignorePunctuation,
  )
  useEffect(() => {
    latest.current = { text, payload }
    if (payload?.ignorePunctuation !== true) {
      unticked.current = payload?.ignorePunctuation
    }
  })
  useEffect(() => {
    registerCheck(() => {
      const { text: pressed, payload: carried } = latest.current
      snapshot.current = snapshotOf(pressed, segmentsOf(carried))
      const found = snapshot.current.errors
        .map((error) => error.code)
        .filter((code) => SYNTAX_CODES.includes(code))
      return found.length > 0
        ? { 'payload.segments': [...new Set(found)] }
        : null
    })
    return () => registerCheck(null)
  }, [registerCheck])

  // Built once per set of errors (and UI language); a later edit changes nothing (R10-S7,
  // R10-S10). A code with no message of its own and none of `fieldErrors` shows nothing.
  const shown = useMemo(() => {
    if (Object.keys(errors).length === 0) return []
    // eslint-disable-next-line react-hooks/refs -- the Save press's snapshot, read when the errors arrive
    const taken = snapshot.current ?? snapshotOf(text, segmentsOf(payload))
    const number = new Intl.NumberFormat(i18n.language)
    return gapFillMessages(errors, taken).flatMap(({ key, values }) => {
      if (!i18n.exists(key)) return []
      const formatted = { ...values }
      for (const name of ['number', 'max']) {
        if (formatted[name] !== undefined) {
          formatted[name] = number.format(Number(formatted[name]))
        }
      }
      return [t(key, formatted)]
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  return (
    <>
      <TextArea
        label={t('items.gapFill.label')}
        hint={t('items.gapFill.hint')}
        value={text}
        lang={lang}
        invalid={shown.length > 0}
        describedBy={shown.length > 0 ? listId : undefined}
        onChange={(next) => {
          setText(next)
          const { segments } = parseGapMarkup(next, FORM)
          onChange(payloadOf(segments, payload?.ignorePunctuation))
        }}
      >
        <FieldErrors id={listId} messages={shown} />
      </TextArea>
      <div className={styles.punctuation}>
        <Choice
          type="checkbox"
          checked={payload?.ignorePunctuation === true}
          describedBy={hintId}
          onChange={(checked) =>
            onChange(
              payloadOf(segmentsOf(payload), checked ? true : unticked.current),
            )
          }
        >
          {t('items.gapFill.ignorePunctuation')}
        </Choice>
        <ChoiceHint id={hintId}>
          {t('items.gapFill.ignorePunctuationHint')}
        </ChoiceHint>
      </div>
    </>
  )
}
