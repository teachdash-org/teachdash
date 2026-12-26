import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '../../i18n'
import { Content } from '../../ui/Content'
import { FieldError } from '../../ui/FieldError'
import { LiveStatus } from '../../ui/LiveStatus'
import { TextArea } from '../../ui/TextArea'
import { Translatable } from '../../ui/Translatable'
import { catalogueRowOf } from '../catalogue'
import { isBlank } from '../isBlank'
import type { AnswerResultProps, ItemTypeEntry, ViewProps } from '../registry'
import { firstLine } from '../text'
import { FreeTextEditor, type FreeTextPayload } from './Editor'
import { MAX_LIMIT, MIN_LIMIT } from './limits'
import styles from './entry.module.css'

// The content of a free-text item for a student: the prompt and the limits that are usable
// (the backend's own shape, item-free-text R1).
export type FreeTextContent = {
  prompt: string
  minLength?: number
  maxLength?: number
}

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

// A limit a student can use: a JSON integer from 1 to 10,000; anything else is no limit.
const limitOf = (value: unknown): number | undefined =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= MIN_LIMIT &&
  value <= MAX_LIMIT
    ? value
    : undefined

const promptOf = (value: unknown): string =>
  typeof value === 'string' ? value : ''

// `{prompt, minLength?, maxLength?}`: total over `null` and unknown payloads (a non-string
// prompt is ""); a limit is present only when it is a usable integer, both kept as they are
// when the minimum is above the maximum (the View ignores that minimum, D16).
function project(payload: FreeTextPayload | null): FreeTextContent {
  const fields = objectOf(payload)
  const minLength = limitOf(fields.minLength)
  const maxLength = limitOf(fields.maxLength)
  return {
    prompt: promptOf(fields.prompt),
    ...(minLength === undefined ? {} : { minLength }),
    ...(maxLength === undefined ? {} : { maxLength }),
  }
}

// The row's text: the first non-blank line of the prompt as written; empty for a blank or
// non-string prompt. Never throws, never clamps (R4-S3).
const outlineText = (payload: FreeTextPayload | null): string =>
  firstLine(promptOf(objectOf(payload).prompt))

type Limits = { min?: number; max: number; stored: boolean }
type State = 'below' | 'within' | 'over'

// The limits the counter reads: the maximum is the stored one or 10,000 when none is stored
// (the backend caps an answer there); a minimum above that maximum is ignored (D16).
function limitsOf(content: unknown): Limits {
  const fields = objectOf(content)
  const stored = limitOf(fields.maxLength)
  const max = stored ?? MAX_LIMIT
  const min = limitOf(fields.minLength)
  return {
    min: min !== undefined && min <= max ? min : undefined,
    max,
    stored: stored !== undefined,
  }
}

function stateOf(count: number, { min, max }: Limits): State {
  if (count > max) return 'over'
  return min !== undefined && count < min ? 'below' : 'within'
}

// The one code of `errors[0]` the View marks; anything else (no key 0, a value that is not an
// array, an unknown code, a code that marks nothing extra such as TOO_LONG) marks nothing.
function codeOf(errors: unknown): string | undefined {
  if (typeof errors !== 'object' || errors === null) return undefined
  const codes = (errors as Record<number, unknown>)[0]
  if (!Array.isArray(codes)) return undefined
  return ['REQUIRED', 'TOO_SHORT', 'INVALID_FORMAT'].find((code) =>
    codes.includes(code),
  )
}

const STATUS_KEY: Record<State, string> = {
  below: 'items.freeText.status.short',
  within: 'items.freeText.status.ok',
  over: 'items.freeText.status.over',
}

