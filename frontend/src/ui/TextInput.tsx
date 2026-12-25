import { useId, type ReactNode, type Ref } from 'react'
import styles from './Field.module.css'
import { FieldError } from './FieldError'

export type TextInputProps = {
  label: string
  value: string
  onChange: (value: string) => void
  type?: 'text' | 'email' | 'password' | 'date'
  // The latest date of a date input, as "yyyy-mm-dd".
  max?: string
  autoComplete?: string
  error?: string
  required?: boolean
  disabled?: boolean
  // Keeps focus and the value but refuses typing, for a form whose request is running.
  readOnly?: boolean
  // A read-only answer that has been judged: the look of a box that is not operated.
  judged?: boolean
  // Turns off spell checking, for an email address.
  spellCheck?: boolean
  // Marks the field invalid with a message shown elsewhere, and the id of that message.
  invalid?: boolean
  describedBy?: string
  // Extra control shown beside the input (used by PasswordInput).
  adornment?: ReactNode
  // Lets a form move the focus to the input.
  inputRef?: Ref<HTMLInputElement>
  // The language of the typed text when it is content, not UI (an item title).
  lang?: string
  // Drops the bottom margin, for a field whose parent spaces it with a gap.
  flush?: boolean
  // The keyboard a phone opens (`inputmode`).
  inputMode?: 'text' | 'decimal' | 'numeric' | 'url'
  // A muted line under the input, which describes it. With the message it stands in one
  // element after the input, the hint first, so a parent grid can give the field three rows
  // (label, input, hint and message).
  hint?: string
  // `autocapitalize` and `autocorrect` of the input, for a value a phone must not rewrite.
  autoCapitalize?: 'off'
  autoCorrect?: 'off'
  // Called on a key release and on leaving the field. A date input cleared while half typed
  // keeps its value "", so no `onChange` comes; only its validity tells.
  onKeyUpOrBlur?: (input: HTMLInputElement) => void
}

export function TextInput({
  label,
  value,
  onChange,
  type = 'text',
  max,
  autoComplete,
  error,
  required,
  disabled,
  readOnly,
  judged,
  spellCheck,
  invalid,
  describedBy,
  adornment,
  inputRef,
  lang,
  flush,
  inputMode,
  hint,
  autoCapitalize,
  autoCorrect,
  onKeyUpOrBlur,
}: TextInputProps) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const message = error ? <FieldError id={errorId}>{error}</FieldError> : null
  return (
    <div className={flush ? `${styles.field} ${styles.flush}` : styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.row}>
        <input
          ref={inputRef}
          id={id}
          className={`${styles.input} ${judged ? styles.judged : ''} ${error || invalid ? styles.invalid : ''}`}
          type={type}
          max={max}
          value={value}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          spellCheck={spellCheck}
          inputMode={inputMode}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          lang={lang}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={
            [
              hint ? hintId : undefined,
              error ? errorId : undefined,
              describedBy,
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
          onChange={(event) => onChange(event.target.value)}
          onKeyUp={(event) => onKeyUpOrBlur?.(event.currentTarget)}
          onBlur={(event) => onKeyUpOrBlur?.(event.currentTarget)}
        />
        {adornment}
      </div>
      {hint ? (
        <div className={styles.notes}>
          <p id={hintId} className={styles.hint}>
            {hint}
          </p>
          {message}
        </div>
      ) : (
        message
      )}
    </div>
  )
}
