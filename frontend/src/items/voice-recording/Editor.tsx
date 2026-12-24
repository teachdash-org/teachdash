import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextArea } from '../../ui/TextArea'
import { TextInput } from '../../ui/TextInput'
import { isBlank } from '../isBlank'
import type { EditorProps } from '../registry'
import { emittedLimit, MAX_LIMIT, MIN_LIMIT } from './limits'
import {
  voiceRecordingErrors,
  voiceRecordingMessages,
  type Message,
} from './messages'
import styles from './Editor.module.css'

export type VoiceRecordingEditorPayload = {
  prompt?: unknown
  text?: unknown
  timeLimitSeconds?: unknown
}

// The three fields as typed (all strings).
type Fields = { prompt: string; text: string; limit: string }

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {}

const textOf = (value: unknown): string =>
  typeof value === 'string' ? value : ''

// The fields of a payload: a non-string prompt or text counts as empty; a number limit is its
// decimal text, a string as it is (a raw string the check will refuse), anything else empty.
function fieldsFrom(
  payload: VoiceRecordingEditorPayload | null | undefined,
): Fields {
  const { prompt, text, timeLimitSeconds } = objectOf(payload)
  return {
    prompt: textOf(prompt),
    text: textOf(text),
    limit:
      typeof timeLimitSeconds === 'number'
        ? String(timeLimitSeconds)
        : textOf(timeLimitSeconds),
  }
}

// What the fields emit (design.md decision 3): the task as typed, `text` only when it is not
// blank, `timeLimitSeconds` only when its text is not blank.
type Emitted = {
  prompt: string
  text?: string
  timeLimitSeconds?: number | string
}

function emittedOf({ prompt, text, limit }: Fields): Emitted {
  const seconds = emittedLimit(limit)
  return {
    prompt,
    ...(isBlank(text) ? {} : { text }),
    ...(seconds === undefined ? {} : { timeLimitSeconds: seconds }),
  }
}

// Two emitted limits are the same when they are the same value, or a number and the text its
// own decimal form gives back (`Infinity`, `1e+21`), which a payload hands back as a string.
function sameLimit(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a === 'number' && typeof b === 'string') return String(a) === b
  if (typeof b === 'number' && typeof a === 'string') return String(b) === a
  return false
}

function sameEmitted(a: Fields, b: Fields): boolean {
  const left = emittedOf(a)
  const right = emittedOf(b)
  return (
    left.prompt === right.prompt &&
    left.text === right.text &&
    sameLimit(left.timeLimitSeconds, right.timeLimitSeconds)
  )
}

const NO_MESSAGES: Partial<Record<keyof Fields, string>> = {}

// The Voice recording Editor (web-item-voice-recording R1): the Task (Markdown prompt) and the
// text to read aloud in text areas, and the time limit in an input. It holds the three texts
// itself and emits `{prompt, text?, timeLimitSeconds?}` on each change, never on mount; the
// texts are re-derived from the payload only when it no longer matches them by their emitted
// form (Discard, "Load saved version"), so `007` and the caret stay. The registered check
// validates the payload Save would send; the messages are built once, when the errors arrive,
// from the snapshot of the Save press. It has no upload, never calls `onBusy` and adds no key
// handler.
export function VoiceRecordingEditor({
  payload,
  onChange,
  errors,
  lang,
  registerCheck,
}: EditorProps<VoiceRecordingEditorPayload>) {
  const { t, i18n } = useTranslation()
  const [fields, setFields] = useState(() => fieldsFrom(payload))
  // Resync during the render, as React advises for state derived from a prop.
  const derived = fieldsFrom(payload)
  if (!sameEmitted(derived, fields)) setFields(derived)

  const latest = useRef(fields)
  useEffect(() => {
    latest.current = fields
  })
  useEffect(() => {
    registerCheck(() => voiceRecordingErrors(latest.current))
    return () => registerCheck(null)
  }, [registerCheck])

  // Built once per set of errors (and UI language); a later edit changes nothing. A code with
  // no message of its own and none of `fieldErrors` shows nothing.
  const shown = useMemo(() => {
    if (Object.keys(errors).length === 0) return NO_MESSAGES
    const text = (message: Message | undefined) =>
      message === undefined || !i18n.exists(message.key)
        ? undefined
        : t(message.key, message.values)
    const placed = voiceRecordingMessages(errors)
    return {
      prompt: text(placed.prompt),
      text: text(placed.text),
      limit: text(placed.limit),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  function change(next: Fields) {
    latest.current = next
    setFields(next)
    onChange(emittedOf(next))
  }

  return (
    <div className={styles.editor}>
      <TextArea
        flush
        rows={6}
        label={t('items.voiceRecording.promptLabel')}
        value={fields.prompt}
        lang={lang || undefined}
        error={shown.prompt}
        onChange={(prompt) => change({ ...fields, prompt })}
      />
      <TextArea
        flush
        rows={6}
        label={t('items.voiceRecording.textLabel')}
        value={fields.text}
        lang={lang || undefined}
        error={shown.text}
        onChange={(text) => change({ ...fields, text })}
      />
      <div className={styles.limit}>
        <TextInput
          flush
          label={t('items.voiceRecording.limitLabel')}
          hint={t('items.voiceRecording.limitHint', {
            min: MIN_LIMIT,
            max: MAX_LIMIT,
          })}
          value={fields.limit}
          inputMode="numeric"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          error={shown.limit}
          onChange={(limit) => change({ ...fields, limit })}
        />
      </div>
    </div>
  )
}