// The View of a free-text item (web-item-free-text R3, R5): the prompt through `Content`, then
// a six-row text area named "Your answer" whose description is the counter. With `onAnswer`
// it is controlled: the text is `answer` (a non-string is shown empty), a keystroke reports
// the whole text as typed, and `""` is reported at most once per mount, only while `answer` is
// not a string, so the first Send never posts `{answer: undefined}` (D18). Without `onAnswer`
// (the editor preview) the text is local and nothing is sent. The count is the UTF-16 length
// like the backend's; the limits are soft (no `maxLength`). One always-rendered status speaks
// only when typing changes the state: the previous state is the one the old text had under
// the current limits, so a change of limits alone writes nothing (D8, D17).
function FreeTextView({
  content,
  lang,
  answer,
  onAnswer,
  disabled,
  errors,
}: ViewProps<FreeTextContent, unknown>) {
  const { t, i18n } = useTranslation()
  const [local, setLocal] = useState('')
  const [status, setStatus] = useState('')
  const reported = useRef(false)
  const messageId = useId()
  // Whether the text was edited since `errors` last changed: an edit hides the mark and its
  // message. The record is reset in the render that receives a new `errors` value (its
  // identity), never in an effect: the frame's layout effect reads `[aria-invalid="true"]` in
  // the commit that applies the errors.
  const [record, setRecord] = useState<{
    errors: typeof errors
    edited: boolean
  }>({ errors, edited: false })
  const controlled = onAnswer !== undefined
  const text = controlled ? (typeof answer === 'string' ? answer : '') : local
  // Runs after every render and acts once: a ref keeps the one report over StrictMode's
  // second mount.
  useEffect(() => {
    if (onAnswer && typeof answer !== 'string' && !reported.current) {
      reported.current = true
      onAnswer('')
    }
  })
  const prompt = promptOf(objectOf(content).prompt)
  const limits = limitsOf(content)
  if (isBlank(prompt) && !controlled) {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }

  let seen = record
  if (errors !== record.errors) {
    seen = { errors, edited: false }
    setRecord(seen)
  }
  const code = controlled && !seen.edited ? codeOf(errors) : undefined

  const count = text.length
  const state = stateOf(count, limits)
  const short =
    code === 'TOO_SHORT' && state === 'below' && limits.min !== undefined
      ? limits.min - count
      : 0
  const counter = (() => {
    if (state === 'over') {
      return t('items.freeText.counter.over', {
        n: count,
        max: limits.max,
        over: count - limits.max,
      })
    }
    if (short > 0) {
      return limits.stored
        ? t('items.freeText.counter.short', {
            n: count,
            max: limits.max,
            short,
          })
        : t('items.freeText.counter.shortNoMax', { count, short })
    }
    if (limits.stored) {
      return limits.min === undefined
        ? t('items.freeText.counter.max', { n: count, max: limits.max })
        : t('items.freeText.counter.both', {
            n: count,
            max: limits.max,
            min: limits.min,
          })
    }
    return limits.min === undefined
      ? t('items.freeText.counter.none', { count })
      : t('items.freeText.counter.min', { count, min: limits.min })
  })()

  const message =
    code === 'REQUIRED' || code === 'INVALID_FORMAT'
      ? t(`items.freeText.answerErrors.${code}`)
      : undefined

  const type = (next: string) => {
    const after = stateOf(next.length, limits)
    if (after !== stateOf(count, limits)) {
      const message = t(STATUS_KEY[after])
      // The same text as the region holds (possible after a silent change of limits) would
      // change nothing for assistive technology: the repeat takes a trailing no-break space,
      // as the matching View does.
      setStatus((before) => (before === message ? `${message}\u00a0` : message))
    }
    if (onAnswer) {
      if (!seen.edited) setRecord({ errors: seen.errors, edited: true })
      // The pending report effect still sees the old `answer`: without this it would report
      // "" over the keystroke.
      reported.current = true
      onAnswer(next)
    } else setLocal(next)
  }

  return (
    <div className={styles.view}>
      {isBlank(prompt) ? (
        <p
          className={styles.empty}
          lang={i18n.resolvedLanguage ?? i18n.language}
        >
          {t('items.editor.preview.empty')}
        </p>
      ) : (
        <Translatable>
          <Content text={prompt} lang={lang} headingLevel={4} />
        </Translatable>
      )}
      <TextArea
        label={t('items.freeText.view.answerLabel')}
        hideLabel
        flush
        rows={6}
        lang={lang || undefined}
        value={text}
        onChange={type}
        disabled={controlled ? disabled : undefined}
        limits={state === 'over' || short > 0 ? undefined : counter}
        error={state === 'over' || short > 0 ? counter : undefined}
        errorIsCounter={short > 0}
        invalid={message !== undefined}
        describedBy={message === undefined ? undefined : messageId}
      >
        {message === undefined ? null : (
          <FieldError id={messageId}>{message}</FieldError>
        )}
      </TextArea>
      <LiveStatus message={status} />
    </div>
  )
}

