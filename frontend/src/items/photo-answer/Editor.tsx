import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Select } from '../../ui/Select'
import { TextArea } from '../../ui/TextArea'
import type { EditorProps } from '../registry'
import { MAX_PHOTOS, MIN_PHOTOS } from './limits'
import {
  photoAnswerErrors,
  photoAnswerMessages,
  type Message,
} from './messages'
import type { PhotoAnswerPayload } from './project'
import styles from './Editor.module.css'

// The two fields as held: the task as typed and the number as the payload holds it.
type Fields = { prompt: string; maxPhotos: unknown }

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {}

function fieldsFrom(payload: PhotoAnswerPayload | null | undefined): Fields {
  const { prompt, maxPhotos } = objectOf(payload)
  return { prompt: typeof prompt === 'string' ? prompt : '', maxPhotos }
}

// What the fields emit (design.md decision 3): the task as typed and the number as held;
// an absent number leaves no key.
type Emitted = { prompt: string; maxPhotos?: unknown }

function emittedOf({ prompt, maxPhotos }: Fields): Emitted {
  return { prompt, ...(maxPhotos === undefined ? {} : { maxPhotos }) }
}

const sameEmitted = (a: Fields, b: Fields): boolean =>
  a.prompt === b.prompt && Object.is(a.maxPhotos, b.maxPhotos)

// The select's value: the number the payload holds when it is an integer from 1 to 5, else
// none (a leading empty option is shown).
function chosen(maxPhotos: unknown): string {
  return typeof maxPhotos === 'number' &&
    Number.isInteger(maxPhotos) &&
    maxPhotos >= MIN_PHOTOS &&
    maxPhotos <= MAX_PHOTOS
    ? String(maxPhotos)
    : ''
}

const OPTIONS = Array.from({ length: MAX_PHOTOS - MIN_PHOTOS + 1 }, (_, at) =>
  String(MIN_PHOTOS + at),
)

const NO_MESSAGES: Partial<Record<keyof Fields, string>> = {}

// The Photo answer Editor (web-item-photo-answer R1-S3 to R1-S6): the Task (Markdown prompt) in
// a text area and the number of photos in a select. It holds the two values itself and emits
// `{prompt, maxPhotos}` on each change, never on mount; they are re-derived from the payload
// only when it no longer matches them (Discard, "Load saved version"), so the caret stays. The
// registered check validates the payload Save would send; the messages are built once, when the
// errors arrive. It has no upload, never calls `onBusy` and adds no key handler.
export function PhotoAnswerEditor({
  payload,
  onChange,
  errors,
  lang,
  registerCheck,
}: EditorProps<PhotoAnswerPayload>) {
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
    registerCheck(() => photoAnswerErrors(latest.current))
    return () => registerCheck(null)
  }, [registerCheck])

  // Built once per set of errors (and UI language); a later edit changes nothing.
  const shown = useMemo(() => {
    if (Object.keys(errors).length === 0) return NO_MESSAGES
    const text = (message: Message | undefined) =>
      message === undefined || !i18n.exists(message.key)
        ? undefined
        : t(message.key, message.values)
    const placed = photoAnswerMessages(errors)
    return { prompt: text(placed.prompt), maxPhotos: text(placed.maxPhotos) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])

  function change(next: Fields) {
    latest.current = next
    setFields(next)
    onChange(emittedOf(next))
  }

  const value = chosen(fields.maxPhotos)
  return (
    <div className={styles.editor}>
      <TextArea
        flush
        rows={6}
        label={t('items.photoAnswer.promptLabel')}
        value={fields.prompt}
        lang={lang || undefined}
        error={shown.prompt}
        onChange={(prompt) => change({ ...fields, prompt })}
      />
      <div className={styles.count}>
        <Select
          flush
          label={t('items.photoAnswer.maxPhotosLabel')}
          hint={t('items.photoAnswer.maxPhotosHint', {
            min: MIN_PHOTOS,
            max: MAX_PHOTOS,
          })}
          value={value}
          options={OPTIONS}
          placeholder={value === '' ? '' : undefined}
          error={shown.maxPhotos}
          onChange={(next) => change({ ...fields, maxPhotos: Number(next) })}
        />
      </div>
    </div>
  )
}
