import { useId, type Ref } from 'react'
import styles from './Field.module.css'
import { FieldError } from './FieldError'
import { ChevDownIcon, icons, type IconName } from './icons'

export function Select({
  id: givenId,
  label,
  value,
  onChange,
  options,
  labels,
  placeholder,
  error,
  required,
  ariaRequired,
  disabled,
  inputRef,
  hideLabel,
  optionLang,
  flush,
  icon,
  hint,
  reserveHint,
  hintId,
  describedBy,
  wrapValue,
}: {
  // Lets another control point at the select (`aria-controls`).
  id?: string
  label: string
  value: string
  onChange: (value: string) => void
  options: string[]
  // Shown instead of the option value, where given.
  labels?: Record<string, string>
  // An empty first option, so the select can start with nothing chosen.
  placeholder?: string
  error?: string
  required?: boolean
  // Announces the field as required without the native validation bubble.
  ariaRequired?: boolean
  disabled?: boolean
  // Lets a form move the focus to the select.
  inputRef?: Ref<HTMLSelectElement>
  // Keeps the label for assistive technology but hides it visually.
  hideLabel?: boolean
  // The `lang` of each option, by option value.
  optionLang?: Record<string, string>
  // Drops the bottom margin, for a select that sits among buttons.
  flush?: boolean
  // A decorative icon at the start of the select (the language select's globe).
  icon?: IconName
  // A muted line under the control, the select's description.
  hint?: string
  // Keeps the hint's line while there is no hint, so a hint that comes and goes moves nothing.
  reserveHint?: boolean
  // The id of the hint, for another control that shares it as its description.
  hintId?: string
  // The id of a hint shown elsewhere that also describes this select.
  describedBy?: string
  // Shows the chosen label on as many lines as it needs, for a label longer than a phone is
  // wide: a closed native select cuts it off.
  wrapValue?: boolean
}) {
  const generatedId = useId()
  const id = givenId ?? generatedId
  const Icon = icon ? icons[icon] : null
  const errorId = `${id}-error`
  const ownHintId = hintId ?? `${id}-hint`
  const describedIds = [
    error ? errorId : undefined,
    hint ? ownHintId : undefined,
    describedBy,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={flush ? `${styles.field} ${styles.flush}` : styles.field}>
      <label
        htmlFor={id}
        className={`${styles.label} ${hideLabel ? styles.visuallyHidden : ''}`}
      >
        {label}
      </label>
      <div
        className={
          wrapValue
            ? `${styles.selectWrap} ${styles.wrapValue}`
            : styles.selectWrap
        }
      >
        <select
          ref={inputRef}
          id={id}
          className={`${styles.input} ${styles.select} ${Icon ? styles.selectWithIcon : ''} ${error ? styles.invalid : ''}`}
          value={value}
          required={required}
          aria-required={ariaRequired ? true : undefined}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedIds || undefined}
          onChange={(event) => onChange(event.target.value)}
          // On macOS, Chromium (and Safari, by its source) submits the form on the keypress
          // of Enter in a closed select; only a button or a field sends. The price: Chromium
          // on Linux and Windows opens the list on that keypress, so there Enter no longer
          // opens it; Space still does. The keydown stays untouched.
          onKeyPress={(event) => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        >
          {placeholder === undefined ? null : (
            <option value="" disabled hidden>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option} value={option} lang={optionLang?.[option]}>
              {labels?.[option] ?? option}
            </option>
          ))}
        </select>
        <span className={styles.arrow} aria-hidden="true" data-select-arrow>
          <ChevDownIcon />
        </span>
        {Icon ? (
          <span
            className={styles.selectIcon}
            aria-hidden="true"
            data-select-icon
          >
            <Icon />
          </span>
        ) : null}
        {wrapValue ? (
          // The select's own text is transparent under it and stays its accessible value.
          <span className={styles.value} aria-hidden="true" data-select-value>
            {labels?.[value] ?? value}
          </span>
        ) : null}
      </div>
      {hint || reserveHint ? (
        <p
          id={hint ? ownHintId : undefined}
          className={`${styles.hint} ${reserveHint ? styles.reserved : ''}`}
        >
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  )
}