// Characters the backend counts as blank besides `isBlank`'s set (`AnswerText`).
const EXTRA_BLANK = new Set([0xa0, 0x2007, 0x202f])

function isBlankAnswer(text: string): boolean {
  for (let at = 0; at < text.length; at += 1) {
    if (!EXTRA_BLANK.has(text.charCodeAt(at)) && !isBlank(text[at]))
      return false
  }
  return true
}

// NUL, or a surrogate that is not half of a pair.
function hasForbidden(text: string): boolean {
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at)
    if (code === 0) return true
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(at + 1)
      if (next >= 0xdc00 && next <= 0xdfff) at += 1
      else return true
    } else if (code >= 0xdc00 && code <= 0xdfff) return true
  }
  return false
}

// The client check (web-item-free-text R5-S3): the one code the backend would give, at the key
// 0, in the backend's order; nothing for a valid text; never throws.
export function freeTextCheck(
  value: unknown,
  content: unknown,
): Readonly<Record<number, readonly string[]>> | undefined {
  if (typeof value !== 'string' || isBlankAnswer(value)) {
    return { 0: ['REQUIRED'] }
  }
  const { min, max } = limitsOf(content)
  if (value.length > max) return { 0: ['TOO_LONG'] }
  if (min !== undefined && value.length < min) return { 0: ['TOO_SHORT'] }
  if (hasForbidden(value)) return { 0: ['INVALID_FORMAT'] }
  return undefined
}

// The sent text under the item's result line (web-item-free-text R6): a group named by the
// visible label "Sent answer" over a box that shows the text as plain text with its spaces and
// line breaks. A non-string answer is no answer and draws nothing; any string, a blank one too,
// draws the box (D15). `marks` and `acceptedAnswers` are `null` for this type and are not read.
// An empty `lang` means "no content language": no `lang` attribute.
function FreeTextAnswerResult({
  answer,
  lang,
}: AnswerResultProps<FreeTextContent, unknown>) {
  const { t } = useTranslation()
  const labelId = useId()
  if (typeof answer !== 'string') return null
  const own = lang === '' ? undefined : lang
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      lang={own}
      className={styles.sent}
    >
      <span
        id={labelId}
        className={styles.sentLabel}
        lang={i18n.resolvedLanguage}
      >
        {t('items.freeText.result.sent')}
      </span>
      <div className={styles.sentBox} lang={own}>
        {answer}
      </div>
    </div>
  )
}

const FREE_TEXT = catalogueRowOf('free-text')

export const freeTextEntry: ItemTypeEntry<FreeTextPayload, FreeTextContent> = {
  code: FREE_TEXT.code,
  names: FREE_TEXT.names,
  icon: FREE_TEXT.icon,
  // The starting prompt is in the UI language whatever the content language is (D3); a new
  // object on each call.
  initialPayload: () => ({ prompt: i18n.t('items.placeholder.free-text') }),
  outlineText,
  Editor: FreeTextEditor,
  project,
  View: FreeTextView,
  check: freeTextCheck,
  AnswerResult: FreeTextAnswerResult,
  teacherChecked: true,
}
